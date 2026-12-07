const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const app = fs.readFileSync(require.resolve('../app.js'), 'utf8');
const helperStart = app.indexOf('const OFFLINE_ATTACHMENT_MAX_BYTES=');
const helperEnd = app.indexOf('\nfunction insertRichMediaFile(', helperStart);
assert.ok(helperStart >= 0 && helperEnd > helperStart, 'offline attachment safety helper must remain discoverable');
const helperSource = app.slice(helperStart, helperEnd);
const context = { Math, Number, String, JSON };
vm.createContext(context);
vm.runInContext(helperSource, context);
const check = context.getOfflineAttachmentSafetyError;

function base(overrides = {}) {
  return {
    fileSize: 128 * 1024,
    mime: 'application/pdf',
    fileName: 'test.pdf',
    kind: 'attachment',
    currentHtmlLength: 1000,
    workspaceJsonLength: 10000,
    previousContent: '',
    ...overrides,
  };
}

test('offline attachments can use the shared 50 MiB cap because their Blob is stored outside workspace JSON', () => {
  assert.equal(check(base({ fileSize: 50 * 1024 * 1024 })), '');
});

test('offline attachments above 50 MiB are rejected before IndexedDB writes', () => {
  const message = check(base({ fileSize: 50 * 1024 * 1024 + 1 }));
  assert.match(message, /50 MiB/);
});

test('offline attachment is rejected when projected note content would exceed the Schema limit', () => {
  const message = check(base({ fileSize: 128 * 1024, currentHtmlLength: 999000 }));
  assert.match(message, /正文预计超过/);
});

test('large existing workspace JSON no longer blocks an IndexedDB attachment', () => {
  assert.equal(check(base({ workspaceJsonLength: 100000000, previousContent: '' })), '');
});

test('the offline preflight is only applied without cloud Storage and persists Blob through IndexedDB', () => {
  const guard = app.indexOf('const safetyError=getOfflineAttachmentSafetyError');
  const cloudBranch = app.indexOf('if(syncStatus&&syncStatus.user&&syncApi&&typeof syncApi.uploadMediaFile===\'function\')', guard);
  const localPut = app.indexOf('window.EmbeddedMediaStore.put(file', cloudBranch);
  assert.ok(guard > 0 && cloudBranch > guard && localPut > cloudBranch);
  assert.match(app.slice(guard, cloudBranch), /if\(safetyError\)/);
  assert.doesNotMatch(app, /const reader=new FileReader\(\)/);
});
