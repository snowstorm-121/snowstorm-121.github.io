import { margins, bottles } from "./readers.mjs";
import { space } from "./space.mjs";
import { history, upload, image } from "./writer.mjs";
import { OWNER_ID, posts } from "./posts.mjs";
import { discussion } from "./discussion.mjs";

const ORIGIN = "https://snowstorm-121.github.io";
const SESSION_MS = 12 * 60 * 60 * 1000;

async function hashToken(token) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
}

async function githubUser(env, code, verifier) {
  const exchange = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    redirect: "manual",
    headers: { Accept: "application/json" },
    body: new URLSearchParams({
      client_id: env.GITHUB_CLIENT_ID,
      client_secret: env.GITHUB_CLIENT_SECRET,
      redirect_uri: ORIGIN + "/",
      code,
      code_verifier: verifier,
    }),
  });
  if (!exchange.ok) return null;
  const { access_token, scope = "" } = await exchange.json();
  if (typeof access_token !== "string" || !access_token || scope !== "") return null;

  const profile = await fetch("https://api.github.com/user", {
    redirect: "manual",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: "Bearer " + access_token,
      "User-Agent": "snowstorm-auth",
    },
  });
  if (!profile.ok) return null;
  const { id, login } = await profile.json();
  if (!Number.isSafeInteger(id) || id <= 0 || typeof login !== "string" ||
      !/^[a-z0-9][a-z0-9-]{0,38}$/i.test(login)) return null;
  return { id, login };
}

export default {
  async fetch(request, env) {
    const headers = { "Cache-Control": "no-store", Vary: "Origin" };
    const empty = status => new Response(null, { status, headers });
    const path = new URL(request.url).pathname;
    if (request.method === "GET" && /^\/media\/[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(path)) {
      return image(path.slice(7), env.DB).catch(() => empty(503));
    }
    if (request.headers.get("Origin") !== ORIGIN) return empty(403);
    headers["Access-Control-Allow-Origin"] = ORIGIN;

    const methods = {
      "/history": ["GET"],
      "/media": ["POST"],
      "/config": ["GET"],
      "/session": ["GET", "POST", "DELETE"],
      "/margins": ["GET", "POST"],
      "/bottles": ["GET", "POST"],
      "/space": ["GET", "POST"],
      "/posts": ["GET", "POST"],
      "/discussion": ["GET", "POST"],
    }[path];
    if (!methods) return empty(404);
    if (request.method === "OPTIONS") {
      headers["Access-Control-Allow-Methods"] = methods.join(", ");
      headers["Access-Control-Allow-Headers"] = "Authorization, Content-Type";
      return empty(204);
    }
    if (!methods.includes(request.method)) return empty(405);
    const { DB, GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET } = env;
    if (!DB || !GITHUB_CLIENT_ID || !GITHUB_CLIENT_SECRET) return empty(503);
    if (path === "/config") return Response.json({ clientId: GITHUB_CLIENT_ID }, { headers });

    try {
      if (request.method === "POST") {
        const type = request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase();
        if (type !== (path === "/media" ? "image/webp" : "application/json")) return empty(415);
      }
      if (path === "/session" && request.method === "POST") {
        const { code, verifier } = await request.json().catch(() => null) ?? {};
        if (typeof code !== "string" || !/^[a-z0-9_-]{1,256}$/i.test(code) ||
            typeof verifier !== "string" || !/^[a-z0-9._~-]{43,128}$/i.test(verifier)) {
          return empty(400);
        }
        const user = await githubUser(env, code, verifier);
        if (!user) return empty(401);

        const token = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
          .replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
        const now = Date.now();
        const expiresAt = now + SESSION_MS;
        await DB.prepare("DELETE FROM sessions WHERE expires_at <= ?").bind(now).run();
        await DB.prepare("INSERT INTO sessions (token_hash, github_id, login, expires_at) VALUES (?, ?, ?, ?)")
          .bind(await hashToken(token), user.id, user.login, expiresAt).run();
        return Response.json({ token, user, expiresAt }, { headers });
      }

      if (path === "/posts" && !request.headers.has("Authorization")) {
        return await posts(request, DB, null, headers);
      }
      if (path === "/discussion" && !request.headers.has("Authorization")) {
        return await discussion(request, DB, null, headers);
      }
      const token = /^Bearer ([A-Za-z0-9_-]{43})$/i.exec(request.headers.get("Authorization"))?.[1];
      if (!token) return empty(401);
      const hash = await hashToken(token);
      if (request.method === "DELETE") {
        const result = await DB.prepare("DELETE FROM sessions WHERE token_hash = ? AND expires_at > ?")
          .bind(hash, Date.now()).run();
        return empty(result.meta.changes ? 204 : 401);
      }
      const row = await DB.prepare("SELECT github_id AS id, login, expires_at AS expiresAt FROM sessions WHERE token_hash = ? AND expires_at > ?")
        .bind(hash, Date.now()).first();
      if (!row) return empty(401);
      const { expiresAt, ...user } = row;
      if (path === "/history" || path === "/media") {
        if (user.id !== OWNER_ID) return empty(403);
        return path === "/history" ? await history(request, DB, headers) : await upload(request, DB, headers);
      }
      if (path === "/margins") return await margins(request, DB, user, headers);
      if (path === "/bottles") return await bottles(request, DB, user, headers);
      if (path === "/space") return await space(request, DB, user, headers);
      if (path === "/posts") return await posts(request, DB, user, headers);
      if (path === "/discussion") return await discussion(request, DB, user, headers);
      return Response.json({ user, expiresAt }, { headers });
    } catch {
      return empty(503);
    }
  },
};
