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

test('offline attachment at the conservative 256 KiB boundary passes preflight in a small workspace', () => {
  assert.equal(check(base({ fileSize: 256 * 1024 })), '');
});

test('offline attachment above 256 KiB is rejected before FileReader allocation', () => {
  const message = check(base({ fileSize: 256 * 1024 + 1 }));
  assert.match(message, /256 KiB/);
});

test('offline attachment is rejected when projected note content would exceed the Schema limit', () => {
  const message = check(base({ fileSize: 128 * 1024, currentHtmlLength: 900000 }));
  assert.match(message, /正文预计超过/);
});

test('offline attachment is rejected when the projected workspace exceeds the conservative storage budget', () => {
  const message = check(base({ workspaceJsonLength: 1400000, previousContent: '' }));
  assert.match(message, /localStorage 配额/);
});

test('the offline preflight is only applied when cloud Storage upload is unavailable', () => {
  const guard = app.indexOf('const safetyError=getOfflineAttachmentSafetyError');
  const cloudBranch = app.indexOf('if(syncStatus&&syncStatus.user&&syncApi&&typeof syncApi.uploadMediaFile===\'function\')', guard);
  const reader = app.indexOf('new FileReader()', guard);
  assert.ok(guard > 0 && cloudBranch > guard && reader > cloudBranch);
  assert.match(app.slice(guard, cloudBranch), /if\(safetyError\)/);
});
