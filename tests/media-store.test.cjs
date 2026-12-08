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

function loadFreshMediaStore() {
  const modulePath = require.resolve('../media-store.js');
  delete require.cache[modulePath];
  return require('../media-store.js');
}

function createFakeIndexedDB() {
  const databases = new Map();
  const listFor = value => ({ contains: name => value.has(name) });

  class FakeTransaction {
    constructor(database, mode) {
      this.database = database;
      this.mode = mode;
      this.pending = 0;
      this.completed = false;
      this.aborted = false;
      this.error = null;
    }
    objectStore(name) {
      const state = this.database.stores.get(name);
      if (!state) throw new Error('Missing object store: ' + name);
      return {
        indexNames: listFor(state.indexes),
        createIndex: (name, keyPath, options = {}) => state.indexes.set(name, { keyPath, unique: Boolean(options.unique) }),
        openCursor: () => {
          const request = { result: null, error: null, onsuccess: null, onerror: null };
          const entries = Array.from(state.records.entries());
          let cursorIndex = 0;
          const emitCursor = () => {
            const entry = entries[cursorIndex];
            if (!entry) { request.result = null; request.onsuccess?.({ target: request }); return; }
            let shouldContinue = false;
            request.result = {
              value: entry[1],
              update: value => { state.records.set(entry[0], value); return {}; },
              continue: () => { shouldContinue = true; }
            };
            request.onsuccess?.({ target: request });
            if (shouldContinue) { cursorIndex++; emitCursor(); }
          };
          setTimeout(emitCursor, 0);
          return request;
        },
        index: name => {
          const definition = state.indexes.get(name);
          if (!definition) throw new Error('Missing index: ' + name);
          const assertValidKey = key => {
            if (key === undefined || key === null || typeof key === 'boolean'
              || (typeof key === 'number' && !Number.isFinite(key))) {
              throw Object.assign(new Error('The parameter is not a valid key.'), { name: 'DataError' });
            }
          };
          return {
            get: key => {
              assertValidKey(key);
              return this.request(() => Array.from(state.records.values()).find(record => record[definition.keyPath] === key));
            },
            getAll: key => {
              if (key !== undefined) assertValidKey(key);
              return this.request(() => Array.from(state.records.values()).filter(record => key === undefined || record[definition.keyPath] === key));
            }
          };
        },
        getAll: () => this.request(() => Array.from(state.records.values())),
        get: id => this.request(() => state.records.get(id)),
        add: record => this.request(() => {
          if (state.records.has(record.id)) throw Object.assign(new Error('Duplicate primary key'), { name: 'ConstraintError' });
          this.assertUniqueIndexes(state, record);
          state.records.set(record.id, record);
          return record.id;
        }),
        put: record => this.request(() => {
          this.assertUniqueIndexes(state, record, record.id);
          state.records.set(record.id, record);
          return record.id;
        }),
        delete: id => this.request(() => state.records.delete(id))
      };
    }
    assertUniqueIndexes(state, record, currentId = null) {
      for (const index of state.indexes.values()) {
        if (!index.unique) continue;
        const value = record[index.keyPath];
        if (value === undefined || value === null) continue;
        for (const [id, current] of state.records) {
          if (id !== currentId && current[index.keyPath] === value) {
            throw Object.assign(new Error('Unique index violation'), { name: 'ConstraintError' });
          }
        }
      }
    }
    request(action) {
      const request = { result: undefined, error: null, onsuccess: null, onerror: null };
      this.pending++;
      setTimeout(() => {
        try {
          if (this.aborted) return;
          request.result = action();
          request.onsuccess?.({ target: request });
        } catch (error) {
          request.error = error;
          request.onerror?.({ target: request });
          this.abort(error);
        } finally {
          this.pending--;
          this.finishWhenIdle();
        }
      }, 0);
      return request;
    }
    abort(error = new Error('Transaction aborted')) {
      this.aborted = true;
      this.error = error;
      this.finishWhenIdle();
    }
    finishWhenIdle() {
      if (this.pending !== 0 || this.completed) return;
      setTimeout(() => {
        if (this.pending !== 0 || this.completed) return;
        this.completed = true;
        if (this.aborted) this.onabort?.({ target: this });
        else this.oncomplete?.({ target: this });
      }, 0);
    }
  }

  class FakeDatabase {
    constructor(name) {
      this.name = name;
      this.version = 0;
      this.stores = new Map();
      this.objectStoreNames = { contains: storeName => this.stores.has(storeName) };
    }
    createObjectStore(name, options = {}) {
      const state = { keyPath: options.keyPath || 'id', records: new Map(), indexes: new Map() };
      this.stores.set(name, state);
      return new FakeTransaction(this, 'versionchange').objectStore(name);
    }
    transaction(name, mode = 'readonly') { if (!this.stores.has(name)) throw new Error('Missing store'); return new FakeTransaction(this, mode); }
  }

  return {
    __getDatabase(name) { return databases.get(name) || null; },
    open(name, version) {
      const request = { result: null, transaction: null, error: null, onupgradeneeded: null, onsuccess: null, onerror: null, onblocked: null };
      setTimeout(() => {
        try {
          let database = databases.get(name);
          if (!database) { database = new FakeDatabase(name); databases.set(name, database); }
          const oldVersion = database.version;
          if (version < oldVersion) throw Object.assign(new Error('Requested version is lower than the current database version.'), { name: 'VersionError' });
          if (version > oldVersion) {
            const transaction = new FakeTransaction(database, 'versionchange');
            request.result = database;
            request.transaction = transaction;
            database.version = version;
            request.onupgradeneeded?.({ oldVersion, newVersion: version, target: request });
          }
          request.result = database;
          setTimeout(() => request.onsuccess?.({ target: request }), 1);
        } catch (error) {
          request.error = error;
          request.onerror?.({ target: request });
        }
      }, 0);
      return request;
    }
  };
}

