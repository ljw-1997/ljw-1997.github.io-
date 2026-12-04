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
const extractFragmentsStub = (html, references) => (references || []).filter(reference => String(html).includes(reference)).map(reference => ({ reference, html: `<img src=\"${reference}\">` }));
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
  assert.match(noteEdit, /cleanupRemovedKnowledgeMedia\(previous\.content,note\.content,note\.id,note\.updatedAt\)/);
  assert.ok(noteEdit.indexOf('if(!save())') < noteEdit.indexOf('cleanupRemovedKnowledgeMedia('));
  assert.ok(noteEdit.indexOf("renderApp();cleanupAbandonedRichDraftEditor(editor)") > noteEdit.indexOf("ui.noteMode='view'"));
  assert.ok(noteEdit.indexOf('cleanupRemovedKnowledgeMedia(previous.content,note.content,note.id,note.updatedAt)') > noteEdit.indexOf('renderApp()'));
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
  const window = { EmbeddedSync: { cleanupRemovedMedia: async (list, options) => { calls.push({ list, options }); return { scheduledObjects: 1 }; } } };
  const cleanupLocal = async list => { localCalls.push(list); return { deletedObjects: 1 }; };
  const showToast = message => messages.push(message);
  const console = { warn() {} };
  const factory = new Function('collectAllWorkspaceMediaReferences', 'cleanupRemovedLocalMedia', 'stripWorkspaceMediaElements', 'sanitizeKnowledgeHtml', 'extractWorkspaceMediaFragments', 'window', 'showToast', 'console', 'uid', `${cleanupHelper}; return cleanupRemovedKnowledgeMedia;`);
  const strip = (value, references) => value === 'old' && references.some(ref => ref.startsWith('zhixing-media://')) ? 'old-with-cloud' : value === 'old-with-cloud' && references.some(ref => ref.includes('/old.pdf')) ? 'new' : value;
  const cleanup = factory(collect, cleanupLocal, strip, value => value, extractFragmentsStub, window, showToast, console, prefix => `${prefix}-test`);
  const result = await cleanup('old', 'new', 'note-1', '2026-12-04T00:00:00.000Z');
  assert.deepEqual(calls[0].list, [[...refs.get('old')][0]]);
  assert.deepEqual(localCalls, [[[...refs.get('old')][0], [...refs.get('old')][2]]]);
  assert.equal(result.deletedObjects, 1);
  assert.equal(result.scheduledObjects, 1);
  assert.deepEqual(messages, ['已释放 1 个本地附件缓存。', '已将 1 个云端附件加入 24 小时延迟回收队列。']);
});

test('restoration payload preserves only cloud attachment markup and excludes removed local-only blobs', async () => {
  const cloud = 'supabase-storage://knowledge-media/11111111-1111-4111-8111-111111111111/cloud.pdf';
  const local = 'zhixing-media://local-attachment-0001';
  const calls = [];
  const previous = `<p>开头 <a class=\"rich-attachment\" href=\"${cloud}\" download=\"cloud.pdf\">cloud</a> <a class=\"rich-attachment\" href=\"${local}\" download=\"local.pdf\">local</a> 结尾</p>`;
  const after = '<p>开头 结尾</p>';
  const collect = value => value === previous ? new Set([cloud, local]) : new Set();
  const strip = (html, refs) => refs.reduce((value, ref) => value.replace(ref === cloud ? ` <a class=\"rich-attachment\" href=\"${cloud}\" download=\"cloud.pdf\">cloud</a>` : ` <a class=\"rich-attachment\" href=\"${local}\" download=\"local.pdf\">local</a>`, ''), html);
  const factory = new Function('collectAllWorkspaceMediaReferences', 'cleanupRemovedLocalMedia', 'stripWorkspaceMediaElements', 'sanitizeKnowledgeHtml', 'extractWorkspaceMediaFragments', 'window', 'showToast', 'console', 'uid', `${cleanupHelper}; return cleanupRemovedKnowledgeMedia;`);
  const cleanup = factory(collect, async () => ({ deletedObjects: 0 }), strip, value => value, extractFragmentsStub, { EmbeddedSync: { cleanupRemovedMedia: async (list, options) => { calls.push({ list, options }); return { scheduledObjects: 1 }; } } }, () => {}, { warn() {} }, prefix => `${prefix}-test`);
  await cleanup(previous, after, 'note-1', '2026-12-04T00:00:00.000Z');
  assert.equal(calls.length, 1);
  const payload = calls[0].options.restorePayload;
  assert.equal(payload.mode, 'replace-note-content');
  assert.equal(payload.carrierId, 'note-1');
  assert.equal(payload.afterUpdatedAt, '2026-12-04T00:00:00.000Z');
  assert.ok(payload.beforeContent.includes(cloud));
  assert.ok(!payload.beforeContent.includes(local), 'local IndexedDB media must not be resurrected after its Blob is reclaimed');
  assert.equal(strip(payload.beforeContent, [cloud]), after);
});

test('restoration metadata remains available when the same save also changed unrelated note text', async () => {
  const cloud = 'supabase-storage://knowledge-media/11111111-1111-4111-8111-111111111111/cloud.pdf';
  const previous = `<p>原文 <img src=\"${cloud}\"></p>`;
  const next = '<p>改写后的正文</p>';
  const calls = [];
  const refs = value => value === previous ? new Set([cloud]) : new Set();
  const strip = (html, list) => list.reduce((value, ref) => value.replace(`<img src=\"${ref}\">`, ''), html);
  const factory = new Function('collectAllWorkspaceMediaReferences', 'cleanupRemovedLocalMedia', 'stripWorkspaceMediaElements', 'sanitizeKnowledgeHtml', 'extractWorkspaceMediaFragments', 'window', 'showToast', 'console', 'uid', `${cleanupHelper}; return cleanupRemovedKnowledgeMedia;`);
  const cleanup = factory(refs, async () => ({ deletedObjects: 0 }), strip, value => value, extractFragmentsStub, { EmbeddedSync: { cleanupRemovedMedia: async (list, options) => { calls.push(options.restorePayload); return { scheduledObjects: 1 }; } } }, () => {}, { warn() {} }, prefix => `${prefix}-test`);
  await cleanup(previous, next, 'note-1', '2026-12-04T00:00:00.000Z');
  assert.equal(calls[0].mode, 'replace-note-content');
  assert.equal(calls[0].carrierId, 'note-1');
  assert.equal(calls[0].afterContent, next);
  assert.equal(calls[0].afterUpdatedAt, '2026-12-04T00:00:00.000Z');
  assert.deepEqual(calls[0].removedReferences, [cloud]);
  assert.ok(calls[0].restoreFragments.some(fragment => fragment.reference === cloud));
});

test('no cleanup is requested when a card retains all of its attachment references', async () => {
  let calls = 0;
  const shared = new Set(['supabase-storage://knowledge-media/11111111-1111-4111-8111-111111111111/shared.pdf']);
  const factory = new Function('collectAllWorkspaceMediaReferences', 'cleanupRemovedLocalMedia', 'stripWorkspaceMediaElements', 'sanitizeKnowledgeHtml', 'extractWorkspaceMediaFragments', 'window', 'showToast', 'console', 'uid', `${cleanupHelper}; return cleanupRemovedKnowledgeMedia;`);
  const cleanup = factory(() => shared, async () => ({ deletedObjects: 0 }), value => value, value => value, extractFragmentsStub, { EmbeddedSync: { cleanupRemovedMedia: async () => { calls++; } } }, () => {}, { warn() {} }, prefix => `${prefix}-test`);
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
