const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const app = require('./helpers/runtime-source.cjs').readApplicationSource();
const editorController = fs.readFileSync(path.join(__dirname, '..', 'editor/rich-editor-controller.mjs'), 'utf8');
const sanitizerStart = app.indexOf('function sanitizeKnowledgeHtml(');
const sanitizerEnd = app.indexOf('\nfunction knowledgeEditorHtml', sanitizerStart);
assert.notEqual(sanitizerStart, -1, 'rich HTML sanitizer must exist');
assert.notEqual(sanitizerEnd, -1, 'rich HTML sanitizer must have a boundary');
const sanitizer = app.slice(sanitizerStart, sanitizerEnd);
const toolbarChangeStart = editorController.indexOf("on(document, 'change', event => {", editorController.indexOf('function bindRichEditorEvents('));
const toolbarChangeEnd = editorController.indexOf('let pointerResize = null;', toolbarChangeStart);
assert.notEqual(toolbarChangeStart, -1, 'rich select handler must exist');
assert.notEqual(toolbarChangeEnd, -1, 'rich select handler must have a boundary');
const toolbarChange = editorController.slice(toolbarChangeStart, toolbarChangeEnd);
const toolbarActionStart = editorController.indexOf("on(document, 'click', event => {", editorController.indexOf('function bindRichEditorEvents('));
const toolbarActionEnd = toolbarChangeStart;
assert.notEqual(toolbarActionStart, -1, 'rich action handler must exist');
assert.notEqual(toolbarActionEnd, -1, 'rich action handler must have a boundary');
const toolbarAction = editorController.slice(toolbarActionStart, toolbarActionEnd);

test('sanitizer preserves every semantic inline tag emitted by rich formatting commands', () => {
  for (const tag of ['SUB','SUP','STRIKE','DEL']) {
    assert.match(sanitizer, new RegExp(`['"]${tag}['"]`), `${tag} must be allowlisted`);
  }
  for (const tag of ['STRONG','B','EM','I','U','S']) {
    assert.match(sanitizer, new RegExp(`['"]${tag}['"]`), `${tag} must remain allowlisted`);
  }
});

test('sanitizer preserves CSS-based rich formatting emitted when styleWithCSS is active', () => {
  for (const property of ['font-weight','font-style','text-decoration-line','vertical-align']) {
    assert.ok(sanitizer.includes(`'${property}:'`), `${property} must survive sanitization`);
  }
});

test('indent-generated blockquote margins are preserved within safe bounds', () => {
  assert.match(sanitizer, /if\(tag==='BLOCKQUOTE'\)/);
  assert.match(sanitizer, /marginLeft/);
  assert.match(sanitizer, /marginRight/);
  assert.match(sanitizer, /<=240/);
});

test('table cell border colors accept safe computed rgb colors', () => {
  assert.match(sanitizer, /const borderColor=safeCssColor\(style\.borderColor\)/);
});

test('clearing text highlight does not call removeFormat and resets styleWithCSS', () => {
  assert.match(toolbarChange, /document\.execCommand\('hiliteColor',\s*false,\s*value\)/);
  assert.match(toolbarChange, /document\.execCommand\('backColor',\s*false,\s*value\)/);
  assert.match(toolbarChange, /document\.execCommand\('styleWithCSS',\s*false,\s*false\)/);
  assert.doesNotMatch(toolbarChange, /command==='hiliteColor'&&value==='transparent'[\s\S]*?removeFormat/);
});

test('link and table insertion use the selection-preserving HTML insertion helper', () => {
  assert.match(toolbarAction, /replaceSelectionWithHtml\(editor,\s*`<a href=/);
  assert.match(toolbarAction, /replaceSelectionWithBlockHtml\(editor, html\)/);
});

test('all rich toolbar command groups still have delegated click and change handlers', () => {
  assert.match(editorController, /closest\?\.\('\[data-rich-command\]'\)/);
  assert.match(editorController, /closest\?\.\('\[data-rich-select\]'\)/);
  assert.match(editorController, /closest\?\.\('\[data-rich-insert\]'\)/);
  assert.match(editorController, /closest\?\.\('\[data-rich-file-input\]'\)/);
});

test('knowledge HTML detection recognizes standalone super/subscript and strike-through fragments', () => {
  const detectorStart = app.indexOf('function isRichKnowledgeHtml(');
  const detectorEnd = app.indexOf('\nfunction sanitizeKnowledgeHtml', detectorStart);
  assert.notEqual(detectorStart, -1);
  assert.notEqual(detectorEnd, -1);
  const detector = app.slice(detectorStart, detectorEnd);
  for (const tag of ['strike', 'del', 'sup', 'sub']) {
    assert.match(detector, new RegExp(`\\b${tag}\\b`));
  }
});

test('table cell background colors and minimum widths survive safe sanitization', () => {
  assert.match(sanitizer, /const bg=safeCssColor\(style\.backgroundColor\)/);
  assert.match(sanitizer, /const minWidth=style\.minWidth/);
  assert.match(sanitizer, /min-width:'\+minWidth/);
});

test('superscript and subscript active state can be read from CSS vertical-align', () => {
  const commandStateStart = app.indexOf('function richCommandState(');
  const commandStateEnd = app.indexOf('\nfunction richNormalizeColor', commandStateStart);
  const commandState = app.slice(commandStateStart, commandStateEnd);
  assert.match(commandState, /const expected=command==='superscript'\?'super':'sub'/);
  assert.match(commandState, /richComputed\(el\)\?\.verticalAlign/);
});

test('rich HTML detection recognizes allowed tags after a root-level text node', () => {
  const detectorStart = app.indexOf('function isRichKnowledgeHtml(');
  const detectorEnd = app.indexOf('\nfunction sanitizeKnowledgeHtml', detectorStart);
  const detector = app.slice(detectorStart, detectorEnd);
  assert.notEqual(detectorStart, -1);
  assert.notEqual(detectorEnd, -1);
  const isRichKnowledgeHtml = new Function(`${detector}; return isRichKnowledgeHtml;`)();
  assert.equal(isRichKnowledgeHtml('Alpha beta gamma delta<p>Tail safe text</p>'), true);
  assert.equal(isRichKnowledgeHtml('<p>Formatted paragraph</p>'), true);
  assert.equal(isRichKnowledgeHtml('Plain text without markup'), false);
});
