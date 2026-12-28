import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

function setup() {
  let token = null;
  const calls = [];
  const window = {};
  vm.runInNewContext(readFileSync("assets/space.js", "utf8"), {
    window, document: {currentScript:{dataset:{}}}, sessionStorage:{getItem:()=>token},
    AbortSignal, fetch:async (url,options) => { calls.push({url,...options});return new Response(null,{status:204}); }
  });
  return {space:window.readerSpace,calls,login:()=>token="reader"};
}
test("cloud actions need a session, never send credentials to redirects or in payloads",async()=>{
  const {space,calls,login}=setup();
  await assert.rejects(space.request({read:2}));
  assert.equal(calls.length,0);
  login();
  await space.request({read:2});
  assert.equal(calls[0].redirect,"error");
  assert.equal(calls[0].headers.Authorization,"Bearer reader");
  assert.equal(calls[0].body,'{"read":2}');
});
test("article progress resumes from the same relative position across screen heights",()=>{
  const {space}=setup();
  assert.equal(space.progress(100,1100,600),0);
  assert.equal(space.progress(-500,1100,600),100);
  assert.equal(space.progress(-250,1100,600),50);
  assert.equal(space.progress(-200,300,600),100);
});

test("pagehide queues the latest position even when it matches the last acknowledged progress", async () => {
  const first = Promise.withResolvers(), writes = [];
  let top = -600, requested;
  const window = { addEventListener(name, fn) { this[name] = fn; } };
  const meta = { after() {}, closest: () => ({ getBoundingClientRect: () => ({ top, height: 1500 }) }) };
  vm.runInNewContext(readFileSync("assets/space.js", "utf8"), {
    window, sessionStorage: { getItem: () => "reader" }, location: { hash: "" }, innerHeight: 500,
    document: { createElement: () => ({ append() {}, setAttribute() {}, after() {} }),
      getElementById() {}, addEventListener() {} },
    AbortSignal, setTimeout() {}, clearTimeout() {},
    async fetch(url, { body }) {
      if (!body) requested = url;
      if (!body) return { ok: true, json: () => ({ reading: [{ url: "/post", progress: 20 }] }) };
      writes.push(JSON.parse(body).progress);
      return writes.length === 1 ? first.promise : { ok: true };
    },
  });
  await window.readerSpace.article("/post", meta, () => {});
  assert.equal(new URL(requested).searchParams.get("url"), "/post");
  window.scroll();
  const flushing = window.pagehide();
  top = -400;
  window.scroll();
  window.pagehide();
  top = -200;
  window.scroll();
  window.pagehide();
  assert.deepEqual(writes, [60]);
  first.resolve({ ok: true });
  await flushing;
  assert.deepEqual(writes, [60, 20]);
});

test("在读 includes progress or a bookmark and excludes untouched and cancelled favorites", async () => {
  const window = {}, reading = [
    { url: "/cancel", progress: 0, favorite: false }, { url: "/favorite", progress: 0, favorite: true },
    { url: "/read", progress: 1 }, { url: "/mark", progress: 0, anchor: "a" },
  ];
  const createElement = () => ({
    children: [], setAttribute() {}, replaceChildren() { this.children = []; },
    append(...nodes) { this.children.push(...nodes); }, prepend(node) { this.children.unshift(node); },
    get firstChild() { return this.children[0]; }, click() { this.onclick(); },
  });
  const root = createElement();
  vm.runInNewContext(readFileSync("assets/space.js", "utf8"), {
    window, sessionStorage: { getItem: () => "reader" }, AbortSignal,
    document: { createElement, getElementById: id => id === "space" ? root : {} },
    fetch: async () => Response.json({ reading, likes: [], comments: [], notifications: [] }),
  });
  window.readerSpace.profile({});
  await new Promise(resolve => setImmediate(resolve));
  const [tabs, list] = root.children;
  assert.deepEqual(list.children.map(row => row.firstChild.href), ["/read", "/mark"]);
  tabs.children[1].click();
  assert.deepEqual(list.children.map(row => row.firstChild.href), ["/favorite"]);
});
