const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const sync = fs.readFileSync(path.join(root, 'sync-client.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

function extractFunction(source, signature) {
  const start = source.indexOf(signature);
  assert.notEqual(start, -1, `missing ${signature}`);
  const brace = source.indexOf('{', start);
  let depth = 0;
  let quote = null;
  let escaped = false;
  for (let i = brace; i < source.length; i++) {
    const ch = source[i];
    if (quote) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
    if (ch === '{') depth++;
    if (ch === '}' && --depth === 0) return source.slice(start, i + 1);
  }
  throw new Error(`Unclosed function: ${signature}`);
}

test('Storage GC panel exposes a single explicit all-queue permanent-delete action', () => {
  const panel = extractFunction(app, 'function renderStorageCleanupPanel(');
  assert.match(panel, /data-action="delete-all-queued-storage-now"/);
  assert.match(panel, /全部立即永久删除/);
  assert.match(panel, /queuedItems\.length/);
  assert.match(app, /if\(a==='delete-all-queued-storage-now'\)\{deleteAllQueuedStorageImmediately\(\);return;\}/);
});

test('all-queue deletion requires explicit confirmation and processes every queued path in batches of 100', () => {
  const action = extractFunction(app, 'async function deleteAllQueuedStorageImmediately(');
  assert.match(action, /confirm\(warning\)/);
  assert.match(action, /paths\.slice\(offset,offset\+100\)/);
  assert.match(action, /api\.deleteQueuedMediaImmediately\(batch\)/);
  assert.match(action, /processed\}\/\$\{paths\.length\}/);
  assert.match(action, /其他尚未同步的离线设备引用无法被检测/);
  assert.match(action, /保护 \$\{protectedObjects\}/);
  assert.match(action, /storageCleanupReport=await api\.scanStorageCleanup\(\)/);
});

test('bulk immediate-delete delegates to the existing ownership, queue-membership and two-pass reference guard', () => {
  const singleStart = sync.indexOf('async function deleteQueuedMediaImmediately(');
  const singleEnd = sync.indexOf('async function cleanupOrphanedStorage(', singleStart);
  const single = sync.slice(singleStart, singleEnd);
  assert.match(single, /status\.mode !== 'linked'/);
  assert.match(single, /path\.startsWith\(ownerPrefix\)/);
  assert.match(single, /localQueued\.has\(path\) \|\| dbQueued\.has\(path\)/);
  assert.match(single, /firstContext\.referencedPaths\.has\(path\)/);
  assert.match(single, /finalContext\.referencedPaths\.has\(path\)/);
  assert.match(single, /requested\.length > 100/);
});


test('scan loads every durable recycle-queue row with pagination rather than truncating at one fixed limit', () => {
  const start = sync.indexOf('async function getStorageCleanupContext(');
  const end = sync.indexOf('async function listStorageObjectsRecursive(', start);
  const context = sync.slice(start, end);
  assert.match(context, /const pageSize = 500/);
  assert.match(context, /select\('object_path,scheduled_at,delete_after,status,restore_started_at,restore_group_id,restore_payload', \{ count: 'exact' \}\)/);
  assert.match(context, /\.range\(offset, offset \+ pageSize - 1\)/);
  assert.match(context, /count !== null && count !== undefined && Number\.isFinite\(Number\(count\)\)/);
  assert.match(context, /offset > 200000/);
  assert.doesNotMatch(context, /\.limit\(5000\)/);
});

test('V21.0.11 cache-busts all local assets', () => {
  assert.match(app, /ZHIXING_APP_VERSION='21\.0\.11'/);
  for (const file of ['workspace-schema.js','media-store.js','backup-archive.js','app.js','sync-config.js','sync-client.js']) {
    assert.match(html, new RegExp(file.replace('.', '\\.') + '\\?v=21\\.0\\.11'));
  }
});
