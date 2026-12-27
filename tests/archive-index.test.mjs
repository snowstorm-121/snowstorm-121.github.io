import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { extractArticle, countWords } from '../scripts/build-archive-index.mjs';

test('extracts only public article prose, keeping inline words and one formula copy', () => {
  const html = `<header>cover</header><article><h1>A &amp; <span>B</span></h1>
    <nav>next</nav><p>Py<strong>Torch</strong> &#x4e2d; &lt;x&gt;</p>
    <math><mi>x</mi><annotation>x</annotation></math>
    <script>hidden()</script><img src="data:image/png;base64,abc"></article>outside`;
  assert.deepEqual(extractArticle(html), { title: 'A & B', body: 'PyTorch 中 <x> x' });
  assert.equal(countWords('中文A1B2，αβ / 20.5 𠮷!'), 7);
});

test('published index and searchable text match the public HTML and Git history', () => {
  execFileSync(process.execPath, ['scripts/build-archive-index.mjs', '--check'], {
    cwd: new URL('../', import.meta.url),
  });
  const read = name => JSON.parse(readFileSync(new URL(`../assets/archive-${name}.json`, import.meta.url), 'utf8'));
  const entries = read('index');
  const text = read('text');
  assert.deepEqual(Object.keys(text), entries.map(entry => entry.url));
  for (const [prefix, size] of [['/learning/pytorch/notes/', 32], ['/learning/datawhale/', 9], ['/research/', 3]]) {
    assert.equal(entries.filter(entry => entry.url.startsWith(prefix)).length, size);
  }
  assert.equal(entries.find(entry => entry.url === '/research/scholarlens/').title, 'ScholarLens · 研知');
  for (const { url, updated, words, minutes } of entries) {
    assert.equal(url, decodeURIComponent(url));
    assert.ok(Number.isFinite(Date.parse(updated)));
    assert.doesNotMatch(text[url], /\/(?:Users|home)\/|data:image\/|<annotation\b|<article\b|返回学习档案/);
    assert.equal(words, countWords(text[url]));
    assert.equal(minutes, Math.max(1, Math.ceil(words / 350)));
  }
});
