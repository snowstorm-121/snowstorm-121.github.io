(() => {
  function session() {
    try { return sessionStorage.getItem("github.session"); } catch { return null; }
  }
  async function request(payload, keepalive = false, articleUrl) {
    const token = session();
    if (!token) throw 401;
    const query = articleUrl !== undefined ? "?url=" + encodeURIComponent(articleUrl) : "";
    const response = await fetch("https://snowstorm-auth.2971234387.workers.dev/space" + query, {
      method: payload ? "POST" : "GET", redirect: "error", cache: "no-store", keepalive,
      headers: { Authorization: "Bearer " + token, ...(payload && { "Content-Type": "application/json" }) },
      body: payload && JSON.stringify(payload), signal: AbortSignal.timeout(15000),
    });
    if (token !== session() || !response.ok) throw response.status;
    if (!payload) return response.json();
  }

  function progress(top, height, viewport) {
    return Math.min(100, Math.max(0, Math.round(-100 * top / Math.max(1, height - viewport))));
  }
  function node(tag, text) {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    return el;
  }

  let generation = 0;
  function profile(user) {
    const id = ++generation;
    const root = document.getElementById("space");
    const badge = document.getElementById("space-badge");
    if (!user) document.querySelector("dialog.tide")?.close();
    root.replaceChildren();
    badge.hidden = true;
    if (!user) return;
    const tabs = node("div"), list = node("div"), status = node("div");
    tabs.className = "space-tabs";
    list.className = "space-list";
    status.setAttribute("role","status");
    status.textContent = "正在同步…";
    root.append(tabs, list, status);
    request().then(({ reading, likes, comments, notifications }) => {
      if (generation !== id) return;
      status.textContent = "";
      const unread = notifications.filter(item => !item.read).length;
      badge.hidden = !unread;
      badge.textContent = unread;
      const groups = [
        ["在读", reading.filter(item => item.progress > 0 || item.anchor)],
        ["收藏", reading.filter(item => item.favorite)],
        ["点赞", likes], ["评论", comments], ["消息", notifications],
      ];
      for (const [label, items] of groups) {
        const button = node("button", label);
        const count = node("b", String(label === "消息" ? unread : items.length));
        button.prepend(count);
        tabs.append(button);
        button.onclick = () => {
          for (const tab of tabs.children) tab.setAttribute("aria-pressed", String(tab === button));
          list.replaceChildren();
          status.textContent = items.length ? "" : "暂无" + label + "记录";
          if (label === "消息" && !badge.hidden) {
            const mark = node("button", "全部已读");
            mark.onclick = async () => {
              mark.disabled = true;
              try {
                await request({read:Math.max(...items.map(item => item.id))});
                if (id !== generation) return;
                for (const item of items) item.read = true;
                badge.hidden = true;
                count.textContent = "0";
                if (button.getAttribute("aria-pressed") === "true") button.click();
              } catch { mark.disabled = false; status.textContent = "未能同步，请重试"; }
            };
            list.append(mark);
          }
          for (const item of items) {
            const row = node("div");
            const link = node("a");
            link.href = item.url;
            if (label === "评论" || label === "消息") {
              link.hash = "comment-" + (item.commentId || item.id);
              if (label === "消息") {
                const verb = { like:"赞了你的评论", reply:"回复了你", comment:"发表了评论" };
                link.append(node("small", (item.read ? "" : "●  ") + "@" + item.login + " " + verb[item.kind]));
              }
            }
            if (label === "在读" && item.progress != null) {
              link.hash = "resume";
              const bar = node("progress");
              bar.max = 100;
              bar.value = item.progress;
              link.append(node("small", "继续阅读 · " + item.progress + "%"), bar);
            }
            link.append(node("strong", item.title));
            if (label === "评论") link.append(node("small", item.body.slice(0, 70)));
            row.append(link);
            if (label === "在读" && item.anchor) {
              const mark = node("a", "⚑  " + item.chapter);
              mark.href = item.url + "#" + encodeURIComponent(item.anchor);
              row.append(mark);
            }
            list.append(row);
          }
          list.scrollTop = 0;
        };
      }
      if (window.tide) {
        const chart = node("button","✦　阅读星图　↗");
        chart.className = "chart-open";
        chart.onclick = () => window.tide.chart(reading);
        root.append(chart);
      }
      tabs.firstChild.click();
    }).catch(() => {
      if (id !== generation) return;
      const retry = node("button", "重新同步");
      retry.onclick = () => profile(user);
      status.replaceChildren(retry);
    });
  }

  async function article(url, meta, setMark) {
    const token = session();
    if (!token) return;
    const button = node("button");
    const status = node("small");
    status.setAttribute("role", "status");
    const tools = node("div");
    tools.className = "reading-cloud";
    tools.append(button, status);
    meta.after(tools);
    button.textContent = "同步中…";
    button.disabled = true;
    let saved;
    try {
      const {reading} = await request(undefined, false, url);
      saved = reading.find(item => item.url === url);
    } catch {
      button.textContent = "重新同步";
      button.disabled = false;
      button.onclick = () => { tools.remove(); article(url,meta,setMark); };
      status.textContent = "同步失败，请检查登录状态";
      return;
    }
    setMark(saved?.anchor ? {url,chapter:saved.chapter,id:saved.anchor} : null, async mark => {
      try {
        await request({url,chapter:mark?.chapter ?? null,anchor:mark?.id ?? null});
        status.textContent = "章节书签已同步";
      } catch { status.textContent = "章节书签未同步，请重试"; throw Error(); }
    });
    let favorite = !!saved?.favorite;
    function render() {
      button.disabled = false;
      button.setAttribute("aria-pressed", String(favorite));
      button.textContent = favorite ? "★ 已收藏" : "☆ 收藏";
    }
    render();
    button.onclick = async () => {
      button.disabled = true;
      try {
        await request({url, favorite:!favorite});
        favorite = !favorite;
        status.textContent = favorite ? "已同步到个人中心" : "已移除收藏";
      } catch { status.textContent = "收藏同步失败，请重试"; }
      render();
    };
    const content = meta.closest("article");
    const extent = () => {
      const {top,height} = content.getBoundingClientRect();
      return {top,height:(document.getElementById("discussion")?.getBoundingClientRect().top ?? top+height)-top};
    };
    let last = saved?.progress, timer, pending;
    if (last > 0 && !location.hash) {
      const resume = node("button", "继续阅读 · " + last + "%");
      resume.onclick = () => { jump(); resume.remove(); };
      button.after(resume);
    }
    function jump() {
      const {top,height} = extent();
      window.scrollBy(0, top + Math.max(0,height-innerHeight)*saved.progress/100);
    }
    if (location.hash === "#resume" && last) {
      if (document.readyState === "complete") jump();
      else window.addEventListener("load",jump,{once:true});
    }
    let writing = false;
    async function flush() {
      clearTimeout(timer);
      timer = null;
      if (writing) return;
      writing = true;
      while (timer == null && pending != null && session() === token) {
        const value = pending;
        pending = null;
        if (value === last) continue;
        try { await request({url,progress:value},true); last = value; }
        catch { last = null; status.textContent = "阅读进度未同步"; }
      }
      writing = false;
    }
    window.addEventListener("scroll", () => {
      const {top,height} = extent();
      if (top > innerHeight || top+height < 0) return;
      pending = progress(top,height,innerHeight);
      clearTimeout(timer);
      timer = setTimeout(flush,900);
    }, {passive:true});
    window.addEventListener("pagehide",flush);
    document.addEventListener("visibilitychange",()=>{ if (document.hidden) flush(); });
  }
  window.readerSpace = {profile,article,request,progress};
})();
