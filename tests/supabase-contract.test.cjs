const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const sql = fs.readFileSync(path.join(root, 'supabase/sql/workspace-schema.sql'), 'utf8');
const sync = fs.readFileSync(path.join(root, 'sync-client.js'), 'utf8');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');

test('workspace SQL defines the client contract', () => {
  assert.match(sql, /create table if not exists public\.embedded_learning_workspaces/i);
  assert.match(sql, /user_id uuid primary key references auth\.users/i);
  assert.match(sql, /state jsonb not null/i);
  assert.match(sql, /revision bigint not null/i);
  assert.match(sql, /add constraint embedded_learning_workspaces_user_id_unique unique \(user_id\)/i);
  assert.match(sql, /foreign key \(user_id\) references auth\.users \(id\) on delete cascade/i);
  assert.match(sql, /updated_at timestamptz not null/i);
});

test('workspace SQL enables owner-only RLS and omits client DELETE', () => {
  assert.match(sql, /enable row level security/i);
  assert.match(sql, /for select\s+to authenticated\s+using \(\(select auth\.uid\(\)\) = user_id\)/i);
  assert.match(sql, /for insert\s+to authenticated\s+with check \(\(select auth\.uid\(\)\) = user_id\)/i);
  assert.match(sql, /for update\s+to authenticated\s+using \(\(select auth\.uid\(\)\) = user_id\)/i);
  assert.match(sql, /revoke all on table public\.embedded_learning_workspaces from public, anon, authenticated, service_role/i);
  assert.doesNotMatch(sql, /create policy[\s\S]{0,160}for delete/i);
});

test('workspace SQL adds the table to Supabase Realtime idempotently', () => {
  assert.match(sql, /alter publication supabase_realtime\s+add table public\.embedded_learning_workspaces/i);
  assert.match(sql, /pg_catalog\.pg_publication_tables/i);
});

test('sync client retains revision compare-and-swap and per-user filtering', () => {
  assert.match(sync, /\.eq\('user_id', user\.id\)\.eq\('revision', expectedRevision\)/);
  assert.match(sync, /\.eq\('user_id', user\.id\)\.eq\('revision', row\.revision\)/);
  assert.match(sync, /filter: 'user_id=eq\.' \+ user\.id/);
});

