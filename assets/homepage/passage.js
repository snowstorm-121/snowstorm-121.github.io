(() => {
  const dialog = document.querySelector("#passage");
  if (!dialog?.showModal || !window.fetch || !window.AbortSignal?.timeout) return;

  const result = document.querySelector("#passage-result");
  const template = document.querySelector("#passage-template");
  const next = document.querySelector("#passage-next");
  const limits = dialog.querySelectorAll("[data-limit]");
  const root = document.documentElement;
  const seen = new Map();
  const archivePath = /^\/(learning\/pytorch\/notes|learning\/datawhale|research)\/(?:[\p{L}\d_-]+\/)*[\p{L}\d_-]+(?:\/|\.html)$/u;
  const postPath = /^\/posts\/\?id=[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
  let articles, opener, overflow, last;
  let limit = 10;
  let generation = 0;

  function merge(index, { posts }) {
    if (!Array.isArray(index) || !Array.isArray(posts)) throw new Error();
    const entries = new Map();
    for (const entry of index) {
      if (typeof entry.url !== "string") throw new Error();
      if (archivePath.test(entry.url) && !entry.hidden) entries.set(entry.url, entry);
    }
    const changed = new Set();
    for (const entry of posts) {
      const { url, hidden, section } = entry;
      if (typeof url !== "string" || typeof hidden !== "boolean" || changed.has(url)) throw new Error();
      changed.add(url);
      if (hidden) entries.delete(url);
      else if (entries.has(url)) {
        if (section !== url.split("/")[1]) throw new Error();
        entries.set(url, entry);
      } else if (postPath.test(url) && ["learning", "research"].includes(section)) {
        entries.set(url, entry);
      }
    }
    for (const { title, minutes } of entries.values()) {
      if (typeof title !== "string" || !title.trim() || !Number.isSafeInteger(minutes) || minutes < 1) throw new Error();
    }
    return [...entries.values()];
  }

  function draw() {
    const pool = articles.filter(article => !limit || article.minutes <= limit);
    next.disabled = pool.length < 2;
    next.textContent = pool.length === 1 ? "仅此一篇" : "换一张";
    if (!pool.length) {
      result.textContent = limit ? "这个时长内暂无文章，试试不限时长吧。" : "暂时没有可读的文章。";
      return;
    }
    const used = seen.get(limit) || new Set();
    seen.set(limit, used);
    let choices = pool.filter(article => !used.has(article.url));
    if (!choices.length || (choices.length === 1 && choices[0].url === last)) {
      used.clear();
      choices = pool;
    }
    if (choices.length > 1) choices = choices.filter(article => article.url !== last);
    const { url, title, minutes, section } = choices[Math.floor(Math.random() * choices.length)];
    used.add(url);
    last = url;
    const label = url.startsWith("/learning/pytorch/") ? "PyTorch"
      : url.startsWith("/learning/datawhale/") ? "Datawhale"
      : section === "learning" ? "学习笔记" : "项目案例";
    const ticket = template.content.cloneNode(true);
    ticket.querySelector(".passage-meta").textContent = label + " · 约 " + minutes + " 分钟";
    ticket.querySelector(".passage-name").textContent = title;
    ticket.querySelector(".passage-read").href = url;
    result.replaceChildren(ticket);
  }

  async function load() {
    const current = ++generation;
    articles = null;
    result.textContent = "正在查找可读文章…";
    next.disabled = true;
    next.textContent = "换一张";
    const signal = AbortSignal.timeout(8000);
    async function read(url) {
      const response = await fetch(url, { signal, credentials: "omit", redirect: "error", cache: "no-store" });
      if (!response.ok) throw new Error();
      return response.json();
    }
    try {
      const sources = await Promise.all([
        read("/assets/archive-index.json"),
        read("https://snowstorm-auth.2971234387.workers.dev/posts")
      ]);
      if (current !== generation || !dialog.open) return;
      articles = merge(...sources);
    } catch {
      if (current !== generation || !dialog.open) return;
      result.textContent = "暂时无法获取文章，请稍后再试。";
      next.textContent = "重试";
      next.disabled = false;
      return;
    }
    draw();
  }

  for (const button of limits) {
    button.addEventListener("click", () => {
      if (limit === Number(button.dataset.limit)) return;
      limit = Number(button.dataset.limit);
      for (const item of limits) item.setAttribute("aria-pressed", item === button);
      if (articles) draw();
    });
  }
  next.addEventListener("click", () => articles ? draw() : load());
  document.querySelector("#passage-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", event => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    event.preventDefault();
    dialog.close();
  });
  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    generation++;
    root.style.overflow = overflow;
    opener.focus({ preventScroll: true });
    opener = null;
  });
  for (const button of document.querySelectorAll(".passage-open")) {
    button.addEventListener("click", () => {
      if (!opener) overflow = root.style.overflow;
      opener = button;
      dialog.showModal();
      root.style.overflow = "hidden";
      load();
    });
    button.hidden = false;
  }
})();
