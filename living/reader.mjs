import { imageType, unlockIndex } from "./crypto.mjs";

const byId = id => document.getElementById(id);
const form = byId("unlock");
const password = byId("passphrase");
const submit = byId("submit");
const error = byId("error");
const lockButton = byId("lock");
const cover = byId("cover");
const content = byId("content");
const back = byId("back");

const idleTime = 15 * 60 * 1000;
const urls = new Set();
let session, controller, observer, deadline, timer;

function clearView() {
  controller?.abort();
  observer?.disconnect();
  observer = null;
  for (const url of urls) URL.revokeObjectURL(url);
  urls.clear();
  content.replaceChildren();
}

function lock(message = "") {
  clearView();
  clearTimeout(timer);
  session = controller = null;
  deadline = Infinity;
  lockButton.hidden = back.hidden = true;
  cover.hidden = form.hidden = false;
  password.disabled = submit.disabled = false;
  password.value = "";
  submit.textContent = "解锁";
  error.textContent = message;
}

function expired() {
  if (!controller || Date.now() < deadline) return false;
  lock("已自动上锁，请重新输入口令。");
  return true;
}

function activity() {
  if (!controller || expired()) return;
  deadline = Date.now() + idleTime;
  clearTimeout(timer);
  timer = setTimeout(expired, idleTime);
}

function failed(signal) {
  if (signal.aborted) return;
  lock(session ? "内容加载失败，请重新解锁。" : "未能解锁，请检查口令和网络后重试。");
  password.focus();
}

async function fetchBytes(id, signal) {
  const response = await fetch("./vault/" + id + ".bin", { signal, cache: "no-store", redirect: "error" });
  if (!response.ok) throw Error();
  return new Uint8Array(await response.arrayBuffer());
}

async function read(id, signal) {
  const bytes = await fetchBytes(id, signal);
  signal.throwIfAborted();
  return session.open(id, bytes);
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function directory(groups) {
  const layout = element("section", "archive-layout");
  const index = element("aside", "archive-index");
  const links = element("ol", "archive-category-index");
  const categories = element("ol", "archive-categories");
  let total = 0;
  for (const { label, title, description, entries } of groups) {
    const item = element("li", "archive-category");
    const heading = element("h2", "", title);
    item.append(element("p", "archive-label", label), heading, element("p", "", description));
    const shortcut = element("li");
    if (entries.length) {
      total += entries.length;
      const count = entries.length + " 篇";
      const jump = element("button", "", title + " · " + count);
      jump.onclick = () => {
        heading.tabIndex = -1;
        heading.focus();
        heading.scrollIntoView();
      };
      shortcut.append(jump);
      const details = element("details");
      const summary = element("summary");
      summary.append(count + " · ", element("span", "journal-expand", "展开"), element("span", "journal-collapse", "收起"), "目录");
      const list = element("nav", "journal-list");
      list.setAttribute("aria-label", title);
      for (const entry of entries) {
        const link = element("a", "", entry.title);
        link.href = "#" + encodeURIComponent(entry.path);
        list.append(link);
      }
      details.append(summary, list);
      item.append(details);
    } else {
      shortcut.textContent = title;
      item.append(element("span", "archive-status", "尚未发布"));
    }
    links.append(shortcut);
    categories.append(item);
  }
  index.append(element("p", "archive-label", "栏目索引 · " + groups.length + " 栏"), links,
    element("p", "archive-status", "已发布 " + total + " 篇"));
  layout.append(index, categories);
  return layout;
}

async function loadImage(img, signal) {
  try {
    const bytes = await read(img.getAttribute("data-id"), signal);
    if (signal.aborted || expired()) return;
    const url = URL.createObjectURL(new Blob([bytes], { type: imageType(bytes) }));
    urls.add(url);
    img.src = url;
  } catch {
    failed(signal);
  }
}

const tags = new Set("p img br a li strong div ol hr h2 h3 ul em h4 blockquote".split(" "));
const validId = /^[0-9a-f]{32}$/;

function render(node) {
  if (typeof node === "string") return node;
  if (!tags.has(node.tag)) throw Error();
  const item = element(node.tag);
  if (node.tag === "a") {
    const url = new URL(node.href);
    if (url.protocol !== "https:") throw Error();
    item.href = url.href;
    item.target = "_blank";
    item.rel = "noopener noreferrer";
  }
  if (node.tag === "img") {
    if (!validId.test(node.id)) throw Error();
    item.setAttribute("data-id", node.id);
    item.alt = node.alt || "";
    observer.observe(item);
  }
  if (node.tag === "div") item.className = "journal-entry";
  if (node.tag === "ol" && Number.isInteger(node.start)) item.start = node.start;
  for (const child of node.children ?? []) item.append(render(child));
  return item;
}

async function route() {
  if (!session || expired()) return;
  clearView();
  controller = new AbortController();
  const { signal } = controller;
  try {
    const target = decodeURIComponent(location.hash.slice(1) || location.pathname.split("/").pop());
    const { groups } = session.index;
    const entry = groups.flatMap(group => group.entries).find(item => item.path === target);
    cover.hidden = !!entry;
    back.hidden = !entry;
    content.className = entry ? "journal-page" : "archive-shell";
    scrollTo(0, 0);
    if (!entry) {
      content.append(directory(groups));
      cover.focus();
      return;
    }
    if (!validId.test(entry.id)) throw Error();
    content.append(element("p", "archive-status", "正在加载…"));
    const bytes = await read(entry.id, signal);
    if (signal.aborted || expired()) return;
    const nodes = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    observer = new IntersectionObserver(items => {
      if (signal.aborted || expired()) return;
      for (const { target, isIntersecting } of items) {
        if (!isIntersecting) continue;
        observer.unobserve(target);
        loadImage(target, signal);
      }
    }, { rootMargin: "500px" });
    const body = element("article");
    for (const node of nodes) body.append(render(node));
    const footer = element("a", "archive-destination", "← 返回目录");
    footer.href = "#directory";
    content.replaceChildren(element("h1", "", entry.title), body, footer);
    content.focus();
  } catch {
    failed(signal);
  }
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (controller) return;
  controller = new AbortController();
  const { signal } = controller;
  activity();
  const value = password.value;
  password.value = error.textContent = "";
  password.disabled = submit.disabled = true;
  submit.textContent = "解锁中…";
  lockButton.hidden = false;
  try {
    const bytes = await fetchBytes("index", signal);
    signal.throwIfAborted();
    const result = await unlockIndex(bytes, value);
    if (signal.aborted || expired()) return;
    session = result;
    form.hidden = true;
    route();
  } catch {
    failed(signal);
  }
});

lockButton.addEventListener("click", () => {
  lock();
  password.focus();
});
for (const event of ["keydown", "pointerdown", "wheel", "touchmove"]) {
  document.addEventListener(event, activity, { passive: true });
}
document.addEventListener("visibilitychange", expired);
window.addEventListener("focus", expired);
window.addEventListener("pagehide", () => lock());
window.addEventListener("pageshow", event => { if (event.persisted) lock(); });
window.addEventListener("hashchange", route);
lock();
