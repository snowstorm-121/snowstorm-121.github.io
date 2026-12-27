import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const source = await readFile(new URL("../assets/archive-find.js", import.meta.url), "utf8");
const index = [
  { url: "/learning/中文.html", title: "入门", updated: "2026-04-06T19:25:00+08:00", words: 135, minutes: 1 },
  { url: "/learning/model/", title: "PyTorch", updated: "2025-09-15T12:00:00Z", minutes: 6 },
  { url: "/research/model/", title: "PyTorch", updated: "2026-01-02T01:02:03Z", words: 410, minutes: 2 },
];
const texts = { "/learning/中文.html": "文".repeat(160) + "<pYtorch> [示例]" };

function page(pathname, body = () => texts) {
  const requests = [];
  function createElement(tag) {
    return {
      tag, children: [], textContent: "", value: "",
      append(...nodes) { this.children.push(...nodes); },
      replaceChildren(...nodes) { this.children = nodes; },
      setAttribute(key, value) { this[key] = value; },
      addEventListener(event, fn) { this[event] = fn; },
      focus() { this.focused = true; },
    };
  }
  const root = createElement("root");
  root.after = root.prepend = root.append;
  const find = (tag, node = root) => node.tag === tag ? node :
    node.children?.map(child => find(tag, child)).find(Boolean);
  const done = vm.runInNewContext(source, {
    document: { createElement, querySelector: selector =>
      selector.includes("note-article") && pathname.startsWith("/research/") ? null : root },
    location: { pathname },
    async fetch(url) {
      requests.push(url);
      return { ok: true, json: () => url.endsWith("index.json") ? index : body() };
    },
  });
  return { find, requests, done, async search(value) {
    const input = find("input");
    input.value = value;
    await input.input({});
  } };
}

test("lazy section search ranks titles, highlights body matches and reorders short reads", async () => {
  const p = page("/learning/index.html");
  assert.deepEqual(p.requests, []);
  await p.search("pytorch");
  const list = p.find("ul");
  assert.deepEqual(list.children.map(item => p.find("a", item).href), ["/learning/model/", "/learning/中文.html"]);
  assert.equal(p.find("mark", list.children[1]).textContent, "pYtorch");
  const sort = p.find("select");
  sort.value = "recent";
  await sort.change();
  assert.equal(p.find("a").href, "/learning/中文.html");
  sort.value = "short";
  await sort.change();
  assert.equal(p.find("a").href, "/learning/中文.html");
  await p.search("[示例]");
  assert.equal(list.children.length, 1);
  await p.search("不存在");
  assert.equal(list.children.length, 0);
  assert.match(p.find("output").textContent, /没有/);
  assert.equal(p.requests.length, 2);
});

test("clearing cancels pending results and failures can be retried", async () => {
  const pending = Promise.withResolvers();
  let body = () => pending.promise;
  const p = page("/research/", () => body());
  const request = p.search("torch");
  p.find("input").keydown({ key: "Escape", preventDefault() {} });
  pending.resolve(texts);
  await request;
  assert.equal(p.find("input").value, "");
  assert.equal(p.find("a"), undefined);
  const retry = page("/research/", () => body());
  body = () => { throw Error("offline"); };
  await retry.search("torch");
  assert.match(retry.find("output").textContent, /重试/);
  body = () => texts;
  await retry.search("pytorch");
  assert.equal(retry.find("a").href, "/research/model/");
  retry.find("button").click();
  assert.equal(retry.find("a"), undefined);
});

test("articles request metadata only and preserve the recorded modification clock", async () => {
  for (const [path, expected] of [
    [encodeURI("/learning/中文.html"), "最后修改 2026-04-06 19:25 · 135 字 · 预计阅读 1 分钟"],
    ["/research/model/index.html", "最后修改 2026-01-02 01:02 · 410 字 · 预计阅读 2 分钟"],
  ]) {
    const p = page(path);
    await p.done;
    assert.deepEqual(p.requests, ["/assets/archive-index.json"]);
    assert.equal(p.find("div").textContent, expected);
  }
});

test("theme only loads archive resources on public archive routes after DOM ready", async () => {
  const theme = await readFile(new URL("../assets/reading-theme.js", import.meta.url), "utf8");
  for (const path of ["/", "/living/", "/learning/", "/research/model/"]) {
    const assets = [];
    let ready;
    vm.runInNewContext(theme, {
      window: { location: { pathname: path }, addEventListener() {} },
      matchMedia: () => ({}),
      document: {
        documentElement: { dataset: {}, hasAttribute: () => false },
        addEventListener(event, fn) { if (event === "DOMContentLoaded") ready = fn; },
        querySelectorAll: () => [], querySelector: () => ({}), createElement: () => ({}),
        head: { append(...nodes) { assets.push(...nodes.map(node => node.href || node.src)); } },
      },
    });
    assert.deepEqual(assets, []);
    ready();
    assert.deepEqual(assets, path === "/" || path === "/living/" ? [] :
      ["/assets/archive-find.css", "/assets/archive-find.js"]);
  }
});
