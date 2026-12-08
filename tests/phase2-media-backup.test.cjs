const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const app = fs.readFileSync(require.resolve('../app.js'), 'utf8');
const sync = fs.readFileSync(require.resolve('../sync-client.js'), 'utf8');
const media = fs.readFileSync(require.resolve('../media-store.js'), 'utf8');
const html = fs.readFileSync(require.resolve('../index.html'), 'utf8');

function section(source, start, end) {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  assert.ok(from >= 0 && to > from, `missing code range ${start}`);
  return source.slice(from, to);
}

test('legacy Data URL migration writes Blob first and only then commits the smaller workspace JSON', () => {
  const migration = section(app, 'async function migrateLegacyInlineMediaToIndexedDb()', 'async function exportWorkspacePackage()');
  assert.match(migration, /legacyMediaMigrationPromise/);
  assert.match(migration, /store\.putMany\(items\)/);
  assert.match(migration, /JSON\.stringify\(state\)!==originalJson/);
  assert.ok(migration.indexOf('store.putMany(items)') < migration.indexOf('localStorage.setItem(STORAGE_KEY'));
  assert.match(migration, /store\.deleteMany\(references\)/, 'uncommitted blobs are rolled back on failure');
  assert.match(migration, /let committed=false/);
  assert.match(migration, /if\(!committed\)await store\.deleteMany/);
  assert.match(app, /migrateLegacyInlineMediaToIndexedDb\(\)\.catch/);
});

test('complete ZIP export packages all stable media references and refuses active editor drafts', () => {
  const exporter = section(app, 'async function exportWorkspacePackage()', 'function exportData()');
  assert.match(exporter, /hasActiveWorkspaceDraft\(\)/);
  assert.match(exporter, /EmbeddedMediaStore\.getMany\(localRefs\)/);
  assert.match(exporter, /downloadMediaBlob\(reference\)/);
  assert.match(exporter, /format:'zhixing-workspace-full-backup'/);
  assert.match(exporter, /EmbeddedBackupArchive\.createZip\(files\)/);
});

test('complete ZIP import validates a closed reference set and rewrites every old reference', () => {
  const importer = section(app, 'async function importBackupPackage(file)', 'async function importBackupFile(file)');
  assert.match(importer, /workspaceRefs\.has\(reference\)/);
  assert.match(importer, /seen\.has\(reference\)/);
  assert.match(importer, /files\.size!==manifest\.media\.length\+1/);
  assert.match(importer, /EmbeddedBackupArchive\.safePath\(entry\.archivePath\)/);
  assert.match(importer, /EmbeddedMediaStore\.putMany\(items\)/);
  assert.match(importer, /replaceBackupMediaReferences\(manifest\.state,referenceMap\)/);
  assert.match(importer, /deleteMany\(newReferences\)/);
});

test('cloud sync converts IndexedDB references into owned Supabase Storage references before writing', () => {
  const migrator = section(sync, 'async function migrateInlineMediaString', 'async function migrateStateInlineMedia');
  assert.match(migrator, /includeIndexedDb !== true/);
  assert.match(migrator, /window\.EmbeddedMediaStore/);
  assert.match(migrator, /uploadBlobToStorage\(blob, mime, filename\)/);
  assert.match(migrator, /uploadedLocalMediaReferences\.get\(localCacheKey\)/);
  assert.match(migrator, /uploadedLocalMediaReferences\.set\(localCacheKey, reference\)/);
  const prepare = section(sync, 'async function prepareStateForStorage', 'async function migrateCloudRowMedia');
  assert.match(prepare, /includeIndexedDb: true/);
  assert.match(prepare, /preserveUndo: true/);
});

