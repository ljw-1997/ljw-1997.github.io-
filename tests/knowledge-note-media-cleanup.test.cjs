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
  const cleanupMediaReferences = async list => { calls.push(list); return { deletedObjects: 1, skippedReferenced: 0 }; };
  const showToast = message => messages.push(message);
  const console = { warn() {} };
  const factory = new Function('collectWorkspaceMediaReferences', 'cleanupMediaReferences', 'showToast', 'console', `${cleanupHelper}; return cleanupRemovedKnowledgeMedia;`);
  const cleanup = factory(collect, cleanupMediaReferences, showToast, console);
  const result = await cleanup('old', 'new');
  const removed = [...refs.get('old')].filter(reference => !refs.get('new').has(reference));
  assert.deepEqual(calls, [removed]);
  assert.equal(result.deletedObjects, 1);
  assert.deepEqual(messages, ['已释放 1 个不再使用的附件。']);
});

test('no cleanup is requested when a card retains all of its attachment references', async () => {
  let calls = 0;
  const shared = new Set(['supabase-storage://knowledge-media/11111111-1111-4111-8111-111111111111/shared.pdf']);
  const factory = new Function('collectWorkspaceMediaReferences', 'cleanupMediaReferences', 'showToast', 'console', `${cleanupHelper}; return cleanupRemovedKnowledgeMedia;`);
  const cleanup = factory(() => shared, async () => { calls++; }, () => {}, { warn() {} });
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

test('Storage object deletion still rechecks all current workspace and active-editor references', () => {
  const cleanup = extractFunction(sync, 'async function cleanupRemovedMedia(');
  assert.match(cleanup, /getStorageCleanupContext\(\)/);
  assert.match(cleanup, /candidates\.filter\(path => !referencedPaths\.has\(path\)\)/);
  assert.match(cleanup, /removeOwnedStoragePaths\(safePaths\)/);
});
