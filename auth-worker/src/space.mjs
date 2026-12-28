import { originals, newPostUrl } from "./posts.mjs";
import { readPayload } from "./discussion.mjs";

function bookmark(value) {
  return typeof value === "string" && value.length <= 500 && value.trim() && !value.includes("\0");
}

export async function space(request, db, user, headers) {
  const empty = status => new Response(null, { status, headers });
  if (request.method === "GET") {
    const url = new URL(request.url).searchParams.get("url");
    if (url !== null) {
      const legacy = originals.has(url);
      if (!legacy && !newPostUrl.test(url)) return empty(404);
      const row = await db.prepare(`SELECT article AS url, title, progress, favorite, chapter, anchor, r.updated
        FROM (SELECT ? AS path) LEFT JOIN posts ON posts.url = path
        LEFT JOIN reading r ON article = path AND github_id = ?
        WHERE coalesce(posts.hidden = 0, ?)`).bind(url, user.id, Number(legacy)).first();
      if (!row) return empty(404);
      const reading = row.url ? [{ ...row, title: row.title ?? originals.get(url).title, favorite: Boolean(row.favorite) }] : [];
      return Response.json({ reading }, { headers });
    }
    const query = sql => db.prepare(sql).bind(user.id);
    const [reading, comments, likes, notifications] = await db.batch([
      query(`SELECT article AS url, title, progress, favorite, chapter, anchor, r.updated
        FROM reading r LEFT JOIN posts ON url = article
        WHERE github_id = ? AND coalesce(hidden, 0) = 0 ORDER BY r.updated DESC`),
      query(`SELECT article AS url, title, id, c.body, created_at AS createdAt
        FROM comments c LEFT JOIN posts ON url = article
        WHERE github_id = ? AND c.hidden = 0 AND coalesce(posts.hidden, 0) = 0 ORDER BY id DESC`),
      query(`SELECT article AS url, title FROM likes LEFT JOIN posts ON url = article
        WHERE github_id = ? AND coalesce(hidden, 0) = 0 ORDER BY likes.rowid DESC`),
      query(`SELECT c.article AS url, title, n.id, n.comment_id AS commentId, n.kind,
          n.login, n.created_at AS createdAt, n.read
        FROM notifications n JOIN comments c ON c.id = n.comment_id
        LEFT JOIN comments p ON p.id = n.parent_id LEFT JOIN posts ON url = c.article
        WHERE recipient = ? AND c.hidden = 0 AND coalesce(p.hidden, 0) = 0
          AND coalesce(posts.hidden, 0) = 0 ORDER BY n.id DESC`),
    ]);
    // A missing database row is public only for a static archive entry.
    const articles = batch => batch.results
      .filter(row => originals.has(row.url) || (newPostUrl.test(row.url) && row.title !== null))
      .map(row => ({ ...row, title: row.title ?? originals.get(row.url).title }));
    return Response.json({
      reading: articles(reading).map(row => ({ ...row, favorite: Boolean(row.favorite) })),
      comments: articles(comments), likes: articles(likes),
      notifications: articles(notifications).map(row => ({ ...row, read: Boolean(row.read) })),
    }, { headers });
  }

  const data = await readPayload(request);
  if (data === 413) return empty(413);
  const { url, progress, favorite, chapter, anchor, read } = data ?? {};
  const count = Object.keys(data ?? {}).length;
  if (count === 1 && Number.isSafeInteger(read) && read > 0) {
    await db.prepare("UPDATE notifications SET read = 1 WHERE recipient = ? AND id <= ? AND read = 0")
      .bind(user.id, read).run();
    return empty(204);
  }
  let fields, values;
  if (count === 2 && Number.isInteger(progress) && progress >= 0 && progress <= 100) {
    fields = ["progress"];
    values = [progress];
  } else if (count === 2 && typeof favorite === "boolean") {
    fields = ["favorite"];
    values = [Number(favorite)];
  } else if (count === 3 && ((chapter === null && anchor === null) || (bookmark(chapter) && bookmark(anchor)))) {
    fields = ["chapter", "anchor"];
    values = [chapter, anchor];
  } else return empty(400);
  if (typeof url !== "string") return empty(400);
  const legacy = originals.has(url);
  if (!legacy && !newPostUrl.test(url)) return empty(404);
  const result = await db.prepare(`
    INSERT INTO reading (github_id, article, updated, ${fields.join(", ")})
    SELECT ?, ?, ?, ${fields.map(() => "?").join(", ")}
    WHERE coalesce((SELECT hidden = 0 FROM posts WHERE url = ?), ?)
    ON CONFLICT(github_id, article) DO UPDATE SET updated = excluded.updated,
      ${fields.map(field => field + " = excluded." + field).join(", ")}`)
    .bind(user.id, url, Date.now(), ...values, url, Number(legacy)).run();
  return empty(result.meta.changes ? 204 : 404);
}
