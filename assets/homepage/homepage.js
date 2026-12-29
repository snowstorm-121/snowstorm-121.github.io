const profileAudio = document.querySelector("#profileAudio");

const TRACKS = Object.freeze([
  { title: "The Nights", artist: "Avicii", mood: "OPEN ROAD", accent: "#8fc5d6", src: "./assets/music/the-nights-avicii.mp3", lyrics: "assets/music/lyrics/the-nights-avicii.lrc", cover: "assets/music/covers/the-nights.png" },
  { title: "稻香", artist: "周杰伦", mood: "SUNLIT", accent: "#e4bb83", src: "./assets/music/daoxiang-jay-chou.mp3", lyrics: "assets/music/lyrics/daoxiang-jay-chou.lrc", cover: "assets/music/covers/daoxiang.png" },
  { title: "后来", artist: "刘若英", mood: "AFTERGLOW", accent: "#b38b9f", src: "./assets/music/houlai-rene-liu.mp3", lyrics: "assets/music/lyrics/houlai-rene-liu.lrc", cover: "assets/music/covers/houlai.png" },
  { title: "遇见", artist: "孙燕姿", mood: "WANDER", accent: "#9db5d4", src: "./assets/music/meet-stefanie-sun.mp3", lyrics: "assets/music/lyrics/meet-stefanie-sun.lrc", cover: "assets/music/covers/meet.png" },
  { title: "Viva La Vida", artist: "Coldplay", mood: "ASCENT", accent: "#d8d3a5", src: "./assets/music/viva-la-vida-coldplay.mp3", lyrics: "assets/music/lyrics/viva-la-vida-coldplay.lrc", cover: "assets/music/covers/viva-la-vida.png" },
  { title: "平凡之路", artist: "朴树", mood: "HORIZON", accent: "#8cae9e", src: "./assets/music/ordinary-road-pu-shu.mp3", lyrics: "assets/music/lyrics/ordinary-road-pu-shu.lrc", cover: "assets/music/covers/ordinary-road.png" },
  { title: "倔强", artist: "五月天", mood: "YOUTH", accent: "#d49a82", src: "./assets/music/stubborn-mayday.mp3", lyrics: "assets/music/lyrics/stubborn-mayday.lrc", cover: "assets/music/covers/stubborn.png" },
  { title: "Counting Stars", artist: "OneRepublic", mood: "MOTION", accent: "#a7b9e7", src: "./assets/music/counting-stars-onerepublic.mp3", lyrics: "assets/music/lyrics/counting-stars-onerepublic.lrc", cover: "assets/music/covers/counting-stars.png" },
  { title: "好久不见", artist: "陈奕迅", mood: "MELANCHOLY", accent: "#8d89b8", src: "./assets/music/long-time-no-see-eason-chan.mp3", lyrics: "assets/music/lyrics/long-time-no-see-eason-chan.lrc", cover: "assets/music/covers/long-time-no-see.png" },
].map((track) => Object.freeze(track)));

const musicDock = document.querySelector("#music-dock");
const musicDockCover = document.querySelector("#music-dock-cover");
const musicDockTitle = document.querySelector("#music-dock-title");
const musicDockPlay = document.querySelector("#music-dock-play");
const musicDockExpand = document.querySelector("#music-dock-expand");
const musicPanel = document.querySelector("#music-panel");
const musicClose = document.querySelector("#music-close");
const musicTrackList = document.querySelector("#music-track-list");
const musicCover = document.querySelector("#music-cover");
const musicNowPlaying = document.querySelector("#music-now-playing");
const musicPrevious = document.querySelector("#music-previous");
const musicPlay = document.querySelector("#music-play");
const musicNext = document.querySelector("#music-next");
const musicSeek = document.querySelector("#music-seek");
const lyricTide = document.querySelector("#lyric-tide");
const lyricLoop = document.querySelector("#lyric-loop");
const lyricHint = document.querySelector("#lyric-hint");
const musicProgress = document.querySelector("#music-progress");
const musicElapsed = document.querySelector("#music-elapsed");
const musicDuration = document.querySelector("#music-duration");
const musicQueueToggle = document.querySelector("#music-queue-toggle");
const musicMood = document.querySelector(".music-panel-mood");
const musicTrackTitle = document.querySelector(".music-track-title");
const musicTrackArtist = document.querySelector(".music-track-artist");
const musicLyrics = document.querySelector(".music-lyrics");
const previousLyric = document.querySelector("#previous-lyric");
const currentLyric = document.querySelector("#current-lyric");
const nextLyric = document.querySelector("#next-lyric");
const wechatTrigger = document.querySelector("#wechat-trigger");
const wechatPopover = document.querySelector("#wechat-popover");
const wechatCopy = document.querySelector("#wechat-copy");
const closeWechat = document.querySelector("#wechat-close");
const archiveCards = document.querySelectorAll(".archive-card[data-preview]");
const reduceMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
const pointerQuery = window.matchMedia("(hover: hover) and (pointer: fine)");
const heroSearchForm = document.querySelector("#hero-search-form");
const heroSearchInput = document.querySelector("#hero-search-input");
const searchStatus = document.querySelector("#search-status");
const visitorCounter = document.querySelector(".visitor-counter");
const visitorTotal = document.querySelector("#visitor-total");
const visitorToday = document.querySelector("#visitor-today");
const visitorCounterStatus = document.querySelector("#visitor-counter-status");
const sectionLinks = document.querySelectorAll("[data-section-link]");
const storySections = document.querySelectorAll(".story-section[id], .biography");
const pointerGlassSurfaces = document.querySelectorAll(".pointer-glass, .archive-card");
const VISITOR_COUNTER_ENDPOINT = document.documentElement.dataset.visitorCounterEndpoint ?? "";
const VISITOR_COOKIE_NAME = "homepage_visitor_id";
const VISITOR_COOKIE_MAX_AGE = 400 * 24 * 60 * 60;
let trackIndex = 0;
const lyricButtons = [previousLyric, currentLyric, nextLyric];
let loopRange = null;
let loopTimer;
let tideDuration = 0;
let lyricLines = [];
let lyricLoad = 0;
let lyricStatus = "";
let activePlay = null;
let playbackFailed = false;
let renderedLyricKey = "";
let renderedLyricAccentIndex = -1;
let pointerGlassEnabled = false;
let idleTimer;
const lyricCache = new Map();
const lyricAccents = ["#153a5b", "#8fc5d6", "#d7b28a"];
const playerMotionCycles = new WeakMap();

function triggerPlayerMotion(element, className) {
  const cycle = (playerMotionCycles.get(element) ?? 0) + 1;
  playerMotionCycles.set(element, cycle);
  element.classList.remove(className);
  if (reduceMotionQuery.matches) return;
  void element.offsetWidth;
  element.classList.add(className);
  window.setTimeout(() => {
    if (playerMotionCycles.get(element) === cycle) element.classList.remove(className);
  }, className === "is-lyric-transitioning" ? 400 : 500);
}

function resetPointerGlass() {
  pointerGlassSurfaces.forEach((surface) => {
    surface.style?.removeProperty("--pointer-x");
    surface.style?.removeProperty("--pointer-y");
    surface.style?.removeProperty("--tilt-x");
    surface.style?.removeProperty("--tilt-y");
  });
}

function resetSceneLight() {
  const root = document.documentElement;
  root.style?.removeProperty("--scene-light-offset-x");
  root.style?.removeProperty("--scene-light-offset-y");
}

function setVisitorCounterUnavailable() {
  visitorTotal.textContent = "—";
  visitorToday.textContent = "—";
  visitorCounterStatus.classList.remove("sr-only");
  visitorCounterStatus.textContent = "统计暂时不可用";
  visitorCounter.setAttribute("aria-busy", "false");
}

function readVisitorId() {
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${VISITOR_COOKIE_NAME}=([0-9a-f]{32})(?:;|$)`));
  return match?.[1] ?? "";
}

function createVisitorId() {
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi || typeof cryptoApi.getRandomValues !== "function") throw new Error("secure random unavailable");
  const bytes = cryptoApi.getRandomValues(new Uint8Array(16));
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function getOrCreateVisitorId() {
  const existing = readVisitorId();
  if (existing) return existing;
  const visitorId = createVisitorId();
  const secure = globalThis.location?.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${VISITOR_COOKIE_NAME}=${visitorId}; Max-Age=${VISITOR_COOKIE_MAX_AGE}; Path=/; SameSite=Lax${secure}`;
  if (readVisitorId() !== visitorId) throw new Error("visitor cookie unavailable");
  return visitorId;
}

async function syncVisitorCounter() {
  if (!visitorCounter || !VISITOR_COUNTER_ENDPOINT) return setVisitorCounterUnavailable();
  try {
    const visitorId = getOrCreateVisitorId();
    const response = await fetch(VISITOR_COUNTER_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: visitorId,
      credentials: "omit",
    });
    if (!response.ok) throw new Error("visitor counter unavailable");
    const counts = await response.json();
    if (!Number.isSafeInteger(counts.totalVisitors) || counts.totalVisitors < 0 || !Number.isSafeInteger(counts.todayVisitors) || counts.todayVisitors < 0) {
      throw new Error("invalid visitor counts");
    }
    const formatter = new Intl.NumberFormat("zh-CN");
    visitorTotal.textContent = formatter.format(counts.totalVisitors);
    visitorToday.textContent = formatter.format(counts.todayVisitors);
    const windows = document.querySelectorAll(".visitor-window");
    windows.forEach((lamp, index) => lamp.classList.toggle("is-lit", index < counts.todayVisitors));
    const extra = counts.todayVisitors - windows.length;
    document.querySelector("#visitor-overflow").textContent = extra > 0 ? "+" + formatter.format(extra) : "";
    visitorCounterStatus.textContent = "匿名访客统计已同步";
    visitorCounter.setAttribute("aria-busy", "false");
  } catch {
    setVisitorCounterUnavailable();
  }
}

let stopRally;

function syncMotionPreferences() {
  const root = document.documentElement;
  root.dataset.motion = reduceMotionQuery.matches ? "reduced" : "full";
  root.dataset.pointerGlass = "false";
  pointerGlassEnabled = false;
  root.style?.removeProperty("--lyric-accent");
  musicPanel.classList.remove("is-track-transitioning");
  musicLyrics.classList.remove("is-lyric-transitioning");
  resetPointerGlass();
  resetSceneLight();
  if (!reduceMotionQuery.matches) {
    pointerGlassEnabled = pointerQuery.matches;
    root.dataset.pointerGlass = String(pointerGlassEnabled);
  } else {
    stopRally?.();
  }
}