test('v4 boolean pending markers are upgraded to valid IndexedDB string keys before backup deduplication', async () => {
  const originalIndexedDB = global.indexedDB;
  const indexedDB = createFakeIndexedDB();
  global.indexedDB = indexedDB;
  let testStore = loadFreshMediaStore();
  try {
    const payload = new Blob(['legacy backup attachment payload'], { type: 'application/octet-stream' });
    const [legacyReference] = await testStore.putMany([{ blob: payload, name: 'legacy-backup.bin' }]);
    const db = indexedDB.__getDatabase('zhixing-workspace-media');
    await new Promise((resolve, reject) => {
      const tx = db.transaction('media', 'readwrite');
      const objectStore = tx.objectStore('media');
      const request = objectStore.get(testStore.parseReference(legacyReference));
      request.onsuccess = () => {
        const legacy = { ...request.result };
        delete legacy.contentHash;
        delete legacy.dedupeKey;
        delete legacy.fingerprintKey;
        legacy.fingerprintPending = true;
        objectStore.put(legacy);
      };
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });

    // Existing v4 deployments persisted boolean `true`. Reopening under v5
    // must rewrite it to a valid string key before index.get() is called.
    db.version = 4;
    testStore = loadFreshMediaStore();
    const imported = await testStore.putManyDeduplicated([{ blob: payload, name: 'restored.bin' }]);
    assert.equal(imported.references[0], legacyReference);
    assert.deepEqual(imported.createdReferences, []);
    const row = (await testStore.list()).find(item => item.reference === legacyReference);
    assert.ok(row.contentHash, 'legacy content fingerprint should be populated');
  } finally {
    delete require.cache[require.resolve('../media-store.js')];
    global.indexedDB = originalIndexedDB;
  }
});

test('attachment imports and ordinary uploads deduplicate identical bytes, but not different bytes', async () => {
  const originalIndexedDB = global.indexedDB;
  global.indexedDB = createFakeIndexedDB();
  const testStore = loadFreshMediaStore();
  try {
    const first = await testStore.putManyDeduplicated([{ blob: new Blob(['same payload'], { type: 'text/plain' }), name: 'first.txt' }]);
    const second = await testStore.putManyDeduplicated([{ blob: new Blob(['same payload'], { type: 'text/plain' }), name: 'renamed.txt' }]);
    assert.equal(first.references[0], second.references[0]);
    assert.equal(first.createdReferences.length, 1);
    assert.equal(second.createdReferences.length, 0);
    assert.equal(second.reusedCount, 1);

    const uploaded = await testStore.put(new Blob(['same payload'], { type: 'text/plain' }), { name: 'upload.txt' });
    assert.equal(uploaded, first.references[0]);

    const different = await testStore.put(new Blob(['other payload'], { type: 'text/plain' }), { name: 'other.txt' });
    assert.notEqual(different, first.references[0]);
    assert.equal((await testStore.list()).length, 2);
    assert.ok((await testStore.list()).every(entry => entry.lastReferencedAt > 0));
  } finally {
    delete require.cache[require.resolve('../media-store.js')];
    global.indexedDB = originalIndexedDB;
  }
});

