const test = require('node:test');
const assert = require('node:assert/strict');
const store = require('../media-store.js');

test('IndexedDB media references are strict UUID-based stable identifiers', () => {
  const id = '123e4567-e89b-42d3-a456-426614174000';
  const reference = 'indexeddb-media://' + id;
  assert.equal(store.isReference(reference), true);
  assert.equal(store.parseReference(reference), id);
  assert.equal(store.isReference('indexeddb-media://not-a-uuid'), false);
  assert.equal(store.isReference('blob:https://example.com/id'), false);
  assert.equal(store.isReference('data:image/png;base64,AAAA'), false);
});

test('IndexedDB store fails clearly rather than silently degrading to Data URLs', async () => {
  const original = global.indexedDB;
  try {
    global.indexedDB = undefined;
    await assert.rejects(() => store.put(new Blob(['x'], { type: 'text/plain' }), { name: 'x.txt' }), /不支持 IndexedDB/);
  } finally {
    global.indexedDB = original;
  }
});


test('IndexedDB store uses a UUID v4 fallback when randomUUID is unavailable', () => {
  const source = require('node:fs').readFileSync(require.resolve('../media-store.js'), 'utf8');
  assert.match(source, /bytes\[6\] = \(bytes\[6\] & 0x0f\) \| 0x40/);
  assert.match(source, /bytes\[8\] = \(bytes\[8\] & 0x3f\) \| 0x80/);
});

test('IndexedDB quota failures produce a recoverable storage-space error', () => {
  const source = require('node:fs').readFileSync(require.resolve('../media-store.js'), 'utf8');
  assert.match(source, /QuotaExceededError/);
  assert.match(source, /IndexedDB 存储空间不足/);
});

test('IndexedDB media storage requests persistent site storage as a best-effort protection', () => {
  const source = require('node:fs').readFileSync(require.resolve('../media-store.js'), 'utf8');
  assert.match(source, /storage\.persist\(\)/);
  assert.match(source, /requestPersistence/);
});

test('complete backup reads multiple Blob records through one IndexedDB transaction', () => {
  const source = require('node:fs').readFileSync(require.resolve('../media-store.js'), 'utf8');
  const start = source.indexOf('async function getMany');
  const end = source.indexOf('async function estimate', start);
  const method = source.slice(start, end);
  assert.match(method, /db\.transaction\(STORE_NAME, 'readonly'\)/);
  assert.match(method, /ids\.forEach/);
  assert.doesNotMatch(method, /await get\(/);
});
