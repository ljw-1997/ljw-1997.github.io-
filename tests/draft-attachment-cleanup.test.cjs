const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');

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

const cleanupDraft = extractFunction(app, 'async function cleanupAbandonedRichDraftMedia(');
const forgetDraftRefs = extractFunction(app, 'function forgetRichDraftMediaReferences(');
const cleanupEditor = extractFunction(app, 'function cleanupAbandonedRichDraftEditor(');
const collectDraftRefs = extractFunction(app, 'function collectRichDraftMediaReferences(');

function buildCleanupHarness({ current = [], registry = [], cleanupError = null, cloudApi = true } = {}) {
  const remote = 'supabase-storage://knowledge-media/11111111-1111-4111-8111-111111111111/draft.pdf';
  const local = 'zhixing-media://local-draft-attachment-0001';
  const shared = 'supabase-storage://knowledge-media/11111111-1111-4111-8111-111111111111/shared.pdf';
  let rows = registry.slice();
  const localCleanupCalls = [];
  const cloudCleanupCalls = [];
  const messages = [];
  const refs = new Set(current);
  const window = cloudApi ? { EmbeddedSync: { cleanupRemovedMedia: async (references, options) => {
    cloudCleanupCalls.push({ references, options });
    if (cleanupError) throw cleanupError;
    return { scheduledObjects: references.length };
  } } } : { EmbeddedSync: null };
  const factory = new Function(
    'currentAllMediaReferences', 'cleanupRemovedLocalMedia', 'window',
    'readRichDraftMediaRegistry', 'writeRichDraftMediaRegistry', 'uid', 'showToast', 'console',
    `${collectDraftRefs}; ${forgetDraftRefs}; ${cleanupDraft}; ${cleanupEditor}; return { cleanupAbandonedRichDraftMedia, cleanupAbandonedRichDraftEditor };`
  );
  const instance = factory(
    () => refs,
    async references => { localCleanupCalls.push(references.slice()); return { deletedObjects: references.length, skippedReferenced: 0 }; },
    window,
    () => rows,
    next => { rows = next; return true; },
    prefix => `${prefix}-test`,
    message => messages.push(message),
    { warn() {} }
  );
  return { ...instance, remote, local, shared, localCleanupCalls, cloudCleanupCalls, messages, get registry() { return rows; }, refs };
}

test('draft upload references are registered immediately after successful editor insertion', () => {
  const insert = extractFunction(app, 'function insertRichMediaFile(');
  assert.match(insert, /registerRichDraftMedia\(editor,mediaRef\)/);
  assert.match(app, /function registerRichDraftMedia\(editor,reference\)/);
  assert.match(app, /RICH_DRAFT_MEDIA_STORAGE_KEY/);
  assert.match(app, /RICH_DRAFT_SESSION_STORAGE_KEY/);
});

test('cancelling a draft removes IndexedDB cache and queues cloud object for delayed GC', async () => {
  const harness = buildCleanupHarness({ registry: [
    { reference: 'supabase-storage://knowledge-media/11111111-1111-4111-8111-111111111111/draft.pdf', sessionId: 'session-1', createdAt: 1, updatedAt: 1 },
    { reference: 'zhixing-media://local-draft-attachment-0001', sessionId: 'session-1', createdAt: 1, updatedAt: 1 }
  ] });
  const result = await harness.cleanupAbandonedRichDraftMedia([harness.remote, harness.local]);
  assert.deepEqual(harness.localCleanupCalls, [[harness.remote, harness.local]], 'cloud-backed drafts must also release the IndexedDB Blob cache');
  assert.deepEqual(harness.cloudCleanupCalls[0].references, [harness.remote]);
  assert.equal(harness.cloudCleanupCalls[0].options.restorePayload.mode, 'blocked');
  assert.equal(result.deletedObjects, 2);
  assert.equal(result.scheduledObjects, 1);
  assert.deepEqual(harness.registry, []);
});

test('draft cleanup preserves references still used by the workspace', async () => {
  const harness = buildCleanupHarness({ current: ['supabase-storage://knowledge-media/11111111-1111-4111-8111-111111111111/shared.pdf'] });
  const result = await harness.cleanupAbandonedRichDraftMedia([harness.remote, harness.shared]);
  assert.deepEqual(harness.localCleanupCalls, [[harness.remote]]);
  assert.deepEqual(harness.cloudCleanupCalls[0].references, [harness.remote]);
  assert.equal(result.scheduledObjects, 1);
});

