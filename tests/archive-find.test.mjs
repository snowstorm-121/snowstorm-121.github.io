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

function page(pathname, body = () => texts, storage = new Map(), token) {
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
  const headings = ["开篇", "第二节"].map((textContent, i) => ({
    ...createElement("h2"), textContent, id: pathname.startsWith("/learning/") ? textContent : "",
    parentElement: { id: "case-" + i },
  }));
  const window = createElement("window");
  const done = vm.runInNewContext(source, {
    window, setTimeout() {}, clearTimeout() {},
    sessionStorage: { getItem: () => token },
    localStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: key => storage.delete(key),
    },
    document: { body: root, createElement, querySelectorAll: () => headings, querySelector: selector =>
      selector.includes("note-article") && pathname.startsWith("/research/") ? null : root },
    location: { pathname },
    async fetch(url) {
      requests.push(url);
      return { ok: true, json: () => url.endsWith("index.json") ? index : body() };
    },
  });
  return { root, find, requests, done, window, headings, async search(value) {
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
        documentElement: { dataset: {}, hasAttribute: () => path === "/" },
        addEventListener(event, fn) { if (event === "DOMContentLoaded") ready = fn; },
        querySelectorAll: () => [], querySelector: () => ({}), createElement: () => ({}),
        head: { append(...nodes) { assets.push(...nodes.map(node => node.href || node.src)); } },
      },
    });
    assert.deepEqual(assets, []);
    ready();
    assert.deepEqual(assets, path === "/" ? ["/assets/publications.js"] : path === "/living/" ? [] :
      ["/assets/publications.js", "/assets/archive-find.css", "/assets/archive-find.js"]);
  }
});

test("explicit bookmarks replace within one archive, survive back navigation and can be removed", async () => {
  const storage = new Map();
  const open = url => page(url, undefined, storage);
  const home = open("/learning/");
  const note = open(index[0].url);
  const research = open(index[2].url);
  await Promise.all([home.done, note.done, research.done]);
  assert.equal(storage.size, 0);
  const [first, second] = note.headings.map(h => note.find("button", h));
  assert.ok(first && second);
  assert.match(first["aria-label"], /开篇/);
  first.click();
  assert.equal(first["aria-pressed"], "true");
  second.click();
  assert.equal(first["aria-pressed"], "false");
  assert.equal(storage.size, 1);
  const caseButton = research.find("button", research.headings[0]);
  caseButton.click();
  const cases = open("/research/");
  await cases.done;
  assert.equal(cases.find("a").href, "/research/model/#case-0");
  await home.window.pageshow({ persisted: true });
  const slip = home.find("aside");
  assert.equal(home.find("a", slip).href, index[0].url + "#" + encodeURIComponent("第二节"));
  assert.equal(home.find("strong", slip).textContent, "入门");
  assert.equal(home.find("span", slip).textContent, "第二节");
  await home.find("button", slip).click();
  assert.equal(home.find("a"), undefined);
  note.window.pageshow({ persisted: true });
  assert.equal(second["aria-pressed"], "false");
  caseButton.click();
  assert.equal(storage.size, 0);
});

test("unlisted pages, stale or foreign bookmarks and blocked storage stay safe", async () => {
  const storage = new Map();
  const open = url => page(url, undefined, storage);
  const privatePage = open("/learning/private/");
  await privatePage.done;
  assert.equal(privatePage.find("button", privatePage.headings[0]), undefined);
  for (const url of ["//evil.example", "/learning/missing/", index[2].url]) {
    storage.set("archive-bookmark:learning", JSON.stringify({ url, id: "x", chapter: "x" }));
    const home = open("/learning/");
    await home.done;
    assert.equal(home.find("a"), undefined);
  }
  storage.get = storage.set = () => { throw Error("denied"); };
  const note = open(index[0].url);
  await note.done;
  const button = note.find("button", note.headings[0]);
  assert.ok(button);
  button.click();
  assert.equal(button["aria-pressed"], "false");
  assert.match(note.find("output").textContent, /无法/);
});

test("signed-in bookmarks wait for cloud sync without touching guest storage", async () => {
  const storage = new Map();
  const p = page(index[0].url, undefined, storage, "token");
  await p.done;
  const ribbon = p.headings[0].children[0];
  assert.equal(ribbon.disabled, true);
  const { window, root } = p;
  let saved, failed = false;
  const createElement = tag => ({
    tag, children: [], setAttribute() {}, remove() {},
    append(...nodes) { this.children.push(...nodes); },
  });
  const meta = root.children.find(el => el.className === "archive-reading-meta");
  meta.after = tools => { meta.tools = tools; };
  meta.closest = () => root;
  vm.runInNewContext(await readFile(new URL("../assets/space.js", import.meta.url), "utf8"), {
    window, sessionStorage: { getItem: () => "token" }, location: { hash: "" }, AbortSignal,
    document: { createElement, addEventListener() {} },
    async fetch(url, { body }) {
      if (!failed) { failed = true; return { ok: false, status: 503 }; }
      if (body) saved = JSON.parse(body);
      return { ok: true, json: () => ({ reading: [] }) };
    },
  });
  const loading = root.children.find(el => el.src === "/assets/space.js").onload();
  assert.equal(ribbon.disabled, true);
  await loading;
  assert.equal(ribbon.disabled, true);
  const retry = meta.tools.children[0];
  assert.equal(retry.textContent, "重新同步");
  retry.onclick();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(ribbon.disabled, false);
  await ribbon.click();
  assert.equal(saved.anchor, "开篇");
  assert.equal(storage.size, 0);
});
