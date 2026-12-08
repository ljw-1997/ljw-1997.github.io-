const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const app = fs.readFileSync(require.resolve('../app.js'), 'utf8');
const start = app.indexOf('function restorePendingDeleteUndo(){');
const end = app.indexOf('\nfunction undoLastDelete(', start);
assert.ok(start >= 0 && end > start, 'undo restore implementation must remain discoverable');
const restoreSource = app.slice(start, end);

function restoreFromSession(value) {
  const stored = new Map(value === null ? [] : [['embedded-lab-delete-undo-v2', value]]);
  const scheduled = [];
  const finalized = [];
  const context = {
    UNDO_STORAGE_KEY: 'embedded-lab-delete-undo-v2',
    LEGACY_UNDO_STORAGE_KEY: 'embedded-lab-delete-undo-v1',
    sessionStorage: {
      getItem(key) { return stored.get(key) ?? null; },
      setItem(key, next) { stored.set(key, next); },
      removeItem(key) { stored.delete(key); },
    },
    pendingDeleteUndos: [],
    scheduleUndoExpiry(entry) { scheduled.push(entry.id); },
    persistPendingDeleteUndos() {},
    refreshCrossTabMediaLease() {},
    collectUndoPatchMediaReferences: () => new Set(),
    cleanupExpiredStorageMedia(entry) { finalized.push(entry.id); },
    uid: prefix => `${prefix}-generated`,
    Date,
    JSON,
    Number,
    String,
    Array,
  };
  vm.createContext(context);
  vm.runInContext(restoreSource, context);
  return { restored: context.restorePendingDeleteUndo(), queue: context.pendingDeleteUndos, scheduled, finalized, stored };
}

test('unexpired undo entries survive same-tab reload and are re-scheduled', () => {
  const expiresAt = Date.now() + 8000;
  const saved = JSON.stringify([{ id: 'undo-note-1', type: 'note', label: '测试卡片', createdAt: Date.now(), expiresAt, patch: { changes: [] } }]);
  const result = restoreFromSession(saved);
  assert.equal(result.restored, true);
  assert.equal(result.queue.length, 1);
  assert.equal(result.queue[0].id, 'undo-note-1');
  assert.deepEqual(result.scheduled, ['undo-note-1']);
  assert.equal(result.stored.get('embedded-lab-delete-undo-v2'), saved);
});

test('expired undo entries are finalized and their attachment cleanup is resumed after reload', () => {
  const saved = JSON.stringify([{ id: 'undo-old', type: 'note', expiresAt: Date.now() - 1000, patch: { changes: [] }, mediaCandidates: ['supabase-storage://knowledge-media/11111111-1111-4111-8111-111111111111/old.pdf'] }]);
  const result = restoreFromSession(saved);
  assert.equal(result.restored, false);
  assert.equal(result.queue.length, 0);
  assert.deepEqual(result.scheduled, []);
  assert.deepEqual(result.finalized, ['undo-old']);
});


test('undo media reference collector returns an empty Set for patches without media references', () => {
  const helperStart = app.indexOf('function collectUndoPatchMediaReferences(');
  const helperEnd = app.indexOf('\nfunction collectKnowledgeNoteMediaReferences(', helperStart);
  assert.ok(helperStart >= 0 && helperEnd > helperStart, 'undo media reference collector must remain discoverable');
  const helperSource = app.slice(helperStart, helperEnd);
  const references = vm.runInNewContext(`${helperSource}\ncollectUndoPatchMediaReferences({ kind: 'object', changes: [] });`);
  assert.deepEqual(Array.from(references), []);
});
