import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

function setup(width = 1200, reduced = false, height = 800) {
  const frames = new Map();
  let id = 0, time = 0;
  const window = Object.assign(new EventTarget(), { innerWidth: width, innerHeight: height });
  const motion = Object.assign(new EventTarget(), { matches: reduced });
  const identity = { top: 0, height: 2400 };
  const scene = { top: 700, height: 200 };
  const attrs = {};
  const host = {
    getBoundingClientRect: () => scene,
    querySelector: selector => ({ setAttribute: (name, value) => { attrs[selector] = value; } }),
  };
  vm.runInNewContext(readFileSync("assets/homepage/cable.js", "utf8"), {
    document: { querySelector: selector => selector === "#cable-scene" ? host : { getBoundingClientRect: () => identity } },
    window, matchMedia: () => motion,
    requestAnimationFrame: fn => { frames.set(++id, fn); return id; },
    cancelAnimationFrame: key => frames.delete(key),
  });
  function tick() {
    time += 16;
    const queued = [...frames.values()];
    frames.clear();
    queued.forEach(fn => fn(time));
  }
  const scroll = () => { window.dispatchEvent(new Event("scroll")); tick(); };
  const position = () => attrs["#cable-rider"].match(/[\d.]+/g).map(Number);
  const angle = () => Number(attrs["#cable-cabin"].slice(7, -1));
  tick();
  return { identity, scene, motion, frames, tick, scroll, position, angle };
}

test("cable descends with the biography, follows its sag and settles after scrolling", () => {
  const { identity, frames, tick, scroll, position, angle } = setup();
  const [x, y] = position();
  assert.equal(frames.size, 0);
  identity.top = -800;
  scroll();
  const [midX, midY] = position();
  assert.ok(angle() > 0);
  identity.top = -1600;
  scroll();
  const [endX, endY] = position();
  assert.ok(x > 20 && x < midX && midX < endX && endX < 355);
  assert.ok(y < midY && midY < endY && midY > (y + endY) / 2);
  identity.top = -2000;
  scroll();
  assert.deepEqual(position(), [endX, endY]);
  for (let i = 0; i < 150; i++) tick();
  assert.equal(angle(), 0);
  assert.equal(frames.size, 0);
  identity.top = 100;
  scroll();
  assert.deepEqual(position(), [x, y]);
  assert.ok(angle() < 0);
});

test("on small screens the scene itself drives the ride, with live reduced-motion support", () => {
  const { scene, motion, frames, scroll, position, angle } = setup(720, true);
  const still = position();
  scene.top = 600;
  scroll();
  assert.deepEqual(position(), still);
  assert.equal(frames.size, 0);
  motion.matches = false;
  motion.dispatchEvent(new Event("change"));
  scroll();
  const [x] = position();
  scene.top = 100;
  scroll();
  assert.ok(x < still[0] && position()[0] > still[0]);
  assert.ok(frames.size);
  motion.matches = true;
  motion.dispatchEvent(new Event("change"));
  assert.deepEqual(position(), still);
  assert.equal(angle(), 0);
  assert.equal(frames.size, 0);
});

test("short landscape screens follow the unpinned scene through the viewport", () => {
  const { scene, scroll, position } = setup(844, false, 390);
  const [start] = position();
  scene.top = 95;
  scroll();
  const [middle] = position();
  scene.top = -45;
  scroll();
  assert.ok(start < middle && middle < position()[0]);
});
