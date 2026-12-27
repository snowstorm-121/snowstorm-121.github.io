import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import vm from "node:vm";

const source = await readFile(new URL("../living/reader.mjs", import.meta.url), "utf8").catch(() => "");
const article = { path: "sample.html", title: "样例文章", id: "a".repeat(32) };
const image = { tag: "img", alt: "插图", id: "b".repeat(32) };
const groups = ["甲", "乙", "丙", "丁"].map((title, i) => ({
  title, label: "测试", description: "合成栏目", entries: i === 0 ? [article] : i === 3
    ? [{ path: "next.html", title: "下一篇", id: "c".repeat(32) }] : [],
}));

class Element extends EventTarget {
  constructor(tag) { super(); this.tag = tag; this.children = []; }
  append(...items) { this.children.push(...items); }
  replaceChildren(...items) { this.children = items; }
  setAttribute(name, value) { this[name] = value; }
  getAttribute(name) { return this[name]; }
  focus() {}
  scrollIntoView() {}
  all(tag) {
    return this.children.flatMap(child => child instanceof Element
      ? [...(child.tag === tag ? [child] : []), ...child.all(tag)] : []);
  }
}

function runtime({ path = "", nodes = ["合成正文"], open, unlock, offline = false } = {}) {
  assert.ok(source.length, "reader module should exist");
  const controls = Object.fromEntries(["unlock", "passphrase", "submit", "error", "lock", "cover", "content", "back"]
    .map(id => [id, new Element(id)]));
  const document = Object.assign(new EventTarget(), {
    title: "人间照影", getElementById: id => controls[id], createElement: tag => new Element(tag),
  });
  const location = { pathname: "/living/" + path, hash: "" };
  const requests = [], revoked = [];
  const window = new EventTarget();
  let now = 100;
  vm.runInNewContext(source.replace(/^import .*from .*crypto\.mjs.*$/m, ""), {
    document, window, location, AbortController, TextDecoder, Blob, clearTimeout, scrollTo() {},
    Date: { now: () => now }, setTimeout: (...args) => setTimeout(...args).unref(),
    URL: class extends URL {
      static createObjectURL() { return "blob:sample"; }
      static revokeObjectURL(url) { revoked.push(url); }
    },
    IntersectionObserver: class {
      constructor(load) { this.load = load; }
      observe(target) { queueMicrotask(() => this.load([{ target, isIntersecting: true }])); }
      unobserve() {}
      disconnect() {}
    },
    imageType: () => "image/png",
    unlockIndex: unlock ?? (async (_, password) => {
      if (password !== "fixture") throw Error();
      return { index: { groups }, open: open ?? (async () => new TextEncoder().encode(JSON.stringify(nodes))) };
    }),
    fetch: async (url, options) => {
      requests.push({ url, options });
      return { ok: !offline, arrayBuffer: async () => new ArrayBuffer(1) };
    },
  });
  return {
    ...controls, requests, revoked, document, window,
    advance(ms) { now += ms; },
    async enter(value = "fixture") {
      controls.passphrase.value = value;
      controls.unlock.dispatchEvent(new Event("submit"));
      await setImmediate();
    },
    async route(hash) {
      location.hash = hash;
      window.dispatchEvent(new Event("hashchange"));
      await setImmediate();
    },
  };
}

test("nothing loads before unlock, then both populated groups are collapsed", async () => {
  const page = runtime();
  assert.equal(page.requests.length, 0);
  await page.enter();
  assert.equal(page.requests.length, 1);
  const [{ url, options }] = page.requests;
  assert.equal(url, "./vault/index.bin");
  assert.equal(options.cache, "no-store");
  assert.equal(options.body, undefined);
  assert.equal(page.passphrase.value, "");
  assert.equal(page.content.all("h2").length, 4);
  const menus = page.content.all("details");
  assert.equal(menus.length, 2);
  assert.ok(menus.every(menu => !menu.open && menu.all("summary").length === 1));
});

test("bad password, network failure and damaged article leave an empty locked page", async () => {
  for (const [page, value] of [[runtime(), "wrong"], [runtime({ offline: true })],
    [runtime({ path: article.path, open: async () => { throw Error(); } })]]) {
    await page.enter(value);
    assert.equal(page.unlock.hidden, false);
    assert.equal(page.passphrase.value, "");
    assert.ok(page.error.textContent);
    assert.deepEqual(page.content.children, []);
  }
});

test("direct entry, directory and browser history stay on the same document and respect re-lock", async () => {
  const page = runtime({ path: article.path, nodes: [
    { tag: "p", children: ["<script>", { tag: "a", href: "https://example.org/", children: ["外链"] }] }, image,
  ] });
  await page.enter();
  assert.equal(page.content.all("article").length, 1);
  assert.match(page.content.all("article")[0].all("a")[0].rel, /noreferrer/);
  assert.equal(page.content.all("img")[0].src, "blob:sample");
  await page.route("#directory");
  assert.deepEqual(page.revoked, ["blob:sample"]);
  assert.equal(page.content.all("details").length, 2);
  await page.route("");
  assert.equal(page.content.all("article").length, 1);
  page.lock.dispatchEvent(new Event("click"));
  await page.route("#directory");
  assert.equal(page.revoked.length, 2);
  assert.ok(page.requests.every(({ options }) => options.signal.aborted));
  assert.deepEqual(page.content.children, []);
  assert.equal(page.document.title, "人间照影");
});

