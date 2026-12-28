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
  for (const file of ["0001_sessions", "0002_discussion", "0003_replies", "0004_posts", "0005_space"]) {
    db.exec(readFileSync(new URL("../auth-worker/migrations/" + file + ".sql", import.meta.url), "utf8"));
  }
  const DB = {
    batch: statements => statements.map(stmt => stmt.all()),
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
    const url = path === null ? "https://example.org/space?" + new URLSearchParams(params) : "https://example.org/discussion?" + new URLSearchParams({ article: path, ...params });
    const headers = new Headers({ Origin: "https://snowstorm-121.github.io", "Content-Type": "application/json" });
    if (auth !== null) headers.set("Authorization", auth);
    return worker.fetch(new Request(url, {
      headers, method: data ? "POST" : "GET", body: JSON.stringify(data), ...options,
    }), { DB, GITHUB_CLIENT_ID: "client", GITHUB_CLIENT_SECRET: "secret" });
  }
  return { db, request, space: (auth, data) => request(auth, data, null), session, alice: session(1, "alice"), bob: session(2, "snowstorm-121") };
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
    body: "<b>hello</b>", canDelete: true, pinned: false, featured: false, hidden: false, replyTo: null, likes: 0, liked: false }]);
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

const reply = { action: "reply", id: 1, body: " response " };
const heart = { action: "commentLike", id: 1, liked: true };

test("replies and comment likes require authentication and a valid same-article target", async t => {
  const { request, alice, bob } = setup(t);
  await request(alice, comment);
  for (const action of [reply, heart, { ...heart, liked: false }]) {
    assert.equal((await request(null, action)).status, 401);
    for (const id of [0, -1, 1.5, "1", undefined, 2 ** 53]) {
      assert.equal((await request(bob, { ...action, id })).status, 400);
    }
    assert.equal((await request(bob, action, other)).status, 404);
    assert.equal((await request(bob, { ...action, id: 2 })).status, 404);
  }
  for (const action of [{ ...heart, liked: 1 }, { ...reply, body: " " }, { ...reply, body: "x".repeat(1001) }]) {
    assert.equal((await request(bob, action)).status, 400);
  }
});

test("flat replies share posting cooldown and quote only the immediate surviving parent", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: 1700000000000 });
  const { request, alice, bob } = setup(t);
  const excerpt = "a".repeat(99) + "😀";
  await request(alice, { ...comment, body: excerpt + "tail" });
  assert.equal((await request(alice, reply)).status, 429);
  assert.equal((await request(bob, reply)).status, 204);
  assert.equal((await request(bob, comment)).status, 429);
  t.mock.timers.tick(10000);
  assert.equal((await request(alice, { ...reply, id: 2 })).status, 204);
  const { comments } = await (await request(null)).json();
  assert.deepEqual(comments.map(row => row.replyTo), [
    { id: 2, login: "snowstorm-121", excerpt: "response" },
    { id: 1, login: "alice", excerpt }, null,
  ]);
  await request(alice, remove);
  const state = await (await request(null)).json();
  assert.deepEqual(state.comments[1].replyTo, { id: 1, login: null, excerpt: null });
  assert.equal((await request(bob, reply)).status, 404);
});

test("comment and reply likes are private, per numeric ID and idempotent", async t => {
  const { db, request, session, alice, bob } = setup(t);
  await request(alice, comment);
  await request(bob, reply);
  const sameLogin = session(3, "alice");
  for (const liked of [true, false]) assert.equal((await request(alice, { ...heart, liked })).status, 403);
  for (const [auth, id, liked, likes] of [
    [bob, 1, true, 1], [bob, 1, true, 1], [sameLogin, 1, true, 2],
    [bob, 1, false, 1], [bob, 1, false, 1], [alice, 2, true, 1],
  ]) {
    const response = await request(auth, { ...heart, id, liked });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { likes, liked });
  }
  for (const auth of [null, alice, sameLogin]) {
    const state = await (await request(auth)).json();
    assert.equal(state.likes, 0);
    assert.deepEqual(state.comments.map(row => [row.likes, row.liked]), [[1, auth === alice], [1, auth === sameLogin]]);
  }
  assert.equal((await request(alice, remove)).status, 204);
  assert.deepEqual(db.prepare("SELECT comment_id FROM comment_likes").all().map(row => row.comment_id), [2]);
});

test("article sync returns only the signed-in reader's record for a visible URL", async t => {
  const { space, request, alice, bob, db } = setup(t);
  const get = (auth, url) => request(auth, undefined, null, { url });
  assert.equal((await get(null, article)).status, 401);
  assert.equal((await get(alice, "/living/")).status, 404);
  const url = "/posts/?id=12345678-1234-4123-8123-123456789abc";
  assert.equal((await get(alice, url)).status, 404);
  db.prepare("INSERT INTO posts VALUES (?, 'New', 'learning', 'text', 1, 1, '', 0)").run(url);
  assert.deepEqual(await (await get(alice, url)).json(), { reading: [] });
  await space(alice, { url, favorite: true });
  await space(alice, { url: article, progress: 23 });
  await space(bob, { url, progress: 44 });
  const { reading } = await (await space(alice)).json();
  assert.equal(reading.length, 2);
  for (const row of reading) assert.deepEqual(await (await get(alice, row.url)).json(), { reading: [row] });
  db.prepare("UPDATE posts SET hidden = 1 WHERE url = ?").run(url);
  assert.equal((await get(alice, url)).status, 404);
});