function setupPointerGlass() {
  document.addEventListener("pointermove", (event) => {
    if (!pointerGlassEnabled) return;
    const x = Math.max(-12, Math.min(12, ((event.clientX / Math.max(window.innerWidth, 1)) - 0.5) * 24));
    const y = Math.max(-12, Math.min(12, ((event.clientY / Math.max(window.innerHeight, 1)) - 0.5) * 24));
    document.documentElement.style.setProperty("--scene-light-offset-x", `${Number(x.toFixed(2))}px`);
    document.documentElement.style.setProperty("--scene-light-offset-y", `${Number(y.toFixed(2))}px`);
  }, { passive: true });
  pointerGlassSurfaces.forEach((surface) => {
    surface.addEventListener("pointermove", (event) => {
      if (!pointerGlassEnabled) return;
      const bounds = surface.getBoundingClientRect();
      const x = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
      const y = Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height));
      surface.style.setProperty("--pointer-x", `${x * 100}%`);
      surface.style.setProperty("--pointer-y", `${y * 100}%`);
      surface.style.setProperty("--tilt-x", `${(0.5 - y) * 4}deg`);
      surface.style.setProperty("--tilt-y", `${(x - 0.5) * 4}deg`);
    });
    surface.addEventListener("pointerleave", resetPointerGlass);
  });
}

function setActiveSection(id) {
  document.documentElement.dataset.activeSection = id;
  sectionLinks.forEach((link) => {
    if (link.getAttribute("href") === `#${id}`) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
}

function setupSectionObserver() {
  if (typeof IntersectionObserver !== "function") return;
  setActiveSection(storySections[0]?.id ?? "origin");
  const visible = new Set();
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) visible.add(entry.target);
      else visible.delete(entry.target);
    }
    const active = [...visible].at(-1);
    if (active) setActiveSection(active.id);
  }, { rootMargin: "-54% 0px -44%", threshold: 0 });
  storySections.forEach((section) => observer.observe(section));
}

function setIdleState(idle) {
  document.documentElement.dataset.idle = String(idle);
}

function resetIdleTimer() {
  window.clearTimeout(idleTimer);
  setIdleState(false);
  idleTimer = window.setTimeout(() => setIdleState(true), 20000);
}

function setupIdleTimer() {
  ["pointerdown", "scroll", "touchstart", "keydown", "focusin"].forEach((eventName) => {
    document.addEventListener(eventName, resetIdleTimer, { passive: eventName !== "keydown" && eventName !== "focusin" });
  });
  resetIdleTimer();
}

function openMusicPanel() {
  musicPanel.hidden = false;
  musicDockExpand.setAttribute("aria-expanded", "true");
  musicClose.focus();
}

function setMusicQueueOpen(expanded) {
  musicPanel.classList.toggle("is-queue-open", expanded);
  musicQueueToggle.setAttribute("aria-expanded", String(expanded));
  musicQueueToggle.setAttribute("aria-label", expanded ? "收起播放队列" : "展开播放队列");
  musicQueueToggle.querySelector(".sr-only").textContent = expanded ? "收起播放队列" : "展开播放队列";
  musicTrackList.hidden = !expanded;
}

function closeMusicPanel({ returnFocus }) {
  setMusicQueueOpen(false);
  musicPanel.hidden = true;
  musicDockExpand.setAttribute("aria-expanded", "false");
  if (returnFocus) musicDockExpand.focus();
}

function setArchivePreview(card, expanded) {
  archiveCards.forEach((archiveCard) => {
    const isExpanded = archiveCard === card && expanded;
    archiveCard.classList.toggle("is-expanded", isExpanded);
    const previewToggle = archiveCard.querySelector(".archive-preview-toggle");
    previewToggle.setAttribute("aria-expanded", String(isExpanded));
    previewToggle.textContent = isExpanded ? "收起预览" : "展开预览";
  });
}

function closeArchivePreview({ returnFocus }) {
  const expandedCard = [...archiveCards].find((card) => card.classList.contains("is-expanded"));
  if (!expandedCard) return false;
  setArchivePreview(expandedCard, false);
  if (returnFocus) expandedCard.querySelector(".archive-preview-toggle").focus();
  return true;
}

let wechatCopyRequest = 0;

function openWeChatPopover() {
  if (!musicPanel.hidden) closeMusicPanel({ returnFocus: false });
  wechatCopy.textContent = "复制微信号";
  wechatPopover.hidden = false;
  wechatTrigger.setAttribute("aria-expanded", "true");
  wechatCopy.focus();
}

function closeWeChatPopover({ returnFocus }) {
  wechatCopyRequest++;
  wechatPopover.hidden = true;
  wechatTrigger.setAttribute("aria-expanded", "false");
  if (returnFocus) wechatTrigger.focus();
}

function renderTrack() {
  const track = TRACKS[trackIndex];
  document.documentElement.style.setProperty("--track-accent", track.accent);
  document.documentElement.dataset.playing = String(!profileAudio.paused);
  musicCover.src = track.cover;
  musicCover.alt = `${track.title} — ${track.artist} 的封面`;
  musicDockCover.src = track.cover;
  musicDockTitle.textContent = `${track.title} · ${track.artist}`;
  musicMood.textContent = track.mood;
  musicTrackTitle.textContent = track.title;
  musicTrackArtist.textContent = track.artist;
  musicNowPlaying.setAttribute("aria-label", `${track.title} — ${track.artist}`);
  const action = profileAudio.paused ? "播放" : "暂停";
  [musicPlay, musicDockPlay].forEach((button) => {
    button.querySelector(".sr-only").textContent = action;
    button.setAttribute("aria-pressed", String(!profileAudio.paused));
    button.setAttribute("aria-label", `${action} ${track.title}`);
  });
  [...musicTrackList.children].forEach((button, index) => button.setAttribute("aria-current", String(index === trackIndex)));
}

function parseLrc(source) {
  const groups = new Map();
  for (const line of source.split(/\r?\n/)) {
    const text = line.replace(/^(\[\d{2}:\d{2}(?:\.\d{1,3})?\])+/, "").trim();
    if (!text) continue;
    for (const match of line.matchAll(/\[(\d{2}):(\d{2}(?:\.\d{1,3})?)\]/g)) {
      const time = Number(match[1]) * 60 + Number(match[2]);
      if (!groups.has(time)) groups.set(time, []);
      groups.get(time).push(text);
    }
  }
  return [...groups].map(([time, lines]) => ({
    time, text: [...new Set(lines.reverse())].join(" · "),
  })).sort((a, b) => a.time - b.time);
}

function renderLyricLines(index) {
  const key = `${trackIndex}:${index}:${tideDuration}`;
  if (key === renderedLyricKey) return;
  renderedLyricKey = key;
  lyricButtons.forEach((button, offset) => {
    const line = lyricLines[index + offset - 1];
    button.textContent = line?.text ?? (offset === 1 ? "等待歌词开始" : "—");
    button.disabled = !line || !tideDuration || line.time > tideDuration;
    button.title = line?.text ?? "";
    button.value = line?.time ?? "";
  });
  [...lyricTide.children].forEach((tick, i) => tick.classList.toggle("played", i <= index));
  lyricHint.hidden = lyricButtons.every(button => button.disabled);
  triggerPlayerMotion(musicLyrics, "is-lyric-transitioning");
  if (index !== renderedLyricAccentIndex) {
    renderedLyricAccentIndex = index;
    if (!reduceMotionQuery.matches && index >= 0) {
      document.documentElement.style.setProperty("--lyric-accent", lyricAccents[index % lyricAccents.length]);
    }
  }
}

function renderLyricStatus(message) {
  lyricLoop.disabled = true;
  const key = `${trackIndex}:status:${message}`;
  if (key === renderedLyricKey) return;
  renderedLyricKey = key;
  lyricHint.hidden = true;
  lyricButtons.forEach(button => {
    button.disabled = true;
    button.title = "";
    button.value = "";
  });
  previousLyric.textContent = "—";
  currentLyric.textContent = message;
  nextLyric.textContent = "—";
  triggerPlayerMotion(musicLyrics, "is-lyric-transitioning");
}

function formatMusicTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const wholeSeconds = Math.floor(seconds);
  const minutes = Math.floor(wholeSeconds / 60);
  return `${minutes}:${String(wholeSeconds % 60).padStart(2, "0")}`;
}

function syncPlaybackTime() {
  musicElapsed.textContent = formatMusicTime(profileAudio.currentTime);
  musicDuration.textContent = formatMusicTime(profileAudio.duration);
}

function syncTimeline() {
  syncPlaybackTime();
  const { duration, currentTime } = profileAudio;
  const length = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const progress = length ? currentTime / length : 0;
  musicProgress.value = progress;
  lyricTide.style.setProperty("--played", `${progress * 100}%`);
  musicDock.style.setProperty("--dock-progress", String(progress));
  musicSeek.disabled = !length;
  musicSeek.max = length;
  musicSeek.value = length ? currentTime : 0;
  musicSeek.setAttribute("aria-valuetext", `${musicElapsed.textContent} / ${musicDuration.textContent}`);
  if (length !== tideDuration) {
    tideDuration = length;
    const lines = length ? lyricLines.filter(line => line.time <= length) : [];
    lyricTide.replaceChildren(...lines.map((line, index) => {
      const tick = document.createElement("i");
      const span = (lines[index + 1]?.time ?? length) - line.time;
      tick.style.height = `${Math.min(20, 5 + span * 1.7)}px`;
      tick.style.left = `${line.time / length * 100}%`;
      return tick;
    }));
  }
}

function stopLyricLoop() {
  if (!loopRange) return;
  window.clearTimeout(loopTimer);
  loopRange = null;
  lyricLoop.setAttribute("aria-pressed", "false");
  lyricTide.style.removeProperty("--loop-start");
  lyricTide.style.removeProperty("--loop-end");
}

