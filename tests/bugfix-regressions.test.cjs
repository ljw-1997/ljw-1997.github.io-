const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const styles = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');

test('formatBlock snapshots computed font sizes and pins only text runs whose rendered size changes', () => {
  assert.match(app, /function executeRichFormatBlockPreservingFontSizes\(editor,value\)/);
  assert.match(app, /richFontSizeSnapshot/);
  assert.match(app, /richComputed\(textNode\).*?fontSize/);
  assert.match(app, /Math\.abs\(nextSize-fontSize\)<0\.05/);
  assert.match(app, /marker\.classList\.add\('rich-font-size-fixed'\)/);
  assert.match(app, /executeRichFormatBlockPreservingFontSizes\(editor,value\)/);
  assert.match(app, /'rich-font-size-fixed','rich-script-size-fixed'/);
});

test('undo toast exposes an immediate irreversible delete while retaining the normal undo window', () => {
  assert.match(app, /data-action="delete-now"/);
  assert.match(app, /function expireUndoEntry\(id,force=false\)/);
  assert.match(app, /if\(!force&&remaining>0\)/);
  assert.match(app, /expireUndoEntry\(finalize\.dataset\.undoId\|\|null,true\)/);
  assert.match(app, /data-action="undo-delete"/);
  assert.match(styles, /\.toast-undo-delete-action/);
  assert.match(styles, /prefers-reduced-motion:reduce\)\{html\{scroll-behavior:auto\}\.resource-card,\.note-card,\.toast-undo-action,\.toast-undo-delete-action/);
});

test('draft media is tracked per editor and only cleaned after the editor is detached', () => {
  assert.match(app, /function getRichEditorMediaSession\(wrap\)/);
  assert.match(app, /function captureRichEditorMediaSessions\(\)/);
  assert.match(app, /function finalizeRichEditorMediaSessions\(sessions\)/);
  assert.match(app, /if\(!session\|\|!session\.closed\|\|!session\.detached/);
  assert.match(app, /cleanupRemovedLocalMedia\(localReferences,\{forceIfUnreferenced:true\}\)/);
  assert.match(app, /syncApi\.cleanupRemovedMedia\(storageReferences\)/);
  assert.match(app, /if\(!editor\.isConnected\)\{session\.cleanupScheduled=false;session\.detached=true;cleanupRichEditorMediaSession\(session\);return;\}/);
  assert.match(app, /function registerRichEditorUploadedMedia\(wrap,reference\)/);

  const uploadStart = app.indexOf('syncApi.uploadMediaFile(file,mime,{onProgress:');
  const registration = app.indexOf('registerRichEditorUploadedMedia(wrap,storageRef)', uploadStart);
  const insertion = app.indexOf('insertReference(storageRef', uploadStart);
  assert.ok(uploadStart >= 0 && registration > uploadStart && insertion > registration,
    'Storage reference must be registered before inserting it into the editor');

  assert.match(app, /session\?\.uploadedRefs\?\.forEach\(reference=>refs\.add\(reference\)\)/);
});

test('V21.2.10 cache-busts updated assets and retains the personal ledger module', () => {
  assert.match(app, /ZHIXING_APP_VERSION='21\.2\.10'/);
  assert.match(html, /styles\.css\?v=21\.2\.10/);
  assert.match(html, /app\.js\?v=21\.2\.10/);
  assert.match(html, /media-store\.js\?v=21\.2\.10/);
  assert.match(html, /backup-archive\.js\?v=21\.2\.10/);
  assert.match(readme, /V21\.2\.10/);
  assert.match(html, /data-page="ledger"[\s\S]*?记账/);
  assert.match(app, /function renderLedger\(\)/);
  assert.match(app, /ledgerTransactions/);
  assert.match(app, /amountCents/);
});