test("space authenticates and merges independent reading updates per account", async t => {
  const { space, alice, bob, request, db } = setup(t);
  const url = article;
  for (const data of [undefined, { url, favorite: true }]) assert.equal((await space(null, data)).status, 401);
  for (const data of [{ url, progress: -1 }, { url, progress: 101 }, { url, progress: 0.5 },
    { url, favorite: 1 }, { url, progress: 1, favorite: true }, { read: 0 }, { url, chapter: "A" },
    { url, favorite: true, github_id: 2 }]) assert.equal((await space(alice, data)).status, 400);
  assert.equal((await space(alice, { url: "/living/", progress: 1 })).status, 404);
  for (const patch of [{ progress: 45 }, { favorite: true }, { chapter: "A", anchor: "a" }]) {
    assert.equal((await space(alice, { url, ...patch })).status, 204);
  }
  await request(alice, like);
  await request(alice, comment);
  const state = await (await space(alice)).json();
  const title = archive[0].title;
  assert.deepEqual(state.likes, [{ url, title }]);
  assert.equal(state.comments[0].body, "<b>hello</b>");
  assert.ok(state.reading[0].updated > 0);
  assert.deepEqual(state.reading, [{ url, title, progress: 45, favorite: true,
    chapter: "A", anchor: "a", updated: state.reading[0].updated }]);
  const empty = { reading: [], comments: [], likes: [], notifications: [] };
  assert.deepEqual(await (await space(bob)).json(), empty);
  await space(alice, { url, chapter: null, anchor: null });
  assert.equal((await (await space(alice)).json()).reading[0].chapter, null);
  db.prepare("INSERT INTO posts VALUES (?, 'hidden', 'learning', NULL, 1, 1, '', 1)").run(url);
  assert.deepEqual(await (await space(alice)).json(), empty);
  assert.equal((await space(alice, { url, favorite: false })).status, 404);
});

test("notifications follow live replies and likes, and read state belongs to the recipient", async t => {
  const { space, request, session, alice, bob } = setup(t);
  const owner = session(131848509, "renamed");
  const inbox = async auth => (await (await space(auth)).json()).notifications;
  await request(alice, comment);
  await request(bob, reply);
  await request(bob, heart);
  await request(bob, heart);
  assert.deepEqual((await inbox(owner)).map(n => n.kind), ["comment"]);
  const items = await inbox(alice);
  assert.deepEqual(items.map(n => [n.kind, n.commentId, n.login, n.read]),
    [["like", 1, "snowstorm-121", false], ["reply", 2, "snowstorm-121", false]]);
  assert.equal((await space(alice, { read: items[1].id })).status, 204);
  assert.deepEqual((await inbox(alice)).map(n => n.read), [false, true]);
  assert.equal((await inbox(owner))[0].read, false);
  await request(bob, { ...heart, liked: false });
  assert.deepEqual((await inbox(alice)).map(n => n.kind), ["reply"]);
  await request(alice, remove);
  assert.deepEqual(await inbox(alice), []);
  assert.deepEqual(await inbox(owner), []);
});

test("only owner moderates, hidden comments cannot be quoted, liked or retrieved by author", async t => {
  const { space, request, session, alice, bob } = setup(t);
  const owner = session(131848509, "renamed");
  await request(alice, comment);
  await request(bob, reply);
  for (const action of ["feature", "pin", "hide"]) {
    const data = { action, id: 1, value: true };
    assert.equal((await request(bob, data)).status, 403);
    assert.equal((await request(owner, data, other)).status, 404);
    assert.equal((await request(owner, data)).status, 204);
  }
  const guest = await (await request(null)).json();
  assert.equal(guest.total, 1);
  assert.equal(guest.comments[0].replyTo.excerpt, null);
  assert.deepEqual((await (await space(alice)).json()).comments, []);
  assert.deepEqual((await (await space(alice)).json()).notifications, []);
  for (const data of [heart, reply]) assert.equal((await request(bob, data)).status, 404);
  const [pinned] = (await (await request(owner)).json()).comments;
  assert.ok(pinned.hidden && pinned.featured && pinned.pinned);
  await request(owner, { action: "hide", id: 1, value: false });
  for (let i = 3; i <= 22; i++) await request(session(i, "user" + i), comment);
  const first = await (await request(null)).json();
  assert.equal(first.comments[0].id, 1);
  assert.ok(first.more);
  const last = await (await request(null, undefined, article, { before: first.comments.at(-1).id })).json();
  assert.deepEqual(last.comments.map(c => c.id), [2]);
});