function scheduleLyricLoop() {
  window.clearTimeout(loopTimer);
  if (!loopRange || profileAudio.paused) return;
  const { currentTime, playbackRate = 1 } = profileAudio;
  if (playbackRate <= 0) return;
  const remaining = (loopRange.end - currentTime) / playbackRate;
  loopTimer = window.setTimeout(() => {
    // A stalled track will resume scheduling on its next timeupdate.
    if (profileAudio.currentTime > currentTime || currentTime >= loopRange.end) syncLyrics();
  }, Math.max(16, remaining * 1000));
}

lyricLoop.addEventListener("click", () => {
  if (loopRange) return stopLyricLoop();
  if (lyricLoop.disabled) return;
  const start = Number(currentLyric.value);
  const end = nextLyric.disabled ? tideDuration : Number(nextLyric.value);
  loopRange = { start, end };
  lyricLoop.setAttribute("aria-pressed", "true");
  lyricTide.style.setProperty("--loop-start", `${start / tideDuration * 100}%`);
  lyricTide.style.setProperty("--loop-end", `${end / tideDuration * 100}%`);
  profileAudio.currentTime = start;
  syncLyrics();
});

function syncLyrics() {
  if (loopRange && (profileAudio.duration !== tideDuration || playbackFailed || profileAudio.error)) stopLyricLoop();
  if (loopRange && profileAudio.currentTime >= loopRange.end && !profileAudio.paused) {
    profileAudio.currentTime = loopRange.start;
  }
  syncTimeline();
  if (loopRange) return scheduleLyricLoop();
  if (playbackFailed) return renderLyricStatus("播放失败，点击播放重试");
  if (lyricStatus) {
    renderLyricStatus(lyricStatus);
  } else {
    const activeIndex = lyricLines.reduce((last, line, index) => line.time <= profileAudio.currentTime ? index : last, -1);
    renderLyricLines(activeIndex);
    lyricLoop.disabled = !!profileAudio.error || currentLyric.disabled || Number(currentLyric.value) >= tideDuration;
  }
}

async function loadLyrics(track) {
  stopLyricLoop();
  const request = ++lyricLoad;
  lyricLines = [];
  lyricTide.replaceChildren();
  lyricTide.style.setProperty("--played", "0%");
  tideDuration = 0;
  musicSeek.disabled = true;
  musicSeek.value = 0;
  musicSeek.setAttribute("aria-valuetext", "0:00 / 0:00");
  lyricStatus = "加载歌词…";
  renderLyricStatus(lyricStatus);
  try {
    let lines = lyricCache.get(track.lyrics);
    if (!lines) {
      const response = await fetch(track.lyrics);
      if (!response.ok) throw new Error("Lyrics could not be loaded.");
      lines = parseLrc(await response.text());
      lyricCache.set(track.lyrics, lines);
    }
    if (request !== lyricLoad) return;
    lyricLines = lines;
    tideDuration = 0;
    lyricStatus = lyricLines.length ? "" : "歌词暂不可用";
  } catch {
    if (request !== lyricLoad) return;
    lyricStatus = "歌词暂不可用";
  }
  syncLyrics();
}

function loadTrack(index, { autoplay = false } = {}) {
  const previousAccent = document.documentElement.style.getPropertyValue("--track-accent") || TRACKS[trackIndex].accent;
  trackIndex = (index + TRACKS.length) % TRACKS.length;
  const track = TRACKS[trackIndex];
  activePlay = null;
  playbackFailed = false;
  profileAudio.pause();
  profileAudio.src = track.src;
  profileAudio.load();
  musicProgress.value = 0;
  musicDock.style.setProperty("--dock-progress", String(0));
  musicElapsed.textContent = "0:00";
  musicDuration.textContent = "0:00";
  renderedLyricKey = "";
  document.documentElement.style.setProperty("--previous-track-accent", previousAccent);
  triggerPlayerMotion(musicPanel, "is-track-transitioning");
  void loadLyrics(track);
  renderTrack();
  if (autoplay) void playCurrentTrack();
}

function handlePlaybackFailure() {
  if (!activePlay) return;
  if (profileAudio.error && !activePlay.retried) return void playCurrentTrack(true);
  activePlay = null;
  playbackFailed = true;
  profileAudio.pause();
  renderTrack();
  syncLyrics();
}

async function playCurrentTrack(retried = false) {
  if (!profileAudio.src) loadTrack(trackIndex);
  const request = { retried };
  activePlay = request;
  if (profileAudio.error || playbackFailed) {
    playbackFailed = false;
    const position = profileAudio.currentTime;
    profileAudio.load();
    if (position > 0) profileAudio.currentTime = position;
    syncLyrics();
  }
  try {
    await profileAudio.play();
  } catch (error) {
    if (request !== activePlay || error.name === "AbortError") return;
    handlePlaybackFailure();
  }
}

function selectTrack(index) {
  loadTrack(index, { autoplay: true });
}

async function toggleNativePlayback() {
  if (profileAudio.paused) await playCurrentTrack();
  else {
    activePlay = null;
    profileAudio.pause();
  }
}

function createTrackList() {
  TRACKS.forEach((track, index) => {
    const trackButton = document.createElement("button");
    trackButton.type = "button";
    trackButton.className = "music-track";
    trackButton.dataset.trackIndex = String(index);
    trackButton.textContent = `${track.title} — ${track.artist}`;
    trackButton.addEventListener("click", () => void selectTrack(index));
    musicTrackList.append(trackButton);
  });
}

function seekMusic(event) {
  const control = event.target;
  if (control.disabled) return;
  stopLyricLoop();
  profileAudio.currentTime = Number(control.value);
  syncLyrics();
}

musicSeek.addEventListener("input", seekMusic);
lyricButtons.forEach(button => button.addEventListener("click", seekMusic));
profileAudio.addEventListener("error", () => {
  if (!profileAudio.error) return;
  stopLyricLoop();
  lyricLoop.disabled = true;
  handlePlaybackFailure();
});
profileAudio.addEventListener("durationchange", syncLyrics);
profileAudio.addEventListener("play", renderTrack);
profileAudio.addEventListener("pause", () => {
  if (profileAudio.paused && !profileAudio.error) activePlay = null;
  renderTrack();
  scheduleLyricLoop();
});
profileAudio.addEventListener("timeupdate", syncLyrics);
profileAudio.addEventListener("play", scheduleLyricLoop);
profileAudio.addEventListener("ratechange", scheduleLyricLoop);
profileAudio.addEventListener("ended", () => {
  if (!loopRange) return void selectTrack(trackIndex + 1);
  profileAudio.currentTime = loopRange.start;
  void playCurrentTrack();
});
profileAudio.addEventListener("loadedmetadata", syncLyrics);
musicDockExpand.addEventListener("click", openMusicPanel);
musicClose.addEventListener("click", () => closeMusicPanel({ returnFocus: true }));
musicQueueToggle.addEventListener("click", () => setMusicQueueOpen(musicQueueToggle.getAttribute("aria-expanded") !== "true"));
musicPlay.addEventListener("click", () => void toggleNativePlayback());
musicDockPlay.addEventListener("click", () => void toggleNativePlayback());
musicPrevious.addEventListener("click", () => void selectTrack(trackIndex - 1));
musicNext.addEventListener("click", () => void selectTrack(trackIndex + 1));
archiveCards.forEach((card) => {
  const previewToggle = card.querySelector(".archive-preview-toggle");
  previewToggle.addEventListener("click", () => setArchivePreview(card, !card.classList.contains("is-expanded")));
});
wechatTrigger.addEventListener("click", openWeChatPopover);
closeWechat.addEventListener("click", () => closeWeChatPopover({ returnFocus: true }));
wechatCopy.addEventListener("click", async () => {
  const request = ++wechatCopyRequest;
  const wechatId = wechatPopover.querySelector("[data-wechat-id]").textContent;
  if (typeof navigator.clipboard?.writeText !== "function") {
    wechatCopy.textContent = "请手动复制";
    return;
  }
  try {
    await navigator.clipboard.writeText(wechatId);
    if (request === wechatCopyRequest) wechatCopy.textContent = "已复制";
  } catch {
    if (request === wechatCopyRequest) wechatCopy.textContent = "请手动复制";
  }
});
document.addEventListener("click", (event) => {
  if (!musicPanel.hidden && !musicPanel.contains(event.target) && !musicDock.contains(event.target)) {
    closeMusicPanel({ returnFocus: true });
  }
  if (!wechatPopover.hidden && (event.target === wechatPopover || (!wechatPopover.contains(event.target) && !wechatTrigger.contains(event.target)))) {
    closeWeChatPopover({ returnFocus: true });
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Tab" && !wechatPopover.hidden) {
    if (event.shiftKey && document.activeElement === wechatCopy) {
      event.preventDefault();
      closeWechat.focus();
    } else if (!event.shiftKey && document.activeElement === closeWechat) {
      event.preventDefault();
      wechatCopy.focus();
    }
  }
  if (event.key === "Escape") {
    if (document.querySelector("#dive-dialog").open) return;
    if (!wechatPopover.hidden) {
      closeWeChatPopover({ returnFocus: true });
      return;
    }
    if (closeArchivePreview({ returnFocus: true })) return;
    if (!musicPanel.hidden && musicQueueToggle.getAttribute("aria-expanded") === "true") {
      setMusicQueueOpen(false);
      musicQueueToggle.focus();
      return;
    }
    if (!musicPanel.hidden) closeMusicPanel({ returnFocus: true });
  }
});
function setupDive() {
  const dialog = document.querySelector("#dive-dialog");
  const opener = document.querySelector("#dive-open");
  const stations = document.querySelectorAll(".dive-station");
  const sub = document.querySelector(".dive-sub");
  const route = document.querySelector("#dive-route");
  const trail = document.querySelector("#dive-trail");
  const zone = document.querySelector("#dive-zone");
  const twilight = document.querySelector(".dive-twilight");
  const abyss = document.querySelector(".dive-abyss");
  const stops = [];
  let current = 0, distance = 0, length, surface, range, frame;

  function position(element, point) {
    element.style.left = point.x / 720 * 100 + "%";
    element.style.top = point.y / 440 * 100 + "%";
  }

  function chart() {
    length = route.getTotalLength();
    trail.style.strokeDasharray = String(length);
    // Depth increases monotonically. Find the arc length at each equally spaced depth.
    surface = route.getPointAtLength(0).y;
    range = route.getPointAtLength(length).y - surface;
    stations.forEach((button, i) => {
      const y = surface + range * i / (stations.length - 1);
      let low = 0, high = length;
      while (high - low > .01) {
        const mid = (low + high) / 2;
        if (route.getPointAtLength(mid).y < y) low = mid;
        else high = mid;
      }
      stops[i] = i === 0 ? 0 : i === stations.length - 1 ? length : high;
      position(button, route.getPointAtLength(stops[i]));
    });
  }

  function render(next) {
    distance = next;
    const point = route.getPointAtLength(distance);
    position(sub, point);
    trail.style.strokeDashoffset = String(length - distance);
    const depth = (point.y - surface) / range;
    twilight.style.opacity = Math.min(1, depth * 2);
    abyss.style.opacity = Math.max(0, depth * 2 - 1);
    dialog.style.setProperty("--dive-rise", -depth * 42 + "px");
    const name = depth < .25 ? "浅海珊瑚带" : depth < .75 ? "暮光水母带" : "深渊热泉带";
    if (zone.textContent !== name) zone.textContent = name;
  }

  function stop() {
    if (frame != null) window.cancelAnimationFrame(frame);
    frame = null;
  }

  function select(index) {
    current = index;
    const { dataset } = stations[index];
    stations.forEach((button, i) => button.setAttribute("aria-pressed", i === index));
    document.querySelector("#dive-title").textContent = dataset.title;
    document.querySelector("#dive-question").textContent = dataset.question;
    document.querySelector("#dive-link").href = dataset.href;

    stop();
    const from = distance, delta = stops[index] - from;
    if (!delta || reduceMotionQuery.matches) return render(stops[index]);
    const duration = 5000 * Math.abs(delta) / length;
    let start;
    function advance(time) {
      if (!dialog.open) return;
      start ??= time;
      const t = Math.min(1, (time - start) / duration);
      render(from + delta * t * t * (3 - 2 * t));
      frame = t < 1 ? window.requestAnimationFrame(advance) : null;
    }
    frame = window.requestAnimationFrame(advance);
  }

  stations.forEach((button, i) => button.addEventListener("click", () => select(i)));
  document.querySelector("#dive-random").addEventListener("click", () => {
    const offset = 1 + Math.floor(Math.random() * (stations.length - 1));
    select((current + offset) % stations.length);
  });
  opener.addEventListener("click", () => {
    dialog.showModal();
    if (!stops.length) chart();
    distance = stops[current];
    select(current);
  });
  reduceMotionQuery.addEventListener("change", () => {
    if (dialog.open && reduceMotionQuery.matches) select(current);
  });
  document.querySelector("#dive-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    stop();
    opener.focus({ preventScroll: true });
  });
}
setupDive();

