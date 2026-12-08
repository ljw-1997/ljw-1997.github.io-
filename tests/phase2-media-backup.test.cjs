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
  assert.match(migration, /store\.putManyDeduplicated\(items\)/);
  assert.doesNotMatch(migration, /store\.putMany\(items\)/);
  assert.match(migration, /JSON\.stringify\(state\)!==originalJson/);
  assert.ok(migration.indexOf('store.putManyDeduplicated(items)') < migration.indexOf('localStorage.setItem(STORAGE_KEY'));
  assert.match(migration, /store\.deleteMany\(createdReferences\)/, 'only records created by this migration are rolled back');
  assert.match(migration, /let committed=false/);
  assert.match(migration, /if\(!committed&&createdReferences\.length\)await store\.deleteMany/);
  assert.match(app, /migrateLegacyInlineMediaToIndexedDb\(\)\.then\(\(\)=>cleanupOrphanedLocalMedia\(\)\)\.catch/);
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
  assert.match(importer, /if\(!workspaceRefs\.has\(entry\.reference\)\)/);
  assert.match(importer, /seen\.has\(reference\)/);
  assert.match(importer, /files\.size!==manifest\.media\.length\+1/);
  assert.match(importer, /EmbeddedBackupArchive\.safePath\(entry\.archivePath\)/);
  assert.match(importer, /EmbeddedMediaStore\.putManyDeduplicated\(items\)/);
  assert.match(importer, /createdReferences/);
  assert.match(importer, /reusedCount/);
  assert.match(importer, /replaceBackupMediaReferences\(manifest\.state,referenceMap\)/);
  assert.match(importer, /deleteMany\(createdReferences\)/);
});

test('cloud sync uses the same semantic media nodes as backup and rejects any remaining local-only refs', () => {
  const migrator = section(sync, 'async function migrateStateInlineMedia(state, options = {})', 'async function prepareStateForStorage(snapshot)');
  assert.match(migrator, /getWorkspaceBackupMediaReferences\(state\)/);
  assert.match(migrator, /replaceWorkspaceMediaReferences\(state, referenceMap\)/);
  assert.match(migrator, /uploadBlobToStorage\(blob, mime, filename, stableMediaId\)/);
  assert.match(migrator, /parseReference\(source\)/);
  assert.match(migrator, /remainingLocalReferences/);
  assert.match(migrator, /已停止写入 Supabase/);
  assert.doesNotMatch(sync, /uploadedLocalMediaReferences/);
});

