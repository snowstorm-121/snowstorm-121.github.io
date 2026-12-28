import archive from "../../assets/archive-index.json" with { type: "json" };

const articles = new Set(archive.map(entry => entry.url));
const OWNER_ID = 131848509;
const MAX_BYTES = 8192;

export async function discussion(request, db, user, headers) {
  const empty = status => new Response(null, { status, headers });
  const query = new URL(request.url).searchParams;
  const article = query.get("article");
  if (!articles.has(article)) return empty(404);
  const owner = user?.id === OWNER_ID;

  if (request.method === "GET") {
    const cursor = query.get("before");
    if (cursor !== null && (!/^[1-9]\d*$/.test(cursor) || !Number.isSafeInteger(Number(cursor)))) {
      return empty(400);
    }
    const { likes, liked, total } = await db.prepare(`
      SELECT COUNT(*) AS likes, COUNT(CASE WHEN github_id = ? THEN 1 END) AS liked,
        (SELECT COUNT(*) FROM comments WHERE article = ?) AS total
      FROM likes WHERE article = ?`).bind(user?.id ?? null, article, article).first();
    const { results } = await db.prepare(`
      SELECT id, github_id AS githubId, login, body, created_at AS createdAt
      FROM comments WHERE article = ? AND id < ? ORDER BY id DESC LIMIT 21`)
      .bind(article, cursor === null ? Number.MAX_SAFE_INTEGER : Number(cursor)).all();
    const comments = results.slice(0, 20).map(row => ({
      ...row, canDelete: owner || row.githubId === user?.id,
    }));
    return Response.json({ user, likes, liked: Boolean(liked), total, comments, more: results.length > 20 }, { headers });
  }

  if (!user) return empty(401);
  if (!request.body) return empty(400);
  const bytes = new Uint8Array(MAX_BYTES);
  let size = 0;
  for await (const chunk of request.body) {
    if (size + chunk.length > MAX_BYTES) return empty(413);
    bytes.set(chunk, size);
    size += chunk.length;
  }
  let data;
  try {
    data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size)));
  } catch {
    return empty(400);
  }
  const { action, liked, body, id } = data ?? {};
  if (action === "like" && typeof liked === "boolean") {
    await db.prepare(liked
      ? "INSERT OR IGNORE INTO likes (article, github_id) VALUES (?, ?)"
      : "DELETE FROM likes WHERE article = ? AND github_id = ?")
      .bind(article, user.id).run();
    return empty(204);
  }
  if (action === "comment" && typeof body === "string") {
    const text = body.trim();
    if (!text || text.length > 1000) return empty(400);
    const now = Date.now();
    const result = await db.prepare(`
      INSERT INTO comments (article, github_id, login, body, created_at)
      SELECT ?, ?, ?, ?, ? WHERE NOT EXISTS
        (SELECT 1 FROM comment_times WHERE github_id = ? AND posted_at > ?)`)
      .bind(article, user.id, user.login, text, now, user.id, now - 10000).run();
    return empty(result.meta.changes ? 204 : 429);
  }
  if (action === "delete" && Number.isSafeInteger(id) && id > 0) {
    const result = await db.prepare("DELETE FROM comments WHERE article = ? AND id = ? AND (github_id = ? OR ? = 1)")
      .bind(article, id, user.id, Number(owner)).run();
    return empty(result.meta.changes ? 204 : 403);
  }
  return empty(400);
}