heroSearchForm.addEventListener("submit", (event) => {
  if (heroSearchInput.value.trim()) {
    heroSearchInput.removeAttribute("aria-invalid");
    searchStatus.textContent = "";
    return;
  }
  event.preventDefault();
  heroSearchInput.setAttribute("aria-invalid", "true");
  searchStatus.textContent = "请输入搜索内容。";
  heroSearchInput.focus();
});
const phrases = [
  { tone: "NOTES ON LIFE", lines: ["人生并不总在向前，", "许多看似停滞的时刻，也在悄然校正方向。"] },
  { tone: "KEEP MOVING", lines: ["真正的勇气，不是忽略代价，", "而是在看清代价之后，仍愿意承担。"] },
  { tone: "NOTES ON LIFE", lines: ["失败很少给出答案，", "却会逐渐排除那些并不适合的道路。"] },
  { tone: "KEEP MOVING", lines: ["路途漫长，走得慢并不妨碍抵达；", "比迟缓更值得警惕的，是在喧嚣中失去方向。"] },
  { tone: "NOTES ON LIFE", lines: ["成长并非得到所有答案，", "而是能够与暂时无解的问题共同生活。"] },
  { tone: "KEEP MOVING", lines: ["热望不必始终沸腾，", "能够安静地经受平淡，才可能走得长久。"] },
  { tone: "NOTES ON LIFE", lines: ["世界习惯用结果衡量价值，", "时间却会保留每一次不被看见的坚持。"] },
  { tone: "KEEP MOVING", lines: ["清醒不是告别理想，", "而是让理想离开想象，开始承受现实的重量。"] },
  { tone: "NOTES ON LIFE", lines: ["选择未必通向预期的结局，", "愿意承担选择，过程便有了意义。"] },
  { tone: "KEEP MOVING", lines: ["所谓向上，并非永远站在高处，", "而是在每次低落之后，重新整理生活的秩序。"] },
];

const TIMING = { character: 115, comma: 280, semicolon: 360, period: 520, lineBreak: 360, hold: 3400, deleteCharacter: 28, deleteLineBreak: 120, between: 460 };
const lineNodes = [...document.querySelectorAll(".sentence-line")];
const quoteMeta = document.querySelector("#quote-meta");
const quoteProgress = document.querySelector("#quote-progress");
const caret = document.createElement("span");
caret.className = "caret";
const marks = phrases.map(() => {
  const mark = document.createElement("span");
  quoteProgress.append(mark);
  return mark;
});
let phraseIndex = 0;
let displayedPhrase = phrases[0];
let quoteRun = 0;
let quoteTimer;
const wait = (duration) => new Promise((resolve) => { quoteTimer = window.setTimeout(resolve, duration); });
const isQuoteRunCurrent = (run) => run === quoteRun && !reduceMotionQuery.matches;

function updateQuoteMeta() {
  const current = phrases[phraseIndex];
  displayedPhrase = current;
  quoteMeta.textContent = `${current.tone} · ${String(phraseIndex + 1).padStart(2, "0")} / ${phrases.length}`;
  marks.forEach((mark, index) => mark.classList.toggle("active", index === phraseIndex));
}

function delayFor(character) {
  if (character === "，") return TIMING.comma;
  if (character === "；") return TIMING.semicolon;
  if (character === "。") return TIMING.period;
  return TIMING.character;
}

async function typeLine(lineNode, text, run) {
  let visibleText = "";
  for (const character of text) {
    if (!isQuoteRunCurrent(run)) return false;
    visibleText += character;
    lineNode.textContent = visibleText;
    lineNode.append(caret);
    await wait(delayFor(character));
  }
  return true;
}

async function deleteLine(lineNode, run) {
  let visibleText = lineNode.textContent;
  while (visibleText.length > 0) {
    if (!isQuoteRunCurrent(run)) return false;
    visibleText = visibleText.slice(0, -1);
    lineNode.textContent = visibleText;
    lineNode.append(caret);
    await wait(TIMING.deleteCharacter);
  }
  return true;
}

async function deleteVisibleLines(run) {
  for (let lineIndex = lineNodes.length - 1; lineIndex >= 0; lineIndex -= 1) {
    if (!(await deleteLine(lineNodes[lineIndex], run))) return false;
    if (lineIndex) await wait(TIMING.deleteLineBreak);
  }
  return true;
}

function renderStaticPhrase() {
  const current = phrases[phraseIndex];
  lineNodes.forEach((lineNode, index) => { lineNode.textContent = current.lines[index] ?? ""; });
  updateQuoteMeta();
}

function scheduleStaticPhrase(run) {
  renderStaticPhrase();
  quoteTimer = window.setTimeout(() => {
    if (run !== quoteRun || !reduceMotionQuery.matches) return;
    phraseIndex = (phraseIndex + 1) % phrases.length;
    scheduleStaticPhrase(run);
  }, TIMING.hold);
}

async function play(run) {
  while (run === quoteRun && !reduceMotionQuery.matches) {
    if (!(await deleteVisibleLines(run))) return;
    const current = phrases[phraseIndex];
    updateQuoteMeta();
    await wait(TIMING.between);
    for (let index = 0; index < current.lines.length; index += 1) {
      if (index) await wait(TIMING.lineBreak);
      if (!(await typeLine(lineNodes[index], current.lines[index], run))) return;
    }
    await wait(TIMING.hold);
    phraseIndex = (phraseIndex + 1) % phrases.length;
  }
}

function syncQuoteMotion() {
  quoteRun += 1;
  window.clearTimeout(quoteTimer);
  if (reduceMotionQuery.matches) {
    scheduleStaticPhrase(quoteRun);
    return;
  }
  void play(quoteRun);
}

