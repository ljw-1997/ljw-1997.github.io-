const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');
const views = read('views/page-renderers.mjs');
const controller = read('editor/rich-editor-controller.mjs');
const app = read('app.js');
const toolbarStart = views.indexOf('function renderRichNoteEditor(');
const toolbarEnd = views.indexOf('\nfunction renderKnowledgeBody', toolbarStart);
assert.notEqual(toolbarStart, -1, 'rich editor renderer must exist');
assert.notEqual(toolbarEnd, -1, 'rich editor renderer must have a boundary');
const toolbar = views.slice(toolbarStart, toolbarEnd);
const bindingStart = controller.indexOf('function bindRichEditorEvents(');
assert.notEqual(bindingStart, -1, 'rich editor delegated event binding must exist');
const bindings = controller.slice(bindingStart);
const submitStart = app.indexOf("document.addEventListener('submit'");
const submitEnd = app.indexOf("document.addEventListener('change'", submitStart);
const submitHandler = app.slice(submitStart, submitEnd);

test('every visible formatting command is wired to the delegated execCommand handler', () => {
  const commands = [
    'undo', 'redo', 'bold', 'italic', 'underline', 'strikeThrough',
    'superscript', 'subscript', 'removeFormat', 'justifyLeft',
    'justifyCenter', 'justifyRight', 'justifyFull', 'outdent', 'indent',
    'insertUnorderedList', 'insertOrderedList', 'insertHorizontalRule'
  ];
  for (const command of commands) {
    assert.ok(toolbar.includes(`'${command}'`) || toolbar.includes(`data-rich-command="${command}"`), `${command} button must be rendered`);
  }
  assert.match(bindings, /document\.execCommand\(button\.dataset\.richCommand/);
});

test('all select controls are connected to the selection-aware change handler', () => {
  for (const control of ['fontName', 'fontSize', 'formatBlock', 'foreColor', 'hiliteColor']) {
    assert.ok(toolbar.includes(`select('${control}'`) || toolbar.includes(`data-rich-select="${control}"`), `${control} selector must be rendered`);
  }
  assert.match(bindings, /restoreRichEditorSelection\(editor\)[\s\S]*?document\.execCommand\(command, false, value\)/);
  assert.match(bindings, /updateRichEditorHidden\(editor\);\s*rememberRichEditorSelection\(\);\s*syncRichEditorSoon\(editor\)/);
});

test('link, table, image and attachment insert controls all update the rich editor content', () => {
  assert.match(toolbar, /action\('插入链接','link'/);
  assert.match(toolbar, /action\('插入表格','table'/);
  assert.match(toolbar, /data-rich-insert="image"/);
  assert.match(toolbar, /data-rich-insert="file"/);
  assert.match(bindings, /replaceSelectionWithHtml\(editor, `<a href=/);
  assert.match(bindings, /replaceSelectionWithBlockHtml\(editor, html\)/);
  assert.match(views, /function replaceSelectionWithHtml\([\s\S]*?updateRichEditorHidden\(editor\)/);
  assert.match(views, /function replaceSelectionWithBlockHtml\([\s\S]*?updateRichEditorHidden\(editor\)/);
  assert.match(views, /function insertRichMediaFile\([\s\S]*?replaceSelectionWithHtml\(editor,richAttachmentHtml/);
  assert.match(app, /richEditorController\.bindRichEditorEvents\(\{/);
});

test('the form submit handler refreshes hidden rich content from the live editor before constructing FormData', () => {
  const refresh = submitHandler.indexOf('hidden.value=sanitizeKnowledgeHtml(editor.innerHTML)');
  const formData = submitHandler.indexOf('const fd=new FormData(form)', refresh);
  assert.ok(refresh >= 0, 'live editor content must be serialized at submit time');
  assert.ok(formData > refresh, 'FormData must be created after the live editor refresh');
});

test('table insertion splits block text so the table is saved as a sibling, not nested inside a heading or paragraph', () => {
  const start = views.indexOf('function replaceSelectionWithBlockHtml(');
  const end = views.indexOf('\nfunction closeMediaLightbox', start);
  const helper = views.slice(start, end);
  assert.match(helper, /beforeRange\.cloneContents\(\)/);
  assert.match(helper, /afterRange\.cloneContents\(\)/);
  assert.match(helper, /parent\.replaceChild\(replacement,container\)/);
  assert.match(bindings, /replaceSelectionWithBlockHtml\(editor, html\)/);
});
