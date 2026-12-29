import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const home = readFileSync(new URL("../index.html", import.meta.url), "utf8");

test("the mountain and archive open one reading ticket, without a placeholder link", () => {
  const openers = [...home.matchAll(/<button [^>]*class="passage-open"[^>]*>/g)];
  assert.equal(openers.length, 2);
  for (const [i, id] of ["balloon-open", "archive-pass"].entries()) {
    const button = openers[i][0];
    assert.ok(button.includes('id="' + id + '"'));
    assert.match(button, /type="button"/);
    assert.match(button, /aria-haspopup="dialog"/);
    assert.match(button, /aria-controls="passage"/);
    assert.match(button, /\bhidden\b/);
  }
  assert.ok(home.indexOf('id="balloon-open"') > home.indexOf('class="ridge-stops"'));
  assert.ok(home.indexOf('id="balloon-open"') < home.indexOf('class="dispatches"'));
  assert.ok(home.indexOf('id="archive-pass"') > home.indexOf('id="archive-title"'));
  assert.ok(home.indexOf('id="archive-pass"') < home.indexOf('class="archive-grid"'));
  assert.equal(home.match(/<dialog id="passage" aria-labelledby="passage-title">/g)?.length, 1);
  assert.ok(home.includes('src="./assets/homepage/passage.js" defer'));
});

test("time options select one budget and the article link starts inert", () => {
  const ticket = home.match(/<dialog id="passage"[\s\S]*?<\/dialog>/)?.[0] || "";
  const limits = [...ticket.matchAll(/data-limit="(\d+)" aria-pressed="(true|false)"/g)];
  assert.deepEqual(limits.map(m => m.slice(1)), [["5", "false"], ["10", "true"], ["0", "false"]]);
  assert.match(ticket, /id="passage-result" aria-live="polite" aria-atomic="true"/);
  assert.match(home, /<template id="passage-template">[\s\S]*?<a class="passage-read">/);
});
