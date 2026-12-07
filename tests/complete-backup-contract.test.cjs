const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const sync = fs.readFileSync(path.join(root, 'sync-client.js'), 'utf8');
const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');

test('settings export complete ZIP and accept both complete ZIP and legacy JSON', () => {
  assert.match(app, /导出完整备份 ZIP/);
  assert.match(app, /导入 ZIP \/ JSON 备份/);
  assert.match(app, /accept="\.zip,\.json,application\/zip,application\/json"/);
  assert.match(index, /backup-archive\.js\?v=21\.1\.2/);
});

test('complete backup includes inline and private Storage media with a manifest and integrity hashes', () => {
  assert.match(app, /backupRewriteStateForExport/);
  assert.match(app, /data:\//);
  assert.match(app, /supabase-storage/);
  assert.match(app, /manifest\.json/);
  assert.match(app, /sha256Hex/);
  assert.match(app, /createZip/);
  assert.match(app, /externalAssets/);
  assert.match(app, /sourceReference/);
  assert.match(app, /origin:syncStatus/);
  assert.match(app, /backupSniffMediaMime/);
});

test('ZIP restore verifies every media reference and restores to cloud or local Data URLs', () => {
  assert.match(app, /readZip\(await file\.arrayBuffer\(\)\)/);
  assert.match(app, /verify|sha256Hex/);
  assert.match(app, /uploadToCloud=Boolean\(syncStatus&&syncStatus\.user\)/);
  assert.match(app, /typeof sync\.restoreMediaFile!=='function'/);
  assert.match(app, /禁止静默降级为离线恢复/);
  assert.match(app, /restoreMediaFile\(fileToUpload/);
  assert.match(app, /backupVerifyRestoredCloudMedia/);
  assert.match(app, /Storage 读回及预览\/下载验证/);
  assert.match(app, /fetch\(url,\{method:'HEAD'/);
  assert.match(app, /searchParams\.has\('download'\)/);
  assert.match(app, /backupBytesToDataUrl/);
  assert.match(app, /removeUploadedMediaReferences/);
  assert.match(app, /mediaFiles\.has\(id\)/);
  assert.match(app, /backupMediaFingerprint/);
  assert.match(app, /restoredByFingerprint/);
  assert.match(app, /sync\.updateMediaFileContentType/);
  assert.match(app, /resolveRichStorageReferences\(document\)/);
  assert.match(app, /BACKUP_OFFLINE_RESTORE_MAX_BYTES=1024\*1024/);
  assert.match(app, /超过离线恢复安全上限 1 MiB/);
});

test('sync client downloads only authenticated user-owned media and can roll back import uploads', () => {
  assert.match(sync, /async function downloadMediaFile\(reference\)/);
  assert.match(sync, /client\.storage\.from\(STORAGE_BUCKET\)\.download\(path\)/);
  assert.match(sync, /match\[1\]\.toLowerCase\(\) !== String\(user\.id\)/);
  assert.match(sync, /async function removeUploadedMediaReferences\(references\)/);
  assert.match(sync, /downloadMediaFile,/);
  assert.match(sync, /async function restoreMediaFile\(file, contentType\)/);
  assert.match(sync, /client\.storage\.from\(STORAGE_BUCKET\)\.upload\(requestedPath/);
  assert.match(sync, /restoreMediaFile,/);
  assert.match(sync, /removeUploadedMediaReferences,/);
  assert.match(sync, /async function updateMediaFileContentType\(reference, fileBody, contentType\)/);
  assert.match(sync, /client\.storage\.from\(STORAGE_BUCKET\)\.update\(path, fileBody/);
  assert.match(sync, /mediaUrlCache\.keys\(\).*key\.startsWith\(path \+ ':'\)/);
  assert.match(sync, /updateMediaFileContentType,/);
  assert.match(fs.readFileSync(path.join(root, 'supabase/sql/storage-media.sql'), 'utf8'), /knowledge_media_update_own/);
});

test('README explains ZIP media backup, idempotent cloud restore, MIME repair, validation, and legacy JSON limitation', () => {
  assert.match(readme, /完整备份 ZIP/);
  assert.match(readme, /SHA-256/);
  assert.match(readme, /旧版 JSON/);
  assert.match(readme, /localStorage/);
  assert.match(readme, /离线恢复的媒体总量限制为 1 MiB/);
});
