/* Browser-local binary media store. Workspace JSON keeps only stable references. */
(function (root) {
  'use strict';

  const DB_NAME = 'zhixing-workspace-media';
  const DB_VERSION = 1;
  const STORE_NAME = 'media';
  const REF_PREFIX = 'zhixing-indexeddb://';
  const MAX_FILE_BYTES = 50 * 1024 * 1024;
  let dbPromise = null;
  const objectUrls = new Map();

  function makeId() {
    if (root.crypto && typeof root.crypto.randomUUID === 'function') return root.crypto.randomUUID();
    return 'm-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 18);
  }

  function parseReference(value) {
    const match = new RegExp('^' + REF_PREFIX.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\$&') + '([a-z0-9-]{8,100})$', 'i').exec(String(value || ''));
    return match ? match[1] : '';
  }

  function openDatabase() {
    if (dbPromise) return dbPromise;
    const attempt = new Promise((resolve, reject) => {
      if (!root.indexedDB) {
        reject(new Error('当前浏览器不支持 IndexedDB，无法安全保存本机附件。'));
        return;
      }
      let request, settled = false;
      try { request = root.indexedDB.open(DB_NAME, DB_VERSION); }
      catch (error) { reject(error); return; }
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          store.createIndex('createdAt', 'createdAt', { unique: false });
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        // A blocked request may later succeed after its caller has already been
        // told to retry. Do not leak a connection from that abandoned attempt.
        if (settled) { db.close(); return; }
        settled = true;
        db.onversionchange = () => { db.close(); dbPromise = null; };
        resolve(db);
      };
      request.onerror = () => {
        if (settled) return;
        settled = true;
        reject(request.error || new Error('无法打开本机附件数据库。'));
      };
      request.onblocked = () => {
        if (settled) return;
        settled = true;
        reject(new Error('本机附件数据库正在被其他标签页占用，请关闭其他知行台标签页后重试。'));
      };
    });
    dbPromise = attempt.catch(error => { dbPromise = null; throw error; });
    // The module-level readiness promise is intentionally awaited by callers;
    // attach a handler here so a disabled IndexedDB implementation does not
    // create an unhandled rejection before the app reaches its recovery UI.
    dbPromise.catch(() => {});
    return dbPromise;
  }

  function requestResult(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('本机附件数据库操作失败。'));
    });
  }

  async function get(idOrReference) {
    const id = parseReference(idOrReference) || String(idOrReference || '');
    if (!id) return null;
    const db = await openDatabase();
    const tx = db.transaction(STORE_NAME, 'readonly');
    const record = await requestResult(tx.objectStore(STORE_NAME).get(id));
    return record || null;
  }

  async function put(blob, metadata = {}) {
    if (!(blob instanceof Blob)) throw new Error('本机附件必须是有效的 Blob 或 File。');
    if (blob.size <= 0) throw new Error('空文件不能作为附件保存。');
    if (blob.size > MAX_FILE_BYTES) throw new Error('单个附件不能超过 50 MiB。');
    const id = makeId();
    const type = String(metadata.mime || blob.type || 'application/octet-stream').toLowerCase().split(';')[0].trim();
    const name = String(metadata.name || 'attachment').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(0, 180) || 'attachment';
    const record = {
      id,
      blob,
      mime: type || 'application/octet-stream',
      size: blob.size,
      name,
      createdAt: new Date().toISOString()
    };
    const db = await openDatabase();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).add(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('本机附件写入失败。'));
      tx.onabort = () => reject(tx.error || new Error('本机附件写入已中止。'));
    });
    return { id, reference: REF_PREFIX + id, name, mime: record.mime, size: record.size };
  }

  async function putMany(entries) {
    if (!Array.isArray(entries)) throw new Error('附件导入清单格式不正确。');
    if (!entries.length) return [];
    const prepared = entries.map(entry => {
      if (!entry || !(entry.blob instanceof Blob)) throw new Error('附件导入包含无效文件。');
      if (!Number.isFinite(entry.blob.size) || entry.blob.size <= 0 || entry.blob.size > MAX_FILE_BYTES) throw new Error('附件大小不符合允许范围。');
      const id = makeId();
      const name = String(entry.name || 'attachment').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(0, 180) || 'attachment';
      const mime = String(entry.mime || entry.blob.type || 'application/octet-stream').toLowerCase().split(';')[0].trim() || 'application/octet-stream';
      return { id, record: { id, blob: entry.blob, mime, size: entry.blob.size, name, createdAt: new Date().toISOString() } };
    });
    const db = await openDatabase();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      prepared.forEach(item => store.add(item.record));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('批量写入附件失败。'));
      tx.onabort = () => reject(tx.error || new Error('批量写入附件已中止。'));
    });
    return prepared.map(item => ({
      id: item.id,
      reference: REF_PREFIX + item.id,
      name: item.record.name,
      mime: item.record.mime,
      size: item.record.size
    }));
  }

  async function getBlob(idOrReference) {
    const record = await get(idOrReference);
    return record && record.blob instanceof Blob ? record.blob : null;
  }

  async function getObjectUrl(reference) {
    const id = parseReference(reference);
    if (!id) throw new Error('本机附件引用格式无效。');
    const existing = objectUrls.get(id);
    if (existing) return existing;
    const blob = await getBlob(id);
    if (!blob) throw new Error('本机附件不存在，可能尚未完成迁移或已被清理。');
    if (!root.URL || typeof root.URL.createObjectURL !== 'function') throw new Error('当前浏览器不支持本机附件预览。');
    const url = root.URL.createObjectURL(blob);
    objectUrls.set(id, url);
    return url;
  }

  async function list() {
    const db = await openDatabase();
    const tx = db.transaction(STORE_NAME, 'readonly');
    const records = await requestResult(tx.objectStore(STORE_NAME).getAll());
    return records.map(record => ({ id: record.id, reference: REF_PREFIX + record.id, name: record.name, mime: record.mime, size: record.size, createdAt: record.createdAt }));
  }

  async function deleteMany(ids) {
    const unique = Array.from(new Set((ids || []).map(value => parseReference(value) || String(value || '')).filter(Boolean)));
    if (!unique.length) return 0;
    const db = await openDatabase();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      unique.forEach(id => store.delete(id));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('清理本机附件失败。'));
      tx.onabort = () => reject(tx.error || new Error('清理本机附件已中止。'));
    });
    unique.forEach(id => {
      const url = objectUrls.get(id);
      if (url) root.URL.revokeObjectURL(url);
      objectUrls.delete(id);
    });
    return unique.length;
  }

  async function estimate() {
    if (root.navigator && root.navigator.storage && typeof root.navigator.storage.estimate === 'function') {
      try { return await root.navigator.storage.estimate(); } catch (_) {}
    }
    return null;
  }

  const ready = openDatabase();
  ready.catch(() => {});
  root.ZhixingMediaStore = Object.freeze({
    ready,
    prefix: REF_PREFIX,
    maxFileBytes: MAX_FILE_BYTES,
    parseReference,
    get,
    getBlob,
    put,
    putMany,
    getObjectUrl,
    list,
    deleteMany,
    estimate
  });
})(typeof window !== 'undefined' ? window : globalThis);
