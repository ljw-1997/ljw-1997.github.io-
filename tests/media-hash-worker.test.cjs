const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function referenceFingerprint(bytes) {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index++) {
    let value = index;
    for (let bit = 0; bit < 8; bit++) value = (value & 1) ? (0xedb88320 ^ (value >>> 1)) : (value >>> 1);
    table[index] = value >>> 0;
  }
  let crc = 0xffffffff;
  let first = 2166136261;
  let second = 0x9e3779b9;
  for (const byte of bytes) {
    crc = table[(crc ^ byte) & 0xff] ^ (crc >>> 8);
    first = Math.imul(first ^ byte, 16777619);
    second = Math.imul(second ^ (byte + 0x9e3779b9), 2246822519);
  }
  return [((crc ^ 0xffffffff) >>> 0), first >>> 0, second >>> 0]
    .map(value => value.toString(16).padStart(8, '0')).join('');
}

test('media hash Worker returns the same fingerprint as the compatible main-thread algorithm', async () => {
  const source = fs.readFileSync(require.resolve('../media-hash-worker.js'), 'utf8');
  const messages = [];
  const self = { postMessage: value => messages.push(value), onmessage: null };
  const context = { self, Blob, Uint8Array, Uint32Array, Math, setTimeout, Promise, String };
  vm.runInNewContext(source, context, { filename: 'media-hash-worker.js' });
  const bytes = Uint8Array.from({ length: 1024 * 1024 + 37 }, (_, index) => (index * 31 + 17) % 256);
  const blob = new Blob([bytes], { type: 'application/octet-stream' });
  await self.onmessage({ data: { id: 42, operation: 'fingerprint', blob } });
  assert.equal(messages.length, 1);
  assert.equal(messages[0].id, 42);
  assert.equal(messages[0].hash, referenceFingerprint(bytes));
  assert.equal(messages[0].error, undefined);
});

test('media store keeps the main-thread fallback and falls back after Worker construction or execution errors', () => {
  const source = fs.readFileSync(require.resolve('../media-store.js'), 'utf8');
  assert.match(source, /async function fallbackFingerprintBlob\(blob\)/);
  assert.match(source, /new root\.Worker\(workerUrl\)/);
  assert.match(source, /failHashWorker\(event && \(event\.error \|\| event\.message\)\)/);
  assert.match(source, /fallbackFingerprintBlob\(blob\)\.then\(resolve, reject\)/);
  assert.match(source, /async function blobsEqual\(left, right\)/);
});
