import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { packLiving } from '../scripts/pack-living.mjs';
import { imageType, unlockIndex } from '../living/crypto.mjs';

const passphrase = crypto.randomUUID().replaceAll('-', '');
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
const key = 'https://private.invalid/original.png';
const image = { tag: 'img', key, alt: '合成图片' };
const nodes = [
  { tag: 'p', children: ['合成正文', { tag: 'a', href: 'https://example.invalid/card', children: ['外链'] }] },
  { tag: 'ol', start: 3, children: [{ tag: 'li', children: [image] }] },
];
const entry = { path: '示例.html', title: '合成文章' };
const group = { id: 'essays', title: '合成分组', label: '示例', description: '测试' };
const empty = { ...group, id: 'books', entries: [] };
const source = {
  groups: [{ ...group, entries: [{ ...entry, nodes }] }, empty],
  async readImage(address) {
    assert.equal(address, key);
    return png;
  },
};

async function workspace(t) {
  const root = await mkdtemp(path.join(tmpdir(), 'living-pack-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return path.join(root, 'vault');
}

async function pack(output) {
  await packLiving({ source, output, passphrase });
  const read = id => readFile(path.join(output, id + '.bin'));
  const bytes = await read('index');
  const { index, open } = await unlockIndex(bytes, passphrase);
  const id = index.groups[0].entries[0].id;
  const article = await read(id);
  const data = JSON.parse(new TextDecoder().decode(await open(id, article)));
  const imageId = data[1].children[0].children[0].id;
  return { bytes, index, open, id, article, data, imageId, picture: await read(imageId) };
}

test('round trip keeps order, empty groups and original bytes without exposing private keys', async t => {
  const output = await workspace(t);
  const { bytes, index, open, id, article, data, imageId, picture } = await pack(output);
  assert.deepEqual(index, { groups: [{ ...group, entries: [{ ...entry, id }] }, empty] });
  const expected = structuredClone(nodes);
  expected[1].children[0].children[0] = { tag: 'img', id: imageId, alt: image.alt };
  assert.deepEqual(data, expected);
  assert.deepEqual(Buffer.from(await open(imageId, picture)), png);
  assert.equal(image.key, key);
  for (const name of [id, imageId]) assert.match(name, /^[a-f0-9]{32}$/);
  assert.deepEqual((await readdir(output)).sort(), ['index.bin', id + '.bin', imageId + '.bin'].sort());
  for (const file of [bytes, article, picture]) {
    for (const marker of [passphrase, key, entry.path, entry.title, group.title, '合成正文', png]) {
      assert.equal(file.includes(marker), false);
    }
  }
  assert.equal(picture.length, 12 + png.length + 16);
  assert.equal(new Set([bytes.subarray(36), article, picture].map(b => b.toString('hex', 0, 12))).size, 3);
});

test('rejects wrong secrets, unknown format, truncation, tampering and switched resources', async t => {
  const { bytes, open, id, article, imageId, picture } = await pack(await workspace(t));
  await assert.rejects(unlockIndex(bytes, passphrase + 'x'));
  await assert.rejects(unlockIndex(bytes.subarray(0, 48), passphrase));
  for (const position of [3, 20, 36, bytes.length - 1]) {
    const damaged = Buffer.from(bytes);
    damaged[position] ^= 1;
    await assert.rejects(unlockIndex(damaged, passphrase));
  }
  await assert.rejects(open(id, picture));
  await assert.rejects(open(imageId, article));
  await assert.rejects(open('../index', article));
  article[12] ^= 1;
  await assert.rejects(open(id, article));
});

test('repacking changes salt, package and object IDs and preserves an existing destination', async t => {
  const output = await workspace(t);
  const a = await pack(output);
  await assert.rejects(packLiving({ source, output, passphrase }));
  assert.deepEqual(await readFile(path.join(output, 'index.bin')), a.bytes);
  const b = await pack(output + '-new');
  assert.notDeepEqual(a.bytes.subarray(4, 20), b.bytes.subarray(4, 20));
  assert.notDeepEqual(a.bytes.subarray(20, 36), b.bytes.subarray(20, 36));
  assert.notEqual(a.id, b.id);
  assert.notEqual(a.imageId, b.imageId);
  await assert.rejects(a.open(a.id, b.article));
});

test('allows only known raster image signatures', () => {
  assert.equal(imageType(png), 'image/png');
  assert.equal(imageType(Buffer.from('ffd8ffe0', 'hex')), 'image/jpeg');
  assert.equal(imageType(Buffer.from('GIF89a')), 'image/gif');
  assert.equal(imageType(Buffer.from('RIFF1234WEBP')), 'image/webp');
  assert.throws(() => imageType(Buffer.from('<svg/>')));
  assert.throws(() => imageType(Buffer.from('RIFF1234WAVE')));
});

test('missing or unsupported images leave no output or staging files', async t => {
  const output = await workspace(t);
  for (const readImage of [async () => { throw Error('missing'); }, async () => Buffer.from('<svg/>')]) {
    await assert.rejects(packLiving({ source: { ...source, readImage }, output, passphrase }));
    assert.deepEqual(await readdir(path.dirname(output)), []);
  }
});

test('rejects invalid secret, unsafe paths, unsupported markup and unsafe links', async t => {
  const output = await workspace(t);
  await assert.rejects(packLiving({ source, output, passphrase: 'short' }));
  for (const bad of [
    { path: '../unsafe.html', nodes },
    { nodes: [{ tag: 'script' }] },
    { nodes: [{ tag: 'p', onclick: 'x' }] },
    { nodes: [{ tag: 'a', href: 'javascript:alert(1)' }] },
    { nodes: [{ tag: 'ol', start: 'foo' }] },
  ]) {
    const groups = [{ ...group, entries: [{ ...entry, ...bad }] }];
    await assert.rejects(packLiving({ source: { ...source, groups }, output, passphrase }));
    assert.deepEqual(await readdir(path.dirname(output)), []);
  }
});

test('read errors do not disclose private source addresses', async t => {
  const output = await workspace(t);
  const readImage = async address => { throw Error('File not found ' + address); };
  await assert.rejects(packLiving({ source: { ...source, readImage }, output, passphrase }), error => {
    assert.equal(error.stack.includes(key), false);
    return true;
  });
});

test('refuses repeated IVs even across different object types', async t => {
  const output = await workspace(t);
  const random = crypto.getRandomValues.bind(crypto);
  t.mock.method(crypto, 'getRandomValues', bytes => bytes.length === 12 ? bytes.fill(1) : random(bytes));
  await assert.rejects(packLiving({ source, output, passphrase }), /Repeated vault IV/);
  assert.deepEqual(await readdir(path.dirname(output)), []);
});

test('LV01 index interoperates with fixed Web Crypto parameters and binds plaintext SHA-256 digests', async t => {
  const { bytes, id, data, imageId } = await pack(await workspace(t));
  assert.equal(bytes.toString('ascii', 0, 4), 'LV01');
  const base = await crypto.subtle.importKey('raw', Buffer.from(passphrase), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: bytes.subarray(4, 20), iterations: 600000, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['decrypt'],
  );
  const params = {
    name: 'AES-GCM', iv: bytes.subarray(36, 48), tagLength: 128,
    additionalData: Buffer.concat([bytes.subarray(0, 36), Buffer.from('index')]),
  };
  const raw = await crypto.subtle.decrypt(params, key, bytes.subarray(48));
  const { digests } = JSON.parse(Buffer.from(raw).toString());
  for (const [objectId, plain] of [[id, Buffer.from(JSON.stringify(data))], [imageId, png]]) {
    const hash = await crypto.subtle.digest('SHA-256', plain);
    assert.equal(digests[objectId], Buffer.from(hash).toString('hex'));
  }
});

test('accepts ten Unicode characters and rejects nine', async t => {
  const output = await workspace(t);
  await assert.rejects(packLiving({ source, output, passphrase: '月'.repeat(9) }));
  const secret = '月'.repeat(10);
  await packLiving({ source, output, passphrase: secret });
  const { index } = await unlockIndex(await readFile(path.join(output, 'index.bin')), secret);
  assert.equal(index.groups[0].entries[0].title, entry.title);
});
