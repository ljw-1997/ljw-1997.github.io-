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

const cleanupHelper = extractFunction(app, 'async function cleanupRemovedKnowledgeMedia(');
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
  assert.match(noteEdit, /Promise\.resolve\(cleanupRemovedKnowledgeMedia\(previous\.content,note\.content,note\.id,note\.updatedAt\)\)\.catch/);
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

test('media cleanup promotes local-only attachments and publishes a shared restore payload for other devices', async () => {
  const cloud = 'supabase-storage://knowledge-media/11111111-1111-4111-8111-111111111111/cloud.pdf';
  const shared = 'supabase-storage://knowledge-media/11111111-1111-4111-8111-111111111111/shared.png';
  const local = 'zhixing-media://local-attachment-0001';
  const promoted = 'supabase-storage://knowledge-media/11111111-1111-4111-8111-111111111111/promoted.png';
  const previous = '<p>旧正文 ' + cloud + ' ' + shared + ' ' + local + '</p>';
  const after = '<p>保留 ' + shared + '</p>';
  const refs = new Map([[previous, new Set([cloud, shared, local])], [after, new Set([shared])]]);
  const calls = [];
  const localCalls = [];
  const stored = [];
  const removedPayloads = [];
  const messages = [];
  const collect = value => refs.get(value) || new Set();
  const api = {
    getStatus: () => ({ user: { id: '11111111-1111-4111-8111-111111111111' } }),
    promoteLocalMediaForRecovery: async list => {
      assert.deepEqual(list, [local]);
      return { promoted: [{ sourceReference: local, reference: promoted }], failed: [] };
    },
    cleanupRemovedMedia: async (list, options) => {
      calls.push({ list, options });
      return { scheduledObjects: list.length, durableObjects: list.length };
    }
  };
  const store = {
    getByReference: async reference => reference === local ? { id: 'local-attachment-0001', blob: new Blob(['x']) } : null,
    setRecoveryPayload: async (id, payload) => { stored.push({ id, payload }); return true; },
    removeRecoveryPayload: async id => { removedPayloads.push(id); return true; }
  };
  const strip = (html, references) => references.reduce((value, reference) => value.replace(reference, ''), html);
  const factory = new Function('collectAllWorkspaceMediaReferences', 'cleanupRemovedLocalMedia', 'stripWorkspaceMediaElements', 'sanitizeKnowledgeHtml', 'extractWorkspaceMediaFragments', 'window', 'showToast', 'console', 'uid', `${cleanupHelper}; return cleanupRemovedKnowledgeMedia;`);
  const cleanup = factory(collect, async list => { localCalls.push(list); return { deletedObjects: list.length }; }, strip, value => value,
    extractFragmentsStub, { EmbeddedSync: api, ZhixingMediaStore: store }, message => messages.push(message), { warn() {} }, prefix => prefix + '-test');
  const result = await cleanup(previous, after, 'note-1', '2026-12-04T00:00:00.000Z');
  assert.equal(stored.length, 1, 'a durable local manifest protects blobs before the cloud operation starts');
  assert.deepEqual(calls[0].list, [cloud, promoted]);
  const payload = calls[0].options.restorePayload;
  assert.equal(payload.carrierId, 'note-1');
  assert.ok(payload.beforeContent.includes(cloud));
  assert.ok(payload.beforeContent.includes(promoted));
  assert.ok(!payload.beforeContent.includes(local));
  assert.deepEqual(payload.removedReferences, [cloud, promoted]);
  assert.deepEqual(localCalls, [[local]], 'local Blob is reclaimed only after shared queue persistence succeeds');
  assert.deepEqual(removedPayloads, [stored[0].id], 'local pending manifest is retired only after durable queue write');
  assert.equal(result.durableObjects, 2);
});

test('signed-out local deletion keeps a durable IndexedDB recovery manifest and never discards the source Blob', async () => {
  const local = 'zhixing-media://local-attachment-0001';
  const previous = '<p><img src="' + local + '"></p>';
  const next = '<p></p>';
  const stored = [];
  let cleanupCalls = 0;
  let localCleanupCalls = 0;
  const store = {
    getByReference: async () => ({ id: 'local-attachment-0001', blob: new Blob(['x']) }),
    setRecoveryPayload: async (id, payload) => { stored.push({ id, payload }); },
    removeRecoveryPayload: async () => { throw new Error('must remain pending while signed out'); }
  };
  const collect = value => value === previous ? new Set([local]) : new Set();
  const factory = new Function('collectAllWorkspaceMediaReferences', 'cleanupRemovedLocalMedia', 'stripWorkspaceMediaElements', 'sanitizeKnowledgeHtml', 'extractWorkspaceMediaFragments', 'window', 'showToast', 'console', 'uid', `${cleanupHelper}; return cleanupRemovedKnowledgeMedia;`);
  const cleanup = factory(collect, async () => { localCleanupCalls++; return { deletedObjects: 1 }; }, value => value, value => value,
    extractFragmentsStub, { EmbeddedSync: { getStatus: () => ({ user: null }), cleanupRemovedMedia: async () => { cleanupCalls++; } }, ZhixingMediaStore: store }, () => {}, { warn() {} }, prefix => prefix + '-offline');
  const result = await cleanup(previous, next, 'note-1', '2026-12-04T00:00:00.000Z');
  assert.equal(cleanupCalls, 0);
  assert.equal(localCleanupCalls, 0);
  assert.equal(stored.length, 2, 'manifest is written before upload and then narrowed to failed refs');
  assert.deepEqual(stored.at(-1).payload.localReferences, [local]);
  assert.equal(stored.at(-1).payload.mode, 'pending-local-note-recovery');
  assert.equal(result.skippedReferenced, 1);
});

