import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import worker from "../auth-worker/src/index.mjs";

const origin = "https://snowstorm-121.github.io";
const user = { id: 123, login: "snowstorm-121" };
const credentials = { code: "temporary-code", verifier: "a".repeat(43) };

function setup(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(readFileSync(new URL("../auth-worker/migrations/0001_sessions.sql", import.meta.url), "utf8"));
  const env = {
    GITHUB_CLIENT_ID: "client",
    GITHUB_CLIENT_SECRET: "secret",
    DB: {
      prepare(sql) {
        const stmt = db.prepare(sql);
        return { bind: (...args) => ({
          first: () => stmt.get(...args),
          run: () => ({ meta: stmt.run(...args) }),
        }) };
      },
    },
  };
  const calls = [];
  const replies = [{ access_token: "github-token", scope: "" }, { ...user, email: "private" }];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, ...options });
    const reply = replies.shift();
    return reply instanceof Response ? reply : Response.json(reply);
  });
  const request = (method, path = "/session", headers = {}, body) =>
    worker.fetch(new Request("https://snowstorm-auth.2971234387.workers.dev" + path, {
      method, headers: { Origin: origin, ...headers }, body,
    }), env);
  const login = (data = credentials) => request("POST", "/session", {
    "Content-Type": "application/json",
  }, JSON.stringify(data));
  return { request, login, env, db, calls, replies };
}

test("origin, preflight, configuration and cache controls", async (t) => {
  const { request, env } = setup(t);
  for (const method of ["OPTIONS", "GET", "DELETE", "POST"]) {
    const denied = await request(method, "/session", { Origin: origin + ".evil.example" });
    assert.equal(denied.status, 403);
    assert.equal(denied.headers.get("Access-Control-Allow-Origin"), null);
    assert.equal(denied.headers.get("Cache-Control"), "no-store");
  }
  const preflight = await request("OPTIONS", "/session", {
    "Access-Control-Request-Method": "DELETE",
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("Access-Control-Allow-Origin"), origin);
  assert.match(preflight.headers.get("Access-Control-Allow-Headers"), /authorization/i);
  assert.match(preflight.headers.get("Access-Control-Allow-Methods"), /DELETE/);
  assert.deepEqual(await (await request("GET", "/config")).json(), { clientId: "client" });
  delete env.GITHUB_CLIENT_SECRET;
  assert.equal((await request("GET", "/config")).status, 503);
});

test("PKCE exchange, minimal profile, hashed session, restore and logout", async (t) => {
  const { login, calls, db, request } = setup(t);
  const start = Date.now();
  const response = await login();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  const data = await response.json();
  const { token } = data;
  assert.match(token, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(calls[0].url, "https://github.com/login/oauth/access_token");
  assert.equal(calls[0].method, "POST");
  assert.deepEqual(calls.map(call => call.redirect), ["manual", "manual"]);
  assert.deepEqual(Object.fromEntries(new URLSearchParams(calls[0].body)), {
    client_id: "client", client_secret: "secret", redirect_uri: origin + "/",
    code: credentials.code, code_verifier: credentials.verifier,
  });
  assert.equal(calls[1].url, "https://api.github.com/user");
  assert.equal(new Headers(calls[1].headers).get("Authorization"), "Bearer github-token");
  const row = db.prepare("SELECT * FROM sessions").get();
  assert.deepEqual({ ...row }, {
    token_hash: createHash("sha256").update(token).digest("hex"),
    github_id: user.id, login: user.login, expires_at: row.expires_at,
  });
  assert.deepEqual(data, { token, user, expiresAt: row.expires_at });
  assert.ok(row.expires_at >= start + 43200000 && row.expires_at <= Date.now() + 43200000);
  const auth = { Authorization: "Bearer " + token };
  assert.deepEqual(await (await request("GET", "/session", auth)).json(), { user, expiresAt: row.expires_at });
  assert.equal((await request("DELETE", "/session", auth)).status, 204);
  assert.equal((await request("GET", "/session", auth)).status, 401);
  assert.equal((await request("DELETE", "/session", auth)).status, 401);
  assert.equal(calls.length, 2);
});

for (const [step, name] of ["exchange", "profile"].entries()) {
  test("reject redirects during GitHub " + name, async (t) => {
    const { login, calls, replies, db } = setup(t);
    replies[step] = Response.redirect("https://example.org/");
    assert.equal((await login()).status, 401);
    assert.equal(calls.length, step + 1);
    assert.equal(calls[step].redirect, "manual");
    assert.equal(db.prepare("SELECT * FROM sessions").get(), undefined);
  });
}

test("reject scoped tokens before fetching the GitHub profile", async (t) => {
  const { login, calls, replies, db } = setup(t);
  replies[0].scope = "repo";
  assert.equal((await login()).status, 401);
  assert.deepEqual(calls.map(call => call.url), ["https://github.com/login/oauth/access_token"]);
  assert.equal(db.prepare("SELECT * FROM sessions").get(), undefined);
});

test("expired sessions fail and are cleaned up", async (t) => {
  const { login, db, request, replies } = setup(t);
  const { token } = await (await login()).json();
  db.exec("UPDATE sessions SET expires_at = 0");
  assert.equal((await request("GET", "/session", { Authorization: "Bearer " + token })).status, 401);
  replies.push({ access_token: "new-token" }, user);
  assert.equal((await login()).status, 200);
  assert.equal(db.prepare("SELECT count(*) AS n FROM sessions").get().n, 1);
});

test("reject malformed input before exchange, fail closed on invalid GitHub responses", async (t) => {
  const { login, calls, request, replies, db } = setup(t);
  for (const verifier of [null, "", "x".repeat(42), "x".repeat(129), "!".repeat(43)]) {
    assert.equal((await login({ ...credentials, verifier })).status, 400);
  }
  assert.equal((await request("POST", "/session", {}, JSON.stringify(credentials))).status, 415);
  assert.equal((await request("GET")).status, 401);
  assert.equal(calls.length, 0);
  replies.unshift({ error: "private" });
  replies[2] = { id: "123", login: "private" };
  replies.push({ access_token: "private" }, { id: 1, login: "<private>" });
  for (let i = 0; i < 3; i++) {
    const response = await login();
    assert.equal(response.status, 401);
    assert.doesNotMatch(await response.text(), /private|secret|github-token/);
  }
  assert.equal(db.prepare("SELECT * FROM sessions").get(), undefined);
});

test("storage errors never expose internal details or issue a session", async (t) => {
  const { env, login } = setup(t);
  env.DB.prepare = () => { throw new Error("private database details"); };
  const response = await login();
  assert.equal(response.status, 503);
  assert.equal(await response.text(), "");
  assert.equal(response.headers.get("Cache-Control"), "no-store");
});
