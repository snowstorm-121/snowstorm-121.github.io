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

test('the short split hero lifts the balloon clear of the music dock', () => {
  const css = asset('css');
  const compact = css.match(/@media \(min-width: 721px\) and \(max-width: 940px\) and \(max-height: 420px\)\s*\{\s*#balloon-open\s*\{([^}]+)\}/);
  assert.ok(compact, 'the short split hero has a balloon override');
  assert.match(compact[1], /\btop:\s*-15px;/);
  assert.match(compact[1], /\bwidth:\s*44px;/);
});