test('local IndexedDB attachments are loaded from IndexedDB and the new runtime scripts are cache-busted', () => {
  assert.match(app, /store\.getObjectUrl\(reference\)/);
  assert.match(app, /data-media-ref/);
  assert.match(media, /indexeddb-media:\/\//);
  assert.match(html, /media-store\.js\?v=21\.2\.1/);
  assert.match(html, /backup-archive\.js\?v=21\.2\.1/);
});

test('the Storage upload conversion preserves active undo entries when applying the migrated local references', () => {
  assert.match(app, /if\(options\.preserveUndo!==true\)clearPendingDeleteUndo\(\)/);
});


test('cloud media conversion reclaims old local Blobs only after applying cloud refs through the app safe-GC gate', () => {
  assert.match(sync, /collectIndexedDbMediaReferences\(snapshot\)/);
  assert.match(sync, /a\.applyRemoteState\(result\.state, \{ preserveUndo: true \}\)/);
  assert.match(sync, /a\.cleanupLocalMediaReferences\(localMediaReferences\)/);
  assert.match(app, /cleanupLocalMediaReferences:references=>cleanupRemovedLocalMedia\(references\)/);
  assert.match(app, /session\?\.uploadedRefs\?\.forEach\(reference=>live\.add\(reference\)\)/);
});

test('JSON and ZIP replacement reclaim previous local media only after a successful workspace commit', () => {
  const jsonImport = section(app, 'async function importData(text)', 'async function importBackupPackage(file)');
  assert.match(jsonImport, /previousLocalRefs/);
  assert.match(jsonImport, /applyImportedWorkspace\(normalized\)/);
  assert.match(jsonImport, /cleanupRemovedLocalMedia\(previousLocalRefs\)/);
  const zipImport = section(app, 'async function importBackupPackage(file)', 'async function importBackupFile(file)');
  assert.match(zipImport, /previousLocalRefs/);
  assert.ok(zipImport.indexOf('applyImportedWorkspace(normalized,newReferences)') < zipImport.indexOf('cleanupRemovedLocalMedia(previousLocalRefs)'));
});

test('workspace attachment remapping traverses values once rather than serializing once per reference', () => {
  const remapper = section(app, 'function replaceBackupMediaReferences(value,referenceMap)', 'async function migrateLegacyInlineMediaToIndexedDb()');
  assert.match(remapper, /const visit=input=>/);
  assert.match(remapper, /input\.replace\(pattern/);
  assert.doesNotMatch(remapper, /JSON\.stringify\(value\)/);
});


test('ZIP restore aborts and rolls back staged media if the live workspace changes during the IndexedDB write', () => {
  const importer = section(app, 'async function importBackupPackage(file)', 'async function importBackupFile(file)');
  assert.match(importer, /const restoreBaseline=JSON\.stringify\(state\)/);
  assert.ok(importer.indexOf('await window.EmbeddedMediaStore.putMany(items)') < importer.indexOf('JSON.stringify(state)!==restoreBaseline'));
  assert.ok(importer.indexOf('JSON.stringify(state)!==restoreBaseline') < importer.indexOf('applyImportedWorkspace(normalized,newReferences)'));
  assert.match(importer, /if\(newReferences\.length\)await window\.EmbeddedMediaStore\.deleteMany\(newReferences\)/);
  assert.match(importer, /hasActiveWorkspaceDraft\(\).*取消导入/);
});

test('JSON import and export refuse to silently discard open editor drafts', () => {
  const importer = section(app, 'async function importData(text)', 'async function importBackupPackage(file)');
  const exporter = section(app, 'async function exportData()', 'function applyImportedWorkspace(');
  assert.match(importer, /hasActiveWorkspaceDraft\(\)/);
  assert.match(exporter, /hasActiveWorkspaceDraft\(\)/);
});

 test('ZIP import consumes Blob slices without creating another attachment-sized byte array', () => {
  const importer = section(app, 'async function importBackupPackage(file)', 'async function importBackupFile(file)');
  assert.match(importer, /await manifestBytes\.arrayBuffer\(\)/);
  assert.match(importer, /if\(Number\(entry\.size\)!==bytes\.size\)/);
  assert.match(importer, /items\.push\(\{blob:bytes/);
  assert.doesNotMatch(importer, /new Blob\(\[bytes\]/);
});


test('JSON backup waits for legacy media migration and rejects any leftover embedded binary', () => {
  const exporter = section(app, 'async function exportData()', 'function applyImportedWorkspace(');
  assert.match(exporter, /await migrateLegacyInlineMediaToIndexedDb\(\)/);
  assert.match(exporter, /reference\.startsWith\('data:'\)/);
  const clickHandler = section(app, "if(a==='export-data')", "if(a==='reset-data')");
  assert.match(clickHandler, /exportData\(\)\.catch/);
});

test('JSON restore rechecks the live workspace after asynchronous IndexedDB attachment validation', () => {
  const importer = section(app, 'async function importData(text)', 'async function importBackupPackage(file)');
  assert.match(importer, /const restoreBaseline=JSON\.stringify\(state\)/);
  assert.ok(importer.indexOf('await window.EmbeddedMediaStore.getBlob(reference)') < importer.indexOf('JSON.stringify(state)!==restoreBaseline'));
  assert.ok(importer.indexOf('JSON.stringify(state)!==restoreBaseline') < importer.indexOf('applyImportedWorkspace(normalized)'));
  assert.match(importer, /if\(hasActiveWorkspaceDraft\(\)\)throw new Error\('检查 JSON 附件期间/);
});
