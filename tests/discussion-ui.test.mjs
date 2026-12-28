import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const source = await readFile(new URL("../assets/discussion.js", import.meta.url), "utf8");
const path = "/learning/中文.html";
const comment = { id: 42, githubId: 3, login: "reader", createdAt: 1000, body: "<img onerror=alert(1)>", canDelete: true };
const guest = { user: null, likes: 2, liked: false, total: 0, comments: [], more: false };
const member = { ...guest, user: { id: 3, login: "reader" }, total: 2, comments: [comment], more: true };

function page(responses, token, confirm = () => true) {
  function createElement(tag) {
    return {
      tag, children: [], value: "",
      setAttribute(k, v) { this[k] = v; },
      append(...nodes) { this.children.push(...nodes); },
      replaceChildren(...nodes) { this.children = nodes; },
      addEventListener(k, fn) { this[k] = fn; },
      setSelectionRange(start, end) { this.selectionStart = start; this.selectionEnd = end; },
      focus() { this.focused = true; },
      scrollIntoView() { this.scrolled = true; },
    };
  }
  const article = createElement("article");
  const calls = [];
  const find = (key, el = article) => el.id === key || el.className?.split(" ").includes(key) || el.tag === key || el.textContent === key ? el :
    el.children?.map(child => find(key, child)).find(Boolean);
  const session = new Map([["github.session", token]]);
  const window = createElement("window");
  const ready = vm.runInNewContext(source, {
    window,
    document: { createElement, createElementNS: (_, tag) => createElement(tag),
      currentScript: { dataset: { article: path } }, querySelector: () => article },
    location: { hash: "#discussion", reload() { window.reloaded = true; } }, URLSearchParams, AbortSignal, confirm,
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

const reply = { ...comment, id: 30, githubId: 9, login: "other", body: "older", likes: 2, liked: false,
  replyTo: { id: 12, login: "author", excerpt: "<script>text</script>" } };
const older = { ...member, comments: [reply], more: false };

test("guests see deleted parent fallback, counts and disabled actions", async () => {
  const p = page([{ ...guest, comments: [{ ...reply, replyTo: { id: 12, login: null, excerpt: null } }] }]);
  await p.ready;
  assert.match(p.find("discussion-quote").textContent, /已删除/);
  assert.equal(p.find("discussion-reply").disabled, true);
  assert.equal(p.find("discussion-like").disabled, true);
  assert.ok(p.find("2", p.find("discussion-like")));
});

test("reply context only uses flex layout when visible", async () => {
  const css = await readFile(new URL("../assets/discussion.css", import.meta.url), "utf8");
  assert.match(css, /\.discussion-target:not\(\[hidden\]\)\s*\{\s*display:\s*flex/);
  const p = page([older], "abc");
  await p.ready;
  const target = p.find("discussion-target");
  assert.equal(target.hidden, true);
  p.find("回复").click();
  assert.equal(target.hidden, false);
  p.find("取消回复").click();
  assert.equal(target.hidden, true);
});

test("pending votes keep the list focusable and block competing actions", async () => {
  const p = page([older, { likes: 3, liked: true }], "abc", () => assert.fail("unexpected prompt"));
  await p.ready;
  const list = p.find("section").children.find(node => node.children.includes(p.find("comment-30")));
  const vote = p.find("discussion-like");
  const pending = vote.click();
  assert.equal(list.inert, false);
  vote.click();
  p.find("回复").click();
  p.find("删除").click();
  assert.ok(p.find("discussion-target").hidden);
  await pending;
  assert.equal(p.calls.length, 2);
});

test("self likes stay disabled, other replies toggle in place even for moderators", async () => {
  const p = page([member, older, { likes: 3, liked: true }, { likes: 2, liked: false }], "abc");
  await p.ready;
  assert.equal(p.find("discussion-like").disabled, true);
  await p.find("加载更多").click();
  assert.match(p.find("discussion-quote").textContent, /回复 @author.*<script>text<\/script>/);
  const like = p.find("discussion-like", p.find("comment-30"));
  assert.equal(like.disabled, false);
  for (const liked of [true, false]) {
    await like.click();
    assert.deepEqual(JSON.parse(p.calls.at(-1).body), { action: "commentLike", id: 30, liked });
    assert.equal(like["aria-pressed"], String(liked));
    assert.ok(p.find(liked ? "3" : "2", like));
    assert.ok(p.find("older") && p.find(comment.body));
  }
  assert.equal(p.calls.length, 4);
});

test("reply to a reply protects drafts and clears context on success", async () => {
  const p = page([older, 503, 204, member], "abc", () => false);
  await p.ready;
  const field = p.find("textarea");
  field.value = "draft";
  p.find("回复").click();
  assert.ok(p.find("发表评论"));
  assert.equal(field.value, "draft");
  field.value = "";
  p.find("回复").click();
  assert.ok(field.focused);
  assert.match(p.find("discussion-target").children[0].textContent, /@other.*older/);
  field.value = " hi ";
  field.input();
  p.find("取消回复").click();
  await p.find("发表回复").click();
  assert.equal(field.value, " hi ");
  await p.find("发表回复").click();
  assert.deepEqual(JSON.parse(p.calls[2].body), { action: "reply", id: 30, body: "hi" });
  assert.equal(field.value, "");
  assert.ok(p.find("发表评论"));
  assert.ok(p.find("discussion-target").hidden);
});

test("missing reply target keeps text without silently posting a top-level comment", async () => {
  const p = page([older, 404, member], "abc");
  await p.ready;
  p.find("回复").click();
  const field = p.find("textarea");
  field.value = "keep";
  field.input();
  await p.find("发表回复").click();
  assert.equal(field.value, "keep");
  assert.ok(p.find("发表回复").disabled);
  assert.match(p.find("output").textContent, /已删除/);
  p.find("取消回复").click();
  assert.equal(field.value, "");
  assert.ok(p.find("发表评论").disabled);
});

test("an expired reply stays available to copy, with posting blocked", async () => {
  const p = page([older, 401, guest], "expired");
  await p.ready;
  p.find("回复").click();
  const field = p.find("textarea");
  field.value = "copy me";
  field.input();
  await p.find("发表回复").click();
  assert.equal(field.value, "copy me");
  assert.ok(field.readOnly && p.find("发表回复").disabled);
  assert.match(p.find("output").textContent, /复制/);
  assert.equal(p.calls.at(-1).method, "GET");
});

test("comments and previews share Markdown rendering, quotes stay plain and publishing sends source", async () => {
  const p = page([older, 204, guest], "abc");
  const rendered = [];
  p.window.renderMarkdown = (node, text) => rendered.push([node, text]);
  await p.ready;
  assert.deepEqual(rendered, [[p.find("site-markdown", p.find("comment-30")), "older"]]);
  assert.match(p.find("discussion-quote").textContent, /<script>/);
  const field = p.find("textarea");
  field.value = "hi world";
  field.setSelectionRange(3, 8);
  p.find("discussion-format").children.find(b => b["aria-label"] === "加粗").click();
  assert.equal(field.value, "hi **world**");
  assert.equal(p.find("discussion-count").textContent, "12 / 1000");
  p.find("预览").click();
  assert.ok(field.hidden && p.find("discussion-format").hidden);
  assert.deepEqual(rendered.at(-1), [p.find("discussion-preview-body"), field.value]);
  p.find("编辑").click();
  assert.ok(!field.hidden && field.focused);
  p.find("预览").click();
  await p.find("发表评论").click();
  assert.deepEqual(JSON.parse(p.calls[1].body), { action: "comment", body: "hi **world**" });
  assert.ok(!field.hidden && p.find("discussion-preview-body").hidden);
});

test("formatting respects length and keyboard submission ignores composition and empty drafts", async () => {
  const p = page([member, 204, member], "abc");
  await p.ready;
  const field = p.find("textarea");
  const send = { key: "Enter", metaKey: true, preventDefault() {} };
  field.keydown(send);
  field.value = "x".repeat(999);
  field.setSelectionRange(0, 1);
  field.input();
  p.find("discussion-format").children[0].click();
  assert.equal(field.value.length, 999);
  field.keydown({ ...send, isComposing: true });
  field.keydown({ ...send, metaKey: false });
  assert.equal(p.calls.length, 1);
  await field.keydown(send);
  assert.equal(p.calls.length, 3);
});

test("plain preview fallback returns to editable source when replying or copying an expired draft", async () => {
  const p = page([older, 401, guest], "expired");
  await p.ready;
  const field = p.find("textarea");
  field.value = comment.body;
  field.input();
  p.find("预览").click();
  assert.equal(p.find("discussion-preview-body").textContent, comment.body);
  p.find("回复").click();
  assert.ok(!field.hidden && !field.value);
  field.value = "**copy**";
  field.input();
  p.find("预览").click();
  await p.find("发表回复").click();
  assert.ok(!field.hidden && field.readOnly);
  assert.equal(field.value, "**copy**");
});

test("publish keeps its theme contrast even when hover sticks after a tap", async () => {
  const css = await readFile(new URL("../assets/discussion.css", import.meta.url), "utf8");
  assert.match(css, /#discussion \.discussion-publish:enabled:hover\s*\{\s*background: var\(--reading-ink\);\s*color: var\(--reading-surface\);/);
});

test("owners can restore hidden comments but cannot like or reply to them", async () => {
  const p = page([{ ...member, user: { id: 131848509 }, comments: [{ ...comment, hidden: true }] }], "owner");
  await p.ready;
  assert.equal(p.find("回复").disabled, true);
  assert.equal(p.find("discussion-like").disabled, true);
  assert.equal(typeof p.find("恢复显示").click, "function");
});