function setupDescent() {
  const toggle = document.querySelector("#descent-toggle");
  const sample = document.querySelector("#resample");
  const status = document.querySelector("#descent-status");
  const star = document.querySelector("#descent-star");
  const trail = document.querySelector("#descent-trail");
  const steps = document.querySelector("#ridge-steps");
  const reveal = document.querySelector("#ridge-steps-window");
  const crystal = document.querySelector("#descent-crystal");
  const cards = [...document.querySelectorAll(".dispatches a")];
  const stops = document.querySelectorAll("[data-ridge-stop]");
  const project = document.querySelector("#descent-project");
  const diagram = document.querySelector("#stage-diagram");
  const plot = document.querySelector("#descent-plot");
  const beam = document.querySelector("#beam-path");
  let current = -1;
  let target;
  let marker, route;

  function measureTarget() {
    target = null;
    beam.removeAttribute("d");
    if (current < 0) return;
    const tone = getComputedStyle(cards[current]).getPropertyValue("--tone");
    plot.style.setProperty("--stage-color", tone);
    if (reduceMotionQuery.matches) return;
    const origin = plot.getBoundingClientRect();
    const card = cards[current].getBoundingClientRect();
    target = { width: origin.width, height: origin.height,
      x: card.left - origin.left, y: card.top - origin.top };
  }

  if (typeof ResizeObserver === "function") {
    function refreshBeam() {
      measureTarget();
      if (target) drawBeam(parseFloat(star.style.left) / 100, parseFloat(star.style.top) / 100);
    }
    reduceMotionQuery.addEventListener("change", refreshBeam);
    const observer = new ResizeObserver(refreshBeam);
    observer.observe(plot);
    cards.forEach(card => observer.observe(card));
  }

  function drawBeam(x, y) {
    if (!target) return;
    const sx = x * target.width, sy = y * target.height;
    const { x: left, y: top, height } = target;
    const lane = left - 13;
    const bend = Math.min(height, top - 13);
    beam.setAttribute("d", `M${sx} ${sy} C${sx} ${bend} ${lane} ${bend - 12} ${lane} ${bend + 6} C${lane} ${top - 6} ${lane} ${top} ${left} ${top}`);
  }

  function syncProjects(fraction) {
    if (!cards.length) return;
    const stage = fraction * cards.length;
    const active = fraction > 0 && fraction < 1 ? Math.floor(stage) : -1;
    if (current !== active || fraction === 0 || fraction === 1) {
      current = active;
      cards.forEach((card, i) => card.classList.toggle("is-current", i === current));
      stops.forEach((stop, i) => {
        stop.setAttribute("aria-pressed", String(i === current));
        stop.classList.toggle("is-lit", fraction === 1 || i <= current);
      });
      if (current < 0) plot.style.removeProperty("--stage-color");
      if (typeof ResizeObserver === "function") measureTarget();
      diagram.textContent = "";
      if (current >= 0) {
        const illustration = cards[current].querySelector("svg").cloneNode(true);
        diagram.append(illustration);
        // Carry a spark from the source to the citation, receipt, decision or learning milestone.
        route = document.createElementNS("http://www.w3.org/2000/svg", "path");
        route.setAttribute("d", [
          "M3 19H61C98 19 108 9 140 9H156",
          "M4 18H76L82 22L88 14L94 18H197",
          "M4 18H44C72 18 66 7 106 7H178",
          "M4 29H250"
        ][current]);
        marker = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        marker.setAttribute("r", "3");
        illustration.append(marker);
      }
      project.textContent = current < 0 ? (fraction ? "✦  Journey complete" : "")
        : cards[current].querySelector("small").textContent[0] + "  /  " + cards[current].querySelector("strong").textContent;
    }
    cards.forEach((card, i) => {
      const progress = Math.max(0, Math.min(1, stage - i));
      if (i === current) {
        plot.style.setProperty("--pulse", (progress * 3) % 1);
        plot.style.setProperty("--stage", progress);
        if (route.getPointAtLength) {
          const position = route.getPointAtLength(route.getTotalLength() * progress);
          marker.setAttribute("cx", position.x);
          marker.setAttribute("cy", position.y);
        }
        const intensity = Math.sin(Math.PI * progress);
        plot.style.setProperty("--intensity", intensity);
        card.style.setProperty("--intensity", intensity);
      }
      card.style.setProperty("--progress", progress);
      card.classList.toggle("is-visited", progress === 1);
    });
  }

  const duration = 14000;
  const loss = x => x * x / 2 + .4 * (1 - Math.cos(9.6 * x));
  const gradient = x => x + .4 * 9.6 * Math.sin(9.6 * x);
  const px = x => 460 + 144 * x;
  const py = x => 144 - 22 * loss(x);
  const point = x => `${px(x)} ${py(x)}`;
  const curve = Array.from({ length: 241 }, (_, i) => point(i / 40 - 3));
  const crest = "M" + curve.join(" L");
  document.querySelector("#descent-curve").setAttribute("d", crest);
  document.querySelector("#ridge-outline").setAttribute("d", crest + " L892 160 H28 Z");

  // Break the snow into uneven spurs, each anchored to the sampled loss curve.
  let snow = "", shadow = "";
  for (let i = 0; i < 240; ) {
    const end = Math.min(240, i + 3 + (i * 7 + 3) % 5);
    const x = (i + end) / 80 - 3;
    const depth = (160 - py(x)) * (.22 + .15 * Math.sin(71 * x));
    const drift = -Math.sign(x) * depth;
    const tip = `${px(x) + drift} ${py(x) + depth}`;
    snow += `M${curve[i]} L${tip} l${-drift * .27} ${-depth * .56} L${point(x)} Z`;
    shadow += `M${point(x)} L${px(x) + drift * 1.4} ${py(x) + depth * 1.8} L${curve[end]} Z`;
    i = end;
  }
  document.querySelector("#ridge-snow").setAttribute("d", snow);
  document.querySelector("#ridge-shadow").setAttribute("d", shadow);

  let start = -2.85;
  let path, elapsed, frame, lastTime;

  function draw() {
    // Retime the momentum steps by horizontal distance, one quarter per project.
    const fraction = elapsed / duration;
    syncProjects(fraction);
    const x = start * (1 - fraction);
    reveal.setAttribute("x", Math.min(px(start), px(x)));
    reveal.setAttribute("width", Math.abs(px(x) - px(start)));
    crystal.classList.toggle("is-complete", fraction === 1);
    const index = path.findLastIndex(value => Math.abs(value) >= Math.abs(x));
    drawBeam(px(x) / 920, py(x) / 160);
    star.style.left = `${px(x) / 920 * 100}%`;
    star.style.top = `${py(x) / 160 * 100}%`;
    trail.setAttribute("points", [...path.slice(0, index + 1), x].map(point).join(" "));
    const value = loss(x);
    const label = value > 0 && value < .00005 ? value.toExponential(1) : value.toFixed(4);
    status.textContent = `STEP ${String(index).padStart(2, "0")}   /   LOSS ${label}`;
  }

  function reset() {
    stops.forEach((stop, i) => {
      const x = start * (1 - i / stops.length);
      stop.style.left = `${px(x) / 920 * 100}%`;
      stop.style.top = `${py(x) / 160 * 100}%`;
      stop.classList.toggle("reverse", start > 0);
    });
    // Stagger each pair below the crest, leaving the valley clear for the crystal.
    let prints = "";
    for (let i = 0; i < 20; i++) {
      const x = start * (1 - (i + .5) / 21);
      const next = x - Math.sign(start) * .05;
      prints += `M${px(x)} ${py(x) + 6}l2 0M${px(next)} ${py(next) + 9}l2 0`;
    }
    steps.setAttribute("d", prints);
    path = [start];
    // Momentum carries the descent over local peaks. Stop at the first crossing of zero.
    let velocity = 0;
    let x = start;
    while (path.length < 200) {
      velocity = .99 * velocity - .00025 * gradient(x);
      x += velocity;
      if (x * start <= 0) break;
      path.push(x);
    }
    path.push(0);
    elapsed = 0;
    draw();
  }

  function pause() {
    if (frame != null) window.cancelAnimationFrame(frame);
    frame = null;
    toggle.removeAttribute("data-playing");
    toggle.textContent = elapsed === duration ? "重播" : "继续";
  }

  function advance(time) {
    elapsed = reduceMotionQuery.matches ? duration : Math.min(duration, elapsed + Math.min(time - lastTime, 250));
    lastTime = time;
    draw();
    if (elapsed === duration) pause();
    else frame = window.requestAnimationFrame(advance);
  }

  function play() {
    toggle.textContent = "暂停";
    toggle.setAttribute("data-playing", "");
    if (reduceMotionQuery.matches) advance(0);
    else frame = window.requestAnimationFrame(time => { lastTime = time; advance(time); });
  }

  reset();
  if (reduceMotionQuery.matches) pause();
  else play();
  toggle.addEventListener("click", () => {
    if (frame != null) return pause();
    if (elapsed === duration) reset();
    play();
  });
  stops.forEach((stop, i) => stop.addEventListener("click", () => {
    elapsed = duration * (i + .5) / cards.length;
    pause();
    draw();
    const header = document.querySelector(".site-header");
    if (!header?.getBoundingClientRect) return;
    const clearance = plot.getBoundingClientRect().top - header.getBoundingClientRect().bottom;
    if (clearance < 0) window.scrollBy({ top: clearance - 8, behavior: "instant" });
  }));
  sample.addEventListener("click", () => {
    pause();
    start = -Math.sign(start) * (2.7 + .3 * Math.random());
    reset();
    play();
  });
  reduceMotionQuery.addEventListener("change", () => {
    if (reduceMotionQuery.matches && frame != null) {
      window.cancelAnimationFrame(frame);
      advance(0);
    }
  });
}

setupDescent();

function setupTrialPlot() {
  const buttons = document.querySelectorAll(".trial-switch button");
  const plot = document.querySelector(".trial-plot");
  const result = document.querySelector(".trial-result");
  if (!buttons.length || !plot || !result) return;

  const changes = result.innerHTML;
  const groups = [
    { size: 83, states: ["hit", "hit", "hit"] },
    { size: 17, states: ["miss", "hit", "gain"] },
    { size: 6, states: ["hit", "miss", "loss"] },
    { size: 84, states: ["miss", "miss", "miss"] },
  ];
  const cells = groups.flatMap(({ size, states }) =>
    Array.from({ length: size }, () => ({ element: document.createElement("i"), states }))
  );
  plot.append(...cells.map(cell => cell.element));

  function show(view) {
    buttons.forEach((button, index) => button.setAttribute("aria-pressed", String(index === view)));
    for (const { element, states } of cells) element.dataset.state = states[view];
    const hits = cells.filter(cell => cell.states[view] === "hit").length;
    result.innerHTML = view === 2 ? changes : `<span data-state="hit">${hits} / ${cells.length}</span>`;
  }

  buttons.forEach((button, index) => button.addEventListener("click", () => show(index)));
  show(2);
}

setupTrialPlot();
reduceMotionQuery.addEventListener("change", syncQuoteMotion);
reduceMotionQuery.addEventListener("change", syncMotionPreferences);
pointerQuery.addEventListener("change", syncMotionPreferences);
createTrackList();
setMusicQueueOpen(false);
loadTrack(0, { autoplay: false });
syncQuoteMotion();
syncMotionPreferences();
setupPointerGlass();
setupSectionObserver();
setupIdleTimer();
void syncVisitorCounter();

window.addEventListener("pointerdown", (event) => {
  if (reduceMotionQuery.matches || event.button !== 0 || !event.isPrimary) return;
  if (event.target.closest("input, textarea, select, [contenteditable]")) return;
  const activeSpills = document.querySelectorAll(".click-stars");
  if (activeSpills.length >= 4) activeSpills[0].remove();
  const spill = document.createElement("span");
  spill.className = "click-stars";
  spill.setAttribute("aria-hidden", "true");
  spill.style.left = `${event.clientX}px`;
  spill.style.top = `${event.clientY}px`;
  for (let sector = 0; sector < 8; sector++) {
    const direction = (sector + Math.random()) * 45;
    for (let i = 0; i < 18; i++) {
      const flake = document.createElement("i");
      const angle = i ? direction + (Math.random() - .5) * 40 : direction;
      const delay = i ? i * 8 + Math.random() * 8 - 4 : 0;
      const distance = i < 2 ? 130 + Math.random() * 60 : 14 + 170 * Math.random() ** 1.5 * (1 - delay / 170) ** 2;
      flake.style.setProperty("--angle", `${angle}deg`);
      flake.style.setProperty("--distance", `${distance}px`);
      flake.style.setProperty("--size", `${1.5 + Math.random() * 2.5}px`);
      flake.style.setProperty("--delay", `${delay}ms`);
      flake.style.setProperty("--duration", `${1160 + Math.random() * 580}ms`);
      flake.style.setProperty("--fall", `${80 + Math.random() * 45}px`);
      flake.style.setProperty("--spin", `${(Math.random() - .5) * 520}deg`);
      flake.style.setProperty("--drift", `${(Math.random() < .5 ? -1 : 1) * (16 + Math.random() * 20)}px`);
      spill.append(flake);
    }
  }
  document.body.append(spill);
  const animations = spill.getAnimations({ subtree: true });
  Promise.allSettled(animations.map(animation => animation.finished)).then(() => spill.remove());
}, { passive: true });

