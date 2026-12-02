const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const toolbarStart = app.indexOf('function renderRichNoteEditor(');
const toolbarEnd = app.indexOf('\nfunction renderKnowledgeBody', toolbarStart);
assert.notEqual(toolbarStart, -1, 'rich editor renderer must exist');
assert.notEqual(toolbarEnd, -1, 'rich editor renderer must have a boundary');
const toolbar = app.slice(toolbarStart, toolbarEnd);
const clickStart = app.indexOf("document.addEventListener('click',function(e){const action=e.target.closest('[data-rich-action]')");
const changeStart = app.indexOf("document.addEventListener('change',function(e){\n const select=e.target.closest('[data-rich-select]')", clickStart);
const clickHandler = app.slice(clickStart, changeStart);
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
  assert.match(clickHandler, /document\.execCommand\(btn\.dataset\.richCommand/);
});

test('all select controls are connected to the selection-aware change handler', () => {
  for (const control of ['fontName', 'fontSize', 'formatBlock', 'foreColor', 'hiliteColor']) {
    assert.ok(toolbar.includes(`select('${control}'`) || toolbar.includes(`data-rich-select="${control}"`), `${control} selector must be rendered`);
  }
  assert.match(app, /restoreRichEditorSelection\(editor\);[\s\S]*?document\.execCommand\(cmd,false,value\)/);
  assert.match(app, /updateRichEditorHidden\(editor\);rememberRichEditorSelection\(\);syncRichEditorSoon\(editor\)/);
});

test('link, table, image and attachment insert controls all update the rich editor content', () => {
  assert.match(toolbar, /action\('插入链接','link'/);
  assert.match(toolbar, /action\('插入表格','table'/);
  assert.match(toolbar, /data-rich-insert="image"/);
  assert.match(toolbar, /data-rich-insert="file"/);
  assert.match(clickHandler, /replaceSelectionWithHtml\(editor,`<a href=/);
  assert.match(clickHandler, /replaceSelectionWithBlockHtml\(editor,html\)/);
  assert.match(app, /function replaceSelectionWithHtml\([\s\S]*?updateRichEditorHidden\(editor\)/);
  assert.match(app, /function replaceSelectionWithBlockHtml\([\s\S]*?updateRichEditorHidden\(editor\)/);
  assert.match(app, /function insertRichMediaFile\([\s\S]*?replaceSelectionWithHtml\(editor,richAttachmentHtml/);
});

test('the form submit handler refreshes hidden rich content from the live editor before constructing FormData', () => {
  const refresh = submitHandler.indexOf('hidden.value=sanitizeKnowledgeHtml(editor.innerHTML)');
  const formData = submitHandler.indexOf('const fd=new FormData(form)', refresh);
  assert.ok(refresh >= 0, 'live editor content must be serialized at submit time');
  assert.ok(formData > refresh, 'FormData must be created after the live editor refresh');
});

test('table insertion splits block text so the table is saved as a sibling, not nested inside a heading or paragraph', () => {
  const start = app.indexOf('function replaceSelectionWithBlockHtml(');
  const end = app.indexOf('\nfunction closeMediaLightbox', start);
  const helper = app.slice(start, end);
  assert.match(helper, /beforeRange\.cloneContents\(\)/);
  assert.match(helper, /afterRange\.cloneContents\(\)/);
  assert.match(helper, /parent\.replaceChild\(replacement,container\)/);
  assert.match(clickHandler, /replaceSelectionWithBlockHtml\(editor,html\)/);
});
