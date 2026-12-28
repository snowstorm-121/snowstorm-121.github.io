import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const home = "https://snowstorm-121.github.io/";
const api = "https://snowstorm-auth.2971234387.workers.dev";
const user = { id: 42, login: "river" };
const state = "A".repeat(43);
const verifier = "B".repeat(43);

function page(query = "", items = {}, responses = []) {
  const requests = [];
  const storage = new Map(Object.entries(items));
  const elements = {};
  function element() {
    return {
      addEventListener(name, handler) { this[name] = handler; },
      setAttribute(key, value) { this[key] = value; },
      removeAttribute(key) { delete this[key]; },
      focus() {},
    };
  }
  const window = element();
  const document = { ...element(), getElementById(id) { return elements[id] ??= element(); } };
  const location = { href: home + query, assign(url) { this.href = String(url); } };
  vm.runInNewContext(readFileSync(new URL("../assets/homepage/account.js", import.meta.url), "utf8"), {
    window, Date, setTimeout: (fn, ms) => setTimeout(fn, ms).unref(), clearTimeout, URL, crypto, TextEncoder, btoa, document, location, AbortSignal,
    history: { replaceState(_, __, url) { location.href = new URL(url, home).href; } },
    sessionStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: key => storage.delete(key),
    },
    fetch: async (url, options) => {
      requests.push({ url, ...options });
      return responses.shift();
    },
  });
  return { window, document, location, storage, requests, elements };
}

test("login requests config only on click and sends an independent S256 challenge without scopes", async () => {
  const p = page("?code=unrelated&iss=keep", {}, [Response.json({ clientId: "app" })]);
  await p.document.DOMContentLoaded();
  assert.equal(p.requests.length, 0);
  assert.equal(p.location.href, home + "?code=unrelated&iss=keep");
  await p.elements["account-toggle"].click();
  assert.equal(p.requests[0].url, api + "/config");
  const pending = JSON.parse(p.storage.get("github.pending"));
  assert.match(pending.verifier, /^[\w-]{43}$/);
  assert.match(pending.state, /^[\w-]{43}$/);
  assert.notEqual(pending.verifier, pending.state);
  const url = new URL(p.location.href);
  assert.equal(url.origin + url.pathname, "https://github.com/login/oauth/authorize");
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    client_id: "app", redirect_uri: home, state: pending.state, code_challenge_method: "S256",
    code_challenge: createHash("sha256").update(pending.verifier).digest("base64url"),
  });
});

function pending(age = 0) {
  return { "github.pending": JSON.stringify({ state, verifier, createdAt: Date.now() - age }) };
}

test("callback is cleaned before DOM ready, exchanged once, and logout requires confirmation", async () => {
  const p = page("?code=abc&state=" + state + "&iss=https%3A%2F%2Fgithub.com&keep=1#archive", pending(), [
    Response.json({ user, expiresAt: Date.now() + 5000, token: "session" }), Response.error(), new Response(null, { status: 204 }),
  ]);
  assert.equal(p.location.href, home + "?keep=1#archive");
  await p.document.DOMContentLoaded();
  assert.equal(p.storage.has("github.pending"), false);
  assert.equal(p.requests[0].url, api + "/session");
  assert.equal(p.requests[0].method, "POST");
  assert.deepEqual(JSON.parse(p.requests[0].body), { code: "abc", verifier });
  assert.equal(p.elements["account-label"].textContent, user.login);
  assert.match(p.elements["account-avatar"].src, /avatars.githubusercontent.com\/u\/42/);
  await p.elements["account-toggle"].click();
  await p.elements["account-logout"].click();
  assert.equal(p.storage.get("github.session"), "session");
  assert.match(p.elements["account-status"].textContent, /退出/);
  await p.elements["account-logout"].click();
  assert.equal(p.requests[2].method, "DELETE");
  assert.equal(p.requests[2].headers.Authorization, "Bearer session");
  assert.equal(p.storage.has("github.session"), false);
});

