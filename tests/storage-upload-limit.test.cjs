const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const config = read('sync-config.js');
const app = read('app.js');
const sync = read('sync-client.js');
const sql = read('supabase/sql/storage-media.sql');
const docs = read('supabase/STORAGE-UPLOAD-LIMITS.md');

const FREE_MAX_BYTES = 50 * 1024 * 1024;

test('shared upload policy is exactly 50 MiB (Supabase Free per-file maximum)', () => {
  assert.match(config, /maxFileBytes:\s*50\s*\*\s*1024\s*\*\s*1024/);
  assert.match(config, /maxFileLabel:\s*'50 MB'/);
  assert.match(app, /if\(Number\(file\.size\)>maxUploadBytes\)/, 'the exact maximum is accepted; only larger files are rejected');
  assert.match(sync, /size > STORAGE_MAX_FILE_BYTES/, 'sync upload guard uses the same exclusive upper-bound comparison');
  assert.match(sync, /STORAGE_MAX_FILE_BYTES\s*=\s*Number\(window\.ZHIXING_STORAGE_LIMITS[^;]+\|\|\s*\(50\s*\*\s*1024\s*\*\s*1024\)/);
  assert.equal(FREE_MAX_BYTES, 52428800);
});

test('app rejects files above the limit before cloud upload or IndexedDB persistence', () => {
  const validation = app.indexOf('if(Number(file.size)>maxUploadBytes)');
  const cloudUpload = app.indexOf('syncApi.uploadMediaFile(file,mime', validation);
  const offlineStore = app.indexOf('window.EmbeddedMediaStore.put(file', validation);
  assert.ok(validation >= 0, 'app-level file size guard exists');
  assert.ok(cloudUpload > validation, 'cloud upload occurs after validation');
  assert.ok(offlineStore > validation, 'offline IndexedDB write occurs after validation');
  assert.match(app.slice(validation, cloudUpload), /showToast\(message\)/);
});

test('sync client enforces size for direct uploads and legacy Base64 media migration', () => {
  const uploadBlob = sync.indexOf('async function uploadBlobToStorage');
  const uploadFile = sync.indexOf('async function uploadMediaFile');
  assert.ok(uploadBlob >= 0 && uploadFile > uploadBlob);
  assert.match(sync.slice(uploadBlob, uploadFile), /assertStorageFileSize\(blob\)/);
  const fileUploadBlock = sync.slice(uploadFile, sync.indexOf('async function resolveMediaUrl', uploadFile));
  assert.match(fileUploadBlock, /assertStorageFileSize\(file\)/);
  assert.match(sync, /maxUploadBytes:\s*STORAGE_MAX_FILE_BYTES/);
});

test('private Storage bucket has the same 50 MiB server-side limit on insert and re-run', () => {
  assert.match(sql, /insert into storage\.buckets\s*\(id, name, public, file_size_limit, allowed_mime_types\)/i);
  assert.match(sql, /'knowledge-media',[\s\S]{0,80}false,[\s\S]{0,50}52428800/i);
  assert.match(sql, /file_size_limit\s*=\s*52428800/i);
  assert.doesNotMatch(sql, /file_size_limit\s*=\s*null/i);
});

test('setup documentation distinguishes global project cap, bucket cap, and total Storage quota', () => {
  assert.match(docs, /Global file size limit/);
  assert.match(docs, /50 MB/);
  assert.match(docs, /52,428,800/);
  assert.match(docs, /1 GB/);
});

test('release version and cache-busting references are V21.2.10', () => {
  const html = read('index.html');
  assert.match(html, /app\.js\?v=21\.2\.10/);
  assert.match(html, /sync-config\.js\?v=21\.2\.10/);
  assert.match(html, /sync-client\.js\?v=21\.2\.10/);
  assert.match(html, /media-store\.js\?v=21\.2\.10/);
  assert.match(html, /backup-archive\.js\?v=21\.2\.10/);
  assert.match(app, /ZHIXING_APP_VERSION='21\.2\.10'/);
});
