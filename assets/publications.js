(() => {
  const api = "https://snowstorm-auth.2971234387.workers.dev/posts";
  async function get(params) {
    const res = await fetch(api + (params ? "?" + new URLSearchParams(params) : ""), {
      cache: "no-store", signal: AbortSignal.timeout(7000), redirect: "error",
    });
    if (!res.ok) throw Error("文章加载失败");
    return res.json();
  }

  window.publications = get().then(({ posts }) => {
    const records = new Map(posts.map(post => [post.url, post]));
    return {
      records,
      merge: (index, matches) => index.filter(entry => !records.has(entry.url)).concat(matches),
      async search(q) {
        if (!posts.length) return [];
        return (await get({ q })).posts;
      },
      async read(url) { return (await get({ url })).post; },
    };
  }).catch(() => null);

  // Keep server-rendered links and the stage selector in sync with public overrides.
  window.publications.then(catalog => {
    if (!catalog?.records.size) return;
    function syncLinks() {
      for (const link of document.querySelectorAll(".project-notes a, .archive-articles a, .archive-project a, .stage-note-link, .archive-bookmarks a, .archive-preview a, .overview-links .note-list a, .article-neighbors a, .archive-index .research-links a")) {
        if (link.origin !== location.origin) continue;
        const entry = catalog.records.get(decodeURIComponent(link.pathname).replace(/\/index\.html$/, "/"));
        if (!entry) continue;
        const item = link.closest(".archive-project, .project-notes > li, .archive-articles > li, .stage-note-list > li, .overview-links .note-list > li") || link;
        const span = link.querySelector("span");
        const text = span?.nextSibling;
        const label = item.querySelector(".portfolio-copy h2") || (text?.nodeType === 3 ? text : span) || link;
        const title = entry.title + (link.matches(".article-neighbor.next") ? " →" : "");
        if (entry.hidden) item.remove();
        else if (label.textContent !== title) label.textContent = title;
        if (item.id) {
          const ref = document.querySelector('.archive-category-index a[href="#' + item.id + '"]');
          if (entry.hidden) ref?.closest("li")?.remove();
          else if (ref) ref.textContent = entry.title;
        }
      }
      const counts = [[".stage-note-list li", ".stage-note-count"], [".archive-articles li", "[data-directory-count]"]];
      for (const [items, selector] of counts) {
        const counter = document.querySelector(selector);
        if (counter) counter.textContent = document.querySelectorAll(items).length + " 篇";
      }
      const projects = document.getElementById("category-index-title");
      if (projects) projects.textContent = "项目索引 · " + document.querySelectorAll(".archive-project").length + " 项";
    }
    syncLinks();
    const stages = document.querySelector("[data-directory-articles]");
    if (stages) new MutationObserver(syncLinks).observe(stages, { childList: true });
  });
})();
