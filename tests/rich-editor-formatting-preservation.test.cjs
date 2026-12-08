const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const sanitizerStart = app.indexOf('function sanitizeKnowledgeHtml(');
const sanitizerEnd = app.indexOf('\nfunction knowledgeEditorHtml', sanitizerStart);
assert.notEqual(sanitizerStart, -1, 'rich HTML sanitizer must exist');
assert.notEqual(sanitizerEnd, -1, 'rich HTML sanitizer must have a boundary');
const sanitizer = app.slice(sanitizerStart, sanitizerEnd);
const toolbarChangeStart = app.indexOf("document.addEventListener('change',function(e){\n const select=e.target.closest('[data-rich-select]')");
const toolbarChangeEnd = app.indexOf("\ndocument.addEventListener('change',function(e){const width=e.target.closest('[data-knowledge-width]')", toolbarChangeStart);
assert.notEqual(toolbarChangeStart, -1, 'rich select handler must exist');
assert.notEqual(toolbarChangeEnd, -1, 'rich select handler must have a boundary');
const toolbarChange = app.slice(toolbarChangeStart, toolbarChangeEnd);
const toolbarActionStart = app.indexOf("document.addEventListener('click',function(e){const action=e.target.closest('[data-rich-action]')");
const toolbarActionEnd = app.indexOf("\ndocument.addEventListener('change',function(e){\n const select=e.target.closest('[data-rich-select]')", toolbarActionStart);
assert.notEqual(toolbarActionStart, -1, 'rich action handler must exist');
assert.notEqual(toolbarActionEnd, -1, 'rich action handler must have a boundary');
const toolbarAction = app.slice(toolbarActionStart, toolbarActionEnd);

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
  assert.match(toolbarChange, /document\.execCommand\('hiliteColor',false,value\)/);
  assert.match(toolbarChange, /document\.execCommand\('backColor',false,value\)/);
  assert.match(toolbarChange, /document\.execCommand\('styleWithCSS',false,false\)/);
  assert.doesNotMatch(toolbarChange, /cmd==='hiliteColor'&&value==='transparent'[\s\S]*?removeFormat/);
});

test('link and table insertion use the selection-preserving HTML insertion helper', () => {
  assert.match(toolbarAction, /replaceSelectionWithHtml\(editor,`<a href=/);
  assert.match(toolbarAction, /replaceSelectionWithBlockHtml\(editor,html\)/);
});

test('all rich toolbar command groups still have delegated click and change handlers', () => {
  assert.match(app, /closest\('\[data-rich-command\]'\)/);
  assert.match(app, /closest\('\[data-rich-select\]'\)/);
  assert.match(app, /closest\('\[data-rich-insert\]'\)/);
  assert.match(app, /closest\('\[data-rich-file-input\]'\)/);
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
