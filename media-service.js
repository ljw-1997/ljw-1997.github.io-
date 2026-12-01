/* IndexedDB-backed local media storage for My Learning Hub. */
(function (root) {
  'use strict';

  const DB_NAME = 'my-learning-hub-media';
  const DB_VERSION = 2;
  const STORE = 'media';
  const QUEUE_STORE = 'uploadQueue';
  const REF_PREFIX = 'indexeddb-media://';
  let dbPromise = null;
  const objectUrlCache = new Map();

  function makeId() {
    if (root.crypto && typeof root.crypto.randomUUID === 'function') return root.crypto.randomUUID();
    return 'media-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 14);
  }

  function normalizeMime(value) {
    let mime = String(value || 'application/octet-stream').toLowerCase().split(';')[0].trim();
    if (['application/x-zip-compressed', 'application/x-zip', 'multipart/x-zip'].includes(mime)) mime = 'application/zip';
    return mime || 'application/octet-stream';
  }

  function referenceFor(id) { return REF_PREFIX + encodeURIComponent(String(id)); }
  function idFromReference(reference) {
    const match = /^indexeddb-media:\/\/([^/?#]+)$/i.exec(String(reference || ''));
    if (!match) return null;
    try { return decodeURIComponent(match[1]); } catch (_) { return null; }
  }

  function openDatabase() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!root.indexedDB) {
        reject(new Error('当前浏览器不支持 IndexedDB，无法安全保存本地媒体文件。'));
        return;
      }
      let request;
      try { request = root.indexedDB.open(DB_NAME, DB_VERSION); }
      catch (error) { reject(error); return; }
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE)) {
          const store = db.createObjectStore(STORE, { keyPath: 'id' });
          store.createIndex('byHash', 'sha256', { unique: false });
          store.createIndex('byCreatedAt', 'createdAt', { unique: false });
        }
        if (!db.objectStoreNames.contains(QUEUE_STORE)) {
          const queue = db.createObjectStore(QUEUE_STORE, { keyPath: 'id' });
          queue.createIndex('byUser', 'userId', { unique: false });
          queue.createIndex('byStatus', 'status', { unique: false });
          queue.createIndex('byUpdatedAt', 'updatedAt', { unique: false });
          queue.createIndex('byUserStatus', ['userId', 'status'], { unique: false });
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => { db.close(); dbPromise = null; };
        resolve(db);
      };
      request.onerror = () => reject(request.error || new Error('无法打开本地媒体数据库。'));
      request.onblocked = () => reject(new Error('本地媒体数据库正在被其他标签页升级，请关闭旧标签页后重试。'));
    }).catch(error => {
      dbPromise = null;
      throw error;
    });
    return dbPromise;
  }

  async function digest(blob) {
    const cryptoObject = root.crypto;
    if (!cryptoObject || !cryptoObject.subtle) return '';
    const bytes = await blob.arrayBuffer();
    const hash = await cryptoObject.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(hash), value => value.toString(16).padStart(2, '0')).join('');
  }

  async function put(blob, metadata = {}) {
    if (!(blob instanceof Blob)) throw new TypeError('媒体对象必须是 Blob 或 File。');
    const id = String(metadata.id || makeId());
    const record = {
      id,
      blob,
      mime: normalizeMime(metadata.mime || blob.type),
      name: String(metadata.name || 'media').slice(0, 180),
      size: Number(blob.size) || 0,
      sha256: String(metadata.sha256 || await digest(blob)),
      createdAt: String(metadata.createdAt || new Date().toISOString()),
      source: String(metadata.source || 'local')
    };
    const db = await openDatabase();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(record);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error || new Error('保存媒体文件失败。'));
      tx.onabort = () => reject(tx.error || new Error('保存媒体文件的事务已中止。'));
    });
    return { ...record, blob: undefined, reference: referenceFor(id) };
  }

  async function putMany(items) {
    if (!Array.isArray(items)) throw new TypeError('媒体列表格式不正确。');
    const prepared = [];
    for (const item of items) {
      if (!item || !(item.blob instanceof Blob)) throw new TypeError('批量导入中包含无效媒体文件。');
      prepared.push({
        id: String(item.id || makeId()),
        blob: item.blob,
        mime: normalizeMime(item.mime || item.blob.type),
        name: String(item.name || 'media').slice(0, 180),
        size: Number(item.blob.size) || 0,
        sha256: String(item.sha256 || await digest(item.blob)),
        createdAt: String(item.createdAt || new Date().toISOString()),
        source: String(item.source || 'restore')
      });
    }
    const ids = new Set();
    for (const item of prepared) {
      if (ids.has(item.id)) throw new Error('媒体导入包含重复 ID：' + item.id);
      ids.add(item.id);
    }
    const db = await openDatabase();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      prepared.forEach(item => store.put(item));
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error || new Error('批量保存媒体文件失败。'));
      tx.onabort = () => reject(tx.error || new Error('批量媒体导入事务已回滚。'));
    });
    return prepared.map(item => ({ ...item, blob: undefined, reference: referenceFor(item.id) }));
  }

  async function get(id) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const request = db.transaction(STORE, 'readonly').objectStore(STORE).get(String(id));
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error || new Error('读取本地媒体失败。'));
    });
  }

  async function getByReference(reference) {
    const id = idFromReference(reference);
    if (!id) return null;
    return get(id);
  }

  async function getBlob(referenceOrId) {
    const id = idFromReference(referenceOrId) || String(referenceOrId || '');
    const record = await get(id);
    return record ? record.blob : null;
  }

  async function resolveUrl(reference) {
    const id = idFromReference(reference);
    if (!id) throw new Error('本地媒体引用格式无效。');
    const cached = objectUrlCache.get(id);
    if (cached) return cached;
    const record = await get(id);
    if (!record || !(record.blob instanceof Blob)) throw new Error('找不到本地媒体文件：' + id);
    const url = URL.createObjectURL(record.blob);
    objectUrlCache.set(id, url);
    return url;
  }

  async function list(ids) {
    const db = await openDatabase();
    if (Array.isArray(ids)) {
      const records = await Promise.all(ids.map(id => get(id)));
      return records.filter(Boolean);
    }
    return new Promise((resolve, reject) => {
      const request = db.transaction(STORE, 'readonly').objectStore(STORE).getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error || new Error('枚举本地媒体失败。'));
    });
  }

  async function remove(ids) {
    const targets = Array.isArray(ids) ? ids : [ids];
    const db = await openDatabase();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      targets.forEach(value => {
        const id = idFromReference(value) || String(value);
        store.delete(id);
        const cached = objectUrlCache.get(id);
        if (cached) URL.revokeObjectURL(cached);
        objectUrlCache.delete(id);
      });
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error || new Error('删除本地媒体失败。'));
      tx.onabort = () => reject(tx.error || new Error('删除本地媒体事务已中止。'));
    });
  }

  function dataUrlToBlob(dataUrl) {
    const match = /^data:([a-z0-9.+-]+\/[a-z0-9.+-]+);base64,([a-z0-9+/=]+)$/i.exec(String(dataUrl || ''));
    if (!match) throw new Error('发现无法识别的旧版 Base64 媒体，已停止迁移以保护原始数据。');
    const binary = atob(match[2]);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
    return new Blob([bytes], { type: normalizeMime(match[1]) });
  }

  async function migrateInlineDataUrls(workspace) {
    const cloned = JSON.parse(JSON.stringify(workspace));
    const cache = new Map();
    const staged = [];
    let changed = false;
    let bytes = 0;
    const attrPattern = /((?:src|href)\s*=\s*)(["'])(data:[^"']+)\2/gi;

    async function visit(value) {
      if (typeof value === 'string') {
        const matches = Array.from(value.matchAll(attrPattern));
        if (!matches.length) return value;
        let output = value;
        for (const match of matches) {
          const dataUrl = match[3];
          let item = cache.get(dataUrl);
          if (!item) {
            const blob = dataUrlToBlob(dataUrl);
            const id = makeId();
            item = { id, blob, mime: normalizeMime(blob.type), name: 'legacy-media', size: blob.size, sha256: await digest(blob), createdAt: new Date().toISOString(), source: 'legacy-migration' };
            cache.set(dataUrl, item);
            staged.push(item);
            bytes += blob.size;
          }
          output = output.replace(match[0], match[1] + match[2] + referenceFor(item.id) + match[2]);
          changed = true;
        }
        return output;
      }
      if (Array.isArray(value)) {
        const result = [];
        for (const item of value) result.push(await visit(item));
        return result;
      }
      if (value && typeof value === 'object') {
        const result = {};
        for (const [key, item] of Object.entries(value)) result[key] = await visit(item);
        return result;
      }
      return value;
    }

    const migrated = await visit(cloned);
    if (staged.length) await putMany(staged);
    return { state: migrated, changed, migratedCount: staged.length, bytes };
  }


  function normaliseUploadTask(task) {
    if (!task || typeof task !== 'object' || !task.id || !task.userId || !task.reference) {
      throw new TypeError('上传队列任务缺少必要字段。');
    }
    const allowed = new Set(['pending', 'uploading', 'failed', 'completed']);
    const status = allowed.has(task.status) ? task.status : 'pending';
    const now = new Date().toISOString();
    return {
      ...task,
      id: String(task.id),
      userId: String(task.userId),
      mediaId: String(task.mediaId || ''),
      reference: String(task.reference),
      objectPath: String(task.objectPath || ''),
      name: String(task.name || 'media').slice(0, 180),
      mime: normalizeMime(task.mime),
      size: Math.max(0, Number(task.size) || 0),
      sha256: String(task.sha256 || ''),
      status,
      progress: Math.max(0, Math.min(100, Number(task.progress) || 0)),
      uploadedBytes: Math.max(0, Number(task.uploadedBytes) || 0),
      totalBytes: Math.max(0, Number(task.totalBytes) || Number(task.size) || 0),
      retryCount: Math.max(0, Number(task.retryCount) || 0),
      lastError: String(task.lastError || '').slice(0, 1000),
      tusFingerprint: String(task.tusFingerprint || ''),
      tusUploadUrl: String(task.tusUploadUrl || ''),
      createdAt: String(task.createdAt || now),
      updatedAt: now,
      completedAt: task.completedAt || null
    };
  }

  async function putUploadTask(task) {
    const record = normaliseUploadTask(task);
    const db = await openDatabase();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(QUEUE_STORE, 'readwrite');
      tx.objectStore(QUEUE_STORE).put(record);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error || new Error('保存上传队列失败。'));
      tx.onabort = () => reject(tx.error || new Error('上传队列事务已中止。'));
    });
    return record;
  }

  async function getUploadTask(id) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const request = db.transaction(QUEUE_STORE, 'readonly').objectStore(QUEUE_STORE).get(String(id));
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error || new Error('读取上传队列失败。'));
    });
  }

  async function updateUploadTask(id, patch) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(QUEUE_STORE, 'readwrite');
      const store = tx.objectStore(QUEUE_STORE);
      const request = store.get(String(id));
      let updated = null;
      request.onsuccess = () => {
        if (!request.result) { tx.abort(); return; }
        updated = normaliseUploadTask({ ...request.result, ...(patch || {}), id: request.result.id, userId: request.result.userId, reference: request.result.reference });
        // Preserve creation time while advancing the update timestamp.
        updated.createdAt = request.result.createdAt;
        store.put(updated);
      };
      request.onerror = () => reject(request.error || new Error('读取待更新的上传任务失败。'));
      tx.oncomplete = () => resolve(updated);
      tx.onerror = () => reject(tx.error || new Error('更新上传队列失败。'));
      tx.onabort = () => resolve(null);
    });
  }

  async function listUploadTasks(filter = {}) {
    const db = await openDatabase();
    const all = await new Promise((resolve, reject) => {
      const request = db.transaction(QUEUE_STORE, 'readonly').objectStore(QUEUE_STORE).getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error || new Error('枚举上传队列失败。'));
    });
    return all.filter(task => (!filter.userId || task.userId === String(filter.userId)) &&
      (!filter.status || task.status === filter.status) &&
      (!filter.excludeCompleted || task.status !== 'completed'))
      .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  }

  async function removeUploadTask(id) {
    const db = await openDatabase();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(QUEUE_STORE, 'readwrite');
      tx.objectStore(QUEUE_STORE).delete(String(id));
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error || new Error('删除上传任务失败。'));
      tx.onabort = () => reject(tx.error || new Error('删除上传任务事务已中止。'));
    });
  }

  async function estimate() {
    try {
      const estimateValue = root.navigator && root.navigator.storage && root.navigator.storage.estimate
        ? await root.navigator.storage.estimate() : null;
      return estimateValue ? { usage: Number(estimateValue.usage) || 0, quota: Number(estimateValue.quota) || 0 } : null;
    } catch (_) { return null; }
  }

  async function getStorageUsage() {
    const db = await openDatabase();
    const media = await new Promise((resolve, reject) => {
      const store = db.transaction(STORE, 'readonly').objectStore(STORE);
      let mediaBytes = 0;
      let mediaCount = 0;
      const addRecord = record => {
        if (!record || typeof record !== 'object') return;
        mediaBytes += Math.max(0, Number(record.size) || Number(record.blob && record.blob.size) || 0);
        mediaCount++;
      };
      if (typeof store.openCursor === 'function') {
        const request = store.openCursor();
        request.onsuccess = () => {
          const cursor = request.result;
          if (cursor) {
            addRecord(cursor.value);
            cursor.continue();
          } else resolve({ mediaBytes, mediaCount });
        };
        request.onerror = () => reject(request.error || new Error('统计本地附件空间失败。'));
        return;
      }
      // Compatibility fallback for minimal IndexedDB implementations.
      const request = store.getAll();
      request.onsuccess = () => {
        (request.result || []).forEach(addRecord);
        resolve({ mediaBytes, mediaCount });
      };
      request.onerror = () => reject(request.error || new Error('统计本地附件空间失败。'));
    });
    const estimateValue = await estimate();
    return {
      mediaBytes: media.mediaBytes,
      mediaCount: media.mediaCount,
      usage: estimateValue ? estimateValue.usage : 0,
      quota: estimateValue ? estimateValue.quota : 0,
      measuredAt: new Date().toISOString()
    };
  }

  const localAdapter = Object.freeze({
    DB_NAME, DB_VERSION, STORE, QUEUE_STORE, REF_PREFIX, makeId, referenceFor, idFromReference, openDatabase,
    put, putMany, get, getByReference, getBlob, resolveUrl, list, remove,
    digest, dataUrlToBlob, migrateInlineDataUrls, estimate, getStorageUsage,
    putUploadTask, getUploadTask, updateUploadTask, listUploadTasks, removeUploadTask
  });
  const mediaService = Object.freeze({
    put,
    putMany,
    getLocal: get,
    getByReference,
    getBlob,
    migrateInlineDataUrls,
    estimate, getStorageUsage,
    putUploadTask, getUploadTask, updateUploadTask, listUploadTasks, removeUploadTask,
    async getMedia(reference) {
      const value = String(reference || '');
      if (value.startsWith(REF_PREFIX)) return getByReference(value);
      if (value.startsWith('data:')) {
        const blob = dataUrlToBlob(value);
        return { blob, mime: blob.type, name: 'legacy-media', size: blob.size };
      }
      if (value.startsWith('supabase-storage://')) {
        const sync = root.EmbeddedSync;
        if (!sync || typeof sync.downloadMediaBlob !== 'function') throw new Error('云端媒体服务尚未就绪，请登录 Supabase 后重试。');
        return sync.downloadMediaBlob(value);
      }
      throw new Error('不支持的媒体引用：' + value);
    },
    async resolveUrl(reference, options = {}) {
      const value = String(reference || '');
      if (value.startsWith(REF_PREFIX)) return resolveUrl(value);
      if (value.startsWith('supabase-storage://')) {
        const sync = root.EmbeddedSync;
        if (!sync || typeof sync.resolveMediaUrl !== 'function') throw new Error('云端媒体服务尚未就绪，请登录 Supabase 后重试。');
        return sync.resolveMediaUrl(value, !!options.forceDownload, options.filename, !!options.forceRefresh);
      }
      throw new Error('不支持的媒体引用：' + value);
    },
    async remove(referenceOrId) {
      return remove(referenceOrId);
    }
  });
  root.EmbeddedMedia = localAdapter;
  root.MediaService = mediaService;
  if (typeof module !== 'undefined' && module.exports) module.exports = localAdapter;
})(typeof window !== 'undefined' ? window : globalThis);
