const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const sync = fs.readFileSync(path.join(root, 'sync-client.js'), 'utf8');

function extractFunction(source, signature) {
  const start = source.indexOf(signature);
  assert.notEqual(start, -1, `${signature} must exist`);
  const open = source.indexOf('{', start);
  let depth = 0;
  let quote = '';
  let escaped = false;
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

const cleanupHelper = extractFunction(app, 'function cleanupRemovedKnowledgeMedia(');
const submitStart = app.indexOf("document.addEventListener('submit'");
const submitEnd = app.indexOf("document.addEventListener('change'", submitStart);
assert.ok(submitStart >= 0 && submitEnd > submitStart);
const submitHandler = app.slice(submitStart, submitEnd);
const noteStart = submitHandler.indexOf("if(type==='note-edit')");
const noteEnd = submitHandler.indexOf("if(type==='resource-edit')", noteStart);
assert.ok(noteStart >= 0 && noteEnd > noteStart);
const noteEdit = submitHandler.slice(noteStart, noteEnd);

test('saving an edited knowledge card computes attachment references removed from its content', () => {
  assert.match(noteEdit, /const previous=\{title:note\.title,category:note\.category,content:note\.content,updatedAt:note\.updatedAt\}/);
  assert.match(noteEdit, /cleanupRemovedKnowledgeMedia\(previous\.content,note\.content\)/);
  assert.ok(noteEdit.indexOf('if(!save())') < noteEdit.indexOf('cleanupRemovedKnowledgeMedia('));
  assert.ok(noteEdit.indexOf("renderApp();cleanupRemovedKnowledgeMedia(") > noteEdit.indexOf("ui.noteMode='view'"));
});

test('failed note saves never schedule attachment deletion', () => {
  assert.match(noteEdit, /if\(!save\(\)\)\{Object\.assign\(note,previous\);return;\}/);
  const saveGuard = noteEdit.indexOf('if(!save())');
  const cleanup = noteEdit.indexOf('cleanupRemovedKnowledgeMedia(');
  assert.ok(saveGuard >= 0 && cleanup > saveGuard);
  assert.ok(noteEdit.slice(saveGuard, cleanup).includes('return;'));
});

test('media cleanup schedules only references no longer present in the updated card', async () => {
  const calls = [];
  const localCalls = [];
  const messages = [];
  const refs = new Map([
    ['old', new Set([
      'supabase-storage://knowledge-media/11111111-1111-4111-8111-111111111111/old.pdf',
      'supabase-storage://knowledge-media/11111111-1111-4111-8111-111111111111/shared.png',
      'zhixing-media://local-attachment-0001'
    ])],
    ['new', new Set([
      'supabase-storage://knowledge-media/11111111-1111-4111-8111-111111111111/shared.png'
    ])]
  ]);
  const collect = value => refs.get(value) || new Set();
  const window = { EmbeddedSync: { cleanupRemovedMedia: async list => { calls.push(list); return { scheduledObjects: 1 }; } } };
  const cleanupLocal = async list => { localCalls.push(list); return { deletedObjects: 1 }; };
  const showToast = message => messages.push(message);
  const console = { warn() {} };
  const factory = new Function('collectAllWorkspaceMediaReferences', 'cleanupRemovedLocalMedia', 'window', 'showToast', 'console', `${cleanupHelper}; return cleanupRemovedKnowledgeMedia;`);
  const cleanup = factory(collect, cleanupLocal, window, showToast, console);
  const result = await cleanup('old', 'new');
  assert.deepEqual(calls, [[...refs.get('old')].slice(0, 1)]);
  assert.deepEqual(localCalls, [[[...refs.get('old')][0], [...refs.get('old')][2]]]);
  assert.equal(result.deletedObjects, 1);
  assert.equal(result.scheduledObjects, 1);
  assert.deepEqual(messages, ['已释放 1 个本地附件缓存。', '已将 1 个云端附件加入 24 小时延迟回收队列。']);
});

test('no cleanup is requested when a card retains all of its attachment references', async () => {
  let calls = 0;
  const shared = new Set(['supabase-storage://knowledge-media/11111111-1111-4111-8111-111111111111/shared.pdf']);
  const factory = new Function('collectAllWorkspaceMediaReferences', 'cleanupRemovedLocalMedia', 'window', 'showToast', 'console', `${cleanupHelper}; return cleanupRemovedKnowledgeMedia;`);
  const cleanup = factory(() => shared, async () => ({ deletedObjects: 0 }), { EmbeddedSync: { cleanupRemovedMedia: async () => { calls++; } } }, () => {}, { warn() {} });
  const result = await cleanup('old', 'new');
  assert.equal(calls, 0);
  assert.equal(result.deletedObjects, 0);
});

test('Storage cleanup waits for in-flight upload and sync before reference recheck', () => {
  const waitFunction = extractFunction(sync, 'async function waitForWorkspacePushSettlement(');
  const contextFunction = extractFunction(sync, 'async function getStorageCleanupContext(');
  assert.match(waitFunction, /while\s*\(pushInFlight\)/);
  assert.match(waitFunction, /timeoutMs\s*=\s*20000/);
  assert.match(contextFunction, /await waitForWorkspacePushSettlement\(\)/);
  assert.match(contextFunction, /if\s*\(dirty\)\s*\{\s*await pushLocalNow\(\);\s*await waitForWorkspacePushSettlement\(\);/);
  assert.ok(contextFunction.indexOf('await waitForWorkspacePushSettlement()') < contextFunction.indexOf('const row = await fetchRow()'));
});

test('removed cloud attachments are quarantined for 24 hours and not deleted immediately', () => {
  const cleanup = extractFunction(sync, 'async function cleanupRemovedMedia(');
  assert.match(sync, /const MEDIA_GC_GRACE_MS = 24 \* 60 \* 60 \* 1000/);
  assert.match(cleanup, /deleteAfter: now \+ MEDIA_GC_GRACE_MS/);
  assert.match(cleanup, /writeMediaGcQueue\(updatedQueue\)/);
  assert.match(cleanup, /persistLocalMediaGcQueue\(\)/);
  assert.doesNotMatch(cleanup, /removeOwnedStoragePaths\(/);
  const processor = extractFunction(sync, 'async function processPendingMediaDeletion(');
  assert.match(processor, /getStorageCleanupContext\(\)/);
  assert.match(processor, /candidates|duePaths/);
  assert.match(processor, /removeOwnedStoragePaths\(safePaths\)/);
});

test('manual orphan cleanup only schedules objects for delayed deletion', () => {
  const cleanup = extractFunction(sync, 'async function cleanupOrphanedStorage(');
  assert.match(cleanup, /cleanupRemovedMedia\(references\)/);
  assert.match(cleanup, /scheduledObjects/);
  assert.match(cleanup, /deletedObjects: 0/);
  assert.doesNotMatch(cleanup, /removeOwnedStoragePaths\(/);
});

test('offline or signed-out deletion can be queued locally and promoted for the owning account later', () => {
  const cleanup = extractFunction(sync, 'async function cleanupRemovedMedia(');
  const persist = extractFunction(sync, 'async function persistLocalMediaGcQueue(');
  assert.match(cleanup, /parseMediaReference/);
  assert.match(cleanup, /Schedule locally even while signed out\/offline/);
  assert.match(persist, /String\(item\.userId \|\| ''\)\.toLowerCase\(\)/);
  assert.match(persist, /greatest|dbDeleteAfter/);
  assert.match(persist, /upsert/);
});
