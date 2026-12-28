import { OWNER_ID, originals, newPostUrl } from "./posts.mjs";

const MAX_BYTES = 8192;

export async function discussion(request, db, user, headers) {
  const empty = status => new Response(null, { status, headers });
  const query = new URL(request.url).searchParams;
  const article = query.get("article");
  const legacy = originals.has(article);
  if (!legacy && !newPostUrl.test(article)) return empty(404);
  const post = await db.prepare("SELECT hidden FROM posts WHERE url = ?").bind(article).first();
  if (post?.hidden || (!legacy && !post)) return empty(404);
  const owner = user?.id === OWNER_ID;

  if (request.method === "GET") {
    const cursor = query.get("before");
    if (cursor !== null && (!/^[1-9]\d*$/.test(cursor) || !Number.isSafeInteger(Number(cursor)))) {
      return empty(400);
    }
    const visible = owner ? "" : " AND hidden = 0";
    const { likes, liked, total } = await db.prepare(`
      SELECT COUNT(*) AS likes, COUNT(CASE WHEN github_id = ? THEN 1 END) AS liked,
        (SELECT COUNT(*) FROM comments WHERE article = ?${visible}) AS total
      FROM likes WHERE article = ?`).bind(user?.id ?? null, article, article).first();
    const rows = clause => db.prepare(`
      SELECT c.id, c.pinned, c.featured, c.hidden, c.github_id AS githubId, c.login, c.body, c.created_at AS createdAt,
        c.parent_id AS parentId, p.login AS parentLogin, substr(p.body, 1, 100) AS excerpt,
        (SELECT COUNT(*) FROM comment_likes WHERE comment_id = c.id) AS likes,
        EXISTS (SELECT 1 FROM comment_likes WHERE comment_id = c.id AND github_id = ?) AS liked
      FROM comments c LEFT JOIN comments p ON p.id = c.parent_id AND p.article = c.article
        ${owner ? "" : "AND p.hidden = 0"}
      WHERE c.article = ? ${owner ? "" : "AND c.hidden = 0"} AND ${clause}`);
    const [page, pins] = await db.batch([
      rows("c.pinned = 0 AND c.id < ? ORDER BY c.id DESC LIMIT 21")
        .bind(user?.id ?? null, article, cursor === null ? Number.MAX_SAFE_INTEGER : Number(cursor)),
      ...(cursor === null ? [rows("c.pinned = 1 ORDER BY c.id DESC").bind(user?.id ?? null, article)] : []),
    ]);
    const results = [...(pins?.results ?? []), ...page.results.slice(0, 20)];
    const comments = results.map(({ parentId, parentLogin, excerpt, liked, pinned, featured, hidden, ...row }) => ({
      ...row, liked: Boolean(liked), canDelete: owner || row.githubId === user?.id,
      pinned: Boolean(pinned), featured: Boolean(featured), hidden: Boolean(hidden),
      replyTo: parentId === null ? null : { id: parentId, login: parentLogin, excerpt },
    }));
    return Response.json({ user, likes, liked: Boolean(liked), total, comments, more: page.results.length > 20 }, { headers });
  }

  if (!user) return empty(401);
  const data = await readPayload(request);
  if (data === 413) return empty(413);
  const { action, liked, body, id } = data ?? {};
  // Recheck visibility inside inserts in case the article disappeared during upload.
  const active = "coalesce((SELECT hidden = 0 FROM posts WHERE url = ?), ?)";
  if (action === "like" && typeof liked === "boolean") {
    if (liked) {
      await db.prepare(`INSERT OR IGNORE INTO likes (article, github_id) SELECT ?, ? WHERE ${active}`)
        .bind(article, user.id, article, Number(legacy)).run();
    } else {
      await db.prepare("DELETE FROM likes WHERE article = ? AND github_id = ?").bind(article, user.id).run();
    }
    return empty(204);
  }
  const validId = Number.isSafeInteger(id) && id > 0;
  if (["pin", "feature", "hide"].includes(action)) {
    if (!owner) return empty(403);
    if (!validId || typeof data.value !== "boolean") return empty(400);
    const column = { pin: "pinned", feature: "featured", hide: "hidden" }[action];
    const result = await db.prepare(`UPDATE comments SET ${column} = ? WHERE id = ? AND article = ?`)
      .bind(Number(data.value), id, article).run();
    return empty(result.meta.changes ? 204 : 404);
  }
  if (action === "commentLike" && validId && typeof liked === "boolean") {
    const target = "SELECT id FROM comments WHERE id = ? AND article = ? AND github_id <> ? AND hidden = 0";
    const change = liked
      ? `INSERT OR IGNORE INTO comment_likes (comment_id, github_id, login, created_at) SELECT id, ?, ?, ? FROM (${target})`
      : `DELETE FROM comment_likes WHERE github_id = ? AND comment_id IN (${target})`;
    const [, state] = await db.batch([
      db.prepare(change).bind(user.id, ...(liked ? [user.login, Date.now()] : []), id, article, user.id),
      db.prepare(`
        SELECT c.github_id AS author, COUNT(l.github_id) AS likes,
          COUNT(CASE WHEN l.github_id = ? THEN 1 END) AS liked
        FROM comments c LEFT JOIN comment_likes l ON l.comment_id = c.id
        WHERE c.id = ? AND c.article = ? AND c.hidden = 0 GROUP BY c.id`).bind(user.id, id, article),
    ]);
    const row = state.results[0];
    if (!row) return empty(404);
    if (row.author === user.id) return empty(403);
    return Response.json({ likes: row.likes, liked: Boolean(row.liked) }, { headers });
  }
  if ((action === "comment" || (action === "reply" && validId)) && typeof body === "string") {
    const parent = action === "reply" ? id : null;
    const text = body.trim();
    if (!text || text.length > 1000) return empty(400);
    const now = Date.now();
    const result = await db.prepare(`
      INSERT INTO comments (article, github_id, login, body, created_at, parent_id)
      SELECT ?, ?, ?, ?, ?, ?
      WHERE ${active} AND (? IS NULL OR EXISTS (SELECT 1 FROM comments WHERE id = ? AND article = ? AND hidden = 0))
        AND NOT EXISTS
        (SELECT 1 FROM comment_times WHERE github_id = ? AND posted_at > ?)`)
      .bind(article, user.id, user.login, text, now, parent, article, Number(legacy),
        parent, parent, article, user.id, now - 10000).run();
    if (!result.meta.changes && parent !== null) {
      const found = await db.prepare("SELECT 1 FROM comments WHERE id = ? AND article = ? AND hidden = 0").bind(parent, article).first();
      if (!found) return empty(404);
    }
    return empty(result.meta.changes ? 204 : 429);
  }
  if (action === "delete" && validId) {
    const result = await db.prepare("DELETE FROM comments WHERE article = ? AND id = ? AND ((github_id = ? AND hidden = 0) OR ? = 1)")
      .bind(article, id, user.id, Number(owner)).run();
    return empty(result.meta.changes ? 204 : 403);
  }
  return empty(400);
}

export async function readPayload(request) {
  if (!request.body) return null;
  const bytes = new Uint8Array(MAX_BYTES);
  let size = 0;
  for await (const chunk of request.body) {
    if (size + chunk.length > MAX_BYTES) return 413;
    bytes.set(chunk, size);
    size += chunk.length;
  }
  let data;
  try {
    data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size)));
  } catch {
    return null;
  }
  return typeof data === "object" ? data : null;
}
