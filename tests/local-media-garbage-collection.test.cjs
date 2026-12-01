const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const runtime = fs.readFileSync(path.join(root, 'file-runtime.js'), 'utf8');

test('deleting a card records local media candidates but keeps them during the undo window', () => {
  assert.match(app, /const localMediaBefore=collectLocalMediaIds\(undoBefore\)/);
  assert.match(app, /const localMediaAfter=collectLocalMediaIds\(state\)/);
  assert.match(app, /localMediaCandidates=Array\.from\(localMediaBefore\)\.filter\(id=>!localMediaAfter\.has\(id\)\)/);
  assert.match(app, /localMediaCandidates\s*\}/);
  assert.match(app, /removePendingUndoEntry\(id\);persistPendingDeleteUndos\(\);cleanupExpiredStorageMedia\(entry\)/);
});

test('local media cleanup waits until undo expiry and preserves media referenced by live state or another undo', () => {
  assert.match(app, /function collectProtectedLocalMediaIds\(excludeUndoId=null\)/);
  assert.match(app, /collectLocalMediaIds\(state\)/);
  assert.match(app, /pendingDeleteUndos\.forEach\(entry=>\{if\(entry\.id!==excludeUndoId\)collectLocalMediaIds\(entry\.patch,protectedIds\);\}\)/);
  assert.match(app, /document\.querySelectorAll\('\[data-rich-editor\]'\)/);
  assert.match(app, /const removable=ids\.filter\(id=>!protectedIds\.has\(id\)\)/);
  assert.match(app, /await window\.MediaService\.remove\(removable\)/);
});

test('editing a knowledge card reclaims removed local attachments only after a successful save', () => {
  const start = app.indexOf("if(type==='note-edit')");
  const end = app.indexOf("if(type==='record-edit')", start);
  const branch = app.slice(start, end);
  assert.match(branch, /const previousLocalMediaIds=collectLocalMediaIds\(previous\.content\)/);
  assert.ok(branch.indexOf('if(!save())') < branch.indexOf('cleanupUnreferencedLocalMedia'));
  assert.match(branch, /const removedLocalMediaIds=Array\.from\(previousLocalMediaIds\)\.filter\(id=>!currentLocalMediaIds\.has\(id\)\)/);
  assert.match(branch, /cleanupUnreferencedLocalMedia\(removedLocalMediaIds\)/);
});

test('pending undo restores validated local media candidate IDs across a page reload', () => {
  assert.match(app, /localMediaCandidates:Array\.isArray\(entry\.localMediaCandidates\)/);
  assert.match(app, /media-\[a-z0-9-\]\{8,80\}/);
  assert.match(runtime, /localMediaCandidates/);
});


test('cancelled undo snapshots are removed before garbage collection protects live references', () => {
  const start = app.indexOf('function clearPendingDeleteUndo(');
  const end = app.indexOf('function notifyEmbeddedSyncLocalSave()', start);
  const branch = app.slice(start, end);
  assert.ok(branch.indexOf('pendingDeleteUndos=[]') < branch.indexOf('cancelledEntries.forEach(cleanupExpiredStorageMedia)'));
});

test('local attachment deletion resolves its cached cloud reference and protects it during undo', () => {
  assert.match(app, /getCloudMediaReferenceForLocalId/);
  assert.match(app, /cloudReferencesForLocalMediaIds\(removable\)/);
  assert.match(app, /\.\.\.cloudReferencesForLocalMediaIds\(localMediaCandidates\)/);
  assert.match(app, /getPendingUndoMediaReferences:\(\)=>\{const refs=new Set\(pendingDeleteUndos/);
});


test('permanently collected local media forgets its cached cloud URI before remote cleanup', () => {
  const cleanup = app.slice(app.indexOf('async function cleanupUnreferencedLocalMedia'), app.indexOf('function cleanupExpiredStorageMedia'));
  assert.match(cleanup, /await window\.MediaService\.remove\(removable\)/);
  assert.match(cleanup, /forgetCloudMediaReferenceForLocalId\(id\)/);
  assert.ok(cleanup.indexOf('forgetCloudMediaReferenceForLocalId') < cleanup.indexOf('sync.cleanupRemovedMedia'));
});