test("unsafe elements, protocols and resource paths never render or fetch", async () => {
  for (const node of [{ tag: "script" }, { tag: "a", href: "javascript:alert()" }, { ...image, id: "../outside" }]) {
    const page = runtime({ path: article.path, nodes: [node] });
    await page.enter();
    assert.deepEqual(page.content.children, []);
    assert.equal(page.requests.length, 2);
    assert.equal(page.unlock.hidden, false);
  }
});

test("sleep, leaving the page and back-forward cache restoration clear the reading session", async () => {
  for (const event of ["visibilitychange", "pagehide", "pageshow", "keydown"]) {
    const page = runtime();
    await page.enter();
    if (event === "visibilitychange" || event === "keydown") page.advance(900_000);
    const target = event.startsWith("page") ? page.window : page.document;
    target.dispatchEvent(Object.assign(new Event(event), { persisted: true }));
    assert.deepEqual(page.content.children, []);
    assert.equal(page.unlock.hidden, false);
  }
});

test("late unlock or article responses cannot restore data after leaving", async () => {
  for (const step of ["unlock", "open"]) {
    const deferred = Promise.withResolvers();
    const page = runtime({ path: article.path, [step]: () => deferred.promise });
    await page.enter();
    page.window.dispatchEvent(new Event("pagehide"));
    deferred.resolve(step === "unlock" ? { index: { groups } } : new TextEncoder().encode('["late"]'));
    await setImmediate();
    assert.deepEqual(page.content.children, []);
    assert.equal(page.unlock.hidden, false);
    assert.equal(page.error.textContent, "");
  }
});

test("titles search locally, explicit body search loads articles only, Escape clears", async () => {
  const page = runtime({ nodes: [{ tag: "p", children: ["一", { tag: "em", children: ["ABC"] }] }, image] });
  assert.equal(page.content.all("input").length, 0);
  await page.enter();
  const [search] = page.content.children;
  const [input] = search.all("input");
  assert.equal(input.autocomplete, "off");
  input.value = " 样例 ";
  input.dispatchEvent(new Event("input"));
  assert.deepEqual(search.all("a").map(a => a.href), ["#sample.html"]);
  input.value = "一abc";
  input.dispatchEvent(new Event("input"));
  assert.equal(search.all("a").length, 0);
  assert.equal(page.requests.length, 1);
  search.all("button")[0].dispatchEvent(new Event("click"));
  await setImmediate();
  assert.deepEqual(search.all("a").map(a => a.href), ["#sample.html", "#next.html"]);
  assert.equal(page.requests.length, 3);
  assert.ok(page.requests.slice(1).every(r => /^\.\/vault\/[ac]{32}\.bin$/.test(r.url)));
  input.dispatchEvent(Object.assign(new Event("keydown"), { key: "Escape" }));
  assert.equal(input.value, "");
  assert.equal(search.all("a").length, 0);
});

test("pending body searches cannot repopulate a cleared view", async () => {
  for (const step of ["lock", "route", "expire", "edit"]) {
    const pending = Promise.withResolvers();
    const page = runtime({ open: () => pending.promise });
    await page.enter();
    const [search] = page.content.children;
    const [input] = search.all("input");
    input.value = "样例";
    input.dispatchEvent(new Event("input"));
    search.all("button")[0].dispatchEvent(new Event("click"));
    await setImmediate();
    assert.equal(page.requests.length, 2);
    if (step === "lock") page.lock.dispatchEvent(new Event("click"));
    if (step === "route") await page.route("#directory");
    if (step === "expire") page.advance(900_000);
    if (step === "edit") {
      input.value = "";
      input.dispatchEvent(new Event("input"));
    }
    pending.resolve(new TextEncoder().encode('["样例"]'));
    await setImmediate();
    assert.ok(page.requests[1].options.signal.aborted);
    assert.equal(page.requests.length, 2);
    assert.equal(input.value, "");
    assert.deepEqual(search.all("a"), []);
  }
});

test("reading metadata counts only visible body words and marks unknown dates", async () => {
  const page = runtime({ path: article.path, nodes: [
    { tag: "p", children: ["中".repeat(349), "A", { tag: "strong", children: ["B12"] }] },
    { tag: "p", children: ["34，！"] }, image,
  ] });
  await page.enter();
  const [heading, meta, body] = page.content.children;
  assert.equal(heading.tag, "h1");
  assert.equal(meta.textContent, "最后修改 未记录 · 351 字 · 预计阅读 2 分钟");
  assert.equal(body.tag, "article");
});

test("failed body search preserves title links and allows retry", async () => {
  const page = runtime({ open: async () => { throw Error(); } });
  await page.enter();
  const [search] = page.content.children;
  const [input] = search.all("input");
  input.value = "样例";
  input.dispatchEvent(new Event("input"));
  const [button] = search.all("button");
  button.dispatchEvent(new Event("click"));
  await setImmediate();
  assert.equal(button.disabled, false);
  assert.match(search.all("p")[0].textContent, /失败/);
  assert.deepEqual(search.all("a").map(a => a.href), ["#sample.html"]);
});