test("mismatched, expired, replayed and cancelled callbacks never exchange", async () => {
  for (const [query, data] of [["code=x&state=no", pending()], ["code=x&state=" + state, pending(600000)],
    ["code=x&state=" + state, {}], ["error=access_denied&state=" + state, pending()]]) {
    const p = page("?" + query, data);
    await p.document.DOMContentLoaded();
    assert.equal(p.location.href, home);
    assert.equal(p.requests.length, 0);
    assert.ok(p.elements["account-status"].textContent);
  }
});

test("restore clears only rejected sessions and shows network errors", async () => {
  for (const status of [401, 500, 200]) {
    const p = page("", { "github.session": "saved" }, [Response.json({ user, expiresAt: Date.now() + 5000 }, { status })]);
    await p.document.DOMContentLoaded();
    assert.equal(p.requests[0].headers.Authorization, "Bearer saved");
    assert.equal(p.storage.has("github.session"), status !== 401);
    if (status === 200) assert.equal(p.elements["account-label"].textContent, user.login);
    else assert.ok(p.elements["account-status"].textContent);
  }
});

test("an invalid callback cannot hide an existing session", async () => {
  const p = page("?code=abc&state=wrong", { "github.session": "saved" }, [Response.json({ user, expiresAt: Date.now() + 5000 })]);
  await p.document.DOMContentLoaded();
  assert.equal(p.requests.length, 1);
  assert.equal(p.requests[0].method, "GET");
  assert.equal(p.elements["account-label"].textContent, user.login);
  assert.ok(p.elements["account-status"].textContent);
});

test("unconfigured login stays on the page with feedback", async () => {
  const p = page("", {}, [new Response(null, { status: 503 })]);
  await p.document.DOMContentLoaded();
  await p.elements["account-toggle"].click();
  assert.equal(p.location.href, home);
  assert.match(p.elements["account-status"].textContent, /未配置/);
  assert.equal(p.storage.size, 0);
});

test("open page clears the account and menu at the original session deadline", async t => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: Date.now() });
  const p = page("", { "github.session": "saved" }, [Response.json({ user, expiresAt: Date.now() + 5000 })]);
  await p.document.DOMContentLoaded();
  await p.elements["account-toggle"].click();
  t.mock.timers.tick(4999);
  assert.equal(p.elements["account-label"].textContent, user.login);
  t.mock.timers.tick(1);
  assert.equal(p.elements["account-label"].textContent, "GitHub 登录");
  assert.equal(p.elements["account-menu"].hidden, true);
  assert.equal(p.storage.has("github.session"), false);
});

test("BFCache restore rechecks the current session without replaying a callback", async () => {
  const p = page("?code=abc&state=" + state, pending(), [
    Response.json({ user, token: "session", expiresAt: Date.now() + 5000 }), new Response(null, { status: 401 }),
  ]);
  await p.document.DOMContentLoaded();
  await p.window.pageshow?.({ persisted: false });
  assert.equal(p.requests.length, 1);
  await p.window.pageshow?.({ persisted: true });
  assert.deepEqual(p.requests.map(r => r.method), ["POST", "GET"]);
  assert.equal(p.elements["account-avatar"].hidden, true);
});

test("BFCache restore removes the old profile after logout elsewhere", async () => {
  const p = page("", { "github.session": "saved" }, [Response.json({ user, expiresAt: Date.now() + 5000 })]);
  await p.document.DOMContentLoaded();
  p.storage.clear();
  await p.window.pageshow?.({ persisted: true });
  assert.equal(p.elements["account-label"].textContent, "GitHub 登录");
});

const article = "/learning/中文/";
const discuss = "?" + new URLSearchParams({ discuss: article });
const destination = new URL(article + "#discussion", home).href;
const archive = () => Response.json([{ url: article }]);
const profile = () => Response.json({ user, token: "session", expiresAt: Date.now() + 5000 });