function setupSwarm() {
  const canvas = document.querySelector("#swarm");
  if (!canvas?.getContext) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  // Sample matching outlines, fins and folds once in a 500-unit coordinate space.
  const particles = [];
  function sample(d) {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", d);
    const length = path.getTotalLength();
    return fraction => path.getPointAtLength(length * fraction);
  }

  function strand(count, whale, spread = 1.3) {
    const from = sample(whale);
    for (let i = 0; i < count; i++) {
      const u = (i + Math.random()) / count;
      const a = from(u);
      const phase = Math.random() * Math.PI * 2;
      const jitter = spread * Math.random() ** 2;
      particles.push({
        x: a.x + jitter * Math.cos(phase), y: a.y + jitter * Math.sin(phase),
        phase,
        tail: Math.max(0, 1 - a.x / 285) ** 2,
        size: .75 + Math.random() ** 3 * 1.65,
        gold: Math.random() < .11, alpha: spread > 10 ? .32 : .74
      });
    }
  }

  strand(620,
    "M72 -20 C128 19 172 -15 204 -29 Q219 -37 209 -53 Q229 -53 242 -41 C333 -73 480 -69 498 -17 C508 14 437 64 342 57 C204 51 144 38 72 -8 Q39 17 0 1 Q33 0 53 -23 Q38 -38 33 -77 Q78 -61 72 -20Z");
  strand(200,
    "M351 24 C318 44 275 83 198 82 Q256 63 304 17");
  strand(210,
    "M83 -10 Q246 47 350 19 Q449 15 497 -12");
  for (let i = 0; i < 5; i++) {
    strand(75,
      `M340 ${29 + i * 6} Q444 ${24 + i * 9} 495 -6`);
  }
  strand(720,
    "M76 -13 C224 39 316 -47 486 -13", 40);
  strand(330,
    "M204 12 Q362 -12 462 9", 24);
  strand(15, "M397 5 a3 3 0 1 0 .1 0");

  // Side view: a translucent bell, scalloped opening and trailing filaments.
  const colors = ["#94faff", "#67ddff", "#83bcff", "#a49bff", "#c291ff", "#e0afff"];
  let cursor = 0;
  function jelly(x, y, opacity, lag = 0, curl = 0) {
    const p = particles[cursor++];
    p.jx = x;
    p.jy = y;
    p.opacity = opacity;
    p.lag = lag;
    p.curl = curl;
    p.color = colors[Math.min(5, Math.floor((490 - x + Math.abs(y) * .3) / 48 + Math.random()))];
  }
  for (let i = 0; i < 440; i++) {
    const angle = Math.PI * (i / 440 - .5);
    const layer = i % 3 ? 1 : .9;
    jelly(330 + 152 * layer * Math.cos(angle), 116 * layer * Math.sin(angle), layer === 1 ? .82 : .36);
  }
  for (let i = 0; i < 320; i++) {
    const angle = Math.PI * 2 * i / 320;
    jelly(330 + 31 * Math.cos(angle) + 6 * Math.cos(12 * angle), 116 * Math.sin(angle), .8);
  }
  for (let rib = -3; rib <= 3; rib++) {
    for (let i = 0; i < 60; i++) {
      const angle = i / 60 * Math.PI / 2;
      jelly(330 + 145 * Math.cos(angle), rib * 33 * Math.sin(angle), .57);
    }
  }
  [185, 266, 222, 319, 280, 238, 295, 174].forEach((length, i) => {
    for (let j = 0; j < 100; j++) {
      const u = j / 100;
      jelly(330 - length * u, (i - 3.5) * (22 - 7 * u), .81 - .39 * u, u, i * 1.7);
    }
  });
  while (cursor < particles.length) {
    const angle = Math.PI * (Math.random() - .5);
    const r = Math.sqrt(Math.random());
    jelly(330 + 152 * r * Math.cos(angle), 116 * r * Math.sin(angle), .22);
  }

  let width, height, scale, frame, previous, time = 0;
  // Stagger the lanes so the shoal keeps its spacing even through a turn.
  const shoal = [-107, -146, -119, -170, -135, -105, -154, -118, -93].map(y => ({ y, offset: 0 }));
  let pointer;
  function disturb(event) {
    if (document.hidden || reduceMotionQuery.matches) return;
    const rect = canvas.getBoundingClientRect();
    pointer = { x: event.clientX - rect.left, y: event.clientY - rect.top, until: time + .45 };
  }
  window.addEventListener("pointermove", disturb, { passive: true });
  window.addEventListener("pointerdown", disturb, { passive: true });

  function drawShoal(center, level, cycle) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    shoal.forEach((fish, i) => {
      const phase = time * (.94 + i * .045) - i * .8;
      const x = center + ((i - 4) * 59 + 18 * Math.sin(phase)) * scale;
      const y = level + (fish.y + 14 * Math.sin(phase + 1)) * scale;
      let target = 0;
      if (pointer && time < pointer.until) {
        const distance = Math.hypot(x - pointer.x, y - pointer.y);
        target = (y < pointer.y ? -1 : 1) * Math.max(0, 100 - distance) * .72;
      }
      fish.offset += (target - fish.offset) * (target ? .24 : .1);
      const facing = Math.tanh(6 * Math.cos(cycle + (i - 4) * .08));
      const size = Math.min(1.45, Math.max(.66, scale)) * (.68 + (i * 3 % 5) * .12);
      const gold = i % 4 === 1;
      ctx.save();
      ctx.translate(x, y + fish.offset);
      ctx.rotate(facing * (.23 * Math.cos(phase + 1) + (target - fish.offset) * .006));
      ctx.scale(size * facing, size);
      const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, 22);
      halo.addColorStop(0, gold ? "#ffb74050" : "#29bcff55");
      halo.addColorStop(1, "transparent");
      ctx.fillStyle = halo;
      ctx.fillRect(-22, -22, 44, 44);
      ctx.fillStyle = gold ? "#ffda89" : "#94ecff";
      ctx.globalAlpha = .8;
      const flick = 4 * Math.sin(time * 6 + i);
      for (let j = 0; j <= 16; j++) {
        const half = j <= 12 ? 4 * Math.sin(Math.PI * j / 12) : (j - 12) * 1.35;
        const bend = flick * (j / 16) ** 4;
        ctx.fillRect(14 - j * 2, bend - half, 1.5, 1.5);
        ctx.fillRect(14 - j * 2, bend + half, 1.5, 1.5);
      }
      ctx.fillStyle = "#fff";
      ctx.fillRect(8, -.5, 2, 2);
      ctx.restore();
    });
    ctx.restore();
  }

  function draw() {
    ctx.clearRect(0, 0, width, height);
    const cycle = time * Math.PI / 14 - .12;
    const morph = .5 - .5 * Math.cos(Math.PI * Math.min(1, Math.max(0, .5 - Math.cos(cycle + .12) * 1.45)));
    const pulse = time * 2.6;
    const squeeze = (.5 + .5 * Math.cos(pulse)) ** 2;
    const flash = Math.max(0, Math.cos(pulse)) ** 8;
    const beat = time * 2.65;
    const center = width * (.5 + (width < 720 ? .19 : .31) * Math.sin(cycle)) - morph * 13 * scale * Math.sin(pulse);
    const level = height * (width < 720 ? .82 : .875) - 60 * scale * morph + 16 * Math.sin(cycle * 4);
    const facing = Math.tanh(5 * Math.cos(cycle));
    const turn = 1 - facing * facing;
    const drift = 1.4 + 115 * morph * (1 - morph);
    ctx.save();
    ctx.translate(center, level);
    ctx.rotate(-.07 + .045 * Math.sin(cycle * 4));
    ctx.translate(-250 * scale, 0);
    ctx.globalCompositeOperation = "lighter";
    const glow = ctx.createRadialGradient(250 * scale, 0, 0, 250 * scale, 0, 220 * scale);
    glow.addColorStop(0, "rgba(34,177,230,.12)");
    glow.addColorStop(1, "rgba(34,177,230,0)");
    ctx.scale(1, .48);
    ctx.fillStyle = glow;
    ctx.fillRect(70 * scale, -220 * scale, 450 * scale, 440 * scale);
    ctx.scale(1, 1 / .48);
    const sweep = (time * 125) % 820 - 65;
    for (const p of particles) {
      const jx = p.jx + Math.max(0, p.jx - 330) * .15 * squeeze;
      let jy = p.jy * (1 - .29 * squeeze * (1 - p.lag));
      let glowPhase = flash;
      if (morph && p.lag) {
        const wave = pulse - 7 * p.lag;
        jy += p.lag * (23 * Math.sin(wave) + 13 * Math.sin(wave * 1.6 + p.curl));
        glowPhase = Math.max(0, Math.cos(wave)) ** 8;
      }
      const x = p.x + morph * (jx - p.x) + drift * Math.cos(time + p.phase);
      const y = p.y + morph * (jy - p.y) + drift * Math.sin(beat + p.phase)
        + 46 * (1 - morph) * p.tail * Math.sin(beat + p.x * .018);
      const sweepLight = p.alpha > .5 ? Math.max(0, 1 - Math.abs(x - sweep) / 56) ** 2 : 0;
      const light = (1 - morph) * sweepLight + morph * glowPhase * (p.opacity + .22 * p.lag);
      const alpha = (p.alpha + morph * (p.opacity - p.alpha)) * (.72 + .28 * Math.sin(beat + p.phase));
      ctx.globalAlpha = Math.min(1, alpha + light * (.25 + .17 * morph));
      ctx.fillStyle = light > .4 + .15 * morph ? "#e1ffff" : morph * 2 * Math.PI > p.phase ? p.color : p.gold ? "#ffcd71" : "#76e3ff";
      const size = p.size * Math.min(1.35, Math.max(.8, scale)) + light * 1.35;
      const projected = 250 + (x - 250) * facing + turn * (60 + p.size * 42) * Math.cos(p.phase);
      ctx.fillRect(projected * scale, y * scale, size, size);
    }
    for (let i = 0; morph < 1 && i < 260; i++) {
      const age = (i / 260 + time * .21) % 1;
      const y = 40 * Math.sin(beat - 9 * age) + (14 + 55 * age) * Math.sin(i * 72);
      ctx.globalAlpha = .56 * (1 - morph) * (1 - turn) * (1 - age) ** 2;
      ctx.fillStyle = i % 6 ? "#58dcff" : "#ffce86";
      ctx.fillRect((250 - (196 + age * 330) * facing) * scale, (y - 12) * scale, 1.6, 1.6);
    }
    ctx.restore();
    drawShoal(center, level, cycle);
  }

  function tick(now) {
    if (document.hidden) return;
    if (reduceMotionQuery.matches) {
      syncMotionPreferences();
      return;
    }
    const elapsed = now - previous;
    if (elapsed >= 1000 / 30 - .5) {
      time += Math.min(elapsed, 100) / 1000;
      previous = now;
      draw();
    }
    frame = requestAnimationFrame(tick);
  }

  function sync() {
    cancelAnimationFrame(frame);
    if (document.hidden) return;
    pointer = null;
    for (const fish of shoal) fish.offset = 0;
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const ratio = Math.min(devicePixelRatio, 2);
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    scale = Math.min(width * (width < 720 ? .75 : .41), height * .78) / 500;
    draw();
    if (!reduceMotionQuery.matches) {
      previous = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }
  window.addEventListener("resize", sync);
  document.addEventListener("visibilitychange", sync);
  reduceMotionQuery.addEventListener("change", sync);
  sync();
}