test('recovery mode blocks save, cloud read-apply, and exposes original-data export', () => {
  assert.match(app, /if\(workspaceRecovery\.active\)\{showToast\('本地数据处于恢复保护模式/);
  assert.match(app, /normalizeWorkspaceState\(incoming,true\)/);
  assert.match(app, /workspaceRecovery\.active&&typeof workspaceRecovery\.raw==='string'&&!workspaceRecovery\.originalExported/);
  assert.match(app, /recovery-export-original/);
  assert.match(app, /if\(workspaceRecovery\.active\)throw new Error\('本机工作区处于恢复保护模式/);
  assert.match(sync, /isRecoveryMode\(\)/);
});



test('legacy cloud workspaces are normalized locally and written back without retired fields', () => {
  assert.match(sync, /function applyRemote\(row, message\)/);
  assert.match(sync, /setLinked\(row, row\.state\)/);
  assert.match(sync, /matchesAfterNormalisation/);
  assert.match(sync, /adapter\.normalizeWorkspaceState\(row\.state\)/);
  assert.match(app, /normalizeWorkspaceState:\(incoming\)=>normalizeWorkspaceState\(incoming,true\)/);
});

test('Storage SQL creates a private bucket with per-user object policies', () => {
  const storageSql = fs.readFileSync(path.join(root, 'supabase/sql/storage-media.sql'), 'utf8');
  assert.match(storageSql, /insert into storage\.buckets/i);
  assert.match(storageSql, /'knowledge-media'[\s\S]{0,100}'knowledge-media'[\s\S]{0,50}false/i);
  assert.match(storageSql, /for select\s+to authenticated\s+using\s*\([\s\S]*bucket_id = 'knowledge-media'[\s\S]*storage\.foldername\(name\)\)\[1\] = \(select auth\.uid\(\)\)::text/i);
  assert.match(storageSql, /for insert\s+to authenticated\s+with check/i);
  assert.match(storageSql, /for update\s+to authenticated\s+using[\s\S]*with check/i);
  assert.match(storageSql, /for delete\s+to authenticated\s+using/i);
  assert.doesNotMatch(storageSql, /public\s*=\s*true/i);
  assert.match(storageSql, /create table if not exists public\.knowledge_media_gc_queue/i);
  assert.match(storageSql, /for select to authenticated[\s\S]*knowledge_media_gc_queue/i);
  assert.match(storageSql, /for insert to authenticated[\s\S]*knowledge_media_gc_queue/i);
  assert.match(storageSql, /for update to authenticated[\s\S]*knowledge_media_gc_queue/i);
  assert.match(storageSql, /for delete to authenticated[\s\S]*knowledge_media_gc_queue/i);
  assert.match(storageSql, /grant select, insert, update, delete on table public\.knowledge_media_gc_queue to authenticated/i);
  assert.match(storageSql, /greatest\(new\.delete_after, old\.delete_after\)/i);
  assert.match(storageSql, /file_size_limit = 52428800/i);
});

test('legacy cloud media is normalized before Base64 migration so retired content is not re-uploaded', () => {
  const start = sync.indexOf('async function migrateCloudRowMedia(rawRow)');
  const end = sync.indexOf('  async function fetchRow()', start);
  const migration = sync.slice(start, end);
  assert.match(migration, /adapter\.normalizeWorkspaceState\(row\.state\)/);
  assert.match(migration, /migrateStateInlineMedia\(sourceState\)/);
});

test('browser sync uploads and signs private Storage media, then migrates legacy Base64 HTML', () => {
  assert.match(sync, /client\.storage\.from\(STORAGE_BUCKET\)\.upload/);
  assert.match(sync, /createSignedUrl\(path,\s*SIGNED_URL_TTL/);
  assert.match(sync, /async function migrateStateInlineMedia/);
  assert.match(sync, /async function migrateCloudRowMedia/);
  assert.match(sync, /prepareStateForStorage\(getAppStateOrThrow\(\)\)/);
  assert.match(sync, /supabase-storage:\/\/' \+ STORAGE_BUCKET/);
  assert.match(app, /supabase-storage:\\\/\\\/knowledge-media/);
  assert.match(app, /data-storage-ref/);
  assert.match(app, /uploadMediaFile\(file,mime,\{/);
});

test('Storage cleanup scans only the authenticated user tree and deletes through the Storage API', () => {
  assert.match(sync, /async function listStorageObjectsRecursive/);
  assert.match(sync, /String\(user\.id\)\.toLowerCase\(\) \+ '\/'/);
  assert.match(sync, /client\.storage\.from\(STORAGE_BUCKET\)\.list\(folderPath/);
  assert.match(sync, /client\.storage\.from\(STORAGE_BUCKET\)\.remove\(batch\)/);
  assert.match(sync, /index \+= 1000/);
  assert.match(sync, /async function scanStorageCleanup/);
  assert.match(sync, /async function cleanupOrphanedStorage/);
  assert.match(sync, /collectStorageMediaReferences\(row\.state, referencedPaths\)/);
  assert.match(sync, /getPendingUndoMediaReferences/);
  assert.match(sync, /getActiveEditorStorageMediaReferences/);
  assert.match(app, /data-action="scan-storage"/);
  assert.match(app, /data-action="cleanup-storage"/);
  assert.match(app, /renderStorageCleanupPanel\(ss\)/);
});

test('module deletion keeps attachments during undo and reclaims only after undo expiry', () => {
  assert.match(app, /const mediaBefore=collectAllWorkspaceMediaReferences\(before\)/);
  assert.match(app, /const mediaAfter=collectAllWorkspaceMediaReferences\(state\)/);
  assert.match(app, /mediaCandidates=Array\.from\(mediaBefore\)\.filter\(reference=>!mediaAfter\.has\(reference\)\)/);
  assert.match(app, /cleanupExpiredStorageMedia\(entry\)/);
  assert.match(app, /removePendingUndoEntry\(id\);persistPendingDeleteUndos\(\);cleanupExpiredStorageMedia\(entry\)/);
  assert.match(app, /getPendingUndoMediaReferences:\(\)=>Array\.from\(new Set\(pendingDeleteUndos\.flatMap/);
  assert.match(app, /getActiveEditorStorageMediaReferences:\(\)=>\{const refs=new Set\(\);document\.querySelectorAll/);
  assert.match(sync, /pendingUndoReferences\.forEach\(reference =>/);
});


test('V20.3 rich-media uploads expose live byte progress and accessible status UI', () => {
  assert.match(sync, /client\.auth\.getSession\(\)/);
  assert.match(sync, /xhr\.upload\.addEventListener\('progress'/);
  assert.match(sync, /onProgress\(event\.lengthComputable/);
  assert.match(sync, /Authorization: 'Bearer ' \+ session\.access_token/);
  assert.match(app, /data-rich-upload-status/);
  assert.match(app, /role="progressbar" aria-label="附件上传进度"/);
  assert.match(app, /onProgress:progress=>setRichUploadProgress/);
  assert.match(app, /finishRichUploadProgress\(wrap,'error'/);
  assert.match(app, /正在读取到本机/);
});

test('public site branding and navigation use the Zhixing work-study-life concept', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(html, /<title>知行台 · 工作学习生活<\/title>/);
  assert.match(html, /aria-label="知行台"/);
  assert.match(html, /<div class="brand-title">知行台<\/div>/);
  assert.match(html, /<span>知行台<\/span>/);
  assert.match(html, /data-page="dashboard"[^>]*>[\s\S]*?总览/);
  assert.doesNotMatch(html, /学习地图|学习总览|data-page="learning"|我的学习站/);
});


test('V21.0.12 versions all local phase-one assets to prevent mixed cached scripts', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  for (const file of ['workspace-schema.js','media-store.js','backup-archive.js','app.js','sync-config.js','sync-client.js']) {
    assert.match(html, new RegExp(file.replace('.', '\\.') + '\\?v=21\\.0\\.12'));
  }
  assert.match(app, /ZHIXING_APP_VERSION='21\.0\.12'/);
  assert.match(app, /发布说明 · V21\.0\.12/);
});


test('V21.0.12 blocks future cloud workspace versions before any normalization or overwrite', () => {
  assert.match(sync, /云端工作区版本 v\$\{row\.state\.version\} 高于当前客户端 v4/);
  assert.match(sync, /if \(Number\.isInteger\(row\.state\.version\) && row\.state\.version > 4\)/);
  assert.match(sync, /function normaliseCloudRow\(row\)/);
});

test('offline media is stored in IndexedDB while HTML keeps stable references', () => {
  const mediaStore = fs.readFileSync(path.join(root, 'media-store.js'), 'utf8');
  assert.match(mediaStore, /indexedDB\.open\(DB_NAME, DB_VERSION\)/);
  assert.match(mediaStore, /createObjectStore\(STORE, \{ keyPath: 'id' \}\)/);
  assert.match(app, /mediaStore\.put\(file,\{name:file\.name/);
  assert.match(app, /zhixing-media:\/\//);
  assert.match(app, /migrateLegacyInlineMediaToIndexedDB/);
  assert.match(app, /createdIds\.push\(saved\.id\)/);
});

test('full media ZIP backup includes workspace, manifest, MIME metadata and binary files', () => {
  const archive = fs.readFileSync(path.join(root, 'backup-archive.js'), 'utf8');
  assert.match(archive, /function safeName/);
  assert.match(archive, /crc32Update/);
  assert.match(archive, /MAX_ARCHIVE_BYTES = 512 \* 1024 \* 1024/);
  assert.match(app, /format:'zhixing-full-backup-v1'/);
  assert.match(app, /workspace\.json/);
  assert.match(app, /manifest\.json/);
  assert.match(app, /media\//);
  assert.match(app, /async function importFullBackup/);
});


test('large Supabase media uploads use TUS with direct Storage host and 6 MiB chunks', () => {
  assert.match(sync, /RESUMABLE_UPLOAD_THRESHOLD = 6 \* 1024 \* 1024/);
  assert.match(sync, /TUS_CHUNK_BYTES = 6 \* 1024 \* 1024/);
  assert.match(sync, /storage\.supabase\.co/);
  assert.match(sync, /Tus-Resumable': '1\.0\.0'/);
  assert.match(sync, /'Upload-Length': String\(file\.size\)/);
  assert.match(sync, /'Upload-Metadata': uploadMetadata/);
  assert.match(sync, /'Content-Type': 'application\/offset\+octet-stream'/);
  assert.match(sync, /readTusOffset\(uploadUrl, uploadHeaders\)/);
  assert.match(sync, /onProgress\(Math\.min\(99, offset \/ file\.size \* 100\)\)/);
});
