import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const tick = () => new Promise(resolve => setImmediate(resolve));
const article = (name, minutes) => ({ url: "/research/" + name + "/", title: name, minutes });
const post = { url: "/posts/?id=12345678-abcd-4123-b123-123456789012", title: "<i>新文</i>", minutes: 12, section: "learning", hidden: false };

function mount(index, updates = { posts: [] }) {
  let focused;
  class Element extends EventTarget {
    hidden = true;
    style = {};
    children = {};
    querySelector(selector) { return this.children[selector] ??= new Element(); }
    setAttribute(key, value) { this[key] = String(value); }
    focus() { focused = this; }
    click() { this.dispatchEvent(new Event("click")); }
    showModal() { this.open = true; }
    close() { this.open = false; this.dispatchEvent(new Event("close")); }
    set textContent(value) { this.text = value; this.print = null; }
    replaceChildren(print) { this.print = print; }
  }
  const document = new Element();
  const buttons = [new Element(), new Element()];
  const limits = [5, 10, 0].map(limit => Object.assign(new Element(), { dataset: { limit: String(limit) } }));
  const dialog = document.querySelector("#passage");
  document.documentElement = new Element();
  document.querySelectorAll = selector => selector === ".passage-open" ? buttons : limits;
  dialog.querySelectorAll = () => limits;
  document.querySelector("#passage-template").content = { cloneNode: () => new Element() };
  const calls = [];
  const sources = { index, updates };
  async function fetch(url, options) {
    calls.push([url, options]);
    const data = url === "/assets/archive-index.json" ? sources.index : sources.updates;
    return { ok: data !== null, json: () => data };
  }
  vm.runInNewContext(readFileSync(new URL("../assets/homepage/passage.js", import.meta.url), "utf8"),
    { document, fetch, window: { fetch, AbortSignal }, AbortSignal, Math: { floor: Math.floor, random: () => 0 } });
  const result = document.querySelector("#passage-result");
  return { buttons, dialog, calls, sources, limits, result, root: document.documentElement,
    next: document.querySelector("#passage-next"), close: document.querySelector("#passage-close"),
    href: () => result.print?.querySelector(".passage-read").href, focus: () => focused };
}

test("lazy public requests, tombstones, overrides, duration and modal controls", async () => {
  const a = article("a", 5);
  const b = article("b", 10);
  const ui = mount([a, b, ...["/living/x/", "//evil.org/", "/research/../living/x/", "/research/%2e%2e/x/"].map(url => ({ ...a, url }))],
    { posts: [{ url: a.url, hidden: true }, { ...b, title: "新版", section: "research", hidden: false }, post] });
  assert.equal(ui.calls.length, 0);
  assert.ok(ui.buttons.every(b => !b.hidden));
  ui.buttons[1].click();
  await tick();
  assert.deepEqual(ui.calls.map(c => c[0]), ["/assets/archive-index.json", "https://snowstorm-auth.2971234387.workers.dev/posts"]);
  for (const [, options] of ui.calls) {
    assert.equal(options.credentials, "omit");
    assert.equal(options.redirect, "error");
    assert.equal(options.cache, "no-store");
    assert.ok(options.signal);
  }
  assert.equal(ui.root.style.overflow, "hidden");
  assert.equal(ui.href(), b.url);
  assert.equal(ui.result.print.querySelector(".passage-name").text, "新版");
  assert.match(ui.result.print.querySelector(".passage-meta").text, /项目案例.*约 10 分钟/);
  assert.ok(ui.next.disabled);
  ui.limits[0].click();
  assert.equal(ui.href(), undefined);
  assert.ok(ui.result.text);
  ui.limits[2].click();
  assert.equal(ui.limits[2]["aria-pressed"], "true");
  assert.equal(ui.href(), post.url);
  assert.equal(ui.result.print.querySelector(".passage-name").text, post.title);
  ui.close.click();
  assert.equal(ui.focus(), ui.buttons[1]);
  assert.ok(!ui.root.style.overflow);
  ui.buttons[0].click();
  ui.dialog.click();
  assert.equal(ui.focus(), ui.buttons[0]);
  ui.buttons[1].click();
  ui.dialog.dispatchEvent(Object.assign(new Event("keydown"), { key: "Escape" }));
  assert.equal(ui.dialog.open, false);
});

test("draw without replacement across cycles", async () => {
  const ui = mount([article("one", 5), article("two", 5), article("three", 5)]);
  ui.buttons[0].click();
  await tick();
  const picks = Array.from({ length: 6 }, () => { const pick = ui.href(); ui.next.click(); return pick; });
  assert.equal(new Set(picks.slice(0, 3)).size, 3);
  assert.equal(new Set(picks.slice(3)).size, 3);
  assert.notEqual(picks[2], picks[3]);
});

test("failed and malformed responses clear picks and allow retry, stale requests ignored", async () => {
  let finish;
  const ui = mount([article("a", 5)], new Promise(resolve => { finish = resolve; }));
  ui.buttons[0].click();
  ui.close.click();
  ui.sources.updates = null;
  ui.buttons[1].click();
  await tick();
  finish({ posts: [] });
  await tick();
  for (const data of [{}, { posts: [] }]) {
    assert.equal(ui.href(), undefined);
    assert.match(ui.next.text, /重试/);
    ui.sources.updates = data;
    ui.next.click();
    await tick();
  }
  assert.equal(ui.href(), "/research/a/");
  ui.close.click();
  ui.sources.index = null;
  ui.buttons[0].click();
  await tick();
  assert.equal(ui.href(), undefined);
  assert.match(ui.next.text, /重试/);
});

test("switching durations avoids the last article even when it finishes the previous pool", async () => {
  const ui = mount([article("a", 10), article("b", 5)]);
  ui.buttons[0].click();
  await tick();
  assert.equal(ui.href(), "/research/a/");
  ui.limits[0].click();
  assert.equal(ui.href(), "/research/b/");
  ui.limits[1].click();
  assert.equal(ui.href(), "/research/a/");
});