test('draft registry remains available when remote GC scheduling fails so cleanup can retry', async () => {
  const registry = [{ reference: 'supabase-storage://knowledge-media/11111111-1111-4111-8111-111111111111/draft.pdf', sessionId: 'session-1', createdAt: 1, updatedAt: 1 }];
  const harness = buildCleanupHarness({ registry, cleanupError: new Error('network unavailable') });
  await assert.rejects(harness.cleanupAbandonedRichDraftMedia([harness.remote]), /network unavailable/);
  assert.equal(harness.registry.length, 1);
});

test('draft registry remains available when cloud cleanup capability is unavailable', async () => {
  const registry = [{ reference: 'supabase-storage://knowledge-media/11111111-1111-4111-8111-111111111111/draft.pdf', sessionId: 'session-1', createdAt: 1, updatedAt: 1 }];
  const harness = buildCleanupHarness({ registry, cloudApi: false });
  await assert.rejects(harness.cleanupAbandonedRichDraftMedia([harness.remote]), /云端草稿附件回收功能尚未加载/);
  assert.equal(harness.registry.length, 1);
});

test('editor cancellation uses only references registered to that editor', async () => {
  const harness = buildCleanupHarness();
  const editor = { _zhixingDraftMediaReferences: new Set([harness.remote]) };
  const result = await harness.cleanupAbandonedRichDraftEditor(editor);
  assert.equal(result.scheduledObjects, 1);
  assert.deepEqual(harness.cloudCleanupCalls[0].references, [harness.remote]);
});

test('explicit close, return-to-reading, navigation, Escape, and stale-session startup all trigger draft cleanup', () => {
  assert.ok(app.includes("if(a==='close-modal'){const draftEditor=document.querySelector('#modal-root [data-rich-editor]')"));
  assert.ok(app.includes("if(a==='view-note'){const draftEditor=document.querySelector('#modal-root [data-rich-editor]')"));
  assert.ok(app.includes('function navigate(page){') && app.includes('cleanupAbandonedRichDraftEditor(draftEditor)'));
  assert.ok(app.includes("e.key==='Escape'&&ui.modal){if(hasPendingRichUpload") && app.includes('cleanupAbandonedRichDraftEditor(draftEditor)'));
  assert.ok(app.includes('await cleanupStaleRichDraftMediaOnStartup()'));
});

test('navigation and modal close are blocked while a rich attachment upload is still pending', () => {
  assert.match(app, /hasPendingRichUpload\(document\.querySelector\('#modal-root'\)\|\|document\)&&\['close-modal','view-note','navigate'\]/);
});

test('discarded editor DOM references do not block orphan cleanup but committed workspace references still do', async () => {
  const remote = 'supabase-storage://knowledge-media/11111111-1111-4111-8111-111111111111/editor-only.pdf';
  const editor = { _zhixingDraftMediaReferences: new Set([remote]) };
  const registry = [{ reference: remote, sessionId: 'session-1', createdAt: 1, updatedAt: 1 }];
  let currentReferenceArgument;
  let localCleanupEditorArgument;
  const cloudCalls = [];
  const window = { EmbeddedSync: { cleanupRemovedMedia: async references => {
    cloudCalls.push(references.slice());
    return { scheduledObjects: references.length };
  } } };
  const factory = new Function(
    'currentAllMediaReferences', 'cleanupRemovedLocalMedia', 'window',
    'readRichDraftMediaRegistry', 'writeRichDraftMediaRegistry', 'uid', 'showToast', 'console',
    `${collectDraftRefs}; ${forgetDraftRefs}; ${cleanupDraft}; ${cleanupEditor}; return { cleanupAbandonedRichDraftEditor };`
  );
  let rows = registry.slice();
  const instance = factory(
    excludedEditor => {
      currentReferenceArgument = excludedEditor;
      // This reference only exists in the editor being discarded; it is not in
      // the committed workspace or any other active editor.
      return excludedEditor === editor ? new Set() : new Set([remote]);
    },
    async (references, excludedEditor) => {
      localCleanupEditorArgument = excludedEditor;
      return { deletedObjects: references.length, skippedReferenced: 0 };
    },
    window,
    () => rows,
    next => { rows = next; return true; },
    prefix => `${prefix}-test`,
    () => {},
    { warn() {} }
  );

  const result = await instance.cleanupAbandonedRichDraftEditor(editor);
  assert.equal(currentReferenceArgument, editor, 'reference scan must exclude the editor being discarded');
  assert.equal(localCleanupEditorArgument, editor, 'IndexedDB cleanup must use the same exclusion boundary');
  assert.deepEqual(cloudCalls, [[remote]], 'cloud draft object should be scheduled for delayed GC');
  assert.equal(result.scheduledObjects, 1);
  assert.deepEqual(rows, []);
});
