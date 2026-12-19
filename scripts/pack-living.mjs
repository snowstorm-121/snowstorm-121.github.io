import { mkdir, mkdtemp, readFile, rename, rm, rmdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { deriveKey, digest, imageType, newHeader, parameters, unlockIndex } from '../living/crypto.mjs';

const tags = new Set('p img br a li strong div ol hr h2 h3 ul em h4 blockquote'.split(' '));
const json = value => Buffer.from(JSON.stringify(value));

function check(valid) {
  if (!valid) throw Error('Invalid living source');
}

async function encodeNodes(nodes, saveImage) {
  check(Array.isArray(nodes));
  const result = [];
  for (const node of nodes) {
    if (typeof node === 'string') {
      result.push(node);
      continue;
    }
    const { tag, href, start, key, alt, children } = node;
    check(tags.has(tag));
    const item = { tag };
    if (tag === 'img') {
      check(Object.keys(node).every(name => ['tag', 'key', 'alt'].includes(name)));
      check(typeof key === 'string' && key && (alt === undefined || typeof alt === 'string'));
      item.id = await saveImage(key);
      item.alt = alt ?? '';
    } else {
      if (tag === 'a') {
        check(typeof href === 'string' && URL.canParse(href) && new URL(href).protocol === 'https:');
        item.href = href;
      }
      if (tag === 'ol' && start !== undefined) {
        check(Number.isSafeInteger(start));
        item.start = start;
      }
      if (children !== undefined) {
        check(tag !== 'hr' && tag !== 'br');
        item.children = await encodeNodes(children, saveImage);
      }
      check(Object.keys(node).every(name => Object.hasOwn(item, name)));
    }
    result.push(item);
  }
  return result;
}

export async function packLiving({ source, output, passphrase }) {
  if (typeof passphrase !== 'string' || !/^[A-Za-z0-9]{24,}$/.test(passphrase)) throw Error('Invalid passphrase');
  const header = newHeader();
  const key = await deriveKey(header, passphrase, 'encrypt');
  const ivs = new Set();
  const digests = {};
  const groups = [];
  const paths = new Set();
  const staging = await mkdtemp(path.join(path.dirname(output), '.living-'));
  const file = id => path.join(staging, id + '.bin');

  async function save(data, id = crypto.getRandomValues(Buffer.alloc(16)).toString('hex')) {
    const iv = crypto.getRandomValues(Buffer.alloc(12));
    const nonce = iv.toString('hex');
    if (ivs.has(nonce)) throw Error('Repeated vault IV');
    ivs.add(nonce);
    if (id !== 'index') digests[id] = await digest(data);
    const encrypted = await crypto.subtle.encrypt(parameters(header, id, iv), key, data);
    const parts = id === 'index' ? [header, iv] : [iv];
    await writeFile(file(id), Buffer.concat([...parts, Buffer.from(encrypted)]), { flag: 'wx' });
    return id;
  }

  async function saveImage(address) {
    let bytes;
    try {
      bytes = await source.readImage(address);
    } catch {
      throw Error('Unable to read source image');
    }
    check(bytes instanceof Uint8Array);
    imageType(bytes);
    return save(bytes);
  }

  try {
    for (const { id, title, label, description, entries } of source.groups) {
      check([id, title, label, description].every(value => typeof value === 'string'));
      check(id && !groups.some(group => group.id === id));
      const group = { id, title, label, description, entries: [] };
      for (const { path, title, nodes } of entries) {
        check(typeof path === 'string' && /^[^/\\?#%\x00-\x1f]+\.html$/.test(path));
        check(path !== 'index.html' && !paths.has(path) && typeof title === 'string');
        paths.add(path);
        const article = await encodeNodes(nodes, saveImage);
        group.entries.push({ path, title, id: await save(json(article)) });
      }
      groups.push(group);
    }
    await save(json({ groups, digests }), 'index');

    // Verify from disk through the reader's code before publishing any file.
    const { open } = await unlockIndex(await readFile(file('index')), passphrase);
    for (const id of Object.keys(digests)) await open(id, await readFile(file(id)));

    // Reserve a new destination, then atomically replace our empty directory on POSIX.
    await mkdir(output);
    try {
      await rename(staging, output);
    } catch (error) {
      await rmdir(output);
      throw error;
    }
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}
