import assert from "node:assert/strict";
import test from "node:test";
import { access, readFile } from "node:fs/promises";
import vm from "node:vm";

const readOptional = (path) => readFile(new URL(path, import.meta.url), "utf8").catch(() => "");
const [html, homepageStyles, homepageScript] = await Promise.all([
  readFile(new URL("../index.html", import.meta.url), "utf8"),
  readOptional("../assets/homepage/homepage.css"),
  readOptional("../assets/homepage/homepage.js"),
]);
const styles = homepageStyles;
const script = homepageScript;
const page = `${html}\n${styles}\n${script}`;

const phoneLayout = styles.match(/@media \(max-width: 720px\)\s*\{[\s\S]*?\n\}/)?.[0] ?? "";

test("night sky follows pointer offsets and keeps a visible search focus", async () => {
  const backdrop = styles.match(/\.page-backdrop\s*\{[^}]*\}/)?.[0] ?? "";
  assert.match(backdrop, /radial-gradient\(/);
  assert.match(backdrop, /url\("\.\/night-sky\.svg"\)/);
  await access(new URL("../assets/homepage/night-sky.svg", import.meta.url));
  assert.match(backdrop, /background-position:\s*var\(--scene-light-offset-x\) var\(--scene-light-offset-y\)/);
  assert.match(styles, /\.origin-content\s*\{[^}]*justify-items:\s*start/);
  assert.match(styles, /\.origin-title-line:last-child\s*\{[^}]*font-style:\s*italic/);
  assert.match(styles, /\.hero-search:focus-within\s*\{[^}]*outline:/);
});

test("serif masthead and research highlights use the same cues for mouse and keyboard", () => {
  assert.match(styles, /h1, h2, h3\s*\{[^}]*font-family:[^;]*serif;/);
  assert.match(styles, /#origin-title \.origin-title-line:last-child\s*\{[^}]*color:\s*var\(--accent\)/);
  assert.match(styles, /\.dispatches small::before\s*\{[^}]*background:\s*var\(--tone\)/);
  assert.match(styles, /\.dispatches em\s*\{[^}]*color:\s*var\(--tone\)/);
  assert.match(styles, /\.dispatches a:is\(:hover,\s*:focus-visible\)\s*\{[^}]*border-color:\s*var\(--tone\)/);
});

test("phone masthead keeps the brand and reading toggle above three navigation links", () => {
  assert.match(phoneLayout, /\.site-header\s*\{[^}]*display:\s*grid/);
  assert.match(phoneLayout, /\.site-header\s*\{[^}]*grid-template-columns:\s*repeat\(3,\s*1fr\)/);
  assert.match(phoneLayout, /\.brand\s*\{[^}]*grid-column:\s*1 \/ 3/);
  assert.match(phoneLayout, /\.site-nav\s*\{[^}]*display:\s*contents/);
  assert.match(phoneLayout, /\.site-nav \[data-reading-theme-toggle\]\s*\{[^}]*grid-area:\s*1 \/ 3/);
  assert.match(phoneLayout, /\.site-nav a\s*\{[^}]*grid-row:\s*2/);
});

test("homepage links to the living section at its existing address", async () => {
  assert.match(html, /<a href="\.\/living\/" aria-label="进入此卷 · 人间照影">/);
  await access(new URL("../living/index.html", import.meta.url));
});

test("archive categories retain their shared separators", async () => {
  const directoryStyles = await readFile(new URL("../assets/archive-directory.css", import.meta.url), "utf8");
  assert.match(directoryStyles, /\.archive-category\s*\{[^}]*border-bottom:/);
});

test("homepage uses a semantic four-act shell and one local runtime", () => {
  for (const id of ["origin", "identity", "archive", "connection"]) {
    assert.match(html, new RegExp(`<section[^>]+id="${id}"`));
  }
  assert.match(html, /href="\.\/assets\/homepage\/homepage\.css"/);
  assert.match(html, /src="\.\/assets\/homepage\/homepage\.js" defer/);
  assert.equal((html.match(/<audio\s+id="profileAudio"/g) ?? []).length, 1);
  assert.doesNotMatch(script, /new Audio\s*\(/);
  assert.doesNotMatch(html, /<style[\s>]/);
  assert.doesNotMatch(html, /<script>(?:.|\n)*?<\/script>/);
});

test("homepage navigation keeps its anchors and leads to the numbered sections", () => {
  const header = html.match(/<header[\s\S]*?<\/header>/)[0];
  const links = [...header.matchAll(/href="#(\w+)" data-section-link>([^<]+)/g)];
  assert.deepEqual(links.map(link => link.slice(1)), [
    ["origin", "Snowstorm"], ["identity", "About"], ["archive", "Archives"], ["connection", "Contact"],
  ]);
  assert.match(header, /data-reading-theme-toggle/);
  assert.match(html, /03 \/ CONTACT<\/p>\s*<h2 id="connection-title" lang="en">Contact<\/h2>/);
});

test("four dispatches link research questions to their project and note pages", async () => {
  const dispatches = html.match(/<div class="dispatches" lang="en">([\s\S]*?)<\/div>/)?.[1] ?? "";
  const links = [...dispatches.matchAll(/<a href="([^"]+)">([\s\S]*?)<\/a>/g)].map(([, href, body]) => {
    const [, letter, title] = body.match(/<small>([A-D]) \/ [^<]+<\/small>\s*<strong>([^<]+)<\/strong>/);
    assert.match(body, /<span>[^<]*<em>[^<]+<\/em>[^<]*\?<\/span>\s*<svg viewBox="0 0 254 36" aria-hidden="true">[\s\S]+<\/svg>\s*$/);
    return [href, letter, title];
  });
  assert.deepEqual(links, [
    ["./research/scholarlens/", "A", "ScholarLens"],
    ["./research/retailflow/", "B", "RetailFlow"],
    ["./research/tooltune/", "C", "ToolTune"],
    ["./learning/pytorch/", "D", "PyTorch notes"],
  ]);
  for (const [href] of links) await access(new URL("../" + href + "index.html", import.meta.url));
});

