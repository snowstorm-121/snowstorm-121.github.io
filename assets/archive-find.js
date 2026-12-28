(async () => {
  const path = decodeURIComponent(location.pathname).replace(/\/index\.html$/, "/");
  const element = (tag, text = "") => {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  };
  async function load(name) {
    const response = await fetch("/assets/archive-" + name + ".json");
    if (!response.ok) throw Error("Archive unavailable");
    return response.json();
  }

  const key = "archive-bookmark:" + path.split("/")[1];
  function bookmark() {
    try {
      const mark = JSON.parse(localStorage.getItem(key));
      if (typeof mark?.id === "string" && mark.id && typeof mark.chapter === "string" && mark.chapter) return mark;
    } catch { /* Storage may be blocked or contain invalid JSON. */ }
  }

  const notice = element("output");
  notice.className = "archive-bookmark-status";
  notice.setAttribute("role", "status");
  let timer;
  function save(mark) {
    let success = false;
    try {
      if (mark) localStorage.setItem(key, JSON.stringify(mark));
      else localStorage.removeItem(key);
      success = true;
    } catch { /* Keep the previous selection. */ }
    notice.textContent = success ? (mark ? "已在此浏览器保存章节书签" : "已移除书签") : "无法更新书签，请检查浏览器存储权限";
    clearTimeout(timer);
    timer = setTimeout(() => { notice.textContent = ""; }, 2600);
    return success;
  }

  if (path !== "/learning/" && path !== "/research/") {
    const index = await load("index").catch(() => []);
    const entry = index.find(item => item.url === path);
    if (!entry) return;
    const styles = element("link");
    styles.rel = "stylesheet";
    styles.href = "/assets/discussion.css";
    const discussion = element("script");
    discussion.src = "/assets/discussion.js";
    discussion.setAttribute("data-article", entry.url);
    document.body.append(styles, discussion);

    const date = entry.updated.slice(0, 16).replace("T", " ");
    const meta = element("div", `最后修改 ${date} · ${entry.words} 字 · 预计阅读 ${entry.minutes} 分钟`);
    meta.className = "archive-reading-meta";
    const title = document.querySelector(".note-article h1");
    if (title) title.after(meta);
    else document.querySelector(".research-case article.archive-content")?.prepend(meta);
    document.body.append(notice);
    const ribbons = new Map();
    function refresh() {
      const mark = bookmark();
      for (const [button, { id, chapter }] of ribbons) {
        const active = mark?.url === path && mark.id === id;
        button.setAttribute("aria-pressed", String(active));
        button.title = (active ? "移除书签 · " : "添加书签 · ") + chapter;
        button.setAttribute("aria-label", button.title);
      }
    }
    for (const heading of document.querySelectorAll(".note-article h2[id], .research-case article.archive-content section[id] > h2")) {
      const id = heading.id || heading.parentElement.id;
      const chapter = heading.textContent.trim();
      const button = element("button");
      button.type = "button";
      button.className = "archive-ribbon";
      ribbons.set(button, { id, chapter });
      button.addEventListener("click", () => {
        const mark = bookmark();
        const active = mark?.url === path && mark.id === id;
        if (save(active ? null : { url: path, id, chapter })) refresh();
      });
      heading.append(button);
    }
    refresh();
    window.addEventListener("pageshow", event => { if (event.persisted) refresh(); });
    return;
  }

  const search = element("div");
  search.className = "archive-find";
  search.setAttribute("role", "search");
  const row = element("div");
  const input = element("input");
  input.type = "search";
  input.autocomplete = "off";
  input.placeholder = path === "/learning/" ? "搜索学习笔记的标题或正文" : "搜索研究案例的标题或正文";
  input.setAttribute("aria-label", input.placeholder);
  const clear = element("button", "清空");
  clear.type = "button";
  const sort = element("select");
  sort.setAttribute("aria-label", "结果排序");
  for (const [value, label] of [["rank", "相关度"], ["recent", "最近修改"], ["short", "用时最短"]]) {
    const option = element("option", label);
    option.value = value;
    sort.append(option);
  }
  clear.hidden = sort.hidden = true;
  const status = element("output");
  status.setAttribute("role", "status");
  const list = element("ul");
  list.className = "archive-find-results";
  row.append(input, clear, sort);
  search.append(row, status, list);
  document.querySelector(".archive-photo").after(search);

  function highlight(node, text, at, size) {
    if (at < 0) node.textContent = text;
    else node.append(text.slice(0, at), element("mark", text.slice(at, at + size)), text.slice(at + size));
  }

  let data, revision = 0;
  async function update() {
    const current = ++revision;
    const query = input.value.trim().toLowerCase();
    list.replaceChildren();
    clear.hidden = !input.value;
    if (!query) sort.hidden = true;
    status.textContent = "";
    if (!query) return;
    if (!data) status.textContent = "正在加载文章…";
    data ??= Promise.all([load("index"), load("text")]);
    let index, texts;
    try {
      [index, texts] = await data;
    } catch {
      data = null;
      if (current === revision) status.textContent = "加载失败，请重新输入以重试。";
      return;
    }
    if (current !== revision) return;
    const matches = [];
    for (const entry of index) {
      if (!entry.url.startsWith(path)) continue;
      const title = entry.title.toLowerCase();
      const body = texts[entry.url] || "";
      const heading = title.indexOf(query);
      const at = body.toLowerCase().indexOf(query);
      if (heading < 0 && at < 0) continue;
      const rank = title === query ? 0 : heading === 0 ? 1 : heading > 0 ? 2 : 3;
      matches.push({ entry, body, heading, at, rank });
    }
    matches.sort((a, b) => {
      if (sort.value === "recent") return Date.parse(b.entry.updated) - Date.parse(a.entry.updated);
      if (sort.value === "short") return a.entry.minutes - b.entry.minutes;
      return a.rank - b.rank;
    });
    status.textContent = matches.length ? `找到 ${matches.length} 篇文章` : "没有找到相关文章，试试更短的关键词。";
    sort.hidden = matches.length < 2;
    for (const { entry, body, heading, at } of matches) {
      const item = element("li");
      const link = element("a");
      link.href = entry.url;
      const title = element("strong");
      highlight(title, entry.title, heading, query.length);
      const snippet = element("span");
      const start = Math.max(0, at - 26);
      const end = start + 96 + query.length;
      if (start) snippet.append("…");
      highlight(snippet, body.slice(start, end), at - start, query.length);
      if (end < body.length) snippet.append("…");
      link.append(title, element("small", entry.updated.slice(0, 10) + " · " + entry.minutes + " 分钟"), snippet);
      item.append(link);
      list.append(item);
    }
  }

  function reset() {
    input.value = "";
    input.focus();
    update();
  }
  input.addEventListener("input", event => { if (!event.isComposing) return update(); });
  input.addEventListener("compositionend", update);
  input.addEventListener("keydown", event => {
    if (event.key === "Escape" && !event.isComposing) {
      event.preventDefault();
      reset();
    }
  });
  clear.addEventListener("click", reset);
  sort.addEventListener("change", update);

  document.body.append(notice);
  const slip = element("aside");
  slip.className = "archive-slip";
  search.append(slip);
  async function showBookmark() {
    slip.replaceChildren();
    const mark = bookmark();
    if (!mark) return;
    const index = await load("index").catch(() => []);
    const entry = index.find(item => item.url === mark.url && item.url.startsWith(path));
    if (!entry) return;
    const link = element("a");
    link.href = entry.url + "#" + encodeURIComponent(mark.id.toWellFormed());
    link.append(element("small", "从书签继续阅读 →"), element("strong", entry.title), element("span", mark.chapter));
    const remove = element("button", "移除书签");
    remove.type = "button";
    remove.addEventListener("click", () => {
      if (save(null)) {
        slip.replaceChildren();
        input.focus();
      }
    });
    slip.replaceChildren(link, remove);
  }
  window.addEventListener("pageshow", event => { if (event.persisted) return showBookmark(); });
  await showBookmark();
})();
