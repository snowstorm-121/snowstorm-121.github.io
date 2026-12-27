// After committing public article changes, run node scripts/build-archive-index.mjs.
// Use node scripts/build-archive-index.mjs --check to detect stale assets without writing.
import { execFileSync } from 'node:child_process';
import { existsSync, globSync, readFileSync, writeFileSync } from 'node:fs';
import MarkdownIt from 'markdown-it';

const root = new URL('../', import.meta.url);
const { unescapeAll } = new MarkdownIt().utils;

// The static templates escape literal angle brackets. Decode only after stripping tags.
function plainText(html) {
  return html.replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(nav|script|style|annotation|h1)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<\/?(?:span|strong|em|a|code|s|small)\b[^>]*>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(?:#x?[\da-f]+|[a-z][\da-z]*);/gi, entity => unescapeAll(entity))
    .replace(/\/(?:Users|home)\/[^\s]+/g, '…')
    .replace(/\s+/g, ' ').trim();
}

export function extractArticle(html) {
  const title = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1];
  const body = html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)?.[1];
  if (!title || !body) throw new Error('Missing article or title');
  return { title: plainText(title), body: plainText(body) };
}

export function countWords(text) {
  return text.match(/\p{Script=Han}|[[\p{L}\p{N}]--\p{Script=Han}]+/gv)?.length ?? 0;
}

function git(...args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
}

// A shallow boundary can hide earlier edits even when the parent is available locally.
function lastModified(file, boundaries, revision = 'HEAD') {
  const [commit, updated] = git('log', '-1', '--format=%H %cI', revision, '--', file).split(' ');
  if (!updated) throw new Error(`Missing Git history for ${file}`);
  if (!boundaries.has(commit)) return updated;
  const parent = git('cat-file', '-p', commit).match(/^parent ([a-f0-9]+)$/m)?.[1];
  if (!parent) return updated;
  if (git('diff', '--name-only', parent, commit, '--', file)) return updated;
  return lastModified(file, boundaries, parent);
}

if (import.meta.main) {
  const shallow = git('rev-parse', '--path-format=absolute', '--git-path', 'shallow');
  const boundaries = new Set(existsSync(shallow) ? readFileSync(shallow, 'utf8').trim().split('\n') : []);
  const files = globSync([
    'learning/pytorch/notes/*/*.html',
    'learning/datawhale/*/*/index.html',
    'research/{tooltune,scholarlens,retailflow}/index.html',
  ], { cwd: root }).sort();
  const text = {};
  const index = files.map(file => {
    const url = '/' + file.replace(/\/index\.html$/, '/');
    const { title, body } = extractArticle(readFileSync(new URL(file, root), 'utf8'));
    const updated = lastModified(file, boundaries);
    text[url] = body;
    const words = countWords(body);
    return { url, title, updated, words, minutes: Math.max(1, Math.ceil(words / 350)) };
  });
  for (const [name, data] of Object.entries({ index, text })) {
    const asset = new URL(`assets/archive-${name}.json`, root);
    const json = JSON.stringify(data) + '\n';
    if (process.argv.includes('--check')) {
      if (readFileSync(asset, 'utf8') !== json) throw new Error(`Stale archive-${name}.json`);
    } else {
      writeFileSync(asset, json);
    }
  }
}
