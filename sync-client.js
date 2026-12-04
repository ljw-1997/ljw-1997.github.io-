/* Supabase Auth + versioned workspace sync for the standalone GitHub Pages app. */
(function () {
  'use strict';

  const TABLE = 'embedded_learning_workspaces';
  const STORAGE_BUCKET = 'knowledge-media';
  const MEDIA_GC_KEY = 'zhixing-storage-gc-queue-v1';
  const MEDIA_GC_GRACE_MS = 24 * 60 * 60 * 1000;
  const MEDIA_GC_POLL_MS = 5 * 60 * 1000;
  // Safe cross-plan Supabase limit: Free projects support up to 50 MB per object.
  const MAX_MEDIA_BYTES = 50 * 1024 * 1024;
  const RESUMABLE_UPLOAD_THRESHOLD = 6 * 1024 * 1024;
  const TUS_CHUNK_BYTES = 6 * 1024 * 1024;
  let mediaGcInFlight = false;
  let mediaRecoveryInFlight = false;
  let mediaGcTimer = null;
  const SIGNED_URL_TTL = 900;
  const mediaUrlCache = new Map();
  const mediaMigrationInFlight = new Map();
  const CONFIG_KEY = 'embedded-learning-hub-supabase-config-v1';
  const META_KEY = 'embedded-learning-hub-sync-meta-v1';
  const SDK = window.supabase;

  let client = null;
  let user = null;
  let authSubscription = null;
  let realtimeChannel = null;
  let realtimeUserId = '';
  let pollTimer = null;
  let pushTimer = null;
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

  function clone(value) { return JSON.parse(JSON.stringify(value)); }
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
    const value = currentState();
    if (!value || typeof value !== 'object') throw new Error('页面数据还未准备好，请刷新后重试。');
    return clone(value);
  }
  function clearTimers() {
    if (pushTimer) clearTimeout(pushTimer);
    if (pollTimer) clearInterval(pollTimer);
    if (mediaGcTimer) clearInterval(mediaGcTimer);
    pushTimer = null;
    pollTimer = null;
    mediaGcTimer = null;
  }
  function ensureMediaGcPolling() {
    if (mediaGcTimer) return;
    mediaGcTimer = setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      processPendingMediaDeletion().catch(error => console.warn('[EmbeddedSync] Delayed media cleanup deferred.', error));
    }, MEDIA_GC_POLL_MS);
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
    if (Number.isInteger(row.state.version) && row.state.version > 4) {
      throw new Error(`云端工作区版本 v${row.state.version} 高于当前客户端 v4；已停止恢复、覆盖与媒体清理，请升级知行台。`);
    }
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
  function encodeTusMetadataValue(value) {
    const bytes = new TextEncoder().encode(String(value == null ? '' : value));
    let binary = '';
    for (let index = 0; index < bytes.length; index++) binary += String.fromCharCode(bytes[index]);
    return btoa(binary);
  }
  function getTusEndpoint(projectUrl) {
    const parsed = new URL(projectUrl);
    const host = parsed.hostname;
    // Supabase recommends the direct Storage hostname for large uploads.
    // Custom domains fall back to the configured project origin.
    const directHost = host.match(/^([a-z0-9-]+)\.supabase\.co$/i);
    const origin = directHost
      ? parsed.protocol + '//' + directHost[1] + '.storage.supabase.co'
      : parsed.origin;
    return origin.replace(/\/+$/, '') + '/storage/v1/upload/resumable';
  }
  function xhrRequest(method, url, headers, body, onUploadProgress) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open(method, url, true);
      Object.entries(headers || {}).forEach(([name, value]) => xhr.setRequestHeader(name, String(value)));
      if (onUploadProgress && xhr.upload) {
        xhr.upload.addEventListener('progress', event => onUploadProgress(event));
      }
      xhr.onload = () => resolve({
        status: xhr.status,
        responseText: xhr.responseText || '',
        location: xhr.getResponseHeader('Location') || '',
        uploadOffset: xhr.getResponseHeader('Upload-Offset'),
        statusText: xhr.statusText || ''
      });
      xhr.onerror = () => reject(new Error('网络连接中断，Storage 上传未完成。'));
      xhr.onabort = () => reject(new Error('上传已取消。'));
      xhr.ontimeout = () => reject(new Error('Storage 上传超时。'));
      xhr.send(body == null ? null : body);
    });
  }
  function storageErrorMessage(result, fallback) {
    let payload = null;
    try { payload = result && result.responseText ? JSON.parse(result.responseText) : null; } catch (_) {}
    return String(payload && (payload.message || payload.error_description || payload.error) || fallback || ('Storage 上传失败（HTTP ' + (result && result.status || '未知') + '）。'));
  }
  async function readTusOffset(uploadUrl, headers) {
    let lastError = null;
    for (let attempt = 0; attempt < TUS_RETRY_DELAYS.length; attempt++) {
      try {
        if (attempt > 0) await waitForTusRetry(attempt);
        const result = await xhrRequest('HEAD', uploadUrl, { ...headers, 'Tus-Resumable': '1.0.0' }, null);
        if (result.status < 200 || result.status >= 300) {
          throw new Error(storageErrorMessage(result, '无法读取 TUS 上传进度（HTTP ' + result.status + '）。'));
        }
        if (result.uploadOffset == null || String(result.uploadOffset).trim() === '') throw new Error('Supabase TUS 服务未返回有效的 Upload-Offset。');
        const offset = Number(result.uploadOffset);
        if (!Number.isSafeInteger(offset) || offset < 0) throw new Error('Supabase TUS 服务未返回有效的 Upload-Offset。')
        return offset;
      } catch (error) {
        lastError = error;
        if (!isRetryableTusError(error) || attempt === TUS_RETRY_DELAYS.length - 1) throw error;
      }
    }
    throw lastError || new Error('无法恢复 Supabase TUS 上传。');
  }
  const TUS_RETRY_DELAYS = [0, 3000, 5000, 10000, 20000];
  function waitForTusRetry(attempt) {
    return new Promise(resolve => setTimeout(resolve, TUS_RETRY_DELAYS[Math.min(attempt, TUS_RETRY_DELAYS.length - 1)]));
  }
  function isRetryableTusError(error) {
    const message = String(error && error.message || error || '');
    const match = message.match(/HTTP\s+(\d{3})/i);
    if (!match) return true; // Network loss / timeout: ask the server for its committed offset.
    const statusCode = Number(match[1]);
    return statusCode === 408 || statusCode === 409 || statusCode === 423 || statusCode === 429 || statusCode >= 500;
  }
  async function uploadTusResumable(file, endpoint, headers, metadata, onProgress) {
    const uploadHeaders = { apikey: headers.apikey, Authorization: headers.Authorization };
    const uploadMetadata = Object.entries(metadata)
      .map(([key, value]) => key + ' ' + encodeTusMetadataValue(value))
      .join(',');
    const created = await xhrRequest('POST', endpoint, {
      ...uploadHeaders,
      'Tus-Resumable': '1.0.0',
      'Upload-Length': String(file.size),
      'Upload-Metadata': uploadMetadata,
      'x-upsert': 'false'
    }, null);
    if (created.status !== 201 && created.status !== 200) {
      throw new Error(storageErrorMessage(created, '无法创建 Supabase TUS 上传会话（HTTP ' + created.status + '）。'));
    }
    if (!created.location) throw new Error('Supabase TUS 服务没有返回上传地址 Location。');
    const uploadUrl = new URL(created.location, endpoint).toString();
    let offset = 0;
    if (typeof onProgress === 'function') onProgress(0);

    while (offset < file.size) {
      const end = Math.min(offset + TUS_CHUNK_BYTES, file.size);
      const chunk = file.slice(offset, end);
      let retryAttempt = 0;
      while (true) {
        try {
          const result = await xhrRequest('PATCH', uploadUrl, {
            ...uploadHeaders,
            'Tus-Resumable': '1.0.0',
            'Upload-Offset': String(offset),
            'Content-Type': 'application/offset+octet-stream'
          }, chunk, event => {
            if (typeof onProgress !== 'function') return;
            const sent = offset + (event.lengthComputable ? event.loaded : 0);
            onProgress(Math.min(99, sent / file.size * 100));
          });
          if (result.status !== 204) {
            throw new Error(storageErrorMessage(result, 'Supabase TUS 分块上传失败（HTTP ' + result.status + '）。'));
          }
          const nextOffset = Number(result.uploadOffset);
          if (!Number.isSafeInteger(nextOffset) || nextOffset <= offset || nextOffset > file.size) {
            throw new Error('Supabase TUS 返回了无效的上传偏移量。');
          }
          offset = nextOffset;
          retryAttempt = 0;
          if (typeof onProgress === 'function') onProgress(Math.min(99, offset / file.size * 100));
          break;
        } catch (error) {
          if (!isRetryableTusError(error) || retryAttempt >= TUS_RETRY_DELAYS.length - 1) throw error;
          await waitForTusRetry(retryAttempt++);
          // A PATCH may have reached Storage even if its response was lost.
          // HEAD determines the committed offset, preventing duplicate chunks.
          const previousOffset = offset;
          offset = await readTusOffset(uploadUrl, uploadHeaders);
          if (offset < previousOffset) throw new Error('Supabase TUS 上传偏移量意外回退，已停止以保护附件完整性。');
          if (offset > file.size) throw new Error('Supabase TUS 返回的上传偏移量超出文件大小。');
          if (typeof onProgress === 'function') onProgress(Math.min(99, offset / file.size * 100));
          // If the server committed all or part of the chunk, leave the inner
          // retry loop so the next iteration slices exactly from the new offset.
          if (offset > previousOffset || offset >= end) break;
        }
      }
    }
    if (typeof onProgress === 'function') onProgress(100);
  }
  async function uploadStorageObject(file, contentType, filename, onProgress) {
    if (!file || typeof file.size !== 'number') throw new Error('没有选择有效的附件文件。');
    if (Number(file.size) > MAX_MEDIA_BYTES) throw new Error('单个附件不能超过 50 MB（Supabase Free 套餐允许的最高单文件大小）。');
    if (!client || !user) throw new Error('请先登录 Supabase 账号，再将图片或附件上传到 Storage。');
    const config = readConfig();
    const { data: sessionData, error: sessionError } = await client.auth.getSession();
    if (sessionError) throw sessionError;
    const session = sessionData && sessionData.session;
    if (!session || !session.access_token || !session.user || String(session.user.id).toLowerCase() !== String(user.id).toLowerCase()) {
      throw new Error('登录状态已失效，请重新登录后上传附件。');
    }
    const safeMime = String(contentType || file.type || 'application/octet-stream').toLowerCase().split(';')[0].trim();
    const path = String(user.id).toLowerCase() + '/' + makeMediaId() + '.' + extensionForMime(safeMime, filename || file.name || 'attachment.bin');
    const encodedPath = path.split('/').map(segment => encodeURIComponent(segment)).join('/');
    const projectOrigin = config.url.replace(/\/+$/, '');
    const standardEndpoint = projectOrigin + '/storage/v1/object/' + encodeURIComponent(STORAGE_BUCKET) + '/' + encodedPath;
    const authHeaders = { apikey: config.publishableKey, Authorization: 'Bearer ' + session.access_token };

    if (Number(file.size) > RESUMABLE_UPLOAD_THRESHOLD) {
      if (typeof XMLHttpRequest === 'undefined') throw new Error('当前环境不支持 TUS 分块上传；请在浏览器中打开知行台后重试。');
      const tusEndpoint = getTusEndpoint(config.url);
      await uploadTusResumable(file, tusEndpoint, authHeaders, {
        bucketName: STORAGE_BUCKET,
        objectName: path,
        contentType: safeMime,
        cacheControl: '3600'
      }, onProgress);
      return 'supabase-storage://' + STORAGE_BUCKET + '/' + path;
    }

    // Standard upload is optimal for small files (up to 6 MiB).
    if (typeof XMLHttpRequest === 'undefined') {
      const result = await client.storage.from(STORAGE_BUCKET).upload(path, file, {
        cacheControl: '3600', contentType: safeMime, upsert: false
      });
      if (result.error) throw result.error;
      if (typeof onProgress === 'function') onProgress(100);
      return 'supabase-storage://' + STORAGE_BUCKET + '/' + (result.data && result.data.path ? result.data.path : path);
    }
    const result = await xhrRequest('POST', standardEndpoint, {
      ...authHeaders,
      'Content-Type': safeMime,
      'cache-control': 'max-age=3600',
      'x-upsert': 'false'
    }, file, event => {
      if (typeof onProgress === 'function') onProgress(event.lengthComputable && event.total > 0 ? Math.min(99, event.loaded / event.total * 100) : null);
    });
    if (result.status < 200 || result.status >= 300) {
      throw new Error(storageErrorMessage(result, 'Storage 上传失败（HTTP ' + result.status + '）。'));
    }
    if (typeof onProgress === 'function') onProgress(100);
    return 'supabase-storage://' + STORAGE_BUCKET + '/' + path;
  }
  async function uploadBlobToStorage(blob, mime, filename) {
    if (!blob || Number(blob.size) > MAX_MEDIA_BYTES) throw new Error('单个附件不能超过 50 MB。');
    return uploadStorageObject(blob, mime || blob.type, filename || 'attachment.bin', null);
  }
  async function uploadMediaFile(file, contentType, options = {}) {
    if (!file || typeof file !== 'object') throw new Error('没有选择有效的附件文件。');
    if (Number(file.size) > MAX_MEDIA_BYTES) throw new Error('单个附件不能超过 50 MB（Supabase Free 套餐允许的最高单文件大小）。');
    const onProgress = options && typeof options.onProgress === 'function' ? options.onProgress : null;
    return uploadStorageObject(file, contentType, file.name || 'attachment.bin', onProgress);
  }
  async function promoteLocalMediaForRecovery(references) {
    if (!client || !user) throw new Error('请先登录 Supabase 账号，才能将本机附件同步到其他设备。');
    const store = window.ZhixingMediaStore;
    if (!store || typeof store.getByReference !== 'function' || typeof store.setRemoteReference !== 'function') {
      throw new Error('本机附件数据库不可用，无法跨设备保存待恢复附件。');
    }
    const unique = Array.from(new Set((Array.isArray(references) ? references : []).filter(reference => typeof reference === 'string' && reference.startsWith('zhixing-media://'))));
    const promoted = [];
    const failed = [];
    for (const sourceReference of unique) {
      try {
        const record = await store.getByReference(sourceReference);
        if (!record || !record.blob) throw new Error('本机附件二进制不存在。');
        let remoteReference = String(record.remoteRef || '');
        const parsed = parseMediaReference(remoteReference);
        if (!parsed || parsed.userId !== String(user.id).toLowerCase()) {
          remoteReference = await uploadBlobToStorage(record.blob, record.mime || record.blob.type || 'application/octet-stream', record.name || 'attachment.bin');
          await store.setRemoteReference(record.id, remoteReference);
        }
        promoted.push({ sourceReference, reference: remoteReference });
      } catch (error) {
        failed.push({ sourceReference, error: String(error && error.message || error || '附件上传失败。') });
      }
    }
    return { promoted, failed };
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
  function collectStorageMediaReferences(value, result = new Set()) {
    if (typeof value === 'string') {
      const pattern = /supabase-storage:\/\/knowledge-media\/([0-9a-f-]{36})\/([a-z0-9][a-z0-9._-]{0,159})/ig;
      let match;
      while ((match = pattern.exec(value))) {
        if (!user || match[1].toLowerCase() !== String(user.id).toLowerCase()) continue;
        result.add(match[1].toLowerCase() + '/' + match[2]);
      }
    } else if (Array.isArray(value)) {
      value.forEach(item => collectStorageMediaReferences(item, result));
    } else if (value && typeof value === 'object') {
      Object.keys(value).forEach(key => collectStorageMediaReferences(value[key], result));
    }
    return result;
  }
  function parseMediaReference(reference) {
    const match = /^supabase-storage:\/\/knowledge-media\/([0-9a-f-]{36})\/([a-z0-9][a-z0-9._-]{0,159})$/i.exec(String(reference || ''));
    if (!match) return null;
    return { userId: match[1].toLowerCase(), path: match[1].toLowerCase() + '/' + match[2], reference: 'supabase-storage://' + STORAGE_BUCKET + '/' + match[1].toLowerCase() + '/' + match[2] };
  }
  function mediaReferenceToOwnedPath(reference) {
    const parsed = parseMediaReference(reference);
    if (!parsed || !user || parsed.userId !== String(user.id).toLowerCase()) return null;
    return parsed.path;
  }
  async function waitForWorkspacePushSettlement(timeoutMs = 20000) {
    const deadline = Date.now() + timeoutMs;
    while (pushInFlight) {
      if (Date.now() >= deadline) throw new Error('等待云同步完成超时；为避免误删，附件暂未清理。');
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }
  async function getStorageCleanupContext(options) {
    const protectQueued = !options || options.protectQueued !== false;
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
    const queuedPaths = new Set();
    const queuedItemsByPath = new Map();
    const now = Date.now();
    const rememberQueuedItem = item => {
      if (!item || typeof item.path !== 'string' || !item.path.startsWith(String(user.id).toLowerCase() + '/')) return;
      const path = item.path;
      const previous = queuedItemsByPath.get(path);
      const currentDeleteAfter = Number(item.deleteAfter) || 0;
      const previousDeleteAfter = previous ? Number(previous.deleteAfter) || 0 : 0;
      const preferred = !previous || currentDeleteAfter >= previousDeleteAfter ? item : previous;
      queuedItemsByPath.set(path, {
        path,
        scheduledAt: preferred.scheduledAt || item.scheduledAt || new Date().toISOString(),
        deleteAfter: Math.max(currentDeleteAfter, previousDeleteAfter),
        status: preferred.status || item.status || 'scheduled',
        restoreGroupId: preferred.restoreGroupId || item.restoreGroupId || '',
        restorePayload: preferred.restorePayload || item.restorePayload || null
      });
      queuedPaths.add(path);
      if (protectQueued && Math.max(currentDeleteAfter, previousDeleteAfter) > now) referencedPaths.add(path);
    };
    // Attachments retained by active Undo snapshots are still live data; a manual
    // scan must not remove them while the user can still restore the deleted item.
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
    // A durable "restored" tombstone prevents another device's stale local
    // queue from re-scheduling an object after the user has recovered it.
    const restoredPaths = new Set();
    // Keep restore-group snapshots available even when the primary row has
    // already been marked restored by an earlier chunk. If a multi-batch restore
    // is interrupted, remaining scheduled siblings must still be retryable.
    const restorePayloadByGroup = new Map();
    try {
      // Read the entire durable queue in bounded pages. A single fixed-size query
      // can silently omit later rows on projects whose PostgREST max_rows is
      // lower, which made the bulk actions incomplete.
      const pageSize = 500;
      let offset = 0;
      while (true) {
        const { data: queued, error, count } = await client.from('knowledge_media_gc_queue')
          .select('object_path,scheduled_at,delete_after,status,restore_started_at,restore_group_id,restore_payload', { count: 'exact' }).eq('user_id', user.id)
          .range(offset, offset + pageSize - 1);
        if (error) throw error;
        const rows = Array.isArray(queued) ? queued : [];
        rows.forEach(item => {
          if (typeof item.object_path !== 'string') return;
          if (item.restore_group_id && item.restore_payload) restorePayloadByGroup.set(item.restore_group_id, item.restore_payload);
          if (item.status === 'restored') { restoredPaths.add(item.object_path); return; }
          if (!item.status || item.status === 'scheduled' || item.status === 'restoring') rememberQueuedItem({
            path: item.object_path, scheduledAt: item.scheduled_at, deleteAfter: Date.parse(item.delete_after || ''),
            status: item.status || 'scheduled', restoreGroupId: item.restore_group_id || '', restorePayload: item.restore_payload || null
          });
        });
        if (!rows.length || (count !== null && count !== undefined && Number.isFinite(Number(count)) && offset + rows.length >= Number(count))) break;
        offset += rows.length;
        if (offset > 200000) throw new Error('回收队列项目过多，已停止扫描；请分批处理或联系管理员。');
      }
    } catch (error) {
      if (isMediaGcQueueSchemaOutdatedError(error)) throw mediaGcQueueUpgradeError();
      // Older projects without the queue table can use the local fallback only.
      if (!isMediaGcQueueUnavailableError(error)) throw error;
    }
    const localQueue = readMediaGcQueue();
    const restoringPaths = new Set(Array.from(queuedItemsByPath.values()).filter(item => item.status === 'restoring').map(item => item.path));
    const filteredLocalQueue = localQueue.filter(item => !(String(item.userId || '').toLowerCase() === String(user.id).toLowerCase() && (restoredPaths.has(item.path) || restoringPaths.has(item.path))));
    if (filteredLocalQueue.length !== localQueue.length && !writeMediaGcQueue(filteredLocalQueue)) throw new Error('无法清除本机已恢复附件的旧回收记录。');
    filteredLocalQueue.filter(item => String(item.userId || '').toLowerCase() === String(user.id).toLowerCase()).forEach(item => {
      const path = typeof item.path === 'string' && item.path.startsWith(String(user.id).toLowerCase() + '/') ? item.path : mediaReferenceToOwnedPath(item.reference);
      if (path && !restoredPaths.has(path) && !restoringPaths.has(path)) rememberQueuedItem({
        path, scheduledAt: item.scheduledAt, deleteAfter: item.deleteAfter, status: 'scheduled',
        restoreGroupId: item.restoreGroupId || '', restorePayload: item.restorePayload || null
      });
    });
    const queuedItems = Array.from(queuedItemsByPath.values());
    // Each restore group stores its source snapshot once. Propagate it to all
    // visible members for rendering and batch operations without duplicating
    // large rich-text HTML in localStorage and PostgreSQL.
    queuedItems.filter(item => item.restoreGroupId && item.restorePayload)
      .forEach(item => restorePayloadByGroup.set(item.restoreGroupId, item.restorePayload));
    queuedItems.forEach(item => {
      if (!item.restorePayload && item.restoreGroupId && restorePayloadByGroup.has(item.restoreGroupId)) item.restorePayload = restorePayloadByGroup.get(item.restoreGroupId);
    });
    return { row, referencedPaths, queuedPaths, restoredPaths, queuedItems };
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
    let removed = 0;
    for (let index = 0; index < unique.length; index += 1000) {
      const batch = unique.slice(index, index + 1000);
      if (!batch.length) continue;
      const { data, error } = await client.storage.from(STORAGE_BUCKET).remove(batch);
      if (error) throw error;
      removed += Array.isArray(data) ? data.length : batch.length;
      batch.forEach(path => {
        for (const key of mediaUrlCache.keys()) if (key.startsWith(path + ':')) mediaUrlCache.delete(key);
      });
    }
    return removed;
  }
  async function scanStorageCleanup() {
    const { referencedPaths, queuedPaths, restoredPaths = new Set(), queuedItems } = await getStorageCleanupContext();
    const objects = await listStorageObjectsRecursive(String(user.id).toLowerCase());
    const byPath = new Map(objects.map(object => [object.path, object]));
    const queued = objects.filter(object => queuedPaths.has(object.path));
    const restored = objects.filter(object => restoredPaths.has(object.path));
    const orphaned = objects.filter(object => !referencedPaths.has(object.path) && !queuedPaths.has(object.path) && !restoredPaths.has(object.path));
    const referenced = objects.filter(object => referencedPaths.has(object.path) && !queuedPaths.has(object.path) && !restoredPaths.has(object.path));
    const queuedDetails = queuedItems.filter(item => byPath.has(item.path)).map(item => ({ ...item, size: byPath.get(item.path).size, name: item.path.split('/').pop() })).sort((a, b) => Number(a.deleteAfter || 0) - Number(b.deleteAfter || 0));
    return {
      userId: user.id,
      totalObjects: objects.length,
      totalBytes: objects.reduce((sum, object) => sum + object.size, 0),
      referencedObjects: referenced.length,
      referencedBytes: referenced.reduce((sum, object) => sum + object.size, 0),
      queuedObjects: queued.length,
      queuedBytes: queued.reduce((sum, object) => sum + object.size, 0),
      restoredObjects: restored.length,
      restoredBytes: restored.reduce((sum, object) => sum + object.size, 0),
      orphanObjects: orphaned.length,
      orphanBytes: orphaned.reduce((sum, object) => sum + object.size, 0),
      orphanPaths: orphaned.map(object => object.path),
      queuedPaths: queued.map(object => object.path),
      queuedItems: queuedDetails,
      scannedAt: new Date().toISOString()
    };
  }
  async function restoreQueuedMedia(paths, commitRestore, restoreInfo = null) {
    if (mediaGcInFlight) throw new Error('附件回收任务正在执行，请稍后重新扫描并恢复。');
    if (!Array.isArray(paths) || !paths.length) throw new Error('请选择回收队列中的附件。');
    if (!client || !user || status.mode !== 'linked') throw new Error('请先登录并完成云端同步，再恢复附件。');
    if (typeof commitRestore !== 'function') throw new Error('缺少原始载体恢复步骤；为避免只取消回收却没有恢复内容，已阻止本次操作。');
    const ownerPrefix = String(user.id).toLowerCase() + '/';
    const requested = Array.from(new Set(paths));
    if (requested.some(path => typeof path !== 'string' || !path.startsWith(ownerPrefix) || path.includes('..'))) throw new Error('只能恢复当前登录账号目录中的附件。');
    if (requested.length > 100) throw new Error('单次最多恢复 100 个回收队列附件，请分批操作。');
    mediaGcInFlight = true;
    let claimedPaths = [];
    let durableQueueAvailable = true;
    try {
      const localQueue = readMediaGcQueue();
      const localByPath = new Map(localQueue
        .filter(item => String(item.userId || '').toLowerCase() === String(user.id).toLowerCase())
        .map(item => [item.path, item]));
      let dbRows = [];
      try {
        // Promote an offline queue first so the claim and recovery metadata are
        // visible to every device before any source content is changed.
        await persistLocalMediaGcQueue();
        const { data, error } = await client.from('knowledge_media_gc_queue')
          .select('object_path,status,restore_group_id,restore_payload,restore_started_at')
          .eq('user_id', user.id).in('object_path', requested);
        if (error) throw error;
        dbRows = Array.isArray(data) ? data : [];
      } catch (error) {
        if (isMediaGcQueueSchemaOutdatedError(error)) throw mediaGcQueueUpgradeError();
        const onlyLocalQueue = requested.every(path => localByPath.has(path));
        if (!onlyLocalQueue || !isMediaGcQueueUnavailableError(error)) throw new Error('无法验证 Supabase 回收队列；请检查回收队列表和 storage-media.sql 后重试。');
        durableQueueAvailable = false;
      }

      const rowByPath = new Map(dbRows.map(row => [row.object_path, row]));
      const items = requested.map(path => {
        const row = rowByPath.get(path) || {};
        const local = localByPath.get(path) || {};
        return {
          path,
          status: row.status || (localByPath.has(path) ? 'scheduled' : ''),
          restoreGroupId: row.restore_group_id || local.restoreGroupId || '',
          restorePayload: row.restore_payload || local.restorePayload || null
        };
      });
      const payloadByGroup = new Map(items.filter(item => item.restoreGroupId && item.restorePayload)
        .map(item => [item.restoreGroupId, item.restorePayload]));
      items.forEach(item => {
        if (!item.restorePayload && item.restoreGroupId && payloadByGroup.has(item.restoreGroupId)) item.restorePayload = payloadByGroup.get(item.restoreGroupId);
      });
      const expectedRestoreGroupId = restoreInfo && typeof restoreInfo.restoreGroupId === 'string' ? restoreInfo.restoreGroupId : '';
      const expectedRestorePayload = restoreInfo && restoreInfo.restorePayload && typeof restoreInfo.restorePayload === 'object' ? restoreInfo.restorePayload : null;
      if (expectedRestorePayload) {
        if (!expectedRestoreGroupId || items.some(item => item.restoreGroupId !== expectedRestoreGroupId)) {
          throw new Error('回收队列原始载体分组与恢复请求不一致，已阻止恢复。');
        }
        if (items.some(item => !item.restorePayload)) {
          let anchoredPayload = null;
          if (durableQueueAvailable) {
            const anchorPath = Array.isArray(expectedRestorePayload.groupPaths) ? expectedRestorePayload.groupPaths[0] : '';
            if (typeof anchorPath !== 'string' || !anchorPath.startsWith(ownerPrefix)) throw new Error('原始附件分组锚点无效，已阻止恢复。');
            const { data: anchorRows, error: anchorError } = await client.from('knowledge_media_gc_queue')
              .select('object_path,status,restore_group_id,restore_payload').eq('user_id', user.id).eq('object_path', anchorPath).limit(1);
            if (anchorError) throw new Error('无法验证原始附件分组快照；已阻止恢复。' + String(anchorError.message || anchorError));
            const anchor = Array.isArray(anchorRows) ? anchorRows[0] : null;
            if (!anchor || anchor.restore_group_id !== expectedRestoreGroupId) throw new Error('原始附件分组记录已不存在或发生变化，已阻止恢复。');
            anchoredPayload = anchor.restore_payload || null;
          } else {
            anchoredPayload = localQueue.find(item => item.restoreGroupId === expectedRestoreGroupId && item.restorePayload)?.restorePayload || null;
          }
          const samePayload = (actual, expected) => Boolean(actual && actual.version === expected.version && actual.mode === expected.mode &&
            actual.carrierType === expected.carrierType && actual.carrierId === expected.carrierId &&
            actual.beforeContent === expected.beforeContent && actual.afterContent === expected.afterContent && actual.afterUpdatedAt === expected.afterUpdatedAt &&
            JSON.stringify(actual.groupPaths) === JSON.stringify(expected.groupPaths) &&
            JSON.stringify(actual.removedReferences) === JSON.stringify(expected.removedReferences) &&
            JSON.stringify(actual.restoreFragments || []) === JSON.stringify(expected.restoreFragments || []));
          if (!samePayload(anchoredPayload, expectedRestorePayload)) throw new Error('原始附件分组快照缺失或已变化，已阻止恢复。');
          items.forEach(item => { if (!item.restorePayload) item.restorePayload = anchoredPayload; });
        }
      }
      if (items.some(item => !item.status || item.status === 'restored')) throw new Error('部分附件已不在待回收状态中，请重新扫描后再操作。');
      if (items.some(item => item.status === 'restoring')) {
        const stale = items.every(item => {
          const row = rowByPath.get(item.path);
          const started = Date.parse(row && row.restore_started_at || '');
          return Number.isFinite(started) && Date.now() - started > 10 * 60 * 1000;
        });
        if (!stale || !durableQueueAvailable) throw new Error('这些附件正在由另一台设备恢复；请稍后重新扫描。');
        const { error } = await client.from('knowledge_media_gc_queue')
          .update({ status: 'scheduled', restore_started_at: null })
          .eq('user_id', user.id).eq('status', 'restoring').in('object_path', requested);
        if (error) throw new Error('上次恢复操作可能中断，但无法安全释放恢复锁；请稍后重试。' + String(error.message || error));
        const { data, error: reloadError } = await client.from('knowledge_media_gc_queue')
          .select('object_path,status,restore_group_id,restore_payload,restore_started_at')
          .eq('user_id', user.id).in('object_path', requested);
        if (reloadError) throw reloadError;
        dbRows = Array.isArray(data) ? data : [];
        for (const path of requested) rowByPath.set(path, dbRows.find(row => row.object_path === path) || {});
        items.forEach(item => { item.status = (rowByPath.get(item.path) || {}).status || ''; });
        if (items.some(item => item.status !== 'scheduled')) throw new Error('恢复队列状态已变化，请重新扫描后再操作。');
      }
      if (items.some(item => item.status !== 'scheduled')) throw new Error('部分附件当前不可恢复，请重新扫描后再操作。');
      if (items.some(item => {
        const payload = item.restorePayload;
        return !payload || payload.version !== 1 || payload.mode !== 'replace-note-content' || payload.carrierType !== 'note' ||
          typeof payload.carrierId !== 'string' || !payload.carrierId || typeof payload.beforeContent !== 'string' ||
          typeof payload.afterContent !== 'string' || !Array.isArray(payload.groupPaths) || !payload.groupPaths.length;
      })) {
        throw new Error('该附件没有记录原始载体及插入位置，不能安全恢复到原位置；回收计划保持不变。');
      }
      const groupIds = new Set(items.map(item => item.restoreGroupId).filter(Boolean));
      if (groupIds.size > 1) throw new Error('本次恢复包含多个原始载体操作，请按知识卡片分组恢复。');
      const restoreGroupPaths = new Set(items[0].restorePayload.groupPaths);
      if (!restoreGroupPaths.size || requested.some(path => !restoreGroupPaths.has(path))) {
        throw new Error('恢复附件集合与原始编辑分组不一致；为避免跨载体恢复，已阻止本次操作。');
      }

      // A recovery must never resurrect an HTML reference to a missing Storage
      // object. Keep every queue row untouched if even one member is absent.
      const requiredObjectPaths = new Set(requested);
      const restoreReferences = Array.isArray(items[0].restorePayload.removedReferences) ? items[0].restorePayload.removedReferences : [];
      const storagePrefix = 'supabase-storage://knowledge-media/';
      restoreReferences.forEach(reference => {
        if (typeof reference !== 'string' || !reference.startsWith(storagePrefix)) throw new Error('原始附件引用记录不完整，已阻止恢复。');
        const path = reference.slice(storagePrefix.length);
        if (!path.startsWith(ownerPrefix) || path.includes('..')) throw new Error('原始附件引用不属于当前账号，已阻止恢复。');
        requiredObjectPaths.add(path);
      });
      const objectList = await listStorageObjectsRecursive(ownerPrefix.slice(0, -1));
      const existingPaths = new Set(objectList.map(object => object.path));
      const missingPaths = Array.from(requiredObjectPaths).filter(path => !existingPaths.has(path));
      if (missingPaths.length) throw new Error(`原始附件对象已不存在（${missingPaths.length} 个）；已阻止恢复原始内容，回收队列保持不变。`);

      if (durableQueueAvailable) {
        const nowIso = new Date().toISOString();
        const { data: claimedRows, error } = await client.from('knowledge_media_gc_queue')
          .update({ status: 'restoring', restore_started_at: nowIso })
          .eq('user_id', user.id).eq('status', 'scheduled').in('object_path', requested)
          .select('object_path,status,restore_group_id,restore_payload');
        if (error) throw new Error('无法取得云端恢复锁；附件仍留在回收队列中。' + String(error.message || error));
        claimedPaths = (Array.isArray(claimedRows) ? claimedRows : []).map(row => row && row.object_path).filter(Boolean);
        if (claimedPaths.length !== requested.length) {
          if (claimedPaths.length) await client.from('knowledge_media_gc_queue').update({ status: 'scheduled', restore_started_at: null })
            .eq('user_id', user.id).eq('status', 'restoring').in('object_path', claimedPaths);
          claimedPaths = [];
          throw new Error('恢复过程中队列状态已被其他设备修改；没有更改原始载体，请重新扫描。');
        }
        items.forEach(item => {
          const claimed = claimedRows.find(row => row.object_path === item.path);
          if (claimed) {
            item.restoreGroupId = claimed.restore_group_id || item.restoreGroupId;
            item.restorePayload = claimed.restore_payload || item.restorePayload;
          }
        });
      }

      let restoreCommitResult = null;
      try {
        restoreCommitResult = await commitRestore({ paths: requested, items, durable: durableQueueAvailable });
      } catch (error) {
        if (durableQueueAvailable && claimedPaths.length) {
          const { error: releaseError } = await client.from('knowledge_media_gc_queue')
            .update({ status: 'scheduled', restore_started_at: null })
            .eq('user_id', user.id).eq('status', 'restoring').in('object_path', claimedPaths);
          if (releaseError) console.warn('[EmbeddedSync] Failed to release media restore claim; queue remains protected from GC.', releaseError);
        }
        claimedPaths = [];
        throw error;
      }

      if (durableQueueAvailable) {
        const { data: restoredRows, error } = await client.from('knowledge_media_gc_queue')
          .update({ status: 'restored', restored_at: new Date().toISOString(), restore_started_at: null })
          .eq('user_id', user.id).eq('status', 'restoring').in('object_path', requested).select('object_path');
        if (error) throw new Error('原始载体已恢复并同步，但无法写入云端恢复标记；恢复锁会继续保护附件，重新扫描后可再次确认。' + String(error.message || error));
        const confirmed = new Set((Array.isArray(restoredRows) ? restoredRows : []).map(row => row && row.object_path).filter(Boolean));
        if (requested.some(path => !confirmed.has(path))) throw new Error('原始载体已恢复并同步，但未能确认全部云端恢复标记；附件仍受恢复锁保护，请重新扫描。');
      }

      // In local-only fallback mode, copy the group snapshot to remaining
      // siblings before removing this <=100-item chunk. This lets the next
      // chunk recover the same carrier/content snapshot after the anchor row
      // has left the local queue.
      if (!durableQueueAvailable && expectedRestoreGroupId && expectedRestorePayload) {
        localQueue.forEach(item => {
          if (String(item.userId || '').toLowerCase() === String(user.id).toLowerCase() && item.restoreGroupId === expectedRestoreGroupId && !item.restorePayload) {
            item.restorePayload = expectedRestorePayload;
          }
        });
      }
      const completed = new Set(requested);
      const remainingLocal = localQueue.filter(item => !(String(item.userId || '').toLowerCase() === String(user.id).toLowerCase() && completed.has(item.path)));
      if (!writeMediaGcQueue(remainingLocal)) throw new Error('原始载体已恢复，但本机回收队列缓存未能更新；请重新扫描，云端状态已保护附件。');
      return {
        restoredObjects: requested.length, missingObjects: 0, dequeuedObjects: requested.length,
        durable: durableQueueAvailable, items,
        restorePosition: restoreCommitResult && restoreCommitResult.restorePosition === 'end' ? 'end' : 'original'
      };
    } finally { mediaGcInFlight = false; }
  }

  async function deleteQueuedMediaImmediately(paths) {
    if (mediaGcInFlight) throw new Error('附件回收任务正在执行，请稍后重新扫描并删除。');
    if (!Array.isArray(paths) || !paths.length) throw new Error('请选择回收队列中的附件。');
    if (!client || !user || status.mode !== 'linked') throw new Error('请先登录并完成云端同步，再立即删除附件。');
    const ownerPrefix = String(user.id).toLowerCase() + '/';
    const requested = Array.from(new Set(paths.filter(path => typeof path === 'string' && path.startsWith(ownerPrefix) && !path.includes('..'))));
    if (!requested.length) throw new Error('没有可处理的本账号附件路径。');
    if (requested.length > 100) throw new Error('单次最多立即删除 100 个回收队列附件，请分批操作。');
    mediaGcInFlight = true;
    try {
    // Prove every requested path is actually in this account's delayed queue.
    const localQueued = new Set(readMediaGcQueue()
      .filter(item => String(item.userId || '').toLowerCase() === String(user.id).toLowerCase())
      .map(item => item.path));
    let dbQueued = new Set();
    let dataForRestore = [];
    let durableQueueAvailable = true;
    try {
      const { data, error } = await client.from('knowledge_media_gc_queue')
        .select('object_path,status').eq('user_id', user.id).in('object_path', requested);
      if (error) throw error;
      dataForRestore = Array.isArray(data) ? data : [];
      dbQueued = new Set(dataForRestore.filter(item => item.status === 'scheduled').map(item => item.object_path));
    } catch (error) {
      if (isMediaGcQueueSchemaOutdatedError(error)) throw mediaGcQueueUpgradeError();
      const onlyLocalQueue = requested.every(path => localQueued.has(path));
      if (!onlyLocalQueue || !isMediaGcQueueUnavailableError(error)) throw new Error('无法验证 Supabase 回收队列；请检查队列表、RLS 与 storage-media.sql 后重试。');
      durableQueueAvailable = false;
      console.warn('[EmbeddedSync] Immediate media deletion is using the local-only fallback queue because the durable queue table is not installed.', error);
    }
    const protectedInRestore = new Set((Array.isArray(dataForRestore) ? dataForRestore : []).filter(item => item.status === 'restored' || item.status === 'restoring').map(item => item.object_path));
    const queuedRequested = requested.filter(path => !protectedInRestore.has(path) && (localQueued.has(path) || dbQueued.has(path)));
    if (queuedRequested.length !== requested.length) throw new Error('部分附件已不在回收队列中，请重新扫描后再操作。');

    // First fresh check, then a second full check immediately before Storage
    // removal. This skips the 24-hour delay, not ownership/live-reference safety.
    const firstContext = await getStorageCleanupContext({ protectQueued: false });
    const firstEligible = queuedRequested.filter(path => firstContext.queuedPaths.has(path) && !firstContext.referencedPaths.has(path));
    const finalContext = await getStorageCleanupContext({ protectQueued: false });
    const safePaths = firstEligible.filter(path => finalContext.queuedPaths.has(path) && !finalContext.referencedPaths.has(path));
    const protectedPaths = queuedRequested.filter(path => !safePaths.includes(path));
    const objectList = await listStorageObjectsRecursive(ownerPrefix.slice(0, -1));
    const sizeByPath = new Map(objectList.map(object => [object.path, object.size]));

    // removeOwnedStoragePaths enforces owner-prefix checks and evicts signed URL caches.
    const deletedObjects = safePaths.length ? await removeOwnedStoragePaths(safePaths) : 0;
    const deletedBytes = safePaths.reduce((sum, path) => sum + (sizeByPath.get(path) || 0), 0);

    // Once the user explicitly requests immediate action, referenced objects are
    // unqueued rather than left to a future automatic delete. They are preserved.
    if (durableQueueAvailable) {
      try {
        for (let offset = 0; offset < queuedRequested.length; offset += 100) {
          const batch = queuedRequested.slice(offset, offset + 100);
          const { error } = await client.from('knowledge_media_gc_queue').delete().eq('user_id', user.id).eq('status', 'scheduled').in('object_path', batch);
          if (error) throw error;
        }
      } catch (error) {
        if (!isMediaGcQueueUnavailableError(error)) throw new Error('Storage 对象已按安全检查处理，但无法移除 Supabase 回收队列记录；本机队列已保留，请稍后重试清理队列。' + String(error.message || error));
        durableQueueAvailable = false;
      }
    }
    const completed = new Set(queuedRequested);
    const localQueue = readMediaGcQueue();
    const remainingLocal = localQueue.filter(item => !(String(item.userId || '').toLowerCase() === String(user.id).toLowerCase() && completed.has(item.path)));
    if (!writeMediaGcQueue(remainingLocal)) throw new Error('Storage 对象处理完成，但无法更新本机回收队列；刷新后会再次核对。');
    return { deletedObjects, deletedBytes, protectedObjects: protectedPaths.length, protectedPaths, dequeuedObjects: queuedRequested.length };
    } finally { mediaGcInFlight = false; }
  }
  async function cleanupOrphanedStorage() {
    const report = await scanStorageCleanup();
    if (!report.orphanPaths.length) return { ...report, scheduledObjects: 0, scheduledBytes: 0, deletedObjects: 0, deletedBytes: 0 };
    const sizeByPath = new Map((await listStorageObjectsRecursive(String(user.id).toLowerCase())).map(object => [object.path, object.size]));
    const references = report.orphanPaths.map(path => 'supabase-storage://' + STORAGE_BUCKET + '/' + path);
    const queued = await cleanupRemovedMedia(references);
    const scheduledPaths = report.orphanPaths.slice(0, Math.max(0, Number(queued.scheduledObjects) || 0));
    const scheduledBytes = scheduledPaths.reduce((sum, path) => sum + (sizeByPath.get(path) || 0), 0);
    const remaining = await scanStorageCleanup();
    return { ...remaining, scheduledObjects: queued.scheduledObjects || 0, scheduledBytes, deletedObjects: 0, deletedBytes: 0 };
  }
  function isMediaGcQueueUnavailableError(error) {
    const code = String(error && error.code || '').toUpperCase();
    const message = String(error && error.message || error || '');
    return ['42P01', 'PGRST204', 'PGRST205'].includes(code) || /could not find the table[^\n]*knowledge_media_gc_queue|knowledge_media_gc_queue[^\n]*(?:does not exist|not found|schema cache)/i.test(message);
  }
  function isMediaGcQueueSchemaOutdatedError(error) {
    const code = String(error && error.code || '').toUpperCase();
    const message = String(error && error.message || error || '');
    return code === '42703' || /column ["']?(?:status|restore_started_at|restore_group_id|restore_payload)["']? does not exist|knowledge_media_gc_queue[^\n]*(?:status|restore_started_at|restore_group_id|restore_payload)[^\n]*(?:column|schema cache)/i.test(message);
  }
  function mediaGcQueueUpgradeError() {
    return new Error('Supabase 回收队列尚未升级：请在 SQL Editor 重新运行 supabase/sql/storage-media.sql，再刷新页面。');
  }
  function readMediaGcQueue() {
    try { const value = JSON.parse(localGet(MEDIA_GC_KEY) || '[]'); return Array.isArray(value) ? value : []; }
    catch (_) { return []; }
  }
  function writeMediaGcQueue(queue) { return localSet(MEDIA_GC_KEY, JSON.stringify(queue)); }
  async function persistLocalMediaGcQueue() {
    // The GC queue is an independent per-user table. Persisting it only needs an
    // authenticated Supabase session; the workspace itself may still be syncing.
    if (!client || !user) return 0;
    const all = readMediaGcQueue();
    const pending = all.filter(item => String(item.userId || '').toLowerCase() === String(user.id).toLowerCase());
    if (!pending.length) return 0;
    const existing = new Map();
    const stableJson = value => {
      if (Array.isArray(value)) return '[' + value.map(stableJson).join(',') + ']';
      if (value && typeof value === 'object') return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + stableJson(value[key])).join(',') + '}';
      return JSON.stringify(value);
    };
    for (let offset = 0; offset < pending.length; offset += 500) {
      const batch = pending.slice(offset, offset + 500);
      const paths = batch.map(item => item.path).filter(path => typeof path === 'string' && path.startsWith(String(user.id).toLowerCase() + '/'));
      if (!paths.length) continue;
      const { data, error } = await client.from('knowledge_media_gc_queue')
        .select('object_path,scheduled_at,delete_after,status,restored_at,restore_started_at,restore_group_id,restore_payload').eq('user_id', user.id).in('object_path', paths);
      if (error) {
        if (isMediaGcQueueSchemaOutdatedError(error)) throw mediaGcQueueUpgradeError();
        throw error;
      }
      (Array.isArray(data) ? data : []).forEach(row => existing.set(row.object_path, row));
    }
    const isStaleRestoredEntry = item => {
      const row = existing.get(item.path);
      // A restoring row is a cross-device claim. A stale local queue item must
      // never turn that claim back into a scheduled deletion.
      if (row && row.status === 'restoring') return true;
      if (!row || row.status !== 'restored') return false;
      const localScheduledAt = Date.parse(item.scheduledAt || '');
      const restoredAt = Date.parse(row.restored_at || '');
      return !Number.isFinite(localScheduledAt) || !Number.isFinite(restoredAt) || localScheduledAt <= restoredAt;
    };
    const restoredPaths = new Set(pending.filter(isStaleRestoredEntry).map(item => item.path));
    const activePending = pending.filter(item => !restoredPaths.has(item.path));
    const merged = activePending.map(item => {
      const row = existing.get(item.path);
      if (!row || row.status === 'restored') return item;
      const dbDeleteAfter = Date.parse(row.delete_after || '');
      const localScheduledAt = Date.parse(item.scheduledAt || '');
      const dbScheduledAt = Date.parse(row.scheduled_at || '');
      const localDeletionIsNewer = Number.isFinite(localScheduledAt) && (!Number.isFinite(dbScheduledAt) || localScheduledAt > dbScheduledAt);
      if (Number.isFinite(dbDeleteAfter) && dbDeleteAfter > Number(item.deleteAfter)) {
        return {
          ...item,
          scheduledAt: localDeletionIsNewer ? item.scheduledAt : (row.scheduled_at || item.scheduledAt),
          deleteAfter: dbDeleteAfter,
          restoreGroupId: localDeletionIsNewer && item.restoreGroupId ? item.restoreGroupId : (row.restore_group_id || item.restoreGroupId || ''),
          restorePayload: localDeletionIsNewer && item.restorePayload ? item.restorePayload : (row.restore_payload || item.restorePayload || null)
        };
      }
      return item;
    });
    const toUpsert = merged.filter(item => {
      const row = existing.get(item.path);
      if (!row || row.status === 'restored') return true;
      const deleteAfterAdvanced = Number(item.deleteAfter) > Date.parse(row.delete_after || '') + 1000;
      // A path can be scheduled by an earlier draft cleanup and later removed
      // from a saved knowledge card. Even when its existing grace period is
      // longer, the newest carrier/group snapshot must reach the shared DB or
      // another device will see an un-restorable stale queue item.
      const restoreMetadataChanged = Boolean(item.restoreGroupId) && (
        String(row.restore_group_id || '') !== String(item.restoreGroupId) ||
        (item.restorePayload && stableJson(row.restore_payload || null) !== stableJson(item.restorePayload))
      );
      return deleteAfterAdvanced || restoreMetadataChanged;
    });
    if (toUpsert.length) {
      // Only a fresh local deletion event (scheduledAt later than restored_at)
      // can deliberately re-schedule a restored object. Stale device entries
      // are discarded above and cannot reset the durable tombstone.
      const rows = toUpsert.map(item => ({
        user_id: user.id, object_path: item.path, scheduled_at: item.scheduledAt,
        delete_after: new Date(item.deleteAfter).toISOString(), status: 'scheduled', restored_at: null, restore_started_at: null,
        restore_group_id: item.restoreGroupId || null, restore_payload: item.restorePayload || null
      }));
      const { error } = await client.from('knowledge_media_gc_queue').upsert(rows, { onConflict: 'user_id,object_path' });
      if (error) throw error;
    }
    const mergedByKey = new Map(merged.map(item => [String(item.userId).toLowerCase() + ':' + item.path, item]));
    const updated = all
      .filter(item => !(String(item.userId || '').toLowerCase() === String(user.id).toLowerCase() && restoredPaths.has(item.path)))
      .map(item => mergedByKey.get(String(item.userId || '').toLowerCase() + ':' + item.path) || item);
    if (!writeMediaGcQueue(updated)) throw new Error('无法更新本机附件回收队列。');
    return merged.length;
  }
  async function processPendingMediaDeletion() {
    if (mediaGcInFlight || !client || !user || status.mode !== 'linked') return { deletedObjects: 0, pendingObjects: readMediaGcQueue().length };
    // Recover any local-only attachments that were deleted while this device was
    // signed out/offline before running GC. Their Blobs are held in IndexedDB.
    try { await processPendingLocalMediaRecovery(); }
    catch (error) { console.warn('[EmbeddedSync] Pending local media recovery deferred.', error); }
    mediaGcInFlight = true;
    try {
      let durableQueueAvailable = true;
      try { await persistLocalMediaGcQueue(); }
      catch (error) {
        if (isMediaGcQueueUnavailableError(error)) durableQueueAvailable = false;
        else throw new Error('无法确认云端回收队列状态；为避免删除已恢复的附件，本次回收已暂停。' + String(error.message || error));
      }
      const nowIso = new Date().toISOString();
      const localQueue = readMediaGcQueue();
      const localDue = localQueue.filter(item => item && String(item.userId || '').toLowerCase() === String(user.id).toLowerCase() && Number(item.deleteAfter) <= Date.now());
      let dbDue = [];
      try {
        const query = client.from('knowledge_media_gc_queue')
          .select('object_path,scheduled_at,delete_after,status').eq('user_id', user.id).eq('status', 'scheduled').lte('delete_after', nowIso).limit(1000);
        const { data, error } = await query;
        if (error) throw error;
        dbDue = Array.isArray(data) ? data : [];
      } catch (error) {
        if (isMediaGcQueueSchemaOutdatedError(error)) throw mediaGcQueueUpgradeError();
        if (isMediaGcQueueUnavailableError(error)) durableQueueAvailable = false;
        else throw new Error('无法读取云端回收队列；为避免误删，本次回收已暂停。' + String(error.message || error));
      }
      if (!localDue.length && !dbDue.length) return { deletedObjects: 0, pendingObjects: localQueue.length };
      if (!durableQueueAvailable && dbDue.length) throw new Error('云端回收队列不可用；已暂停删除。');
      const context = await getStorageCleanupContext();
      const duePaths = new Set();
      localDue.forEach(item => { const path = mediaReferenceToOwnedPath(item.reference); if (path) duePaths.add(path); });
      dbDue.forEach(item => { if (typeof item.object_path === 'string' && item.object_path.startsWith(String(user.id).toLowerCase() + '/')) duePaths.add(item.object_path); });
      // Require fresh queue membership as well as no live reference. This lets a
      // restore on any device cancel deletion before the Storage remove call.
      const safePaths = Array.from(duePaths).filter(path => context.queuedPaths.has(path) && !context.referencedPaths.has(path));
      const deletedObjects = safePaths.length ? await removeOwnedStoragePaths(safePaths) : 0;
      const completedPaths = new Set(duePaths);
      const remaining = localQueue.filter(item => !(String(item.userId || '').toLowerCase() === String(user.id).toLowerCase() && completedPaths.has(item.path)));
      if (!writeMediaGcQueue(remaining)) throw new Error('Storage 回收结果已处理，但本机队列未能更新；刷新后会重新核对。');
      if (dbDue.length && durableQueueAvailable) {
        const paths = dbDue.map(item => item.object_path).filter(path => typeof path === 'string' && path.startsWith(String(user.id).toLowerCase() + '/'));
        if (paths.length) {
          const { error } = await client.from('knowledge_media_gc_queue').delete().eq('user_id', user.id).eq('status', 'scheduled').in('object_path', paths);
          if (error) throw error;
        }
      }
      return { deletedObjects, protectedObjects: duePaths.size - safePaths.length, pendingObjects: remaining.length };
    } finally { mediaGcInFlight = false; }
  }
  async function cleanupRemovedMedia(references, restoreInfo = null) {
    if (!Array.isArray(references) || !references.length) return { deletedObjects: 0, scheduledObjects: 0, skippedReferenced: 0 };
    // Schedule locally even while signed out/offline. The owner UUID in a reference
    // scopes the queue; actual Storage access still requires the same authenticated user.
    const candidates = Array.from(new Map(references.map(parseMediaReference).filter(Boolean).map(item => [item.userId + ':' + item.path, item])).values());
    if (!candidates.length) return { deletedObjects: 0, scheduledObjects: 0, skippedReferenced: 0 };
    const now = Date.now();
    const queue = readMediaGcQueue();
    const restoreGroupId = restoreInfo && typeof restoreInfo.restoreGroupId === 'string' ? restoreInfo.restoreGroupId : '';
    const baseRestorePayload = restoreInfo && restoreInfo.restorePayload && typeof restoreInfo.restorePayload === 'object'
      ? clone(restoreInfo.restorePayload) : null;
    const restorePayload = baseRestorePayload ? { ...baseRestorePayload, groupPaths: candidates.map(item => item.path) } : null;
    const additions = candidates.map((item, index) => ({
      userId: item.userId,
      path: item.path,
      reference: item.reference,
      scheduledAt: new Date(now).toISOString(),
      deleteAfter: now + MEDIA_GC_GRACE_MS,
      restoreGroupId,
      // Store the source snapshot once per group. All sibling rows share the
      // group ID and retrieve the primary snapshot during a queue scan.
      restorePayload: index === 0 ? restorePayload : null
    }));
    const candidateKeys = new Set(additions.map(item => item.userId + ':' + item.path));
    const updatedQueue = queue.filter(item => !candidateKeys.has(String(item.userId || '').toLowerCase() + ':' + item.path)).concat(additions);
    const stored = writeMediaGcQueue(updatedQueue);
    if (!stored) throw new Error('浏览器无法保存附件延迟回收队列；为避免误删，未安排清理。');
    let durableObjects = 0;
    // A queue may be recorded while signed out/offline. Once the same account is
    // linked, processPendingMediaDeletion promotes it to the shared Supabase table.
    if (user && client) durableObjects = await persistLocalMediaGcQueue();
    return {
      deletedObjects: 0,
      scheduledObjects: additions.length,
      durableObjects,
      localOnlyObjects: Math.max(0, additions.length - durableObjects),
      pendingObjects: updatedQueue.length,
      gracePeriodMs: MEDIA_GC_GRACE_MS
    };
  }

  function replaceMediaReferencesInHtml(value, replacements) {
    let output = String(value || '');
    Object.entries(replacements || {}).forEach(([source, target]) => {
      if (source && target) output = output.split(source).join(target);
    });
    return output;
  }
  async function processPendingLocalMediaRecovery() {
    if (mediaRecoveryInFlight || !client || !user) return { recoveredGroups: 0, pendingGroups: 0 };
    const store = window.ZhixingMediaStore;
    if (!store || typeof store.listRecoveryPayloads !== 'function' || typeof store.removeRecoveryPayload !== 'function') {
      return { recoveredGroups: 0, pendingGroups: 0 };
    }
    mediaRecoveryInFlight = true;
    let recoveredGroups = 0;
    let pendingGroups = 0;
    try {
      const entries = await store.listRecoveryPayloads();
      for (const entry of entries) {
        const source = entry && entry.payload;
        if (!source || source.mode !== 'pending-local-note-recovery' || source.version !== 1) continue;
        const refs = Array.isArray(source.localReferences) ? source.localReferences : [];
        if (!refs.length) { await store.removeRecoveryPayload(entry.id); continue; }
        const promotion = await promoteLocalMediaForRecovery(refs);
        const replacements = Object.fromEntries(promotion.promoted.map(item => [item.sourceReference, item.reference]));
        const promotedSources = new Set(promotion.promoted.map(item => item.sourceReference));
        const missing = refs.filter(reference => !promotedSources.has(reference));
        if (missing.length) { pendingGroups++; continue; }

        const remoteReferences = refs.map(reference => replacements[reference]).filter(Boolean);
        const restoreFragmentMap = new Map();
        (Array.isArray(source.restoreFragments) ? source.restoreFragments : []).forEach(fragment => {
          if (!fragment || !replacements[fragment.reference] || typeof fragment.html !== 'string') return null;
          const restoredFragment = {
            reference: replacements[fragment.reference],
            html: replaceMediaReferencesInHtml(fragment.html, replacements)
          };
          if (!restoreFragmentMap.has(restoredFragment.reference)) restoreFragmentMap.set(restoredFragment.reference, restoredFragment);
        });
        const restoreFragments = Array.from(restoreFragmentMap.values());
        if (restoreFragments.length !== remoteReferences.length) {
          pendingGroups++;
          console.warn('[EmbeddedSync] Pending local media recovery is missing one or more source fragments.', entry.id);
          continue;
        }
        const restorePayload = {
          version: 1,
          mode: 'replace-note-content',
          carrierType: 'note',
          carrierId: String(source.carrierId || ''),
          beforeContent: replaceMediaReferencesInHtml(source.beforeContent, replacements),
          afterContent: String(source.afterContent || ''),
          afterUpdatedAt: String(source.afterUpdatedAt || ''),
          removedReferences: remoteReferences,
          restoreFragments
        };
        if (!restorePayload.carrierId || !restorePayload.beforeContent || !restorePayload.afterContent) {
          pendingGroups++;
          console.warn('[EmbeddedSync] Pending local media recovery metadata is incomplete.', entry.id);
          continue;
        }
        const queued = await cleanupRemovedMedia(remoteReferences, {
          restoreGroupId: String(source.restoreGroupId || ('local-recovery-' + entry.id)),
          restorePayload
        });
        if (Number(queued.durableObjects) < remoteReferences.length) {
          throw new Error('云端回收队列尚未确认全部附件；本机恢复记录继续保留。');
        }
        await store.removeRecoveryPayload(entry.id);
        recoveredGroups++;
      }
      if (recoveredGroups) toast(`已将 ${recoveredGroups} 组离线删除附件同步到云端恢复队列，其他设备现在可以恢复。`);
      return { recoveredGroups, pendingGroups };
    } finally {
      mediaRecoveryInFlight = false;
    }
  }


  function containsInlineMedia(value) {
    if (typeof value === 'string') return /(?:src|href)\s*=\s*["'](?:data:[^"']+|zhixing-media:\/\/[a-z0-9-]{8,80})["']/i.test(value);
    if (Array.isArray(value)) return value.some(containsInlineMedia);
    if (value && typeof value === 'object') return Object.keys(value).some(key => containsInlineMedia(value[key]));
    return false;
  }
  async function migrateInlineMediaString(value, cache) {
    const pattern = /((?:src|href)\s*=\s*)(["'])(data:[^"']+|zhixing-media:\/\/[a-z0-9-]{8,80})\2/gi;
    const matches = Array.from(value.matchAll(pattern));
    if (!matches.length) return { value, changed: false };
    let output = value;
    for (const match of matches) {
      const sourceReference = match[3];
      let reference = cache.get(sourceReference);
      if (!reference) {
        let blob, legacyMime, filename = 'legacy.bin';
        if (sourceReference.startsWith('data:')) {
          const parts = /^data:([a-z0-9.+-]+\/[a-z0-9.+-]+);base64,([a-z0-9+/=]+)$/i.exec(sourceReference);
          if (!parts) throw new Error('发现无法识别的旧版 Base64 附件；为防止数据丢失，已停止本次云端写入。');
          const response = await fetch(sourceReference);
          if (!response.ok) throw new Error('读取旧版 Base64 附件失败，未修改云端工作区。');
          blob = await response.blob();
          legacyMime = parts[1].toLowerCase();
        } else {
          const store = window.ZhixingMediaStore;
          if (!store) throw new Error('本机附件数据库未加载，无法迁移离线附件。');
          const record = await store.getByReference(sourceReference);
          if (!record || !record.blob) throw new Error('找不到离线附件内容；云端同步已暂停，避免上传不完整工作区。');
          blob = record.blob;
          legacyMime = record.mime || blob.type || 'application/octet-stream';
          filename = record.name || filename;
        }
        if (['application/x-zip-compressed', 'application/x-zip', 'multipart/x-zip'].includes(legacyMime)) legacyMime = 'application/zip';
        reference = await uploadBlobToStorage(blob, legacyMime, filename);
        if (sourceReference.startsWith('zhixing-media://')) {
          const id = store.idFromReference(sourceReference);
          await store.setRemoteReference(id, reference);
        } else if (sourceReference.startsWith('data:')) {
          // Legacy cloud workspaces may still contain Base64 HTML. After uploading
          // those bytes to Storage, also cache the Blob locally so the migrated
          // attachment remains available offline on this device.
          const mediaStore = window.ZhixingMediaStore;
          if (mediaStore) {
            try { await mediaStore.put(blob, { name: filename, mime: legacyMime, remoteRef: reference }); }
            catch (cacheError) { console.warn('[EmbeddedSync] Legacy cloud media uploaded, but the local offline cache could not be saved.', cacheError); }
          }
        }
        cache.set(sourceReference, reference);
      }
      output = output.replace(match[0], match[1] + match[2] + reference + match[2]);
    }
    return { value: output, changed: true };
  }

  async function migrateStateInlineMedia(state) {
    const cache = new Map();
    let changed = false;
    async function visit(value) {
      if (typeof value === 'string') {
        const result = await migrateInlineMediaString(value, cache);
        changed = changed || result.changed;
        return result.value;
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
    return { state: await visit(state), changed };
  }
  async function prepareStateForStorage(snapshot) {
    const originalFingerprint = fingerprint(snapshot);
    const result = await migrateStateInlineMedia(snapshot);
    if (result.changed) {
      // Persist the smaller state locally only when the live workspace has not
      // changed while the binary uploads were in flight.
      try {
        if (fingerprint(getAppStateOrThrow()) === originalFingerprint) {
          const a = app();
          if (a && typeof a.applyRemoteState === 'function') a.applyRemoteState(result.state);
        }
      } catch (error) {
        console.warn('[EmbeddedSync] Storage migration completed, but local reference update was deferred.', error);
      }
    }
    return result.state;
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
      const result = await migrateStateInlineMedia(sourceState);
      if (!result.changed) return row;
      const { data, error } = await client.from(TABLE)
        .update({ state: result.state, revision: row.revision + 1, updated_at: new Date().toISOString() })
        .eq('user_id', user.id).eq('revision', row.revision)
        .select('user_id,state,revision,updated_at').maybeSingle();
      if (error) throw error;
      if (data) return normaliseCloudRow(data);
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
  function setLinked(row, snapshot) {
    // The uploaded snapshot may be older than the live state if the user edits while
    // a network request is in flight. Persist the acknowledged fingerprint, but do
    // not clear the newer local change; schedule a follow-up upload instead.
    const acknowledged = snapshot || getAppStateOrThrow();
    const acknowledgedFp = fingerprint(acknowledged);
    const liveFp = fingerprint(getAppStateOrThrow());
    const hasNewerLocalChanges = liveFp !== acknowledgedFp;
    status.revision = row.revision;
    status.updatedAt = row.updated_at;
    status.hasLocalChanges = hasNewerLocalChanges;
    status.error = '';
    dirty = hasNewerLocalChanges;
    conflictRow = null;
    lastSnapshotFingerprint = acknowledgedFp;
    writeMeta({ userId: user.id, revision: row.revision, fingerprint: acknowledgedFp, updatedAt: row.updated_at || new Date().toISOString() });
    setStatus('linked', hasNewerLocalChanges ? '云端已保存上一笔修改，正在继续同步最新变更…' : '已连接云端，修改将自动同步。');
    ensureRealtimeAndPolling();
    ensureMediaGcPolling();
    if (hasNewerLocalChanges) schedulePush(150);
    setTimeout(async () => {
      try { await processPendingLocalMediaRecovery(); }
      catch (error) { console.warn('[EmbeddedSync] Pending local media recovery deferred.', error); }
      processPendingMediaDeletion().catch(error => console.warn('[EmbeddedSync] Delayed media cleanup deferred.', error));
    }, 1200);
  }
  function applyRemote(row, message) {
    const a = app();
    if (!a || typeof a.applyRemoteState !== 'function') throw new Error('页面适配器未准备好。');
    const noticeKey = user.id + ':' + row.revision + ':' + fingerprint(row.state);
    applyingRemote = true;
    try {
      a.applyRemoteState(row.state);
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
    const snapshot = await prepareStateForStorage(getAppStateOrThrow());
    setStatus('syncing', '正在将当前设备数据首次迁移到云端…');
    const now = new Date().toISOString();
    const { data, error } = await client.from(TABLE).insert({ user_id: user.id, state: snapshot, revision: 1, updated_at: now }).select('user_id,state,revision,updated_at').single();
    if (error) {
      if (error.code === '23505') {
        const row = await fetchRow();
        conflictRow = row;
        setStatus('needs-restore', '迁移时发现云端已出现数据。请先恢复云端版本，或明确选择覆盖。');
        return;
      }
      throw error;
    }
    const row = normaliseCloudRow(data);
    setLinked(row, snapshot);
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
    const snapshot = await prepareStateForStorage(getAppStateOrThrow());
    setStatus('syncing', '正在以本机数据更新云端版本…');
    const { data, error } = await client.from(TABLE)
      .update({ state: snapshot, revision: row.revision + 1, updated_at: new Date().toISOString() })
      .eq('user_id', user.id).eq('revision', row.revision)
      .select('user_id,state,revision,updated_at').maybeSingle();
    if (error) throw error;
    if (!data) {
      const newer = await fetchRow();
      showConflict(newer, '覆盖操作期间云端又发生了变化。没有覆盖任何数据，请重新检查冲突。');
      return;
    }
    setLinked(normaliseCloudRow(data), snapshot);
    toast('云端已更新为此设备的数据。');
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
      if (!window.confirm('将采用云端版本并覆盖本机当前数据。建议先导出本机 JSON 备份。确定继续吗？')) return;
      applyRemote(row, '已采用云端版本；本机数据已更新。');
    } else if (choice === 'local') {
      if (!window.confirm('将用本机版本覆盖云端。其他设备尚未同步的更改可能丢失。确定继续吗？')) return;
      await overwriteCloudWithLocal(row);
    } else throw new Error('未知的冲突处理方式。');
  }
  function schedulePush(delay) {
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = setTimeout(() => pushLocalNow().catch(err => {
      status.hasLocalChanges = true;
      setStatus('linked', '本机数据已保存，但暂时无法上传；联网后会重试。', err);
      if (status.mode !== 'conflict') {
        pushTimer = setTimeout(() => pushLocalNow().catch(retryErr => {
          status.error = String(retryErr.message || retryErr); emit();
          if (status.mode === 'linked') pushTimer = setTimeout(() => pushLocalNow().catch(() => {}), 12000);
        }), 12000);
      }
    }), delay == null ? 850 : delay);
  }
  async function pushLocalNow() {
    if (!client || !user || status.mode !== 'linked' || !dirty) return;
    if (pushInFlight) { pendingPush = true; return; }
    pushInFlight = true;
    pendingPush = false;
    let uploadFailed = false;
    try {
      const snapshot = await prepareStateForStorage(getAppStateOrThrow());
      const fp = fingerprint(snapshot);
      const expectedRevision = status.revision;
      inFlightUpload = { expectedRevision, fingerprint: fp };
      if (fp === lastSnapshotFingerprint) {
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
        showConflict(row, '上传时发现云端已被其他设备修改。为避免覆盖，自动上传已暂停。');
        return;
      }
      setLinked(normaliseCloudRow(data), snapshot);
    } catch (error) {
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
    if (!SDK || typeof SDK.createClient !== 'function') {
      setStatus('error', 'Supabase SDK 未加载。网站的本地功能仍可用，请检查网络或 CDN 访问。');
      return;
    }
    try {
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
    getProjectUsage,
    uploadMediaFile,
    promoteLocalMediaForRecovery,
    resolveMediaUrl,
    downloadMediaBlob: async (reference) => {
      const url = await resolveMediaUrl(reference, false, 'backup');
      if (!url) throw new Error('无法获取云端附件的下载地址。');
      const response = await fetch(url);
      if (!response.ok) throw new Error('下载云端附件失败（HTTP ' + response.status + '）。');
      return response.blob();
    },
    scanStorageCleanup,
    cleanupOrphanedStorage,
    deleteQueuedMediaImmediately,
    restoreQueuedMedia,
    cleanupRemovedMedia,
    onLocalSave,
    reinitialise: initialiseFromConfig
  };

  // If config is supplied in sync-config.js, it is picked up automatically on page load.
  window.addEventListener('online', () => processPendingMediaDeletion().catch(error => console.warn('[EmbeddedSync] Delayed media cleanup deferred.', error)));
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) processPendingMediaDeletion().catch(error => console.warn('[EmbeddedSync] Delayed media cleanup deferred.', error));
  });
  initialiseFromConfig();
})();
