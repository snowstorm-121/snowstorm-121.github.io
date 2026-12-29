(() => {
  const byId = id => document.getElementById(id);
  function el(tag, text, cls) {
    const n = document.createElement(tag);
    if (text) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  }
  function button(text, click) {
    const b = el("button", text);
    b.type = "button";
    b.onclick = click;
    return b;
  }
  function session() {
    try { return sessionStorage.getItem("github.session"); } catch { return null; }
  }
  async function api(path, data) {
    const token = session();
    if (!token) throw Error("请先在首页用 GitHub 登录");
    const r = await fetch("https://snowstorm-auth.2971234387.workers.dev/" + path, {
      method: data ? "POST" : "GET", redirect:"error", cache:"no-store", signal:AbortSignal.timeout(12000),
      headers:{Authorization:"Bearer " + token, ...(data && {"Content-Type":"application/json"})},
      body:data && JSON.stringify(data)
    });
    if (r.status === 401) window.tide.expireMargins?.(token);
    if (session() !== token || r.status === 401) throw Error("请返回首页重新登录");
    if (!r.ok) throw Error(r.status === 429 ? "稍等片刻再投递" : "未能同步，请刷新重试");
    if (!data) return r.json();
  }
  function dialog(title, label) {
    const d = el("dialog", "", "tide");
    const close = button("×", () => d.close());
    close.setAttribute("aria-label","关闭");
    const header = el("header");
    header.append(el("small",label),close);
    d.setAttribute("aria-label",title);
    d.append(header,el("h2",title));
    document.body.append(d);
    d.onclose = () => d.remove();
    d.showModal();
    return d;
  }
  function stars(reading) {
    return reading.filter(r => r.progress > 0 || r.anchor).sort((a,b) => a.updated - b.updated);
  }
  function chart(reading) {
    const d = dialog("阅读星图","01   /   NIGHT ATLAS");
    const points = stars(reading);
    const sky = el("div","","sky");
    const info = el("div","","tide-info");
    d.append(sky, info);
    if (!points.length) return info.append("读过文章或添加章节书签后，第一颗星会在这里亮起。");
    const select = el("select");
    select.setAttribute("aria-label","按最近活动浏览星点");
    const link = el("a");
    const caption = el("p");
    info.append(select,caption,link);
    const dots = [];
    const group = r => r.url.match(/notes\/(stage-\d+|overview|foundation)\//)?.[1] ||
      r.url.split("/")[3] || r.url.split("/")[1];
    const groups = [...new Set(points.map(group))];
    const positions = points.map((r,i) => {
      const angle = groups.indexOf(group(r))*Math.PI*2/groups.length -.7;
      const radius = groups.length > 1 ? 26 : 0;
      const offset = Math.sqrt((i+1)/points.length)*(radius ? 15 : 40);
      const x = 50 + radius*Math.cos(angle) + offset*Math.cos(i*2.4);
      const y = 50 + radius*Math.sin(angle) + offset*Math.sin(i*2.4);
      const dot = button("✦",()=>show(i));
      dot.title = r.title;
      dot.setAttribute("aria-label",r.title);
      dot.style.cssText = "left:"+x+"%;top:"+y+"%;font-size:"+(15+r.progress/9)+"px";
      if (r.favorite) dot.className = "gilded";
      dots.push(dot);
      select.append(el("option",r.title));
      return [x,y];
    });
    const svg = document.createElementNS("http://www.w3.org/2000/svg","svg");
    svg.setAttribute("viewBox","0 0 100 100");
    svg.setAttribute("preserveAspectRatio","none");
    const path = document.createElementNS(svg.namespaceURI,"path");
    svg.append(path);
    sky.append(svg,...dots);
    function show(i) {
      const r = points[i];
      select.selectedIndex = i;
      dots.forEach((dot,j)=>dot.setAttribute("aria-pressed",String(i===j)));
      path.setAttribute("d",positions.slice(Math.max(0,i-2),i+1).map(([x,y],j)=>j?"Q "+x+" "+(y-9)+" "+x+" "+y:"M "+x+" "+y).join(" "));
      caption.textContent = group(r)+"  ·  "+r.progress+"%  ·  "+new Date(r.updated).toLocaleDateString("zh-CN");
      link.href = r.url + (r.anchor ? "#"+encodeURIComponent(r.anchor) : "#resume");
      link.textContent = r.anchor ? "回到书签 · "+r.chapter+" ↗" : "从这里继续阅读 ↗";
    }
    select.onchange = () => show(select.selectedIndex);
    show(points.length-1);
    d.append(el("small","金星表示收藏，曲线连接最近活动时间相邻的文章。"));
  }

  async function bottles() {
    const d = dialog("海上来信","02   /   MESSAGE IN A BOTTLE");
    const ocean = el("div","","ocean");
    const bottle = el("div","✦","vial");
    ocean.append(bottle);
    const tabs = el("div","","tide-tools");
    const status = el("output");
    const panel = el("div");
    d.append(ocean,tabs,status,panel);
    if (!session()) {
      status.textContent = "在首页右上角用 GitHub 登录后，就能寄出或打捞来信。";
      return;
    }
    let rows, owner, busy = false;
    async function refresh() {
      const result = await api("bottles");
      rows = result.bottles;
      owner = result.owner;
    }
    async function send(data) {
      if (busy) return;
      busy = true;
      panel.inert = tabs.inert = true;
      status.textContent = "正在投递…";
      try {
        await api("bottles",data);
        if (data.action === "send") {
          ocean.classList.remove("sailing");
          void ocean.offsetWidth;
          ocean.classList.add("sailing");
        }
        panel.replaceChildren();
        status.textContent = data.action !== "send" ? "已更新" : data.public ? "已送交站主审核" : "已私寄站主";
        await refresh();
        show(data.action==="send" ? "我的" : "收件箱");
      } catch (e) { status.textContent = e.message; }
      finally { panel.inert = tabs.inert = busy = false; }
    }
    function compose(parent) {
      const body = el("textarea");
      body.maxLength = 500;
      body.placeholder = "写给海岸的另一端…";
      body.setAttribute("aria-label","信件内容");
      const select = el("select");
      select.setAttribute("aria-label","投递方式");
      if (!parent) select.append(el("option","私寄 · 仅你与站主可见"));
      select.append(el("option","公开 · 通过审核后向登录读者展示"));
      const submit = button("投向海面 ↗",()=>{
        if (!body.value.trim()) return body.focus();
        const pub = !!parent || select.selectedIndex===1;
        if (pub && !confirm("通过审核后将展示你的 GitHub 用户名与正文，确认投递？")) return;
        send({action:"send",body:body.value,public:pub,...(parent && {parentId:parent.id})});
      });
      panel.replaceChildren();
      if (parent) panel.append(el("blockquote",parent.body));
      panel.append(select,body,submit);
    }
    function letter(row) {
      const card = el("div","","letter");
      card.append(el("small","@"+row.login+" · "+({private:"私寄",public:"公开",pending:"待审"})[row.state]+(row.parentId?" · 回信":"")),el("p",row.body));
      if (owner && row.state==="pending") card.append(button("审核通过",()=>send({action:"approve",id:row.id})));
      if (!row.parentId && row.state==="public") card.append(button("回信",()=>compose(row)));
      if (owner || row.mine) card.append(button("删除",()=>{
        if (confirm("确认删除这封信及其回信？")) send({action:"delete",id:row.id});
      }));
      panel.append(card);
    }
    function show(mode) {
      for (const tab of tabs.children) tab.setAttribute("aria-pressed",String(tab.textContent===mode));
      panel.replaceChildren();
      if (mode==="写信") return compose();
      if (mode==="打捞") {
        const pool = rows.filter(r=>r.state==="public" && !r.parentId);
        if (!pool.length) return panel.append("暂时没有公开来信。");
        const pick = pool[Math.floor(Math.random()*pool.length)];
        letter(pick);
        rows.filter(r=>r.parentId===pick.id && r.state==="public").forEach(letter);
      } else {
        rows.filter(r=>mode==="我的" ? r.mine || rows.some(p=>p.mine && p.id===r.parentId) : owner || r.mine).forEach(letter);
        if (!panel.children.length) panel.append("还没有来信。");
      }
    }
    try {
      await refresh();
      for (const name of ["写信","打捞","我的",...(owner?["收件箱"]:[])])
        tabs.append(button(name,()=>{status.textContent="";show(name);}));
      show("写信");
    } catch(e) { status.textContent=e.message; }
  }

  function locate(text,{quote,position}) {
    if (text.startsWith(quote,position)) return position;
    const first = text.indexOf(quote);
    return first===text.lastIndexOf(quote) ? first : -1;
  }
  async function margins(url,meta) {
    const token = session();
    if (!token) return;
    const article = meta.closest("article");
    const path = "margins?url="+encodeURIComponent(url);
    const menu = button("页边批注",()=>open());
    menu.className = "margin-menu";
    meta.after(menu);
    const tool = button("✎ 划线 · 批注 · 引用",()=>open(selection));
    tool.className = "margin-pen";
    tool.hidden = true;
    document.body.append(tool);
    let selection, notes=[], error;
    const ranges = new Map();
    let editor, expired=false, generation=0;
    function clear() {
      generation++;
      editor?.close();
      editor?.remove();
      editor=selection=null;
      notes=[];
      ranges.clear();
      tool.hidden=true;
      menu.textContent="页边批注";
      for (const color of ["gold","rose","blue"]) CSS.highlights?.delete(color);
    }
    window.tide.expireMargins = previous => {
      if (previous!==token || expired) return;
      expired=true;
      clear();
      menu.remove();
      tool.remove();
      document.removeEventListener("selectionchange",capture);
    };
    function active() {
      if (session()!==token) window.tide.expireMargins(token);
      return !expired;
    }
    window.addEventListener("pagehide",clear);
    window.addEventListener("pageshow",event=>{
      if (event.persisted && active()) {
        clear();
        refresh();
      }
    });
    function textNodes() {
      const walk = document.createTreeWalker(article,NodeFilter.SHOW_TEXT);
      const nodes = [];
      while(walk.nextNode()) {
        const node = walk.currentNode;
        if (!node.parentElement.closest("#discussion,.reading-cloud,.archive-reading-meta,.margin-menu,.lab,button,style,script")) nodes.push(node);
      }
      return nodes;
    }
    async function refresh() {
      if (!active()) return;
      const version=generation;
      try {
        const result=await api(path);
        if (!active() || version!==generation) return;
        notes=result.notes;
        error = null;
        menu.textContent = "页边批注 · "+notes.length;
        const nodes = textNodes();
        const text = nodes.map(n=>n.data).join("");
        ranges.clear();
        for (const note of notes) {
          const start = locate(text,note);
          if (start<0) continue;
          const end = start+note.quote.length;
          let base = 0;
          const range = new Range();
          for (const n of nodes) {
            if (start>=base && start<base+n.length) range.setStart(n,start-base);
            if (end<=base+n.length) {range.setEnd(n,end-base);break;}
            base+=n.length;
          }
          ranges.set(note.id,range);
        }
        if (CSS.highlights) for (const color of ["gold","rose","blue"])
          CSS.highlights.set(color,new Highlight(...notes.filter(n=>n.color===color && ranges.has(n.id)).map(n=>ranges.get(n.id))));
      } catch(e) {
        if (!active() || version!==generation) return;
        error=e.message;
        menu.textContent="批注同步失败";
      }
    }
    function capture() {
      const s = getSelection();
      tool.hidden=true;
      if (!s?.rangeCount || s.isCollapsed || !article.contains(s.anchorNode) || !article.contains(s.focusNode)) return;
      const range = s.getRangeAt(0);
      const quote = range.toString();
      if (!quote.trim() || quote.length>500) return;
      const nodes = textNodes();
      const i = nodes.indexOf(range.startContainer);
      if (i<0) return;
      const position=nodes.slice(0,i).reduce((sum,n)=>sum+n.length,0)+range.startOffset;
      if (!nodes.map(n=>n.data).join("").startsWith(quote,position)) return;
      selection={quote,position,color:"gold",body:""};
      const rect=range.getBoundingClientRect();
      tool.style.left=Math.max(8,Math.min(innerWidth-190,rect.left))+"px";
      tool.style.top=Math.max(8,Math.min(innerHeight-55,rect.top-48))+"px";
      tool.hidden=false;
    }
    tool.onpointerdown=e=>e.preventDefault();
    document.addEventListener("selectionchange",capture);
    window.addEventListener("scroll",()=>{tool.hidden=true;},{passive:true});
    function open(note) {
      if (!active()) return;
      tool.hidden=true;
      const d=dialog("页边批注","03   /   MARGINALIA");
      editor=d;
      const status=el("output");
      d.append(status);
      if (error) {status.textContent=error;return;}
      async function save(data) {
        if (!active()) return;
        const version=generation;
        d.inert=true;
        try {await api(path,data);if (version===generation) await refresh();d.close();}
        catch(e){status.textContent=e.message;}
        finally {d.inert=false;}
      }
      if (!note) {
        d.append(el("small","仅自己可见 · 在正文中选取最多 500 字，点击浮动笔签。"));
        for (const item of notes) {
          const row=el("div","","letter");
          row.append(el("blockquote",item.quote),el("p",item.body));
          const range=ranges.get(item.id);
          if (range) row.append(button("定位",()=>{
            d.close();
            range.startContainer.parentElement.scrollIntoView({block:"center"});
          }));
          else row.append(el("small","原句位置已变化"));
          row.append(button("编辑",()=>{d.close();open(item);}),button("删除",()=>{
            if(confirm("删除该划线和批注？")) save({action:"delete",id:item.id});
          }));
          d.append(row);
        }
        return;
      }
      const body=el("textarea");
      body.placeholder="写下想法，留空只划线";
      body.setAttribute("aria-label","私人批注");
      body.maxLength=1000;
      body.value=note.body;
      let color=note.color;
      const colors=el("div","","tide-tools");
      for (const [key,name] of [["gold","琥珀"],["blue","海蓝"],["rose","蔷薇"]]) {
        const b=button(name,()=>{
          color=key;
          for(const c of colors.children)c.setAttribute("aria-pressed",String(c===b));
        });
        b.className=key;
        b.setAttribute("aria-pressed",String(key===color));
        colors.append(b);
      }
      d.append(el("blockquote",note.quote),colors,body,button("保存 · 仅自己可见",()=>save({
        action:"save",id:note.id,position:note.position,quote:note.quote,body:body.value,color
      })),button("引用原句到评论",()=>{
        if (!active()) return;
        const field=document.querySelector("#discussion textarea");
        const quote=note.quote.split("\n").map(x=>"> "+x).join("\n")+"\n\n";
        if (!field || field.disabled || field.readOnly || field.value.length+quote.length>field.maxLength) {
          status.textContent="请检查评论框和剩余字数";return;
        }
        if ((body.value!==note.body || color!==note.color) &&
            !confirm("放弃未保存的批注和颜色修改，仅引用原句到评论？")) return;
        if (field.hidden) document.querySelector(".discussion-preview").click();
        field.value=quote+field.value;
        field.dispatchEvent(new Event("input"));
        d.close();
        field.scrollIntoView({block:"center"});
        field.focus();
      }));
    }
    await refresh();
  }
  window.tide={chart,margins,locate,stars};
  if (byId("bottles")) {
    byId("bottles").onclick=bottles;
    window.addEventListener("pagehide",()=>document.querySelectorAll("dialog.tide").forEach(d=>d.close()));
  }
})();
