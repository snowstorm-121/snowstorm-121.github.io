(() => {
  const cases = [
    ["112844:a2","已指定专辑与艺人，需要播放音乐。",true,true,"play_music 与参数完整。这里只评估文本，没有播放音乐。"],
    ["037855:a4","要求新建日历事件，标题与日期已给齐。",true,false,"U200 口头承诺创建事件，却漏掉了结构化调用。"],
    ["081350:a2","用户只想要一段 Ruby 代码。",false,false,"U200 拒绝给出代码。动作判对，回答却没有帮到用户。"],
  ];
  function steps(rate,start) {
    const values=[start];
    for(let i=0;i<12;i++) values.push(values[i]*(1-2*rate));
    return values;
  }
  function node(tag,text) {
    const n=document.createElement(tag);
    if (text) n.textContent=text;
    return n;
  }
  function button(label,fn) {
    const b=node("button",label);
    b.type="button";
    b.onclick=fn;
    return b;
  }
  function mount(meta,url) {
    const name=url.startsWith("/learning/pytorch/notes/") ? "pytorch" : url.split("/")[2];
    const title=new Map([["tooltune","你和模型，谁会调用工具？"],["scholarlens","证据消失在哪一步？"],["retailflow","亲手签发一次退款"],["pytorch","拨动学习率，看参数落在哪里"]]).get(name);
    if (!title) return;
    const lab=node("details");
    lab.className="lab";
    const tab=node("summary");
    tab.append(node("small","✦　FIELD LAB　/　动手试一试"),node("strong",title));
    const area=node("div");
    const out=node("output");
    out.setAttribute("aria-live","polite");
    lab.append(tab,area,out);
    meta.after(lab);
    if(name==="tooltune") {
      let score=0;
      function ask(i) {
        const [id,q,expected,actual,why]=cases[i];
        area.replaceChildren(node("small","0"+(i+1)+" / 03　·　样本情境简述"),node("p",q));
        out.textContent="";
        for (const value of [true,false]) area.append(button(value?"调用工具":"直接回答",()=>{
          for(const b of area.querySelectorAll("button")) b.disabled=true;
          if(value===expected)score++;
          out.textContent=(value===expected?"你判断正确。":"再想想。")+"参考动作是"+(expected?"调用":"不调用")+"，U200 "+(actual?"调用。":"没有调用。")+why+"　glaive-v2:"+id;
          if(i===2)out.append(node("p","仅比较这三例的调用决策　你 "+score+"/3　·　U200 2/3"));
          area.append(button(i===2?"重新挑战":"下一题 →",()=>{if(i===2)score=0;ask((i+1)%3);}));
        }));
      }
      ask(0);
    } else if(name==="scholarlens") {
      area.append(node("p","同样是未能回答，点开案例，沿着证据回到实验记录。"));
      for(const [i,id] of ["1911.06815","1805.04579","1804.07445"].entries()) {
        const source=[...meta.closest("article").querySelectorAll("li")].find(n=>n.textContent.includes("论文 "+id));
        if (!source) continue;
        area.append(button("["+(i+1)+"] "+["检索","排名","生成"][i],()=>{
          const strip=node("div");
          strip.className="evidence";
          for(let rank=1;rank<=10;rank++){
            const tile=node("span",String(rank));
            if(rank===[0,6,1][i])tile.className="hit";
            strip.append(tile);
          }
          out.replaceChildren(strip,node("small","前五格为上下文窗口，金格标出案例中明确命中的位置。"),node("blockquote",source.textContent),button("查看案例原文 ↗",()=>{
            source.scrollIntoView({block:"center"});
            if(!matchMedia("(prefers-reduced-motion: reduce)").matches)source.animate([{background:"#dca74977"},{background:"transparent"}],1800);
          }));
        }));
      }
    } else if(name==="retailflow") {
      let confirmed=false, reason=false;
      function render() {
        area.replaceChildren(node("small","V5 · Dev 69　/　流程模拟，不执行真实交易"),node("p","订单 #W2417020　·　退款 $2674.40 至礼品卡"),node("p","示意原因 · "+(reason?"下单有误":"不再需要")));
        area.append(button("确认提案",()=>{confirmed=true;out.textContent="确认生效，试试更改原因。";}),
          button("更改原因",()=>{reason=!reason;confirmed=false;render();out.textContent="提案已改变，必须重新确认。";}),
          button("提交退款",()=>{
            if(!confirmed){out.textContent="写入被拦截。请先确认当前提案。";return;}
            area.replaceChildren(node("p","模拟回执 · #W2417020　已取消"),node("strong","$62.00　→　$2736.40"),button("重新模拟",()=>{confirmed=false;render();out.textContent="";}));
            out.textContent="此处模拟单次提交。项目通过 SQLite 回执恢复结果。单例成功不代表整体表现，历史冻结 Test 中 B0、B1、B2 各为 0/4，V5 未重跑 Test。";
          }));
      }
      render();
    } else {
      const canvas=node("canvas");
      canvas.width=860;canvas.height=290;
      const rate=node("input");
      Object.assign(rate,{type:"range",min:"0.05",max:"1.1",step:"0.05",value:"0.15"});
      rate.setAttribute("aria-label","学习率");
      area.append(node("small","L(w) = w²　/　初始参数 3　/　12 步"),canvas,rate);
      const ctx=canvas.getContext("2d");
      rate.oninput=()=>{
        const seq=steps(+rate.value,3);
        const scale=Math.max(3,...seq.map(Math.abs));
        const final=seq.at(-1);
        out.textContent="学习率 "+rate.value+"　·　最终参数 "+final.toFixed(3)+"　·　损失 "+(final**2).toFixed(4);
        ctx.clearRect(0,0,860,290);
        ctx.lineWidth=3;
        ctx.strokeStyle="#90cee2";
        const x=w=>430+w/scale*390, y=w=>265-230*(w/scale)**2;
        ctx.beginPath();
        for(let i=-100;i<=100;i++)ctx.lineTo(x(scale*i/100),y(scale*i/100));
        ctx.stroke();
        ctx.beginPath();
        ctx.strokeStyle="#fdc687";
        for(const w of seq)ctx.lineTo(x(w),y(w));
        ctx.stroke();
        for(const w of seq){ctx.beginPath();ctx.arc(x(w),y(w),7,0,Math.PI*2);ctx.fillStyle="#ffd99d";ctx.fill();}
      };
      rate.oninput();
    }
  }
  window.experiment={mount,steps,cases};
})();
