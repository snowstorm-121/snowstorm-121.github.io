(() => {
  const api = "https://snowstorm-auth.2971234387.workers.dev";
  const sessionKey = "github.session";
  const pendingKey = "github.pending";
  const url = new URL(location.href);
  const params = url.searchParams;
  const home = url.pathname === "/" || url.pathname === "/index.html";
  const discuss = home && params.get("discuss");
  if (home && params.has("discuss")) {
    params.delete("discuss");
    history.replaceState(history.state, "", url);
  }
  let callback;
  if (params.has("state") && (params.has("code") || params.has("error"))) {
    callback = { state: params.get("state"), code: params.get("code"), error: params.get("error") };
    for (const key of ["code", "state", "error", "error_description", "error_uri", "iss"]) params.delete(key);
    history.replaceState(history.state, "", url);
  }

  function encode(bytes) {
    return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
  }

  function request(path, options) {
    return fetch(api + path, { ...options, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(15000) });
  }

  document.addEventListener("DOMContentLoaded", () => {
    const account = document.getElementById("account");
    const toggle = document.getElementById("account-toggle");
    const avatar = document.getElementById("account-avatar");
    const label = document.getElementById("account-label");
    const menu = document.getElementById("account-menu");
    const studio = document.getElementById("account-studio");
    const logout = document.getElementById("account-logout");
    const status = document.getElementById("account-status");
    let token;
    let expiryTimer;

    function showMenu(open) {
      menu.hidden = !open;
      toggle.setAttribute("aria-expanded", String(open));
    }

    function resetProfile() {
      clearTimeout(expiryTimer);
      window.readerSpace?.profile(null);
      menu.hidden = true;
      studio.hidden = true;
      avatar.hidden = true;
      document.getElementById("account-name").textContent = "";
      avatar.removeAttribute("src");
      label.textContent = "GitHub 登录";
      toggle.removeAttribute("aria-expanded");
    }

    function signedOut(expired) {
      resetProfile();
      if (sessionStorage.getItem(sessionKey) === token) sessionStorage.removeItem(sessionKey);
      token = null;
      if (expired) status.textContent = "登录已过期，请重新登录。";
    }

    function signedIn({ user, expiresAt }) {
      if (!Number.isSafeInteger(user?.id) || !user.login || !Number.isSafeInteger(expiresAt)) throw new Error();
      const remaining = expiresAt - Date.now();
      if (remaining <= 0) return signedOut(true);
      clearTimeout(expiryTimer);
      expiryTimer = setTimeout(() => signedOut(true), remaining);
      studio.hidden = user.id !== 131848509;
      label.textContent = user.login;
      document.getElementById("account-name").textContent = "@" + user.login;
      avatar.src = "https://avatars.githubusercontent.com/u/" + user.id + "?s=64";
      avatar.hidden = false;
      window.readerSpace?.profile(user);
      showMenu(false);
    }

    async function run(action, failure) {
      status.textContent = "";
      toggle.disabled = logout.disabled = true;
      try {
        await action();
      } catch {
        status.textContent = failure;
      } finally {
        toggle.disabled = logout.disabled = false;
      }
    }

    async function login(discuss) {
      const response = await request("/config");
      if (response.status === 503) {
        status.textContent = "GitHub 登录暂未配置。";
        return;
      }
      if (!response.ok) throw new Error();
      const { clientId } = await response.json();
      if (!clientId) throw new Error();
      const verifier = encode(crypto.getRandomValues(new Uint8Array(32)));
      const state = encode(crypto.getRandomValues(new Uint8Array(32)));
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
      const authorize = new URL("https://github.com/login/oauth/authorize");
      authorize.searchParams.set("client_id", clientId);
      authorize.searchParams.set("redirect_uri", "https://snowstorm-121.github.io/");
      authorize.searchParams.set("state", state);
      authorize.searchParams.set("code_challenge", encode(new Uint8Array(digest)));
      authorize.searchParams.set("code_challenge_method", "S256");
      sessionStorage.setItem(pendingKey, JSON.stringify({ verifier, state, discuss, createdAt: Date.now() }));
      location.assign(authorize);
    }

    async function openDiscussion(path) {
      if (!home || typeof path !== "string") return;
      const target = new URL(path, url);
      if (target.origin !== url.origin) return;
      if (!/^\/posts\/\?id=[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(path)) {
        if (!/^\/(learning|research)\//.test(path) || decodeURIComponent(target.pathname) !== path) return;
        const response = await fetch("/assets/archive-index.json", { signal: AbortSignal.timeout(15000) });
        if (!response.ok) throw new Error();
        if (!(await response.json()).some(article => article.url === path)) return;
      }
      if (!token) {
        if (!callback) await login(path);
        return;
      }
      target.hash = "discussion";
      location.assign(target);
    }

    async function exchange() {
      const stored = sessionStorage.getItem(pendingKey);
      sessionStorage.removeItem(pendingKey);
      if (sessionStorage.getItem(sessionKey)) {
        status.textContent = "已保留当前登录，请先退出再切换账号。";
        return session("GET");
      }
      const pending = JSON.parse(stored);
      const age = Date.now() - pending?.createdAt;
      if (!pending || !callback.state || pending.state !== callback.state || !(age >= 0 && age < 600000)) {
        status.textContent = "登录请求已失效，请重新登录。";
        return;
      }
      if (callback.error === "access_denied") {
        status.textContent = "已取消 GitHub 登录。";
        return;
      }
      if (callback.error || !callback.code) throw new Error();
      const response = await request("/session", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: callback.code, verifier: pending.verifier }),
      });
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (!data.token) throw new Error();
      sessionStorage.setItem(sessionKey, data.token);
      token = data.token;
      signedIn(data);
      if (token && pending.discuss) await run(() => openDiscussion(pending.discuss), "无法返回评论区，请重新打开文章。");
    }

    async function session(method) {
      token = sessionStorage.getItem(sessionKey);
      if (!token) return;
      const response = await request("/session", { method, headers: { Authorization: "Bearer " + token } });
      if (response.status === 401 || (method === "DELETE" && response.status === 204)) {
        signedOut(method === "GET");
        return;
      }
      if (!response.ok || method === "DELETE") throw new Error();
      signedIn(await response.json());
    }

    toggle.addEventListener("click", () => {
      status.textContent = "";
      if (!token) return run(login, "暂时无法登录，请稍后重试。");
      if (avatar.hidden) return run(() => session("GET"), "无法确认登录状态，点击重试。");
      showMenu(menu.hidden);
    });
    logout.addEventListener("click", async () => {
      showMenu(false);
      await run(() => session("DELETE"), "退出失败，请重试。");
      toggle.focus();
    });
    function close() {
      status.textContent = "";
      if (!menu.hidden) showMenu(false);
    }
    account.addEventListener("focusout", event => {
      if (event.relatedTarget && !account.contains(event.relatedTarget)) close();
    });
    document.addEventListener("click", event => {
      if (!account.contains(event.target)) close();
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && (!menu.hidden || status.textContent)) {
        close();
        toggle.focus();
      }
    });
    function restore() {
      resetProfile();
      return run(() => session("GET"), "无法确认登录状态，点击重试。");
    }
    window.addEventListener("pageshow", event => {
      if (event.persisted) return restore();
    });
    if (callback) return run(exchange, "登录失败，请重新登录。");
    if (discuss) return run(async () => {
      await session("GET");
      await openDiscussion(discuss);
    }, "无法打开评论区，请稍后重试。");
    return restore();
  });
})();
