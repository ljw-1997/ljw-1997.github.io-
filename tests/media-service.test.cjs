const test = require('node:test');
const assert = require('node:assert/strict');
const media = require('../media-service.js');

function fakeIndexedDb() {
  const records = new Map();
  const store = {
    put(value) { records.set(value.id, value); },
    get(id) { const request = {}; queueMicrotask(() => { request.result = records.get(id) || null; request.onsuccess?.(); }); return request; },
    delete(id) { records.delete(id); },
    getAll() { const request = {}; queueMicrotask(() => { request.result = Array.from(records.values()); request.onsuccess?.(); }); return request; }
  };
  const db = {
    objectStoreNames: { contains: () => true },
    transaction() {
      const tx = {
        objectStore: () => store,
        set oncomplete(fn) { this._oncomplete = fn; queueMicrotask(() => this._oncomplete?.()); },
        set onerror(fn) { this._onerror = fn; },
        set onabort(fn) { this._onabort = fn; }
      };
      return tx;
    },
    close() {}
  };
  return {
    records,
    open() {
      const request = {};
      queueMicrotask(() => { request.result = db; request.onsuccess?.(); });
      return request;
    }
  };
}

test('media references round-trip UUID and fallback IDs', () => {
  for (const id of ['123e4567-e89b-42d3-a456-426614174000', 'media-test-123']) {
    assert.equal(media.idFromReference(media.referenceFor(id)), id);
  }
  assert.equal(media.idFromReference('https://example.com/file.png'), null);
});

test('legacy Base64 data URL is decoded into a Blob with normalized MIME', () => {
  const blob = media.dataUrlToBlob('data:application/x-zip-compressed;base64,aGVsbG8=');
  assert.equal(blob.type, 'application/zip');
  assert.equal(blob.size, 5);
});

test('legacy Base64 migration writes the media object before returning rewritten references', async () => {
  const fake = fakeIndexedDb();
  const previous = globalThis.indexedDB;
  const modulePath = require.resolve('../media-service.js');
  delete require.cache[modulePath];
  const isolatedMedia = require('../media-service.js');
  globalThis.indexedDB = { open: fake.open };
  try {
    const dataUrl = 'data:image/png;base64,aGVsbG8=';
    const result = await media.migrateInlineDataUrls({
      version: 3,
      notes: [{ id: 'n1', title: 'image', content: `<p><img src="${dataUrl}" /></p><a class="rich-attachment" href="${dataUrl}" download="same.png">file</a>` }]
    });
    assert.equal(result.changed, true);
    assert.equal(result.migratedCount, 1, 'identical data URLs should deduplicate inside one migration');
    assert.match(result.state.notes[0].content, /indexeddb-media:\/\//);
    const reference = result.state.notes[0].content.match(/indexeddb-media:\/\/[^"\s]+/)[0];
    const stored = await media.getByReference(reference);
    assert.ok(stored);
    assert.equal(stored.blob.size, 5);
    assert.equal(await stored.blob.text(), 'hello');
  } finally {
    globalThis.indexedDB = previous;
  }
});

test('malformed legacy Base64 data is rejected without returning a rewritten workspace', async () => {
  await assert.rejects(
    media.migrateInlineDataUrls({ notes: [{ content: '<img src="data:image/png;base64,not base64!">' }] }),
    /无法识别的旧版 Base64/
  );
});

test('failed IndexedDB batch write rejects migration without returning rewritten workspace', async () => {
  const previous = globalThis.indexedDB;
  const modulePath = require.resolve('../media-service.js');
  delete require.cache[modulePath];
  const isolatedMedia = require('../media-service.js');
  globalThis.indexedDB = {
    open() {
      const request = {};
      const db = {
        objectStoreNames: { contains: () => true },
        transaction() {
          return {
            objectStore() { return { put() { throw new Error('simulated quota failure'); } }; },
            set oncomplete(fn) { this._oncomplete = fn; },
            set onerror(fn) { this._onerror = fn; },
            set onabort(fn) { this._onabort = fn; }
          };
        },
        close() {}
      };
      queueMicrotask(() => { request.result = db; request.onsuccess?.(); });
      return request;
    }
  };
  const original = { version: 3, notes: [{ id: 'n1', content: '<img src="data:image/png;base64,aGVsbG8=">' }] };
  try {
    await assert.rejects(isolatedMedia.migrateInlineDataUrls(original), /simulated quota failure/);
    assert.match(original.notes[0].content, /data:image\/png;base64/);
  } finally {
    globalThis.indexedDB = previous;
  }
});
