import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const html = await readFile(new URL("../living/index.html", import.meta.url), "utf8");
const css = await readFile(new URL("../living/journal.css", import.meta.url), "utf8");

test("weather is a labelled native radio group outside the unlock form", () => {
  const cover = html.split('<form id="unlock"')[0];
  const group = cover.match(/<fieldset class="journal-weather">([\s\S]*?)<\/fieldset>/)?.[1];
  assert.match(group, /<legend>窗外天气<\/legend>/);
  for (const [id, title] of [["sun", "晴"], ["rain", "雨"], ["snow", "雪"]]) {
    assert.ok(group.includes(`type="radio" name="weather" id="weather-${id}"`));
    assert.match(group, new RegExp(`<label for="weather-${id}">.*${title}</label>`));
    assert.ok(css.includes(`#weather-${id}:checked`));
  }
  assert.equal(group.match(/ checked/g)?.length, 1);
  assert.match(css, /input:focus-visible \+ label/);
});

test("window art is decorative, limited to locked mode, and motion is opt-in", () => {
  assert.match(html, /<svg class="journal-window" aria-hidden="true"/);
  assert.doesNotMatch(html, / style=| on\w+=/);
  assert.match(css, /:has\(#unlock\[hidden\]\) .*journal-weather/);
  const motion = css.indexOf("@media (prefers-reduced-motion: no-preference)");
  assert.ok(motion > 0 && css.indexOf("animation:") > motion);
});
