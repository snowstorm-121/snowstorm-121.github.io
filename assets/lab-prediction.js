(() => {
  const experiments = {
    scholarlens: {
      question: "只看检索排名前五的片段，哪种方法能找回更多证据？",
      choices: ["Dense 向量检索", "RRF 混合检索"],
      answer: 0, unit: "Dense", value: "0.6290", fraction: 0.629,
      result: "冻结 Test 的 240 道可回答题中，Dense 的 EvidenceRecall@5 为 0.6290，高于 RRF 的 0.5901。这里衡量证据覆盖，不是答案正确率。",
    },
    retailflow: {
      question: "四道模拟零售测试题，三种配置中有能做对至少一道的吗？",
      choices: ["至少一种做对了", "三种配置都没做对"],
      answer: 1, unit: "B0–B2 各", value: "0/4", fraction: 0,
      result: "2026-10-20 的冻结 Test 中，B0、B1、B2 业务成功数各为 0/4。工具参数格式合规，任务仍可能失败。V5 尚未重跑这组题。",
    },
    tooltune: {
      question: "微调后总分提高了，原来答对的题还会答错吗？",
      choices: ["会", "全部保住了"],
      answer: 0, unit: "U200", value: "100/190", fraction: 100 / 190,
      result: "均衡 Test 上，严格决策匹配从 B0 的 89/190 提高到 U200 的 100/190。逐题看，17 题改善，6 题退化。该分数不代表真实 API 执行成功率。",
    },
  };
  const lab = document.querySelector(".lab-prediction");
  const projects = lab.querySelectorAll("[data-lab-project]");
  const choices = lab.querySelectorAll("[data-lab-choice]");
  const result = lab.querySelector(".lab-result");
  const arc = lab.querySelector(".lab-arc");
  const value = lab.querySelector(".lab-value");
  const unit = lab.querySelector(".lab-unit");

  function select(project) {
    const slug = project.dataset.labProject;
    const experiment = experiments[slug];
    projects.forEach(button => button.setAttribute("aria-pressed", button === project));
    lab.querySelector(".lab-question").textContent = experiment.question;
    result.hidden = true;
    result.querySelector("a").href = `./${slug}/#experiments`;
    value.textContent = "?";
    unit.textContent = "TEST";
    arc.setAttribute("stroke-dashoffset", 100);
    choices.forEach((choice, index) => {
      choice.textContent = experiment.choices[index];
      choice.setAttribute("aria-pressed", false);
      choice.onclick = () => {
        choices.forEach(button => button.setAttribute("aria-pressed", button === choice));
        arc.setAttribute("stroke-dashoffset", 100 * (1 - experiment.fraction));
        value.textContent = experiment.value;
        unit.textContent = experiment.unit;
        const verdict = index === experiment.answer ? "猜对了。" : "猜错了。";
        result.querySelector("span").textContent = verdict + experiment.result;
        result.hidden = false;
      };
    });
  }

  projects.forEach(project => project.onclick = () => select(project));
  select(projects[0]);
  lab.hidden = false;
})();