test('local IndexedDB attachments are loaded from IndexedDB and the new runtime scripts are cache-busted', () => {
  assert.match(app, /store\.getObjectUrl\(reference\)/);
  assert.match(app, /data-media-ref/);
  assert.match(media, /indexeddb-media:\/\//);
  assert.match(html, /media-store\.js\?v=21\.2\.10/);
  assert.match(html, /backup-archive\.js\?v=21\.2\.10/);
});

test('the Storage upload conversion preserves active undo entries when applying the migrated local references', () => {
  assert.match(app, /if\(options\.preserveUndo!==true\)clearPendingDeleteUndo\(\)/);
});


test('local IndexedDB Blob cleanup occurs only after the Supabase workspace snapshot is acknowledged', () => {
  const prepare = section(sync, 'async function prepareStateForStorage(snapshot)', 'function queuePreparedMediaForReconciliation');
  const commit = section(sync, 'async function commitPreparedMediaAfterCloudAck(prepared)', 'async function migrateCloudRowMedia');
  assert.match(prepare, /cloudMediaReferences/);
  assert.doesNotMatch(prepare, /applyRemoteState|cleanupLocalMediaReferences/);
  assert.match(commit, /adapter\.applyRemoteState\(prepared\.state, \{ preserveUndo: true \}\)/);
  assert.match(commit, /fingerprint\(getAppStateOrThrow\(\)\) !== prepared\.fingerprint/);
  assert.match(commit, /adapter\.cleanupLocalMediaReferences\(prepared\.localMediaReferences\)/);
  assert.match(app, /cleanupLocalMediaReferences:references=>cleanupRemovedLocalMedia\(references,\{forceIfUnreferenced:true\}\)/);
  const ackAt = sync.indexOf("requireCloudAcknowledgement(data, snapshot, '首次迁移', prepared.fingerprint)");
  const commitAt = sync.indexOf('commitPreparedMediaAfterCloudAck(prepared)', ackAt);
  assert.ok(ackAt >= 0 && commitAt > ackAt);
  assert.match(sync, /function requireCloudAcknowledgement\(rawRow, expectedState, operation, expectedFingerprint\)/);
  assert.match(sync, /queuePreparedMediaForReconciliation\(prepared\)/);
});

test('JSON and ZIP replacement reconcile all old local and cloud media only after a successful commit', () => {
  const jsonImport = section(app, 'async function importData(text)', 'async function importBackupPackage(file)');
  assert.match(jsonImport, /previousMediaRefs/);
  assert.match(jsonImport, /applyImportedWorkspace\(normalized\)/);
  assert.match(jsonImport, /cleanupImportedPreviousMedia\(previousMediaRefs\)/);
  const zipImport = section(app, 'async function importBackupPackage(file)', 'async function importBackupFile(file)');
  assert.match(zipImport, /previousMediaRefs/);
  assert.ok(zipImport.indexOf('applyImportedWorkspace(normalized,newReferences)') < zipImport.indexOf('cleanupImportedPreviousMedia(previousMediaRefs)'));
  assert.match(zipImport, /putManyDeduplicated\(items\)/);
  assert.match(zipImport, /stagedLocalMediaReferences\.add/);
  assert.match(zipImport, /createdReferences/);
});

test('workspace attachment remapping only visits supported rich-media elements in note content', () => {
  const remapper = section(app, 'function replaceRichContentMediaReferences(content,referenceMap)', 'let legacyMediaMigrationPromise');
  assert.match(remapper, /querySelectorAll\('img\[src\]'\)/);
  assert.match(remapper, /querySelectorAll\('a\.rich-attachment\[download\]\[href\]'\)/);
  assert.match(remapper, /output\.notes=output\.notes\.map/);
  assert.doesNotMatch(remapper, /const visit=input=>/);
  assert.match(remapper, /replaceRichContentMediaReferences\(String\(note\.content\|\|''\),referenceMap\)/);
});


test('ZIP restore aborts and rolls back staged media if the live workspace changes during the IndexedDB write', () => {
  const importer = section(app, 'async function importBackupPackage(file)', 'async function importBackupFile(file)');
  assert.match(importer, /const restoreBaseline=JSON\.stringify\(state\)/);
  assert.ok(importer.indexOf('await window.EmbeddedMediaStore.putManyDeduplicated(items)') < importer.indexOf('JSON.stringify(state)!==restoreBaseline'));
  assert.ok(importer.indexOf('JSON.stringify(state)!==restoreBaseline') < importer.indexOf('applyImportedWorkspace(normalized,newReferences)'));
  assert.match(importer, /createdReferences\.length\)await window\.EmbeddedMediaStore\.deleteMany\(createdReferences\)/);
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


test('ZIP restore deduplicates by content and rollback deletes only records created by this attempt', () => {
  const importer = section(app, 'async function importBackupPackage(file)', 'async function importBackupFile(file)');
  assert.match(media, /async function putManyDeduplicatedInternal/);
  assert.match(media, /await blobsEqual\(item\.blob, candidate\.blob\)/);
  assert.match(importer, /const createdReferences=staged\.createdReferences\|\|\[\]/);
  assert.match(importer, /deleteMany\(createdReferences\)/);
  assert.doesNotMatch(importer, /deleteMany\(newReferences\)/);
});

test('local orphan collector marks workspace, undo, editor and staged-media roots before sweeping', () => {
  const live = section(app, 'function collectLiveLocalMediaReferences()', 'function cleanupRemovedLocalMedia(');
  const gc = section(app, 'async function cleanupOrphanedLocalMedia()', 'async function cleanupImportedPreviousMedia(');
  assert.match(live, /collectWorkspaceStorageMediaReferences\(state\)/);
  assert.match(live, /pendingDeleteUndos\.forEach/);
  assert.match(live, /stagedLocalMediaReferences\.forEach/);
  assert.match(live, /data-rich-editor/);
  assert.match(gc, /store\.list\(\)/);
  assert.match(gc, /store\.deleteManyIf\(candidates/);
});

test('clearing Undo entries detaches their media roots before scheduling cleanup', () => {
  const clear = section(app, 'function clearPendingDeleteUndo(clearVisible=true)', 'function hasActiveWorkspaceDraft(');
  assert.ok(clear.indexOf('pendingDeleteUndos=[]') < clear.indexOf('cancelledEntries.forEach(cleanupExpiredStorageMedia)'));
});

test('startup runs a guarded local IndexedDB orphan sweep after legacy migration settles', () => {
  assert.match(app, /migrateLegacyInlineMediaToIndexedDb\(\)\.then\(\(\)=>cleanupOrphanedLocalMedia\(\)\)/);
});

test('local deletion is conditional, transactional, idempotent and counts committed records only', () => {
  const deletion = section(media, 'async function deleteManyIf(', 'async function deleteMany(references)');
  assert.match(deletion, /store\.get\(id\)/);
  assert.match(deletion, /shouldDelete\(toReference\(id\), request\.result\) === true/);
  assert.match(deletion, /deletedIds\.push\(id\)/);
  assert.match(deletion, /return deletedIds\.length/);
  assert.doesNotMatch(deletion, /return ids\.length/);
});

test('IndexedDB has a unique cross-tab fingerprint key and ordinary put shares the dedupe path', () => {
  assert.match(media, /const DB_VERSION = 5/);
  assert.match(media, /createIndex\('dedupeKey', 'dedupeKey', \{ unique: true \}\)/);
  assert.match(media, /createIndex\('fingerprintKey', 'fingerprintKey', \{ unique: false \}\)/);
  assert.match(media, /index\.getAll\(key\)/);
  assert.match(media, /error\.name !== 'ConstraintError'/);
  assert.match(section(media, 'async function put(blob, metadata = {})', 'async function get(reference)'), /putManyDeduplicated\(\[\{ blob, \.\.\.metadata \}\]\)/);
});

test('local and remote cleanup remain independent, and remote deleted count never assumes a request was successful', () => {
  const importedCleanup = section(app, 'async function cleanupImportedPreviousMedia(references)', 'function removeItem(');
  const remove = section(sync, 'async function removeOwnedStoragePaths(paths)', 'async function scanStorageCleanup()');
  assert.match(importedCleanup, /Promise\.allSettled\(tasks\.map\(task=>task\.promise\)\)/);
  assert.match(importedCleanup, /cleanupOrphanedLocalMedia\(\)/);
  assert.match(remove, /const beforePaths = new Set/);
  assert.match(remove, /const existing = claimed\.filter\(path => beforePaths\.has\(path\)\)/);
  assert.match(remove, /if \(Array\.isArray\(data\)\)/);
  assert.match(remove, /deletedPaths\.push\(\.\.\.confirmed\)/);
  assert.doesNotMatch(remove, /removed \+= batch\.length/);
});

test('cloud Storage sweep counts bytes only for paths confirmed absent after deletion', () => {
  const cleanup = section(sync, 'async function cleanupOrphanedStorage()', 'async function cleanupRemovedMedia(');
  assert.match(cleanup, /const removal = await removeOwnedStoragePaths\(safeBatch\)/);
  assert.match(cleanup, /deletedBytes \+= removal\.deletedPaths/);
});

test('application release and all asset cache versions are bumped for media lifecycle fix', () => {
  assert.match(app, /ZHIXING_APP_VERSION='21\.2\.10'/);
  assert.match(html, /media-store\.js\?v=21\.2\.10/);
  assert.match(html, /app\.js\?v=21\.2\.10/);
});


test('legacy Data URL migration uses content deduplication and rolls back only newly created records', () => {
  const migration = section(app, 'async function migrateLegacyInlineMediaToIndexedDb()', 'async function exportWorkspacePackage()');
  assert.match(migration, /putManyDeduplicated\(items\)/);
  assert.match(migration, /createdReferences/);
  assert.match(migration, /deleteMany\(createdReferences\)/);
  assert.doesNotMatch(migration, /deleteMany\(references\)/);
});

test('local GC protects recently adopted records and schedules a delayed sweep', () => {
  assert.match(app, /const LOCAL_MEDIA_REFERENCE_GRACE_MS=60\*1000/);
  assert.match(app, /function isRecentlyReferencedLocalMedia\(record\)/);
  const gc = section(app, 'async function cleanupOrphanedLocalMedia()', 'async function cleanupImportedPreviousMedia(');
  assert.match(gc, /isRecentlyReferencedLocalMedia\(record\)/);
  assert.match(gc, /isRecentlyReferencedLocalMedia\(entry\)/);
  assert.match(gc, /scheduleLocalMediaGc\(\)/);
});

test('workspace replacement by a remote sync schedules cleanup for references removed from the old state', () => {
  const remote = section(app, 'applyRemoteState:(incoming,options={})=>{', ' notify:showToast,');
  assert.match(remote, /const previousReferences=collectBackupMediaReferences\(state\)/);
  assert.match(remote, /const nextReferences=collectBackupMediaReferences\(normalized\)/);
  assert.match(remote, /setTimeout\(\(\)=>cleanupImportedPreviousMedia\(removedReferences\)/);
});

test('recovery reset triggers a local orphan sweep after replacing damaged workspace data', () => {
  const reset = section(app, 'function resetWorkspaceFromRecovery()', 'let richEditorSavedRange=null;');
  assert.match(reset, /cleanupOrphanedLocalMedia\(\)/);
});

test('cross-tab media leases and latest durable localStorage state are included in local liveness checks', () => {
  const live = section(app, 'function collectLiveLocalMediaReferences()', 'function scheduleLocalMediaGc(');
  assert.match(live, /localStorage\.getItem\(STORAGE_KEY\)/);
  assert.match(live, /collectCrossTabMediaLeaseReferences\(\)/);
  assert.match(app, /MEDIA_LEASE_TTL_MS=24\*60\*60\*1000/);
  assert.match(app, /nextExpiry-now\+500/);
});


test('manual workspace reset records old media references and reconciles them after successful save', () => {
  const resetAction = section(app, "if(a==='reset-data')", "if(a==='search-open')");
  assert.match(resetAction, /previousMediaReferences=Array\.from\(collectBackupMediaReferences\(previous\)\)/);
  assert.ok(resetAction.indexOf('if(!save())') < resetAction.indexOf('cleanupImportedPreviousMedia(previousMediaReferences)'));
  assert.match(resetAction, /cleanupImportedPreviousMedia\(previousMediaReferences\)/);
});


test('cloud delete retries exclude paths absent before the request and coalesce same-tab duplicate deletes', () => {
  assert.match(sync, /const storageRemovalInFlight = new Set\(\)/);
  const remove = section(sync, 'async function removeOwnedStoragePaths(paths)', 'async function scanStorageCleanup()');
  assert.match(remove, /const claimed = unique\.filter\(path => !storageRemovalInFlight\.has\(path\)\)/);
  assert.match(remove, /const existing = claimed\.filter\(path => beforePaths\.has\(path\)\)/);
  assert.match(remove, /confirmed = batch\.filter\(path => returned\.has\(path\)\)/);
  assert.match(remove, /const remaining = await listStorageObjectsRecursive/);
  assert.match(remove, /finally \{[\s\S]*storageRemovalInFlight\.delete\(path\)/);
});


test('cleanup reports an unavailable cloud cleanup API without a temporal-dead-zone failure', () => {
  const importedCleanup = section(app, 'async function cleanupImportedPreviousMedia(references)', 'function removeItem(');
  assert.match(importedCleanup, /let cleanupFailures=0/);
  assert.ok(importedCleanup.indexOf('let cleanupFailures=0') < importedCleanup.indexOf('else if(cloud.length)'));
});

test('legacy putMany API cannot bypass attachment deduplication', () => {
  const putMany = section(media, 'async function putMany(items)', 'async function putManyDeduplicatedInternal(items)');
  assert.match(putMany, /putManyDeduplicated\(items\)/);
  assert.doesNotMatch(putMany, /store\.add\(record\)/);
});

test('local and cloud attachment cleanup report successful backend deletions independently', () => {
  const expired = section(app, 'function cleanupExpiredStorageMedia(entry)', 'function scheduleUndoExpiry(entry)');
  const knowledge = section(app, 'function cleanupRemovedKnowledgeMedia(previousContent,nextContent)', 'function expireUndoEntry(');
  const rich = section(app, 'function cleanupRichEditorMediaSession(session)', 'function captureRichEditorMediaSessions()');
  for (const implementation of [expired, knowledge, rich]) {
    assert.match(implementation, /Promise\.allSettled\(tasks\.map\(task=>task\.promise\)\)/);
  }
  assert.match(expired, /result\.status==='fulfilled'/);
  assert.match(knowledge, /result\.status==='fulfilled'/);
  assert.match(rich, /tasks\[index\]\.references/);
});

test('Supabase Storage deletion counts only FileObjects actually returned and makes repeated deletion idempotent', async () => {
  const vm = require('node:vm');
  const source = section(sync, 'async function removeOwnedStoragePaths(paths)', 'async function scanStorageCleanup()');
  let inventory = ['user-1/a.png', 'user-1/b.png'];
  let removalResponse = [{ name: 'user-1/a.png' }];
  const context = {
    user: { id: 'user-1' },
    STORAGE_BUCKET: 'knowledge-media',
    storageRemovalInFlight: new Set(),
    mediaUrlCache: new Map(),
    listStorageObjectsRecursive: async () => inventory.map(path => ({ path, size: 10 })),
    client: { storage: { from: () => ({ remove: async paths => {
      const removed = Array.isArray(removalResponse) ? removalResponse.map(item => item.name) : [];
      inventory = inventory.filter(path => !removed.includes(path));
      return { data: removalResponse, error: null };
    } }) } }
  };
  vm.createContext(context);
  vm.runInContext(`${source}; globalThis.removeOwnedStoragePaths = removeOwnedStoragePaths;`, context);

  const first = await context.removeOwnedStoragePaths(['user-1/a.png', 'user-1/b.png']);
  assert.equal(first.deletedObjects, 1);
  assert.deepEqual(Array.from(first.deletedPaths), ['user-1/a.png']);

  removalResponse = [];
  const repeated = await context.removeOwnedStoragePaths(['user-1/a.png', 'user-1/b.png']);
  assert.equal(repeated.deletedObjects, 0);
  assert.deepEqual(Array.from(repeated.deletedPaths), []);
});

test('Supabase Storage deletion uses a conservative before/after fallback only when SDK omits FileObjects', async () => {
  const vm = require('node:vm');
  const source = section(sync, 'async function removeOwnedStoragePaths(paths)', 'async function scanStorageCleanup()');
  let inventory = ['user-1/c.pdf', 'user-1/keep.pdf'];
  const context = {
    Blob, user: { id: 'user-1' }, STORAGE_BUCKET: 'knowledge-media', storageRemovalInFlight: new Set(), mediaUrlCache: new Map(),
    listStorageObjectsRecursive: async () => inventory.map(path => ({ path, size: 1 })),
    client: { storage: { from: () => ({ remove: async paths => {
      inventory = inventory.filter(path => path !== 'user-1/c.pdf');
      return { data: null, error: null };
    } }) } }
  };
  vm.createContext(context);
  vm.runInNewContext(`${source}; globalThis.removeOwnedStoragePaths = removeOwnedStoragePaths;`, context);
  const result = await context.removeOwnedStoragePaths(['user-1/c.pdf', 'user-1/keep.pdf']);
  assert.equal(result.deletedObjects, 1);
  assert.deepEqual(Array.from(result.deletedPaths), ['user-1/c.pdf']);
});


test('local-to-cloud uploads use a stable object path and reuse a prior successful upload after a lost response', () => {
  const upload = section(sync, "async function uploadBlobToStorage(blob, mime, filename, stableMediaId = '')", 'async function uploadMediaFile(');
  assert.match(upload, /stableId \|\| makeMediaId\(\)/);
  assert.match(upload, /upsert: false/);
  assert.match(upload, /storage\.from\(STORAGE_BUCKET\)\.list\(folder/);
  assert.match(upload, /download\(path\)/);
  assert.match(upload, /blobsEqualChunked\(blob, existingBlob\)/);
  assert.doesNotMatch(upload, /existingSize === blob\.size/);
  const migration = section(sync, 'async function migrateStateInlineMedia(state, options = {})', 'async function prepareStateForStorage(snapshot)');
  assert.match(migration, /parseReference\(source\)/);
  assert.match(migration, /stableMediaId/);
});

test('IndexedDB-to-Supabase retry reuses the same object path when the first upload response was lost', async () => {
  const vm = require('node:vm');
  const source = section(sync, "async function blobsEqualChunked(left, right, chunkBytes = 1024 * 1024)", 'async function uploadMediaFile(');
  const mediaId = '123e4567-e89b-42d3-a456-426614174000';
  let objectExists = false;
  const paths = [];
  let uploadedBlob = null;
  const context = {
    Blob, user: { id: 'user-1' }, STORAGE_BUCKET: 'knowledge-media',
    assertStorageFileSize: () => {}, extensionForMime: () => 'png', makeMediaId: () => 'random-fallback',
    client: { storage: { from: () => ({
      upload: async path => {
        paths.push(path);
        if (objectExists) return { data: null, error: new Error('object already exists') };
        objectExists = true;
        uploadedBlob = new Blob(['data'], { type: 'image/png' });
        return { data: { path }, error: null };
      },
      list: async () => ({ data: [{ name: mediaId + '.png', id: 'object-id', metadata: { size: 4 } }], error: null }),
      download: async () => ({ data: uploadedBlob, error: null })
    }) } }
  };
  vm.createContext(context);
  vm.runInContext(`${source}; globalThis.uploadBlobToStorage = uploadBlobToStorage;`, context);
  const blob = new Blob(['data'], { type: 'image/png' });
  const first = await context.uploadBlobToStorage(blob, 'image/png', 'photo.png', mediaId);
  const retry = await context.uploadBlobToStorage(blob, 'image/png', 'photo.png', mediaId);
  assert.equal(first.reference, retry.reference);
  assert.equal(first.reused, false);
  assert.equal(retry.reused, true);
  assert.deepEqual(paths, [`user-1/${mediaId}.png`, `user-1/${mediaId}.png`]);
});


test('backup import sync distinguishes new uploads, cloud-object reuse and unresolved cloud conflicts', () => {
  const imported = section(sync, 'async function syncImportedWorkspace(options = {})', 'async function syncNow()');
  const ui = section(app, 'async function syncImportedWorkspaceToCloud()', 'async function importData(text)');
  assert.match(imported, /status\.mode === 'linked'/);
  assert.match(imported, /status\.mode === 'needs-upload'/);
  assert.match(imported, /status\.mode === 'needs-restore' \|\| status\.mode === 'conflict'/);
  assert.match(imported, /overwriteCloud !== true/);
  assert.match(imported, /mediaStats: \{ \.\.\.lastMediaSyncStats \}/);
  assert.match(ui, /stats\.uploadedObjects/);
  assert.match(ui, /stats\.reusedObjects/);
  assert.match(ui, /云端版本未覆盖/);
  assert.match(ui, /refreshSupabaseUsage\(true\)/);
});

test('Supabase usage refresh queued during an in-flight query is replayed after import confirmation', () => {
  const usage = section(app, 'async function refreshSupabaseUsage(silent=false)', 'function startUsageMonitor()');
  assert.match(usage, /if\(usageMonitorBusy\)\{usageMonitorRefreshQueued=true;return;\}/);
  assert.match(usage, /if\(usageMonitorRefreshQueued\)/);
  assert.match(usage, /setTimeout\(\(\)=>refreshSupabaseUsage\(true\),0\)/);
});

test('Storage upload Promise rejections retain the candidate path for safe reconciliation', async () => {
  const vm = require('node:vm');
  const upload = section(sync, "async function uploadBlobToStorage(blob, mime, filename, stableMediaId = '')", 'async function uploadMediaFile(');
  const mediaId = '123e4567-e89b-42d3-a456-426614174000';
  const context = {
    Blob,
    user: { id: '11111111-1111-4111-8111-111111111111' },
    STORAGE_BUCKET: 'knowledge-media',
    assertStorageFileSize() {},
    extensionForMime: () => 'png',
    makeMediaId: () => 'random-fallback',
    client: { storage: { from: () => ({ upload: async () => { throw new Error('network response lost'); } }) } }
  };
  vm.createContext(context);
  vm.runInContext(`${upload}; globalThis.runUpload = uploadBlobToStorage;`, context);
  await assert.rejects(
    context.runUpload(new Blob(['image']), 'image/png', 'image.png', mediaId),
    error => error.message === 'network response lost' && error.storageReference === `supabase-storage://knowledge-media/${context.user.id}/${mediaId}.png`
  );
});

test('a later media upload failure queues both the failed path and prior successful uploads for reference-checked cleanup', async () => {
  const vm = require('node:vm');
  const migration = section(sync, 'async function migrateStateInlineMedia(state, options = {})', 'async function prepareStateForStorage(snapshot)');
  const good = 'data:image/png;base64,YQ==';
  const bad = 'data:image/png;base64,Yg==';
  const queued = [];
  let uploadCount = 0;
  const context = {
    Blob,
    status: { mode: 'linked' },
    app: () => ({
      getWorkspaceBackupMediaReferences: () => [good, bad],
      replaceWorkspaceMediaReferences: (state, map) => ({ refs: state.refs.map(ref => map.get(ref) || ref) })
    }),
    fetch: async source => ({ ok: true, blob: async () => new Blob([source]) }),
    extensionForMime: () => 'png',
    uploadBlobToStorage: async () => {
      uploadCount++;
      if (uploadCount === 1) return { reference: 'supabase-storage://knowledge-media/11111111-1111-4111-8111-111111111111/uploaded.png', reused: false };
      const error = new Error('second upload failed');
      error.storageReference = 'supabase-storage://knowledge-media/11111111-1111-4111-8111-111111111111/failed.png';
      throw error;
    },
    enqueuePendingStorageGc: refs => { queued.push(...refs); },
    schedulePendingStorageGc() {}
  };
  vm.createContext(context);
  vm.runInContext(`${migration}; globalThis.runMigration = migrateStateInlineMedia;`, context);
  await assert.rejects(context.runMigration({ refs: [good, bad] }), /second upload failed/);
  assert.deepEqual(queued.sort(), [
    'supabase-storage://knowledge-media/11111111-1111-4111-8111-111111111111/failed.png',
    'supabase-storage://knowledge-media/11111111-1111-4111-8111-111111111111/uploaded.png'
  ].sort());
});

test('sync push declares its prepared snapshot outside the try block so failure reconciliation cannot mask the original error', () => {
  const push = section(sync, 'async function pushLocalNow()', 'async function getProjectUsage()');
  assert.match(push, /let prepared = null;[\s\S]*?try\s*\{\s*prepared = await prepareStateForStorage/);
  assert.match(push, /catch\s*\(error\)\s*\{\s*if\s*\(prepared\)\s*queuePreparedMediaForReconciliation\(prepared\);/);
});

test('prepared cloud media reconciliation is durable even if authentication is lost before the DB acknowledgement', () => {
  const queue = section(sync, 'function queuePreparedMediaForReconciliation(prepared)', 'function requireCloudAcknowledgement(');
  assert.match(queue, /if\s*\(!references\.length\)\s*return\s*0/);
  assert.doesNotMatch(queue, /!user\)\s*return\s*0/);
  assert.match(queue, /enqueuePendingStorageGc\(references\)/);
});

test('an optimistic-concurrency miss during cloud overwrite queues uploaded candidates before entering conflict', () => {
  const overwrite = section(sync, 'async function overwriteCloudWithLocal(expectedRow)', 'async function forceUploadLocal()');
  const miss = overwrite.indexOf('if (!data)');
  assert.ok(miss >= 0);
  assert.ok(overwrite.indexOf('queuePreparedMediaForReconciliation(prepared)', miss) < overwrite.indexOf('const newer = await fetchRow()', miss));
});

test('post-upload reference remapping failures queue uploaded objects for safe collection', () => {
  const migration = section(sync, 'async function migrateStateInlineMedia(state, options = {})', 'async function prepareStateForStorage(snapshot)');
  assert.match(migration, /A malformed\/unmappable workspace can fail after all bytes were uploaded/);
  assert.match(migration, /enqueuePendingStorageGc\(uploadedReferences\)/);
});
