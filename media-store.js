/* IndexedDB-backed media store for offline knowledge-card attachments. */
(function (root) {
  'use strict';

  const DB_NAME = 'zhixing-workspace-media';
  const DB_VERSION = 5;
  const MEDIA_STORE_SCRIPT_URL = (root.document && root.document.currentScript && root.document.currentScript.src)
    || (root.location && root.location.href) || '';
  const STORE_NAME = 'media';
  const MAX_FILE_BYTES = 50 * 1024 * 1024;
  const REF_PREFIX = 'indexeddb-media://';
  const REF_RE = /^indexeddb-media:\/\/([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i;
  let dbPromise = null;
  let persistencePromise = null;
  const objectUrls = new Map();

  function makeId() {
    if (root.crypto && typeof root.crypto.randomUUID === 'function') return root.crypto.randomUUID();
    const bytes = new Uint8Array(16);
    if (root.crypto && typeof root.crypto.getRandomValues === 'function') root.crypto.getRandomValues(bytes);
    else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  function toReference(id) { return REF_PREFIX + id; }
  function parseReference(reference) {
    const match = REF_RE.exec(String(reference || ''));
    return match ? match[1].toLowerCase() : null;
  }
  function requestPersistence() {
    if (!persistencePromise) {
      const storage = root.navigator && root.navigator.storage;
      persistencePromise = storage && typeof storage.persist === 'function'
        ? Promise.resolve().then(() => storage.persist()).then(Boolean).catch(() => false)
        : Promise.resolve(false);
    }
    return persistencePromise;
  }
  function openDb() {
    if (dbPromise) return dbPromise;
    if (!root.indexedDB) return Promise.reject(new Error('当前浏览器不支持 IndexedDB，无法保存离线附件。请更新浏览器或使用云端附件存储。'));
    dbPromise = new Promise((resolve, reject) => {
      const request = root.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        const transaction = request.transaction;
        const store = db.objectStoreNames.contains(STORE_NAME)
          ? transaction.objectStore(STORE_NAME)
          : db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        if (!store.indexNames.contains('createdAt')) store.createIndex('createdAt', 'createdAt', { unique: false });
        if (!store.indexNames.contains('contentHash')) store.createIndex('contentHash', 'contentHash', { unique: false });
        // Keep one unique physical key per row while allowing multiple rows for
        // a colliding fingerprint. The non-unique lookup index makes dedupe
        // proportional to matching candidates rather than the entire media store.
        if (!store.indexNames.contains('dedupeKey')) store.createIndex('dedupeKey', 'dedupeKey', { unique: true });
        if (!store.indexNames.contains('fingerprintKey')) store.createIndex('fingerprintKey', 'fingerprintKey', { unique: false });
        if (!store.indexNames.contains('fingerprintPending')) store.createIndex('fingerprintPending', 'fingerprintPending', { unique: false });

        // Populate lookup keys for existing rows without reading their Blob bytes.
        // Rows without a stored content hash are marked for one-time lazy hashing
        // before the next deduplicated write can safely query the new index.
        const cursorRequest = store.openCursor();
        cursorRequest.onsuccess = event => {
          const cursor = event.target.result;
          if (!cursor) return;
          const record = cursor.value;
          if (record && record.id && record.blob instanceof Blob) {
            const type = normalizeMime(record.type, record.blob);
            const contentHash = typeof record.contentHash === 'string' && record.contentHash
              ? record.contentHash : '';
            const next = { ...record, type, size: record.blob.size };
            if (contentHash) {
              next.fingerprintKey = dedupeKey(record.blob.size, type, contentHash);
              delete next.fingerprintPending;
            } else {
              delete next.fingerprintKey;
              next.fingerprintPending = 'pending';
            }
            if (next.fingerprintKey !== record.fingerprintKey
              || next.fingerprintPending !== record.fingerprintPending
              || next.type !== record.type || next.size !== record.size) {
              cursor.update(next);
            }
          }
          cursor.continue();
        };
      };
      request.onsuccess = () => {
        const db = request.result;
        requestPersistence(); // Best effort: browsers may still decline persistent storage.
        db.onversionchange = () => { db.close(); dbPromise = null; };
        resolve(db);
      };
      request.onerror = () => { dbPromise = null; reject(request.error || new Error('无法打开本地附件数据库。')); };
      request.onblocked = () => { dbPromise = null; reject(new Error('本地附件数据库升级被其他标签页阻止，请关闭其他知行台标签页后重试。')); };
    });
    return dbPromise;
  }
  function requestResult(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('本地附件数据库操作失败。'));
    });
  }
  const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let index = 0; index < 256; index++) {
      let value = index;
      for (let bit = 0; bit < 8; bit++) value = (value & 1) ? (0xedb88320 ^ (value >>> 1)) : (value >>> 1);
      table[index] = value >>> 0;
    }
    return table;
  })();
  let deduplicatedWriteQueue = Promise.resolve();

  function normalizeMime(value, blob) {
    return String(value || (blob && blob.type) || 'application/octet-stream').toLowerCase().split(';')[0].trim() || 'application/octet-stream';
  }
  function normalizeItems(items) {
    if (!Array.isArray(items)) throw new Error('待保存附件列表无效。');
    return items.map(item => {
      const blob = item && item.blob;
      if (!(blob instanceof Blob)) throw new Error('待保存附件不是有效的 Blob。');
      if (blob.size > MAX_FILE_BYTES) throw new Error('单个离线附件不能超过 50 MiB。');
      return {
        blob,
        name: String(item.name || '附件').replace(/[\\/:*?"<>|]/g, '_').slice(0, 180) || '附件',
        type: normalizeMime(item.mime || item.type, blob),
        size: blob.size,
        createdAt: Number(item.createdAt) || Date.now()
      };
    });
  }
  // A deterministic, streaming fingerprint is used only as a lookup key. Every
  // matching candidate is still byte-compared before reuse, so hash collisions
  // can never cause two different attachments to share one record.
  async function fallbackFingerprintBlob(blob) {
    let crc = 0xffffffff;
    let first = 2166136261;
    let second = 0x9e3779b9;
    for (let offset = 0; offset < blob.size; offset += 1024 * 1024) {
      const bytes = new Uint8Array(await blob.slice(offset, Math.min(blob.size, offset + 1024 * 1024)).arrayBuffer());
      for (let index = 0; index < bytes.length; index++) {
        const byte = bytes[index];
        crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
        first = Math.imul(first ^ byte, 16777619);
        second = Math.imul(second ^ (byte + 0x9e3779b9), 2246822519);
      }
    }
    return [((crc ^ 0xffffffff) >>> 0), (first >>> 0), (second >>> 0)]
      .map(value => value.toString(16).padStart(8, '0')).join('');
  }

  let hashWorker = null;
  let hashWorkerSequence = 0;
  let hashWorkerFailed = false;
  const hashWorkerPending = new Map();

  function failHashWorker(error) {
    if (!hashWorker) return;
    try { hashWorker.terminate(); } catch (_) {}
    hashWorker = null;
    hashWorkerFailed = true;
    const pending = Array.from(hashWorkerPending.values());
    hashWorkerPending.clear();
    pending.forEach(item => {
      fallbackFingerprintBlob(item.blob).then(item.resolve, item.reject);
    });
    if (error && root.console && typeof root.console.warn === 'function') {
      root.console.warn('[ZhixingMedia] Hash worker unavailable; using the compatible main-thread fallback.', error);
    }
  }

  function getHashWorker() {
    if (hashWorker || hashWorkerFailed || typeof root.Worker !== 'function' || !MEDIA_STORE_SCRIPT_URL) return hashWorker;
    try {
      const workerUrl = new root.URL('./media-hash-worker.js', MEDIA_STORE_SCRIPT_URL);
      // Keep the worker on the same cache-busting release as media-store.js.
      // A cached older worker must never be paired with a newer main-thread contract.
      const scriptVersion = new root.URL(MEDIA_STORE_SCRIPT_URL).searchParams.get('v');
      if (scriptVersion) workerUrl.searchParams.set('v', scriptVersion);
      hashWorker = new root.Worker(workerUrl);
      hashWorker.onmessage = event => {
        const message = event && event.data || {};
        const pending = hashWorkerPending.get(message.id);
        if (!pending) return;
        hashWorkerPending.delete(message.id);
        if (message.error) pending.reject(new Error(String(message.error)));
        else pending.resolve(String(message.hash || ''));
      };
      hashWorker.onerror = event => failHashWorker(event && (event.error || event.message));
      return hashWorker;
    } catch (error) {
      hashWorkerFailed = true;
      hashWorker = null;
      if (root.console && typeof root.console.warn === 'function') {
        root.console.warn('[ZhixingMedia] Hash worker could not be started; using the compatible main-thread fallback.', error);
      }
      return null;
    }
  }

  async function fingerprintBlob(blob) {
    const worker = getHashWorker();
    if (!worker) return fallbackFingerprintBlob(blob);
    const id = ++hashWorkerSequence;
    return new Promise((resolve, reject) => {
      hashWorkerPending.set(id, { blob, resolve, reject });
      try {
        worker.postMessage({ id, operation: 'fingerprint', blob });
      } catch (error) {
        hashWorkerPending.delete(id);
        if (!hashWorkerPending.size) failHashWorker(error);
        fallbackFingerprintBlob(blob).then(resolve, reject);
      }
    });
  }
  async function fingerprintBlobsBounded(items, concurrency = 2) {
    const hashes = new Array(items.length);
    let nextIndex = 0;
    let firstError = null;
    const workerCount = Math.min(Math.max(1, Number(concurrency) || 1), items.length);
    const hashWorker = async () => {
      while (!firstError) {
        const index = nextIndex++;
        if (index >= items.length) return;
        try { hashes[index] = await fingerprintBlob(items[index].blob); }
        catch (error) { firstError = firstError || error; return; }
      }
    };
    await Promise.all(Array.from({ length: workerCount }, () => hashWorker()));
    if (firstError) throw firstError;
    return hashes;
  }
  async function blobsEqual(left, right) {
    if (!left || !right || left.size !== right.size) return false;
    const chunkSize = 1024 * 1024;
    for (let offset = 0; offset < left.size; offset += chunkSize) {
      const end = Math.min(left.size, offset + chunkSize);
      const [leftBytes, rightBytes] = await Promise.all([
        left.slice(offset, end).arrayBuffer(), right.slice(offset, end).arrayBuffer()
      ]);
      const a = new Uint8Array(leftBytes), b = new Uint8Array(rightBytes);
      if (a.length !== b.length) return false;
      for (let index = 0; index < a.length; index++) if (a[index] !== b[index]) return false;
    }
    return true;
  }
  function dedupeKey(size, type, contentHash) {
    return `${Number(size) || 0}\u0000${normalizeMime(type)}\u0000${String(contentHash || '')}`;
  }
  function handleQuotaError(error) {
    if (error && (error.name === 'QuotaExceededError' || error.code === 22 || error.code === 1014)) {
      throw new Error('浏览器 IndexedDB 存储空间不足，附件尚未保存。请释放站点存储空间或导出完整备份后重试。');
    }
    throw error;
  }
  async function putMany(items) {
    // Keep the legacy array-returning API, but never allow callers to bypass
    // content deduplication and the cross-tab unique-key constraint.
    const result = await putManyDeduplicated(items);
    return result.references;
  }
  async function readFirstPendingFingerprintRecord(db) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const request = tx.objectStore(STORE_NAME).index('fingerprintPending').get('pending');
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error || new Error('读取待迁移附件指纹失败。'));
      tx.onerror = () => reject(tx.error || new Error('读取待迁移附件指纹失败。'));
      tx.onabort = () => reject(tx.error || new Error('读取待迁移附件指纹事务已中止。'));
    });
  }

  async function persistLegacyFingerprint(db, record, contentHash) {
    const key = dedupeKey(record.blob.size, normalizeMime(record.type, record.blob), contentHash);
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const currentRequest = store.get(record.id);
      const keyRequest = store.index('dedupeKey').get(key);
      let currentReady = false;
      let keyReady = false;
      let current = null;
      let occupied = null;
      const commit = () => {
        if (!currentReady || !keyReady || !current || current.fingerprintPending !== 'pending') return;
        let physicalKey = current.dedupeKey;
        if (!physicalKey || (occupied && occupied.id !== current.id && physicalKey === key)) {
          physicalKey = occupied && occupied.id !== current.id ? `${key}~${current.id}` : key;
        }
        const next = {
          ...current,
          type: normalizeMime(current.type, current.blob),
          size: current.blob.size,
          contentHash,
          fingerprintKey: key,
          dedupeKey: physicalKey
        };
        delete next.fingerprintPending;
        store.put(next);
      };
      currentRequest.onsuccess = () => { current = currentRequest.result || null; currentReady = true; commit(); };
      keyRequest.onsuccess = () => { occupied = keyRequest.result || null; keyReady = true; commit(); };
      currentRequest.onerror = () => reject(currentRequest.error || new Error('读取旧附件记录失败。'));
      keyRequest.onerror = () => reject(keyRequest.error || new Error('检查旧附件指纹冲突失败。'));
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error || new Error('保存旧附件指纹失败。'));
      tx.onabort = () => reject(tx.error || new Error('保存旧附件指纹事务已中止。'));
    });
  }

  async function backfillPendingFingerprintRecords(db) {
    // Hash one legacy Blob at a time outside an IndexedDB transaction. This is a
    // one-time migration for v3 rows that did not yet carry a content fingerprint.
    while (true) {
      const record = await readFirstPendingFingerprintRecord(db);
      if (!record || !(record.blob instanceof Blob) || !record.id) return;
      const hash = await fingerprintBlob(record.blob);
      await persistLegacyFingerprint(db, record, hash);
    }
  }

  async function readFingerprintCandidates(db, keys) {
    const uniqueKeys = Array.from(new Set(keys));
    if (!uniqueKeys.length) return new Map();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const index = tx.objectStore(STORE_NAME).index('fingerprintKey');
      const output = new Map();
      let remaining = uniqueKeys.length;
      let failed = false;
      uniqueKeys.forEach(key => {
        const request = index.getAll(key);
        request.onsuccess = () => {
          output.set(key, Array.isArray(request.result) ? request.result : []);
          remaining--;
          if (!remaining && !failed) resolve(output);
        };
        request.onerror = () => {
          failed = true;
          reject(request.error || new Error('按附件指纹读取候选记录失败。'));
        };
      });
      tx.onerror = () => reject(tx.error || new Error('读取附件指纹候选记录失败。'));
      tx.onabort = () => reject(tx.error || new Error('读取附件指纹候选记录事务已中止。'));
    });
  }

  async function putManyDeduplicatedInternal(items) {
    if (!Array.isArray(items) || !items.length) return { references: [], createdReferences: [], reusedCount: 0 };
    const normalized = normalizeItems(items);
    const inputHashes = await fingerprintBlobsBounded(normalized, 2);
    const keys = normalized.map((item, index) => dedupeKey(item.size, item.type, inputHashes[index]));
    const db = await openDb();
    await backfillPendingFingerprintRecords(db);
    const candidatesByFingerprint = await readFingerprintCandidates(db, keys);
    const byFingerprint = new Map();
    candidatesByFingerprint.forEach((records, key) => {
      byFingerprint.set(key, records.map(record => ({ id: record.id, blob: record.blob, record })));
    });
    const touchUpdates = new Map();
    const references = new Array(normalized.length);
    const createdRecords = [];
    let reusedCount = 0;

    for (let index = 0; index < normalized.length; index++) {
      const item = normalized[index];
      const hash = inputHashes[index];
      const key = keys[index];
      const candidates = byFingerprint.get(key) || [];
      let match = null;
      for (const candidate of candidates) {
        if (await blobsEqual(item.blob, candidate.blob)) { match = candidate; break; }
      }
      if (match) {
        references[index] = toReference(match.id);
        reusedCount++;
        // Touch adopted records in the same write transaction. This closes the
        // staging-to-lease race with a concurrent tab's attachment collector.
        const previousTouch = Number(match.record && match.record.lastReferencedAt) || 0;
        if (!previousTouch || Date.now() - previousTouch > 60 * 1000) {
          touchUpdates.set(match.id, { ...(match.record || {}), lastReferencedAt: Date.now() });
        }
        continue;
      }

      const id = makeId();
      const hasCanonicalKey = candidates.some(candidate => candidate.record && candidate.record.dedupeKey === key);
      // Fingerprint collisions remain distinct physical rows; the non-unique
      // fingerprintKey index keeps every candidate discoverable for byte checks.
      const uniqueKey = hasCanonicalKey ? `${key}~${id}` : key;
      const record = {
        id, ...item, contentHash: hash, dedupeKey: uniqueKey,
        fingerprintKey: key, lastReferencedAt: Date.now()
      };
      createdRecords.push(record);
      candidates.push({ id, blob: record.blob, record });
      byFingerprint.set(key, candidates);
      references[index] = toReference(id);
    }

    try {
      if (touchUpdates.size || createdRecords.length) {
        await new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          const store = tx.objectStore(STORE_NAME);
          touchUpdates.forEach(record => store.put(record));
          createdRecords.forEach(record => store.add(record));
          tx.oncomplete = resolve;
          tx.onerror = () => reject(tx.error || new Error('提交附件去重导入失败。'));
          tx.onabort = () => reject(tx.error || new Error('附件去重导入事务已中止。'));
        });
      }
    } catch (error) { handleQuotaError(error); }
    return {
      references,
      createdReferences: createdRecords.map(record => toReference(record.id)),
      reusedCount
    };
  }
  function putManyDeduplicated(items) {
    const run = async () => {
      for (let attempt = 0; attempt < 8; attempt++) {
        try { return await putManyDeduplicatedInternal(items); }
        catch (error) {
          // Another tab may have won the unique-key race after our read. Re-read
          // its committed record and reuse it instead of creating a second copy.
          if (!error || error.name !== 'ConstraintError' || attempt === 7) throw error;
        }
      }
      throw new Error('附件去重并发冲突次数过多，请重新导入。');
    };
    const task = deduplicatedWriteQueue.then(run);
    deduplicatedWriteQueue = task.catch(() => {});
    return task;
  }
  async function put(blob, metadata = {}) {
    const result = await putManyDeduplicated([{ blob, ...metadata }]);
    return result.references[0];
  }
  async function get(reference) {
    const id = parseReference(reference);
    if (!id) throw new Error('本地附件引用格式无效。');
    const db = await openDb();
    const tx = db.transaction(STORE_NAME, 'readonly');
    return requestResult(tx.objectStore(STORE_NAME).get(id));
  }
  async function getBlob(reference) {
    const record = await get(reference);
    if (!record || !(record.blob instanceof Blob)) throw new Error('本地附件不存在或已损坏：' + String(reference));
    return record.blob;
  }
  async function getObjectUrl(reference) {
    const cached = objectUrls.get(reference);
    if (cached) return cached;
    const blob = await getBlob(reference);
    const url = URL.createObjectURL(blob);
    objectUrls.set(reference, url);
    return url;
  }
  async function deleteManyIf(references, shouldDelete = () => true) {
    const ids = Array.from(new Set((references || []).map(parseReference).filter(Boolean)));
    if (!ids.length) return 0;
    if (typeof shouldDelete !== 'function') throw new Error('附件删除条件无效。');
    const db = await openDb();
    const deletedIds = [];
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      ids.forEach(id => {
        const request = store.get(id);
        request.onsuccess = () => {
          if (!request.result) return;
          let allowed = false;
          try { allowed = shouldDelete(toReference(id), request.result) === true; }
          catch (error) { try { tx.abort(); } catch (_) {} reject(error); return; }
          if (!allowed) return;
          const deletion = store.delete(id);
          deletion.onsuccess = () => deletedIds.push(id);
        };
      });
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error || new Error('删除本地附件失败。'));
      tx.onabort = () => reject(tx.error || new Error('删除本地附件事务已中止。'));
    });
    deletedIds.forEach(id => {
      const ref = toReference(id);
      const url = objectUrls.get(ref);
      if (url) URL.revokeObjectURL(url);
      objectUrls.delete(ref);
    });
    return deletedIds.length;
  }
  async function deleteMany(references) {
    return deleteManyIf(references, () => true);
  }
  async function list() {
    const db = await openDb();
    const tx = db.transaction(STORE_NAME, 'readonly');
    const records = await requestResult(tx.objectStore(STORE_NAME).getAll());
    return records.map(record => ({
      reference: toReference(record.id), name: record.name, type: record.type,
      size: Number(record.size) || (record.blob && record.blob.size) || 0,
      createdAt: Number(record.createdAt) || 0, lastReferencedAt: Number(record.lastReferencedAt) || 0,
      contentHash: String(record.contentHash || '')
    }));
  }
  async function getMany(references) {
    const unique = Array.from(new Set(references || []));
    if (!unique.length) return [];
    const ids = unique.map(reference => {
      const id = parseReference(reference);
      if (!id) throw new Error('完整备份包含无效的本地附件引用：' + reference);
      return id;
    });
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const entries = new Array(unique.length);
      let failure = null;
      ids.forEach((id, index) => {
        const request = store.get(id);
        request.onsuccess = () => {
          const record = request.result;
          if (!record || !(record.blob instanceof Blob)) {
            failure = failure || new Error('完整备份缺少本地附件：' + unique[index]);
            return;
          }
          entries[index] = { reference: unique[index], blob: record.blob, name: record.name, type: record.type, size: record.size };
        };
        request.onerror = () => { failure = failure || request.error || new Error('读取本地附件失败：' + unique[index]); };
      });
      tx.oncomplete = () => failure ? reject(failure) : resolve(entries);
      tx.onerror = () => reject(tx.error || failure || new Error('批量读取本地附件失败。'));
      tx.onabort = () => reject(tx.error || failure || new Error('批量读取本地附件事务已中止。'));
    });
  }
  async function estimate() {
    if (root.navigator && root.navigator.storage && typeof root.navigator.storage.estimate === 'function') {
      try { return await root.navigator.storage.estimate(); } catch (_) {}
    }
    return null;
  }

  const api = Object.freeze({
    DB_NAME, MAX_FILE_BYTES, REF_PREFIX, isReference: value => Boolean(parseReference(value)),
    parseReference, put, putMany, putManyDeduplicated, get, getBlob, getObjectUrl, deleteMany, deleteManyIf, list, getMany, estimate, requestPersistence
  });
  root.EmbeddedMediaStore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
