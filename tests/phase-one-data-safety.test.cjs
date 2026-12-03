const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const sync = fs.readFileSync(path.join(root, 'sync-client.js'), 'utf8');
const sql = fs.readFileSync(path.join(root, 'supabase/sql/storage-media.sql'), 'utf8');
const roadmap = fs.readFileSync(path.join(root, 'docs/optimization-roadmap.md'), 'utf8');

function extractFunction(source, signature) {
  const start = source.indexOf(signature);
  assert.notEqual(start, -1, `${signature} must exist`);
  const open = source.indexOf('{', start);
  let depth = 0, quote = '', escaped = false;
  for (let i = open; i < source.length; i++) {
    const ch = source[i];
    if (quote) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === quote) quote = '';
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
    if (ch === '{') depth++;
    if (ch === '}' && --depth === 0) return source.slice(start, i + 1);
  }
  throw new Error(`Unclosed function: ${signature}`);
}

test('four-stage optimization roadmap exists in docs and is seeded as a searchable knowledge card', () => {
  for (const phase of ['第一阶段：数据安全与可靠性','第二阶段：底层架构升级','第三阶段：核心功能升级','第四阶段：长期体验提升']) {
    assert.ok(roadmap.includes(phase));
    assert.ok(app.includes(phase));
  }
  assert.match(app, /ROADMAP_NOTE_ID = 'zhixing-roadmap-four-phase-v1'/);
  assert.match(app, /title:'知行台四阶段优化路线图',category:'工程规划'/);
  assert.match(app, /ensureRoadmapKnowledgeCard\/\*|ensureRoadmapKnowledgeCard\(/);
});

test('V21.0.11 uses the Supabase Free-compatible 50 MB attachment ceiling', () => {
  assert.match(app, /RICH_MEDIA_MAX_FILE_BYTES = 50 \* 1024 \* 1024/);
  assert.match(sync, /const MAX_MEDIA_BYTES = 50 \* 1024 \* 1024/);
  assert.match(sql, /file_size_limit = 52428800/);
});

test('IndexedDB pruning protects active workspace, undo snapshots and open editor references', () => {
  const prune = extractFunction(app, 'async function pruneLocalMediaStoreForWorkspace(');
  assert.match(prune, /pendingDeleteUndos\.forEach/);
  assert.match(prune, /data-rich-editor/);
  const init = extractFunction(app, 'async function initializeWorkspace(');
  assert.ok(init.indexOf('restorePendingDeleteUndo()') < init.indexOf('pruneLocalMediaStoreForWorkspace(state)'));
});

test('backup import only remaps exact media attributes and validates manifest references and MIME types', () => {
  const replace = extractFunction(app, 'function replaceWorkspaceMediaReferences(');
  assert.match(replace, /src\|href/);
  assert.match(replace, /note\.content\.replace/);
  assert.doesNotMatch(replace, /result\.split\(oldReference\)/);
  const importer = extractFunction(app, 'async function importFullBackup(');
  assert.match(importer, /validReference/);
  assert.match(importer, /allowedMimes/);
  assert.match(importer, /archivePaths\.has\(item\.path\)/);
  assert.match(importer, /manifest\.files\.length!==references\.size/);
});

test('manual cloud orphan cleanup never bypasses the delayed deletion queue', () => {
  const cleanup = extractFunction(sync, 'async function cleanupOrphanedStorage(');
  assert.match(cleanup, /cleanupRemovedMedia\(references\)/);
  assert.match(cleanup, /deletedObjects:\s*0/);
  assert.doesNotMatch(cleanup, /removeOwnedStoragePaths\(/);
});

test('Supabase delayed cleanup queue has owner-scoped update RLS and monotonic grace-period trigger', () => {
  assert.match(sql, /knowledge_media_gc_update_own/);
  assert.match(sql, /for update to authenticated/);
  assert.match(sql, /grant select, insert, update, delete on table public\.knowledge_media_gc_queue to authenticated/);
  assert.match(sql, /greatest\(new\.delete_after, old\.delete_after\)/);
});

test('V21.0.11 remains workspace schema v4 and does not reintroduce Tiptap CDN/runtime', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(app, /ZHIXING_APP_VERSION='21\.0\.11'/);
  assert.match(html, /workspace-schema\.js\?v=21\.0\.11/);
  assert.doesNotMatch(html, /cdn\.jsdelivr\.net\/npm\/@tiptap|esm\.sh\/@tiptap/);
  assert.match(roadmap, /基线：V21\.0\.4/);
});

test('successful cloud media upload is also cached as a local IndexedDB Blob for offline use', () => {
  const upload = extractFunction(app, 'function insertRichMediaFile(');
  assert.match(upload, /localStore\.put\(file,\{name:file\.name\|\|'附件',mime,remoteRef:storageRef\}\)/);
  assert.match(upload, /offlineCached=true/);
  assert.match(app, /async function resolveLocalMediaReferences\(/);
  assert.match(app, /getByReference\(reference\)/);
});


test('legacy cloud Base64 media migration also caches the uploaded Blob locally when possible', () => {
  const migrateStart = sync.indexOf('async function migrateInlineMediaString(');
  const migrateEnd = sync.indexOf('async function migrateStateInlineMedia(', migrateStart);
  const migrate = sync.slice(migrateStart, migrateEnd);
  assert.match(migrate, /sourceReference\.startsWith\('data:'\)/);
  assert.match(migrate, /mediaStore\.put\(blob,\s*\{\s*name:\s*filename,\s*mime:\s*legacyMime,\s*remoteRef:\s*reference\s*\}\)/);
  assert.match(migrate, /Legacy cloud media uploaded, but the local offline cache could not be saved/);
});