test('dedupe adopts existing legacy random-ID records and deletion reports only objects actually removed', async () => {
  const originalIndexedDB = global.indexedDB;
  global.indexedDB = createFakeIndexedDB();
  const testStore = loadFreshMediaStore();
  try {
    const [legacyReference] = await testStore.putMany([{ blob: new Blob(['legacy bytes'], { type: 'text/plain' }), name: 'legacy.txt' }]);
    // Simulate an IndexedDB row written by the pre-deduplication release.
    const db = global.indexedDB.__getDatabase('zhixing-workspace-media');
    assert.ok(db, 'the media database should exist');
    await new Promise((resolve, reject) => {
      const tx = db.transaction('media', 'readwrite');
      const objectStore = tx.objectStore('media');
      const request = objectStore.get(testStore.parseReference(legacyReference));
      request.onsuccess = () => {
        const legacy = { ...request.result };
        delete legacy.contentHash;
        delete legacy.dedupeKey;
        delete legacy.fingerprintKey;
        legacy.fingerprintPending = true;
        delete legacy.lastReferencedAt;
        objectStore.put(legacy);
      };
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    db.version = 4; // Simulate the released v4 database, where the old boolean marker was stored.
    const upgradedStore = loadFreshMediaStore();
    const adopted = await upgradedStore.putManyDeduplicated([{ blob: new Blob(['legacy bytes'], { type: 'text/plain' }), name: 'from-backup.txt' }]);
    assert.equal(adopted.references[0], legacyReference);
    assert.deepEqual(adopted.createdReferences, []);
    assert.ok((await testStore.list())[0].lastReferencedAt > 0);
    assert.equal(await testStore.deleteMany([legacyReference]), 1);
    assert.equal(await testStore.deleteMany([legacyReference]), 0);
  } finally {
    delete require.cache[require.resolve('../media-store.js')];
    global.indexedDB = originalIndexedDB;
  }
});

test('IndexedDB unique dedupe key makes simultaneous imports from separate tabs idempotent', async () => {
  const originalIndexedDB = global.indexedDB;
  global.indexedDB = createFakeIndexedDB();
  const modulePath = require.resolve('../media-store.js');
  try {
    delete require.cache[modulePath];
    const firstStore = require('../media-store.js');
    delete require.cache[modulePath];
    const secondStore = require('../media-store.js');
    const payload = new Blob(['two tabs importing the same backup'], { type: 'application/octet-stream' });
    const [first, second] = await Promise.all([
      firstStore.putManyDeduplicated([{ blob: payload, name: 'one.bin' }]),
      secondStore.putManyDeduplicated([{ blob: payload, name: 'two.bin' }])
    ]);
    assert.equal(first.references[0], second.references[0]);
    assert.equal((await firstStore.list()).length, 1);
  } finally {
    delete require.cache[modulePath];
    global.indexedDB = originalIndexedDB;
  }
});

test('conditional deletion keeps live references and counts only successful physical deletes', async () => {
  const originalIndexedDB = global.indexedDB;
  global.indexedDB = createFakeIndexedDB();
  const testStore = loadFreshMediaStore();
  try {
    const reference = await testStore.put(new Blob(['protected'], { type: 'text/plain' }), { name: 'protected.txt' });
    assert.equal(await testStore.deleteManyIf([reference], () => false), 0);
    assert.ok(await testStore.getBlob(reference));
    assert.equal(await testStore.deleteManyIf([reference], () => true), 1);
    assert.equal(await testStore.deleteManyIf([reference], () => true), 0);
  } finally {
    delete require.cache[require.resolve('../media-store.js')];
    global.indexedDB = originalIndexedDB;
  }
});


test('legacy fingerprint backfill does not refresh the retention timestamp of an unrelated orphan attachment', async () => {
  const originalIndexedDB = global.indexedDB;
  global.indexedDB = createFakeIndexedDB();
  const testStore = loadFreshMediaStore();
  try {
    const [legacyReference] = await testStore.putMany([{ blob: new Blob(['old orphan payload'], { type: 'text/plain' }), name: 'old-orphan.txt' }]);
    const db = global.indexedDB.__getDatabase('zhixing-workspace-media');
    assert.ok(db, 'the media database should exist');
    await new Promise((resolve, reject) => {
      const tx = db.transaction('media', 'readwrite');
      const store = tx.objectStore('media');
      const request = store.get(testStore.parseReference(legacyReference));
      request.onsuccess = () => {
        const legacy = { ...request.result };
        delete legacy.contentHash;
        delete legacy.fingerprintKey;
        legacy.fingerprintPending = true;
        delete legacy.lastReferencedAt;
        store.put(legacy);
      };
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    db.version = 4; // The v5 upgrade must normalize the boolean index marker before querying it.
    const upgradedStore = loadFreshMediaStore();
    await upgradedStore.put(new Blob(['different new payload'], { type: 'text/plain' }), { name: 'new.txt' });
    const rows = await upgradedStore.list();
    const legacy = rows.find(row => row.reference === legacyReference);
    assert.ok(legacy, 'legacy media row should remain available');
    assert.equal(legacy.lastReferencedAt, 0, 'backfill alone must not make an unreferenced attachment appear recently used');
  } finally {
    delete require.cache[require.resolve('../media-store.js')];
    global.indexedDB = originalIndexedDB;
  }
});
