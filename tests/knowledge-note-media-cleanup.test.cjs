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

test('media cleanup only receives references no longer present in the updated card', async () => {
  const calls = [];
  const messages = [];
  const refs = new Map([
    ['old', new Set(['supabase-storage://knowledge-media/11111111-1111-4111-8111-111111111111/old.pdf', 'supabase-storage://knowledge-media/11111111-1111-4111-8111-111111111111/shared.png'])],
    ['new', new Set(['supabase-storage://knowledge-media/11111111-1111-4111-8111-111111111111/shared.png'])]
  ]);
  const collect = value => refs.get(value) || new Set();
  const window = { EmbeddedSync: { cleanupRemovedMedia: async list => { calls.push(list); return { deletedObjects: 1, skippedReferenced: 0 }; } } };
  const showToast = message => messages.push(message);
  const console = { warn() {} };
  const factory = new Function('collectWorkspaceStorageMediaReferences', 'window', 'showToast', 'console', `${cleanupHelper}; return cleanupRemovedKnowledgeMedia;`);
  const cleanup = factory(collect, window, showToast, console);
  const result = await cleanup('old', 'new');
  assert.deepEqual(calls, [[...refs.get('old')].slice(0, 1)]);
  assert.equal(result.deletedObjects, 1);
  assert.deepEqual(messages, ['已释放 1 个不再使用的附件对象。']);
});

test('no cleanup is requested when a card retains all of its attachment references', async () => {
  let calls = 0;
  const shared = new Set(['supabase-storage://knowledge-media/11111111-1111-4111-8111-111111111111/shared.pdf']);
  const factory = new Function('collectWorkspaceStorageMediaReferences', 'window', 'showToast', 'console', `${cleanupHelper}; return cleanupRemovedKnowledgeMedia;`);
  const cleanup = factory(() => shared, { EmbeddedSync: { cleanupRemovedMedia: async () => { calls++; } } }, () => {}, { warn() {} });
  const result = await cleanup('old', 'new');
  assert.equal(calls, 0);
  assert.equal(result.deletedObjects, 0);
});

test('Storage cleanup waits for any in-flight upload and pushes the latest state before checking references', () => {
  const waitFunction = extractFunction(sync, 'async function waitForWorkspacePushSettlement(');
  const contextFunction = extractFunction(sync, 'async function getStorageCleanupContext(');
  assert.match(waitFunction, /while\s*\(pushInFlight\)/);
  assert.match(waitFunction, /timeoutMs\s*=\s*20000/);
  assert.match(contextFunction, /await waitForWorkspacePushSettlement\(\)/);
  assert.match(contextFunction, /if\s*\(dirty\)\s*\{\s*await pushLocalNow\(\);\s*await waitForWorkspacePushSettlement\(\);/);
  assert.ok(contextFunction.indexOf('await waitForWorkspacePushSettlement()') < contextFunction.indexOf('const row = await fetchRow()'));
});

test('Storage object deletion persists a retryable GC candidate and rechecks all live references before removal', () => {
  const cleanup = extractFunction(sync, 'async function cleanupRemovedMedia(');
  const flush = extractFunction(sync, 'async function flushPendingStorageGc(');
  assert.match(cleanup, /enqueuePendingStorageGc\(parsed\.map/);
  assert.match(cleanup, /parseStorageReferenceOwner/);
  assert.match(cleanup, /status\.mode !== 'linked'/);
  assert.match(cleanup, /flushPendingStorageGc\(\)/);
  assert.match(flush, /getStorageCleanupContext\(\)/);
  assert.match(flush, /queued\.filter\(path => !referencedPaths\.has\(path\)\)/);
  assert.match(flush, /removeOwnedStoragePaths\(safe\)/);
  assert.match(flush, /Errors leave the queue durable for retry/);
});


test('cloud media cleanup queues by Storage owner even while signed out and only drains for the matching user', () => {
  const parser = extractFunction(sync, 'function parseStorageReferenceOwner(');
  const enqueue = extractFunction(sync, 'function enqueuePendingStorageGc(');
  const cleanup = extractFunction(sync, 'async function cleanupRemovedMedia(');
  assert.match(parser, /knowledge-media/);
  assert.match(enqueue, /grouped\.set\(parsed\.ownerId/);
  assert.match(enqueue, /writePendingStorageGc\(Array\.from\(paths\), ownerId\)/);
  assert.match(cleanup, /enqueuePendingStorageGc\(parsed\.map/);
  assert.match(cleanup, /if \(!ownedByCurrentUser \|\| status\.mode !== 'linked'\)/);
});

test('signed-out cloud cleanup is durably queued under the Storage owner and becomes readable only for that owner', async () => {
  const start = sync.indexOf('function parseStorageReferenceOwner(');
  const end = sync.indexOf('function schedulePendingStorageGc(', start);
  assert.ok(start >= 0 && end > start);
  const queueSource = sync.slice(start, end);
  const cleanupSource = extractFunction(sync, 'async function cleanupRemovedMedia(');
  const stored = new Map();
  const context = {
    user: null,
    status: { mode: 'signed-out' },
    STORAGE_BUCKET: 'knowledge-media',
    PENDING_STORAGE_GC_PREFIX: 'pending-gc:',
    localGet: key => stored.get(key) ?? null,
    localSet: (key, value) => { stored.set(key, String(value)); return true; },
    setTimeout,
    console,
  };
  const vm = require('node:vm');
  vm.createContext(context);
  vm.runInContext(`${queueSource}\n${cleanupSource}\nglobalThis.runCleanup = cleanupRemovedMedia; globalThis.readQueue = readPendingStorageGc;`, context);
  const owner = '11111111-1111-4111-8111-111111111111';
  const reference = `supabase-storage://knowledge-media/${owner}/removed.pdf`;
  const result = await context.runCleanup([reference]);
  assert.equal(result.queued, true);
  assert.equal(result.pending, 1);
  assert.deepEqual(Array.from(stored.keys()), [`pending-gc:${owner}`]);
  assert.deepEqual(JSON.parse(stored.get(`pending-gc:${owner}`)), [`${owner}/removed.pdf`]);
  assert.deepEqual(Array.from(context.readQueue()), []);
  context.user = { id: owner };
  assert.deepEqual(Array.from(context.readQueue()), [`${owner}/removed.pdf`]);
  context.user = { id: '22222222-2222-4222-8222-222222222222' };
  assert.deepEqual(Array.from(context.readQueue()), []);
});
