/* IndexedDB-backed binary media store for offline-first knowledge cards. */
(function (root) {
  'use strict';
  const DB_NAME = 'zhixing-media-store';
  const DB_VERSION = 2;
  const STORE = 'media';
  const RECOVERY_STORE = 'recoveries';
  const LOCAL_PREFIX = 'zhixing-media://';
  let dbPromise = null;

  function makeId() {
    if (root.crypto && typeof root.crypto.randomUUID === 'function') return root.crypto.randomUUID();
    return 'm-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 18);
  }
  function isValidId(id) { return typeof id === 'string' && /^[a-z0-9-]{8,80}$/i.test(id); }
  function localRef(id) { if (!isValidId(id)) throw new Error('媒体 ID 无效。'); return LOCAL_PREFIX + id; }
  function idFromReference(reference) {
    const value = String(reference || '');
    if (!value.startsWith(LOCAL_PREFIX)) return '';
    const id = value.slice(LOCAL_PREFIX.length);
    return isValidId(id) ? id : '';
  }
  function open() {
    if (dbPromise) return dbPromise;
    if (!root.indexedDB) return Promise.reject(new Error('当前浏览器不支持 IndexedDB，无法安全保存离线附件。'));
    dbPromise = new Promise((resolve, reject) => {
      const request = root.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE)) {
          const store = db.createObjectStore(STORE, { keyPath: 'id' });
          store.createIndex('remoteRef', 'remoteRef', { unique: false });
          store.createIndex('createdAt', 'createdAt', { unique: false });
        }
        if (!db.objectStoreNames.contains(RECOVERY_STORE)) {
          db.createObjectStore(RECOVERY_STORE, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => { const db = request.result; db.onversionchange = () => db.close(); resolve(db); };
      request.onerror = () => reject(request.error || new Error('无法打开本地附件数据库。'));
      request.onblocked = () => reject(new Error('本地附件数据库升级被其他标签页阻塞；请关闭其他知行台标签后重试。'));
    }).catch(error => { dbPromise = null; throw error; });
    return dbPromise;
  }
  async function requestResult(mode, action, storeName = STORE) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      let result;
      try { result = action(store); } catch (error) { reject(error); return; }
      tx.oncomplete = () => resolve(result && result.result);
      tx.onerror = () => reject(tx.error || new Error('本地附件数据库事务失败。'));
      tx.onabort = () => reject(tx.error || new Error('本地附件数据库事务已中止。'));
      if (result && typeof result.addEventListener === 'function') {
        result.onsuccess = () => { /* transaction completion resolves the value */ };
        result.onerror = () => reject(result.error || new Error('本地附件数据库请求失败。'));
      }
    });
  }
  async function put(blob, metadata = {}) {
    if (!(blob instanceof Blob)) throw new Error('附件内容必须是 Blob 或 File。');
    const id = metadata.id && isValidId(metadata.id) ? metadata.id : makeId();
    const record = {
      id,
      blob,
      name: String(metadata.name || '附件').replace(/[\\/:*?"<>|]/g, '_').slice(0, 180) || '附件',
      mime: String(metadata.mime || blob.type || 'application/octet-stream').toLowerCase().split(';')[0].slice(0, 160),
      size: Number(blob.size) || 0,
      createdAt: metadata.createdAt || new Date().toISOString(),
      remoteRef: typeof metadata.remoteRef === 'string' ? metadata.remoteRef : ''
    };
    await requestResult('readwrite', store => store.put(record));
    return { id, reference: localRef(id), record };
  }
  async function get(id) {
    if (!isValidId(id)) return null;
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const request = tx.objectStore(STORE).get(id);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error || new Error('读取本地附件失败。'));
    });
  }
  async function getByReference(reference) {
    const id = idFromReference(reference);
    if (id) return get(id);
    const value = String(reference || '');
    if (!value.startsWith('supabase-storage://')) return null;
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const index = tx.objectStore(STORE).index('remoteRef');
      const request = index.get(value);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error || new Error('读取本地附件缓存失败。'));
    });
  }
  async function setRemoteReference(id, remoteRef) {
    const record = await get(id);
    if (!record) throw new Error('待关联的本地附件不存在。');
    record.remoteRef = String(remoteRef || '');
    await requestResult('readwrite', store => store.put(record));
    return record;
  }
  async function setRecoveryPayload(id, payload) {
    const key = String(id || '').trim();
    if (!key || !payload || typeof payload !== 'object') throw new Error('附件恢复记录无效。');
    const record = { id: key, payload, updatedAt: new Date().toISOString() };
    await requestResult('readwrite', store => store.put(record), RECOVERY_STORE);
    return record;
  }
  async function listRecoveryPayloads() {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(RECOVERY_STORE, 'readonly');
      const request = tx.objectStore(RECOVERY_STORE).getAll();
      request.onsuccess = () => resolve(Array.isArray(request.result) ? request.result : []);
      request.onerror = () => reject(request.error || new Error('读取待同步附件恢复记录失败。'));
    });
  }
  async function removeRecoveryPayload(id) {
    const key = String(id || '').trim();
    if (!key) return false;
    await requestResult('readwrite', store => store.delete(key), RECOVERY_STORE);
    return true;
  }
  async function remove(id) {
    if (!isValidId(id)) return false;
    await requestResult('readwrite', store => store.delete(id));
    return true;
  }
  async function removeByReference(reference) {
    const id = idFromReference(reference);
    if (id) return remove(id);
    const record = await getByReference(reference);
    return record ? remove(record.id) : false;
  }
  async function list() {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const request = tx.objectStore(STORE).getAll();
      request.onsuccess = () => resolve(Array.isArray(request.result) ? request.result : []);
      request.onerror = () => reject(request.error || new Error('枚举本地附件失败。'));
    });
  }
  async function stats() {
    const rows = await list();
    return { count: rows.length, bytes: rows.reduce((sum, row) => sum + (Number(row.size) || 0), 0) };
  }
  async function prune(referencedLocalIds, referencedRemoteRefs = []) {
    const local = new Set(referencedLocalIds || []);
    const remote = new Set(referencedRemoteRefs || []);
    // A deleted local attachment may still be waiting for an authenticated
    // device to promote it to shared Storage. Keep those Blobs across reloads.
    const recoveryRows = await listRecoveryPayloads();
    recoveryRows.forEach(row => {
      const payload = row && row.payload;
      (Array.isArray(payload && payload.localReferences) ? payload.localReferences : []).forEach(reference => {
        const id = idFromReference(reference);
        if (id) local.add(id);
      });
    });
    const rows = await list();
    const orphaned = rows.filter(row => !local.has(row.id) && !(row.remoteRef && remote.has(row.remoteRef)));
    for (const row of orphaned) await remove(row.id);
    return { deleted: orphaned.length, bytes: orphaned.reduce((sum, row) => sum + (Number(row.size) || 0), 0) };
  }

  root.ZhixingMediaStore = Object.freeze({
    dbName: DB_NAME, localPrefix: LOCAL_PREFIX, open, put, get, getByReference,
    setRemoteReference, setRecoveryPayload, listRecoveryPayloads, removeRecoveryPayload,
    remove, removeByReference, list, stats, prune,
    idFromReference, localRef
  });
  if (typeof module !== 'undefined' && module.exports) module.exports = root.ZhixingMediaStore;
})(typeof window !== 'undefined' ? window : globalThis);
