/* Supabase Auth + versioned workspace sync for the standalone GitHub Pages app. */
(function () {
  'use strict';

  const TABLE = 'embedded_learning_workspaces';
  const STORAGE_BUCKET = 'knowledge-media';
  const STORAGE_MAX_FILE_BYTES = Number(window.ZHIXING_STORAGE_LIMITS && window.ZHIXING_STORAGE_LIMITS.maxFileBytes) || (50 * 1024 * 1024);
  const STORAGE_MAX_FILE_LABEL = String(window.ZHIXING_STORAGE_LIMITS && window.ZHIXING_STORAGE_LIMITS.maxFileLabel || '50 MB');
  function assertStorageFileSize(file) {
    const size = Number(file && file.size);
    if (Number.isFinite(size) && size > STORAGE_MAX_FILE_BYTES) {
      const name = String(file && file.name || '附件');
      throw new Error('文件“' + name + '”超过单文件上传上限 ' + STORAGE_MAX_FILE_LABEL + '（' + STORAGE_MAX_FILE_BYTES.toLocaleString('en-US') + ' 字节）。请压缩或拆分文件后重试。');
    }
  }
  const SIGNED_URL_TTL = 900;
  const mediaUrlCache = new Map();
  const mediaMigrationInFlight = new Map();
  // Local-to-cloud attachment mappings are intentionally not cached across pushes.
  // Storage objects are checked through their deterministic local-media path on
  // every migration attempt; a cached URL could outlive an object deleted remotely.
  const storageRemovalInFlight = new Set();
  const PENDING_STORAGE_GC_PREFIX = 'embedded-learning-pending-storage-gc-v1:';
  let pendingStorageGcTimer = null;
  let pendingStorageGcPromise = null;
  let pendingStorageGcAttempt = 0;
  const CONFIG_KEY = 'embedded-learning-hub-supabase-config-v1';
  const META_KEY = 'embedded-learning-hub-sync-meta-v1';
  const SDK_URL = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0';
  let SDK = window.supabase || null;
  let sdkLoadPromise = null;

  let client = null;
  let user = null;
  let authSubscription = null;
  let realtimeChannel = null;
  let realtimeUserId = '';
  let pollTimer = null;
  let pushTimer = null;
  let pushRetryAttempt = 0;
  let bootPromise = null;
  let bootUserId = '';
  let dirty = false;
  let conflictRow = null;
  let lastSnapshotFingerprint = '';
  let inFlightUpload = null;
  let pushInFlight = false;
  let pendingPush = false;
  let passwordRecoveryMode = false;
  let applyingRemote = false;
  let lastRemoteNoticeKey = '';
  let lastMediaSyncStats = { uploadedObjects: 0, reusedObjects: 0, uploadedBytes: 0, reusedBytes: 0 };

  const status = {
    configured: false,
    sdkReady: !!(SDK && typeof SDK.createClient === 'function'),
    user: null,
    mode: 'unconfigured',
    message: '云同步尚未配置。',
    revision: 0,
    updatedAt: null,
    error: '',
    hasLocalChanges: false
  };

  function app() { return window.EmbeddedLearningApp || null; }
  function currentState() { const a = app(); return a ? a.getState() : null; }
  function toast(message) { const a = app(); if (a && a.notify) a.notify(message); else console.info('[EmbeddedSync]', message); }
  function localGet(key) { try { return localStorage.getItem(key); } catch (_) { return null; } }
  function localSet(key, value) { try { localStorage.setItem(key, value); return true; } catch (_) { return false; } }
  function readConfig() {
    let saved = null;
    try { saved = JSON.parse(localGet(CONFIG_KEY) || 'null'); } catch (_) {}
    const defaults = window.EMBEDDED_LEARNING_SUPABASE_CONFIG || {};
    const url = String(saved && saved.url || defaults.url || '').trim();
    const publishableKey = String(saved && (saved.publishableKey || saved.anonKey) || defaults.publishableKey || defaults.anonKey || '').trim();
    return { url, publishableKey };
  }
  function readMeta() { try { return JSON.parse(localGet(META_KEY) || 'null') || {}; } catch (_) { return {}; } }
  function writeMeta(meta) { localSet(META_KEY, JSON.stringify(meta)); }
  function stableStringify(value) {
    if (value === null || typeof value !== 'object') return JSON.stringify(value);
    if (Array.isArray(value)) return '[' + value.map(item => stableStringify(item) ?? 'null').join(',') + ']';
    const keys = Object.keys(value).filter(key => typeof value[key] !== 'undefined').sort();
    return '{' + keys.map(key => JSON.stringify(key) + ':' + stableStringify(value[key])).join(',') + '}';
  }
  function fingerprint(value) {
    const input = stableStringify(value);
    let hash = 2166136261;
    for (let i = 0; i < input.length; i++) { hash ^= input.charCodeAt(i); hash = Math.imul(hash, 16777619); }
    return (hash >>> 0).toString(16).padStart(8, '0') + ':' + input.length;
  }
  function emit() {
    status.configured = !!(readConfig().url && readConfig().publishableKey);
    status.sdkReady = !!(SDK && typeof SDK.createClient === 'function');
    status.user = user ? { id: user.id, email: user.email || '' } : null;
    const snapshot = { ...status, user: status.user };
    try { document.dispatchEvent(new CustomEvent('embedded-sync-status', { detail: snapshot })); } catch (_) {}
    const a = app();
    if (a && typeof a.onSyncStatusChanged === 'function') a.onSyncStatusChanged(snapshot);
  }
  function setStatus(mode, message, error) {
    status.mode = mode;
    status.message = message || '';
    status.error = error ? String(error.message || error) : '';
    emit();
  }
  function getAppStateOrThrow() {
    const a = app();
    if (a && typeof a.isRecoveryMode === 'function' && a.isRecoveryMode()) {
      throw new Error('本机工作区处于数据恢复保护模式。云同步已暂停，避免上传临时空白数据或覆盖原始内容；请先导入有效备份或明确初始化工作区。');
    }
    // EmbeddedLearningApp.getState() already returns an isolated JSON snapshot.
    // Avoid a second full-workspace stringify/parse copy on every sync read.
    const value = currentState();
    if (!value || typeof value !== 'object') throw new Error('页面数据还未准备好，请刷新后重试。');
    return value;
  }

  function loadSupabaseSdk() {
    if (SDK && typeof SDK.createClient === 'function') return Promise.resolve(SDK);
    if (window.supabase && typeof window.supabase.createClient === 'function') {
      SDK = window.supabase;
      status.sdkReady = true;
      emit();
      return Promise.resolve(SDK);
    }
    if (sdkLoadPromise) return sdkLoadPromise;
    sdkLoadPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = SDK_URL;
      script.async = true;
      script.dataset.zhixingSupabaseSdk = 'true';
      script.onload = () => {
        SDK = window.supabase || null;
        if (SDK && typeof SDK.createClient === 'function') resolve(SDK);
        else reject(new Error('Supabase SDK 文件已加载，但未提供 createClient 接口。'));
      };
      script.onerror = () => reject(new Error('Supabase SDK 未能加载。请检查网络或 CDN 访问。'));
      document.head.appendChild(script);
    }).then(sdk => {
      status.sdkReady = true;
      emit();
      return sdk;
    }).catch(error => {
      SDK = window.supabase || null;
      status.sdkReady = !!(SDK && typeof SDK.createClient === 'function');
      sdkLoadPromise = null;
      emit();
      throw error;
    });
    return sdkLoadPromise;
  }
  function clearTimers() {
    if (pushTimer) clearTimeout(pushTimer);
    pushRetryAttempt = 0;
    if (pollTimer) clearInterval(pollTimer);
    pushTimer = null;
    pollTimer = null;
  }
  function closeRealtime() {
    if (realtimeChannel && client) client.removeChannel(realtimeChannel).catch(() => {});
    realtimeChannel = null;
    realtimeUserId = '';
  }
  function stopClientListeners() {
    clearTimers();
    closeRealtime();
    if (authSubscription && authSubscription.unsubscribe) authSubscription.unsubscribe();
    authSubscription = null;
  }
  function normaliseCloudRow(row) {
    if (!row || typeof row !== 'object' || !row.user_id || !row.state || typeof row.state !== 'object') return null;
    return { user_id: row.user_id, state: row.state, revision: Number(row.revision) || 1, updated_at: row.updated_at || null };
  }
  function extensionForMime(mime, filename) {
    const known = {
      'image/png':'png','image/jpeg':'jpg','image/gif':'gif','image/webp':'webp','image/avif':'avif','image/bmp':'bmp',
      'application/pdf':'pdf','text/plain':'txt','text/csv':'csv','text/markdown':'md','application/json':'json',
      'application/zip':'zip','application/gzip':'gz','application/octet-stream':'bin',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document':'docx',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'xlsx',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation':'pptx',
      'application/msword':'doc','application/vnd.ms-excel':'xls','application/vnd.ms-powerpoint':'ppt'
    };
    if (known[mime]) return known[mime];
    const match = String(filename || '').toLowerCase().match(/\.([a-z0-9]{1,10})$/);
    return match ? match[1] : 'bin';
  }
  function makeMediaId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
    return 'f' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 18);
  }
  async function blobsEqualChunked(left, right, chunkBytes = 1024 * 1024) {
    if (!(left instanceof Blob) || !(right instanceof Blob) || left.size !== right.size) return false;
    for (let offset = 0; offset < left.size; offset += chunkBytes) {
      const [a, b] = await Promise.all([
        left.slice(offset, Math.min(left.size, offset + chunkBytes)).arrayBuffer(),
        right.slice(offset, Math.min(right.size, offset + chunkBytes)).arrayBuffer()
      ]);
      const first = new Uint8Array(a);
      const second = new Uint8Array(b);
      if (first.length !== second.length) return false;
      for (let index = 0; index < first.length; index++) if (first[index] !== second[index]) return false;
    }
    return true;
  }
  async function uploadBlobToStorage(blob, mime, filename, stableMediaId = '') {
    assertStorageFileSize(blob);
    if (!client || !user) throw new Error('请先登录 Supabase 账号，再将图片或附件上传到 Storage。');
    if (!client.storage || typeof client.storage.from !== 'function') throw new Error('当前 Supabase SDK 未提供 Storage API，请检查 SDK 是否加载成功。');
    const safeMime = String(mime || blob.type || 'application/octet-stream').toLowerCase().split(';')[0].trim();
    // Local IndexedDB media IDs are immutable. Reusing the same ID makes an
    // interrupted retry idempotent; an existing path is reused only after its
    // bytes have been compared, not merely because its size matches.
    const stableId = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(stableMediaId || ''))
      ? String(stableMediaId).toLowerCase() : '';
    const path = String(user.id).toLowerCase() + '/' + (stableId || makeMediaId()) + '.' + extensionForMime(safeMime, filename);
    const storageReference = 'supabase-storage://' + STORAGE_BUCKET + '/' + path;
    let data = null;
    let error = null;
    try {
      ({ data, error } = await client.storage.from(STORAGE_BUCKET).upload(path, blob, {
        cacheControl: '3600', contentType: safeMime, upsert: false
      }));
    } catch (uploadError) {
      // Some SDK/network failures reject the Promise instead of returning
      // { error }. Preserve the deterministic candidate path in either case:
      // the server may have accepted the upload before the response was lost.
      const failure = uploadError && typeof uploadError === 'object' && typeof uploadError.message === 'string'
        ? uploadError
        : new Error(String(uploadError || 'Supabase Storage 上传失败。'));
      failure.storageReference = storageReference;
      throw failure;
    }
    if (error) {
      if (stableId) {
        try {
          const separator = path.lastIndexOf('/');
          const folder = path.slice(0, separator);
          const filenamePart = path.slice(separator + 1);
          const { data: listed, error: listError } = await client.storage.from(STORAGE_BUCKET).list(folder, {
            limit: 100, offset: 0, search: filenamePart
          });
          const existing = !listError && Array.isArray(listed)
            ? listed.find(entry => entry && entry.name === filenamePart && entry.id !== null)
            : null;
          if (existing) {
            const { data: existingBlob, error: downloadError } = await client.storage.from(STORAGE_BUCKET).download(path);
            if (!downloadError && await blobsEqualChunked(blob, existingBlob)) {
              return { reference: 'supabase-storage://' + STORAGE_BUCKET + '/' + path, reused: true };
            }
            const mismatch = new Error('Supabase Storage 中已存在同名附件，但二进制内容不一致；为避免错误复用或丢失附件，已停止同步。');
            mismatch.storageReference = storageReference;
            throw mismatch;
          }
        } catch (verifyError) {
          if (verifyError && /二进制内容不一致/.test(String(verifyError.message || ''))) throw verifyError;
        }
      }
      const failure = error instanceof Error ? error : new Error(String(error && error.message || error || 'Supabase Storage 上传失败。'));
      failure.storageReference = storageReference;
      throw failure;
    }
    return {
      reference: 'supabase-storage://' + STORAGE_BUCKET + '/' + (data && data.path ? data.path : path),
      reused: false
    };
  }
  async function uploadMediaFile(file, contentType, options = {}) {
    if (!file || typeof file !== 'object') throw new Error('没有选择有效的附件文件。');
    assertStorageFileSize(file);
    if (!client || !user) throw new Error('请先登录 Supabase 账号，再将图片或附件上传到 Storage。');
    const config = readConfig();
    const { data: sessionData, error: sessionError } = await client.auth.getSession();
    if (sessionError) throw sessionError;
    const session = sessionData && sessionData.session;
    if (!session || !session.access_token || !session.user || String(session.user.id).toLowerCase() !== String(user.id).toLowerCase()) {
      throw new Error('登录状态已失效，请重新登录后上传附件。');
    }
    const safeMime = String(contentType || file.type || 'application/octet-stream').toLowerCase().split(';')[0].trim();
    const path = String(user.id).toLowerCase() + '/' + makeMediaId() + '.' + extensionForMime(safeMime, file.name || 'attachment.bin');
    const encodedPath = path.split('/').map(segment => encodeURIComponent(segment)).join('/');
    const endpoint = config.url.replace(/\/+$/, '') + '/storage/v1/object/' + encodeURIComponent(STORAGE_BUCKET) + '/' + encodedPath;
    const onProgress = options && typeof options.onProgress === 'function' ? options.onProgress : null;

    // Supabase's standard SDK upload method does not expose byte-level progress.
    // Use the same authenticated Storage REST upload endpoint through XHR so the
    // browser can report actual transmitted bytes without exposing a privileged key.
    if (typeof XMLHttpRequest === 'undefined') {
      const result = await client.storage.from(STORAGE_BUCKET).upload(path, file, {
        cacheControl: '3600', contentType: safeMime, upsert: false
      });
      if (result.error) throw result.error;
      if (onProgress) onProgress(100);
      return 'supabase-storage://' + STORAGE_BUCKET + '/' + (result.data && result.data.path ? result.data.path : path);
    }

    await new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', endpoint, true);
      xhr.setRequestHeader('apikey', config.publishableKey);
      xhr.setRequestHeader('Authorization', 'Bearer ' + session.access_token);
      xhr.setRequestHeader('Content-Type', safeMime);
      xhr.setRequestHeader('cache-control', 'max-age=3600');
      xhr.setRequestHeader('x-upsert', 'false');
      xhr.upload.addEventListener('progress', event => {
        if (!onProgress) return;
        onProgress(event.lengthComputable && event.total > 0 ? Math.min(99, event.loaded / event.total * 100) : null);
      });
      xhr.onload = () => {
        let payload = null;
        try { payload = xhr.responseText ? JSON.parse(xhr.responseText) : null; } catch (_) {}
        if (xhr.status >= 200 && xhr.status < 300) {
          if (onProgress) onProgress(100);
          resolve();
          return;
        }
        const message = payload && (payload.message || payload.error_description || payload.error) || ('Storage 上传失败（HTTP ' + xhr.status + '）。');
        reject(new Error(String(message)));
      };
      xhr.onerror = () => reject(new Error('网络连接中断，Storage 上传未完成。'));
      xhr.onabort = () => reject(new Error('上传已取消。'));
      xhr.send(file);
    });
    return 'supabase-storage://' + STORAGE_BUCKET + '/' + path;
  }
  async function resolveMediaUrl(reference, forceDownload, downloadName, forceRefresh) {
    if (!client || !user) throw new Error('请登录 Supabase 账号后查看私有附件。');
    const match = /^supabase-storage:\/\/knowledge-media\/([0-9a-f-]{36})\/([a-z0-9][a-z0-9._-]{0,159})$/i.exec(String(reference || ''));
    if (!match) throw new Error('附件对象引用格式无效。');
    if (match[1].toLowerCase() !== String(user.id).toLowerCase()) throw new Error('已拒绝访问其他账号的 Storage 对象。');
    const path = match[1] + '/' + match[2];
    const safeDownloadName = String(downloadName || '').replace(/[\\/:*?"<>|]/g, '_').slice(0, 180);
    const cacheKey = path + (forceDownload ? ':download:' + safeDownloadName : ':inline');
    const cached = forceRefresh ? null : mediaUrlCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now() + 60000) return cached.url;
    const options = forceDownload ? { download: safeDownloadName || true } : {};
    const { data, error } = await client.storage.from(STORAGE_BUCKET).createSignedUrl(path, SIGNED_URL_TTL, options);
    if (error) throw error;
    if (!data || !data.signedUrl) throw new Error('Supabase Storage 未返回有效的签名 URL。');
    mediaUrlCache.set(cacheKey, { url: data.signedUrl, expiresAt: Date.now() + SIGNED_URL_TTL * 1000 });
    return data.signedUrl;
  }
  async function downloadMediaBlob(reference) {
    if (!client || !user) throw new Error('请先登录 Supabase 账号，再导出云端附件。');
    const path = mediaReferenceToOwnedPath(reference);
    if (!path) throw new Error('附件不属于当前登录账号，已拒绝下载。');
    const { data, error } = await client.storage.from(STORAGE_BUCKET).download(path);
    if (error) throw error;
    if (!(data instanceof Blob)) throw new Error('Supabase Storage 未返回有效的附件二进制。');
    return { blob: data, name: path.split('/').pop(), type: data.type || 'application/octet-stream', size: data.size };
  }

  function collectStorageMediaReferences(value, result = new Set()) {
    if (!value || typeof value !== 'object' || !Array.isArray(value.notes)) return result;
    const adapter = app();
    if (adapter && typeof adapter.getWorkspaceStorageMediaReferences === 'function') {
      const references = adapter.getWorkspaceStorageMediaReferences(value);
      if (Array.isArray(references)) references.forEach(reference => {
        const path = mediaReferenceToOwnedPath(reference);
        if (path) result.add(path);
      });
      return result;
    }
    // Fallback for startup/order edge cases: only actual supported rich-media
    // elements inside knowledge-card content can own a binary Storage object.
    if (typeof DOMParser !== 'undefined') value.notes.forEach(note => {
      const content = note && typeof note.content === 'string' ? note.content : '';
      if (!content) return;
      const parsed = new DOMParser().parseFromString(content, 'text/html');
      parsed.querySelectorAll('img[src],a.rich-attachment[download][href]').forEach(node => {
        const reference = node.getAttribute('src') || node.getAttribute('href') || '';
        const match = /^supabase-storage:\/\/knowledge-media\/([0-9a-f-]{36})\/([a-z0-9][a-z0-9._-]{0,159})$/i.exec(reference);
        if (match && user && match[1].toLowerCase() === String(user.id).toLowerCase()) result.add(match[1].toLowerCase() + '/' + match[2]);
      });
    });
    return result;
  }

  function mediaReferenceToOwnedPath(reference) {
    const match = /^supabase-storage:\/\/knowledge-media\/([0-9a-f-]{36})\/([a-z0-9][a-z0-9._-]{0,159})$/i.exec(String(reference || ''));
    if (!match || !user || match[1].toLowerCase() !== String(user.id).toLowerCase()) return null;
    return match[1].toLowerCase() + '/' + match[2];
  }
  async function waitForWorkspacePushSettlement(timeoutMs = 20000) {
    const deadline = Date.now() + timeoutMs;
    while (pushInFlight) {
      if (Date.now() >= deadline) throw new Error('等待云同步完成超时；为避免误删，附件暂未清理。');
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }
  async function getStorageCleanupContext() {
    if (!client || !user) throw new Error('请先登录 Supabase 账号，再清理 Storage。');
    if (!client.storage || typeof client.storage.from !== 'function') throw new Error('当前 Supabase SDK 未提供 Storage API。');
    if (status.mode !== 'linked') throw new Error('请先完成云端首次迁移、恢复或冲突处理，并确保同步状态为“云端已连接”。');
    // A local save can happen while an earlier revision is still uploading. Wait
    // for that revision, then push the latest state before deciding an object is
    // orphaned. Never delete against a stale cloud snapshot.
    await waitForWorkspacePushSettlement();
    if (dirty) {
      await pushLocalNow();
      await waitForWorkspacePushSettlement();
    }
    if (status.mode !== 'linked' || dirty || pushInFlight) throw new Error('工作区尚未完成同步或存在冲突。为避免误删，请等待云同步完成后重新扫描。');
    const row = await fetchRow();
    if (!row) throw new Error('云端工作区不存在，已停止清理。');
    const localState = currentState();
    if (!localState || typeof localState !== 'object') throw new Error('无法读取当前工作区，已停止清理。');
    const referencedPaths = collectStorageMediaReferences(localState);
    collectStorageMediaReferences(row.state, referencedPaths);
    // Attachments retained by the 10-second Undo snapshots are still live data:
    // a manual cleanup must not remove them before the user can restore the item.
    const appAdapter = app();
    if (appAdapter && typeof appAdapter.getPendingUndoMediaReferences === 'function') {
      const pendingUndoReferences = appAdapter.getPendingUndoMediaReferences();
      if (Array.isArray(pendingUndoReferences)) {
        pendingUndoReferences.forEach(reference => {
          const path = mediaReferenceToOwnedPath(reference);
          if (path) referencedPaths.add(path);
        });
      }
    }
    // A file can be uploaded while its rich-text form is still open and not yet
    // persisted to the workspace. Treat editor DOM references as live as well.
    if (appAdapter && typeof appAdapter.getActiveEditorStorageMediaReferences === 'function') {
      const activeEditorReferences = appAdapter.getActiveEditorStorageMediaReferences();
      if (Array.isArray(activeEditorReferences)) {
        activeEditorReferences.forEach(reference => {
          const path = mediaReferenceToOwnedPath(reference);
          if (path) referencedPaths.add(path);
        });
      }
    }
    return { row, referencedPaths };
  }
  async function listStorageObjectsRecursive(folderPath, output = [], depth = 0) {
    if (depth > 8) throw new Error('Storage 文件夹嵌套层级异常，已停止扫描。');
    const limit = 100;
    let offset = 0;
    while (true) {
      const { data, error } = await client.storage.from(STORAGE_BUCKET).list(folderPath, {
        limit,
        offset,
        sortBy: { column: 'name', order: 'asc' }
      });
      if (error) throw error;
      const entries = Array.isArray(data) ? data : [];
      for (const entry of entries) {
        if (!entry || typeof entry.name !== 'string' || !entry.name || entry.name === '.' || entry.name === '..') continue;
        const fullPath = folderPath + '/' + entry.name;
        if (!fullPath.startsWith(String(user.id).toLowerCase() + '/')) continue;
        if (entry.id === null) {
          await listStorageObjectsRecursive(fullPath, output, depth + 1);
        } else {
          output.push({ path: fullPath, size: Math.max(0, Number(entry.metadata && entry.metadata.size) || 0) });
        }
      }
      if (entries.length < limit) break;
      offset += entries.length;
      if (offset > 200000) throw new Error('当前账号 Storage 对象数量过大，已停止扫描；请分批处理。');
    }
    return output;
  }
  async function removeOwnedStoragePaths(paths) {
    const prefix = String(user && user.id || '').toLowerCase() + '/';
    const unique = Array.from(new Set((paths || []).filter(path => typeof path === 'string' && path.startsWith(prefix) && !path.includes('..'))));
    // Coalesce overlapping cleanup requests in this tab. The initial inventory
    // prevents counting objects that were already absent before this request.
    const claimed = unique.filter(path => !storageRemovalInFlight.has(path));
    if (!claimed.length) return { deletedObjects: 0, deletedPaths: [] };
    claimed.forEach(path => storageRemovalInFlight.add(path));
    try {
      const beforeObjects = await listStorageObjectsRecursive(String(user.id).toLowerCase());
      const beforePaths = new Set(beforeObjects.map(object => object.path));
      const existing = claimed.filter(path => beforePaths.has(path));
      let deletedObjects = 0;
      const deletedPaths = [];
      for (let index = 0; index < existing.length; index += 1000) {
        const batch = existing.slice(index, index + 1000);
        if (!batch.length) continue;
        const { data, error } = await client.storage.from(STORAGE_BUCKET).remove(batch);
        if (error) throw error;
        let confirmed;
        if (Array.isArray(data)) {
          // Supabase returns the FileObject[] actually removed. Count only names
          // matching this request and its preflight inventory; this also avoids
          // a second inventory race with another device deleting the same path.
          const returned = new Set();
          data.forEach(item => {
            const name = String(item && (item.name || item.path || item.fullPath) || '').replace(/^\/+/, '');
            if (!name) return;
            const match = batch.find(path => path === name || path.endsWith('/' + name));
            if (match && beforePaths.has(match)) returned.add(match);
          });
          confirmed = batch.filter(path => returned.has(path));
        } else {
          // Defensive fallback for non-standard SDK responses: compare the
          // inventory before and after, never assuming the whole batch worked.
          const remaining = await listStorageObjectsRecursive(String(user.id).toLowerCase());
          const remainingPaths = new Set(remaining.map(object => object.path));
          confirmed = batch.filter(path => beforePaths.has(path) && !remainingPaths.has(path));
        }
        deletedObjects += confirmed.length;
        deletedPaths.push(...confirmed);
        confirmed.forEach(path => {
          for (const key of mediaUrlCache.keys()) if (key.startsWith(path + ':')) mediaUrlCache.delete(key);
        });
      }
      return { deletedObjects, deletedPaths };
    } finally {
      claimed.forEach(path => storageRemovalInFlight.delete(path));
    }
  }
  function parseStorageReferenceOwner(reference) {
    const match = /^supabase-storage:\/\/knowledge-media\/([0-9a-f-]{36})\/([a-z0-9][a-z0-9._-]{0,159})$/i.exec(String(reference || ''));
    return match ? { ownerId: match[1].toLowerCase(), path: match[1].toLowerCase() + '/' + match[2] } : null;
  }
  function pendingStorageGcKey(ownerId = user && user.id) {
    const owner = String(ownerId || '').toLowerCase();
    return /^[0-9a-f-]{36}$/i.test(owner) ? PENDING_STORAGE_GC_PREFIX + owner : '';
  }
  function readPendingStorageGc(ownerId = user && user.id) {
    const key = pendingStorageGcKey(ownerId);
    if (!key) return [];
    try {
      const raw = JSON.parse(localGet(key) || '[]');
      const prefix = String(ownerId).toLowerCase() + '/';
      const paths = Array.isArray(raw) ? raw.map(item => typeof item === 'string' ? item : item && item.path).filter(path => typeof path === 'string' && path.startsWith(prefix) && !path.includes('..')) : [];
      return Array.from(new Set(paths));
    } catch (_) { return []; }
  }
  function writePendingStorageGc(paths, ownerId = user && user.id) {
    const key = pendingStorageGcKey(ownerId);
    if (!key) return false;
    const prefix = String(ownerId).toLowerCase() + '/';
    const unique = Array.from(new Set((paths || []).filter(path => typeof path === 'string' && path.startsWith(prefix) && !path.includes('..'))));
    return localSet(key, JSON.stringify(unique.slice(0, 20000)));
  }
  function enqueuePendingStorageGc(references) {
    // Queue by the owner encoded in each private Storage URI, even when the user
    // is temporarily signed out. The queue is never executed until that same
    // owner signs in and passes the live-workspace/RLS checks.
    const grouped = new Map();
    (references || []).forEach(reference => {
      const parsed = parseStorageReferenceOwner(reference);
      if (!parsed) return;
      if (!grouped.has(parsed.ownerId)) grouped.set(parsed.ownerId, new Set(readPendingStorageGc(parsed.ownerId)));
      grouped.get(parsed.ownerId).add(parsed.path);
    });
    let added = 0;
    grouped.forEach((paths, ownerId) => {
      added += paths.size - readPendingStorageGc(ownerId).length;
      writePendingStorageGc(Array.from(paths), ownerId);
    });
    return added;
  }
  function schedulePendingStorageGc(delay = 1000) {
    if (!user || status.mode !== 'linked' || !readPendingStorageGc().length) return;
    if (pendingStorageGcTimer) clearTimeout(pendingStorageGcTimer);
    pendingStorageGcTimer = setTimeout(() => {
      pendingStorageGcTimer = null;
      flushPendingStorageGc().catch(error => {
        console.warn('[EmbeddedSync] Deferred Storage cleanup remains queued.', error);
        pendingStorageGcAttempt++;
        if (client && user && status.mode === 'linked') schedulePendingStorageGc(getPushRetryDelay(pendingStorageGcAttempt));
      });
    }, Math.max(0, Number(delay) || 0));
  }
  async function flushPendingStorageGc() {
    if (pendingStorageGcPromise) return pendingStorageGcPromise;
    if (!user || status.mode !== 'linked') return { deletedObjects: 0, skippedReferenced: 0, pending: readPendingStorageGc().length };
    const task = (async () => {
      const queued = readPendingStorageGc();
      if (!queued.length) return { deletedObjects: 0, skippedReferenced: 0, pending: 0 };
      // This call flushes any dirty workspace revision before looking at cloud refs.
      const { referencedPaths } = await getStorageCleanupContext();
      const safe = queued.filter(path => !referencedPaths.has(path));
      const skippedReferenced = queued.length - safe.length;
      const removal = await removeOwnedStoragePaths(safe);
      // A queued path that is live again is no longer an orphan candidate; a later
      // deletion will enqueue it again. Drop only after the reference check/removal
      // completed successfully. Errors leave the queue durable for retry.
      const current = new Set(readPendingStorageGc());
      queued.forEach(path => current.delete(path));
      writePendingStorageGc(Array.from(current));
      pendingStorageGcAttempt = 0;
      return { deletedObjects: removal.deletedObjects, skippedReferenced, pending: current.size };
    })();
    pendingStorageGcPromise = task;
    try { return await task; }
    finally { if (pendingStorageGcPromise === task) pendingStorageGcPromise = null; }
  }

  async function scanStorageCleanup() {
    const { referencedPaths } = await getStorageCleanupContext();
    const objects = await listStorageObjectsRecursive(String(user.id).toLowerCase());
    const orphaned = objects.filter(object => !referencedPaths.has(object.path));
    return {
      userId: user.id,
      totalObjects: objects.length,
      totalBytes: objects.reduce((sum, object) => sum + object.size, 0),
      referencedObjects: objects.length - orphaned.length,
      referencedBytes: objects.filter(object => referencedPaths.has(object.path)).reduce((sum, object) => sum + object.size, 0),
      orphanObjects: orphaned.length,
      orphanBytes: orphaned.reduce((sum, object) => sum + object.size, 0),
      orphanPaths: orphaned.map(object => object.path),
      scannedAt: new Date().toISOString()
    };
  }
  async function cleanupOrphanedStorage() {
    const report = await scanStorageCleanup();
    let deletedObjects = 0;
    let deletedBytes = 0;
    const objects = await listStorageObjectsRecursive(String(user.id).toLowerCase());
    const details = new Map(objects.map(object => [object.path, object.size]));
    // Recheck references before every delete batch so a newly synced attachment
    // is not removed merely because it was orphaned in an earlier scan.
    for (let index = 0; index < report.orphanPaths.length; index += 1000) {
      const batch = report.orphanPaths.slice(index, index + 1000);
      const { referencedPaths } = await getStorageCleanupContext();
      const safeBatch = batch.filter(path => !referencedPaths.has(path));
      if (!safeBatch.length) continue;
      const removal = await removeOwnedStoragePaths(safeBatch);
      deletedObjects += removal.deletedObjects;
      deletedBytes += removal.deletedPaths.reduce((sum, path) => sum + (details.get(path) || 0), 0);
    }
    const remaining = await scanStorageCleanup();
    return { ...remaining, deletedObjects, deletedBytes };
  }
  async function cleanupRemovedMedia(references) {
    if (!Array.isArray(references) || !references.length) return { deletedObjects: 0, skippedReferenced: 0, pending: 0 };
    const parsed = Array.from(new Map(references.map(parseStorageReferenceOwner).filter(Boolean).map(item => [item.path, item])).values());
    if (!parsed.length) return { deletedObjects: 0, skippedReferenced: 0, pending: 0 };
    enqueuePendingStorageGc(parsed.map(item => 'supabase-storage://' + STORAGE_BUCKET + '/' + item.path));
    const ownedByCurrentUser = user ? parsed.some(item => item.ownerId === String(user.id).toLowerCase()) : false;
    if (!ownedByCurrentUser || status.mode !== 'linked') {
      return { deletedObjects: 0, skippedReferenced: 0, pending: parsed.length, queued: true };
    }
    try {
      return await flushPendingStorageGc();
    } catch (error) {
      // Preserve the paths across reloads/sign-in and retry after the workspace
      // is linked again or the network returns. Never discard them on auth loss.
      schedulePendingStorageGc(getPushRetryDelay(pendingStorageGcAttempt++));
      throw error;
    }
  }

  function containsInlineMedia(value) {
    if (typeof value === 'string') return /(?:src|href)\s*=\s*["']data:[^"']+["']/i.test(value);
    if (Array.isArray(value)) return value.some(containsInlineMedia);
    if (value && typeof value === 'object') return Object.keys(value).some(key => containsInlineMedia(value[key]));
    return false;
  }
  async function migrateStateInlineMedia(state, options = {}) {
    const adapter = app();
    if (!adapter || typeof adapter.getWorkspaceBackupMediaReferences !== 'function' || typeof adapter.replaceWorkspaceMediaReferences !== 'function') {
      throw new Error('附件识别适配器尚未就绪；为防止遗漏附件，已停止云端写入。');
    }
    const references = adapter.getWorkspaceBackupMediaReferences(state);
    const referenceMap = new Map();
    const mediaStats = { referencedObjects: references.length, localObjects: 0, uploadedObjects: 0, reusedObjects: 0, uploadedBytes: 0, reusedBytes: 0 };
    try {
      const uploadable = references.filter(source => /^data:|^indexeddb-media:\/\//i.test(String(source)));
      mediaStats.localObjects = uploadable.length;
      let nextIndex = 0;
      let firstError = null;
      // Two concurrent media transfers improve multi-attachment sync without
      // creating an unbounded upload/Blob-memory spike for large workspaces.
      const workerCount = Math.min(2, uploadable.length);
      const uploadOne = async source => {
        let blob;
        let mime = 'application/octet-stream';
        let filename = 'attachment.bin';
        let stableMediaId = '';
        if (/^indexeddb-media:\/\//i.test(source)) {
          if (options.includeIndexedDb !== true) throw new Error('云端工作区包含本地 IndexedDB 附件引用，当前设备无法确认其二进制内容。为防止丢失，已停止云端写入。');
          const store = window.EmbeddedMediaStore;
          if (!store || typeof store.get !== 'function') throw new Error('本地 IndexedDB 附件库不可用，已停止云端写入。');
          const record = await store.get(source);
          if (!record || !(record.blob instanceof Blob)) throw new Error('本机缺少附件二进制：' + source + '。已停止云端写入以防止生成失效引用。');
          blob = record.blob;
          mime = String(record.type || blob.type || mime).toLowerCase().split(';')[0].trim();
          filename = String(record.name || filename);
          stableMediaId = typeof store.parseReference === 'function' ? store.parseReference(source) : '';
        } else {
          const parts = /^data:([a-z0-9.+-]+\/[a-z0-9.+-]+);base64,([a-z0-9+/=]+)$/i.exec(source);
          if (!parts) throw new Error('发现无法识别的旧版 Base64 附件；为防止数据丢失，已停止本次云端写入。');
          const response = await fetch(source);
          if (!response.ok) throw new Error('读取旧版 Base64 附件失败，未修改云端工作区。');
          blob = await response.blob();
          mime = parts[1].toLowerCase();
          if (['application/x-zip-compressed', 'application/x-zip', 'multipart/x-zip'].includes(mime)) mime = 'application/zip';
          filename = 'legacy.' + extensionForMime(mime);
        }
        let uploaded;
        try {
          uploaded = await uploadBlobToStorage(blob, mime, filename, stableMediaId);
        } catch (error) {
          if (error && error.storageReference) {
            enqueuePendingStorageGc([error.storageReference]);
            if (status.mode === 'linked') schedulePendingStorageGc(5000);
          }
          throw error;
        }
        referenceMap.set(source, uploaded.reference);
        if (uploaded.reused) {
          mediaStats.reusedObjects++;
          mediaStats.reusedBytes += blob.size;
        } else {
          mediaStats.uploadedObjects++;
          mediaStats.uploadedBytes += blob.size;
        }
      };
      const uploadWorker = async () => {
        while (!firstError) {
          const index = nextIndex++;
          if (index >= uploadable.length) return;
          try { await uploadOne(uploadable[index]); }
          catch (error) { firstError = firstError || error; return; }
        }
      };
      await Promise.all(Array.from({ length: workerCount }, () => uploadWorker()));
      if (firstError) throw firstError;
    } catch (error) {
      // One late upload can fail after earlier objects were already written.
      // Queue those successful objects for a reference-checked sweep instead of
      // leaking them permanently; the IndexedDB/Base64 source remains untouched.
      const partialReferences = Array.from(referenceMap.values());
      if (partialReferences.length) {
        enqueuePendingStorageGc(partialReferences);
        if (status.mode === 'linked') schedulePendingStorageGc(5000);
      }
      throw error;
    }
    try {
      const transformed = referenceMap.size ? adapter.replaceWorkspaceMediaReferences(state, referenceMap) : state;
      const remainingLocalReferences = adapter.getWorkspaceBackupMediaReferences(transformed)
        .filter(reference => /^data:|^indexeddb-media:\/\//i.test(String(reference)));
      if (remainingLocalReferences.length) {
        throw new Error('云端工作区仍包含本机专属附件引用；为避免其他设备无法访问，已停止写入 Supabase。');
      }
      return { state: transformed, changed: referenceMap.size > 0, mediaStats, referenceMap };
    } catch (error) {
      // A malformed/unmappable workspace can fail after all bytes were uploaded.
      // Queue every candidate and let the authoritative reference checker decide
      // whether any of them can be reclaimed.
      const uploadedReferences = Array.from(referenceMap.values());
      if (uploadedReferences.length) {
        enqueuePendingStorageGc(uploadedReferences);
        if (status.mode === 'linked') schedulePendingStorageGc(5000);
      }
      throw error;
    }
  }

  async function prepareStateForStorage(snapshot) {
    const originalFingerprint = fingerprint(snapshot);
    const adapter = app();
    const references = adapter && typeof adapter.getWorkspaceBackupMediaReferences === 'function'
      ? adapter.getWorkspaceBackupMediaReferences(snapshot) : [];
    const localMediaReferences = references.filter(reference => /^indexeddb-media:\/\//i.test(String(reference)));
    const result = await migrateStateInlineMedia(snapshot, { includeIndexedDb: true });
    // When no media reference changed, the prepared state is the same isolated
    // snapshot. Reuse its fingerprint instead of serializing the full workspace again.
    const preparedFingerprint = result.changed ? fingerprint(result.state) : originalFingerprint;
    return {
      state: result.state,
      fingerprint: preparedFingerprint,
      changed: result.changed,
      originalFingerprint,
      localMediaReferences,
      cloudMediaReferences: Array.from(result.referenceMap.values()),
      mediaStats: result.mediaStats
    };
  }

  function queuePreparedMediaForReconciliation(prepared) {
    const references = prepared && Array.isArray(prepared.cloudMediaReferences) ? prepared.cloudMediaReferences : [];
    if (!references.length) return 0;
    // A failed/ambiguous workspace write may still have reached the server.
    // Queue the objects, but never delete inline: the later collector checks the
    // authoritative cloud row and local workspace before reclaiming anything.
    const queued = enqueuePendingStorageGc(references);
    if (status.mode === 'linked') schedulePendingStorageGc(5000);
    return queued;
  }
  function requireCloudAcknowledgement(rawRow, expectedState, operation, expectedFingerprint) {
    const row = normaliseCloudRow(rawRow);
    const expected = expectedFingerprint || fingerprint(expectedState);
    if (!row || fingerprint(row.state) !== expected) {
      throw new Error('Supabase ' + operation + '未返回与本次提交完全一致的工作区快照；本机附件副本已保留，云端资源将安全核验后再清理。');
    }
    return row;
  }
  async function commitPreparedMediaAfterCloudAck(prepared) {
    if (!prepared) return false;
    lastMediaSyncStats = { referencedObjects: 0, localObjects: 0, uploadedObjects: 0, reusedObjects: 0, uploadedBytes: 0, reusedBytes: 0, ...(prepared.mediaStats || {}) };
    if (!prepared.changed) return false;
    const adapter = app();
    if (!adapter || typeof adapter.applyRemoteState !== 'function') return false;
    // Never replace a newer local edit. Its IndexedDB blobs remain intact and
    // the newer revision will be uploaded in the next CAS pass.
    if (fingerprint(getAppStateOrThrow()) !== prepared.originalFingerprint) return false;
    try {
      applyingRemote = true;
      adapter.applyRemoteState(prepared.state, { preserveUndo: true });
    } finally {
      applyingRemote = false;
    }
    if (fingerprint(getAppStateOrThrow()) !== prepared.fingerprint) {
      console.warn('[EmbeddedSync] Cloud acknowledged media, but local reference replacement was not durable; local blobs were retained.');
      return false;
    }
    if (prepared.localMediaReferences.length && typeof adapter.cleanupLocalMediaReferences === 'function') {
      try { await adapter.cleanupLocalMediaReferences(prepared.localMediaReferences); }
      catch (error) { console.warn('[EmbeddedSync] Cloud media was acknowledged; local Blob cleanup will be retried safely.', error); }
    }
    return true;
  }

  async function migrateCloudRowMedia(rawRow) {
    const row = normaliseCloudRow(rawRow);
    if (!row) return row;
    // Normalize to the current allow-listed workspace before traversing inline media.
    // This prevents retired module-only Base64 payloads from being uploaded again.
    const adapter = app();
    const sourceState = adapter && typeof adapter.normalizeWorkspaceState === 'function'
      ? adapter.normalizeWorkspaceState(row.state)
      : row.state;
    if (!containsInlineMedia(sourceState)) return row;
    const key = String(user && user.id || '') + ':' + row.revision;
    if (mediaMigrationInFlight.has(key)) return mediaMigrationInFlight.get(key);
    const task = (async () => {
      const result = await migrateStateInlineMedia(sourceState, { includeIndexedDb: false });
      if (!result.changed) return row;
      let updateResult;
      try {
        updateResult = await client.from(TABLE)
          .update({ state: result.state, revision: row.revision + 1, updated_at: new Date().toISOString() })
          .eq('user_id', user.id).eq('revision', row.revision)
          .select('user_id,state,revision,updated_at').maybeSingle();
      } catch (updateError) {
        enqueuePendingStorageGc(Array.from(result.referenceMap.values()));
        throw updateError;
      }
      const { data, error } = updateResult;
      if (error) {
        enqueuePendingStorageGc(Array.from(result.referenceMap.values()));
        throw error;
      }
      if (data) {
        try { return requireCloudAcknowledgement(data, result.state, '旧版云端附件迁移', fingerprint(result.state)); }
        catch (ackError) { enqueuePendingStorageGc(Array.from(result.referenceMap.values())); throw ackError; }
      }
      const latest = await fetchRow();
      if (latest && !containsInlineMedia(adapter && typeof adapter.normalizeWorkspaceState === 'function' ? adapter.normalizeWorkspaceState(latest.state) : latest.state)) return latest;
      throw new Error('云端附件迁移期间检测到并发修改；原始数据库内容未被覆盖，请重新同步。');
    })();
    mediaMigrationInFlight.set(key, task);
    try { return await task; }
    finally { mediaMigrationInFlight.delete(key); }
  }
  async function fetchRow() {
    if (!client || !user) throw new Error('尚未登录。');
    const { data, error } = await client.from(TABLE).select('user_id,state,revision,updated_at').eq('user_id', user.id).maybeSingle();
    if (error) throw error;
    return normaliseCloudRow(data);
  }
  function setLinked(row, snapshot, snapshotFingerprint) {
    // The uploaded snapshot may be older than the live state if the user edits while
    // a network request is in flight. Persist the acknowledged fingerprint, but do
    // not clear the newer local change; schedule a follow-up upload instead.
    const acknowledged = snapshot || getAppStateOrThrow();
    const acknowledgedFp = snapshotFingerprint || fingerprint(acknowledged);
    const liveFp = fingerprint(getAppStateOrThrow());
    const hasNewerLocalChanges = liveFp !== acknowledgedFp;
    status.revision = row.revision;
    status.updatedAt = row.updated_at;
    status.hasLocalChanges = hasNewerLocalChanges;
    status.error = '';
    pushRetryAttempt = 0;
    dirty = hasNewerLocalChanges;
    conflictRow = null;
    lastSnapshotFingerprint = acknowledgedFp;
    writeMeta({ userId: user.id, revision: row.revision, fingerprint: acknowledgedFp, updatedAt: row.updated_at || new Date().toISOString() });
    setStatus('linked', hasNewerLocalChanges ? '云端已保存上一笔修改，正在继续同步最新变更…' : '已连接云端，修改将自动同步。');
    ensureRealtimeAndPolling();
    schedulePendingStorageGc(250);
    if (hasNewerLocalChanges) schedulePush(150);
  }
  function applyRemote(row, message, options = {}) {
    const a = app();
    if (!a || typeof a.applyRemoteState !== 'function') throw new Error('页面适配器未准备好。');
    // Unsaved form state lives in the DOM and is not represented by the persisted
    // workspace fingerprint. Never auto-accept a remote snapshot while a draft is
    // open; convert it into an explicit conflict instead.
    const hasDraft = typeof a.hasActiveDraft === 'function' && a.hasActiveDraft();
    if (hasDraft && options.discardDraft !== true) {
      showConflict(row, '云端已有新版本，但本机存在尚未保存的编辑草稿。请先保存草稿，再选择保留本机；或明确选择采用云端版本。');
      return false;
    }
    const noticeKey = user.id + ':' + row.revision + ':' + fingerprint(row.state);
    applyingRemote = true;
    try {
      a.applyRemoteState(row.state, { discardDraft: options.discardDraft === true });
    } finally {
      applyingRemote = false;
    }
    // The application normalises incoming data to its current allow-listed schema.
    // If retired fields or an older schema version were removed, acknowledge the
    // raw remote payload as the base so the cleaned local snapshot is pushed back
    // with revision compare-and-swap. This physically retires obsolete cloud data.
    setLinked(row, row.state);
    if (message && lastRemoteNoticeKey !== noticeKey) {
      lastRemoteNoticeKey = noticeKey;
      toast(message);
    }
  }
  function showConflict(row, message) {
    conflictRow = row;
    status.revision = row.revision;
    status.updatedAt = row.updated_at;
    status.hasLocalChanges = true;
    dirty = true;
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = null;
    setStatus('conflict', message || '另一台设备已更新云端数据。自动上传已暂停，请选择保留哪个版本。');
    toast('检测到同步冲突：请打开「设置与数据 → 云端同步」选择保留云端或本机版本。');
  }
  async function handleRemoteRow(rawRow) {
    if (!user || status.mode === 'needs-upload' || status.mode === 'needs-restore' || status.mode === 'conflict') return;
    let row = normaliseCloudRow(rawRow);
    if (!row || row.revision <= status.revision) return;
    row = await migrateCloudRowMedia(row);
    if (!row || row.revision <= status.revision) return;
    const meta = readMeta();
    const local = getAppStateOrThrow();
    const localFp = fingerprint(local);
    // Realtime can report our own write before the update promise resolves. Match
    // against the exact in-flight snapshot, not only the current live state: the
    // user may already have made a newer edit while that request was pending.
    const rowFp = fingerprint(row.state);
    const upload = inFlightUpload;
    if (upload && row.revision === upload.expectedRevision + 1 && rowFp === upload.fingerprint) {
      status.revision = row.revision;
      status.updatedAt = row.updated_at;
      lastSnapshotFingerprint = upload.fingerprint;
      writeMeta({ userId: user.id, revision: row.revision, fingerprint: upload.fingerprint, updatedAt: row.updated_at || new Date().toISOString() });
      const hasNewerLocalChanges = localFp !== upload.fingerprint;
      status.hasLocalChanges = hasNewerLocalChanges;
      dirty = hasNewerLocalChanges;
      conflictRow = null;
      setStatus('linked', hasNewerLocalChanges ? '云端已确认上一笔修改，正在继续同步最新变更…' : '本机变更已在云端确认。');
      ensureRealtimeAndPolling();
      if (hasNewerLocalChanges) schedulePush(150);
      return;
    }
    // A revision can advance without changing the workspace payload (for example,
    // duplicate/normalising writes from another client). Acknowledge any such row
    // regardless of the revision gap, but do not re-apply it or show a toast.
    if (rowFp === localFp) {
      status.revision = row.revision;
      status.updatedAt = row.updated_at;
      status.hasLocalChanges = false;
      status.error = '';
      dirty = false;
      conflictRow = null;
      lastSnapshotFingerprint = localFp;
      writeMeta({ userId: user.id, revision: row.revision, fingerprint: localFp, updatedAt: row.updated_at || new Date().toISOString() });
      setStatus('linked', '本机数据已与云端保持一致。');
      ensureRealtimeAndPolling();
      return;
    }
    const localMatchesSynced = meta.userId === user.id && localFp === meta.fingerprint && !dirty;
    if (localMatchesSynced) {
      applyRemote(row, '已自动接收其他设备的更新。');
    } else {
      showConflict(row);
    }
  }
  function ensureRealtimeAndPolling() {
    if (!client || !user || status.mode !== 'linked') return;
    // Keep one subscription per signed-in user. Recreating the channel on every
    // acknowledgement can cause reconnect churn and duplicate change deliveries.
    if (!realtimeChannel || realtimeUserId !== user.id) {
      closeRealtime();
      try {
        realtimeChannel = client.channel('workspace-sync-' + user.id)
          .on('postgres_changes', { event: '*', schema: 'public', table: TABLE, filter: 'user_id=eq.' + user.id }, payload => {
            if (payload && payload.new) handleRemoteRow(payload.new).catch(err => setStatus('error', '接收云端更新失败。', err));
          }).subscribe();
        realtimeUserId = user.id;
      } catch (err) {
        realtimeChannel = null;
        realtimeUserId = '';
        console.warn('[EmbeddedSync] Realtime unavailable; polling remains enabled.', err);
      }
    }
    if (pollTimer) return;
    pollTimer = setInterval(async () => {
      if (!client || !user || status.mode !== 'linked') return;
      try {
        const { data, error } = await client.from(TABLE).select('revision,updated_at').eq('user_id', user.id).maybeSingle();
        if (error) throw error;
        if (data && Number(data.revision) > status.revision) {
          const full = await fetchRow();
          if (full) await handleRemoteRow(full);
        }
      } catch (err) {
        status.error = String(err.message || err);
        // Network failures do not block local work. Keep the last known linked state and retry next poll.
        emit();
      }
    }, 20000);
  }
  async function bootstrapUser(nextUser) {
    if (!nextUser || !nextUser.id) return;
    if (bootPromise && bootUserId === nextUser.id) return bootPromise;
    if (user && user.id !== nextUser.id) mediaUrlCache.clear();
    bootUserId = nextUser.id;
    bootPromise = (async () => {
      user = nextUser;
      status.revision = 0;
      status.updatedAt = null;
      status.error = '';
      status.hasLocalChanges = false;
      dirty = false;
      conflictRow = null;
      clearTimers();
      closeRealtime();
      setStatus('loading', '正在检查云端工作区…');
      let row = await fetchRow();
      if (row) row = await migrateCloudRowMedia(row);
      if (passwordRecoveryMode) {
        setStatus('password-recovery', '重置链接已验证，请设置新密码。');
        return;
      }
      const meta = readMeta();
      const local = getAppStateOrThrow();
      const localFp = fingerprint(local);
      if (!row) {
        status.revision = 0;
        setStatus('needs-upload', '这是该账号的空云端工作区。确认后可将此设备现有数据首次迁移到云端。');
        return;
      }
      if (meta.userId !== user.id) {
        conflictRow = row;
        status.revision = row.revision;
        status.updatedAt = row.updated_at;
        setStatus('needs-restore', '云端已有数据。为避免覆盖，请先从云端恢复，或明确选择用此设备的数据覆盖云端。');
        return;
      }
      const matchesLastSynced = localFp === meta.fingerprint;
      const adapter = app();
      let matchesAfterNormalisation = false;
      if (adapter && typeof adapter.normalizeWorkspaceState === 'function') {
        try { matchesAfterNormalisation = fingerprint(adapter.normalizeWorkspaceState(row.state)) === localFp; }
        catch (_) { matchesAfterNormalisation = false; }
      }
      if (row.revision > Number(meta.revision || 0)) {
        if (matchesLastSynced || matchesAfterNormalisation) {
          applyRemote(row, matchesAfterNormalisation && !matchesLastSynced ? '已清理云端旧版字段并同步当前工作区。' : '已同步其他设备上的最新数据。');
        } else {
          showConflict(row, '本机与云端在上次同步后都发生了修改。为避免丢失数据，请选择保留哪个版本。');
        }
        return;
      }
      if (row.revision < Number(meta.revision || 0)) {
        showConflict(row, '云端版本号低于本机记录的版本。为避免回滚，请检查后手动选择版本。');
        return;
      }
      status.revision = row.revision;
      status.updatedAt = row.updated_at;
      if (matchesLastSynced) {
        setLinked(row, local);
      } else {
        dirty = true;
        status.hasLocalChanges = true;
        lastSnapshotFingerprint = meta.fingerprint || '';
        setStatus('linked', '发现本机有尚未上传的变更，正在安全同步…');
        schedulePush(150);
        ensureRealtimeAndPolling();
      }
    })().catch(err => {
      setStatus('error', '登录成功，但检查云端数据失败；本地数据仍保留。', err);
    }).finally(() => { bootPromise = null; });
    return bootPromise;
  }
  function attachAuthListener() {
    if (!client) return;
    if (authSubscription && authSubscription.unsubscribe) authSubscription.unsubscribe();
    const result = client.auth.onAuthStateChange((event, session) => {
      setTimeout(async () => {
        if (session && session.user) {
          const sameUser = user && user.id === session.user.id;
          user = session.user;
          if (event === 'PASSWORD_RECOVERY') {
            passwordRecoveryMode = true;
            clearTimers();
            closeRealtime();
            status.user = { id: user.id, email: user.email || '' };
            setStatus('password-recovery', '重置链接已验证，请设置新密码。');
            return;
          }
          if (!sameUser || event === 'INITIAL_SESSION' || event === 'SIGNED_IN') {
            await bootstrapUser(session.user);
          } else {
            status.user = { id: user.id, email: user.email || '' };
            emit();
          }
        } else if (event === 'SIGNED_OUT' || event === 'INITIAL_SESSION' || !session) {
          user = null;
          mediaUrlCache.clear();
          passwordRecoveryMode = false;
          bootUserId = '';
          bootPromise = null;
          clearTimers();
          closeRealtime();
          dirty = false;
          conflictRow = null;
          status.user = null;
          status.revision = 0;
          setStatus(status.configured ? 'signed-out' : 'unconfigured', status.configured ? '已保留本机数据。登录后即可继续同步。' : '先配置 Supabase 项目连接信息。');
        }
      }, 0);
    });
    authSubscription = result.data && result.data.subscription;
  }
  function buildClient(config) {
    if (!SDK || typeof SDK.createClient !== 'function') { setStatus('error', 'Supabase JS SDK 未能加载。请检查网络后刷新页面。'); throw new Error('Supabase JS SDK 未能加载。请检查网络后刷新页面。'); }
    stopClientListeners();
    client = SDK.createClient(config.url, config.publishableKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    user = null;
    passwordRecoveryMode = false;
    status.configured = true;
    status.error = '';
    attachAuthListener();
  }
  async function configure(url, publishableKey) {
    url = String(url || '').trim().replace(/\/+$/, '');
    publishableKey = String(publishableKey || '').trim();
    if (!url || !publishableKey) throw new Error('请填写 Supabase Project URL 和 publishable/anon 公共密钥。');
    let parsed;
    try { parsed = new URL(url); } catch (_) { throw new Error('Project URL 格式不正确。'); }
    if (!['https:', 'http:'].includes(parsed.protocol) || (parsed.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(parsed.hostname))) {
      throw new Error('正式站点请使用 HTTPS 格式的 Supabase Project URL。');
    }
    let legacyRole = '';
    if (publishableKey.split('.').length === 3 && typeof window.atob === 'function') {
      try {
        const payload = publishableKey.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
        const padded = payload + '='.repeat((4 - payload.length % 4) % 4);
        const claims = JSON.parse(window.atob(padded));
        legacyRole = String(claims.role || '');
      } catch (_) {}
    }
    if (/service_role|sb_secret_/i.test(publishableKey) || legacyRole === 'service_role') throw new Error('此处不能使用 service_role 或 secret 密钥，请使用 publishable key 或旧版 anon key。');
    localSet(CONFIG_KEY, JSON.stringify({ url, publishableKey }));
    setStatus('loading', '连接配置已保存，正在加载云同步组件…');
    await loadSupabaseSdk();
    buildClient({ url, publishableKey });
    setStatus('loading', '连接配置已保存，正在检查登录状态…');
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    if (data.session && data.session.user) await bootstrapUser(data.session.user);
    else setStatus('signed-out', '连接配置已保存。请登录或创建账号。');
    return true;
  }
  async function signIn(email, password, intent) {
    if (!client) throw new Error('请先保存 Supabase 连接配置。');
    email = String(email || '').trim(); password = String(password || '');
    if (!email || !password) throw new Error('请填写邮箱和密码。');
    if (intent === 'signup') {
      if (password.length < 8) throw new Error('为提高安全性，密码至少需要 8 个字符。');
      const { data, error } = await client.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin + window.location.pathname } });
      if (error) throw error;
      if (data.session && data.user) await bootstrapUser(data.user);
      else setStatus('signed-out', '注册请求已提交。如项目启用了邮箱验证，请先打开验证邮件，再返回网站登录。');
      return data;
    }
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) throw error;
    if (data.user) await bootstrapUser(data.user);
    return data;
  }
  async function signOut() {
    if (!client) return;
    if (status.mode === 'conflict') throw new Error('存在尚未解决的同步冲突。请先处理冲突或导出本机备份，再退出登录。');
    if (dirty && status.mode === 'linked') {
      await pushLocalNow();
      // If the local state changed during an upload, setLinked schedules another
      // pass. Wait for the pending pass before dropping the authenticated session.
      for (let attempt = 0; attempt < 4 && dirty && status.mode === 'linked'; attempt++) {
        await new Promise(resolve => setTimeout(resolve, 200));
        if (dirty && !pushInFlight) await pushLocalNow();
      }
      if (dirty) throw new Error('还有修改尚未同步。请保持联网，等待同步完成后再退出。');
    }
    const { error } = await client.auth.signOut();
    if (error) throw error;
    toast('已退出云同步账号；本机缓存没有被删除。');
  }
  async function resetPassword(email) {
    if (!client) throw new Error('请先保存 Supabase 连接配置。');
    email = String(email || '').trim();
    if (!email) throw new Error('请先在邮箱字段填写要重置密码的地址。');
    const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + window.location.pathname });
    if (error) throw error;
    toast('密码重置邮件已发送（若该地址允许接收邮件）。');
  }
  async function updatePassword(password) {
    if (!client || !user) throw new Error('密码重置会话已失效，请重新打开邮件中的链接。');
    password = String(password || '');
    if (password.length < 8) throw new Error('新密码至少需要 8 个字符。');
    const { data, error } = await client.auth.updateUser({ password });
    if (error) throw error;
    passwordRecoveryMode = false;
    bootPromise = null;
    bootUserId = '';
    await bootstrapUser(data && data.user ? data.user : user);
    toast('密码已更新。');
    return data;
  }
  async function uploadLocal() {
    if (!user || status.mode !== 'needs-upload') throw new Error('当前账号的云端工作区不是空白，不能走首次迁移流程。');
    const prepared = await prepareStateForStorage(getAppStateOrThrow());
    const snapshot = prepared.state;
    setStatus('syncing', '正在上传工作区和附件，并等待 Supabase 确认…');
    const now = new Date().toISOString();
    let data, error;
    try { ({ data, error } = await client.from(TABLE).insert({ user_id: user.id, state: snapshot, revision: 1, updated_at: now }).select('user_id,state,revision,updated_at').single()); }
    catch (insertError) { queuePreparedMediaForReconciliation(prepared); if (status.mode === 'syncing') setStatus('needs-upload', '首次迁移未确认；本机附件仍安全保留，可重试。', insertError); throw insertError; }
    if (error) {
      queuePreparedMediaForReconciliation(prepared);
      if (error.code === '23505') {
        const row = await fetchRow();
        conflictRow = row;
        setStatus('needs-restore', '迁移时发现云端已出现数据。请先恢复云端版本，或明确选择覆盖。');
        return;
      }
      if (status.mode === 'syncing') setStatus('needs-upload', '首次迁移未确认；本机附件仍安全保留，可重试。', error);
      throw error;
    }
    let row;
    try { row = requireCloudAcknowledgement(data, snapshot, '首次迁移', prepared.fingerprint); }
    catch (ackError) { queuePreparedMediaForReconciliation(prepared); if (status.mode === 'syncing') setStatus('needs-upload', 'Supabase 未确认完整工作区；本机附件仍安全保留，可重试。', ackError); throw ackError; }
    await commitPreparedMediaAfterCloudAck(prepared);
    setLinked(row, snapshot, prepared.fingerprint);
    toast('本机工作区数据已迁移到云端。');
  }
  async function restoreCloud() {
    if (!user) throw new Error('请先登录。');
    let row = await fetchRow();
    if (!row) { setStatus('needs-upload', '云端没有数据，可以将此设备数据迁移到云端。'); return; }
    row = await migrateCloudRowMedia(row);
    if (!window.confirm('从云端恢复会覆盖此浏览器当前的工作区数据。建议先导出本机 JSON 备份。确定继续吗？')) return;
    applyRemote(row, '已从云端恢复工作区数据。');
  }
  async function overwriteCloudWithLocal(expectedRow) {
    if (!user) throw new Error('请先登录。');
    const row = expectedRow || conflictRow || await fetchRow();
    if (!row) return uploadLocal();
    const prepared = await prepareStateForStorage(getAppStateOrThrow());
    const snapshot = prepared.state;
    const priorMode = status.mode;
    setStatus('syncing', '正在上传工作区和附件，并等待 Supabase 确认…');
    let data, error;
    try { ({ data, error } = await client.from(TABLE)
      .update({ state: snapshot, revision: row.revision + 1, updated_at: new Date().toISOString() })
      .eq('user_id', user.id).eq('revision', row.revision)
      .select('user_id,state,revision,updated_at').maybeSingle()); }
    catch (updateError) {
      queuePreparedMediaForReconciliation(prepared);
      if (status.mode === 'syncing') { conflictRow = row; setStatus(priorMode === 'needs-restore' ? 'needs-restore' : 'conflict', '云端覆盖请求未能确认；本机附件仍保留，请检查连接后重试。', updateError); }
      throw updateError;
    }
    if (error) {
      queuePreparedMediaForReconciliation(prepared);
      if (status.mode === 'syncing') { conflictRow = row; setStatus(priorMode === 'needs-restore' ? 'needs-restore' : 'conflict', '云端覆盖请求未能确认；本机附件仍保留，请检查连接后重试。', error); }
      throw error;
    }
    if (!data) {
      // The CAS write did not take effect. Uploaded candidates may now be
      // unreferenced; persist them before refreshing the competing cloud row.
      queuePreparedMediaForReconciliation(prepared);
      const newer = await fetchRow();
      showConflict(newer, '覆盖操作期间云端又发生了变化。没有覆盖任何数据，请重新检查冲突。');
      return;
    }
    let acknowledgedRow;
    try { acknowledgedRow = requireCloudAcknowledgement(data, snapshot, '云端覆盖', prepared.fingerprint); }
    catch (ackError) { queuePreparedMediaForReconciliation(prepared); if (status.mode === 'syncing') { conflictRow = row; setStatus(priorMode === 'needs-restore' ? 'needs-restore' : 'conflict', 'Supabase 未确认完整覆盖结果；本机附件仍安全保留。', ackError); } throw ackError; }
    await commitPreparedMediaAfterCloudAck(prepared);
    setLinked(acknowledgedRow, snapshot, prepared.fingerprint);
    toast('云端已更新为此设备的数据。')
  }
  async function forceUploadLocal() {
    if (!user) throw new Error('请先登录。');
    if (!window.confirm('这会用当前设备的数据覆盖云端工作区，其他设备的数据可能丢失。请确认已导出备份并确实要覆盖。')) return;
    await overwriteCloudWithLocal(conflictRow || await fetchRow());
  }
  async function resolveConflict(choice) {
    if (!conflictRow) throw new Error('当前没有待处理的同步冲突。');
    const row = conflictRow;
    if (choice === 'remote') {
      const a = app();
      const hasDraft = Boolean(a && typeof a.hasActiveDraft === 'function' && a.hasActiveDraft());
      const warning = hasDraft ? '当前打开的未保存表单草稿也会被丢弃并重新载入。' : '';
      if (!window.confirm('将采用云端版本并覆盖本机当前数据。' + warning + '建议先导出本机 JSON 备份。确定继续吗？')) return;
      applyRemote(row, '已采用云端版本；本机数据已更新。', { discardDraft: true });
    } else if (choice === 'local') {
      if (!window.confirm('将用本机版本覆盖云端。其他设备尚未同步的更改可能丢失。确定继续吗？')) return;
      await overwriteCloudWithLocal(row);
    } else throw new Error('未知的冲突处理方式。');
  }
  function getPushRetryDelay(attempt, randomValue = Math.random()) {
    const baseMs = 4000;
    const maxMs = 5 * 60 * 1000;
    const exponent = Math.min(10, Math.max(0, Math.floor(Number(attempt) || 0)));
    const rawDelay = Math.min(maxMs, baseMs * (2 ** exponent));
    const jitter = Math.max(0, Math.min(1, Number(randomValue) || 0));
    return Math.min(maxMs, Math.round(rawDelay * (0.8 + jitter * 0.4)));
  }
  function schedulePush(delay) {
    if (!client || !user || status.mode !== 'linked' || !dirty) return;
    if (pushTimer) clearTimeout(pushTimer);
    const waitMs = delay == null ? 850 : Math.max(0, Number(delay) || 0);
    pushTimer = setTimeout(() => {
      pushTimer = null;
      pushLocalNow().catch(err => {
        // Keep local data dirty and retry indefinitely with bounded exponential
        // backoff. A conflict or sign-out intentionally stops automatic retries.
        if (!client || !user || status.mode !== 'linked' || !dirty) return;
        status.hasLocalChanges = true;
        const retryDelay = getPushRetryDelay(pushRetryAttempt++);
        setStatus('linked', `本机数据已保存，云端暂时不可用；${Math.ceil(retryDelay / 1000)} 秒后自动重试。`, err);
        schedulePush(retryDelay);
      });
    }, waitMs);
  }
  async function pushLocalNow() {
    if (!client || !user || status.mode !== 'linked' || !dirty) return;
    if (pushInFlight) { pendingPush = true; return; }
    pushInFlight = true;
    pendingPush = false;
    let uploadFailed = false;
    let prepared = null;
    try {
      prepared = await prepareStateForStorage(getAppStateOrThrow());
      const snapshot = prepared.state;
      const fp = prepared.fingerprint;
      const expectedRevision = status.revision;
      inFlightUpload = { expectedRevision, fingerprint: fp };
      if (fp === lastSnapshotFingerprint) {
        await commitPreparedMediaAfterCloudAck(prepared);
        dirty = false;
        status.hasLocalChanges = false;
        emit();
        return;
      }
      const { data, error } = await client.from(TABLE)
        .update({ state: snapshot, revision: expectedRevision + 1, updated_at: new Date().toISOString() })
        .eq('user_id', user.id).eq('revision', expectedRevision)
        .select('user_id,state,revision,updated_at').maybeSingle();
      if (error) throw error;
      if (!data) {
        const row = await fetchRow();
        queuePreparedMediaForReconciliation(prepared);
        showConflict(row, '上传时发现云端已被其他设备修改。为避免覆盖，自动上传已暂停。');
        return;
      }
      const acknowledgedRow = requireCloudAcknowledgement(data, snapshot, '工作区同步', prepared.fingerprint);
      await commitPreparedMediaAfterCloudAck(prepared);
      setLinked(acknowledgedRow, snapshot, prepared.fingerprint);
    } catch (error) {
      if (prepared) queuePreparedMediaForReconciliation(prepared);
      uploadFailed = true;
      throw error;
    } finally {
      inFlightUpload = null;
      pushInFlight = false;
      const shouldPushAgain = (pendingPush || (!uploadFailed && dirty)) && status.mode === 'linked';
      pendingPush = false;
      if (shouldPushAgain) schedulePush(150);
    }
  }
  async function getProjectUsage() {
    if (!client || !user) throw new Error('请先登录 Supabase 账号，再查看项目容量。');
    if (!client.functions || typeof client.functions.invoke !== 'function') {
      throw new Error('当前 Supabase SDK 不支持 Edge Functions 调用，请刷新页面或更新 SDK。');
    }
    const { data, error } = await client.functions.invoke('usage-monitor', { body: {} });
    if (error) {
      let message = error.message || '容量查询失败。';
      try {
        if (error.context && typeof error.context.json === 'function') {
          const detail = await error.context.json();
          if (detail && (detail.error || detail.message)) message = detail.error || detail.message;
        }
      } catch (_) {}
      throw new Error(message);
    }
    if (!data || typeof data !== 'object' || !Number.isFinite(Number(data.database_bytes)) || !Number.isFinite(Number(data.storage_bytes))) {
      throw new Error('容量监控函数返回的数据格式不正确。请检查 Edge Function 与 SQL 函数是否已部署。');
    }
    return data;
  }

  async function flushLinkedWorkspace(timeoutMs = 120000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (!client || !user) throw new Error('Supabase 登录状态已失效；导入的数据仍保留在本机。');
      if (status.mode !== 'linked') throw new Error('云端同步状态发生变化（' + status.mode + '）；导入数据仍保留在本机。');
      if (pushInFlight) {
        await new Promise(resolve => setTimeout(resolve, 100));
        continue;
      }
      if (!dirty) return true;
      if (pushTimer) { clearTimeout(pushTimer); pushTimer = null; }
      try { await pushLocalNow(); }
      catch (error) {
        status.hasLocalChanges = true;
        schedulePush(getPushRetryDelay(pushRetryAttempt++));
        throw error;
      }
    }
    throw new Error('等待 Supabase 确认导入数据超时；本机数据仍保留，云端同步会继续重试。');
  }
  async function syncImportedWorkspace(options = {}) {
    if (!user) return { synced: false, pending: true, reason: 'signed-out' };
    const readinessDeadline = Date.now() + 120000;
    while (['loading', 'syncing'].includes(status.mode) && Date.now() < readinessDeadline) {
      await new Promise(resolve => setTimeout(resolve, 100));
      if (!user) return { synced: false, pending: true, reason: 'signed-out' };
    }
    if (['loading', 'syncing'].includes(status.mode)) throw new Error('Supabase 登录初始化或上一笔同步尚未完成；导入数据仍安全保留在本机，请稍后重试。');
    if (status.mode === 'linked') {
      dirty = true;
      status.hasLocalChanges = true;
      setStatus('linked', '正在上传导入的工作区和附件到 Supabase…');
      await flushLinkedWorkspace();
      schedulePendingStorageGc(100);
      return { synced: true, mode: status.mode, revision: status.revision, mediaStats: { ...lastMediaSyncStats } };
    }
    if (status.mode === 'needs-upload') {
      await uploadLocal();
      if (status.mode === 'needs-restore' || status.mode === 'conflict') return { synced: false, requiresOverwrite: true, mode: status.mode };
      if (status.mode === 'linked') {
        await flushLinkedWorkspace();
        schedulePendingStorageGc(100);
        return { synced: true, mode: status.mode, revision: status.revision, mediaStats: { ...lastMediaSyncStats } };
      }
    }
    if (status.mode === 'needs-restore' || status.mode === 'conflict') {
      if (options.overwriteCloud !== true) return { synced: false, requiresOverwrite: true, mode: status.mode };
      await overwriteCloudWithLocal(conflictRow || await fetchRow());
      if (status.mode !== 'linked') throw new Error('云端覆盖期间发生并发修改；未确认全部导入内容，请检查同步冲突。');
      await flushLinkedWorkspace();
      schedulePendingStorageGc(100);
      return { synced: true, mode: status.mode, revision: status.revision, mediaStats: { ...lastMediaSyncStats } };
    }
    return { synced: false, pending: true, mode: status.mode };
  }

  async function syncNow() {
    if (!user) throw new Error('请先登录。');
    if (status.mode === 'conflict') throw new Error('请先处理同步冲突。');
    if (status.mode === 'needs-upload') return uploadLocal();
    if (status.mode === 'needs-restore') return restoreCloud();
    if (dirty) return pushLocalNow();
    const row = await fetchRow();
    if (!row) { setStatus('needs-upload', '云端数据不存在，可以迁移本机数据。'); return; }
    await handleRemoteRow(row);
    if (status.mode === 'linked') toast('云端检查完成，当前已是最新版本。');
  }
  function onLocalSave() {
    // Remote state application can trigger app-level persistence hooks in future
    // builds. Never classify that write as a new local edit or echo it to cloud.
    if (applyingRemote) return;
    if (!user) return;
    if (status.mode !== 'linked') return;
    dirty = true;
    status.hasLocalChanges = true;
    setStatus('linked', '本机已保存，正在等待自动上传…');
    schedulePush();
  }
  async function initialiseFromConfig() {
    const cfg = readConfig();
    if (!cfg.url || !cfg.publishableKey) {
      status.configured = false;
      setStatus('unconfigured', '请填写 Supabase Project URL 和 publishable/anon key。');
      return;
    }
    try {
      setStatus('loading', '正在加载 Supabase 云同步组件…');
      await loadSupabaseSdk();
      buildClient(cfg);
      const { data, error } = await client.auth.getSession();
      if (error) throw error;
      if (data.session && data.session.user) await bootstrapUser(data.session.user);
      else setStatus('signed-out', '连接配置已读取，请登录或创建账号。');
    } catch (err) {
      setStatus('error', 'Supabase 连接初始化失败。', err);
    }
  }

  window.EmbeddedSync = {
    getStatus: () => ({ ...status, user: status.user ? { ...status.user } : null, conflict: !!conflictRow }),
    getConfig: readConfig,
    configure,
    signIn,
    signOut,
    resetPassword,
    updatePassword,
    uploadLocal,
    restoreCloud,
    forceUploadLocal,
    resolveConflict,
    syncNow,
    syncImportedWorkspace,
    getProjectUsage,
    uploadMediaFile,
    maxUploadBytes: STORAGE_MAX_FILE_BYTES,
    maxUploadLabel: STORAGE_MAX_FILE_LABEL,
    resolveMediaUrl,
    downloadMediaBlob,
    scanStorageCleanup,
    cleanupOrphanedStorage,
    cleanupRemovedMedia,
    onLocalSave,
    reinitialise: initialiseFromConfig
  };

  // Wake a deferred upload as soon as connectivity returns or a throttled tab
  // becomes active again. Local changes remain dirty until the server acknowledges
  // them, and revision CAS still decides whether the upload is safe.
  window.addEventListener('online', () => {
    if (client && user && dirty && status.mode === 'linked') {
      pushRetryAttempt = 0;
      schedulePush(0);
    }
    if (client && user && status.mode === 'linked') schedulePendingStorageGc(0);
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && client && user && dirty && status.mode === 'linked') {
      schedulePush(0);
    }
    if (!document.hidden && client && user && status.mode === 'linked') schedulePendingStorageGc(0);
  });

  // If config is supplied in sync-config.js, it is picked up automatically on page load.
  initialiseFromConfig();
})();
