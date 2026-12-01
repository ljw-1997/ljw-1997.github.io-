const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const app = require('./helpers/runtime-source.cjs').readApplicationSource();
const media = fs.readFileSync(path.join(root, 'media-service.js'), 'utf8');
const store = fs.readFileSync(path.join(root, 'core/workspace-store.mjs'), 'utf8');
const sync = fs.readFileSync(path.join(root, 'sync-client.js'), 'utf8');
const storageSql = fs.readFileSync(path.join(root, 'supabase/sql/storage-media.sql'), 'utf8');
const rlsHtml = fs.readFileSync(path.join(root, 'supabase/tests/rls-smoke-test.html'), 'utf8');
const rlsJs = fs.readFileSync(path.join(root, 'supabase/tests/rls-smoke-test.js'), 'utf8');

test('tus-js-client is pinned and loaded before the sync client', () => {
  const supabaseSdk = html.indexOf('supabase-js@2.119.0');
  const tusSdk = html.indexOf('tus-js-client@4.3.1');
  const syncClient = html.indexOf("syncModule.src = './sync-client.js?v=24.6.1-20261201.1'");
  assert.ok(supabaseSdk >= 0 && tusSdk > supabaseSdk && syncClient > tusSdk);
  assert.match(sync, /TUS_THRESHOLD_BYTES\s*=\s*6\s*\*\s*1000\s*\*\s*1000/);
  assert.match(sync, /retryDelays:\s*\[0,\s*3000,\s*5000,\s*10000,\s*20000\]/);
  assert.match(sync, /chunkSize:\s*TUS_CHUNK_BYTES/);
  assert.match(sync, /uploadDataDuringCreation:\s*true/);
  assert.match(sync, /removeFingerprintOnSuccess:\s*true/);
});

test('upload queue is stored in IndexedDB and supports persisted resumable upload URLs', () => {
  assert.match(media, /const DB_VERSION = 2/);
  assert.match(media, /const QUEUE_STORE = 'uploadQueue'/);
  for (const name of ['putUploadTask', 'getUploadTask', 'updateUploadTask', 'listUploadTasks', 'removeUploadTask']) {
    assert.match(media, new RegExp('\\b' + name + '\\b'));
  }
  assert.match(sync, /function createTusUrlStorage/);
  assert.match(sync, /findAllUploads\(\)/);
  assert.match(sync, /findUploadsByFingerprint\(/);
  assert.match(sync, /addUpload\(fingerprintValue, upload\)/);
  assert.match(sync, /tusUploadUrl/);
  assert.match(sync, /status:\s*'failed'/);
  assert.match(sync, /async function retryPendingUploads/);
  assert.match(sync, /retryPendingUploads,/);
});

test('failed or missing TUS client never silently falls back to non-resumable large upload', () => {
  assert.match(sync, /大文件需要 tus-js-client 才能断点续传/);
  assert.match(sync, /if \(blob\.size > TUS_THRESHOLD_BYTES\) await runTusUpload/);
  assert.match(sync, /status:\s*'failed',\s*retryCount/);
  assert.match(sync, /MAX_STORAGE_OBJECT_BYTES\s*=\s*50\s*\*\s*1000\s*\*\s*1000/);
});

test('Storage bucket enforces the free-plan 50 MB file ceiling and keeps per-user RLS', () => {
  assert.match(storageSql, /file_size_limit[\s\S]{0,80}50000000/);
  assert.match(storageSql, /for select[\s\S]*storage\.foldername\(name\)/i);
  assert.match(storageSql, /for insert[\s\S]*storage\.foldername\(name\)/i);
  assert.match(storageSql, /for update[\s\S]*storage\.foldername\(name\)/i);
  assert.match(storageSql, /for delete[\s\S]*storage\.foldername\(name\)/i);
});

test('browser local workspace detects stale tabs and pauses overwriting saves', () => {
  assert.match(store, /new BroadcastChannelCtor\(broadcastName\)/);
  assert.match(store, /addEventListener\?\.\('storage'/);
  assert.match(app, /persistWorkspaceSerialized\(serialized\)/);
  assert.match(store, /current !== lastPersistedSerialized/);
  assert.match(app, /已阻止覆盖另一个标签页的新数据/);
  assert.match(app, /isWorkspaceStaleFromOtherTab/);
});

test('cloud writes and storage uploads use Web Locks when the browser supports them', () => {
  assert.match(sync, /navigator\.locks/);
  assert.match(sync, /mlh-storage-upload:/);
  assert.match(sync, /mlh-workspace-cloud-write:/);
  assert.match(sync, /\.eq\('user_id', user\.id\)\.eq\('revision', expectedRevision\)/);
});

test('user-run RLS harness tests two users without persisting credentials', () => {
  assert.match(rlsHtml, /测试账号 A/);
  assert.match(rlsHtml, /测试账号 B/);
  assert.match(rlsHtml, /请勿使用含真实学习资料的主账号/);
  assert.match(rlsJs, /persistSession:\s*false/);
  assert.match(rlsJs, /signInWithPassword/);
  assert.match(rlsJs, /crossReadA/);
  assert.match(rlsJs, /crossUpdate/);
  assert.match(rlsJs, /foreignDownload/);
  assert.match(rlsJs, /foreignUploadError/);
  assert.match(rlsJs, /foreignUpdateError/);
  assert.match(rlsJs, /afterDeleteProbe/);
  assert.doesNotMatch(rlsJs, /localStorage\.setItem|sessionStorage\.setItem/);
});

test('queued upload retries resume first-time cloud migration without re-entering the same Web Lock', () => {
  const migration = sync.slice(sync.indexOf('async function uploadLocalUnlocked'), sync.indexOf('async function uploadLocal()'));
  const overwrite = sync.slice(sync.indexOf('async function overwriteCloudWithLocalUnlocked'), sync.indexOf('async function overwriteCloudWithLocal('));
  assert.match(sync, /status\.mode === 'needs-upload' && \(completed \|\| tasks\.some\(task => task\.status === 'completed'\)\)[\s\S]{0,260}await uploadLocal\(\)/);
  assert.match(migration, /首次云端迁移尚未完成/);
  assert.match(overwrite, /if \(!row\) return uploadLocalUnlocked\(\)/);
  assert.doesNotMatch(overwrite, /if \(!row\) return uploadLocal\(\)/);
});

test('workspace RLS isolation checks are skipped unless both test users have rows to protect against false passes', () => {
  assert.match(rlsJs, /if \(rowA && rowB\)/);
  assert.match(rlsJs, /工作区跨用户 SELECT 隔离[\s\S]{0,160}skip/);
  assert.match(rlsJs, /function uniqueProbeId\(\)/);
  assert.match(rlsJs, /originalContent = 'my-learning-hub-rls-probe:' \+ uniqueProbeId\(\)/);
  assert.match(rlsJs, /uniqueProbeId\(\)/);
});

test('login bootstrap resumes persisted queues for both linked and interrupted first-time migrations', () => {
  assert.match(sync, /if \(user && \(status\.mode === 'linked' \|\| status\.mode === 'needs-upload'\)\) retryPendingUploads\(\)/);
});
