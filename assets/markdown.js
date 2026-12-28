(() => {
  function parser(article) {
    const md = markdownit({ html: false, breaks: !article, maxNesting: 24 });
    if (!article) md.disable("image");
    md.validateLink = href => /^(?:https?:\/\/|mailto:|\/(?![\/\\])|#|\.\.?\/)/i.test(href);
    const open = md.renderer.rules.link_open;
    md.renderer.rules.link_open = (tokens, i, options, env, self) => {
      tokens[i].attrSet("rel", "nofollow noopener noreferrer ugc");
      return open ? open(tokens, i, options, env, self) : self.renderToken(tokens, i, options);
    };
    return md;
  }
  const comments = parser(false);
  const articles = parser(true);
  window.renderMarkdown = (node, source, article = false) => {
    node.innerHTML = (article ? articles : comments).render(source);
  };
})();
