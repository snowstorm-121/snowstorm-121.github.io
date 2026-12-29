import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const asset = extension => readFileSync(new URL('../assets/homepage/balloon.' + extension, import.meta.url), 'utf8');

test('balloon can be reused as a self-contained, silent illustration', () => {
  const svg = asset('svg');
  assert.match(svg, /viewBox="0 0 180 240"/);
  assert.doesNotMatch(svg, /<(script|image|text|animate)|href="[^#]/i);
  for (const [, id] of svg.matchAll(/(?:url\(#|href="#)([\w-]+)/g)) {
    assert.ok(svg.includes('id="' + id + '"'), id);
  }
});

test('balloon leaves the active ridge clear and opts into motion', () => {
  const css = asset('css');
  assert.match(css, /:has\(\.ridge-stops \.reverse\)/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /min-width: 44px/);
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\)[\s\S]*animation:/);
});

test('browsers without :has() hide only the balloon opener', () => {
  const css = asset('css');
  assert.match(css, /@supports not selector\(:has\(\*\)\)\s*\{\s*#balloon-open\s*\{\s*display:\s*none;\s*\}\s*\}/);
});
