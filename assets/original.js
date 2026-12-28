window.originalMarkdown = async url => {
  const page = new URL(url, location.origin);
  if (page.origin !== location.origin || !/^\/(learning|research)\//.test(page.pathname)) throw Error("无效的原文地址");
  const response = await fetch(page, { redirect: "error" });
  if (!response.ok) throw Error("原文读取失败");
  const doc = new DOMParser().parseFromString(await response.text(), "text/html");
  const article = doc.querySelector("article");
  if (!article) throw Error("没有找到原文");
  article.prepend(...doc.querySelectorAll(".research-cover, .portfolio-facts"));
  article.querySelectorAll(".portfolio-cover-cta, h1, nav, script, style, button, .reading-toc").forEach(node => node.remove());
  for (const node of article.querySelectorAll(".katex")) {
    const tex = node.querySelector("annotation")?.textContent;
    if (tex) {
      const code = doc.createElement("code");
      code.textContent = tex;
      node.replaceWith(code);
    }
  }
  for (const el of article.querySelectorAll("a[href],img[src]")) {
    const key = el.tagName === "A" ? "href" : "src";
    const dest = new URL(el.getAttribute(key), page);
    el.setAttribute(key, dest.origin === page.origin ? dest.pathname + dest.search + dest.hash : dest.href);
  }
  const md = new TurndownService({ headingStyle: "atx", codeBlockStyle: "fenced" });
  md.use(turndownPluginGfm.tables);
  md.use(turndownPluginGfm.strikethrough);
  return md.turndown(article);
};
