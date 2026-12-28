import { newPostUrl, originals } from "./posts.mjs";

export async function history(request, db, headers) {
  const empty = status => new Response(null, { status, headers });
  const query = new URL(request.url).searchParams;
  const url = query.get("url");
  if (!originals.has(url) && !newPostUrl.test(url)) return empty(404);
  const version = query.get("version");
  if (version === null) {
    const { results } = await db.prepare(
      "SELECT version, title, updated FROM post_history WHERE url = ? ORDER BY version DESC"
    ).bind(url).all();
    return Response.json({ versions: results }, { headers });
  }
  if (!/^[1-9]\d*$/.test(version) || !Number.isSafeInteger(Number(version))) return empty(400);
  const post = await db.prepare(
    "SELECT title, section, body, updated, version FROM post_history WHERE url = ? AND version = ?"
  ).bind(url, Number(version)).first();
  return post ? Response.json({ post }, { headers }) : empty(404);
}

// Canvas exports a single still frame, optionally with alpha and color profile chunks.
function isWebp(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const tag = offset => String.fromCharCode(...bytes.subarray(offset, offset + 4));
  const size = offset => view.getUint32(offset, true);
  if (bytes.length < 26 || tag(0) !== "RIFF" || size(4) !== bytes.length - 8 || tag(8) !== "WEBP") return false;
  let frame = false;
  for (let i = 12; i < bytes.length;) {
    if (i + 8 > bytes.length) return false;
    const type = tag(i), length = size(i + 4);
    const start = i + 8;
    i = start + length + (length % 2);
    if (i > bytes.length) return false;
    if (type === "VP8 " || type === "VP8L") {
      if (frame) return false;
      if (type === "VP8 " && (length <= 10 || tag(start + 3).slice(0, 3) !== "\x9d\x01\x2a")) return false;
      if (type === "VP8L" && (length <= 5 || bytes[start] !== 0x2f)) return false;
      frame = true;
    } else if (!["VP8X", "ALPH", "ICCP", "EXIF", "XMP "].includes(type)) return false;
  }
  return frame;
}

export async function upload(request, db, headers) {
  const empty = status => new Response(null, { status, headers });
  if (!request.body) return empty(400);
  const buffer = new Uint8Array(900000);
  let length = 0;
  for await (const chunk of request.body) {
    if (length + chunk.length > buffer.length) return empty(413);
    buffer.set(chunk, length);
    length += chunk.length;
  }
  if (!isWebp(buffer.subarray(0, length))) return empty(415);
  const id = crypto.randomUUID();
  await db.prepare("INSERT INTO media (id, data) VALUES (?, ?)").bind(id, buffer.slice(0, length)).run();
  return Response.json({ url: "https://snowstorm-auth.2971234387.workers.dev/media/" + id }, { headers });
}

export async function image(id, db) {
  const row = await db.prepare("SELECT data FROM media WHERE id = ?").bind(id).first();
  if (!row) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(row.data), { headers: {
    "Content-Type": "image/webp",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
    "Cache-Control": "public, max-age=31536000, immutable",
  } });
}
