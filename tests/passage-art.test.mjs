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