test("homepage title uses ordered semantic lines and identity copy adapts its wrapping", () => {
  const originTitle = html.match(/<h1 id="origin-title"[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? "";
  const originLines = [...originTitle.matchAll(/<span class="origin-title-line">([^<]+)<\/span>/g)].map(([, text]) => text);

  assert.equal(originTitle.replace(/<[^>]+>/g, ""), "Still, I go on.");
  assert.match(html, /把人生当作一场<span class="origin-closing-phrase">梯度下降<\/span>/);
  assert.deepEqual(originLines, ["Still,", "I go on."]);
  assert.match(html, /<h1 id="origin-title"[^>]*aria-label="Still, I go on\."/);
  assert.match(styles, /^h1\s*\{[^}]*font-size:\s*clamp\(/m);
  assert.match(phoneLayout, /\bh1\s*\{[^}]*font-size:\s*clamp\(/);
  assert.match(styles, /\.identity-notes\s*\{[^}]*grid-template-columns:\s*max-content 1fr/);
  assert.match(phoneLayout, /\.identity-notes\s*\{[^}]*display:\s*block/);
  assert.match(phoneLayout, /\.education-entry\s*\{[^}]*display:\s*block/);
});

test("music panel retains all nine local tracks and native playback controls", () => {
  const trackEntries = script.match(/\{ title: ".*?", artist: ".*?", mood: ".*?", accent: ".*?", src: ".*?", lyrics: ".*?", cover: ".*?" \}/g) ?? [];
  assert.equal(trackEntries.length, 9);
  for (const asset of [
    "the-nights-avicii", "daoxiang-jay-chou", "houlai-rene-liu", "meet-stefanie-sun",
    "viva-la-vida-coldplay", "ordinary-road-pu-shu", "stubborn-mayday",
    "counting-stars-onerepublic", "long-time-no-see-eason-chan",
  ]) {
    assert.match(script, new RegExp(`assets/music/${asset}\\.mp3`));
    assert.match(script, new RegExp(`assets/music/lyrics/${asset}\\.lrc`));
  }
  assert.match(html, /id="music-track-list"/);
  assert.match(html, /aria-live="polite"/);
  assert.match(script, /profileAudio\.src = track\.src/);
  assert.match(script, /await profileAudio\.play\(\)/);
  assert.match(script, /document\.createElement\("button"\)/);
  assert.match(script, /trackButton\.dataset\.trackIndex/);
});

test("music surfaces use a compact glass Dock and an anchored expanded panel", () => {
  const dock = html.match(/<aside id="music-dock"[\s\S]*?<\/aside>/)?.[0] ?? "";
  const dockRules = styles.match(/#music-dock\s*\{[^}]*\}/)?.[0] ?? "";
  const panelRules = styles.match(/#music-panel\s*\{[^}]*\}/)?.[0] ?? "";

  assert.match(dock, /id="music-dock-cover"[\s\S]*id="music-dock-title"[\s\S]*id="music-dock-play"[\s\S]*id="music-dock-expand"/);
  assert.equal((dock.match(/<button\b/g) ?? []).length, 2);
  assert.match(styles, /--dock-height:\s*56px/);
  assert.match(dockRules, /width:\s*clamp\(240px,\s*[\d.]+vw,\s*296px\)/);
  assert.match(dockRules, /border-radius:\s*999px/);
  assert.match(dockRules, /background:\s*rgba\([^)]*,\s*\.5/);
  assert.match(dockRules, /backdrop-filter:\s*blur/);
  assert.match(panelRules, /bottom:\s*calc\(var\(--dock-height\) \+ [\d.]+px \+ env\(safe-area-inset-bottom\)\)/);
  assert.match(panelRules, /border-radius:\s*22px/);
  assert.match(panelRules, /background:\s*rgba\(/);
  assert.match(panelRules, /backdrop-filter:\s*blur/);
  assert.match(html, /id="music-panel"[\s\S]*class="music-panel-controls"[\s\S]*class="music-lyrics"[\s\S]*id="music-track-list"/);
});

test("prism glass music panel layers a low-alpha island, readable lyrics, and light controls", () => {
  const panelRules = styles.match(/#music-panel\s*\{[^}]*\}/)?.[0] ?? "";
  const prismRules = styles.match(/#music-panel::before\s*\{[^}]*\}/)?.[0] ?? "";
  const lyricsRules = styles.match(/\.music-lyrics\s*\{[^}]*\}/)?.[0] ?? "";
  const glassControls = styles.match(/#music-panel :is\(\.music-transport button, #music-close, #music-queue-toggle\)\s*\{[^}]*\}/)?.[0] ?? "";
  const progressRules = styles.match(/#music-panel #music-progress\s*\{[^}]*\}/)?.[0] ?? "";

  assert.match(panelRules, /background:\s*rgba\(6,\s*17,\s*31,\s*\.42\)/);
  assert.match(panelRules, /backdrop-filter:\s*blur\(26px\) saturate\(135%\)/);
  assert.match(panelRules, /isolation:\s*isolate/);
  assert.match(prismRules, /content:\s*""/);
  assert.match(prismRules, /pointer-events:\s*none/);
  assert.match(prismRules, /var\(--track-accent\)/);
  assert.match(prismRules, /radial-gradient/);
  assert.match(lyricsRules, /background:\s*rgba\(6,\s*17,\s*31,\s*\.58\)/);
  assert.match(lyricsRules, /backdrop-filter:\s*blur\(16px\) saturate\(120%\)/);
  assert.match(glassControls, /background:\s*rgba\(255,\s*255,\s*255,\s*\.1\)/);
  assert.match(progressRules, /background:\s*rgba\(255,\s*255,\s*255,\s*\.16\)/);
  assert.match(panelRules, /height:\s*min\(380px,\s*calc\(100dvh - 118px\)\)/);
  assert.match(styles, /@media \(max-width: 720px\)[\s\S]*?#music-panel\s*\{[\s\S]*?max-height:\s*72dvh/);
});

test("music controls are circular, mobile panel is a bounded safe-area sheet, and playback motion can stop", () => {
  const dockButtonRules = styles.match(/#music-dock button\s*\{[^}]*\}/)?.[0] ?? "";
  const mobileMusicRules = styles.match(/@media \(max-width: 720px\)\s*\{[\s\S]*?#music-panel \{[\s\S]*?\}[\s\S]*?\.music-panel-scroll \{[\s\S]*?\}/)?.[0] ?? "";
  const reducedMotion = styles.match(/@media \(prefers-reduced-motion: reduce\)\s*\{[\s\S]*?\n\}/)?.[0] ?? "";

  assert.match(dockButtonRules, /width:\s*36px/);
  assert.match(dockButtonRules, /height:\s*36px/);
  assert.match(dockButtonRules, /border-radius:\s*50%/);
  assert.match(styles, /#music-dock button\[aria-pressed="true"\][\s\S]*background:\s*rgba\(/);
  assert.match(mobileMusicRules, /bottom:\s*0/);
  assert.match(mobileMusicRules, /max-height:\s*72dvh/);
  assert.match(mobileMusicRules, /padding-bottom:\s*calc\(16px \+ env\(safe-area-inset-bottom\)\)/);
  assert.match(mobileMusicRules, /border-radius:\s*22px 22px 0 0/);
  assert.match(mobileMusicRules, /\.music-panel-scroll\s*\{[\s\S]*?overflow-y:\s*auto/);
  assert.match(reducedMotion, /#music-dock, #music-panel[\s\S]*transition:\s*none !important/);
});

test("music Dock uses the sole native audio and all local track resources", async () => {
  assert.equal((html.match(/<audio\s+id="profileAudio"/g) ?? []).length, 1);
  assert.doesNotMatch(script, /new Audio\s*\(/);
  assert.equal((script.match(/lyrics:\s*"assets\/music\/lyrics\/[^\"]+\.lrc"/g) ?? []).length, 9);
  const covers = script.match(/cover:\s*"assets\/music\/covers\/[^\"]+\.png"/g) ?? [];
  assert.equal(covers.length, 9);
  assert.equal(new Set(covers).size, 9);
  assert.match(html, /id="music-dock"[\s\S]*aria-controls="music-panel"/);
  assert.match(html, /id="current-lyric"[^>]*aria-live="polite"/);
});

test("music panel has deterministic close and lyric interfaces", () => {
  assert.match(script, /function openMusicPanel\(\)/);
  assert.match(script, /function closeMusicPanel\(\{ returnFocus \}\)/);
  assert.match(script, /function parseLrc\(source\)/);
  assert.match(script, /function syncLyrics\(\)/);
  assert.match(script, /profileAudio\.addEventListener\("timeupdate", syncLyrics\)/);
  assert.match(script, /profileAudio\.addEventListener\("ended"/);
});

test("unavailable lyrics remain unavailable after time updates without pausing audio", () => {
  const loadLyrics = script.match(/async function loadLyrics\(track\) \{[\s\S]*?\n\}\n\nfunction loadTrack/)?.[0] ?? "";
  assert.match(script, /let lyricStatus = "";/);
  assert.match(script, /if \(lyricStatus\) \{\s*renderLyricStatus\(lyricStatus\);/);
  assert.match(loadLyrics, /lyricStatus = lyricLines\.length \? "" : "歌词暂不可用";/);
  assert.match(loadLyrics, /catch \{\s*if \(request !== lyricLoad\) return;\s*lyricStatus = "歌词暂不可用";\s*\}\s*syncLyrics\(\);/);
  assert.doesNotMatch(loadLyrics, /profileAudio\.pause\(\)/);
});

test("music outside-close returns focus to the Dock expand control", () => {
  assert.match(script, /if \(!musicPanel\.hidden && !musicPanel\.contains\(event\.target\) && !musicDock\.contains\(event\.target\)\) \{\s*closeMusicPanel\(\{ returnFocus: true \}\);\s*\}/);
});

test("mobile music panel keeps fixed controls above independently scrolling content", () => {
  assert.match(html, /<div class="music-panel-scroll">[\s\S]*id="music-track-list"/);
  const mobileMusicRules = styles.match(/@media \(max-width: 720px\)\s*\{[\s\S]*?#music-panel \{[\s\S]*?\}[\s\S]*?\}/)?.[0] ?? "";
  assert.match(mobileMusicRules, /#music-panel\s*\{[\s\S]*?z-index:\s*11[\s\S]*?display:\s*flex[\s\S]*?overflow:\s*hidden/);
  assert.match(mobileMusicRules, /\.music-panel-scroll\s*\{[\s\S]*?overflow-y:\s*auto/);
});

function createMusicRuntime({
  reducedMotion = false,
  finePointer = false,
  visitorEndpoint = "",
  visitorCookie = "",
  cookieWritable = true,
  moonScaleShoal = true,
  animationFrameStart = 0,
} = {}) {
  const documentListeners = new Map();
  const windowListeners = new Map();
  const elements = new Map();
  const timers = [];
  const animationFrames = new Map();
  const cancelledAnimationFrames = [];
  const mediaQueries = new Map();
  let selectedText = "";
  let layoutReads = 0;
  let nextAnimationFrame = animationFrameStart;

  class FakeElement {
    constructor(id = "", tagName = "") {
      this.id = id;
      this.tagName = tagName;
      this.attributes = new Map();
      this.children = [];
      this.parent = null;
      this.dataset = {};
      const properties = new Map();
      this.style = {
        setProperty(name, value) { properties.set(name, String(value)); },
        removeProperty(name) { properties.delete(name); },
        getPropertyValue(name) { return properties.get(name) ?? ""; },
      };
      this.hidden = false;
      this.listeners = new Map();
      const classes = new Set();
      this.classList = {
        add(...tokens) { tokens.forEach((token) => classes.add(token)); },
        remove(...tokens) { tokens.forEach((token) => classes.delete(token)); },
        toggle(token, force) {
          const enabled = force === undefined ? !classes.has(token) : force;
          if (enabled) classes.add(token);
          else classes.delete(token);
          return enabled;
        },
        contains(token) { return classes.has(token); },
      };
      this.textContent = "";
      this.value = "";
      this.queryElements = new Map();
    }

    replaceChildren(...children) { this.children = []; this.append(...children); }
    cloneNode() { return new FakeElement(); }
    get offsetWidth() { layoutReads += 1; return 0; }

    append(...children) {
      children.forEach((child) => { child.parent = this; });
      this.children.push(...children);
    }
    remove() {
      if (!this.parent?.children) return;
      this.parent.children = this.parent.children.filter((child) => child !== this);
      this.parent = null;
    }
    addEventListener(type, listener) { this.listeners.set(type, listener); }
    dispatch(type, event = {}) { this.dispatchEvent({ type, bubbles: false, target: this, ...event }); }
    dispatchEvent(event) {
      let stopped = false;
      const stopPropagation = event.stopPropagation;
      event.stopPropagation = () => {
        stopped = true;
        stopPropagation?.call(event);
      };
      if (!event.target) event.target = this;
      for (let current = this; current; current = current.parent) {
        event.currentTarget = current;
        const listeners = current.listeners.get(event.type);
        if (Array.isArray(listeners)) listeners.forEach((listener) => listener(event));
        else listeners?.(event);
        if (!event.bubbles || stopped) break;
      }
    }
    setAttribute(name, value) { this.attributes.set(name, String(value)); }
    getAttribute(name) { return this.attributes.get(name) ?? null; }
    removeAttribute(name) { this.attributes.delete(name); }
    focus() { document.activeElement = this; }
    contains(target) { return target === this || this.children.some((child) => child.contains(target)); }
    querySelector(selector) { return this.queryElements.get(selector) ?? new FakeElement(); }
  }

  const audio = new FakeElement("profileAudio");
  audio.paused = true;
  audio.currentTime = 0;
  audio.duration = 120;
  audio.load = () => {};
  audio.pause = () => { audio.paused = true; audio.dispatch("pause"); };
  audio.play = async () => { audio.paused = false; audio.dispatch("play"); };
  elements.set("#profileAudio", audio);
  for (const id of [
    "music-dock", "music-dock-cover", "music-dock-title", "music-dock-play", "music-dock-expand",
    "music-panel", "music-close", "music-track-list", "music-cover", "music-now-playing",
    "music-previous", "music-play", "music-next", "music-progress", "music-seek", "lyric-tide", "lyric-hint", "lyric-loop", "previous-lyric", "current-lyric",
    "next-lyric", "music-queue-toggle", "music-elapsed", "music-duration", "wechat-trigger",
    "wechat-popover", "wechat-copy", "wechat-close", "hero-search-form",
    "hero-search-input", "search-status", "quote-meta", "quote-progress",
    "visitor-total", "visitor-today", "visitor-overflow", "visitor-counter-status",
  ]) elements.set(`#${id}`, new FakeElement(id));
  for (const selector of [".music-lyrics", ".music-panel-mood", ".music-track-title", ".music-track-artist"]) {
    elements.set(selector, new FakeElement(selector.slice(1)));
  }
  const visitorWindows = Array.from({ length: 20 }, () => new FakeElement());
  elements.get("#visitor-counter-status").classList.add("sr-only");
  elements.set(".visitor-counter", new FakeElement("visitor-counter"));
  elements.get("#music-panel").hidden = true;
  elements.get("#wechat-popover").hidden = true;
  const archiveCards = ["learning", "living", "research"].map((id) => {
    const card = new FakeElement(id);
    const toggle = new FakeElement(`${id}-toggle`);
    toggle.textContent = "展开预览";
    toggle.setAttribute("aria-expanded", "false");
    card.queryElements.set(".archive-preview-toggle", toggle);
    return card;
  });

  const document = {
    activeElement: null,
    visibilityState: "visible",
    documentElement: new FakeElement("html"),
    listeners: documentListeners,
    querySelector(selector) { return elements.get(selector) ?? new FakeElement(); },
    querySelectorAll(selector) {
      if (selector === ".visitor-window") return visitorWindows;
      if (selector === ".click-stars") return document.body.children.filter(child => child.className === "click-stars");
      if (selector === ".sentence-line") return [new FakeElement(), new FakeElement()];
      if (selector === ".archive-card[data-preview]") return archiveCards;
      return [];
    },
    getSelection() { return { toString() { return selectedText; } }; },
    createElement(tagName) { return new FakeElement("", tagName); },
    createElementNS(_namespace, tagName) { return new FakeElement("", tagName); },
    addEventListener(type, listener) {
      const listeners = documentListeners.get(type) ?? [];
      listeners.push(listener);
      documentListeners.set(type, listeners);
    },
    removeEventListener(type, listener) {
      const listeners = documentListeners.get(type) ?? [];
      documentListeners.set(type, listeners.filter((registered) => registered !== listener));
    },
    dispatch(type, event = {}) { this.dispatchEvent({ type, bubbles: false, ...event }); },
    dispatchEvent(event) {
      if (!event.target) event.target = this;
      if (!event.composedPath) event.composedPath = () => [event.target];
      event.currentTarget = this;
      documentListeners.get(event.type)?.forEach((listener) => listener(event));
    },
  };
  document.body = new FakeElement("body");
  document.body.parent = document;
  document.documentElement.dataset.moonScaleShoal = String(moonScaleShoal);
  document.documentElement.dataset.visitorCounterEndpoint = visitorEndpoint;
  let cookie = visitorCookie;
  Object.defineProperty(document, "cookie", {
    get() { return cookie; },
    set(value) {
      if (!cookieWritable) throw new Error("cookies unavailable");
      cookie = String(value);
    },
  });
  for (const element of elements.values()) element.parent = document;
  archiveCards.forEach((card) => {
    card.parent = document;
    card.querySelector(".archive-preview-toggle").parent = card;
  });
  const window = {
    innerWidth: 1440,
    innerHeight: 900,
    matchMedia(query) {
      if (!mediaQueries.has(query)) {
        const listeners = new Set();
        mediaQueries.set(query, {
          matches: query.includes("prefers-reduced-motion") ? reducedMotion : finePointer,
          addEventListener(type, listener) { if (type === "change") listeners.add(listener); },
          removeEventListener(type, listener) { if (type === "change") listeners.delete(listener); },
          dispatchChange() { listeners.forEach((listener) => listener({ matches: this.matches })); },
        });
      }
      return mediaQueries.get(query);
    },
    setTimeout(callback, duration) {
      const timer = { callback, duration, active: true };
      timers.push(timer);
      return timer;
    },
    clearTimeout(timer) {
      if (timer) timer.active = false;
    },
    addEventListener(type, listener) {
      const listeners = windowListeners.get(type) ?? [];
      listeners.push(listener);
      windowListeners.set(type, listeners);
    },
    removeEventListener(type, listener) {
      const listeners = windowListeners.get(type) ?? [];
      windowListeners.set(type, listeners.filter((registered) => registered !== listener));
    },
    dispatch(type, event = {}) {
      windowListeners.get(type)?.forEach((listener) => listener({ type, ...event }));
    },
    requestAnimationFrame(callback) {
      const frame = ++nextAnimationFrame;
      animationFrames.set(frame, callback);
      return frame;
    },
    cancelAnimationFrame(frame) {
      cancelledAnimationFrames.push(frame);
      animationFrames.delete(frame);
    },
  };
  return {
    audio,
    archiveCards,
    currentLyric: elements.get("#current-lyric"),
    document,
    musicDuration: elements.get("#music-duration"),
    musicDock: elements.get("#music-dock"),
    musicDockExpand: elements.get("#music-dock-expand"),
    musicElapsed: elements.get("#music-elapsed"),
    musicLyrics: elements.get(".music-lyrics"),
    musicNext: elements.get("#music-next"),
    musicPanel: elements.get("#music-panel"),
    musicQueueToggle: elements.get("#music-queue-toggle"),
    musicTrackArtist: elements.get(".music-track-artist"),
    musicTrackList: elements.get("#music-track-list"),
    musicTrackTitle: elements.get(".music-track-title"),
    runTimers(duration) {
      const ready = timers.filter((timer) => timer.active && timer.duration === duration);
      ready.forEach((timer) => {
        timer.active = false;
        timer.callback();
      });
    },
    animationFrameCount() { return animationFrames.size; },
    cancelledAnimationFrames,
    runAnimationFrame(timestamp) {
      const [frame, callback] = animationFrames.entries().next().value ?? [];
      if (!callback) return;
      animationFrames.delete(frame);
      callback(timestamp);
    },
    setMediaMatches(query, matches) {
      const media = window.matchMedia(query);
      media.matches = matches;
      media.dispatchChange();
    },
    setSelection(value) { selectedText = String(value); },
    wechatPopover: elements.get("#wechat-popover"),
    wechatTrigger: elements.get("#wechat-trigger"),
    visitorWindows,
    visitorOverflow: elements.get("#visitor-overflow"),
    visitorStatus: elements.get("#visitor-counter-status"),
    visitorToday: elements.get("#visitor-today"),
    visitorTotal: elements.get("#visitor-total"),
    getCookie() { return cookie; },
    getLayoutReads() { return layoutReads; },
    window,
  };
}

test("homepage places one semantic anonymous visitor card after contact links", () => {
  const connection = html.match(/<section class="story-section connection"[\s\S]*?<\/section>/)?.[0] ?? "";
  const socialIndex = connection.indexOf('<nav class="social-links"');
  const cardIndex = connection.indexOf('<aside class="visitor-counter"');
  const counterRules = styles.match(/\.visitor-counter\s*\{[^}]*\}[\s\S]*?\.visitor-counter,\s*\.visitor-counter-stats,\s*\.visitor-counter-stats div\s*\{[^}]*\}/)?.[0] ?? "";

  assert.match(html, /<html[^>]*data-visitor-counter-endpoint="https:\/\/snowstorm-homepage-visitors\.2971234387\.workers\.dev\/v1\/visit"/);
  assert.equal((html.match(/<aside class="visitor-counter"/g) ?? []).length, 1);
  assert.ok(socialIndex >= 0 && cardIndex > socialIndex, "visitor card follows social links");
  assert.doesNotMatch(connection, /<aside[^>]*class="[^"]*\bpointer-glass\b[^"]*"/);
  assert.match(connection, /<aside class="visitor-counter"[^>]*aria-labelledby="visitor-counter-title"[^>]*aria-busy="true"/);
  assert.match(connection, /<h3 id="visitor-counter-title" class="visitor-counter-label">VISITOR LOG<\/h3>/);
  assert.doesNotMatch(connection, /visitor-counter-kicker/);
  assert.match(connection, /<dt>总访客<\/dt>[\s\S]*?<output id="visitor-total">—<\/output>/);
  assert.match(connection, /<dt>今日<\/dt>[\s\S]*?<output id="visitor-today">—<\/output>/);
  assert.match(connection, /id="visitor-counter-status" class="sr-only" role="status"/);
  assert.match(connection, /仅作匿名统计，不记录 IP/);
  assert.match(connection, /<svg class="visitor-harbor" aria-hidden="true"/);
  assert.equal(connection.match(/class="visitor-window"/g)?.length, 20);
  assert.match(connection, /今日每位访客点亮一盏灯/);
  assert.match(counterRules, /width:\s*min\(100%,\s*300px\)/);
  assert.match(counterRules, /display:\s*flex/);
  assert.doesNotMatch(styles, /\.visitor-counter-stats div\s*\{[^}]*padding:/);
  assert.match(styles, /@media \(max-width: 480px\)[\s\S]*?\.visitor-counter\s*\{[^}]*max-width:\s*100%/);
  assert.doesNotMatch(script, /geolocation|fingerprint|userAgent|location\.pathname|analytics/i);
});

test("harbor lights show today's visitors in order and count the excess", async () => {
  const endpoint = "https://example.workers.dev/v1/visit";
  for (const [todayVisitors, lit, excess] of [[0, 0, ""], [7, 7, ""], [20, 20, ""], [1021, 20, "+1,001"]]) {
    const runtime = createMusicRuntime({ visitorEndpoint: endpoint, visitorCookie: "homepage_visitor_id=" + "a".repeat(32) });
    vm.runInNewContext(script, {
      ...runtime, location: { protocol: "https:" }, navigator: {},
      fetch: async url => url === endpoint
        ? { ok: true, json: async () => ({ totalVisitors: 2000, todayVisitors }) }
        : { ok: false, text: async () => "" },
    });
    await new Promise(resolve => setImmediate(resolve));
    runtime.visitorWindows.forEach((lamp, i) => assert.equal(lamp.classList.contains("is-lit"), i < lit));
    assert.equal(runtime.visitorOverflow.textContent, excess);
    assert.ok(runtime.visitorStatus.classList.contains("sr-only"));
  }
});

test("visitor counter creates a first-party random cookie and posts only it to a configured endpoint", async () => {
  const endpoint = "https://example.workers.dev/v1/visit";
  const runtime = createMusicRuntime({ visitorEndpoint: endpoint });
  const requests = [];
  const crypto = {
    getRandomValues(bytes) {
      for (let index = 0; index < bytes.length; index += 1) bytes[index] = index;
      return bytes;
    },
  };
  vm.runInNewContext(script, {
    ...runtime,
    crypto,
    location: { protocol: "https:" },
    navigator: {},
    fetch: async (url, options = {}) => {
      if (url === endpoint) {
        requests.push({ url, options });
        return { ok: true, json: async () => ({ totalVisitors: 1248, todayVisitors: 16 }) };
      }
      return { ok: false, text: async () => "" };
    },
  });
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(requests.length, 1);
  assert.equal(requests[0].options.method, "POST");
  assert.equal(requests[0].options.headers["Content-Type"], "text/plain");
  assert.equal(requests[0].options.credentials, "omit");
  assert.match(requests[0].options.body, /^[0-9a-f]{32}$/);
  assert.equal(requests[0].options.body, "000102030405060708090a0b0c0d0e0f");
  assert.match(runtime.getCookie(), /homepage_visitor_id=000102030405060708090a0b0c0d0e0f/);
  assert.match(runtime.getCookie(), /Max-Age=34560000/);
  assert.match(runtime.getCookie(), /Path=\//);
  assert.match(runtime.getCookie(), /SameSite=Lax/);
  assert.match(runtime.getCookie(), /Secure/);
  assert.equal(runtime.visitorTotal.textContent, "1,248");
  assert.equal(runtime.visitorToday.textContent, "16");
  assert.equal(runtime.visitorStatus.textContent, "匿名访客统计已同步");
});

test("visitor counter reuses its cookie and fails safely without a usable endpoint or response", async () => {
  const reusedId = "homepage_visitor_id=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
  const endpoint = "https://example.workers.dev/v1/visit";
  const runtime = createMusicRuntime({ visitorEndpoint: endpoint, visitorCookie: reusedId });
  let requestBody = "";
  vm.runInNewContext(script, {
    ...runtime,
    crypto: { getRandomValues() { throw new Error("should reuse cookie"); } },
    location: { protocol: "http:" },
    navigator: {},
    fetch: async (url, options = {}) => {
      if (url === endpoint) {
        requestBody = options.body;
        return { ok: false, json: async () => ({}) };
      }
      return { ok: false, text: async () => "" };
    },
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(requestBody, "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
  assert.equal(runtime.visitorTotal.textContent, "—");
  assert.equal(runtime.visitorToday.textContent, "—");
  assert.equal(runtime.visitorStatus.textContent, "统计暂时不可用");
  assert.ok(!runtime.visitorStatus.classList.contains("sr-only"));
  assert.ok(runtime.visitorWindows.every(lamp => !lamp.classList.contains("is-lit")));
  assert.equal(runtime.visitorOverflow.textContent, "");

  const offline = createMusicRuntime();
  let fetched = false;
  vm.runInNewContext(script, {
    ...offline,
    crypto: { getRandomValues() { throw new Error("offline does not need an id"); } },
    location: { protocol: "https:" },
    navigator: {},
    fetch: async (url) => {
      if (url === "") fetched = true;
      return { ok: false, text: async () => "" };
    },
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(fetched, false);
  assert.equal(offline.visitorStatus.textContent, "统计暂时不可用");

  for (const failure of ["network", "json"]) {
    const broken = createMusicRuntime({ visitorEndpoint: endpoint });
    vm.runInNewContext(script, {
      ...broken,
      crypto: { getRandomValues(bytes) { bytes.fill(1); return bytes; } },
      location: { protocol: "https:" },
      navigator: {},
      fetch: async (url) => {
        if (url !== endpoint) return { ok: false, text: async () => "" };
        if (failure === "network") throw new Error("network unavailable");
        return { ok: true, json: async () => { throw new Error("invalid json"); } };
      },
    });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(broken.visitorStatus.textContent, "统计暂时不可用");
  }

  const cookieBlocked = createMusicRuntime({ visitorEndpoint: endpoint, cookieWritable: false });
  let cookieBlockedRequests = 0;
  vm.runInNewContext(script, {
    ...cookieBlocked,
    crypto: { getRandomValues(bytes) { bytes.fill(2); return bytes; } },
    location: { protocol: "https:" },
    navigator: {},
    fetch: async (url) => {
      if (url === endpoint) cookieBlockedRequests += 1;
      return { ok: false, text: async () => "" };
    },
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(cookieBlockedRequests, 0);
  assert.equal(cookieBlocked.visitorStatus.textContent, "统计暂时不可用");
});

test("homepage removes the obsolete night-navigation moon control", () => {
  assert.doesNotMatch(html, /id="moon-ripple"|data-night-navigation/);
  assert.doesNotMatch(script, /moonRipple|NIGHT_NAVIGATION|nightNavigation|is-night-navigating|is-moonlit/);
  assert.doesNotMatch(styles, /#moon-ripple|night-navigation|night-navigating|is-moonlit/);
});

test("lyric tide follows LRC timing and seeking preserves playback state", async () => {
  const runtime = createMusicRuntime();
  const { audio, document, currentLyric, musicDock } = runtime;
  audio.duration = NaN;
  vm.runInNewContext(script, {
    ...runtime, navigator: {},
    fetch: async () => ({ ok: true, text: async () => "[00:03.25]First\n[00:30]Translation\n[00:30]Translation\n[00:30]Second\n[00:45]  \n[00:38]Third" }),
  });
  await new Promise(resolve => setImmediate(resolve));
  const seek = document.querySelector("#music-seek");
  const tide = document.querySelector("#lyric-tide");
  const next = document.querySelector("#next-lyric");
  assert.equal(seek.disabled, true);
  assert.equal(next.disabled, true);
  audio.duration = 120;
  audio.dispatch("loadedmetadata");
  assert.equal(seek.disabled, false);
  assert.equal(currentLyric.disabled, true);
  assert.equal(next.disabled, false);
  assert.equal(tide.children.length, 3);
  const second = tide.children[1];
  assert.equal(second.style.left, "25%");
  assert.ok(parseFloat(second.style.height) < parseFloat(tide.children[0].style.height));
  seek.value = "36";
  seek.dispatch("input");
  assert.equal(audio.currentTime, 36);
  assert.equal(second.classList.contains("played"), true);
  assert.equal(currentLyric.textContent, "Second · Translation");
  assert.equal(currentLyric.title, currentLyric.textContent);
  assert.equal(musicDock.style.getPropertyValue("--dock-progress"), "0.3");
  assert.equal(tide.style.getPropertyValue("--played"), "30%");
  assert.match(seek.getAttribute("aria-valuetext"), /0:36.*2:00/);
  currentLyric.dispatch("click");
  assert.equal(audio.currentTime, 30);
  document.querySelector("#previous-lyric").dispatch("click");
  assert.equal(audio.currentTime, 3.25);
  assert.equal(second.classList.contains("played"), false);
  assert.equal(audio.paused, true);
  audio.paused = false;
  next.dispatch("click");
  assert.equal(audio.currentTime, 30);
  assert.equal(audio.paused, false);
  audio.dispatch("timeupdate");
  assert.equal(tide.children[1], second);
  runtime.musicNext.dispatch("click");
  assert.equal(tide.children.length, 0);
  assert.equal(currentLyric.disabled, true);
});

test("single-line repeat locks distinct timestamps and releases on explicit navigation", async () => {
  const runtime = createMusicRuntime();
  const { audio, document, currentLyric } = runtime;
  vm.runInNewContext(script, {
    ...runtime, navigator: {},
    fetch: async () => ({ ok: true, text: async () => "[00:30]First\n[00:30]Translation\n[00:32]Last" }),
  });
  await new Promise(resolve => setImmediate(resolve));
  const loop = document.querySelector("#lyric-loop");
  const tide = document.querySelector("#lyric-tide");
  const seek = document.querySelector("#music-seek");
  assert.equal(loop.disabled, true);
  audio.currentTime = 31;
  audio.dispatch("timeupdate");
  assert.equal(loop.disabled, false);
  loop.dispatch("click");
  assert.equal(loop.getAttribute("aria-pressed"), "true");
  assert.equal(audio.currentTime, 30);
  assert.equal(audio.paused, true);
  assert.equal(tide.style.getPropertyValue("--loop-start"), "25%");
  await audio.play();
  audio.currentTime = 32;
  runtime.runTimers(2000);
  assert.equal(audio.currentTime, 30);
  audio.currentTime = 32.2;
  audio.dispatch("timeupdate");
  assert.equal(audio.currentTime, 30);
  assert.equal(currentLyric.textContent, "Translation · First");
  audio.currentTime = 31;
  loop.dispatch("click");
  assert.equal(audio.currentTime, 31);
  assert.equal(loop.getAttribute("aria-pressed"), "false");
  loop.dispatch("click");
  document.querySelector("#next-lyric").dispatch("click");
  assert.equal(loop.getAttribute("aria-pressed"), "false");
  loop.dispatch("click");
  assert.equal(tide.style.getPropertyValue("--loop-end"), "100%");
  audio.currentTime = 120;
  audio.pause();
  audio.dispatch("ended");
  assert.equal(audio.currentTime, 32);
  assert.equal(audio.paused, false);
  seek.value = "31";
  seek.dispatch("input");
  assert.equal(loop.getAttribute("aria-pressed"), "false");
  loop.dispatch("click");
  runtime.musicNext.dispatch("click");
  assert.equal(loop.getAttribute("aria-pressed"), "false");
  assert.equal(loop.disabled, true);
  await new Promise(resolve => setImmediate(resolve));
  audio.currentTime = 31;
  audio.dispatch("timeupdate");
  loop.dispatch("click");
  document.querySelector("#music-play").dispatch("click");
  audio.error = { code: 4 };
  audio.dispatch("error");
  assert.equal(loop.getAttribute("aria-pressed"), "false");
  assert.equal(loop.disabled, true);
});

test("failed lyric fetch remains visible through timeupdate and outside-close restores Dock focus", async () => {
  const runtime = createMusicRuntime();
  vm.runInNewContext(script, {
    ...runtime,
    fetch: async () => { throw new Error("blocked LRC"); },
    navigator: {},
  });
  await new Promise((resolve) => setImmediate(resolve));

  runtime.audio.paused = false;
  runtime.audio.currentTime = 12;
  runtime.audio.dispatch("timeupdate");
  assert.equal(runtime.currentLyric.textContent, "歌词暂不可用");
  assert.equal(runtime.audio.paused, false);

  assert.equal(runtime.document.querySelector("#lyric-loop").disabled, true);
  assert.equal(runtime.currentLyric.disabled, true);
  const seek = runtime.document.querySelector("#music-seek");
  seek.value = "42";
  seek.dispatch("input");
  assert.equal(runtime.audio.currentTime, 42);
  assert.equal(runtime.currentLyric.textContent, "歌词暂不可用");

  runtime.musicDockExpand.dispatch("click");
  runtime.document.dispatch("click", { target: {} });
  assert.equal(runtime.musicPanel.hidden, true);
  assert.equal(runtime.document.activeElement, runtime.musicDockExpand);
});

test("WeChat popover remains open when one bubbling SVG-path click reaches document", () => {
  const runtime = createMusicRuntime();
  vm.runInNewContext(script, { ...runtime, fetch: async () => ({ ok: false }), navigator: {} });

  const icon = new runtime.wechatTrigger.constructor();
  const path = new runtime.wechatTrigger.constructor();
  icon.append(path);
  runtime.wechatTrigger.append(icon);

  path.dispatchEvent({ type: "click", bubbles: true });

  assert.equal(runtime.wechatPopover.hidden, false);
});

test("WeChat popover closes when one bubbling click comes from outside its trigger", () => {
  const runtime = createMusicRuntime();
  vm.runInNewContext(script, { ...runtime, fetch: async () => ({ ok: false }), navigator: {} });

  runtime.wechatTrigger.dispatchEvent({ type: "click", bubbles: true });
  const outside = new runtime.wechatTrigger.constructor();
  outside.parent = runtime.document;
  outside.dispatchEvent({ type: "click", bubbles: true });

  assert.equal(runtime.wechatPopover.hidden, true);
});

test("body reserves the desktop Dock bottom gap and keeps mobile safe-area spacing", () => {
  assert.match(styles, /--dock-offset:\s*14px/);
  assert.match(styles, /body\s*\{[\s\S]*padding-bottom:\s*calc\(var\(--dock-height\) \+ var\(--dock-offset\) \+ env\(safe-area-inset-bottom\)\)/);
  assert.match(styles, /@media \(max-width: 720px\)\s*\{[\s\S]*?:root\s*\{[\s\S]*?--dock-offset:\s*0px/);
});

test("browser validation removes the 320px floor and compacts medium and short origin layouts", () => {
  const bodyRules = styles.match(/body\s*\{[^}]*\}/)?.[0] ?? "";
  const mediumHeightRules = styles.match(/@media \(min-width: 721px\) and \(max-width: 1100px\) and \(max-height: 800px\)\s*\{[\s\S]*?\n\}/)?.[0] ?? "";
  const mobileRules = styles.match(/@media \(max-width: 720px\)\s*\{[\s\S]*?\n\}/)?.[0] ?? "";
  const shortMobileRules = styles.match(/@media \(max-width: 720px\) and \(max-height: 700px\)\s*\{[\s\S]*?\n\}/)?.[0] ?? "";

  assert.doesNotMatch(bodyRules, /min-width:\s*320px/);
  assert.match(mediumHeightRules, /--quote-status-slot-height:\s*34px/);
  assert.match(mediumHeightRules, /\.origin-content\s*\{[^}]*row-gap:\s*12px/);
  assert.match(mediumHeightRules, /\.origin-scroll-cue i\s*\{[^}]*height:\s*12px/);
  assert.match(mobileRules, /--quote-status-slot-height:\s*34px/);
  assert.match(mobileRules, /--quote-line-height:\s*24px/);
  assert.match(shortMobileRules, /\.origin\s*\{[^}]*padding-block:\s*32px calc\(var\(--dock-height\) \+ 24px \+ env\(safe-area-inset-bottom\)\)/);
  assert.match(shortMobileRules, /\.origin-content\s*\{[^}]*row-gap:\s*4px/);
  assert.match(shortMobileRules, /\.origin-scroll-cue i\s*\{[^}]*height:\s*8px/);
});

test("music now-playing surface renders the selected local cover", () => {
  assert.match(html, /<img[^>]+id="music-cover"[^>]+src="assets\/music\/covers\/the-nights\.png"/);
  assert.match(html, /id="music-cover"[^>]+alt="The Nights — Avicii 的封面"/);
  assert.match(script, /musicCover\.src = track\.cover/);
  assert.match(script, /musicCover\.alt = `\$\{track\.title\} — \$\{track\.artist\} 的封面`/);
});

test("origin restores the ten original quotes with typing and deletion", () => {
  const phraseEntries = script.match(/\{ tone: ".*?", lines: \[".*?", ".*?"\] \}/g) ?? [];
  assert.equal(phraseEntries.length, 10);
  for (const line of [
    "人生并不总在向前，", "真正的勇气，不是忽略代价，", "失败很少给出答案，",
    "路途漫长，走得慢并不妨碍抵达；", "成长并非得到所有答案，", "热望不必始终沸腾，",
    "世界习惯用结果衡量价值，", "清醒不是告别理想，", "选择未必通向预期的结局，",
    "所谓向上，并非永远站在高处，",
  ]) assert.match(script, new RegExp(line));
  assert.match(html, /id="sentence"/);
  assert.match(script, /async function typeLine/);
  assert.match(script, /async function deleteLine/);
  assert.match(script, /while \(run === quoteRun && !reduceMotionQuery\.matches\)/);
  assert.match(script, /function renderStaticPhrase\(\)/);
});

test("homepage honors reduced motion for scrolling, animations, and transitions", () => {
  const reducedMotion = styles.match(/@media \(prefers-reduced-motion: reduce\)\s*\{[\s\S]*?\n\}/)?.[0] ?? "";
  assert.match(reducedMotion, /scroll-behavior:\s*auto/);
  assert.match(reducedMotion, /animation:\s*none/);
  assert.match(reducedMotion, /transition:\s*none/);
  assert.match(reducedMotion, /\.caret/);
});

test("origin keeps search and quote in separate fixed story slots", () => {
  const quoteStatusRules = styles.match(/\.origin-quote-status\s*\{[^}]*\}/)?.[0] ?? "";

  assert.match(html, /id="origin-search-slot"[\s\S]*class="origin-quote-status"[\s\S]*id="origin-quote-slot"/);
  assert.match(html, /id="origin-quote-slot"[\s\S]*class="sentence-line"[\s\S]*class="sentence-line"/);
  assert.match(styles, /--quote-status-slot-height:\s*[1-9]\d*px/);
  assert.match(styles, /\.origin-story\s*\{[^}]*grid-area:\s*story;[^}]*grid-template-columns:\s*\d+% 1fr/);
  assert.match(styles, /#origin-search-slot\s*\{[^}]*grid-area:\s*1 \/ 2 \/ 3/);
  assert.match(quoteStatusRules, /grid-row:\s*1/);
  assert.match(quoteStatusRules, /height:\s*var\(--quote-status-slot-height\)/);
  assert.doesNotMatch(quoteStatusRules, /position:\s*(absolute|fixed)|\btop:/);
  assert.match(styles, /#origin-quote-slot\s*\{[^}]*grid-row:\s*2;[^}]*height:\s*var\(--quote-slot-height\)/);
  assert.match(phoneLayout, /\.origin-story\s*\{[^}]*display:\s*block/);
  assert.match(styles, /--quote-slot-height:\s*calc\(2 \* var\(--quote-line-height\)\)/);
});

test("origin story fills its grid row to keep search geometry stable", () => {
  const originStoryRules = styles.match(/^\.origin-story\s*\{[^}]*\}/m)?.[0] ?? "";

  assert.match(originStoryRules, /width:\s*100%/);
});

test("hero pairs dispatches with the experiment before stacking them on phones", () => {
  const originContent = html.match(/<div class="section-inner origin-content">[\s\S]*?(?=<section class="story-section identity")/)?.[0] ?? "";
  const originRules = styles.match(/\.origin-content\s*\{[^}]*\}/)?.[0] ?? "";
  const scrollCueRules = styles.match(/\.origin-scroll-cue\s*\{[^}]*\}/)?.[0] ?? "";

  assert.match(originContent, /class="origin-declaration"[\s\S]*class="dispatches"[\s\S]*class="origin-picks"[\s\S]*class="origin-story"[\s\S]*class="origin-scroll-cue"/);
  assert.match(originRules, /grid-template-areas:\s*"content content content"\s*"entries entries experiment"\s*"story story story"\s*"cue cue cue"/);
  assert.match(styles, /\.dispatches\s*\{[^}]*grid-area:\s*entries;[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(styles, /\.origin-picks\s*\{[^}]*grid-area:\s*experiment/);
  const tablet = styles.match(/@media \(max-width: 960px\)\s*\{[\s\S]*?\n\}/)?.[0] ?? "";
  assert.match(tablet, /\.dispatches\s*\{[^}]*grid-template-columns:\s*1fr/);
  assert.match(tablet, /"entries experiment"/);
  assert.match(phoneLayout, /\.origin-content\s*\{[^}]*grid-template-areas:\s*"content" "entries" "experiment" "story" "cue"/);
  assert.match(scrollCueRules, /grid-area:\s*cue/);
  assert.doesNotMatch(scrollCueRules, /position:\s*absolute/);
});

test("quote reserves two lines from the sentence line-height length", () => {
  const lineHeight = styles.match(/--quote-line-height:\s*clamp\(([\d.]+)px,\s*[\d.]+vw,\s*([\d.]+)px\)/);
  assert.ok(lineHeight, "quote line-height is a parseable responsive length");
  assert.match(styles, /--quote-slot-height:\s*calc\(2 \* var\(--quote-line-height\)\)/);
  assert.match(styles, /\.sentence\s*\{[\s\S]*line-height:\s*var\(--quote-line-height\)/);
  const font = styles.match(/\.sentence\s*\{[^}]*font-size:\s*clamp\(([\d.]+)px,\s*[\d.]+vw,\s*([\d.]+)px\)/);
  assert.match(styles, /\.sentence-line\s*\{[^}]*min-height:\s*var\(--quote-line-height\)/);
  for (const bound of [1, 2]) assert.ok(Number(lineHeight[bound]) >= Number(font[bound]) * 1.5);
});

test("supporting copy highlights the closing phrase and stacks beneath the title on phones", () => {
  assert.match(html, /class="origin-supporting-copy"[^<]+<span class="origin-closing-phrase"/);
  assert.match(styles, /\.origin-declaration\s*\{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*\d+% 1fr/);
  assert.match(styles, /\.descent-copy\s*\{[^}]*grid-area:\s*1 \/ 2 \/ 3/);
  assert.match(styles, /\.origin-supporting-copy\s*\{[^}]*max-width:/);
  assert.match(styles, /\.origin-closing-phrase\s*\{[^}]*background:[^}]*color:/);
  assert.doesNotMatch(styles, /\.origin-(?:supporting-copy|closing-phrase)\s*\{[^}]*white-space:\s*nowrap/);
  assert.match(phoneLayout, /\.origin-declaration\s*\{[^}]*display:\s*block/);
});

test("mobile quote keeps every logical phrase line on its assigned physical row", () => {
  const phraseLines = [...script.matchAll(/lines: \["([^"]+)", "([^"]+)"\]/g)].flatMap((match) => match.slice(1));
  const longestLineLength = Math.max(...phraseLines.map((line) => Array.from(line).length));
  const mobileRules = styles.match(/@media \(max-width: 720px\)\s*\{[\s\S]*?\n\}/)?.[0] ?? "";
  const availableWidth = mobileRules.match(/--quote-mobile-available-width:\s*([\d.]+)px/);
  const minimumFontSize = mobileRules.match(/--quote-mobile-font-size:\s*([\d.]+)px/);
  const letterSpacing = mobileRules.match(/--quote-mobile-letter-spacing:\s*([\d.]+)px/);

  assert.match(mobileRules, /\.sentence-line\s*\{[\s\S]*white-space:\s*nowrap/);
  assert.ok(availableWidth, "mobile quote declares its smallest usable width");
  assert.ok(minimumFontSize, "mobile quote declares its minimum readable font size");
  assert.ok(letterSpacing, "mobile quote declares the spacing used by the capacity calculation");
  const requiredWidth = longestLineLength * Number(minimumFontSize[1]) + (longestLineLength - 1) * Number(letterSpacing[1]);
  assert.ok(requiredWidth <= Number(availableWidth[1]), `longest ${longestLineLength}-character line needs ${requiredWidth}px within the declared mobile width`);
});

test("quote preserves delete-before-type and reduced-motion static rendering", () => {
  assert.match(script, /async function deleteVisibleLines\(run\)/);
  assert.match(script, /await deleteLine\(lineNodes\[lineIndex\], run\)/);
  assert.match(script, /async function play\(run\)[\s\S]*deleteVisibleLines\(run\)[\s\S]*phraseIndex = \(phraseIndex \+ 1\)/);
  assert.match(script, /function renderStaticPhrase\(\)/);
  assert.match(script, /if \(reduceMotionQuery\.matches\)[\s\S]*scheduleStaticPhrase\(quoteRun\)/);
});

test("origin keeps the existing Google form and reports an empty submit accessibly", () => {
  assert.match(html, /id="hero-search-form"[^>]*action="https:\/\/www\.google\.com\/search"/);
  assert.match(html, /id="hero-search-input"[^>]*name="q"/);
  assert.match(html, /id="search-status"[^>]*aria-live="polite"/);
  assert.match(script, /heroSearchForm\.addEventListener\("submit"/);
  assert.match(script, /heroSearchInput\.setAttribute\("aria-invalid", "true"\)/);
});

test("archive has one expandable preview at a time and keeps direct destinations", () => {
  assert.equal((html.match(/class="archive-card"/g) ?? []).length, 3);
  assert.equal((html.match(/data-preview/g) ?? []).length, 3);
  assert.match(script, /function setArchivePreview\(card, expanded\)/);
  assert.match(script, /document\.querySelectorAll\("\.archive-card\[data-preview\]"\)/);
  assert.match(styles, /\.archive-card\.is-expanded\s*\{/);
});

test("archives pair each bilingual card with a preview and a named destination", () => {
  const section = html.match(/<section [^>]*id="archive"[\s\S]*?<\/section>/)[0];
  assert.match(section, /<p class="eyebrow" lang="en">02 \/ ARCHIVES<\/p>\s*<h2 id="archive-title" lang="en">Archives<\/h2>/);
  assert.doesNotMatch(section, /section-note|archive-label/);
  const cards = [...section.matchAll(/<article class="archive-card" id="([^"]+)" data-preview>([\s\S]*?)<\/article>/g)];
  const entries = [
    ["learning", "01 / LEARNING", "星野问津", /PyTorch.*post-training/],
    ["living", "02 / JOURNAL", "人间照影", /^This journal is password-protected\.$/],
    ["research", "03 / RESEARCH", "烛微观澜", /ScholarLens.*RetailFlow.*ToolTune/],
  ];
  assert.equal(cards.length, entries.length);
  entries.forEach(([id, index, title, preview], i) => {
    const [, cardId, card] = cards[i];
    assert.equal(cardId, id);
    assert.equal((card.match(/class="card-index"/g) ?? []).length, 1);
    assert.match(card, new RegExp(`</figure>\\s*<p class="card-index" lang="en">${index}</p>\\s*<h3>${title}</h3>`));
    assert.match(card.match(/<p lang="en">([^<]+)<\/p>/)[1], preview);
    const actions = card.match(/<div class="archive-actions">([\s\S]*?)<\/div>/)[1];
    assert.ok(actions.includes(`aria-controls="${id}-preview" aria-expanded="false">展开预览</button>`));
    assert.ok(actions.includes(`<a href="./${id}/" aria-label="进入此卷 · ${title}">进入此卷 <span aria-hidden="true">↗</span></a>`));
  });
});

test("only expanded public archives offer bookmarks to published pages", async () => {
  const cards = Object.fromEntries([...html.matchAll(/<article class="archive-card" id="([^"]+)" data-preview>([\s\S]*?)<\/article>/g)]
    .map(([, id, card]) => [id, card]));
  assert.doesNotMatch(cards.living, /archive-bookmarks/);
  assert.equal(cards.living.match(/<a /g).length, 1);
  const destinations = {
    learning: ["pytorch", "datawhale/hugging-infra/task-02", "datawhale/agentic-rl/task-03"],
    research: ["scholarlens", "retailflow", "tooltune"],
  };
  for (const [id, paths] of Object.entries(destinations)) {
    const bookmarks = cards[id].match(/class="archive-actions">[\s\S]*?<\/div>\s*<nav class="archive-bookmarks"[^>]*>([\s\S]*?)<\/nav>/)?.[1];
    assert.ok(bookmarks, id + " bookmarks follow the actions");
    const links = [...bookmarks.matchAll(/<a href="([^"]+)"/g)].map(([, href]) => href);
    assert.deepEqual(links, paths.map(path => "./" + id + "/" + path + "/"));
    for (const href of links) await access(new URL("../" + href + "index.html", import.meta.url));
  }
  assert.match(styles, /\.archive-bookmarks\s*\{[^}]*display:\s*none/);
  assert.match(styles, /\.archive-card\.is-expanded \.archive-bookmarks\s*\{[^}]*display:\s*flex/);
});

test("every archive card keeps its summary and preview in one fixed copy stage", () => {
  const cards = [...html.matchAll(/<article class="archive-card"[\s\S]*?<\/article>/g)].map(([card]) => card);

  assert.equal(cards.length, 3);
  for (const card of cards) {
    const stages = card.match(/<div class="archive-copy-stage">[\s\S]*?<\/div>\s*<\/div>/g) ?? [];
    assert.equal(stages.length, 1, "each archive card has exactly one copy stage");
    assert.match(stages[0], /<p class="archive-summary" lang="en">[^<]+<\/p>/);
    assert.match(stages[0], /<div class="archive-preview" id="[^"]+-preview">[\s\S]*?<p lang="en">[^<]+<\/p>/);
  }
});

test("archive copy stage swaps summary and preview without a card-relative overlay", () => {
  const stageRules = styles.match(/\.archive-copy-stage\s*\{[^}]*\}/)?.[0] ?? "";
  const summaryRules = styles.match(/\.archive-summary\s*\{[^}]*\}/)?.[0] ?? "";
  const previewRules = styles.match(/\.archive-preview\s*\{[^}]*\}/)?.[0] ?? "";
  const expandedSummary = styles.match(/\.archive-card\.is-expanded \.archive-summary\s*\{[^}]*\}/)?.[0] ?? "";
  const expandedPreview = styles.match(/\.archive-card\.is-expanded \.archive-preview\s*\{[^}]*\}/)?.[0] ?? "";
  const toggleRules = styles.match(/\.archive-preview-toggle\s*\{[^}]*\}/)?.[0] ?? "";
  const destinationRules = styles.match(/\.archive-card a\s*\{[^}]*\}/)?.[0] ?? "";
  const reducedMotion = styles.match(/@media \(prefers-reduced-motion: reduce\)\s*\{[\s\S]*?\n\}/)?.[0] ?? "";

  assert.match(stageRules, /display:\s*grid/);
  assert.match(summaryRules, /grid-area:\s*1\s*\/\s*1/);
  assert.match(previewRules, /grid-area:\s*1\s*\/\s*1/);
  assert.match(previewRules, /opacity:\s*0/);
  assert.match(previewRules, /visibility:\s*hidden/);
  assert.match(previewRules, /pointer-events:\s*none/);
  assert.doesNotMatch(previewRules, /position:\s*absolute|bottom:\s*120px/);
  assert.match(expandedSummary, /opacity:\s*0/);
  assert.match(expandedSummary, /visibility:\s*hidden/);
  assert.match(expandedSummary, /pointer-events:\s*none/);
  assert.match(expandedPreview, /opacity:\s*1/);
  assert.match(expandedPreview, /visibility:\s*visible/);
  assert.match(expandedPreview, /pointer-events:\s*auto/);
  assert.match(toggleRules, /margin-top:\s*auto/);
  assert.match(styles, /\.archive-actions\s*\{[^}]*display:\s*flex;[^}]*justify-content:\s*space-between/);
  assert.match(styles, /\.archive-actions :focus-visible\s*\{[^}]*outline:/);
  for (const action of [toggleRules, destinationRules]) {
    assert.ok(Number(action.match(/min-height:\s*(\d+)px/)?.[1]) >= 44);
  }
  assert.match(reducedMotion, /\.archive-summary,\s*\.archive-preview\s*\{[^}]*transition:\s*none !important/);
});

test("archive toggles update labels, keep one preview open, and Escape restores focus", () => {
  const runtime = createMusicRuntime();
  vm.runInNewContext(script, { ...runtime, fetch: async () => ({ ok: false }), navigator: {} });
  const [learning, living] = runtime.archiveCards;
  const learningToggle = learning.querySelector(".archive-preview-toggle");
  const livingToggle = living.querySelector(".archive-preview-toggle");

  learningToggle.dispatch("click");
  assert.equal(learning.classList.contains("is-expanded"), true);
  assert.equal(learningToggle.getAttribute("aria-expanded"), "true");
  assert.equal(learningToggle.textContent, "收起预览");

  livingToggle.dispatch("click");
  assert.equal(learning.classList.contains("is-expanded"), false);
  assert.equal(learningToggle.textContent, "展开预览");
  assert.equal(living.classList.contains("is-expanded"), true);
  assert.equal(livingToggle.textContent, "收起预览");

  runtime.document.dispatch("keydown", { key: "Escape" });
  assert.equal(living.classList.contains("is-expanded"), false);
  assert.equal(livingToggle.getAttribute("aria-expanded"), "false");
  assert.equal(livingToggle.textContent, "展开预览");
  assert.equal(runtime.document.activeElement, livingToggle);
});

test("archives pair each entry with a thumbnail that floats on narrow screens", async () => {
  const cards = [...html.matchAll(/<article class="archive-card"[\s\S]*?<\/article>/g)].map(([card]) => card);
  const imagePaths = [
    "../assets/homepage/archive-learning.jpg",
    "../assets/homepage/archive-living.jpg",
    "../assets/homepage/archive-research.jpg",
  ];

  assert.equal(cards.length, 3);
  await Promise.all(imagePaths.map((path) => access(new URL(path, import.meta.url))));
  cards.forEach((card, index) => {
    assert.match(card, new RegExp(`<figure class="archive-media">[\\s\\S]*?<img[^>]+src="\\./assets/homepage/${imagePaths[index].split("/").at(-1)}"`));
  });

  const archiveGrid = styles.match(/\.archive-grid\s*\{[^}]*\}/)?.[0] ?? "";
  const card = styles.match(/\.archive-card\s*\{[^}]*\}/)?.[0] ?? "";
  const media = styles.match(/\.archive-media\s*\{[^}]*\}/)?.[0] ?? "";

  assert.match(archiveGrid, /display:\s*grid/);
  assert.doesNotMatch(archiveGrid, /grid-template-columns:\s*repeat/);
  assert.match(card, /display:\s*grid;[^}]*grid-template-columns:\s*[\d.]+% 1fr/);
  assert.doesNotMatch(styles, /\.archive-card:first-child/);
  assert.match(media, /grid-row:\s*1 \/ 5/);
  assert.match(media, /aspect-ratio:\s*4\s*\/\s*3/);
  assert.match(styles, /\.archive-media img\s*\{[^}]*object-fit:\s*cover/);
  const narrow = styles.match(/@media \(max-width: 480px\)\s*\{\s*\.archive-card[\s\S]*?\n\}/)?.[0] ?? "";
  assert.match(narrow, /\.archive-card\s*\{[^}]*display:\s*block/);
  assert.match(narrow, /\.archive-media\s*\{[^}]*float:\s*right;[^}]*width:\s*\d+%/);
});

test("QQ remains a direct link while WeChat is a copyable dialog", () => {
  assert.match(html, /id="wechat-trigger"[^>]*aria-controls="wechat-popover"/);
  assert.match(html, /id="wechat-popover"[^>]*role="dialog"/);
  assert.match(html, /https:\/\/wpa\.qq\.com\/msgrd[^\"]+/);
  assert.doesNotMatch(html, /data-contact="qq"/);
  assert.match(script, /function closeWeChatPopover\(\{ returnFocus \}\)/);
  assert.match(script, /navigator\.clipboard\?\.writeText/);
});

test("QQ stays a direct link with a filled penguin silhouette", () => {
  const qqLink = html.match(/<a href="https:\/\/wpa\.qq\.com\/msgrd[^>]*aria-label="QQ 2971234387"[^>]*>[\s\S]*?<\/a>/)?.[0] ?? "";

  assert.ok(qqLink, "QQ contact remains an anchor with its accessible label");
  assert.doesNotMatch(qqLink, /aria-controls=|role="dialog"|data-contact=/);
  assert.match(qqLink, /<svg[^>]*data-icon="qq-penguin"[^>]*fill="currentColor"/);
  assert.match(qqLink, /<path[^>]*data-part="head-body"/);
  assert.match(qqLink, /<path[^>]*data-part="left-wing"/);
  assert.match(qqLink, /<path[^>]*data-part="right-wing"/);
  assert.match(qqLink, /<path[^>]*data-part="feet"/);
});

test("WeChat dialog traps Tab focus and returns it to its trigger when closed", () => {
  assert.match(script, /event\.key === "Tab"/);
  assert.match(script, /event\.shiftKey/);
  assert.match(script, /event\.preventDefault\(\)/);
  assert.match(script, /wechatCopy\.focus\(\)/);
  assert.match(script, /if \(returnFocus\) wechatTrigger\.focus\(\)/);
});

test("WeChat copy checks clipboard availability before writing", () => {
  assert.match(script, /typeof navigator\.clipboard\?\.writeText !== "function"/);
  assert.match(script, /wechatCopy\.textContent = "请手动复制";\s*return;/);
  assert.match(script, /await navigator\.clipboard\.writeText\(wechatId\)/);
});

test("motion is capability-gated and has a complete reduced-motion fallback", () => {
  assert.match(script, /const reduceMotionQuery = window\.matchMedia\("\(prefers-reduced-motion: reduce\)"\)/);
  assert.match(script, /function syncMotionPreferences\(\)/);
  assert.match(script, /if \(reduceMotionQuery\.matches\) return;/);
  assert.match(script, /window\.matchMedia\("\(hover: hover\) and \(pointer: fine\)"\)/);
  assert.match(styles, /@media \(prefers-reduced-motion: reduce\)[\s\S]*scroll-behavior:\s*auto/);
  assert.match(styles, /@media \(prefers-reduced-motion: reduce\)[\s\S]*animation:\s*none/);
});


test("homepage uses system cursors while preserving the night sea hero", () => {
  assert.match(html, /data-reading-home/);
  assert.doesNotMatch(html, /data-moon-scale-shoal|cursor-shoal\.(?:css|js)/);
  assert.doesNotMatch(homepageStyles, /cursor:\s*(?:url|none)/);
  assert.match(html, /id="origin-title"[\s\S]*?Still,/);
  assert.match(html, /name="theme-color" content="#07101c"/);
});

test("homepage preserves selectable text without a cursor runtime", () => {
  assert.doesNotMatch(html, /cursor-shoal\.js/);
  assert.doesNotMatch(homepageScript, /orbitSelecting|moon-scale-cursor|moon-scale-trail/);
  assert.doesNotMatch(homepageStyles, /user-select:\s*none/);
  assert.match(html, /id="hero-search-input"[^>]*type="search"/);
});

test("reduced motion preserves system cursors and existing homepage motion fallback", () => {
  assert.doesNotMatch(html, /cursor-shoal\.(?:css|js)/);
  assert.doesNotMatch(homepageStyles, /moon-scale-(?:cold-silver|warm-gold)\.svg/);
  assert.match(homepageStyles, /prefers-reduced-motion: reduce[\s\S]*scroll-behavior:\s*auto/);
});

test("system cursor assets stay off timeline, stage, and published reading pages", async () => {
  const deepPages = await Promise.all([
    "../learning/pytorch/index.html",
    "../learning/pytorch/stage-1/index.html",
    "../learning/pytorch/notes/overview/pytorch-暑期详细学习计划.html",
  ].map((path) => readFile(new URL(path, import.meta.url), "utf8")));
  for (const deepPage of deepPages) {
    assert.doesNotMatch(deepPage, /data-moon-scale-shoal="true"|cursor-shoal\.(?:css|js)/);
  }
});

test("homepage stops loading custom cursors and retains all three archive destinations", () => {
  assert.doesNotMatch(html, /cursor-shoal\.(?:css|js)|data-moon-scale-shoal/);
  assert.match(html, /data-reading-theme-toggle/);
  for (const entry of ["learning", "living", "research"]) {
    assert.match(html, new RegExp('href="./' + entry + '/"'));
  }
});

test("glass lift and tilt start neutral and respect pointer and motion preferences", () => {
  const pointerTransform = styles.match(/html\[data-pointer-glass="true"\]\s+:is\(\.pointer-glass,\s*\.archive-card\)\s*\{[^}]*\}/)?.[0] ?? "";
  const finePointerHover = styles.match(/@media \(hover:\s*hover\) and \(pointer:\s*fine\)\s*\{[\s\S]*?\n\}/)?.[0] ?? "";

  assert.match(styles, /:is\(\.pointer-glass, \.archive-card\)\s*\{[^}]*--tilt-x:\s*0deg;[^}]*--tilt-y:\s*0deg;[^}]*--glass-lift:\s*0px/);
  assert.match(styles, /:is\(\.pointer-glass, \.archive-card\)::after\s*\{[^}]*pointer-events:\s*none;[^}]*var\(--pointer-x\) var\(--pointer-y\)/);
  assert.match(styles, /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.pointer-glass, \.archive-card,[^{]+\{ transform: none !important/);
  assert.match(pointerTransform, /translateY\(var\(--glass-lift\)\)/);
  assert.match(pointerTransform, /rotateX\(var\(--tilt-x\)\)/);
  assert.match(pointerTransform, /rotateY\(var\(--tilt-y\)\)/);
  assert.match(finePointerHover, /--glass-lift:\s*-5px/);
  assert.match(styles, /html\[data-motion="full"\]\[data-pointer-glass="true"\]\s+:is\(\.pointer-glass,\s*\.archive-card\):active\s*\{[^}]*--glass-lift:\s*1px/);
  assert.match(styles, /html\[data-motion="full"\]\s+:is\(\.education-entry,\s*\.social-links a,\s*\.social-links button\):active\s*\{[^}]*scale\(\.985\)/);
  assert.match(script, /--tilt-x", `\$\{\(0\.5 - y\) \* 4\}deg`/);
  assert.match(script, /--tilt-y", `\$\{\(x - 0\.5\) \* 4\}deg`/);
});

test("profile spans three readable sections and returns to normal flow on phones", () => {
  const biography = html.split('<section class="biography" id="identity" aria-labelledby="identity-title">')[1].split("</main>")[0];
  assert.deepEqual([...biography.matchAll(/<section class="story-section (\w+)"/g)].map(match => match[1]),
    ["identity", "archive", "connection"]);
  assert.match(styles, /\.biography\s*\{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*[\d.]+% minmax\(0,\s*1fr\)/);
  assert.match(styles, /\.bio-side\s*\{[^}]*position:\s*sticky;[^}]*top:\s*\d+px;[^}]*align-self:\s*start;[^}]*grid-row:\s*1 \/ 4/);
  assert.match(styles, /\.biography \.story-section\s*\{[^}]*grid-column:\s*2/);
  assert.match(phoneLayout, /\.biography\s*\{[^}]*display:\s*block/);
  assert.match(phoneLayout, /\.bio-side\s*\{[^}]*position:\s*static/);
  assert.doesNotMatch(styles, /--reveal-y|data-active-section[^\{]*\{[^}]*opacity:\s*0/);
});

test("scene-light pointer parallax is capped at twelve pixels and disabled with reduced motion", () => {
  const fullMotion = createMusicRuntime({ finePointer: true });
  vm.runInNewContext(script, { ...fullMotion, fetch: async () => ({ ok: false }), navigator: {} });
  fullMotion.document.dispatch("pointermove", {
    clientX: fullMotion.window.innerWidth,
    clientY: 0,
  });

  assert.equal(fullMotion.document.documentElement.style.getPropertyValue("--scene-light-offset-x"), "12px");
  assert.equal(fullMotion.document.documentElement.style.getPropertyValue("--scene-light-offset-y"), "-12px");

  const reduced = createMusicRuntime({ reducedMotion: true, finePointer: true });
  vm.runInNewContext(script, { ...reduced, fetch: async () => ({ ok: false }), navigator: {} });
  reduced.document.dispatch("pointermove", {
    clientX: reduced.window.innerWidth,
    clientY: 0,
  });

  assert.equal(reduced.document.documentElement.style.getPropertyValue("--scene-light-offset-x"), "");
  assert.equal(reduced.document.documentElement.style.getPropertyValue("--scene-light-offset-y"), "");
  const reducedMotion = styles.match(/@media \(prefers-reduced-motion: reduce\)\s*\{[\s\S]*?\n\}/)?.[0] ?? "";
  assert.match(reducedMotion, /\.page-backdrop::before, \.page-backdrop::after,[^{]+\{[^}]*transform:\s*none !important/);
  assert.match(reducedMotion, /\*, \*::before, \*::after\s*\{[^}]*transition:\s*none !important/);
});

test("navigation, idle state, and close controls remain keyboard reachable", () => {
  assert.match(script, /function setupSectionObserver\(\)/);
  assert.match(script, /document\.documentElement\.dataset\.activeSection/);
  assert.match(script, /window\.setTimeout\([\s\S]*20000/);
  assert.match(script, /event\.key === "Escape"/);
  assert.match(styles, /a:focus-visible, button:focus-visible, input:focus-visible\s*\{[^}]*outline:\s*\d+px solid/);
  assert.match(styles, /\.site-nav a:focus-visible\s*\{[^}]*color:/);
  assert.match(styles, /\.site-nav \[aria-current\]\s*\{[^}]*color:\s*var\(--accent\)/);
  assert.match(script, /link\.setAttribute\("aria-current", "page"\)/);
  assert.doesNotMatch(html, /class="section-rail"/);
});

test("active section changes the sky lighting and brightens the archive", () => {
  assert.match(html, /class="origin-scroll-cue"[^>]*href="#identity"/);
  const activeArchive = styles.match(/html\[data-active-section="archive"\]\s*\{[^}]*\}/)?.[0] ?? "";
  const backdrop = styles.match(/\.page-backdrop\s*\{[^}]*\}/)?.[0] ?? "";
  const mainLight = styles.match(/\.page-backdrop::before\s*\{[^}]*\}/)?.[0] ?? "";
  const scrollCue = styles.match(/\.origin-scroll-cue\s*\{[^}]*\}/)?.[0] ?? "";

  const sections = [...styles.matchAll(/html\[data-active-section="(\w+)"\]\s*\{[^}]*--main-light-x:\s*([^;]+);[^}]*--main-light-y:\s*([^;]+);/g)];
  assert.deepEqual(sections.map(match => match[1]).sort(), ["archive", "connection", "identity", "origin"]);
  assert.equal(new Set(sections.map(match => match.slice(2).join(","))).size, 4);
  assert.match(activeArchive, /--section-wash:\s*rgba\([^)]*\)/);
  assert.match(activeArchive, /--main-light-x:/);
  assert.match(activeArchive, /--backdrop-brightness:\s*1\.[1-9]/);
  assert.match(activeArchive, /--main-light-y:/);
  assert.match(backdrop, /filter:\s*brightness\(var\(--backdrop-brightness\)\)/);
  assert.match(backdrop, /background-color:\s*var\(--section-wash\)/);
  assert.match(mainLight, /var\(--main-light-x\)/);
  assert.match(mainLight, /var\(--main-light-y\)/);
  assert.match(scrollCue, /grid-area:\s*cue/);
  assert.doesNotMatch(scrollCue, /position:\s*absolute/);
});

test("track, playback, Dock progress, and lyric accent states are consumed by CSS", () => {
  assert.match(script, /style\.setProperty\("--track-accent", track\.accent\)/);
  assert.match(script, /dataset\.playing = String\(!profileAudio\.paused\)/);
  assert.match(script, /musicDock\.style\.setProperty\("--dock-progress", String\(progress\)\)/);
  assert.match(styles, /#music-dock::before\s*\{[^}]*var\(--dock-progress\)[^}]*var\(--track-accent\)/);
  assert.match(styles, /html\[data-playing="true"\]\s+#music-dock\s*\{[^}]*animation:\s*dock-breathe/);
  assert.match(styles, /\.page-backdrop::after\s*\{[^}]*var\(--track-accent\)[^}]*var\(--lyric-accent\)/);
  assert.match(styles, /\.page-backdrop::after\s*\{[^}]*transition:\s*background-color/);
  assert.match(styles, /html\[data-playing="true"\]\s+\.page-backdrop::after\s*\{[^}]*animation:\s*spectrum-breathe/);
});

test("tidal-island controls use accessible inline SVG icon boxes and softened track rows", () => {
  const controlIds = [
    "music-dock-play", "music-dock-expand", "music-close",
    "music-previous", "music-play", "music-next", "music-queue-toggle",
  ];
  const transport = html.match(/<div class="music-transport"[\s\S]*?<\/div>/)?.[0] ?? "";
  const iconControlRules = styles.match(/\.music-transport button,\s*#music-close\s*\{[^}]*\}/)?.[0] ?? "";
  const iconRules = styles.match(/\.music-control-icon\s*\{[^}]*\}/)?.[0] ?? "";
  const trackRules = styles.match(/\.music-track\s*\{[^}]*\}/)?.[0] ?? "";
  const activeTrackRules = styles.match(/\.music-track\[aria-current="true"\]\s*\{[^}]*\}/)?.[0] ?? "";

  for (const id of controlIds) {
    const button = html.match(new RegExp(`<button id="${id}"[\\s\\S]*?<\\/button>`))?.[0] ?? "";
    assert.match(button, /<svg[^>]*class="music-control-icon"[^>]*aria-hidden="true"/);
    assert.match(button, /<span class="sr-only">[^<]+<\/span>/);
    assert.doesNotMatch(styles, new RegExp(`#${id}(?:\\[[^\\]]+\\])?::(?:before|after)\\s*\\{[^}]*content:`));
  }
  assert.match(transport, /id="music-previous"/);
  assert.match(transport, /id="music-play"/);
  assert.match(transport, /id="music-next"/);
  assert.match(iconControlRules, /width:\s*38px/);
  assert.match(iconControlRules, /height:\s*38px/);
  assert.match(iconControlRules, /border-radius:\s*50%/);
  assert.match(iconControlRules, /display:\s*grid/);
  assert.match(iconControlRules, /place-items:\s*center/);
  assert.match(iconRules, /display:\s*block/);
  assert.match(iconRules, /width:\s*24px/);
  assert.match(iconRules, /height:\s*24px/);
  assert.match(styles, /\.icon-play\s*\{[^}]*transform:\s*translateX\(1px\)/);
  assert.match(trackRules, /border:\s*0/);
  assert.match(trackRules, /border-radius:\s*12px/);
  assert.match(trackRules, /background:\s*rgba\(255,\s*255,\s*255,\s*\.04\)/);
  assert.match(activeTrackRules, /box-shadow:\s*inset 2px 0 var\(--accent\)/);
});

test("tidal-island panel exposes timing and a collapsed bounded queue", () => {
  const panel = html.match(/<section id="music-panel"[\s\S]*?<\/section>/)?.[0] ?? "";
  const queue = panel.match(/<div id="music-track-list"[^>]*>/)?.[0] ?? "";
  const queueRules = styles.match(/#music-track-list\s*\{[^}]*\}/)?.[0] ?? "";

  assert.match(panel, /class="music-cover-orbit"[\s\S]*id="music-cover"/);
  assert.match(panel, /class="music-panel-mood"[\s\S]*class="music-track-title"[\s\S]*class="music-track-artist"/);
  assert.match(panel, /class="music-lyrics"[\s\S]*id="previous-lyric"[\s\S]*id="current-lyric"[\s\S]*id="next-lyric"/);
  assert.match(panel, /class="music-timing"[\s\S]*id="music-elapsed"[\s\S]*id="music-duration"/);
  assert.match(panel, /id="music-queue-toggle"[^>]*aria-controls="music-track-list"[^>]*aria-expanded="false"/);
  assert.match(queue, /\shidden(?:\s|>)/);
  assert.match(queueRules, /max-height:\s*132px/);
  assert.match(queueRules, /overflow-y:\s*auto/);
  assert.match(styles, /#music-panel\.is-queue-open\s+#music-track-list/);
});

test("tidal-island collapsed queue exposes a visible nine-track label without growing the panel", () => {
  const panel = html.match(/<section id="music-panel"[\s\S]*?<\/section>/)?.[0] ?? "";
  const toggle = panel.match(/<button id="music-queue-toggle"[\s\S]*?<\/button>/)?.[0] ?? "";
  const toggleRules = styles.match(/#music-queue-toggle\s*\{[^}]*\}/)?.[0] ?? "";
  const panelRules = styles.match(/#music-panel\s*\{[^}]*\}/)?.[0] ?? "";

  assert.match(toggle, /aria-label="展开播放队列"/);
  assert.match(toggle, /<span class="music-queue-label" aria-hidden="true">QUEUE · 9 TRACKS<\/span>/);
  assert.match(toggleRules, /grid-template-columns:\s*24px auto/);
  assert.match(toggleRules, /width:\s*max-content/);
  assert.match(panelRules, /height:\s*min\(380px,\s*calc\(100dvh - 118px\)\)/);

  const runtime = createMusicRuntime();
  vm.runInNewContext(script, { ...runtime, fetch: async () => ({ ok: false }), navigator: {} });
  runtime.musicQueueToggle.dispatch("click");
  assert.equal(runtime.musicQueueToggle.getAttribute("aria-label"), "收起播放队列");
});

test("every tidal player SVG uses a centered twenty-four-pixel icon contract", () => {
  const icons = [...html.matchAll(/<svg class="music-control-icon"[^>]*>/g)].map((match) => match[0]);
  const iconRules = styles.match(/\.music-control-icon\s*\{[^}]*\}/)?.[0] ?? "";

  assert.equal(icons.length, 7);
  icons.forEach((icon) => assert.match(icon, /viewBox="0 0 24 24"/));
  assert.match(iconRules, /width:\s*24px/);
  assert.match(iconRules, /height:\s*24px/);
  assert.match(styles, /\.icon-play\s*\{[^}]*translateX\(1px\)/);
  assert.doesNotMatch(styles, /\.music-control-icon\s*\{[^}]*transform:/);
});

test("track and lyric changes drive short-lived motion states while reduced motion stays immediate", async () => {
  assert.match(script, /function triggerPlayerMotion\(element,\s*className\)/);
  const runtime = createMusicRuntime();
  vm.runInNewContext(script, {
    ...runtime,
    fetch: async () => ({ ok: true, text: async () => "[00:00.00]First\n[00:10.00]Second\n[00:20.00]Third" }),
    navigator: {},
  });
  await new Promise((resolve) => setImmediate(resolve));

  runtime.musicPanel.classList.remove("is-track-transitioning");
  runtime.musicLyrics.classList.remove("is-lyric-transitioning");
  runtime.musicNext.dispatch("click");
  assert.equal(runtime.musicPanel.classList.contains("is-track-transitioning"), true);
  assert.equal(runtime.document.documentElement.style.getPropertyValue("--previous-track-accent"), "#8fc5d6");
  assert.equal(runtime.document.documentElement.style.getPropertyValue("--track-accent"), "#e4bb83");
  assert.equal(runtime.musicTrackTitle.textContent, "稻香");
  assert.equal(runtime.musicTrackArtist.textContent, "周杰伦");
  runtime.runTimers(500);
  assert.equal(runtime.musicPanel.classList.contains("is-track-transitioning"), false);

  await new Promise((resolve) => setImmediate(resolve));
  runtime.musicLyrics.classList.remove("is-lyric-transitioning");
  runtime.audio.currentTime = 11;
  runtime.audio.dispatch("timeupdate");
  assert.equal(runtime.musicLyrics.classList.contains("is-lyric-transitioning"), true);
  assert.equal(runtime.currentLyric.textContent, "Second");
  runtime.runTimers(400);
  assert.equal(runtime.musicLyrics.classList.contains("is-lyric-transitioning"), false);

  const reduced = createMusicRuntime({ reducedMotion: true });
  vm.runInNewContext(script, {
    ...reduced,
    fetch: async () => ({ ok: true, text: async () => "[00:00.00]First\n[00:10.00]Second" }),
    navigator: {},
  });
  await new Promise((resolve) => setImmediate(resolve));
  reduced.musicNext.dispatch("click");
  reduced.audio.currentTime = 11;
  reduced.audio.dispatch("timeupdate");
  assert.equal(reduced.musicPanel.classList.contains("is-track-transitioning"), false);
  assert.equal(reduced.musicLyrics.classList.contains("is-lyric-transitioning"), false);
  assert.equal(reduced.musicTrackTitle.textContent, "稻香");
});

test("tidal-island desktop panel stays compact when lyric metadata is long", () => {
  const panelRules = styles.match(/#music-panel\s*\{[^}]*\}/)?.[0] ?? "";
  const lyricsRules = styles.match(/\.music-lyrics\s*\{[^}]*\}/)?.[0] ?? "";
  const lyricLineRules = styles.match(/\.music-lyrics button\s*\{[^}]*\}/)?.[0] ?? "";
  const compactHeight = panelRules.match(/(?:^|[;{])\s*height:\s*min\((\d+)px,\s*calc\(100dvh - 118px\)\)/);

  assert.ok(compactHeight, "desktop panel needs a viewport-safe explicit height");
  assert.ok(Number(compactHeight[1]) >= 340 && Number(compactHeight[1]) <= 380);
  assert.match(lyricsRules, /height:\s*82px/);
  assert.match(lyricsRules, /grid-template-rows:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(lyricLineRules, /overflow:\s*hidden/);
  assert.match(lyricLineRules, /text-overflow:\s*ellipsis/);
  assert.match(lyricLineRules, /white-space:\s*nowrap/);
});

test("tidal-island reduced motion explicitly disables every new player effect", () => {
  const reducedMotion = styles.match(/@media \(prefers-reduced-motion: reduce\)\s*\{[\s\S]*?\n\}/)?.[0] ?? "";
  const playerEffects = reducedMotion.match(/#music-panel,\s*#music-track-list,\s*\.music-cover-orbit,\s*#music-cover,\s*\.music-panel-mood,\s*\.music-lyrics,\s*\.music-lyrics button\s*\{[^}]*\}/)?.[0] ?? "";

  assert.match(playerEffects, /animation:\s*none !important/);
  assert.match(playerEffects, /transition:\s*none !important/);
});

test("tidal-island runtime updates time and gives an open queue Escape priority", () => {
  assert.match(script, /function setMusicQueueOpen\(expanded\)/);
  const runtime = createMusicRuntime();
  vm.runInNewContext(script, { ...runtime, fetch: async () => ({ ok: false }), navigator: {} });

  runtime.audio.currentTime = 65.8;
  runtime.audio.duration = 130;
  runtime.audio.dispatch("timeupdate");
  assert.equal(runtime.musicElapsed.textContent, "1:05");
  assert.equal(runtime.musicDuration.textContent, "2:10");

  runtime.musicDockExpand.dispatch("click");
  runtime.musicQueueToggle.dispatch("click");
  assert.equal(runtime.musicQueueToggle.getAttribute("aria-expanded"), "true");
  assert.equal(runtime.musicTrackList.hidden, false);

  runtime.document.dispatch("keydown", { key: "Escape" });
  assert.equal(runtime.musicQueueToggle.getAttribute("aria-expanded"), "false");
  assert.equal(runtime.musicTrackList.hidden, true);
  assert.equal(runtime.musicPanel.hidden, false);
  assert.equal(runtime.document.activeElement, runtime.musicQueueToggle);

  runtime.document.dispatch("keydown", { key: "Escape" });
  assert.equal(runtime.musicPanel.hidden, true);
  assert.equal(runtime.document.activeElement, runtime.musicDockExpand);
});

test("tidal-island nested SVG clicks inside the Dock or panel do not outside-close it", () => {
  const runtime = createMusicRuntime();
  vm.runInNewContext(script, { ...runtime, fetch: async () => ({ ok: false }), navigator: {} });
  runtime.musicDockExpand.dispatch("click");

  for (const surface of [runtime.musicDock, runtime.musicPanel]) {
    const svg = new runtime.musicPanel.constructor();
    const path = new runtime.musicPanel.constructor();
    svg.append(path);
    surface.append(svg);
    path.dispatchEvent({ type: "click", bubbles: true });
    assert.equal(runtime.musicPanel.hidden, false);
  }
});

test("the closed music panel remains visually hidden despite its flex layout", () => {
  assert.match(styles, /#music-panel\[hidden\]\s*\{\s*display:\s*none;\s*\}/);
});

test("idle only slows and weakens an existing ambient animation", () => {
  const root = styles.match(/:root\s*\{[^}]*\}/)?.[0] ?? "";
  const ambient = styles.match(/\.page-backdrop::before\s*\{[^}]*\}/)?.[0] ?? "";
  const idle = styles.match(/html\[data-idle="true"\]\s*\{[^}]*\}/)?.[0] ?? "";
  const baseDuration = Number(root.match(/--ambient-duration:\s*([\d.]+)s/)?.[1]);
  const idleDuration = Number(idle.match(/--ambient-duration:\s*([\d.]+)s/)?.[1]);
  const baseStrength = Number(root.match(/--ambient-strength:\s*([\d.]+)/)?.[1]);
  const idleStrength = Number(idle.match(/--ambient-strength:\s*([\d.]+)/)?.[1]);

  assert.match(ambient, /animation:\s*ambient-breathe var\(--ambient-duration\)/);
  assert.doesNotMatch(idle, /\banimation\s*:/);
  assert.ok(idleDuration > baseDuration, "idle ambient duration is slower than the ordinary state");
  assert.ok(idleStrength < baseStrength, "idle ambient strength is lower than the ordinary state");
  assert.match(styles, /@media \(prefers-reduced-motion: reduce\)[\s\S]*animation:\s*none !important/);
  assert.match(styles, /@media \(prefers-reduced-motion: reduce\)[\s\S]*transform:\s*none !important/);
});

test("identity presents an English profile and the original Chinese motto", () => {
  const identity = html.match(/<section[^>]+id="identity"[\s\S]*?<\/section>/)?.[0] ?? "";
  assert.match(identity, /<section class="story-section identity" lang="en"/);
  const sidebar = html.match(/<section class="biography" id="identity" aria-labelledby="identity-title">\s*<aside class="bio-side" lang="en">([\s\S]*?)<\/aside>/)?.[1] ?? "";
  assert.match(sidebar, /<p class="bio-role">AI student &amp; developer<\/p>/);
  assert.match(sidebar, /<p lang="zh-CN">靡不有初，鲜克有终<\/p>/);
  assert.match(sidebar, /href="https:\/\/github\.com\/snowstorm-121"/);
  assert.match(sidebar, /<figure class="profile-panel">[\s\S]*profile-coast-backview\.png" alt="[^"]+">\s*<figcaption>SNOWSTORM<\/figcaption>/);
  assert.match(identity, /01 \/ PROFILE<\/p>\s*<h2 id="identity-title">About me<\/h2>/);
  assert.match(identity, /<dt>Research<\/dt>\s*<dd>[^<]*language models[^<]*agents[^<]*reinforcement learning/i);
  assert.match(identity, /<dt>Life<\/dt>\s*<dd>[^<]*badminton[^<]*travel/i);
  assert.match(identity, /<h3 class="education-heading">Education<\/h3>/);
  const entries = [...identity.matchAll(/<article class="education-entry">([\s\S]*?)<\/article>/g)];
  assert.equal(entries.length, 2);
  assert.match(entries[0][1], /2022—2026[\s\S]*<strong>China University of Petroleum \(Beijing\)<\/strong>\s*<span>School of Artificial Intelligence<\/span>/);
  assert.match(entries[1][1], /2026—Present[\s\S]*<strong>Huazhong University of Science and Technology<\/strong>\s*<span>School of Artificial Intelligence and Automation<\/span>/);
});

test("a tall archive activates on crossing the reading line even below ten percent visibility", () => {
  const runtime = createMusicRuntime();
  let notify, options;
  class IntersectionObserver {
    constructor(callback, settings) { notify = callback; options = settings; }
    observe() {}
  }
  vm.runInNewContext(script, { ...runtime, IntersectionObserver, fetch: async () => ({ ok: false }), navigator: {} });
  assert.equal(options.threshold, 0);
  const contact = { id: "connection" };
  const profile = { id: "identity" };
  notify([{ target: profile, isIntersecting: true }]);
  assert.equal(runtime.document.documentElement.dataset.activeSection, "identity");
  notify([{ target: { id: "archive" }, isIntersecting: true, intersectionRatio: 0.04 }]);
  assert.equal(runtime.document.documentElement.dataset.activeSection, "archive");
  notify([{ target: contact, isIntersecting: true }]);
  assert.equal(runtime.document.documentElement.dataset.activeSection, "connection");
  notify([{ target: contact, isIntersecting: false }]);
  assert.equal(runtime.document.documentElement.dataset.activeSection, "archive");
});

const picks = html.match(/<section class="origin-picks" lang="en" aria-label="ToolTune experiment">([\s\S]*?)<\/section>/)?.[1] ?? "";

test("hero picks link to the LoRA note and ToolTune experiment", async () => {
  assert.match(picks, /<p class="eyebrow">ToolTune \/ Frozen test<\/p>/);
  assert.match(picks, /<div class="trial-plot" aria-hidden="true"><\/div>/);
  assert.match(picks, /<small>Strict decision match · 190 grouped cases<\/small>/);
  const links = [...picks.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)];
  assert.deepEqual(links.map(match => match.slice(1)), [
    ["./learning/datawhale/hugging-infra/task-02/", "LoRA notes ↗"],
    ["./research/tooltune/", "ToolTune ↗"],
  ]);
  for (const [, href] of links) await access(new URL("../" + href + "index.html", import.meta.url));
});

test("ToolTune switches views while preserving the paired case order", () => {
  const runtime = createMusicRuntime();
  const { document } = runtime;
  const plot = document.createElement("div");
  const result = document.createElement("p");
  result.innerHTML = picks.match(/<p class="trial-result" aria-live="polite">(.*?)<\/p>/)?.[1];
  const buttons = [...picks.matchAll(/<button type="button" aria-pressed="(true|false)">([^<]+)<\/button>/g)].map(([, pressed, label]) => {
    const button = document.createElement("button");
    button.textContent = label;
    button.setAttribute("aria-pressed", pressed);
    return button;
  });
  assert.deepEqual(buttons.map(button => button.textContent), ["Baseline", "LoRA", "Changes"]);
  const { querySelector, querySelectorAll } = document;
  document.querySelector = selector => ({ ".trial-plot": plot, ".trial-result": result }[selector] ?? querySelector(selector));
  document.querySelectorAll = selector => selector === ".trial-switch button" ? buttons : querySelectorAll(selector);
  vm.runInNewContext(script, { ...runtime, fetch: async () => ({ ok: false }), navigator: {} });

  function check(active, states, summary) {
    assert.equal(result.innerHTML, summary);
    buttons.forEach((button, index) => assert.equal(button.getAttribute("aria-pressed"), String(index === active)));
    assert.deepEqual(plot.children.map(cell => cell.dataset.state),
      [83, 17, 6, 84].flatMap((size, index) => Array(size).fill(states[index])));
  }
  const changes = () => check(2, ["hit", "gain", "loss", "miss"], '<span data-state="gain">17 improved</span> · <span data-state="loss">6 regressed</span>');
  changes();
  buttons[0].dispatch("click");
  check(0, ["hit", "miss", "hit", "miss"], '<span data-state="hit">89 / 190</span>');
  buttons[1].dispatch("click");
  check(1, ["hit", "hit", "miss", "miss"], '<span data-state="hit">100 / 190</span>');
  buttons[2].dispatch("click");
  changes();
});

test("descent pauses, resumes, resamples across the valley and converges without motion", () => {
  const runtime = createMusicRuntime();
  const { document } = runtime;
  const controls = ["descent-toggle", "resample", "descent-status", "descent-star"].map(id => {
    assert.ok(html.includes('id="' + id + '"'));
    return document.createElement("div");
  });
  const [toggle, sample, status, star] = controls;
  const lookup = document.querySelector;
  document.querySelector = selector => ({ "#descent-toggle": toggle, "#resample": sample,
    "#descent-status": status, "#descent-star": star }[selector] ?? lookup(selector));
  vm.runInNewContext(script, { ...runtime, fetch: async () => ({ ok: false }), navigator: {} });
  assert.equal(toggle.textContent, "暂停");
  const start = star.style.left;
  runtime.runAnimationFrame(0);
  runtime.runAnimationFrame(220);
  assert.notEqual(star.style.left, start);
  toggle.dispatch("click");
  assert.equal(runtime.animationFrameCount(), 0);
  toggle.dispatch("click");
  assert.equal(runtime.animationFrameCount(), 1);
  sample.dispatch("click");
  assert.equal(runtime.animationFrameCount(), 1);
  assert.ok(parseFloat(star.style.left) > 80);
  for (let i=0; i<120; i++) runtime.runAnimationFrame(i*200);
  assert.match(status.textContent, /0\.0000/);
  assert.equal(runtime.animationFrameCount(), 0);
  sample.dispatch("click");
  runtime.setMediaMatches("(prefers-reduced-motion: reduce)", true);
  assert.equal(runtime.animationFrameCount(), 0);
  sample.dispatch("click");
  assert.match(status.textContent, /0\.0000/);
  assert.equal(runtime.animationFrameCount(), 0);
});

test("sky motion and click feedback respect user preferences and leave controls interactive", () => {
  assert.match(styles, /@media \(prefers-reduced-motion: no-preference\)[\s\S]*sky-meteor/);
  assert.match(styles, /\.click-stars\s*\{[^}]*pointer-events: none/);
  assert.match(script, /pointerdown[^]*?reduceMotionQuery.matches[^]*?event.clientX[^]*?event.clientY/);
});

test("one descent clock drives four project diagrams and resets on sampling", () => {
  const runtime = createMusicRuntime();
  const { document } = runtime;
  const cards = Array.from({ length: 4 }, () => document.createElement("a"));
  const play = document.createElement("button");
  const sample = document.createElement("button");
  const { querySelector, querySelectorAll } = document;
  document.querySelector = s => ({ "#descent-toggle": play, "#resample": sample }[s] ?? querySelector(s));
  document.querySelectorAll = s => s === ".dispatches a" ? cards : querySelectorAll(s);
  vm.runInNewContext(script, { ...runtime, fetch: async () => ({ ok: false }), navigator: {} });
  const progress = () => cards.map(card => Number(card.style.getPropertyValue("--progress")));
  assert.equal(play.textContent, "暂停");
  runtime.runAnimationFrame(0);
  const seen = new Set();
  for (let t=100; t<=16000; t+=100) {
    runtime.runAnimationFrame(t);
    const active = cards.findIndex(card => card.classList.contains("is-current"));
    if (active >= 0) seen.add(active);
    if (t === 500) {
      const snapshot = progress();
      play.dispatch("click");
      runtime.runAnimationFrame(600);
      assert.deepEqual(progress(), snapshot);
      play.dispatch("click");
    }
  }
  assert.deepEqual([...seen], [0, 1, 2, 3]);
  assert.deepEqual(progress(), [1, 1, 1, 1]);
  sample.dispatch("click");
  assert.deepEqual(progress(), [0, 0, 0, 0]);
  runtime.setMediaMatches("(prefers-reduced-motion: reduce)", true);
  assert.deepEqual(progress(), [1, 1, 1, 1]);
});

test("the star crosses local rises on both slopes and reaches the minimum with the fourth project", () => {
  const runtime = createMusicRuntime();
  const { document } = runtime;
  const cards = Array.from({ length: 4 }, () => document.createElement("a"));
  const { querySelector, querySelectorAll } = document;
  const elements = new Map();
  document.querySelector = selector => {
    if (!elements.has(selector)) elements.set(selector, querySelector(selector));
    return elements.get(selector);
  };
  document.querySelectorAll = selector => selector === ".dispatches a" ? cards : querySelectorAll(selector);
  vm.runInNewContext(script, { ...runtime, fetch: async () => ({ ok: false }), navigator: {} });
  const star = document.querySelector("#descent-star");
  const status = document.querySelector("#descent-status");
  const trail = document.querySelector("#descent-trail");
  const play = document.querySelector("#descent-toggle");
  const steps = document.querySelector("#ridge-steps");
  const reveal = document.querySelector("#ridge-steps-window");
  const crystal = document.querySelector("#descent-crystal");
  const offset = () => parseFloat(star.style.left) - 50;
  const loss = () => Number(status.textContent.split("LOSS ")[1]);

  for (const side of [-1, 1]) {
    if (side === 1) document.querySelector("#resample").dispatch("click");
    const start = offset();
    assert.equal(Math.sign(start), side);
    const marks = [...steps.getAttribute("d").matchAll(/M([\d.]+) ([\d.]+)/g)];
    assert.ok(marks.length >= 30);
    marks.forEach(([, cx, cy], i) => {
      const x = (cx - 460) / 144;
      assert.equal(Math.sign(x), side);
      const surface = 144 - 22 * (x * x / 2 + .4 * (1 - Math.cos(9.6 * x)));
      assert.ok(Math.abs(cy - surface - (i % 2 ? 9 : 6)) < .1);
    });
    let previous = loss(), rising = false, climbs = 0;
    for (let t = 0; t <= 14000; t += 100) {
      if (t === 14000) {
        runtime.runAnimationFrame(13999);
        assert.ok(loss() > 0 && offset() !== 0 && cards[3].classList.contains("is-current"));
      }
      runtime.runAnimationFrame(t);
      const fraction = t / 14000;
      const progress = cards.map(card => Number(card.style.getPropertyValue("--progress")));
      assert.ok(Math.abs(progress.reduce((a, b) => a + b) / 4 - fraction) < .01);
      assert.ok(Math.abs(offset() / start - (1 - fraction)) < .03, `star at ${t}ms`);
      const [x, y] = trail.getAttribute("points").split(" ").slice(-2).map(Number);
      assert.ok(Math.abs(x / 920 * 100 - parseFloat(star.style.left)) < .01);
      assert.ok(Math.abs(y / 160 * 100 - parseFloat(star.style.top)) < .01);
      const left = Number(reveal.getAttribute("x"));
      const width = Number(reveal.getAttribute("width"));
      assert.ok(Math.abs((side > 0 ? left : left + width) - x) < .01);
      assert.equal(crystal.classList.contains("is-complete"), t === 14000);
      if (t < 14000) {
        assert.ok(loss() > 0 && y < 144 && progress[3] < 1);
        if (t > 0) assert.ok(cards[Math.floor(4 * fraction)].classList.contains("is-current"));
      }
      if (loss() > previous && !rising) climbs++;
      rising = loss() > previous;
      previous = loss();
    }
    assert.ok(climbs >= 2);
    assert.equal(star.style.left, "50%");
    assert.equal(star.style.top, "90%");
    assert.equal(loss(), 0);
    assert.equal(play.textContent, "重播");
    assert.equal(runtime.animationFrameCount(), 0);
  }
  play.dispatch("click");
  assert.ok(offset() > 0);
  assert.equal(crystal.classList.contains("is-complete"), false);
  assert.equal(Number(reveal.getAttribute("width")), 0);
  assert.equal(runtime.animationFrameCount(), 1);
});

test("irregular flakes scatter from the primary pointer and disappear after all animations settle", async () => {
  const runtime = createMusicRuntime();
  const { document } = runtime;
  const create = document.createElement;
  let finishFlake;
  const flight = new Promise(resolve => { finishFlake = resolve; });
  let subtree;
  document.createElement = tag => Object.assign(create(tag), {
    getAnimations(options) {
      subtree = options?.subtree;
      return [{ finished: flight }, { finished: Promise.reject(new Error("cancelled")) }];
    },
  });
  let seed = 42;
  const math = Object.create(Math);
  math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  vm.runInNewContext(script, { ...runtime, Math: math, fetch: async () => ({ ok: false }), navigator: {} });
  const press = options => runtime.window.dispatch("pointerdown", {
    button: 0, isPrimary: true, clientX: 123.5, clientY: 87, target: { closest: () => null }, ...options,
  });
  press({ button: 2 });
  press({ isPrimary: false });
  for (const input of ["input", "textarea", "select", "[contenteditable]"]) {
    press({ target: { closest: selector => selector.split(", ").includes(input) } });
  }
  runtime.setMediaMatches("(prefers-reduced-motion: reduce)", true);
  press({});
  assert.equal(document.body.children.length, 0);
  runtime.setMediaMatches("(prefers-reduced-motion: reduce)", false);
  press({ pointerType: "touch" });
  press({ pointerType: "mouse", clientX: 0, clientY: 0 });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(document.body.children.length, 2);
  assert.equal(subtree, true);
  const [spill, corner] = document.body.children;
  assert.equal(spill.className, "click-stars");
  assert.equal(spill.getAttribute("aria-hidden"), "true");
  assert.deepEqual([spill.style.left, spill.style.top], ["123.5px", "87px"]);
  assert.deepEqual([corner.style.left, corner.style.top], ["0px", "0px"]);
  assert.equal(spill.children.length, 144);
  const values = (key, burst = spill) => burst.children.map(flake => parseFloat(flake.style.getPropertyValue(key)));
  const angles = values("--angle");
  assert.equal(new Set(angles.map(angle => Math.floor((angle + 360) % 360 / 45))).size, 8);
  assert.notDeepEqual(angles, values("--angle", corner));
  const distances = values("--distance");
  assert.ok(Math.max(...distances) >= 160 && Math.min(...distances) < 20);
  assert.ok(distances.filter(distance => distance < 55).length > distances.length / 2);
  assert.ok(values("--size").every(size => size >= 1.5 && size <= 4));
  const delays = values("--delay");
  const first = angles.filter((_, i) => delays[i] === 0);
  assert.equal(first.length, 8);
  assert.ok(distances.every((distance, i) => delays[i] || (distance >= 130 && distance <= 190)));
  const durations = values("--duration");
  assert.ok(durations.every(ms => ms >= 1160 && ms <= 1740));
  assert.ok(Math.max(...durations) - Math.min(...durations) > 450);
  assert.ok(values("--fall").every(px => px >= 80 && px <= 125));
  assert.equal(new Set(first.map(angle => Math.floor(angle / 45))).size, 8);
  assert.ok(delays.every(delay => delay >= 0 && delay <= 150));
  assert.ok(new Set(delays.map(delay => Math.floor(delay / 10))).size >= 12);
  assert.ok(distances.every((distance, i) => delays[i] < 100 || distance < 55));
  assert.ok(values("--spin").some(spin => spin < 0) && values("--spin").some(spin => spin > 0));
  const drift = values("--drift");
  assert.ok(drift.some(px => px < 0) && drift.some(px => px > 0));
  const amplitudes = drift.map(Math.abs);
  assert.ok(amplitudes.every(px => px >= 16 && px <= 36));
  assert.ok(Math.max(...amplitudes) - Math.min(...amplitudes) > 12);
  const positions = ["123.5px", "0px"];
  for (let x = 3; x <= 12; x++) {
    press({ clientX: x });
    positions.push(`${x}px`);
    assert.deepEqual(document.body.children.map(group => group.style.left), positions.slice(-4));
  }
  finishFlake();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(document.body.children.length, 0);
});

test("descent beam reaches the active project via the gutter without intercepting links", () => {
  assert.match(html, /id="project-beam"[^>]*aria-hidden="true"/);
  assert.match(styles, /#project-beam\s*\{[^}]*pointer-events: none/);
  assert.match(styles, /\.dispatches \.is-current span[^}]*background-position:[^}]*var\(--progress\)/);
  assert.match(script, /new ResizeObserver\(/);
  assert.match(script, /beam\.setAttribute\("d",/);
});

test("small polygon flakes turn, slow down, drift down and fade in both themes", () => {
  assert.match(styles, /aurora-veil/);
  const spill = styles.slice(styles.indexOf(".click-stars { position: fixed"));
  assert.match(spill, /\[data-reading-theme="light"\] \.click-stars/);
  assert.doesNotMatch(spill, /\.click-stars::|radial-gradient|box-shadow|border-radius|stars-scatter|star-ring/);
  assert.ok(new Set(spill.match(/clip-path: polygon\([^)]+\)/g)).size >= 3);
  assert.match(spill, /animation: flake var\(--duration\) linear var\(--delay\) both/);
  assert.match(spill, /flake-sway var\(--duration\) ease-in-out var\(--delay\) both/);
  assert.match(spill, /17% \{ transform: translateY\(0\).*translateX\(var\(--distance\)\).*scale\(1\)/);
  assert.match(spill, /59% \{ transform: translateY\(calc\(var\(--fall\) \* \.5\)\).*scale\(1\); opacity: \.9/);
  assert.match(spill, /to \{ transform: translateY\(var\(--fall\)\).*rotate\(var\(--spin\)\).*opacity: 0/);
  assert.match(spill, /@keyframes flake-sway[^]*17% .*translate: 0[^]*38% .*translate: var\(--drift\)[^]*69% .*translate: calc\(var\(--drift\) \* -[^]*to .*translate: var\(--drift\)/);
});

test("the active diagram follows the project and respects reduced motion on entry", () => {
  assert.match(html, /id="stage-diagram"/);
  assert.match(html, /<canvas id="swarm"/);
  assert.match(styles, /#swarm[^}]+pointer-events: none/);
  const runtime = createMusicRuntime({ reducedMotion: true });
  const {document} = runtime;
  const button = document.createElement("button");
  const query = document.querySelector;
  document.querySelector = s => s === "#descent-toggle" ? button : query(s);
  vm.runInNewContext(script, { ...runtime, fetch: async () => ({ ok: false }), navigator: {} });
  assert.equal(runtime.animationFrameCount(), 0);
  assert.equal(button.textContent, "继续");
});

function swarmScene(matches = false, dots = null) {
  const listeners = {}, positions = [];
  const addEventListener = (type, fn) => { listeners[type] = fn; };
  const ctx = {
    clearRect() { positions.length = 0; if (dots) dots.length = 0; },
    translate(x, y) { if (y) positions.push([x, y]); },
    save() {}, restore() {}, rotate() {}, scale() {}, setTransform() {}, fillRect(x, y, size) {
      if (dots && positions.length === 1 && size < 10) dots.push({ x, y, color: this.fillStyle, alpha: this.globalAlpha });
    },
    createRadialGradient: () => ({ addColorStop() {} }),
  };
  const canvas = { clientWidth: 1200, clientHeight: 800, getContext: () => ctx,
    getBoundingClientRect: () => ({ left: 20, top: 40 }) };
  let next;
  vm.runInNewContext(script.slice(script.indexOf("function setupSwarm()"), script.indexOf("setupSwarm();") + "setupSwarm();".length), {
    window: { addEventListener }, reduceMotionQuery: { matches, addEventListener },
    document: { addEventListener, querySelector: () => canvas, createElementNS: () => ({
      setAttribute() {}, getTotalLength: () => 500, getPointAtLength: x => ({ x, y: 0 }),
    }) },
    devicePixelRatio: 1, performance: { now: () => 0 },
    requestAnimationFrame(fn) { assert.ok(!next); next = fn; }, cancelAnimationFrame() { next = null; },
  });
  return { positions, listeners, step(time) { const draw = next; next = null; draw(time); }, pending: () => !!next };
}

test("the jellyfish pulses across the turn without the whale wake", () => {
  const dots = [];
  const scene = swarmScene(false, dots);
  const whaleCount = dots.length;
  const span = axis => Math.max(...dots.map(p => p[axis])) - Math.min(...dots.map(p => p[axis]));
  const heights = [];
  for (let t = 100; t <= 14000; t += 100) {
    scene.step(t);
    if (t === 7500) assert.ok(span("x") > 220, "particles disperse through the turn");
    if (t >= 10000) {
      heights.push(span("y"));
      assert.ok(dots.every(p => p.alpha <= 1), "pulse opacity stays in the canvas range");
    }
  }
  assert.equal(scene.positions.length, 10);
  assert.equal(dots.length, whaleCount - 260);
  assert.ok(Math.min(...heights) > 140 && Math.max(...heights) - Math.min(...heights) > 40);
  assert.ok(new Set(dots.map(p => p.color)).size >= 5);
});

test("shoal veers away from a local touch and rejoins its course on the same swarm frame", () => {
  const free = swarmScene(), touched = swarmScene();
  assert.ok(free.positions.length >= 4, "several fish accompany the whale");
  const [x, y] = free.positions[1];
  touched.listeners.pointerdown({ clientX: x + 45, clientY: y + 20, pointerType: "touch" });
  for (let t = 40; t <= 2000; t += 40) {
    free.step(t);
    touched.step(t);
    if (t === 160) {
      assert.ok(touched.positions[1][1] > free.positions[1][1] + 5);
      assert.ok(touched.positions[2][1] < free.positions[2][1] - 5);
      assert.deepEqual(touched.positions[0], free.positions[0]);
    }
  }
  assert.ok(Math.abs(touched.positions[1][1] - free.positions[1][1]) < 1);
  const still = swarmScene(true);
  assert.equal(still.pending(), false);
  const before = still.positions.slice();
  still.listeners.pointermove?.({ clientX: x, clientY: y });
  assert.deepEqual(still.positions, before);
  assert.equal(still.pending(), false);
});

test("swarm stops before drawing when the motion preference changes between frames", () => {
  const tick = script.match(/function tick\(now\) \{([\s\S]*?)\n  \}/)[1];
  const query = { matches: true };
  const context = { reduceMotionQuery: query, document: { hidden: false }, syncMotionPreferences() {} };
  vm.runInNewContext(`(function tick(now) {${tick}})(100)`, context);
  query.matches = false;
  context.document.hidden = true;
  vm.runInNewContext(`(function tick(now) {${tick}})(100)`, context);
});

test("ridge flags seek and pause, track playback and remain selectable with reduced motion", () => {
  const runtime = createMusicRuntime();
  const { document } = runtime;
  const cards = Array.from({ length: 4 }, () => document.createElement("a"));
  const stops = cards.map(() => document.createElement("button"));
  const play = document.createElement("button");
  const sample = document.createElement("button");
  const crystal = document.createElement("svg");
  const reveal = document.createElement("rect");
  const { querySelector, querySelectorAll } = document;
  document.querySelector = s => ({ "#descent-toggle": play, "#resample": sample,
    "#descent-crystal": crystal, "#ridge-steps-window": reveal }[s] ?? querySelector(s));
  document.querySelectorAll = s => ({ ".dispatches a": cards, "[data-ridge-stop]": stops }[s] ?? querySelectorAll(s));
  vm.runInNewContext(script, { ...runtime, fetch: async () => ({ ok: false }), navigator: {} });
  const pressed = () => stops.map(stop => stop.getAttribute("aria-pressed"));
  const lit = () => stops.map(stop => stop.classList.contains("is-lit"));
  function checkAnchors(start) {
    stops.forEach((stop, i) => {
      const x = start * (1 - i / 4);
      const loss = x * x / 2 + .4 * (1 - Math.cos(9.6 * x));
      assert.ok(Math.abs(parseFloat(stop.style.left) - (460 + 144 * x) / 9.2) < .001);
      assert.ok(Math.abs(parseFloat(stop.style.top) - (144 - 22 * loss) / 1.6) < .001);
    });
  }
  checkAnchors(-2.85);
  assert.deepEqual(lit(), [false, false, false, false]);
  stops[1].dispatch("click");
  assert.equal(runtime.animationFrameCount(), 0);
  assert.equal(play.textContent, "继续");
  assert.equal(Number(cards[1].style.getPropertyValue("--progress")), .5);
  assert.deepEqual(pressed(), ["false", "true", "false", "false"]);
  assert.deepEqual(lit(), [true, true, false, false]);
  play.dispatch("click");
  for (let t = 0; t <= 2000; t += 250) runtime.runAnimationFrame(t);
  assert.deepEqual(pressed(), ["false", "false", "true", "false"]);
  runtime.setMediaMatches("(prefers-reduced-motion: reduce)", true);
  assert.deepEqual(lit(), [true, true, true, true]);
  runtime.setMediaMatches("(prefers-reduced-motion: reduce)", false);
  sample.dispatch("click");
  const start = (parseFloat(stops[0].style.left) * 9.2 - 460) / 144;
  assert.ok(start >= 2.7 && start <= 3);
  checkAnchors(start);
  assert.deepEqual(lit(), [false, false, false, false]);
  runtime.setMediaMatches("(prefers-reduced-motion: reduce)", true);
  assert.ok(crystal.classList.contains("is-complete"));
  stops[3].dispatch("click");
  assert.equal(crystal.classList.contains("is-complete"), false);
  assert.ok(Math.abs(Number(reveal.getAttribute("width")) - start * 144 * .875) < .01);
  assert.equal(runtime.animationFrameCount(), 0);
  assert.equal(Number(cards[3].style.getPropertyValue("--progress")), .5);
  assert.deepEqual(pressed(), ["false", "false", "false", "true"]);
  assert.deepEqual([...html.matchAll(/<button [^>]*data-ridge-stop="(\d)"/g)].map(m => m[1]), ["0", "1", "2", "3"]);
});

test("ridge cloth flutters out of phase and only the current flag flashes with motion enabled", () => {
  const motion = styles.match(/@media \(prefers-reduced-motion: no-preference\)\s*\{[\s\S]*?\n\}/g).join("\n");
  assert.match(motion, /\.ridge-stops span\s*\{[^}]*transform-origin: left[^}]*animation: flutter [^;]*infinite/);
  assert.match(motion, /\.ridge-stops \.reverse span\s*\{[^}]*transform-origin: right/);
  assert.equal(new Set([...motion.matchAll(/\[data-ridge-stop="\d"\] span \{ animation-delay: (-[\d.]+s)/g)].map(m => m[1])).size, 3);
  assert.match(motion, /@keyframes flutter\s*\{[\s\S]*?skewY\([^;]+\);\s*background-position:/);
  assert.match(motion, /\[aria-pressed="true"\] \{ animation: flag-glow \.85s ease-out; \}/);
  assert.match(motion, /\[aria-pressed="true"\] span::after\s*\{[^}]*animation: flag-sweep \.85s ease-out;/);
});

test("flag glow keeps both shadows in order for continuous interpolation", () => {
  const glow = styles.match(/@keyframes flag-glow\s*\{[^}]+/)?.[0] ?? "";
  assert.match(glow, /filter:\s*drop-shadow\([^)]+\)\s+drop-shadow\([^;]+\)\s+brightness\(/);
});

test("narrow plots leave room above the fluttering ridge flags", () => {
  const narrow = styles.match(/@media \(max-width: 900px\)\s*\{[\s\S]*?\n\}/)?.[0] ?? "";
  assert.match(narrow, /#descent-project\s*\{[^}]*top: 12%/);
  assert.match(narrow, /#stage-diagram\s*\{[^}]*top: 29%/);
});

test("ridge flags belong to the plot and only the mountain fades at the edges", () => {
  const plot = html.split('id="descent-plot">')[1].split("\n          </div>")[0];
  assert.equal(plot.match(/data-ridge-stop=/g).length, 4);
  assert.match(plot, /<g mask="url\(#ridge-fade\)">[\s\S]*id="descent-curve"\s*\/>\s*<\/g>\s*<polyline id="descent-trail"/);
});

test("paused flags restore the current beam and reveal an obscured plot", () => {
  const runtime = createMusicRuntime();
  const { document, window } = runtime;
  const cards = [0, 1, 2, 3].map(i => {
    const card = document.createElement("a");
    card.getBoundingClientRect = () => ({ left: 100 * i, top: 500 });
    return card;
  });
  const stops = cards.map(() => document.createElement("button"));
  const plot = document.createElement("div"), beam = document.createElement("path");
  const header = document.createElement("header");
  let top = 150;
  plot.getBoundingClientRect = () => ({ left: 0, top, width: 600, height: 160 });
  header.getBoundingClientRect = () => ({ bottom: 80 });
  const scrolls = [];
  window.scrollBy = options => scrolls.push(options.top);
  const { querySelector, querySelectorAll } = document;
  document.querySelector = s => ({ "#descent-plot": plot, "#beam-path": beam, ".site-header": header }[s] ?? querySelector(s));
  document.querySelectorAll = s => ({ ".dispatches a": cards, "[data-ridge-stop]": stops }[s] ?? querySelectorAll(s));
  vm.runInNewContext(script, { ...runtime, fetch: async () => ({ ok: false }), navigator: {},
    ResizeObserver: class { observe() {} }, getComputedStyle: element => element.style });
  stops[1].dispatch("click");
  assert.deepEqual(scrolls, []);
  assert.match(beam.getAttribute("d"), / 100 350$/);
  runtime.setMediaMatches("(prefers-reduced-motion: reduce)", true);
  assert.equal(beam.getAttribute("d"), null);
  top = 45;
  stops[3].dispatch("click");
  assert.deepEqual(scrolls, [-43]);
  assert.equal(beam.getAttribute("d"), null);
  runtime.setMediaMatches("(prefers-reduced-motion: reduce)", false);
  assert.match(beam.getAttribute("d"), / 300 455$/);
  assert.equal(runtime.animationFrameCount(), 0);
});

test("ridge wind and six crystal branches respect motion preferences", () => {
  for (const id of ["ridge-wind", "ridge-steps", "descent-crystal"]) {
    assert.ok(html.includes(`id="${id}" aria-hidden="true"`));
  }
  assert.equal(html.match(/href="#crystal-branch"/g)?.length, 5);
  const motion = styles.match(/@media \(prefers-reduced-motion: no-preference\)\s*\{[\s\S]*?\n\}/g).join("\n");
  assert.match(motion, /#ridge-wind path[^}]*animation:/);
  assert.match(motion, /#descent-crystal.is-complete[^}]*animation:/);
});

test("Life court alternates racket contacts, cycles shots, and resets in either motion mode", () => {
  const life = html.split("<dt>Life</dt>")[1].split('<h3 class="education-heading">')[0];
  assert.match(life, /<button type="button" class="badminton-court"[\s\S]*Play a shot/);
  const choices = ["Clear", "Drop", "Smash"].map(name => `[data-shot="${name}"]`);
  for (const selector of choices) assert.ok(life.includes(`<button type="button" ${selector.slice(1, -1)}`));
  assert.match(life, /<button type="button" class="rally-reset"/);
  for (const reducedMotion of [false, true]) {
    const runtime = createMusicRuntime({ reducedMotion });
    const { document } = runtime;
    const controls = new Map([".badminton-court", ".rally-count", ".rally-reset", ...choices]
      .map(s => [s, document.createElement("button")]));
    const court = controls.get(".badminton-court");
    const { querySelector } = document;
    document.querySelector = s => controls.get(s) ?? querySelector(s);
    const animations = [];
    for (const s of [
      ".shot-name", ".shot-path", ".shuttle", ".landing", ".racket-left", ".racket-right",
      ".lift", ".strike", ".catch-ring", ".speed-lines", ".clear-arc", ".drop-ripple",
    ]) {
      assert.ok(life.includes(`class="${s.slice(1)}"`));
      const element = document.createElement("g");
      court.queryElements.set(s, element);
      element.animate = (frames, { duration, delay = 0 }) => {
        const animation = { s, frames, duration, delay, cancel() { this.cancelled = true; } };
        animations.push(animation);
        return animation;
      };
    }
    const context = { ...runtime, fetch: async () => ({ ok: false }), navigator: {} };
    vm.runInNewContext(script, context);
    const path = () => court.querySelector(".shot-path").getAttribute("d");
    const initial = path();
    const count = () => controls.get(".rally-count").textContent;
    const sequence = [["Clear", 262], ["Drop", 129], ["Smash", 238], ["Clear", 58], ["Smash", 238]];
    let last;
    for (const [i, [name, target]] of sequence.entries()) {
      if (i) (i === 4 ? controls.get(choices[2]) : court).dispatch("click");
      assert.equal(count(), `Rally ${i}`);
      assert.equal(court.querySelector(".shot-name").textContent, name);
      assert.ok(court.querySelector(".shuttle").style.offsetPath.includes(path()));
      if (last) {
        const [sx, sy] = last;
        const smash = name === "Smash";
        const hitY = smash ? 16 : sy;
        assert.ok(path().startsWith(`M${sx} ${hitY}C`));
        const live = animations.filter(a => !a.cancelled);
        if (reducedMotion) assert.equal(live.length, 0);
        else {
          const active = selector => live.find(a => a.s === selector);
          const flight = active(".shuttle");
          assert.ok(active(".strike"), "missing impact flash");
          assert.equal(active(".strike").delay, flight.delay);
          assert.equal(active(".catch-ring").delay, flight.delay + flight.duration);
          assert.ok(active({ Clear: ".clear-arc", Drop: ".drop-ripple", Smash: ".speed-lines" }[name]));
          const swing = active(i % 2 ? ".racket-right" : ".racket-left");
          assert.ok(swing.frames[2].transform.startsWith(`translate(${sx}px, ${hitY}px)`));
          const swingX = frame => parseFloat(swing.frames[frame].transform.slice("translate(".length));
          const direction = Math.sign(target - sx);
          assert.equal(Math.sign(sx - swingX(1)), direction, "backswing should start behind contact");
          assert.equal(Math.sign(swingX(3) - sx), direction, "follow-through should track the shuttle");
          assert.equal(live.length, smash ? 7 : 6);
          if (smash) {
            assert.ok(flight.delay > 0 && flight.delay <= 100);
            assert.equal(active(".lift").duration, flight.delay);
            assert.equal(active(".lift").frames.transform[0], `translateY(${sy - hitY}px)`);
          }
        }
      }
      const [x, y] = path().split(" ").slice(-2).map(Number);
      assert.equal(x, target);
      assert.equal(x, Number(court.querySelector(".landing").getAttribute("cx")));
      assert.ok(y < 59);
      const racket = court.querySelector(i % 2 ? ".racket-left" : ".racket-right");
      assert.ok(racket.style.transform.startsWith(`translate(${x}px, ${y}px)`));
      last = [x, y];
    }
    assert.deepEqual(animations.filter(a => a.s === ".shuttle").map(a => a.duration),
      reducedMotion ? [] : [820, 175, 1250, 175]);
    if (!reducedMotion) {
      assert.equal(animations.filter(a => !a.cancelled).length, 7);
      runtime.setMediaMatches("(prefers-reduced-motion: reduce)", true);
      assert.ok(animations.every(a => a.cancelled));
      runtime.setMediaMatches("(prefers-reduced-motion: reduce)", false);
      controls.get(choices[0]).dispatch("click");
      assert.equal(animations.filter(a => !a.cancelled).length, 6);
      // A swarm frame can observe reduced motion before the change event arrives.
      runtime.window.matchMedia("(prefers-reduced-motion: reduce)").matches = true;
      context.syncMotionPreferences();
      assert.equal(document.documentElement.dataset.motion, "reduced");
      assert.ok(animations.every(a => a.cancelled));
      runtime.setMediaMatches("(prefers-reduced-motion: reduce)", false);
      court.dispatch("click");
    }
    controls.get(".rally-reset").dispatch("click");
    assert.ok(animations.every(a => a.cancelled));
    assert.equal(path(), initial);
    assert.equal(count(), "Rally 0");
  }
});

test("coastal postcard keeps the local stamp across scenes and exports the current art", async () => {
  assert.ok(html.indexOf('id="postcard"') > html.indexOf('class="social-links"'));
  assert.ok(html.indexOf('id="postcard"') < html.indexOf('class="visitor-counter"'));
  assert.match(html, /data-scene="dusk" aria-pressed="true"/);
  assert.match(html, /id="postcard-mark" opacity="0"/);
  const runtime = createMusicRuntime();
  const { document } = runtime;
  const { querySelector, querySelectorAll, createElement } = document;
  const nodes = new Map();
  const get = document.querySelector = selector => {
    if (!nodes.has(selector)) nodes.set(selector, querySelector(selector));
    return nodes.get(selector);
  };
  const scenes = ["dawn", "dusk", "night"].map(scene => {
    const button = get(scene);
    button.dataset.scene = scene;
    return button;
  });
  const contacts = ["GitHub", "Email", "WeChat", "QQ", "YouTube", "X"].map(stamp => {
    const contact = get(stamp);
    contact.dataset.stamp = stamp;
    contact.querySelectorAll = () => Array(stamp === "QQ" ? 4 : 1).fill(get("path"));
    return contact;
  });
  const icon = get("#postcard-icon");
  icon.replaceChildren = (...paths) => { icon.children = paths; };
  document.querySelectorAll = selector => ({
    "[data-scene]": scenes, ".social-links [data-stamp]": contacts,
  }[selector] ?? querySelectorAll(selector));
  const downloads = [], released = [], snapshots = [];
  const canvas = { getContext: () => ({ drawImage() {} }), toDataURL: () => "data:image/png;base64,abc" };
  const link = { click() { downloads.push(this.href); } };
  document.createElement = tag => ({ canvas, a: link }[tag] ?? createElement(tag));
  const art = get("#postcard-art");
  const date = get("#postcard-date");
  const copy = get("copy");
  const frozen = get("frozen");
  art.cloneNode = deep => deep && copy;
  art.querySelectorAll = () => [get("beam")];
  copy.querySelectorAll = () => [frozen];
  const context = {
    ...runtime, fetch: async () => ({ ok: false }), navigator: {}, Blob,
    getComputedStyle: () => ({ transform: "matrix(1,0,0,1,3,0)", opacity: ".6", transformOrigin: "207px 188px" }),
    Date: class extends Date { constructor() { super(2026, 2, 4, 0, 5); } },
    Image: class { async decode() {} },
    URL: { createObjectURL: () => "blob:art", revokeObjectURL: url => released.push(url) },
    XMLSerializer: class { serializeToString(node) {
      assert.equal(node, copy);
      assert.equal(frozen.style.transform, "matrix(1,0,0,1,3,0)");
      assert.equal(frozen.style.opacity, ".6");
      assert.equal(frozen.style.transformOrigin, "207px 188px");
      snapshots.push(date.textContent);
      return "<svg/>";
    } },
  };
  vm.runInNewContext(script, context);
  const line = () => ["first", "second"].map(part => get("#postcard-line-" + part).textContent).join("/");
  const initial = line();
  assert.match(initial, /^.+\/.+。$/);
  assert.ok(html.match(/<svg id="postcard-art"[\s\S]*?<\/svg>/)[0].includes('id="postcard-line"'));
  const save = get("#postcard-save").listeners.get("click");
  await save();
  assert.equal(line(), initial);
  const stamp = get("#postcard-stamp");
  let presses = 0;
  get("#postcard-mark").animate = () => { presses++; };
  stamp.dispatch("click");
  stamp.dispatch("click");
  assert.equal(presses, 2);
  runtime.setMediaMatches("(prefers-reduced-motion: reduce)", true);
  stamp.dispatch("click");
  assert.equal(presses, 2);
  runtime.setMediaMatches("(prefers-reduced-motion: reduce)", false);
  const stamped = line();
  assert.notEqual(stamped, initial);
  const motion = get("#postcard-motion");
  motion.dispatch("click");
  assert.ok(art.classList.contains("is-paused"));
  motion.dispatch("click");
  assert.ok(!art.classList.contains("is-paused"));
  contacts[0].dispatch("mouseenter");
  assert.equal(get("#postcard-name").textContent, "GitHub");
  contacts[1].dispatch("focus");
  assert.equal(get("#postcard-name").textContent, "Email");
  contacts[3].dispatch("click");
  assert.equal(icon.children.length, 4);
  assert.equal(line(), stamped);
  get("#postcard-next").dispatch("click");
  assert.notEqual(line(), stamped);
  assert.deepEqual(contacts.filter(c => c.classList.contains("is-stamped")), [contacts[4]]);
  const dusk = art.style.getPropertyValue("--sky");
  scenes[2].dispatch("click");
  assert.notEqual(art.style.getPropertyValue("--sky"), dusk);
  assert.deepEqual(scenes.map(button => button.getAttribute("aria-pressed")), ["false", "false", "true"]);
  assert.equal(get("#postcard-name").textContent, "YouTube");
  assert.equal(get("#postcard-mark").getAttribute("opacity"), "1");
  await save();
  assert.deepEqual(snapshots, ["", "2026.03.04"]);
  assert.deepEqual(downloads, Array(2).fill("data:image/png;base64,abc"));
  assert.ok(canvas.width >= 1800);
  assert.equal(canvas.height, 1040);
  const flip = get("#postcard-flip");
  flip.dispatch("click");
  assert.equal(get("#postcard-front").inert, true);
  assert.equal(get("#postcard-editor").hidden, false);
  const message = get("#postcard-message");
  message.value = "海".repeat(17) + "\n山\n风\n月";
  message.dispatch("input");
  assert.equal(get("#postcard-save-both").disabled, true);
  assert.equal(get("#postcard-row-1").textContent, "海");
  message.value = "<a>&海\n明天";
  message.dispatch("input");
  assert.equal(get("#postcard-row-0").textContent, "<a>&海");
  assert.equal(get("#postcard-row-1").textContent, "明天");
  assert.equal(get("#postcard-save-both").disabled, false);
  assert.equal(get("#postcard-row-2").textContent, "");
  const signature = get("#postcard-signature");
  signature.value = "Snowstorm";
  signature.dispatch("input");
  assert.equal(get("#postcard-signed").textContent, signature.value);
  const ink = get("#postcard-ink");
  ink.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 100 });
  ink.setPointerCapture = id => assert.equal(id, 3);
  ink.dispatch("pointerdown", { pointerId: 3, clientX: 50, clientY: 50, button: 0 });
  ink.dispatch("pointermove", { pointerId: 3, clientX: 100, clientY: 60 });
  ink.dispatch("lostpointercapture", { pointerId: 3 });
  const path = get("#postcard-strokes");
  const drawing = path.getAttribute("d");
  assert.match(drawing, /^M.*L/);
  ink.dispatch("pointermove", { pointerId: 3, clientX: 55, clientY: 55 });
  assert.equal(path.getAttribute("d"), drawing);
  flip.dispatch("click");
  flip.dispatch("click");
  const layers = [];
  canvas.getContext = () => ({ drawImage: (_, x, y) => layers.push([x, y]) });
  const serialize = context.XMLSerializer.prototype.serializeToString;
  context.XMLSerializer.prototype.serializeToString = node => node === get("#postcard-back") ? "<svg/>" : serialize(node);
  await get("#postcard-save-both").listeners.get("click")();
  assert.deepEqual(layers, [[0, 0], [0, 1040]]);
  assert.equal(canvas.height, 2080);
  assert.equal(downloads.length, 3);
  get("#postcard-clear").dispatch("click");
  assert.equal(path.getAttribute("d"), "");
  context.Image = class { async decode() { throw Error(); } };
  await save();
  assert.match(get("#postcard-status").textContent, /could not/i);
  assert.deepEqual(released, Array(5).fill("blob:art"));

  const changeLine = get("#postcard-line-next");
  const round = new Set();
  for (let i = 5; i < 36; i++) {
    const previous = line();
    [changeLine, stamp, get("#postcard-next")][i % 3].dispatch("click");
    assert.notEqual(line(), previous);
    assert.ok(changeLine.getAttribute("aria-label").includes(line().replace("/", "")));
    if (i % 12 === 0) round.clear();
    round.add(line());
    if (i >= 12) assert.equal(round.size, i % 12 + 1);
  }
});

test("WeChat card resets copy feedback and closes on backdrop clicks", async () => {
  const runtime = createMusicRuntime();
  let copied;
  const navigator = { clipboard: { async writeText(value) { copied = value; } } };
  runtime.wechatPopover.queryElements.set("[data-wechat-id]", { textContent: "yan_yongyi" });
  vm.runInNewContext(script, { ...runtime, fetch: async () => ({ ok: false }), navigator });
  const copy = runtime.document.querySelector("#wechat-copy");
  runtime.musicPanel.hidden = false;
  runtime.wechatTrigger.dispatchEvent({ type: "click", bubbles: true });
  assert.equal(runtime.musicPanel.hidden, true);
  assert.equal(runtime.document.activeElement, copy);
  copy.dispatch("click");
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(copied, "yan_yongyi");
  assert.equal(copy.textContent, "已复制");
  runtime.document.dispatch("click", { target: runtime.wechatPopover });
  assert.equal(runtime.wechatPopover.hidden, true);
  runtime.wechatTrigger.dispatch("click");
  assert.equal(copy.textContent, "复制微信号");
  navigator.clipboard.writeText = async () => { throw new Error("denied"); };
  copy.dispatch("click");
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(copy.textContent, "请手动复制");
  runtime.document.dispatch("keydown", { key: "Escape" });
  runtime.wechatTrigger.dispatch("click");
  navigator.clipboard = undefined;
  copy.dispatch("click");
  assert.equal(copy.textContent, "请手动复制");
});

test("Escape dismisses WeChat before an expanded archive preview", () => {
  const runtime = createMusicRuntime();
  vm.runInNewContext(script, { ...runtime, fetch: async () => ({ ok: false }), navigator: {} });
  const [card] = runtime.archiveCards;
  card.querySelector(".archive-preview-toggle").dispatch("click");
  runtime.wechatTrigger.dispatch("click");
  runtime.document.dispatch("keydown", { key: "Escape" });
  assert.equal(runtime.wechatPopover.hidden, true);
  assert.equal(runtime.document.activeElement, runtime.wechatTrigger);
  assert.equal(card.classList.contains("is-expanded"), true);
});

test("WeChat card offers a selectable ID and search guidance", () => {
  const card = html.match(/<section id="wechat-popover"[\s\S]*?<\/section>/)?.[0] ?? "";
  assert.match(card, /微信[\s\S]*搜索/);
  assert.match(card, /data-wechat-id>yan_yongyi</);
  assert.match(styles, /\[data-wechat-id\]\s*\{[^}]*user-select:\s*all/);
});

test("WeChat dialog sits above click particles", () => {
  const dialog = styles.match(/#wechat-popover:not\(\[hidden\]\)\s*\{[^}]*z-index:\s*(\d+)/);
  const stars = styles.match(/\.click-stars\s*\{[^}]*z-index:\s*(\d+)/);
  assert.ok(Number(dialog[1]) > Number(stars[1]));
});

for (const outcome of ["resolve", "reject"]) {
  test("WeChat ignores a late clipboard " + outcome + " after reopening", async () => {
    const runtime = createMusicRuntime();
    let finish;
    const pending = new Promise((resolve, reject) => { finish = outcome === "resolve" ? resolve : reject; });
    const navigator = { clipboard: { writeText: () => pending } };
    runtime.wechatPopover.queryElements.set("[data-wechat-id]", { textContent: "yan_yongyi" });
    vm.runInNewContext(script, { ...runtime, fetch: async () => ({ ok: false }), navigator });
    const copy = runtime.document.querySelector("#wechat-copy");
    runtime.wechatTrigger.dispatch("click");
    copy.dispatch("click");
    runtime.document.querySelector("#wechat-close").dispatch("click");
    runtime.wechatTrigger.dispatch("click");
    finish();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(copy.textContent, "复制微信号");
  });
}

test("only a genuine native pause cancels automatic audio retry", () => {
  for (const reason of ["native", "stale", "error"]) {
    const runtime = createMusicRuntime();
    const { audio, document } = runtime;
    vm.runInNewContext(script, { ...runtime, navigator: {}, fetch: async () => ({ ok: false }) });
    document.querySelector("#music-play").dispatch("click");
    let retries = 0;
    audio.load = () => { retries++; audio.error = null; };
    if (reason === "error") audio.error = { code: 4 };
    if (reason === "stale") audio.dispatch("pause");
    else audio.pause();
    audio.error = { code: 4 };
    audio.dispatch("error");
    assert.equal(retries, reason === "native" ? 0 : 1, reason);
    assert.equal(audio.paused, reason === "native", reason);
  }
});

test("audio errors retry once, keep position and lyrics, then allow manual reload", async () => {
  const runtime = createMusicRuntime();
  const { audio, document, currentLyric } = runtime;
  let loads = 0;
  let lyrics = 0;
  audio.load = () => { loads++; audio.currentTime = 0; audio.error = null; };
  const fail = () => { audio.error = { code: 4 }; audio.dispatch("error"); };
  vm.runInNewContext(script, { ...runtime, navigator: {}, fetch: async url => {
    if (url.endsWith(".lrc")) lyrics++;
    return { ok: true, text: async () => "[00:00]First" };
  } });
  fail();
  assert.equal(audio.paused, true);
  assert.equal(loads, 1);
  const play = audio.play;
  let rejectPlay;
  audio.play = () => new Promise((_, reject) => { rejectPlay = reject; });
  document.querySelector("#music-play").dispatch("click");
  assert.equal(loads, 2);
  audio.play = play;
  audio.currentTime = 17;
  fail();
  rejectPlay(new Error("same failure"));
  await Promise.resolve();
  assert.equal(loads, 3);
  assert.equal(audio.currentTime, 17);
  assert.equal(audio.paused, false);
  fail();
  await new Promise(resolve => setImmediate(resolve));
  audio.dispatch("timeupdate");
  assert.equal(loads, 3);
  assert.equal(currentLyric.textContent, "播放失败，点击播放重试");
  assert.equal(audio.paused, true);
  document.querySelector("#music-dock-play").dispatch("click");
  assert.equal(loads, 4);
  assert.equal(audio.paused, false);
  assert.equal(currentLyric.textContent, "First");
  assert.equal(lyrics, 1);
});

test("late play rejection after pause or track change cannot disturb playback", async () => {
  for (const control of ["#music-play", "#music-next"]) {
    const runtime = createMusicRuntime();
    const { audio, document, currentLyric } = runtime;
    vm.runInNewContext(script, { ...runtime, navigator: {}, fetch: async () => ({ ok: false }) });
    const play = audio.play;
    let rejectPlay;
    audio.play = () => new Promise((_, reject) => { audio.paused = false; rejectPlay = reject; });
    document.querySelector("#music-play").dispatch("click");
    audio.play = play;
    document.querySelector(control).dispatch("click");
    await new Promise(resolve => setImmediate(resolve));
    rejectPlay(new Error("obsolete"));
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(audio.paused, control === "#music-play");
    assert.equal(currentLyric.textContent, "歌词暂不可用");
  }
});

function openDive() {
  const runtime = createMusicRuntime();
  const { document } = runtime;
  const { querySelector, querySelectorAll } = document;
  const nodes = new Map();
  const get = document.querySelector = selector => {
    if (!nodes.has(selector)) nodes.set(selector, querySelector(selector));
    return nodes.get(selector);
  };
  const stations = [...html.matchAll(/<button class="dive-station"([^>]+)>/g)].map(([, attrs]) => {
    const button = document.createElement("button");
    for (const [, key, value] of attrs.matchAll(/data-(\w+)="([^"]+)"/g)) button.dataset[key] = value;
    return button;
  });
  assert.equal(stations.length, 6);
  document.querySelectorAll = s => s === ".dive-station" ? stations : querySelectorAll(s);
  const dialog = get("#dive-dialog");
  dialog.showModal = () => { dialog.open = true; };
  dialog.close = () => { dialog.open = false; dialog.dispatch("close"); };
  const route = get("#dive-route");
  route.getTotalLength = () => 500;
  route.getPointAtLength = d => ({ x: 180 + 180 * Math.sin(Math.PI * d / 500), y: 88 + .6 * d });
  const dive = script.match(/function setupDive\(\)[\s\S]*?setupDive\(\);/)[0];
  vm.runInNewContext(dive, { ...runtime, reduceMotionQuery: runtime.window.matchMedia("(prefers-reduced-motion: reduce)") });
  get("#dive-open").dispatch("click");
  assert.equal(dialog.open, true);
  return { runtime, get, stations, dialog };
}

test("deep sea stations navigate six published articles and random dives always move", async () => {
  const { get, stations, dialog } = openDive();
  const link = get("#dive-link");
  const paths = ["research/scholarlens", "research/retailflow", "research/tooltune",
    ...["02", "03", "04"].map(n => "learning/datawhale/hugging-infra/task-" + n)];
  for (const [i, path] of paths.entries()) {
    if (i) stations[i].dispatch("click");
    assert.deepEqual(stations.map(b => b.getAttribute("aria-pressed")), stations.map((_, j) => String(i === j)));
    assert.equal(link.href, "./" + path + "/");
    const article = await readOptional("../" + path + "/index.html");
    assert.ok(article.includes("<h1>" + get("#dive-title").textContent));
    assert.match(get("#dive-question").textContent, /？$/);
    get("#dive-random").dispatch("click");
    assert.notEqual(link.href, "./" + path + "/");
  }
  get("#dive-close").dispatch("click");
  assert.equal(dialog.open, false);
});

test("submarine follows the curved route and changes habitats before arrival", () => {
  const { runtime, get, stations } = openDive();
  const sub = get(".dive-sub").style;
  const zone = get("#dive-zone");
  assert.equal(zone.textContent, "浅海珊瑚带");
  stations[5].dispatch("click");
  assert.equal(get("#dive-link").href, stations[5].dataset.href);
  runtime.runAnimationFrame(0);
  runtime.runAnimationFrame(2500);
  assert.equal(sub.left, "50%");
  assert.equal(parseFloat(sub.top), 238 / 440 * 100);
  assert.equal(zone.textContent, "暮光水母带");
  assert.equal(get(".dive-twilight").style.opacity, 1);
  assert.equal(get(".dive-abyss").style.opacity, 0);
  assert.equal(get("#dive-trail").style.strokeDashoffset, "250");
  stations[0].dispatch("click");
  runtime.runAnimationFrame(2600);
  assert.equal(sub.left, "50%");
  runtime.runAnimationFrame(3700);
  assert.ok(parseFloat(sub.top) < 238 / 440 * 100 && parseFloat(sub.top) > 20);
  runtime.setMediaMatches("(prefers-reduced-motion: reduce)", true);
  assert.equal(sub.top, "20%");
  stations[5].dispatch("click");
  assert.equal(zone.textContent, "深渊热泉带");
  assert.equal(get(".dive-abyss").style.opacity, 1);
  assert.equal(sub.top, stations[5].style.top);
  assert.equal(runtime.animationFrameCount(), 0);
  runtime.setMediaMatches("(prefers-reduced-motion: reduce)", false);
  stations[0].dispatch("click");
  assert.equal(runtime.animationFrameCount(), 1);
  get("#dive-close").dispatch("click");
  assert.equal(runtime.animationFrameCount(), 0);
});

test("the rail window keeps distinct three- and five-tier landmarks in the phone crop", () => {
  const scene = html.split('<g data-travel="2000">')[1].split('<g data-travel="3500"')[0];
  for (const [id, center, tier, count] of [
    ["rail-temple", 400, "rail-cobalt-roof", 3],
    ["rail-yellow-crane", 2400, "rail-golden-story", 5],
  ]) {
    const building = scene.split(`id="${id}"`)[1]?.split("</g>")[0];
    assert.ok(building, id);
    const x = Number(building.match(/translate\((\d+)/)[1]);
    assert.ok(Math.abs(x - center) <= 70, id);
    assert.equal(building.split(`href="#${tier}"`).length - 1, count);
  }
  assert.equal(scene.split('href="#rail-bridgehead"').length - 1, 2);
});

test("the illustrated rail journey can scrub, pause offscreen and replay", () => {
  assert.match(html, /School of Artificial Intelligence and Automation[\s\S]*?class="rail-journey"[\s\S]*?id="rail-progress" type="range"/);
  let tick, observe;
  const button = {}, slider = { value: 0, style: { setProperty() {} } };
  const layer = { dataset: { travel: "2000" }, setAttribute(key, value) { this[key] = value; } };
  const journey = {
    querySelector: selector => selector === "#rail-play" ? button : slider,
    querySelectorAll: () => [layer],
    style: { setProperty() {} },
  };
  vm.runInNewContext(script.slice(script.indexOf("function setupRailJourney()")), {
    document: { querySelectorAll: () => [journey], addEventListener() {} },
    requestAnimationFrame(callback) { tick = callback; return 1; },
    cancelAnimationFrame() { tick = null; },
    IntersectionObserver: class { constructor(callback) { observe = callback; } observe() {} },
  });
  assert.equal(tick, undefined);
  slider.value = 75;
  slider.oninput();
  assert.equal(layer.transform, "translate(-1500 0)");
  slider.value = 50;
  slider.oninput();
  assert.equal(layer.transform, "translate(-1000 0)");
  button.onclick();
  tick(100);
  tick(6100);
  assert.equal(Number(slider.value), 75);
  observe([{ isIntersecting: false }]);
  assert.equal(tick, null);
  button.onclick();
  tick(7000);
  tick(13000);
  assert.equal(button.textContent, "Replay");
  button.onclick();
  assert.equal(Number(slider.value), 0);
  button.onclick();
  assert.equal(tick, null);
});

test("scenery runs independently and remembers a manual pause across visibility changes", () => {
  assert.match(html, /id="rail-ambient" type="button">Pause scenery/);
  assert.equal(html.split('class="rail-flock"').length - 1, 2);
  assert.equal(html.split('class="rail-bird"').length - 1, 6);
  for (const name of ["rail-flock", "rail-bird", "rail-ship", "rail-wake", "rail-glint"]) {
    assert.ok(html.includes('class="' + name + '"'));
    assert.ok(styles.includes("." + name));
  }
  let observe, visibility;
  const ambient = {}, properties = {};
  const journey = {
    querySelector: s => s === "#rail-ambient" ? ambient : { value: 100 },
    querySelectorAll: () => [],
    style: { setProperty(k, v) { properties[k] = v; } },
  };
  const document = {
    querySelectorAll: () => [journey],
    addEventListener(name, callback) { if (name === "visibilitychange") visibility = callback; },
  };
  vm.runInNewContext(script.slice(script.indexOf("function setupRailJourney()")), {
    document, cancelAnimationFrame() {},
    IntersectionObserver: class { constructor(callback) { observe = callback; } observe() {} },
  });
  const state = () => properties["--rail-motion"];
  observe([{ isIntersecting: true }]);
  assert.equal(state(), "running");
  ambient.onclick();
  assert.equal(ambient.textContent, "Resume scenery");
  observe([{ isIntersecting: false }]);
  observe([{ isIntersecting: true }]);
  assert.equal(state(), "paused");
  ambient.onclick();
  assert.equal(state(), "running");
  document.hidden = true;
  visibility();
  assert.equal(state(), "paused");
  observe([{ isIntersecting: false }]);
  document.hidden = false;
  visibility();
  assert.equal(state(), "paused");
  observe([{ isIntersecting: true }]);
  assert.equal(state(), "running");
});

test("airmail carries the displayed phrase, respects drafts and cancels before delivery", () => {
  const runtime = createMusicRuntime({ reducedMotion: true });
  const { window, document } = runtime;
  const nodes = new Map();
  const find = document.querySelector;
  const get = document.querySelector = selector => {
    if (!nodes.has(selector)) nodes.set(selector, find(selector));
    return nodes.get(selector);
  };
  const editor = get("#postcard-message");
  editor.value = "";
  get("#postcard-signature").value = "岚";
  get("#postcard-strokes").setAttribute("d", "M1 2");
  Object.assign(window, { innerHeight: 800, innerWidth: 1100, scrollY: 0,
    scrollTo({ top }) { this.scrollY = top; } });
  get(".site-header").getBoundingClientRect = () => ({ bottom: 80 });
  get("#music-dock").getBoundingClientRect = () => ({ top: window.innerHeight - 72 });
  get("#postcard").getBoundingClientRect = () => ({ left: 450, width: 550, top: 5000 - window.scrollY, height: 460 });
  editor.getBoundingClientRect = () => ({ bottom: 5400 - window.scrollY });
  const launch = get("#airmail-launch");
  launch.getBoundingClientRect = () => ({ left: 600, top: 260, width: 100, height: 42 });
  const context = { ...runtime, navigator: {}, fetch: async () => ({ ok: false }) };
  vm.runInNewContext(script, context);
  vm.runInNewContext("phraseIndex = 1", context); // still erasing the first phrase
  launch.dispatch("click");
  assert.equal(editor.value, "人生并不总在向前，许多看似停滞的时刻，也在悄然校正方向。");
  assert.equal(document.activeElement, editor);
  assert.equal(get("#postcard-editor").hidden, false);
  assert.ok(window.scrollY > 4500);
  vm.runInNewContext("updateQuoteMeta()", context);
  get("#airmail-quote").dispatch("click");
  assert.match(editor.value, /^真正的勇气/);
  assert.equal(get("#postcard-editor").hidden, false);
  editor.value = "我的草稿";
  editor.dispatch("input");
  launch.dispatch("click");
  assert.equal(editor.value, "我的草稿");
  assert.equal(get("#postcard-signed").textContent, "岚");
  assert.equal(get("#postcard-strokes").getAttribute("d"), "M1 2");
  editor.value = "";
  window.matchMedia("(prefers-reduced-motion: reduce)").matches = false;
  window.innerHeight = 390;
  window.scrollY = 0;
  let tick;
  window.requestAnimationFrame = callback => { tick = callback; return 123; };
  launch.dispatch("click");
  tick(0);
  tick(800);
  assert.ok(window.scrollY > 0 && window.scrollY < 5000);
  vm.runInNewContext("phraseIndex = 2; updateQuoteMeta()", context);
  tick(1700);
  assert.match(editor.value, /^真正的勇气/);
  assert.ok(editor.getBoundingClientRect().bottom < 318);
  editor.value = "";
  for (const type of ["wheel", "touchstart", "keydown"]) {
    launch.dispatch("click");
    assert.equal(get("#airmail-flight").hidden, false);
    window.dispatch(type, { key: "Escape" });
    assert.equal(get("#airmail-flight").hidden, true);
    assert.equal(editor.value, "");
  }
});

test("postcard bottle stays aligned with flip when the editor expands", async () => {
  const airmail = await readOptional("../assets/homepage/airmail.css");
  assert.match(airmail, /#bottles\s*\{[^}]*align-self:\s*flex-start/);
});
