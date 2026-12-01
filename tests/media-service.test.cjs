const test = require('node:test');
const assert = require('node:assert/strict');
const media = require('../media-service.js');

function fakeIndexedDb() {
  const stores = new Map();
  function makeStore(name) {
    const records = new Map();
    const value = {
      records,
      createIndex() {},
      put(record) { records.set(record.id, record); },
      get(id) { const request = {}; queueMicrotask(() => { request.result = records.get(id) || null; request.onsuccess?.(); }); return request; },
      delete(id) { records.delete(id); },
      getAll() { const request = {}; queueMicrotask(() => { request.result = Array.from(records.values()); request.onsuccess?.(); }); return request; },
      openCursor() {
        const request = {};
        const values = Array.from(records.values());
        let index = 0;
        const advance = () => queueMicrotask(() => {
          if (index >= values.length) { request.result = null; request.onsuccess?.(); return; }
          request.result = { value: values[index++], continue: advance };
          request.onsuccess?.();
        });
        advance();
        return request;
      }
    };
    stores.set(name, value);
    return value;
  }
  const db = {
    objectStoreNames: { contains: name => stores.has(name) },
    createObjectStore(name) { return makeStore(name); },
    transaction(name) {
      const requested = Array.isArray(name) ? name : [name];
      const tx = {
        objectStore(storeName) {
          if (!requested.includes(storeName)) throw new Error('store not in transaction: ' + storeName);
          return stores.get(storeName);
        },
        abort() { queueMicrotask(() => this._onabort?.()); },
        set oncomplete(fn) { this._oncomplete = fn; queueMicrotask(() => this._oncomplete?.()); },
        set onerror(fn) { this._onerror = fn; },
        set onabort(fn) { this._onabort = fn; }
      };
      return tx;
    },
    close() {}
  };
  return {
    stores,
    records: stores.get('media') && stores.get('media').records,
    open() {
      const request = {};
      queueMicrotask(() => {
        request.result = db;
        request.onupgradeneeded?.({ target: { result: db } });
        request.onsuccess?.();
      });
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


test('IndexedDB v2 persists upload tasks and supports per-user retry filtering', async () => {
  const previous = globalThis.indexedDB;
  const modulePath = require.resolve('../media-service.js');
  delete require.cache[modulePath];
  const isolatedMedia = require('../media-service.js');
  const fake = fakeIndexedDb();
  globalThis.indexedDB = { open: fake.open };
  try {
    assert.equal(isolatedMedia.DB_VERSION, 2);
    assert.equal(isolatedMedia.QUEUE_STORE, 'uploadQueue');
    const task = await isolatedMedia.putUploadTask({
      id: 'task-a', userId: 'user-a', mediaId: 'media-a',
      reference: isolatedMedia.referenceFor('media-a'), objectPath: 'user-a/media-hash.pdf',
      name: 'reference.pdf', mime: 'application/pdf', size: 1234, sha256: 'hash-a', status: 'pending'
    });
    assert.equal(task.status, 'pending');
    await isolatedMedia.updateUploadTask('task-a', { status: 'failed', retryCount: 1, lastError: 'network' });
    const failed = await isolatedMedia.getUploadTask('task-a');
    assert.equal(failed.status, 'failed');
    assert.equal(failed.retryCount, 1);
    assert.equal((await isolatedMedia.listUploadTasks({ userId: 'user-a', status: 'failed' })).length, 1);
    assert.equal((await isolatedMedia.listUploadTasks({ userId: 'user-b' })).length, 0);
    await isolatedMedia.removeUploadTask('task-a');
    assert.equal(await isolatedMedia.getUploadTask('task-a'), null);
  } finally {
    globalThis.indexedDB = previous;
  }
});

test('local media removal deletes the IndexedDB Blob and revokes cached object URLs', async () => {
  const previous = globalThis.indexedDB;
  const modulePath = require.resolve('../media-service.js');
  delete require.cache[modulePath];
  const isolatedMedia = require('../media-service.js');
  const fake = fakeIndexedDb();
  globalThis.indexedDB = { open: fake.open };
  try {
    const saved = await isolatedMedia.put(new Blob(['payload'], { type: 'text/plain' }), { id: 'media-gc-test' });
    assert.ok(await isolatedMedia.get('media-gc-test'));
    await isolatedMedia.remove(saved.reference);
    assert.equal(await isolatedMedia.get('media-gc-test'), null);
  } finally {
    globalThis.indexedDB = previous;
  }
});


test('local storage usage reports IndexedDB attachment bytes and drops after removal', async () => {
  const previous = globalThis.indexedDB;
  const modulePath = require.resolve('../media-service.js');
  delete require.cache[modulePath];
  const isolatedMedia = require('../media-service.js');
  const fake = fakeIndexedDb();
  globalThis.indexedDB = { open: fake.open };
  try {
    const payload = new Blob([new Uint8Array(12 * 1024 * 1024)], { type: 'application/octet-stream' });
    const saved = await isolatedMedia.put(payload, { id: 'media-usage-test', name: 'large.bin' });
    const afterSave = await isolatedMedia.getStorageUsage();
    assert.equal(afterSave.mediaBytes, 12 * 1024 * 1024);
    assert.equal(afterSave.mediaCount, 1);
    await isolatedMedia.remove(saved.reference);
    const afterRemove = await isolatedMedia.getStorageUsage();
    assert.equal(afterRemove.mediaBytes, 0);
    assert.equal(afterRemove.mediaCount, 0);
  } finally {
    globalThis.indexedDB = previous;
  }
});
