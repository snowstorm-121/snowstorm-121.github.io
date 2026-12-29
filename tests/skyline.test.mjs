import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const dir = new URL('../assets/homepage/', import.meta.url);
const css = readFileSync(new URL('skyline.css', dir), 'utf8');

test('the sky sits behind the interactive descent and cannot intercept input', () => {
  const layer = css.match(/\.origin-declaration::before\s*\{([^}]+)/)?.[1] ?? '';
  assert.match(layer, /pointer-events:\s*none/);
  assert.match(layer, /z-index:\s*-1/);
  assert.match(layer, /position:\s*absolute/);
});

test('both illustrated skies remain static with reduced motion', () => {
  assert.doesNotMatch(css, /(?:animation|transition)\s*:/);
  for (const name of ['cirrus', 'aurora']) {
    assert.ok(css.includes('./' + name + '.svg'));
    const svg = readFileSync(new URL(name + '.svg', dir), 'utf8');
    assert.doesNotMatch(svg, /<(?:animate\w*|set|script|image)\b/);
  }
});
