(async () => {
  const get = id => document.getElementById(id);
  const studio = get("studio"), title = get("title"), body = get("body"), section = get("section");
  const search = get("search"), articles = get("articles"), rendered = get("rendered");
  const status = text => { get("status").textContent = text; };
  const originals = new Map();
  let posts, current, dirty = false;

  async function request(query, payload) {
    const token = sessionStorage.getItem("github.session");
    if (!token) throw 401;
    const response = await fetch("https://snowstorm-auth.2971234387.workers.dev/posts" + query, {
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(20000),
      method: payload ? "POST" : "GET",
      headers: { Authorization: "Bearer " + token, ...(payload && { "Content-Type": "application/json" }) },
      body: payload && JSON.stringify(payload),
    });
    if (!response.ok) throw response.status;
    if (response.status !== 204) return response.json();
  }

  async function run(task) {
    if (studio.inert) return;
    studio.inert = true;
    try {
      await task();
    } catch (error) {
      if (error === 409) status("版本已变更。请复制保留当前修改，刷新页面后再编辑。");
      else if (error === 401 || error === 403) status("仅限站主使用，请在首页登录站主的 GitHub 账号。");
      else if (error === 400) status("请检查分区、标题和正文长度。");
      else status("操作未能确认，请检查网络和文章状态后再试。");
    } finally {
      studio.inert = false;
    }
  }

  async function refresh() {
    const { posts: online } = await request("?manage=1");
    const next = new Map(originals);
    for (const post of online) next.set(post.url, post);
    posts = next;
  }

  function list() {
    const term = search.value.trim().toLowerCase();
    articles.replaceChildren();
    const matches = [...posts.values()].filter(p => (p.title + " " + p.url).toLowerCase().includes(term));
    matches.sort((a, b) => Date.parse(b.updated) - Date.parse(a.updated));
    get("total").textContent = matches.length;
    for (const post of matches) {
      const button = document.createElement("button");
      button.dataset.url = post.url;
      button.setAttribute("aria-current", String(current.url === post.url));
      button.textContent = post.title;
      const meta = document.createElement("small");
      const state = post.hidden ? "已下架" : post.version ? "已发布" : "原文";
      meta.textContent = (post.section === "learning" ? "学习" : "研究") + " · " + state + "　" + post.updated.slice(0, 10);
      button.append(meta);
      button.onclick = () => open(post);
      articles.append(button);
    }
    if (!matches.length) articles.textContent = "没有匹配的文章";
  }

  function preview(show) {
    if (show) window.renderMarkdown(rendered, body.value, true);
    body.hidden = show;
    rendered.hidden = !show;
    get("preview").setAttribute("aria-pressed", String(show));
    get("edit").setAttribute("aria-pressed", String(!show));
  }

  function update() {
    dirty = current.title !== title.value || current.body !== body.value || current.section !== section.value;
    get("count").textContent = (dirty ? "未保存 · " : "") + body.value.length.toLocaleString() + " 字符";
  }

  function display(post = { title: "", section: "learning", body: "" }) {
    current = post;
    const legacy = originals.has(post.url);
    title.value = post.title;
    body.value = post.body;
    section.value = post.section;
    section.disabled = legacy;
    get("warning").hidden = !legacy;
    get("delete").hidden = legacy || !post.url;
    get("hide").hidden = !legacy || post.hidden;
    get("restore").hidden = !legacy || !post.version;
    get("view").hidden = !post.url || post.hidden;
    get("view").href = post.url || "";
    get("save").textContent = post.hidden ? "重新发布" : post.url ? "发布修改" : "发布文章";
    preview(false);
    update();
    list();
  }

  function open(item) {
    if (dirty && !confirm("有未保存的修改，确定丢弃吗？")) return;
    return run(async () => {
      status("正在读取…");
      if (item) {
        const post = item.version || item.hidden ? (await request("?" + new URLSearchParams({ manage: 1, url: item.url }))).post : item;
        const content = post.body ?? await window.originalMarkdown(post.url);
        posts.set(post.url, post);
        display({ ...post, body: content });
      } else display();
      status("");
      get("editor").scrollIntoView({ block: "nearest" });
    });
  }

  function submit(action) {
    const { url, version, hidden } = current;
    const payload = url ? { action, url, version } : { action };
    if (action === "save") {
      if (!title.value.trim() || !body.value.trim() || title.value.length > 120 || body.value.length > 200000) {
        return status("标题和正文不能为空，标题最多 120 字符，正文最多 200,000 字符。");
      }
      if (hidden && !confirm("将按 Markdown 重新公开文章，复杂排版和交互可能丢失。确定发布吗？")) return;
      if (version === 0 && !confirm("将按 Markdown 发布，复杂排版和交互可能丢失。保留原文件，确定发布吗？")) return;
      Object.assign(payload, { title: title.value.trim(), body: body.value, section: section.value });
    } else {
      const prompt = {
        hide: "下架后原文件仍可访问，在线版本会保留。确定下架吗？",
        restore: "将丢弃所有在线修改并公开原文。确定恢复吗？",
        delete: "将永久删除文章及其评论和点赞，无法撤销。确定删除吗？",
      };
      if (!confirm("《" + current.title + "》\n" + (dirty ? "未保存的修改会丢失。\n" : "") + prompt[action])) return;
    }
    return run(async () => {
      status("正在提交…");
      const result = await request("", payload);
      search.value = "";
      if (action === "save") {
        posts.set(result.post.url, result.post);
        display(result.post);
        status("已发布，可查看文章。");
      } else {
        if (action === "hide") {
          try {
            await refresh();
          } catch {
            posts.set(url, { ...current, hidden: true });
            display();
            return status("已下架。列表更新失败，请刷新页面。");
          }
        } else if (action === "restore") posts.set(url, originals.get(url));
        else posts.delete(url);
        display();
        status({ hide: "已下架。", restore: "已恢复原文。", delete: "已删除。" }[action]);
      }
    });
  }

  search.oninput = list;
  title.oninput = body.oninput = section.onchange = update;
  get("preview").onclick = () => preview(true);
  get("edit").onclick = () => preview(false);
  get("new").onclick = () => open();
  for (const action of ["save", "delete", "hide", "restore"]) get(action).onclick = () => submit(action);
  window.addEventListener("beforeunload", event => {
    if (dirty) {
      event.preventDefault();
      event.returnValue = true;
    }
  });

  await run(async () => {
    if (!sessionStorage.getItem("github.session")) throw 401;
    const index = await fetch("/assets/archive-index.json", { cache: "no-store" });
    if (!index.ok) throw index.status;
    for (const entry of await index.json()) {
      originals.set(entry.url, { ...entry, version: 0, section: entry.url.split("/")[1] });
    }
    await refresh();
    display();
    get("home").hidden = true;
    studio.hidden = false;
    status("");
  });
  const url = new URLSearchParams(window.location?.search).get("url");
  if (!studio.hidden && url && posts.has(url)) await open(posts.get(url));
})();
