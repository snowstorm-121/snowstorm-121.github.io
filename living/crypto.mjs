// LV01 fixes the algorithm suite. The index starts with version (4), salt (16)
// and package ID (16). Each record then holds IV (12), ciphertext and tag (16).
const encoder = new TextEncoder();
const version = encoder.encode('LV01');
const headerSize = 36;

function startsWith(bytes, signature) {
  return signature.every((value, i) => value === bytes[i]);
}

export function imageType(bytes) {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(bytes, [137, 80, 78, 71, 13, 10, 26, 10])) return 'image/png';
  const prefix = String.fromCharCode(...bytes.subarray(0, 12));
  if (/^GIF8[79]a/.test(prefix)) return 'image/gif';
  if (prefix.startsWith('RIFF') && prefix.slice(8) === 'WEBP') return 'image/webp';
  throw Error('Unsupported image format');
}

export function newHeader() {
  const header = crypto.getRandomValues(new Uint8Array(headerSize));
  header.set(version);
  return header;
}

export async function deriveKey(header, passphrase, usage) {
  const base = await crypto.subtle.importKey('raw', encoder.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: header.subarray(4, 20), iterations: 600000, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, [usage],
  );
}

export function parameters(header, id, iv) {
  const additionalData = new Uint8Array([...header, ...encoder.encode(id)]);
  return { name: 'AES-GCM', additionalData, iv, tagLength: 128 };
}

export async function digest(bytes) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function unlockIndex(bytes, passphrase) {
  const file = new Uint8Array(bytes);
  if (!startsWith(file, version) || file.length < headerSize + 28) throw Error('Invalid vault header');
  const header = file.subarray(0, headerSize);
  const key = await deriveKey(header, passphrase, 'decrypt');

  async function decrypt(id, record) {
    if (record.length < 28) throw Error('Incomplete vault record');
    const params = parameters(header, id, record.subarray(0, 12));
    return new Uint8Array(await crypto.subtle.decrypt(params, key, record.subarray(12)));
  }

  const plain = await decrypt('index', file.subarray(headerSize));
  const { groups, digests } = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(plain));
  async function open(id, data) {
    if (!/^[a-f0-9]{32}$/.test(id) || !Object.hasOwn(digests, id)) throw Error('Unknown vault object');
    const result = await decrypt(id, data instanceof Uint8Array ? data : new Uint8Array(data));
    if (await digest(result) !== digests[id]) throw Error('Vault digest mismatch');
    return result;
  }
  return { index: { groups }, open };
}
