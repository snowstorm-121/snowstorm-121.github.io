(() => {
  const article = document.querySelector(".note-article, .research-case article.archive-content");
  if (!article) return;
  const path = document.currentScript.dataset.article;
  const element = (tag, text = "") => {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  };
  function button(text, click) {
    const node = element("button", text);
    node.type = "button";
    node.addEventListener("click", click);
    return node;
  }

  const panel = element("section");
  panel.id = "discussion";
  panel.setAttribute("aria-label", "文章讨论");
  const top = element("div");
  top.className = "discussion-row";
  const title = element("h2", "评论");
  const like = button("", () => update({ action: "like", liked: !data.liked }));
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const heart = document.createElementNS("http://www.w3.org/2000/svg", "path");
  heart.setAttribute("d", "M12 21 3.6 12.6C-2 6.4 6.2-1 12 5.6 17.8-1 26 6.4 20.4 12.6Z");
  svg.append(heart);
  const likes = element("span", "点赞");
  like.append(svg, likes);
  top.append(title, like);

  const login = element("a", "用 GitHub 登录后点赞或评论 →");
  login.href = "/?" + new URLSearchParams({ discuss: path });
  const editor = element("div");
  const field = element("textarea");
  field.maxLength = 1000;
  field.rows = 3;
  field.placeholder = "写下你的想法…";
  field.setAttribute("aria-label", "公开评论，最多 1000 字");
  field.addEventListener("input", controls);
  const actions = element("div");
  actions.className = "discussion-row";
  const identity = element("span");
  const publish = button("发表评论", () => update({ action: "comment", body: field.value.trim() }));
  actions.append(identity, publish);
  editor.append(field, actions);
  const status = element("output");
  status.setAttribute("role", "status");
  const retry = button("重试", () => update(null, retryBefore));
  const list = element("div");
  const more = button("加载更多", () => update(null, cursor));
  panel.append(top, element("small", "评论会公开显示你的 GitHub 用户名和头像。"), login, editor, status, retry, list, more);
  article.append(panel);

  const key = "github.session";
  function sessionToken() {
    try { return sessionStorage.getItem(key); } catch { return null; }
  }
  let token = sessionToken(), data, busy, cursor, retryBefore;
  window.addEventListener("pageshow", event => {
    if (!event.persisted || sessionToken() === token) return;
    panel.hidden = true;
    field.value = "";
    location.reload();
  });

  function controls() {
    panel.setAttribute("aria-busy", String(busy));
    like.disabled = busy || !data?.user;
    login.hidden = !data || !!data.user;
    editor.hidden = !data?.user;
    field.disabled = busy;
    publish.disabled = busy || !field.value.trim();
    more.hidden = !data?.more;
    more.disabled = busy;
  }

  function render(append) {
    title.textContent = "评论 · " + data.total;
    likes.textContent = "点赞 " + data.likes;
    like.setAttribute("aria-pressed", String(data.liked));
    identity.textContent = data.user ? "@" + data.user.login : "";
    if (!append) list.replaceChildren();
    for (const comment of data.comments) {
      cursor = comment.id;
      const row = element("div");
      row.className = "discussion-comment";
      const avatar = element("img");
      avatar.src = "https://avatars.githubusercontent.com/u/" + comment.githubId + "?s=80";
      avatar.alt = "";
      avatar.loading = "lazy";
      avatar.referrerPolicy = "no-referrer";
      const date = new Date(comment.createdAt);
      const time = element("time", date.toLocaleString("zh-CN", { dateStyle: "medium", timeStyle: "short" }));
      time.dateTime = date.toISOString();
      row.append(avatar, element("strong", comment.login), time);
      if (comment.canDelete) row.append(button("删除", () => {
        if (confirm("确定删除这条评论？")) return update({ action: "delete", id: comment.id });
      }));
      row.append(element("p", comment.body));
      list.append(row);
    }
  }

  async function request(action, before) {
    const params = new URLSearchParams({ article: path });
    if (before) params.set("before", before);
    const headers = {};
    if (token) headers.Authorization = "Bearer " + token;
    if (action) headers["Content-Type"] = "application/json";
    const response = await fetch("https://snowstorm-auth.2971234387.workers.dev/discussion?" + params, {
      method: action ? "POST" : "GET", headers, body: action ? JSON.stringify(action) : undefined,
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw response.status;
    if (!action) return response.json();
  }

  async function update(action, before) {
    if (busy) return;
    busy = true;
    controls();
    list.inert = true;
    retry.hidden = true;
    status.textContent = action ? "正在提交…" : "正在加载评论…";
    try {
      if (action) {
        await request(action);
        if (action.action === "comment") field.value = "";
      }
      data = await request(null, before);
      render(before);
      status.textContent = data.total ? "" : "还没有评论。";
    } catch (code) {
      if (code === 401 && token) {
        try {
          if (sessionStorage.getItem(key) === token) sessionStorage.removeItem(key);
        } catch { /* Storage may be blocked. */ }
        token = data = null;
        list.replaceChildren();
        busy = false;
        await update();
        if (data) status.textContent = "登录已过期，请重新登录。";
        return;
      }
      status.textContent = code === 429 ? "评论太频繁，请稍后再发。" : "请求失败，请刷新评论后再试。";
      retryBefore = before;
      retry.hidden = false;
    } finally {
      busy = false;
      list.inert = false;
      controls();
    }
  }

  const ready = update();
  if (location.hash === "#discussion") panel.scrollIntoView();
  return ready;
})();
