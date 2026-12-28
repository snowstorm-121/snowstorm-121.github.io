import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import archive from "../assets/archive-index.json" with { type: "json" };
import worker from "../auth-worker/src/index.mjs";

const legacy = archive[0].url;
const draft = { action: "save", title: "Title", section: legacy.split("/")[1], body: "**hello**" };

function setup(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  for (const file of ["0001_sessions", "0002_discussion", "0003_replies", "0004_posts", "0005_space", "0006_writer"]) {
    db.exec(readFileSync(new URL("../auth-worker/migrations/" + file + ".sql", import.meta.url), "utf8"));
  }
  const DB = {
    batch: statements => statements.map(stmt => stmt.all()),
    prepare(sql) {
      const stmt = db.prepare(sql);
      return { all: () => ({ results: stmt.all() }), bind: (...args) => ({
        first: () => stmt.get(...args),
        all: () => ({ results: stmt.all(...args) }),
        run: () => ({ meta: stmt.run(...args) }),
      }) };
    },
  };
  function session(id) {
    const token = String(id).padStart(43, "a");
    db.prepare("INSERT INTO sessions VALUES (?, ?, ?, ?)")
      .run(createHash("sha256").update(token).digest("hex"), id, "snowstorm-121", Date.now() + 60000);
    return "Bearer " + token;
  }
  const env = { DB, GITHUB_CLIENT_ID: "client", GITHUB_CLIENT_SECRET: "secret" };
  function writer(path, auth, body, type = "image/webp") {
    const headers = { Origin: "https://snowstorm-121.github.io", "Content-Type": type };
    if (auth) headers.Authorization = auth;
    return worker.fetch(new Request("https://example.org/" + path, {
      headers, method: body ? "POST" : "GET", body,
    }), env);
  }
  function request(auth, data, params = {}) {
    const url = "https://example.org/" + (params.article ? "discussion" : "posts") + "?" + new URLSearchParams(params);
    const headers = new Headers({ Origin: "https://snowstorm-121.github.io", "Content-Type": "application/json" });
    if (auth) headers.set("Authorization", auth);
    return worker.fetch(new Request(url, {
      headers, method: data ? "POST" : "GET", body: data ? JSON.stringify(data) : undefined,
    }), env);
  }
  return { db, request, writer, env, owner: session(131848509), visitor: session(2) };
}

test("only the numeric owner may manage or write, and malformed writes cannot create posts", async t => {
  const { request, owner, visitor } = setup(t);
  for (const [auth, status] of [[null, 401], [visitor, 403]]) {
    assert.equal((await request(auth, null, { manage: 1 })).status, status);
    for (const action of ["save", "hide", "restore", "delete"]) {
      assert.equal((await request(auth, { action })).status, status);
    }
  }
  for (const patch of [{ title: " " }, { title: "x".repeat(121) }, { body: "😀".repeat(100001) },
    { body: null }, { id: "chosen" }, { section: "living" }, { url: "/living/", version: 0 }, { version: 0 },
    { url: legacy }, { url: legacy, version: "0" }, { url: legacy, version: 0, section: "research" },
    { url: legacy, version: 0, action: "delete" }]) {
    assert.equal((await request(owner, { ...draft, ...patch })).status, 400);
  }
  assert.deepEqual(await (await request()).json(), { posts: [] });
});

test("legacy overrides hide without leaking details and restore the original", async t => {
  const { request, owner } = setup(t);
  const url = legacy;
  assert.equal((await request(null, null, { url })).status, 404);
  const save = { ...draft, version: 0, url };
  const { post } = await (await request(owner, save)).json();
  assert.equal(post.body, draft.body);
  assert.equal((await request(owner, save)).status, 409);
  assert.equal((await request(owner, { action: "hide", url, version: post.version })).status, 204);
  assert.deepEqual(await (await request()).json(), { posts: [{ url, hidden: true }] });
  assert.equal((await request(null, null, { url })).status, 404);
  assert.equal((await request(null, null, { article: url })).status, 404);
  assert.equal((await request(owner, { action: "like", liked: true }, { article: url })).status, 404);
  const { post: hidden } = await (await request(owner, null, { url, manage: 1 })).json();
  assert.equal(hidden.body, draft.body);
  assert.equal(hidden.hidden, true);
  assert.equal((await request(owner, { action: "restore", url, version: post.version })).status, 409);
  assert.equal((await request(owner, { action: "restore", url, version: hidden.version })).status, 204);
  assert.deepEqual(await (await request()).json(), { posts: [] });
  assert.equal((await request(null, null, { article: url })).status, 200);
  assert.equal((await request(owner, { action: "hide", url, version: 0 })).status, 204);
  const { posts } = await (await request(owner, null, { manage: 1 })).json();
  assert.equal(posts[0].title, archive[0].title);
  assert.equal("body" in posts[0], false);
});

test("new posts keep server URLs, reject stale edits and atomically remove discussion on deletion", async t => {
  const { request, owner, visitor, db } = setup(t);
  const { post } = await (await request(owner, draft)).json();
  const { url, version, body, ...metadata } = post;
  assert.match(url, /^\/posts\/\?id=[a-f0-9-]{36}$/);
  assert.equal(new Date(post.updated).toISOString(), post.updated);
  assert.deepEqual(await (await request()).json(), { posts: [{ url, version, ...metadata }] });
  assert.deepEqual(await (await request(null, null, { url })).json(), { post });
  assert.equal((await request(owner, { action: "hide", url, version })).status, 400);
  const edit = { ...draft, url, version, body: "雪".repeat(200000) };
  const { post: updated } = await (await request(owner, edit)).json();
  assert.equal(updated.url, url);
  assert.equal(updated.body, edit.body);
  assert.equal((await request(owner, edit)).status, 409);
  db.prepare("INSERT INTO reading (github_id, article, updated) VALUES (2, ?, ?)").run(url, Date.now());
  const params = { article: url };
  assert.equal((await request(visitor, { action: "like", liked: true }, params)).status, 204);
  assert.equal((await request(visitor, { action: "comment", body }, params)).status, 204);
  assert.equal((await request(owner, { action: "commentLike", id: 1, liked: true }, params)).status, 200);
  assert.equal((await request(owner, { action: "delete", url, version })).status, 409);
  assert.equal((await request(owner, { action: "delete", url, version: updated.version })).status, 204);
  for (const table of ["posts", "likes", "comments", "comment_likes", "notifications", "reading"]) {
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM " + table).get().n, 0);
  }
  assert.equal((await request(null, null, params)).status, 404);
  assert.equal((await request(owner, edit)).status, 409);
});