setupSwarm();

const court = document.querySelector(".badminton-court");
if (court) {
  const shots = [
    { name: "Clear", curve: [145, 7, 212, 7], x: 262, y: 34, duration: 1250 },
    { name: "Drop", curve: [145, 20, 181, 23], x: 191, y: 40, duration: 820 },
    { name: "Smash", curve: [140, 18, 179, 27], x: 238, y: 48, duration: 175 },
  ];
  const shuttle = court.querySelector(".shuttle");
  const rackets = [court.querySelector(".racket-left"), court.querySelector(".racket-right")];
  const count = document.querySelector(".rally-count");
  let index, rally, contact;
  const animations = [];

  function animate(element, frames, duration, delay = 0) {
    animations.push(element.animate(frames, { duration, delay, fill: "backwards" }));
  }

  function burst(selector, x, y, delay, duration) {
    const origin = `translate(${x}px, ${y}px)`;
    animate(court.querySelector(selector), {
      transform: [`${origin} scale(.25)`, `${origin} scale(1.5)`],
      opacity: [0, 1, 1, 0],
    }, duration, delay);
  }

  stopRally = () => {
    for (const animation of animations) animation.cancel();
    animations.length = 0;
  };

  function racketPose(x, y, angle) {
    return `translate(${x}px, ${y}px) rotate(${angle}deg)`;
  }

  function playShot(next) {
    stopRally();
    index = next;
    const { name, curve: [a, b, c, d], x, y, duration } = shots[index];
    const left = rally % 2;
    const mirror = value => left ? 320 - value : value;
    const receiver = rackets[1 - left];
    const previous = receiver.style.transform;
    const angle = left ? 32 : -32;
    const smash = name === "Smash";
    const [sx, sy] = contact;
    const hitY = smash ? 16 : sy;
    const path = `M${sx} ${hitY}C${mirror(a)} ${b} ${mirror(c)} ${d} ${mirror(x)} ${y}`;
    contact = [mirror(x), y];
    receiver.style.transform = racketPose(mirror(x), y, angle);
    court.querySelector(".shot-name").textContent = name;
    court.querySelector(".shot-path").setAttribute("d", path);
    court.querySelector(".landing").setAttribute("cx", mirror(x));
    shuttle.style.offsetPath = `path("${path}")`;
    count.textContent = `Rally ${rally}`;
    if (!rally || reduceMotionQuery.matches) return;

    const delay = smash ? 80 : 110;
    const arrival = delay + duration;
    const hitter = rackets[left];
    const direction = Math.sign(mirror(x) - sx);
    const swingTime = delay + 180;
    court.querySelector(".strike").style.color = smash ? "#ffda62" : name === "Clear" ? "#96ffef" : "#80dfff";
    animate(hitter, [
      { transform: hitter.style.transform },
      { transform: racketPose(sx - direction * 12, hitY, -angle * .4), offset: delay * .55 / swingTime },
      { transform: racketPose(sx, hitY, -angle), offset: delay / swingTime },
      { transform: racketPose(sx + direction * 17, smash ? 44 : hitY - 8, -angle * 2), offset: (delay + 65) / swingTime },
      { transform: hitter.style.transform },
    ], swingTime);
    burst(".strike", sx, hitY, delay, 240);
    if (smash) {
      animate(court.querySelector(".lift"), { transform: [`translateY(${sy - hitY}px)`, "translateY(0)"] }, delay);
      animate(court.querySelector(".speed-lines"), { opacity: [0, 1, 1, 1, 0] }, duration, delay);
    } else if (name === "Clear") {
      const arc = court.querySelector(".clear-arc");
      arc.setAttribute("d", path);
      animate(arc, { opacity: [0, .9, .6, 0] }, duration, delay);
    } else {
      burst(".drop-ripple", mirror(x), 78, arrival, 540);
    }
    animate(shuttle, {
      offsetDistance: ["0%", "100%"],
      easing: smash ? "ease-out" : "cubic-bezier(.16,.34,.64,.64)",
    }, duration, delay);
    animate(receiver, [
      { transform: previous },
      { transform: racketPose(mirror(x), y, angle * .45), offset: 1 - 140 / arrival },
      { transform: receiver.style.transform },
    ], arrival);
    burst(".catch-ring", mirror(x), y, arrival, 280);
  }

  function resetRally() {
    rally = 0;
    contact = [55, 42];
    rackets[0].style.transform = racketPose(55, 42, 32);
    playShot(0);
  }

  resetRally();
  court.addEventListener("click", () => {
    rally++;
    playShot((index + 1) % shots.length);
  });
  shots.forEach(({ name }, i) => {
    document.querySelector(`[data-shot="${name}"]`).addEventListener("click", () => {
      rally++;
      playShot(i);
    });
  });
  document.querySelector(".rally-reset").addEventListener("click", resetRally);
  reduceMotionQuery.addEventListener("change", stopRally);
}

