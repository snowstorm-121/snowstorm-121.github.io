import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const source = await readFile(new URL("../assets/studio.js", import.meta.url), "utf8");
const html = await readFile(new URL("../studio/index.html", import.meta.url), "utf8");
const legacy = { url: "/learning/中文/", title: "旧文", updated: "2025-01-01" };
const article = { url: "/posts/?id=abc", section: "research", title: "<img>", body: "正文", updated: "2026-02-02", version: 7 };

async function page(responses, token = "owner", search = "", storage = new Map()) {
  function node() {
    return {
      children: [], dataset: {}, value: "", focus() {}, scrollIntoView() {},
      append(...items) { this.children.push(...items); },
      replaceChildren(...items) { this.children = items; },
      setAttribute(k, v) { this[k] = v; },
      addEventListener(k, fn) { this["on" + k] = fn; },
    };
  }
  const ui = Object.fromEntries([...html.matchAll(/id="([^"]+)"/g)].map(([, id]) => [id, node()]));
  ui.studio.hidden = true;
  ui.calls = [];
  ui.window = node();
  ui.window.location = { search };
  ui.window.originalMarkdown = async url => "原文 " + url;
  ui.window.renderMarkdown = (target, body, full) => { ui.previewArgs = [target, body, full]; };
  await vm.runInNewContext(source, {
    window: ui.window, document: { getElementById: id => ui[id], createElement: node },
    URLSearchParams, AbortSignal, localStorage: {getItem:key=>storage.get(key) ?? null,setItem:(key,v)=>storage.set(key,v),removeItem:key=>storage.delete(key)},
    sessionStorage: { getItem: key => key === "github.session" && token },
    confirm: message => { ui.question = message; return !ui.cancel; },
    async fetch(url, options) {
      if (url === "/assets/archive-index.json") return { ok: true, json: () => [legacy] };
      ui.calls.push({ url, ...options });
      const data = responses.shift();
      if (typeof data === "number") return { status: data, ok: data === 204 };
      return { ok: true, json: () => data };
    },
  });
  return ui;
}

test("editor stays hidden for guests and rejected sessions", async () => {
  assert.match(html, /id="studio"[^>]*hidden/);
  const guest = await page([], "");
  assert.equal(guest.studio.hidden, true);
  assert.equal(guest.calls.length, 0);
  for (const status of [401, 403, 503]) assert.equal((await page([status])).studio.hidden, true);
});

test("owner previews Markdown, creates and deletes a published article", async () => {
  const p = await page([{ posts: [] }, { post: article }, 204]);
  assert.equal(p.studio.hidden, false);
  assert.equal(new URL(p.calls[0].url).searchParams.get("manage"), "1");
  p.section.value = "research";
  p.title.value = article.title;
  p.body.value = article.body;
  p.body.oninput();
  p.preview.onclick();
  assert.deepEqual(p.previewArgs, [p.rendered, article.body, true]);
  await p.save.onclick();
  assert.deepEqual(JSON.parse(p.calls[1].body), { action: "save", section: "research", title: article.title, body: article.body });
  assert.equal(p.view.href, article.url);
  p.cancel = true;
  await p.delete.onclick();
  assert.equal(p.calls.length, 2);
  p.cancel = false;
  await p.delete.onclick();
  assert.deepEqual(JSON.parse(p.calls[2].body), { action: "delete", version: 7, url: article.url });
  assert.ok(p.calls.every(c => c.redirect === "error"));
  assert.ok(p.calls.every(c => c.headers.Authorization === "Bearer owner"));
  assert.equal(p.articles.children.length, 1);
});

test("load latest online article, keep edits on conflict and cancelled navigation", async () => {
  const p = await page([{ posts: [article] }, { post: article }, 409]);
  await p.articles.children.find(b => b.dataset.url === article.url).onclick();
  assert.equal(new URL(p.calls[1].url).searchParams.get("url"), article.url);
  assert.equal(new URL(p.calls[1].url).searchParams.get("manage"), "1");
  p.body.value = "新版";
  p.body.oninput();
  await p.save.onclick();
  assert.equal(JSON.parse(p.calls[2].body).version, 7);
  assert.match(p.status.textContent, /版本/);
  p.cancel = true;
  await p.new.onclick();
  assert.equal(p.body.value, "新版");
  let prevented = false;
  p.window.onbeforeunload({ preventDefault() { prevented = true; } });
  assert.ok(prevented);
});

test("legacy edits use original Markdown, fixed section and versioned hide and restore", async () => {
  const post = { ...legacy, title: "改名", section: "learning", version: 3, body: "改稿" };
  const hidden = { ...post, version: 4, hidden: true };
  const p = await page([{ posts: [] }, { post }, 204, { posts: [hidden] }, { post: hidden }, 204]);
  await p.articles.children[0].onclick();
  assert.equal(p.body.value, "原文 " + legacy.url);
  assert.equal(p.section.disabled, true);
  p.body.value = post.body;
  p.title.value = post.title;
  p.body.oninput();
  await p.save.onclick();
  assert.equal(JSON.parse(p.calls[1].body).version, 0);
  assert.equal(p.articles.children.length, 1);
  await p.hide.onclick();
  assert.deepEqual(JSON.parse(p.calls[2].body), { action: "hide", version: 3, url: legacy.url });
  await p.articles.children[0].onclick();
  assert.equal(p.body.value, post.body);
  assert.equal(p.view.hidden, true);
  await p.restore.onclick();
  assert.deepEqual(JSON.parse(p.calls[5].body), { action: "restore", version: 4, url: legacy.url });
  assert.match(p.question, /丢弃/);
});

test("authorized deep link imports a hidden original and requires confirmation to republish", async () => {
  const hidden = { ...legacy, section: "learning", hidden: true, version: 5, body: null };
  const post = { ...hidden, hidden: false, version: 6, body: "原文 " + legacy.url };
  const search = "?" + new URLSearchParams({ url: legacy.url });
  const p = await page([{ posts: [hidden] }, { post: hidden }, { post }], "owner", search);
  assert.equal(p.body.value, post.body);
  assert.equal(p.hide.hidden, true);
  p.cancel = true;
  await p.save.onclick();
  assert.equal(p.calls.length, 2);
  p.cancel = false;
  await p.save.onclick();
  assert.equal(JSON.parse(p.calls[2].body).version, 5);
  assert.equal(p.view.hidden, false);
});

test("confirmed hide survives a failed list refresh and reopens the latest revision", async () => {
  const hidden = { ...legacy, section: "learning", hidden: true, version: 1, body: null };
  const p = await page([{ posts: [article] }, 204, 503, { post: hidden }]);
  await p.articles.children.find(b => b.dataset.url === legacy.url).onclick();
  await p.hide.onclick();
  assert.equal(p.articles.children.length, 2);
  const item = p.articles.children.find(b => b.dataset.url === legacy.url);
  assert.match(item.children[0].textContent, /已下架/);
  assert.match(p.status.textContent, /已下架.*刷新页面/);
  await item.onclick();
  assert.equal(p.restore.hidden, false);
  assert.equal(p.calls.length, 4);
});

test("local drafts recover without publishing, then clear after successful save", async () => {
  const storage = new Map();
  const first = await page([{posts:[]}],"owner","",storage);
  first.title.value="草稿";
  first.body.value="不公开";
  first.body.oninput();
  assert.equal(storage.size,1);
  const p = await page([{posts:[]},{post:article}],"owner","",storage);
  assert.equal(p.draft.hidden,false);
  p.recover.onclick();
  assert.equal(p.title.value,"草稿");
  assert.equal(p.body.value,"不公开");
  assert.equal(p.calls.length,1);
  await p.save.onclick();
  assert.equal(storage.size,0);
});
test("history restores a draft without a write and keeps the latest version guard", async () => {
  const old={...article,version:6,body:"先前版本"};
  const p=await page([{posts:[article]},{post:article},{versions:[old]},{post:old},409],"owner","?url="+encodeURIComponent(article.url));
  await p.history.onclick();
  await p.versions.children[0].onclick();
  assert.equal(p.body.value,article.body);
  p["use-version"].onclick();
  assert.equal(p.body.value,old.body);
  assert.equal(p.calls.length,4);
  await p.save.onclick();
  assert.equal(JSON.parse(p.calls[4].body).version,7);
});

for (const action of ["edit", "publish", "undo", "discard"]) {
  test("stale tab preserves another tab's draft on " + action, async () => {
    const storage = new Map();
    const existing = action === "undo";
    const key = "studio.draft:" + (existing ? article.url : "new");
    const tab = () => existing
      ? page([{ posts: [article] }, { post: article }], "owner", "?url=" + encodeURIComponent(article.url), storage)
      : page([{ posts: [] }, { post: article }], "owner", "", storage);
    const first = await tab();
    if (action !== "edit") {
      first.title.value = "旧草稿";
      first.body.value = "未发布";
      first.body.oninput();
    }
    const second = await tab();
    if (action === "discard") {
      first.body.value = "更新";
      first.body.oninput();
    } else {
      if (!second.draft.hidden) second.recover.onclick();
      second.body.value = "更新";
      second.body.oninput();
    }
    const latest = storage.get(key);
    assert.equal(JSON.parse(latest).body, "更新");
    const stale = action === "discard" ? second : first;
    if (action === "discard") stale.discard.onclick();
    else if (action === "publish") {
      await stale.save.onclick();
      assert.match(stale.status.textContent, /已发布/);
    } else {
      stale.title.value = existing ? article.title : "另一份";
      stale.body.value = existing ? article.body : "编辑";
      stale.body.oninput();
    }
    assert.equal(storage.get(key), latest);
    assert.match(stale["draft-status"].textContent, /标签页/);
  });
}
