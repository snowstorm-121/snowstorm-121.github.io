import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const asset = name => readFileSync(new URL('../assets/homepage/' + name, import.meta.url), 'utf8');

test('the ticket panorama is a local static illustration', () => {
  const svg = asset('passage-landscape.svg');
  assert.match(svg, /viewBox="0 0 540 204"/);
  assert.doesNotMatch(svg, /<(?:script|image|animate\w*|foreignObject)\b|href="(?!#)/);
  for (const [, id] of svg.matchAll(/(?:href="|url\()#([\w-]+)/g)) assert.ok(svg.includes('id="' + id + '"'), id);
});

test('ticket controls expose focus and selection, with motion opt-in only', () => {
  const css = asset('passage.css');
  assert.match(css, /:focus-visible/);
  assert.match(css, /\[aria-pressed="true"\]/);
  assert.match(css, /overflow-wrap:\s*anywhere/);
  assert.match(css, /prefers-reduced-motion:\s*no-preference\)\s*\{\s*\.passage-print\s*\{\s*animation:/);
});

test('the close control pairs a light glyph and focus ring with a dark chip on the night panorama', () => {
  const css = asset('passage.css');
  const darkClose = css.match(/\[data-reading-theme="dark"\]\s+#passage #passage-close\s*\{([^}]+)\}/);
  assert.ok(darkClose, 'the close button has its own night treatment');
  assert.match(darkClose[1], /\bcolor:\s*#fff2cc\b/);
  assert.match(darkClose[1], /\bbackground:\s*#071b36bf\b/);
  assert.match(css, /#passage #passage-close:focus-visible\s*\{[^}]*outline-offset:\s*-\d+px;[^}]*outline-color:\s*currentColor/);
});

test('the balloon clears the night close button on narrow tickets', () => {
  const css = asset('passage.css');
  assert.match(css, /@container \(width < 400px\)\s*\{\s*\[data-reading-theme="dark"\] \.passage-sky img\s*\{[^}]*left:\s*calc\(66% - 14px\)/);
});

test('short landscape tickets compact the panorama and keep the footer actions aligned', () => {
  const css = asset('passage.css');
  const compact = css.match(/@media \(max-height: 460px\) and \(orientation: landscape\)\s*\{([\s\S]*?)\n\}/);
  assert.ok(compact, 'short landscape viewports have a compact layout');
  assert.match(compact[1], /\.passage-sky\s*\{[^}]*height:\s*10[0-9]px/);
  const body = compact[1].match(/\.passage-body\s*\{[^}]*padding-block:\s*(\d+px)/);
  const next = compact[1].match(/#passage-next\s*\{[^}]*bottom:\s*(\d+px)/);
  assert.ok(body && next, 'the compact layout sets paper padding and the next button offset');
  assert.equal(next[1], body[1], 'both actions align above the paper edge');
});