const postcard = document.querySelector("#postcard-art");
if (postcard) {
  const scenes = document.querySelectorAll("[data-scene]");
  const status = document.querySelector("#postcard-status");
  const palettes = {
    dawn: ["#276986", "#83bdc0", "#ffdfae", "#71b5bd", 0],
    dusk: ["#28345e", "#c57780", "#ffc478", "#bb828a", .38],
    night: ["#08122f", "#243769", "#6688aa", "#536d99", 1],
  };
  scenes.forEach(button => button.addEventListener("click", () => {
    const scene = button.dataset.scene;
    scenes.forEach(option => option.setAttribute("aria-pressed", option === button));
    ["sky", "cloud", "horizon", "water", "stars"].forEach((key, i) => {
      postcard.style.setProperty("--" + key, palettes[scene][i]);
    });
    postcard.style.setProperty("--sun", scene === "night" ? 0 : 1);
    postcard.style.setProperty("--moon", scene === "night" ? 1 : 0);
    postcard.setAttribute("aria-label", "A sailboat passing a lighthouse on the coast at " + scene);
  }));

  const lines = [
    "走得慢些，/才认得回去的路。",
    "风停的时候，/也适合辨认方向。",
    "有些路，走过以后/才知道自己为何出发。",
    "潮水退去，/才看清脚下的礁石。",
    "绕过那道山弯，/我又看见了海。",
    "走了很远才懂，/平常的日子也值得期待。",
    "愿你偶尔停步，/只为看一会儿晚霞。",
    "灯塔只照亮一段，/余下的路，慢慢走。",
    "今天走过的这一小段，/也算数。",
    "真正难得的，/是明天还愿意再试一次。",
    "不必等风向合意，/先把帆修好。",
    "远行教会我的，/是怎样过好寻常的一天。",
  ];
  const changeLine = document.querySelector("#postcard-line-next");
  let remaining = [];
  let current;
  function showNextLine() {
    if (!remaining.length) remaining = lines;
    const choices = remaining.filter(line => line !== current);
    current = choices[Math.floor(Math.random() * choices.length)];
    remaining = remaining.filter(line => line !== current);
    const [first, second] = current.split("/");
    document.querySelector("#postcard-line-first").textContent = first;
    document.querySelector("#postcard-line-second").textContent = second;
    changeLine.setAttribute("aria-label", first + second + " 换一句");
  }
  showNextLine();
  changeLine.addEventListener("click", showNextLine);

  const mark = document.querySelector("#postcard-mark");
  const next = document.querySelector("#postcard-next");
  const contacts = document.querySelectorAll(".social-links [data-stamp]");
  let selected = -1;
  let press;
  function localDate() {
    const now = new Date();
    return [now.getFullYear(), now.getMonth() + 1, now.getDate()]
      .map(value => String(value).padStart(2, "0")).join(".");
  }
  function stamp() {
    next.classList.add("is-stamped");
    const date = localDate();
    document.querySelector("#postcard-date").textContent = date;
    mark.setAttribute("opacity", "1");
    status.textContent = (contacts[selected]?.dataset.stamp ?? "Stamped") + " · " + date;
    press?.cancel();
    if (!reduceMotionQuery.matches) {
      press = mark.animate?.({ transform: ["scale(1.45)", "scale(.96)", "scale(1)"], opacity: [0, 1, 1] },
        { duration: 310, easing: "ease-out" });
    }
  }
  document.querySelector("#postcard-stamp").addEventListener("click", () => {
    stamp();
    showNextLine();
  });

  function selectIcon(index) {
    selected = index;
    contacts.forEach((contact, i) => contact.classList.toggle("is-stamped", i === index));
    const paths = contacts[index].querySelectorAll("svg path");
    document.querySelector("#postcard-icon").replaceChildren(...Array.from(paths, path => path.cloneNode(true)));
    document.querySelector("#postcard-name").textContent = contacts[index].dataset.stamp;
    stamp();
  }
  contacts.forEach((contact, index) => {
    for (const event of ["mouseenter", "focus", "click"]) {
      contact.addEventListener(event, () => selectIcon(index));
    }
  });
  next.addEventListener("click", () => {
    selectIcon((selected + 1) % contacts.length);
    showNextLine();
  });

  const motion = document.querySelector("#postcard-motion");
  motion.addEventListener("click", () => {
    motion.textContent = postcard.classList.toggle("is-paused") ? "Play" : "Pause";
  });

  const flip = document.querySelector("#postcard-flip");
  const back = document.querySelector("#postcard-back");
  const message = document.querySelector("#postcard-message");
  const signature = document.querySelector("#postcard-signature");
  const both = document.querySelector("#postcard-save-both");
  function flipCard() {
    const writing = document.querySelector("#postcard-sheet").classList.toggle("is-reversed");
    document.querySelector("#postcard-front").inert = writing;
    document.querySelector("#postcard-reverse").inert = !writing;
    document.querySelector("#postcard-tools").hidden = writing;
    document.querySelector("#postcard-editor").hidden = !writing;
    document.querySelector("#postcard-postdate").textContent = localDate();
    flip.setAttribute("aria-expanded", writing);
    flip.textContent = writing ? "翻回正面" : "写张明信片";
    status.textContent = "";
    if (writing) writeMessage();
  }
  flip.addEventListener("click", flipCard);

  const card = document.querySelector("#postcard");
  const flight = document.querySelector("#airmail-flight");
  const plane = document.querySelector("#airmail-plane");
  const sweep = document.querySelector("#airmail-sweep");
  const interrupts = ["wheel", "touchstart", "pointerdown", "keydown"];
  let lastDelivery;
  let frame;

  function stopFlight() {
    window.cancelAnimationFrame(frame);
    flight.hidden = true;
    interrupts.forEach(type => window.removeEventListener(type, stopFlight, true));
  }

  function launchMail(event) {
    stopFlight();
    const text = displayedPhrase.lines.join("");
    const start = window.scrollY;
    const h = window.innerHeight;
    const w = window.innerWidth;
    function destination() {
      const rect = card.getBoundingClientRect();
      const ceiling = document.querySelector(".site-header").getBoundingClientRect().bottom + 12;
      const floor = document.querySelector("#music-dock").getBoundingClientRect().top - 12;
      const center = (ceiling + floor) / 2;
      const offset = rect.height <= floor - ceiling
        ? rect.top + rect.height / 2 - center
        : Math.max(rect.top - ceiling, message.getBoundingClientRect().bottom - floor);
      return window.scrollY + offset;
    }
    function deliver() {
      stopFlight();
      if (!message.value || message.value === lastDelivery) {
        message.value = lastDelivery = text;
        writeMessage();
      }
      if (!document.querySelector("#postcard-sheet").classList.contains("is-reversed")) flipCard();
      window.scrollTo({ top: destination(), behavior: "instant" });
      message.focus({ preventScroll: true });
    }
    if (reduceMotionQuery.matches) return deliver();

    const end = destination();
    const target = card.getBoundingClientRect();
    const x = target.left + target.width / 2;
    const y = target.top + start - end + target.height * .43;
    const { left, top, height } = event.currentTarget.getBoundingClientRect();
    const path = `M${left + 25} ${top + height / 2}
      C${w * .95} ${h * .05} ${w * .89} ${h * .66} ${w * .53} ${h * .45}
      S${w * .62} ${h * .09} ${w * .59} ${h * .39}
      Q${w * .57} ${h * .54} ${x} ${y}`;
    sweep.setAttribute("d", path);
    document.querySelector("#airmail-route").setAttribute("d", path);
    plane.style.offsetPath = `path("${path.replace(/\s+/g, " ")}")`;
    flight.hidden = false;
    interrupts.forEach(type => window.addEventListener(type, stopFlight, { capture: true, passive: true }));
    let began;
    function fly(now) {
      began ??= now;
      const t = (now - began) / 1580;
      if (t >= 1 || reduceMotionQuery.matches) return deliver();
      const progress = t * t * (3 - 2 * t);
      window.scrollTo({ top: start + (end - start) * progress, behavior: "instant" });
      plane.style.offsetDistance = t * 100 + "%";
      sweep.style.strokeDashoffset = 1 - t;
      flight.style.opacity = Math.min(1, (1 - t) * 7);
      frame = window.requestAnimationFrame(fly);
    }
    flight.style.opacity = 0;
    frame = window.requestAnimationFrame(fly);
  }
  document.querySelector("#airmail-launch").addEventListener("click", launchMail);
  document.querySelector("#airmail-quote").addEventListener("click", launchMail);

  function writeMessage() {
    const rows = message.value.split("\n").flatMap(line => line.match(/.{1,16}/gsu) || [""]);
    for (let i = 0; i < 4; i++) {
      document.querySelector("#postcard-row-" + i).textContent = rows[i] || "";
    }
    document.querySelector("#postcard-signed").textContent = signature.value;
    both.disabled = rows.length > 4;
    status.textContent = both.disabled ? "寄语超过四行，请缩短后再保存。" : "";
  }
  message.addEventListener("input", writeMessage);
  signature.addEventListener("input", writeMessage);

  const ink = document.querySelector("#postcard-ink");
  const strokes = document.querySelector("#postcard-strokes");
  let pen;
  function draw(event, command) {
    const rect = ink.getBoundingClientRect();
    const x = Math.round(630 + 310 * (event.clientX - rect.left) / rect.width);
    const y = Math.round(260 + 140 * (event.clientY - rect.top) / rect.height);
    if (x < 630 || x > 940 || y < 260 || y > 400) {
      pen = undefined;
      return;
    }
    const segment = command + x + " " + y + (command === "M" ? "h0" : "");
    strokes.setAttribute("d", (strokes.getAttribute("d") || "") + segment);
  }
  ink.addEventListener("pointerdown", event => {
    event.stopPropagation();
    if (pen !== undefined || event.button !== 0) return;
    pen = event.pointerId;
    ink.setPointerCapture(pen);
    draw(event, "M");
  });
  ink.addEventListener("pointermove", event => {
    if (pen === event.pointerId) draw(event, "L");
  });
  ink.addEventListener("lostpointercapture", event => {
    if (pen === event.pointerId) pen = undefined;
  });
  document.querySelector("#postcard-clear").addEventListener("click", () => {
    strokes.setAttribute("d", "");
  });

  async function renderSide(side) {
    const svg = new XMLSerializer().serializeToString(side);
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      return image;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function saveCard(button) {
    button.disabled = true;
    if (button === both) message.readOnly = signature.readOnly = true;
    try {
      const copy = postcard.cloneNode(true);
      const layers = copy.querySelectorAll("[data-tide]");
      postcard.querySelectorAll("[data-tide]").forEach((layer, i) => {
        const { transform, transformOrigin, opacity } = getComputedStyle(layer);
        Object.assign(layers[i].style, { transform, transformOrigin, opacity });
      });
      const sides = button === both ? [copy, back] : [copy];
      const images = await Promise.all(sides.map(renderSide));
      const canvas = document.createElement("canvas");
      canvas.width = 2000;
      canvas.height = 1040 * images.length;
      images.forEach((image, i) => canvas.getContext("2d").drawImage(image, 0, 1040 * i));
      const link = document.createElement("a");
      link.download = button === both ? "Snowstorm-postcard-both.png" : "Snowstorm-postcard.png";
      link.href = canvas.toDataURL("image/png");
      link.click();
      status.textContent = "PNG ready";
    } catch {
      status.textContent = "Could not save PNG. Please try again.";
    } finally {
      if (button === both) message.readOnly = signature.readOnly = false;
      button.disabled = false;
    }
  }
  const save = document.querySelector("#postcard-save");
  save.addEventListener("click", () => saveCard(save));
  both.addEventListener("click", () => saveCard(both));
}

function setupRailJourney() {
  const [journey] = document.querySelectorAll(".rail-journey");
  if (!journey) return;
  const play = journey.querySelector("#rail-play");
  const slider = journey.querySelector("#rail-progress");
  const layers = journey.querySelectorAll("[data-travel]");
  const ambient = journey.querySelector("#rail-ambient");
  let frame, start;
  let visible = typeof IntersectionObserver !== "function";
  let sceneryPaused = false;

  function syncScenery() {
    const running = visible && !document.hidden && !sceneryPaused;
    journey.style.setProperty("--rail-motion", running ? "running" : "paused");
  }

  ambient.onclick = () => {
    sceneryPaused = !sceneryPaused;
    ambient.textContent = sceneryPaused ? "Resume scenery" : "Pause scenery";
    syncScenery();
  };
  syncScenery();

  function paint(percent) {
    const position = percent / 100;
    for (const layer of layers) {
      layer.setAttribute("transform", `translate(${-position * layer.dataset.travel} 0)`);
    }
    journey.style.setProperty("--dusk", position);
    journey.style.setProperty("--distance", percent + "%");
    slider.value = percent;
  }

  function pause() {
    cancelAnimationFrame(frame);
    frame = start = undefined;
    play.textContent = slider.value >= 100 ? "Replay" : "Play";
  }

  function advance(now) {
    start ??= now - slider.value * 240;
    const percent = Math.min(100, (now - start) / 240);
    paint(percent);
    if (percent === 100) pause();
    else frame = requestAnimationFrame(advance);
  }

  play.onclick = () => {
    if (frame !== undefined) return pause();
    if (slider.value >= 100) paint(0);
    play.textContent = "Pause";
    frame = requestAnimationFrame(advance);
  };
  slider.oninput = () => {
    pause();
    paint(slider.value);
  };
  if (typeof IntersectionObserver === "function") {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (!visible) pause();
      syncScenery();
    }).observe(journey);
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause();
    syncScenery();
  });
  paint(slider.value);
}

setupRailJourney();
