import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");

test("only the two top-level learning collections receive folios and start closed", async () => {
  const html = await read("learning/index.html");
  const collections = html.match(/<details class="learning-collection"[^>]*>/g);
  assert.equal(collections.length, 2);
  for (const tag of collections) assert.doesNotMatch(tag, /\bopen\b/);
  const css = await read("assets/learning-handbook.css");
  assert.match(css, /\.learning-collection > summary::before\s*\{[^}]*counter\(collection, decimal-leading-zero\)/);
  assert.match(css, /\.learning-collection\[open\] > summary\s*\{[^}]*background/);
});

test("research index numbers each link and highlights its corresponding target", async () => {
  const css = await read("assets/research-portfolio.css");
  assert.match(css, /\.portfolio-index a::before\s*\{[^}]*counter\(list-item, decimal-leading-zero\)/);
  const html = await read("research/index.html");
  const links = [...html.matchAll(/href="#([^"]+)"/g)];
  assert.equal(links.length, 3);
  for (const [, id] of links) {
    assert.ok(css.includes('#' + id + ':target) .portfolio-index a[href="#' + id + '"]'));
  }
});

test("journal folios and open-state accents stay within unlocked content", async () => {
  const css = await read("living/journal.css");
  assert.match(css, /#content \.archive-category-index li::before\s*\{[^}]*counter\(list-item, decimal-leading-zero\)/);
  assert.match(css, /#content \.archive-category details\[open\] > summary\s*\{[^}]*background/);
});
