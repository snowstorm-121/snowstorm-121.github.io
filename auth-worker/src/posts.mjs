import archive from "../../assets/archive-index.json" with { type: "json" };

export const OWNER_ID = 131848509;
export const originals = new Map(archive.map(entry => [entry.url, entry]));
export const newPostUrl = /^\/posts\/\?id=[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const fields = "url, title, section, minutes, version, updated, hidden";

function present(row, manage) {
  if (row.hidden && !manage) return { url: row.url, hidden: true };
  return { ...row, hidden: Boolean(row.hidden) };
}

function validText(value, max) {
  return typeof value === "string" && value.length <= max && value.trim() && !value.includes("\0");
}

export async function posts(request, db, user, headers) {
  const empty = status => new Response(null, { status, headers });
  const query = new URL(request.url).searchParams;
  const manage = query.has("manage");
  if ((manage || request.method === "POST") && user?.id !== OWNER_ID) return empty(user ? 403 : 401);
  if (manage && query.get("manage") !== "1") return empty(400);

  if (request.method === "GET") {
    const url = query.get("url");
    const q = query.get("q")?.trim();
    if (q) {
      if (url !== null || !validText(q, 500)) return empty(400);
      const { results } = await db.prepare(`
        SELECT ${fields}, substr(body, max(1, instr(lower(body), lower(?)) - 50), 150) AS snippet
        FROM posts WHERE hidden = 0 AND (instr(lower(title), lower(?)) OR instr(lower(body), lower(?)))
        ORDER BY updated DESC`).bind(q, q, q).all();
      return Response.json({ posts: results.map(row => present(row, false)) }, { headers });
    }
    if (url !== null) {
      if (!originals.has(url) && !newPostUrl.test(url)) return empty(404);
      const row = await db.prepare("SELECT * FROM posts WHERE url = ?").bind(url).first();
      if (!row || (row.hidden && !manage)) return empty(404);
      return Response.json({ post: present(row, manage) }, { headers });
    }
    const { results } = await db.prepare(`SELECT ${fields} FROM posts ORDER BY updated DESC`).all();
    return Response.json({ posts: results.map(row => present(row, manage)) }, { headers });
  }

  // Bound the encoded request too, allowing six bytes per escaped UTF-16 unit.
  if (!request.body) return empty(400);
  let data;
  try {
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let bytes = 0, text = "";
    for await (const chunk of request.body) {
      bytes += chunk.length;
      if (bytes > 1250000) return empty(413);
      text += decoder.decode(chunk, { stream: true });
    }
    data = JSON.parse(text + decoder.decode());
  } catch {
    return empty(400);
  }
  const { action, url, version, title, section, body } = data ?? {};
  const allowed = ["action", "url", "version"];
  if (action === "save") allowed.push("title", "section", "body");
  if (!data || Object.keys(data).some(key => !allowed.includes(key))) return empty(400);
  const original = originals.get(url);
  const create = url === undefined;
  if (create) {
    if (action !== "save" || version !== undefined) return empty(400);
  } else {
    if (typeof url !== "string" || (!original && !newPostUrl.test(url)) ||
        !Number.isSafeInteger(version) || version < (original ? 0 : 1)) return empty(400);
  }

  if (action === "restore" || action === "delete") {
    if ((action === "restore") !== Boolean(original)) return empty(400);
    const result = await db.prepare("DELETE FROM posts WHERE url = ? AND version = ?").bind(url, version).run();
    return empty(result.meta.changes ? 204 : 409);
  }

  const hide = action === "hide";
  const fixedSection = original?.url.split("/")[1];
  if (hide) {
    if (!original) return empty(400);
  } else if (action !== "save" || !validText(title, 120) || !validText(body, 200000) ||
      !["learning", "research"].includes(section) || (original && section !== fixedSection)) {
    return empty(400);
  }

  // Match scripts/build-archive-index.mjs, counting the Markdown source.
  const words = body?.match(/\p{Script=Han}|[[\p{L}\p{N}]--\p{Script=Han}]+/gv)?.length ?? 0;
  const minutes = hide ? null : Math.max(1, Math.ceil(words / 350));
  const updated = new Date().toISOString();
  let row;
  if (create || version === 0) {
    // Start each override at a random 52-bit version, even after restoring within one millisecond.
    row = await db.prepare(`
      INSERT INTO posts (url, title, section, body, minutes, version, updated, hidden)
      VALUES (?, ?, ?, ?, ?, 1 + (random() & 4503599627370495), ?, ?) ON CONFLICT(url) DO NOTHING RETURNING *`)
      .bind(create ? "/posts/?id=" + crypto.randomUUID() : url, hide ? original.title : title.trim(),
        hide ? fixedSection : section, hide ? null : body, minutes ?? original.minutes, updated, Number(hide)).first();
  } else {
    row = await db.prepare(`
      UPDATE posts SET title = coalesce(?, title), section = coalesce(?, section),
        body = coalesce(?, body), minutes = coalesce(?, minutes),
        hidden = ?, updated = ?, version = version + 1
      WHERE url = ? AND version = ? RETURNING *`)
      .bind(hide ? null : title.trim(), hide ? null : section, hide ? null : body,
        minutes, Number(hide), updated, url, version).first();
  }
  if (!row) return empty(409);
  return hide ? empty(204) : Response.json({ post: present(row, true) }, { headers });
}
