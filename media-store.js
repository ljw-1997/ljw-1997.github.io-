/* IndexedDB-backed media store for offline knowledge-card attachments. */
(function (root) {
  'use strict';

  const DB_NAME = 'zhixing-workspace-media';
  const DB_VERSION = 1;
  const STORE_NAME = 'media';
  const MAX_FILE_BYTES = 50 * 1024 * 1024;
  const REF_PREFIX = 'indexeddb-media://';
  const REF_RE = /^indexeddb-media:\/\/([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i;
  let dbPromise = null;
  let persistencePromise = null;
  const objectUrls = new Map();
  let restoreQueue = Promise.resolve();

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
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          store.createIndex('createdAt', 'createdAt', { unique: false });
        }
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
  async function putMany(items) {
    if (!Array.isArray(items) || !items.length) return [];
    const records = items.map(item => {
      const blob = item && item.blob;
      if (!(blob instanceof Blob)) throw new Error('待保存附件不是有效的 Blob。');
      if (blob.size > MAX_FILE_BYTES) throw new Error('单个离线附件不能超过 50 MiB。');
      const mime = String(item.mime || item.type || blob.type || 'application/octet-stream').toLowerCase().split(';')[0].trim();
      return {
        id: makeId(),
        blob,
        name: String(item.name || '附件').replace(/[\\/:*?"<>|]/g, '_').slice(0, 180) || '附件',
        type: mime || 'application/octet-stream',
        size: blob.size,
        createdAt: Number(item.createdAt) || Date.now()
      };
    });
    const db = await openDb();
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        records.forEach(record => store.put(record));
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error || new Error('保存离线附件失败。'));
        tx.onabort = () => reject(tx.error || new Error('保存离线附件事务已中止。'));
      });
    } catch (error) {
      if (error && (error.name === 'QuotaExceededError' || error.code === 22 || error.code === 1014)) {
        throw new Error('浏览器 IndexedDB 存储空间不足，附件尚未保存。请释放站点存储空间或导出完整备份后重试。');
      }
      throw error;
    }
    return records.map(record => toReference(record.id));
  }
  async function put(blob, metadata = {}) {
    const refs = await putMany([{ blob, ...metadata }]);
    return refs[0];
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
  async function blobsEqual(left, right) {
    if (!(left instanceof Blob) || !(right instanceof Blob) || left.size !== right.size) return false;
    if (left === right) return true;
    // Compare in bounded chunks so a 50 MiB attachment does not require two
    // additional full-size ArrayBuffers during a repeated backup import.
    const chunkSize = 1024 * 1024;
    for (let offset = 0; offset < left.size; offset += chunkSize) {
      const [a, b] = await Promise.all([
        left.slice(offset, offset + chunkSize).arrayBuffer(),
        right.slice(offset, offset + chunkSize).arrayBuffer()
      ]);
      const x = new Uint8Array(a);
      const y = new Uint8Array(b);
      if (x.length !== y.length) return false;
      for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
    }
    return true;
  }
  /* Restore a ZIP backup idempotently. Existing local IDs are reused when the
     archived bytes still match. For cloud-origin backups, sourceReference keeps
     a durable mapping so importing the same archive again reuses the first
     restored Blob instead of producing another IndexedDB object. */
  async function restoreManyLocked(items) {
    if (!Array.isArray(items) || !items.length) return { references: [], createdReferences: [] };
    const normalized = items.map(item => {
      const blob = item && item.blob;
      if (!(blob instanceof Blob)) throw new Error('待恢复附件不是有效的 Blob。');
      if (blob.size > MAX_FILE_BYTES) throw new Error('单个离线附件不能超过 50 MiB。');
      const mime = String(item.mime || item.type || blob.type || 'application/octet-stream').toLowerCase().split(';')[0].trim() || 'application/octet-stream';
      const sourceReference = String(item.sourceReference || '');
      return {
        blob,
        name: String(item.name || '附件').replace(/[\/:*?"<>|]/g, '_').slice(0, 180) || '附件',
        type: mime,
        size: blob.size,
        sourceReference
      };
    });
    const db = await openDb();
    const existing = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const request = tx.objectStore(STORE_NAME).getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error || new Error('读取现有本地附件失败。'));
      tx.onerror = () => reject(tx.error || new Error('读取现有本地附件失败。'));
    });
    const byId = new Map(existing.map(record => [record.id, record]));
    const bySource = new Map();
    existing.forEach(record => {
      if (record.sourceReference && !bySource.has(record.sourceReference)) bySource.set(record.sourceReference, record);
    });
    const references = new Array(normalized.length);
    const additions = [];
    const createdReferences = [];
    for (let index = 0; index < normalized.length; index++) {
      const item = normalized[index];
      let candidate = null;
      const sourceId = parseReference(item.sourceReference);
      if (sourceId) candidate = byId.get(sourceId) || null;
      if (!candidate && item.sourceReference) candidate = bySource.get(item.sourceReference) || null;
      if (candidate) {
        if (String(candidate.type || candidate.blob?.type || 'application/octet-stream').toLowerCase() !== item.type) {
          throw new Error('备份附件与现有稳定引用的文件类型不一致：' + item.name + '。为避免误复用文件，已取消导入。');
        }
        if (!await blobsEqual(candidate.blob, item.blob)) {
          throw new Error('备份附件与现有稳定引用的内容不一致：' + item.name + '。为避免覆盖或误复用文件，已取消导入。');
        }
        references[index] = toReference(candidate.id);
        continue;
      }
      const id = makeId();
      const record = { id, ...item, createdAt: Date.now() };
      additions.push(record);
      const reference = toReference(id);
      references[index] = reference;
      createdReferences.push(reference);
      if (item.sourceReference) bySource.set(item.sourceReference, record);
      byId.set(id, record);
    }
    if (additions.length) {
      try {
        await new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          const store = tx.objectStore(STORE_NAME);
          additions.forEach(record => store.add(record));
          tx.oncomplete = resolve;
          tx.onerror = () => reject(tx.error || new Error('恢复本地附件失败。'));
          tx.onabort = () => reject(tx.error || new Error('恢复本地附件事务已中止。'));
        });
      } catch (error) {
        if (error && (error.name === 'QuotaExceededError' || error.code === 22 || error.code === 1014)) {
          throw new Error('浏览器 IndexedDB 存储空间不足，完整备份尚未导入。请释放站点存储空间后重试。');
        }
        throw error;
      }
    }
    return { references, createdReferences };
  }
  function restoreMany(items) {
    // Serialize restores in this tab. Web Locks additionally coordinates tabs
    // on browsers that implement it, preventing two simultaneous imports from
    // both observing a missing sourceReference and creating duplicate Blobs.
    const run = () => {
      const locks = root.navigator && root.navigator.locks;
      if (locks && typeof locks.request === 'function') {
        return locks.request(`${DB_NAME}:backup-restore`, () => restoreManyLocked(items));
      }
      return restoreManyLocked(items);
    };
    const operation = restoreQueue.then(run, run);
    restoreQueue = operation.then(() => undefined, () => undefined);
    return operation;
  }
  async function deleteMany(references) {
    const ids = Array.from(new Set((references || []).map(parseReference).filter(Boolean)));
    if (!ids.length) return 0;
    const db = await openDb();
    const deletedIds = [];
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      ids.forEach(id => {
        const request = store.get(id);
        request.onsuccess = () => {
          if (!request.result) return;
          store.delete(id);
          deletedIds.push(id);
        };
        request.onerror = () => reject(request.error || new Error('检查待删除附件失败。'));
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
  async function list() {
    const db = await openDb();
    const tx = db.transaction(STORE_NAME, 'readonly');
    const records = await requestResult(tx.objectStore(STORE_NAME).getAll());
    return records.map(record => ({
      reference: toReference(record.id), name: record.name, type: record.type,
      size: Number(record.size) || (record.blob && record.blob.size) || 0,
      createdAt: Number(record.createdAt) || 0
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
    parseReference, put, putMany, restoreMany, get, getBlob, getObjectUrl, deleteMany, list, getMany, estimate, requestPersistence
  });
  root.EmbeddedMediaStore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
