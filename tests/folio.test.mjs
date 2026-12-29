import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync("index.html", "utf8");
const css = readFileSync("assets/homepage/homepage.css", "utf8");

test("The mountain illustration is decorative and leaves all four project stops interactive", () => {
  assert.match(css, /\.descent::before\s*\{(?=[^}]*pointer-events: none)[^}]*alpenglow\.svg/);
  const art = readFileSync("assets/homepage/alpenglow.svg", "utf8");
  assert.doesNotMatch(art, /<script|<foreignObject|href="[^#]/i);
  assert.deepEqual([...html.matchAll(/<button[^>]*data-ridge-stop="(\d)"/g)].map(m => m[1]), ["0", "1", "2", "3"]);
});

test("The scroll illustration loads once in the profile and reserves space before startup", () => {
  assert.equal(html.match(/src="\.\/assets\/homepage\/cable.js" defer/g)?.length, 1);
  const profile = html.split('<aside class="bio-side"')[1].split("</aside>")[0];
  assert.match(profile, /id="cable-scene" aria-hidden="true"/);
  assert.match(css, /#cable-scene\s*\{[^}]*aspect-ratio: 2/);
});
