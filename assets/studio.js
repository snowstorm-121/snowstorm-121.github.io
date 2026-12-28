(async () => {
  const get = id => document.getElementById(id);
  const studio = get("studio"), title = get("title"), body = get("body"), section = get("section");
  const search = get("search"), articles = get("articles"), rendered = get("rendered");
  const status = text => { get("status").textContent = text; };
  const originals = new Map();
  let posts, current, dirty = false;

  async function request(query, payload, endpoint = "/posts") {
    const token = sessionStorage.getItem("github.session");
    if (!token) throw 401;
    const response = await fetch("https://snowstorm-auth.2971234387.workers.dev" + endpoint + query, {
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(20000),
      method: payload ? "POST" : "GET",
      headers: { Authorization: "Bearer " + token, ...(payload && { "Content-Type": endpoint === "/media" ? "image/webp" : "application/json" }) },
      body: endpoint === "/media" ? payload : payload ? JSON.stringify(payload) : undefined,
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
    const mode = show === "split" ? "split" : show ? "preview" : "edit";
    get("pages").dataset.mode = mode;
    body.hidden = mode === "preview";
    rendered.hidden = !show;
    for (const id of ["preview","split","edit"]) get(id).setAttribute("aria-pressed", String(mode === id));
  }

  function update() {
    dirty = current.title !== title.value || current.body !== body.value || current.section !== section.value;
    get("count").textContent = (dirty ? "未发布 · " : "") + body.value.length.toLocaleString() + " 字符";
  }

  function display(post = { title: "", section: "learning", body: "" }, draftWarning) {
    current = post;
    timeline.hidden = true;
    get("history").hidden = !post.version;
    checkDraft(draftWarning);
    const legacy = originals.has(post.url);
    title.value = post.title;
    body.value = post.body;
    section.value = post.section;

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
    if (dirty && !confirm("有未发布的修改，请确认本机草稿已保存。仍要切换吗？")) return;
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
        restore: "将丢弃所有在线修改、版本记录并公开原文。确定恢复吗？",
        delete: "将永久删除文章、版本记录、评论和点赞，无法撤销。确定删除吗？",
      };
      if (!confirm("《" + current.title + "》\n" + (dirty ? "未保存的修改会丢失。\n" : "") + prompt[action])) return;
    }
    return run(async () => {
      status("正在提交…");
      const result = await request("", payload);
      search.value = "";
      const warning = writeDraft(null);
      if (action === "save") {
        posts.set(result.post.url, result.post);
        display(result.post, warning);
        status("已发布，可查看文章。");
      } else {
        if (action === "hide") {
          try {
            await refresh();
          } catch {
            posts.set(url, { ...current, hidden: true });
            display(undefined, warning);
            return status("已下架。列表更新失败，请刷新页面。");
          }
        } else if (action === "restore") posts.set(url, originals.get(url));
        else posts.delete(url);
        display(undefined, warning);
        status({ hide: "已下架。", restore: "已恢复原文。", delete: "已删除。" }[action]);
      }
    });
  }

  const draftKey = () => "studio.draft:" + (current.url || "new");
  const draftStatus = text => { get("draft-status").textContent = text; };
  const snapshot = () => ({ title: title.value, body: body.value, section: section.value });
  let stored, previous, draftRaw;
  function writeDraft(next) {
    try {
      const key = draftKey();
      if (localStorage.getItem(key) !== draftRaw)
        return "其他标签页已更改本机草稿。" + (next === null ? "本页未清除草稿。" : "本页修改未保存，请复制保留。");
      if (next === null) localStorage.removeItem(key);
      else localStorage.setItem(key, next);
      draftRaw = next;
    } catch { return next === null ? "无法清除本机草稿" : "本机存储不可用，请复制保留修改"; }
  }

  function saveDraft() {
    update();
    if (get("pages").dataset.mode === "split") window.renderMarkdown(rendered, body.value, true);
    const next = dirty ? JSON.stringify({ ...snapshot(), time: Date.now(), version: current.version }) : null;
    const warning = writeDraft(next);
    draftStatus(warning || (dirty ? "草稿已存于此浏览器 · " + new Date().toLocaleTimeString("zh-CN") : "草稿仅保存在此浏览器"));
  }

  function lockDraft(locked) {
    get("draft").hidden = !locked;
    title.readOnly = body.readOnly = locked;
    section.disabled = locked || originals.has(current.url);
    for (const id of ["save","upload","history","delete","restore","hide"]) get(id).disabled = locked;
  }

  function checkDraft(warning) {
    stored = null;
    draftRaw = undefined;
    draftStatus(warning || "草稿仅保存在此浏览器");
    try {
      draftRaw = localStorage.getItem(draftKey());
      stored = JSON.parse(draftRaw);
    } catch { draftStatus("无法读取本机草稿"); }
    lockDraft(!!stored);
    if (stored) get("draft-info").textContent =
      (stored.version !== current.version ? "线上版本已变更 · " : "") +
      "本机草稿 · " + new Date(stored.time).toLocaleString("zh-CN");
  }

  function loadDraft(post) {
    title.value = post.title;
    body.value = post.body;
    if (!originals.has(current.url)) section.value = post.section;
    preview(false);
    saveDraft();
    body.focus();
  }
  get("recover").onclick = () => { lockDraft(false); loadDraft(stored); };
  get("discard").onclick = () => {
    if (!confirm("丢弃本机草稿？此操作不可撤销。")) return;
    checkDraft(writeDraft(null));
  };

  const timeline = get("timeline");
  get("close-history").onclick = () => { timeline.hidden = true; };
  get("history").onclick = () => run(async () => {
    const params = new URLSearchParams({ url: current.url });
    const { versions } = await request("?" + params, null, "/history");
    timeline.hidden = false;
    get("compare").hidden = true;
    status("");
    const list = get("versions");
    list.replaceChildren();
    if (!versions.length) list.textContent = "还没有历史版本。下次发布修改时，将自动保留本次正文。";
    for (const item of versions) {
      const button = document.createElement("button");
      button.textContent = new Date(item.updated).toLocaleString("zh-CN") + " · " + item.title;
      button.onclick = () => run(async () => {
        params.set("version", item.version);
        const result = await request("?" + params, null, "/history");
        previous = result.post;
        get("past").textContent = previous.title + "\n\n" + previous.body;
        get("present").textContent = title.value + "\n\n" + body.value;
        get("compare").hidden = false;
      });
      list.append(button);
    }
  });
  get("use-version").onclick = () => {
    if (dirty && !confirm("用历史版本替换当前未发布的草稿？")) return;
    timeline.hidden = true;
    loadDraft(previous);
    status("已载入草稿，发布后读者才能看到修改。");
  };
  get("focus").onclick = () => {
    const focus = studio.dataset.focus !== "yes";
    studio.dataset.focus = focus ? "yes" : "no";
    get("focus").textContent = focus ? "退出专注" : "专注";
    get("focus").setAttribute("aria-pressed", String(focus));
  };
  get("split").onclick = () => preview("split");

  async function compress(file) {
    const image = await createImageBitmap(file);
    try {
      const canvas = document.createElement("canvas");
      for (const width of [2048, 1440, 960]) {
        const scale = Math.min(1, width / Math.max(image.width, image.height));
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/webp", .85));
        if (blob?.type === "image/webp" && blob.size <= 900000) return blob;
      }
    } finally { image.close(); }
    throw Error();
  }

  function upload(file) {
    if (!file || body.readOnly || studio.inert) return;
    if (!["image/png","image/jpeg","image/webp"].includes(file.type) || file.size > 16000000)
      return status("请选择 16 MB 以内的 PNG、JPEG 或 WebP 图片。");
    if (!confirm("图片会压缩并上传到公开地址。即使没有发布或删除文章，图片仍可通过链接访问。继续上传？")) return;
    const start = body.selectionStart;
    return run(async () => {
      status("正在处理图片…");
      let image;
      try { image = await compress(file); }
      catch { return status("图片无法解码或压缩，请换一张图片，或使用支持 WebP 编码的浏览器。"); }
      const { url } = await request("", image, "/media");
      const code = "\n\n![图片](" + url + ")\n\n";
      if (body.value.length + code.length > body.maxLength) return status("正文已满，请复制图片链接 " + url);
      body.setRangeText(code, start, start, "end");
      saveDraft();
      if (body.hidden) preview(true);
      status("图片已插入，可修改方括号中的说明。");
    });
  }
  const picture = get("picture");
  get("upload").onclick = () => picture.click();
  picture.onchange = () => { upload(picture.files[0]); picture.value = ""; };
  body.ondragover = event => { if (event.dataTransfer.types.includes("Files")) event.preventDefault(); };
  body.ondrop = body.onpaste = event => {
    const file = (event.clipboardData || event.dataTransfer).files[0];
    if (!file) return;
    event.preventDefault();
    upload(file);
  };

  window.addEventListener("pageshow", event => {
    if (event.persisted) { studio.hidden = true; window.location.reload(); }
  });
  search.oninput = list;
  title.oninput = body.oninput = section.onchange = saveDraft;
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
