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
  assert.ok(sync.includes('function applyRemote(row, message, options = {})'));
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
});

test('legacy cloud media is normalized before Base64 migration so retired content is not re-uploaded', () => {
  const start = sync.indexOf('async function migrateCloudRowMedia(rawRow)');
  const end = sync.indexOf('  async function fetchRow()', start);
  const migration = sync.slice(start, end);
  assert.match(migration, /adapter\.normalizeWorkspaceState\(row\.state\)/);
  assert.match(migration, /migrateStateInlineMedia\(sourceState, \{ includeIndexedDb: false \}\)/);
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
  assert.match(app, /const mediaBefore=collectWorkspaceStorageMediaReferences\(before\)/);
  assert.match(app, /const mediaAfter=collectWorkspaceStorageMediaReferences\(state\)/);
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
  assert.match(sync, /Authorization', 'Bearer ' \+ session\.access_token/);
  assert.match(app, /data-rich-upload-status/);
  assert.match(app, /role="progressbar" aria-label="附件上传进度"/);
  assert.match(app, /onProgress:progress=>setRichUploadProgress/);
  assert.match(app, /finishRichUploadProgress\(wrap,'error'/);
  assert.match(app, /已保存到本机 IndexedDB/);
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


test('V21.2.1 versions all local runtime assets to prevent mixed cached application scripts', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(html, /workspace-schema\.js\?v=21\.2\.1/);
  assert.match(html, /media-store\.js\?v=21\.2\.1/);
  assert.match(html, /backup-archive\.js\?v=21\.2\.1/);
  assert.match(html, /app\.js\?v=21\.2\.1/);
  assert.match(html, /sync-client\.js\?v=21\.2\.1/);
  assert.match(app, /ZHIXING_APP_VERSION='21\.2\.1'/);
  assert.match(app, /发布说明 · V21\.2\.1/);
});


test('remote workspace snapshots are not auto-applied while an editor draft is open', () => {
  const applyStart = sync.indexOf('function applyRemote(row, message, options = {})');
  const conflictStart = sync.indexOf('function showConflict(row, message)', applyStart);
  assert.ok(applyStart >= 0 && conflictStart > applyStart);
  const applySource = sync.slice(applyStart, conflictStart);
  assert.match(applySource, /a\.hasActiveDraft\(\)/);
  assert.match(applySource, /if \(hasDraft && options\.discardDraft !== true\)/);
  assert.match(applySource, /showConflict\(row,[\s\S]*尚未保存的编辑草稿/);
  assert.match(applySource, /a\.applyRemoteState\(row\.state, \{ discardDraft: options\.discardDraft === true \}\)/);
});

test('explicitly adopting the remote version warns about and discards an open draft', () => {
  assert.match(sync, /当前打开的未保存表单草稿也会被丢弃并重新载入/);
  assert.match(sync, /applyRemote\(row,[\s\S]*\{ discardDraft: true \}\)/);
  assert.match(app, /hasActiveDraft:\(\)=>hasActiveWorkspaceDraft\(\)/);
  assert.match(app, /function hasActiveWorkspaceDraft\(\)/);
  assert.match(app, /options\.discardDraft!==true/);
  assert.match(app, /renderApp\(\);if\(options\.preserveUndo!==true\)cleanupOrphanedLocalMedia\(\)\.catch/);
  const remoteApply = app.slice(app.indexOf('applyRemoteState:'), app.indexOf('onSyncStatusChanged:'));
  assert.ok(remoteApply.indexOf('state=normalized') < remoteApply.indexOf('cleanupOrphanedLocalMedia()'));
  assert.match(app, /requestAnimationFrame\(\(\)=>window\.scrollTo/);
});

test('applyRemote converts an open unsaved draft into a conflict without mutating it', () => {
  const start = sync.indexOf('function applyRemote(row, message, options = {})');
  const end = sync.indexOf('function showConflict(row, message)', start);
  assert.ok(start >= 0 && end > start);
  const body = sync.slice(start, end).replace(/^  /gm, '');
  const calls = [];
  const context = {
    app: () => ({
      hasActiveDraft: () => true,
      applyRemoteState: (...args) => calls.push(['apply', ...args]),
    }),
    user: { id: 'user-1' },
    fingerprint: () => 'remote-fingerprint',
    showConflict: (...args) => calls.push(['conflict', ...args]),
    applyingRemote: false,
    setLinked: (...args) => calls.push(['linked', ...args]),
    lastRemoteNoticeKey: '',
    toast: message => calls.push(['toast', message]),
  };
  const vm = require('node:vm');
  vm.createContext(context);
  vm.runInContext(body, context);
  const row = { revision: 9, state: { notes: [] } };
  const result = context.applyRemote(row, 'remote update');
  assert.equal(result, false);
  assert.equal(calls.some(call => call[0] === 'apply'), false);
  assert.equal(calls.some(call => call[0] === 'linked'), false);
  assert.equal(calls[0][0], 'conflict');
  assert.equal(calls[0][1], row);
  assert.match(calls[0][2], /尚未保存的编辑草稿/);
});
