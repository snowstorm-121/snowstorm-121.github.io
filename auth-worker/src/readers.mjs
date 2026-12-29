import { OWNER_ID, originals, newPostUrl } from "./posts.mjs";
import { readPayload } from "./discussion.mjs";

const validId = id => Number.isSafeInteger(id) && id > 0;
const text = (value, max) => typeof value === "string" && value.length <= max && !value.includes("\0");

export async function margins(request, db, user, headers) {
  const empty = status => new Response(null, { status, headers });
  const url = new URL(request.url).searchParams.get("url");
  const legacy = Number(originals.has(url));
  if (!legacy && !newPostUrl.test(url)) return empty(404);
  const visible = "coalesce((SELECT hidden = 0 FROM posts WHERE url = ?), ?)";
  if (request.method === "GET") {
    const { results } = await db.prepare(`
      SELECT id, quote, position, color, body FROM (SELECT 1)
      LEFT JOIN margins ON article = ? AND github_id = ?
      WHERE ${visible} ORDER BY position, id`).bind(url, user.id, url, legacy).all();
    if (!results.length) return empty(404);
    return Response.json({ notes: results[0].id === null ? [] : results }, { headers });
  }

  const data = await readPayload(request);
  if (data === 413) return empty(413);
  const { action, id, quote, position, color, body = "" } = data ?? {};
  const target = `id = ? AND article = ? AND github_id = ? AND ${visible}`;
  if (action === "delete" && validId(id)) {
    const result = await db.prepare(`DELETE FROM margins WHERE ${target}`).bind(id, url, user.id, url, legacy).run();
    return empty(result.meta.changes ? 204 : 404);
  }
  if (action !== "save" || (id !== undefined && !validId(id)) || !text(quote, 500) || !quote.trim()
    || !Number.isSafeInteger(position) || position < 0 || !["gold", "blue", "rose"].includes(color)
    || !text(body, 1000)) return empty(400);
  const result = id
    ? await db.prepare(`UPDATE margins SET quote = ?, position = ?, color = ?, body = ? WHERE ${target}`)
      .bind(quote, position, color, body, id, url, user.id, url, legacy).run()
    : await db.prepare(`INSERT INTO margins (quote, position, color, body, article, github_id)
      SELECT ?, ?, ?, ?, ?, ? WHERE ${visible}`).bind(quote, position, color, body, url, user.id, url, legacy).run();
  return empty(result.meta.changes ? 204 : 404);
}

export async function bottles(request, db, user, headers) {
  const empty = status => new Response(null, { status, headers });
  const owner = user.id === OWNER_ID;
  if (request.method === "GET") {
    const { results } = await db.prepare(`
      SELECT id, login, body, state, parent_id AS parentId, github_id = ? AS mine
      FROM bottles WHERE ? = 1 OR github_id = ? OR state = 'public' ORDER BY id DESC`)
      .bind(user.id, Number(owner), user.id).all();
    return Response.json({ owner, bottles: results.map(row => ({ ...row, mine: Boolean(row.mine) })) }, { headers });
  }

  const data = await readPayload(request);
  if (data === 413) return empty(413);
  const { action, id, body, parentId = null } = data ?? {};
  if (action === "approve" && validId(id)) {
    if (!owner) return empty(403);
    const result = await db.prepare("UPDATE bottles SET state = 'public' WHERE id = ? AND state = 'pending'").bind(id).run();
    return empty(result.meta.changes ? 204 : 404);
  }
  if (action === "delete" && validId(id)) {
    const result = await db.prepare("DELETE FROM bottles WHERE id = ? AND (github_id = ? OR ? = 1)")
      .bind(id, user.id, Number(owner)).run();
    return empty(result.meta.changes ? 204 : 403);
  }
  if (action !== "send" || !text(body, 500) || !body.trim() || typeof data.public !== "boolean"
    || (parentId !== null && (!validId(parentId) || !data.public))) return empty(400);
  const now = Date.now();
  const root = "SELECT 1 FROM bottles WHERE id = ? AND state = 'public' AND parent_id IS NULL";
  const result = await db.prepare(`
    INSERT INTO bottles (github_id, login, body, state, parent_id, created_at)
    SELECT ?, ?, ?, ?, ?, ? WHERE (? IS NULL OR EXISTS (${root}))
    AND NOT EXISTS (SELECT 1 FROM bottle_times WHERE github_id = ? AND posted_at > ?)`)
    .bind(user.id, user.login, body.trim(), data.public ? "pending" : "private", parentId, now,
      parentId, parentId, user.id, now - 10000).run();
  if (result.meta.changes) return empty(204);
  if (parentId && !await db.prepare(root).bind(parentId).first()) return empty(404);
  return empty(429);
}