test("discussion login keeps the article across PKCE and rechecks it on return", async () => {
  const p = page(discuss + "&keep=1", {}, [archive(), Response.json({ clientId: "app" })]);
  assert.equal(p.location.href, home + "?keep=1");
  await p.document.DOMContentLoaded();
  const auth = new URL(p.location.href);
  assert.equal(auth.origin, "https://github.com");
  const query = "?code=abc&state=" + auth.searchParams.get("state");
  const back = page(query, Object.fromEntries(p.storage), [profile(), archive()]);
  await back.document.DOMContentLoaded();
  assert.equal(back.location.href, destination);
  assert.equal(back.storage.get("github.session"), "session");
  assert.equal(back.requests[1].url, "/assets/archive-index.json");

  const cancelled = page(query.replace("code=abc", "error=access_denied"), Object.fromEntries(p.storage));
  await cancelled.document.DOMContentLoaded();
  assert.equal(cancelled.location.href, home);
  assert.equal(cancelled.storage.size, 0);
  assert.equal(cancelled.requests.length, 0);
});

test("discussion reuses a valid session and starts login for an expired one", async () => {
  for (const valid of [true, false]) {
    const p = page(discuss, { "github.session": "saved" }, [
      valid ? profile() : new Response(null, { status: 401 }), archive(), Response.json({ clientId: "app" }),
    ]);
    await p.document.DOMContentLoaded();
    assert.equal(p.requests[0].headers.Authorization, "Bearer saved");
    if (valid) assert.equal(p.location.href, destination);
    else assert.equal(new URL(p.location.href).origin, "https://github.com");
  }
});

test("discussion ignores unknown and unsafe destinations at entry and callback", async () => {
  for (const path of ["https://example.org/", "//example.org/", "/\\example.org/", "/missing/"]) {
    const index = () => Response.json([{ url: path === "/missing/" ? article : path }]);
    const p = page("?" + new URLSearchParams({ discuss: path }), {}, [index(), Response.json({ clientId: "app" })]);
    await p.document.DOMContentLoaded();
    assert.equal(p.location.href, home);
    assert.equal(p.storage.size, 0);
    const stored = JSON.stringify({ state, verifier, createdAt: Date.now(), discuss: path });
    const back = page("?code=abc&state=" + state, { "github.pending": stored }, [profile(), index()]);
    await back.document.DOMContentLoaded();
    assert.equal(back.location.href, home);
    assert.equal(back.storage.get("github.session"), "session");
  }
});

test("an expired discussion callback never restarts login", async () => {
  const stored = JSON.stringify({ state, verifier, createdAt: Date.now(), discuss: article });
  const p = page("?code=abc&state=" + state, { "github.pending": stored }, [
    Response.json({ user, token: "session", expiresAt: Date.now() - 1 }), archive(), Response.json({ clientId: "app" }),
  ]);
  await p.document.DOMContentLoaded();
  assert.equal(p.location.href, home);
  assert.equal(p.storage.size, 0);
  assert.match(p.elements["account-status"].textContent, /过期/);
});

test("only the numeric owner gets a studio entry and logout hides it", async () => {
  for (const id of [131848509, 42]) {
    const p = page("", { "github.session": "saved" }, [
      Response.json({user:{id,login:"snowstorm-121"},expiresAt:Date.now()+60000}),new Response(null,{status:204})]);
    await p.document.DOMContentLoaded();
    assert.equal(p.elements["account-studio"].hidden,id!==131848509);
    await p.elements["account-logout"].click();
    assert.equal(p.elements["account-studio"].hidden,true);
  }
});

test("discussion login permits only canonical new article addresses",async()=>{
  const path="/posts/?id=51bd38d9-2f5e-45cc-800e-ca1446eee352";
  for(const link of [path,path+"&next=https://example.com", "/posts/?id=abc"]){
    const p=page("?discuss="+encodeURIComponent(link),{"github.session":"saved"},[Response.json({user,expiresAt:Date.now()+60000})]);
    await p.document.DOMContentLoaded();
    assert.equal(p.location.href,link===path ? home.slice(0,-1)+path+"#discussion":home);
  }
});