test('cloud queue failure leaves local recovery manifest and does not prune promoted source media', async () => {
  const local = 'zhixing-media://local-attachment-0001';
  const promoted = 'supabase-storage://knowledge-media/11111111-1111-4111-8111-111111111111/promoted.png';
  const previous = '<p><img src="' + local + '"></p>';
  const next = '<p></p>';
  const stored = [];
  let localCleanupCalls = 0;
  const store = {
    getByReference: async () => ({ id: 'local-attachment-0001', blob: new Blob(['x']) }),
    setRecoveryPayload: async (id, payload) => { stored.push({ id, payload }); },
    removeRecoveryPayload: async () => { throw new Error('should not be removed'); }
  };
  const collect = value => value === previous ? new Set([local]) : new Set();
  const factory = new Function('collectAllWorkspaceMediaReferences', 'cleanupRemovedLocalMedia', 'stripWorkspaceMediaElements', 'sanitizeKnowledgeHtml', 'extractWorkspaceMediaFragments', 'window', 'showToast', 'console', 'uid', `${cleanupHelper}; return cleanupRemovedKnowledgeMedia;`);
  const cleanup = factory(collect, async () => { localCleanupCalls++; return { deletedObjects: 1 }; }, value => value, value => value,
    extractFragmentsStub, { EmbeddedSync: {
      getStatus: () => ({ user: { id: '11111111-1111-4111-8111-111111111111' } }),
      promoteLocalMediaForRecovery: async () => ({ promoted: [{ sourceReference: local, reference: promoted }], failed: [] }),
      cleanupRemovedMedia: async () => { throw new Error('database unavailable'); }
    }, ZhixingMediaStore: store }, () => {}, { warn() {} }, prefix => prefix + '-test');
  await assert.rejects(cleanup(previous, next, 'note-1', '2026-12-04T00:00:00.000Z'), /database unavailable/);
  assert.equal(stored.length, 1);
  assert.deepEqual(stored[0].payload.localReferences, [local]);
  assert.equal(localCleanupCalls, 0);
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

test('a later authenticated session promotes an offline local recovery manifest into the shared queue', async () => {
  const local = 'zhixing-media://local-attachment-0001';
  const remote = 'supabase-storage://knowledge-media/11111111-1111-4111-8111-111111111111/recovered.png';
  const entry = {
    id: 'pending-1', payload: {
      version: 1, mode: 'pending-local-note-recovery', carrierId: 'note-1',
      beforeContent: '<p><img src="' + local + '"></p>', afterContent: '<p></p>',
      afterUpdatedAt: '2026-12-04T00:00:00.000Z', localReferences: [local],
      restoreFragments: [{ reference: local, html: '<img src="' + local + '">' }], restoreGroupId: 'offline-group'
    }
  };
  let removed = [];
  let queued = null;
  const store = {
    listRecoveryPayloads: async () => [entry],
    removeRecoveryPayload: async id => { removed.push(id); }
  };
  const replace = (html, mapping) => Object.entries(mapping).reduce((value, pair) => value.split(pair[0]).join(pair[1]), String(html || ''));
  const fn = extractFunction(sync, 'async function processPendingLocalMediaRecovery(');
  const run = new Function('mediaRecoveryInFlight', 'client', 'user', 'window', 'promoteLocalMediaForRecovery', 'replaceMediaReferencesInHtml', 'cleanupRemovedMedia', 'toast', 'console',
    fn + '; return processPendingLocalMediaRecovery;')(
      false, {}, { id: '11111111-1111-4111-8111-111111111111' }, { ZhixingMediaStore: store },
      async references => ({ promoted: [{ sourceReference: references[0], reference: remote }], failed: [] }),
      replace,
      async (references, options) => { queued = { references, options }; return { durableObjects: references.length }; },
      () => {}, { warn() {} }
    );
  const result = await run();
  assert.equal(result.recoveredGroups, 1);
  assert.deepEqual(removed, ['pending-1']);
  assert.deepEqual(queued.references, [remote]);
  assert.ok(queued.options.restorePayload.beforeContent.includes(remote));
  assert.ok(!queued.options.restorePayload.beforeContent.includes(local));
  assert.equal(queued.options.restorePayload.carrierId, 'note-1');
  assert.deepEqual(queued.options.restorePayload.removedReferences, [remote]);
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
