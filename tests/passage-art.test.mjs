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
