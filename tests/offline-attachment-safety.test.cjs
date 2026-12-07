const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const app = read('app.js');
const media = read('media-store.js');
const html = read('index.html');
const sync = read('sync-client.js');

test('offline attachment persistence is Blob-backed IndexedDB, not Base64 in workspace JSON', () => {
  assert.match(media, /indexedDB\.open\(DB_NAME, DB_VERSION\)/);
  assert.match(media, /blob,\s*mime:/);
  assert.match(media, /REF_PREFIX\s*=\s*'zhixing-indexeddb:\/\/'/);
  assert.match(app, /localStore\.put\(file,/);
  assert.match(app, /zhixing-indexeddb:\/\//);
  assert.doesNotMatch(app.slice(app.indexOf('async function insertRichMediaFile'), app.indexOf('function renderRichNoteEditor')), /new FileReader\(/);
});

test('IndexedDB references are resolved to temporary object URLs and are not persisted as blob URLs', () => {
  assert.match(media, /URL\.createObjectURL\(blob\)/);
  assert.match(app, /localStore\.getObjectUrl\(reference\)/);
  assert.match(app, /data-storage-ref/);
  assert.match(app, /clearResolvedRichStorageReferences/);
  assert.match(app, /startsWith\('zhixing-indexeddb:\/\/'\)/);
});

test('legacy Data URLs are copied into IndexedDB before the workspace reference is rewritten', () => {
  const start = app.indexOf('async function migrateLegacyDataUrlMedia');
  const end = app.indexOf('\nfunction commitImportedWorkspace', start);
  const migration = app.slice(start, end);
  assert.match(migration, /await store\.put\(blob/);
  assert.match(migration, /let cached=cache\.get\(dataUrl\)/);
  assert.match(migration, /createdReferences\.push\(reference\)/);
  assert.match(migration, /return \{state:copy,changed,createdReferences\}/);
  assert.match(migration, /store\.deleteMany\(createdReferences\)/);
  assert.ok(migration.indexOf('await store.put') < migration.indexOf('return {state:copy,changed,createdReferences}'));
});

test('legacy migration rejects active HTML or SVG MIME types and limits old files to 50 MiB', () => {
  assert.match(app, /function isAllowedArchiveMediaType/);
  const allowlist = app.slice(app.indexOf('function isAllowedArchiveMediaType'), app.indexOf('async function migrateLegacyDataUrlMedia'));
  assert.doesNotMatch(allowlist, /image\/svg\+xml|text\/html|application\/javascript/);
  assert.match(app, /estimatedBytes>50\*1024\*1024/);
  assert.match(sync, /isAllowedArchiveMediaType\(mime, kind\)/);
});

test('workspace schema and SQL remain on v5 while local assets are versioned V21.2.0', () => {
  const htmlText = read('index.html');
  assert.match(htmlText, /workspace-schema\.js\?v=21\.2\.0/);
  assert.match(htmlText, /media-store\.js\?v=21\.2\.0/);
  assert.match(htmlText, /backup-archive\.js\?v=21\.2\.0/);
  assert.match(htmlText, /app\.js\?v=21\.2\.0/);
  assert.match(app, /ZHIXING_APP_VERSION='21\.2\.0'/);
  assert.match(app, /version:5/);
  assert.match(read('app.js'), /application\/zip,\.zip/);
  const schema = read('workspace-schema.js');
  assert.match(schema, /candidate\.version !== undefined/);
  assert.match(app, /version:5/);
  assert.match(read('supabase/sql/workspace-schema.sql'), /state jsonb not null/i);
});


test('restored delete-undo entries retain IndexedDB media cleanup candidates', () => {
  const restore = app.slice(app.indexOf('function restorePendingDeleteUndo'), app.indexOf('function undoLastDelete'));
  assert.ok(restore.includes('zhixing-indexeddb:'), 'restored undo entries must retain local media references for expiry cleanup');
  assert.ok(restore.includes('supabase-storage:'), 'restored undo entries must continue retaining cloud media references');
});


test('JSON and full ZIP import abort when the local workspace changes during asynchronous staging', () => {
  assert.match(app, /const workspaceBeforeImport=localStorage\.getItem\(STORAGE_KEY\)/g);
  assert.match(app, /localStorage\.getItem\(STORAGE_KEY\)!==workspaceBeforeImport/);
  assert.match(app, /恢复期间检测到本机工作区发生变化/);
  assert.match(app, /导入期间检测到本机工作区发生变化/);
});


test('full ZIP manifest size is checked before JSON parsing', () => {
  const start = app.indexOf('async function importFullBackup');
  const end = app.indexOf('async function importData', start);
  const importer = app.slice(start, end);
  assert.ok(importer.indexOf('manifestBytes.length>4*1024*1024') < importer.indexOf('JSON.parse(decoder.decode(manifestBytes))'));
});


test('startup migration preserves a newer workspace written by another tab while IndexedDB copies media', () => {
  const start = app.indexOf('window.ZhixingWorkspaceMediaMigrationReady=');
  const end = app.indexOf(".finally(()=>{", start);
  const startup = app.slice(start, end);
  assert.match(startup, /const storageSnapshot=localStorage\.getItem\(STORAGE_KEY\)/);
  assert.match(startup, /latestSnapshot!==storageSnapshot/);
  assert.match(startup, /normalizeWorkspaceState\(JSON\.parse\(latestSnapshot\),true\)/);
  assert.match(startup, /store\.deleteMany\(migrated\.createdReferences\|\|\[\]\)/);
  assert.match(startup, /adoptedConcurrentWorkspace/);
});


test('full ZIP export aborts legacy-media migration when another tab updates the workspace', () => {
  const start = app.indexOf('async function exportFullBackup');
  const end = app.indexOf('async function importFullBackup', start);
  const exporter = app.slice(start, end);
  const snapshotAt = exporter.indexOf('const storageSnapshot=localStorage.getItem(STORAGE_KEY)');
  const migrationAt = exporter.indexOf('await migrateLegacyDataUrlMedia(state)');
  const compareAt = exporter.indexOf('latestSnapshot!==storageSnapshot');
  const cleanupAt = exporter.indexOf('store.deleteMany(migration.createdReferences||[])');
  assert.ok(snapshotAt >= 0 && snapshotAt < migrationAt, 'capture the current workspace before asynchronous media migration');
  assert.ok(compareAt > migrationAt, 'compare the current workspace after asynchronous media migration');
  assert.ok(cleanupAt > compareAt, 'rollback newly staged IndexedDB blobs when a newer workspace is detected');
  assert.match(exporter, /完整备份准备期间检测到其他标签页更新了工作区/);
});
