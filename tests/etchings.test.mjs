import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const dir = new URL('../assets/homepage/', import.meta.url);
const css = readFileSync(new URL('homepage.css', dir), 'utf8');

test('each dispatch has a local illustration separate from the stage diagram', () => {
  const names = [...css.matchAll(/--etching: url\("(.+?\.svg)"\)/g)].map(match => match[1]);
  assert.deepEqual(names, ['scholarlens.svg', 'retailflow.svg', 'tooltune.svg', 'pytorch.svg']);
  for (const name of names) {
    const svg = readFileSync(new URL(name, dir), 'utf8');
    assert.match(svg, /<svg [^>]*viewBox=/);
    assert.doesNotMatch(svg, /<(?:script|image|animate)\b|href="https?:/);
  }
  assert.match(css, /\.dispatches a::after\s*\{[^}]*background: var\(--etching\)/);
});

test('flag, hover and keyboard illuminate the same miniature without rotating it', () => {
  const active = css.match(/\.dispatches a:is\(\.is-current, :hover, :focus-visible\)::after\s*\{([^}]*)\}/)?.[1] ?? '';
  assert.match(active, /drop-shadow/);
  assert.doesNotMatch(active, /animation|transform|rotate/);
});