test("search recalculates reading time when a post crosses 350 words", async t => {
  const { request, owner } = setup(t);
  const body = "雪".repeat(349) + "**Foo123**";
  const { post: { url, version } } = await (await request(owner, { ...draft, body })).json();
  const search = async () => (await (await request(null, null, { q: "Foo" })).json()).posts;
  assert.equal((await search())[0].minutes, 1);
  await request(owner, { ...draft, url, version, body: body + "山" });
  assert.equal((await search())[0].minutes, 2);
});

test("search returns literal matches and short snippets, excluding hidden posts", async t => {
  const { request, owner } = setup(t);
  const body = "雪".repeat(200) + "Foo%_" + "山".repeat(200);
  const { post } = await (await request(owner, { ...draft, url: legacy, version: 0, body })).json();
  const search = async q => (await (await request(null, null, { q })).json()).posts;
  const [match] = await search("foo%_");
  assert.equal(match.minutes, 2);
  assert.match(match.snippet, /Foo%_/);
  assert.ok(match.snippet.length <= 150);
  assert.equal("body" in match, false);
  assert.equal((await search("TITLE")).length, 1);
  assert.deepEqual(await search("zz%"), []);
  await request(owner, { action: "hide", url: legacy, version: post.version });
  assert.deepEqual(await search("title"), []);
});

test("restoring and replacing a static override invalidates old editors even within a clock tick", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: 1700000000000 });
  const { request, owner } = setup(t);
  const save = { ...draft, url: legacy, version: 0 };
  const { post } = await (await request(owner, save)).json();
  await request(owner, { action: "restore", url: legacy, version: post.version });
  assert.equal((await request(owner, save)).status, 200);
  assert.equal((await request(owner, { ...save, version: post.version })).status, 409);
});

const webp = Buffer.from("UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA", "base64");

test("history and image uploads require the numeric owner", async t => {
  const { writer, visitor } = setup(t);
  for (const [auth, status] of [[null, 401], [visitor, 403]]) {
    assert.equal((await writer("history?url=" + encodeURIComponent(legacy), auth)).status, status);
    assert.equal((await writer("media", auth, webp)).status, status);
  }
});

test("history retains the latest 20 previous saves per article and is purged on delete or restore", async t => {
  const { request, writer, owner } = setup(t);
  for (const original of [true, false]) {
    let { post } = await (await request(owner, original ? { ...draft, url: legacy, version: 0 } : draft)).json();
    const { url } = post;
    const path = "history?url=" + encodeURIComponent(url);
    const list = async () => (await writer(path, owner)).json();
    assert.deepEqual(await list(), { versions: [] });
    const versions = [];
    let previous;
    for (let i = 1; i <= 21; i++) {
      const { version, title, updated, section, body } = post;
      versions.unshift({ version, title, updated });
      previous = { version, title, updated, section, body };
      const edit = { ...draft, url, version, title: "edit " + i, body: "#" + i };
      post = (await (await request(owner, edit)).json()).post;
      assert.equal((await request(owner, edit)).status, 409);
    }
    if (original) {
      assert.equal((await request(owner, { action: "hide", url, version: post.version })).status, 204);
      post.version++;
    }
    assert.deepEqual(await list(), { versions: versions.slice(0, 20) });
    const detail = version => writer(path + "&version=" + version, owner);
    assert.deepEqual(await (await detail(previous.version)).json(), { post: previous });
    assert.equal((await detail(versions.at(-1).version)).status, 404);
    assert.equal((await detail("1e2")).status, 400);
    assert.equal((await request(owner, { action: original ? "restore" : "delete", url, version: post.version })).status, 204);
    assert.deepEqual(await list(), { versions: [] });
  }
});

test("uploads validate WebP bytes and size, then serve images without an Origin", async t => {
  const { writer, owner, env } = setup(t);
  assert.equal((await writer("media", owner, webp, "image/svg+xml")).status, 415);
  assert.equal((await writer("media", owner, Buffer.alloc(900001))).status, 413);
  for (const bad of ["<svg/>", webp.subarray(0, -1), Buffer.concat([webp.subarray(0, 12), Buffer.alloc(30)])]) {
    assert.equal((await writer("media", owner, bad)).status, 415);
  }
  const result = await writer("media", owner, webp);
  assert.equal(result.status, 200);
  const { url } = await result.json();
  assert.match(url, /^https:\/\/snowstorm-auth\.2971234387\.workers\.dev\/media\/[a-f0-9-]{36}$/);
  const image = await worker.fetch(new Request(url), env);
  assert.equal(image.status, 200);
  assert.equal(image.headers.get("Content-Type"), "image/webp");
  assert.equal(image.headers.get("X-Content-Type-Options"), "nosniff");
  assert.deepEqual(Buffer.from(await image.arrayBuffer()), webp);
  assert.equal((await worker.fetch(new Request(url, { method: "POST" }), env)).status, 403);
});
