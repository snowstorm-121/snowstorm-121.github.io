import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync("index.html", "utf8");
const css = readFileSync("assets/homepage/homepage.css", "utf8");
const mobile = css.match(/@media \(max-width: 720px\)\s*\{[\s\S]*?\n\}/)?.[0] ?? "";
const mobileArt = mobile.match(/\.descent::before\s*\{([^}]*)\}/)?.[1] ?? "";

test("The mountain illustration is decorative and leaves all four project stops interactive", () => {
  assert.match(css, /\.descent::before\s*\{(?=[^}]*pointer-events: none)[^}]*alpenglow\.svg/);
  const art = readFileSync("assets/homepage/alpenglow.svg", "utf8");
  assert.doesNotMatch(art, /<script|<foreignObject|href="[^#]/i);
  assert.deepEqual([...html.matchAll(/<button[^>]*data-ridge-stop="(\d)"/g)].map(m => m[1]), ["0", "1", "2", "3"]);
});

test("The mobile mountains extend only to the edges of the 20px gutters", () => {
  assert.match(mobile, /main\s*\{[^}]*width: calc\(100% - 40px\)/);
  assert.match(mobileArt, /inset-inline: -20px;/);
});

test("The mobile sunrise shifts right of the stage diagram without moving the ridge", () => {
  assert.match(mobileArt, /background-position: bottom, 12px center, center;/);
});

test("Phone archive labels clear the full-width floated illustration", () => {
  const cards = css.match(/@media \(max-width: 480px\)\s*\{\s*\.archive-card\s*\{[\s\S]*?\n\}/)?.[0] ?? "";
  assert.match(cards, /\.archive-media\s*\{[^}]*float: right;[^}]*width: 100%/);
  assert.match(cards, /\.archive-card \.card-index\s*\{[^}]*clear: right;/);
});

test("The scroll illustration loads once in the profile and reserves space before startup", () => {
  assert.equal(html.match(/src="\.\/assets\/homepage\/cable.js" defer/g)?.length, 1);
  const profile = html.split('<aside class="bio-side"')[1].split("</aside>")[0];
  assert.match(profile, /id="cable-scene" aria-hidden="true"/);
  assert.match(css, /#cable-scene\s*\{[^}]*aspect-ratio: 2/);
});
