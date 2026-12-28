import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const source = await readFile(new URL("../assets/discussion.js", import.meta.url), "utf8");
const path = "/learning/中文.html";
const comment = { id: 42, githubId: 3, login: "reader", createdAt: 1000, body: "<img onerror=alert(1)>", canDelete: true };
const guest = { user: null, likes: 2, liked: false, total: 0, comments: [], more: false };
const member = { ...guest, user: { id: 3, login: "reader" }, total: 2, comments: [comment], more: true };

function page(responses, token) {
  function createElement(tag) {
    return {
      tag, children: [], value: "",
      setAttribute(k, v) { this[k] = v; },
      append(...nodes) { this.children.push(...nodes); },
      replaceChildren(...nodes) { this.children = nodes; },
      addEventListener(k, fn) { this[k] = fn; },
      scrollIntoView() { this.scrolled = true; },
    };
  }
  const article = createElement("article");
  const calls = [];
  const find = (key, el = article) => el.tag === key || el.textContent === key ? el :
    el.children?.map(child => find(key, child)).find(Boolean);
  const session = new Map([["github.session", token]]);
  const window = createElement("window");
  const ready = vm.runInNewContext(source, {
    window,
    document: { createElement, createElementNS: (_, tag) => createElement(tag),
      currentScript: { dataset: { article: path } }, querySelector: () => article },
    location: { hash: "#discussion", reload() { window.reloaded = true; } }, URLSearchParams, AbortSignal, confirm: () => true,
    sessionStorage: { getItem: k => session.get(k), removeItem: k => session.delete(k) },
    async fetch(url, options) {
      calls.push({ params: new URL(url).searchParams, ...options });
      const data = responses.shift();
      if (typeof data === "number") return { status: data, ok: data === 204 };
      return { ok: true, json: () => data };
    },
  });
  return { ready, calls, find, session, window };
}

test("guests see public comments, and return to this article after login", async () => {
  const p = page([{ ...guest, comments: [{ ...comment, canDelete: false }], total: 1 }]);
  await p.ready;
  assert.equal(p.calls[0].params.get("article"), path);
  assert.equal(p.find("section").scrolled, true);
  assert.equal(p.find("a").href, "/?" + new URLSearchParams({ discuss: path }));
  assert.ok(p.find(comment.body));
  assert.equal(p.find("删除"), undefined);
  assert.equal(p.find("button").disabled, true);
});

test("members can page, like, publish trimmed text and delete with fresh counts", async () => {
  const p = page([member, { ...member, more: false, comments: [{ ...comment, body: "older" }] },
    204, { ...member, liked: true }, 204, member, 204, guest], "abc");
  await p.ready;
  await p.find("加载更多").click();
  assert.equal(p.calls[1].params.get("before"), "42");
  assert.ok(p.find("older") && p.find(comment.body));
  await p.find("button").click();
  assert.equal(p.find("button")["aria-pressed"], "true");
  const field = p.find("textarea");
  field.value = "  hello  ";
  field.input();
  await p.find("发表评论").click();
  assert.equal(field.value, "");
  await p.find("删除").click();
  const posts = p.calls.filter(c => c.method === "POST");
  assert.ok(posts.every(c => c.headers.Authorization === "Bearer abc" && c.cache === "no-store"));
  assert.deepEqual(posts.map(c => JSON.parse(c.body)), [
    { action: "like", liked: true }, { action: "comment", body: "hello" }, { action: "delete", id: 42 },
  ]);
});

test("expired sessions fall back to guests, and errors can retry without replaying writes", async () => {
  const p = page([member, 401, 503, guest], "expired");
  await p.ready;
  await p.find("button").click();
  assert.equal(p.session.size, 0);
  await p.find("重试").click();
  assert.ok(p.find("a"));
  assert.equal(p.calls[3].headers.Authorization, undefined);
  assert.equal(p.calls.filter(c => c.method === "POST").length, 1);
});

test("restoring a cached article clears drafts and reloads only when the session changes", async () => {
  for (const next of [null, "another"]) {
    const p = page([member], "abc");
    await p.ready;
    const field = p.find("textarea");
    field.value = "private draft";
    p.window.pageshow({ persisted: true });
    assert.equal(p.window.reloaded, undefined);
    assert.equal(field.value, "private draft");
    p.session.set("github.session", next);
    p.window.pageshow({ persisted: true });
    assert.equal(field.value, "");
    assert.equal(p.window.reloaded, true);
  }
});

test("retry appends the failed page and only reads after a failed write", async () => {
  const p = page([member, 503, { ...member, comments: [{ ...comment, body: "older" }] }, 503, member], "abc");
  await p.ready;
  await p.find("加载更多").click();
  await p.find("重试").click();
  assert.equal(p.calls[2].params.get("before"), "42");
  assert.ok(p.find("older") && p.find(comment.body));
  await p.find("button").click();
  await p.find("重试").click();
  assert.equal(p.calls[4].method, "GET");
  assert.equal(p.calls[4].params.has("before"), false);
});
