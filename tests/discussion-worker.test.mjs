import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import archive from "../assets/archive-index.json" with { type: "json" };
import worker from "../auth-worker/src/index.mjs";

const [article, other] = archive.map(entry => entry.url);
const comment = { action: "comment", body: " <b>hello</b> " };
const like = { action: "like", liked: true };
const remove = { action: "delete", id: 1 };

function setup(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  for (const file of ["0001_sessions", "0002_discussion"]) {
    db.exec(readFileSync(new URL("../auth-worker/migrations/" + file + ".sql", import.meta.url), "utf8"));
  }
  const DB = {
    prepare(sql) {
      const stmt = db.prepare(sql);
      return { bind: (...args) => ({
        first: () => stmt.get(...args),
        all: () => ({ results: stmt.all(...args) }),
        run: () => ({ meta: stmt.run(...args) }),
      }) };
    },
  };
  function session(id, login, expires = Date.now() + 3600000) {
    const token = String(id).padStart(43, "a");
    db.prepare("INSERT INTO sessions VALUES (?, ?, ?, ?)")
      .run(createHash("sha256").update(token).digest("hex"), id, login, expires);
    return "Bearer " + token;
  }
  function request(auth, data, path = article, params = {}, options = {}) {
    const url = "https://example.org/discussion?" + new URLSearchParams({ article: path, ...params });
    const headers = new Headers({ Origin: "https://snowstorm-121.github.io", "Content-Type": "application/json" });
    if (auth !== null) headers.set("Authorization", auth);
    return worker.fetch(new Request(url, {
      headers, method: data ? "POST" : "GET", body: JSON.stringify(data), ...options,
    }), { DB, GITHUB_CLIENT_ID: "client", GITHUB_CLIENT_SECRET: "secret" });
  }
  return { request, session, alice: session(1, "alice"), bob: session(2, "snowstorm-121") };
}

test("discussion checks public paths, auth, preflight and input before writing", async t => {
  const { request, alice, session } = setup(t);
  const preflight = await request(null, undefined, article, {}, { method: "OPTIONS" });
  assert.equal(preflight.headers.get("Access-Control-Allow-Methods"), "GET, POST");
  assert.equal((await request(null, undefined, "/journal/")).status, 404);
  assert.equal((await request(null, undefined, article, { before: "1.5" })).status, 400);
  for (const auth of ["", "bad", session(3, "expired", 0)]) assert.equal((await request(auth)).status, 401);
  for (const data of [like, comment, remove]) assert.equal((await request(null, data)).status, 401);
  assert.equal((await request(alice, comment, article, {}, { body: "{" })).status, 400);
  assert.equal((await request(alice, comment, article, {}, {
    headers: { Origin: "https://snowstorm-121.github.io", Authorization: alice, "Content-Type": "text/plain" },
  })).status, 415);
  for (const data of [{}, { ...like, liked: 1 }, { ...remove, id: -1 }, { ...comment, body: " " },
    { ...comment, body: "😀".repeat(501) }]) assert.equal((await request(alice, data)).status, 400);
  assert.equal((await request(alice, { ...comment, ignored: "雪".repeat(8000) })).status, 413);
  assert.equal((await request(alice, { ...comment, body: "😀".repeat(500) })).status, 204);
});

test("likes are per article, private and idempotent", async t => {
  const { request, alice, bob } = setup(t);
  for (const auth of [alice, alice, bob]) assert.equal((await request(auth, like)).status, 204);
  const guest = await request(null);
  assert.equal(guest.headers.get("Cache-Control"), "no-store");
  assert.deepEqual(await guest.json(), { user: null, likes: 2, liked: false, total: 0, comments: [], more: false });
  assert.equal((await (await request(alice, undefined, other)).json()).likes, 0);
  for (let i = 0; i < 2; i++) assert.equal((await request(alice, { ...like, liked: false })).status, 204);
  assert.equal((await (await request(alice)).json()).liked, false);
  const state = await (await request(bob)).json();
  assert.equal(state.likes, 1);
  assert.equal(state.liked, true);
});

test("delete uses GitHub id and article, posting cooldown survives deletion", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: 1700000000000 });
  const { request, alice, bob } = setup(t);
  const posts = await Promise.all([request(alice, comment), request(alice, comment)]);
  assert.deepEqual(posts.map(r => r.status).sort(), [204, 429]);
  const state = await (await request(alice)).json();
  assert.deepEqual(state.user, { id: 1, login: "alice" });
  assert.deepEqual(state.comments, [{ id: 1, githubId: 1, login: "alice", createdAt: Date.now(),
    body: "<b>hello</b>", canDelete: true }]);
  assert.equal((await (await request(bob)).json()).comments[0].canDelete, false);
  assert.equal((await request(bob, remove)).status, 403);
  assert.equal((await request(alice, remove, other)).status, 403);
  assert.equal((await request(alice, remove)).status, 204);
  assert.equal((await (await request(null)).json()).total, 0);
  t.mock.timers.tick(9999);
  assert.equal((await request(alice, comment, other)).status, 429);
  t.mock.timers.tick(1);
  assert.equal((await request(alice, comment, other)).status, 204);
});

test("cursor returns newest first and total across pages", async t => {
  const { request, session } = setup(t);
  for (let i = 3; i <= 23; i++) assert.equal((await request(session(i, "user" + i), comment)).status, 204);
  const first = await (await request(null)).json();
  assert.equal(first.more, true);
  assert.equal(first.comments.length, 20);
  assert.equal(first.comments[0].id, 21);
  assert.equal(first.comments[0].canDelete, false);
  const last = await (await request(null, undefined, article, { before: first.comments.at(-1).id })).json();
  assert.equal(last.more, false);
  assert.equal(last.total, 21);
  assert.deepEqual(last.comments.map(row => row.id), [1]);
});

test("site owner can moderate by numeric id even after renaming", async t => {
  const { request, session, alice } = setup(t);
  const owner = session(131848509, "renamed");
  assert.equal((await request(alice, comment)).status, 204);
  assert.equal((await (await request(owner)).json()).comments[0].canDelete, true);
  assert.equal((await request(owner, remove)).status, 204);
});
