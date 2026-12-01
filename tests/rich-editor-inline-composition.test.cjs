const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8');

const sanitizerStart = app.indexOf('function sanitizeKnowledgeHtml(');
const sanitizerEnd = app.indexOf('\nfunction knowledgeEditorHtml', sanitizerStart);
assert.notEqual(sanitizerStart, -1);
assert.notEqual(sanitizerEnd, -1);
const sanitizer = app.slice(sanitizerStart, sanitizerEnd);

test('sanitizer normalizes decoration and highlight onto the deepest font-bearing inline span', () => {
  assert.match(sanitizer, /const normalizeInlinePaint=\(container,property,value\)=>/);
  assert.match(sanitizer, /normalizeInlinePaint\(node,'textDecorationLine'/);
  assert.match(sanitizer, /normalizeInlinePaint\(span,'textDecorationLine',decoration\)/);
  assert.match(sanitizer, /normalizeInlinePaint\(span,'backgroundColor',background\)/);
  assert.match(sanitizer, /clean\(doc\.body\);normalizeInlineMarkup\(doc\.body\);normalizeScriptFontSizes\(doc\.body\);return doc\.body\.innerHTML/);
});

test('underline, strike-through, superscript and subscript remain allowed and are normalized', () => {
  for (const tag of ['U', 'S', 'STRIKE', 'DEL', 'SUP', 'SUB']) assert.ok(sanitizer.includes(`'${tag}'`));
  assert.match(sanitizer, /node\.tagName==='U'\?'underline':'line-through'/);
  assert.match(sanitizer, /unwrapInline\(node\)/);
});

test('highlight background is moved to an inner text span instead of staying on an outer wrapper', () => {
  assert.match(sanitizer, /const background=span\.style\.backgroundColor\|\|''/);
  assert.match(sanitizer, /if\(background\)\{normalizeInlinePaint\(span,'backgroundColor',background\)/);
  assert.match(sanitizer, /target\.style\.setProperty\(cssProperty,value\)/);
});

test('inline normalization is idempotent and preserves size-bearing spans', () => {
  assert.match(sanitizer, /span\.style\.removeProperty\('background-color'\)/);
  assert.match(sanitizer, /span\.style\.removeProperty\('text-decoration-line'\)/);
  assert.match(sanitizer, /span\.className\|\|span\.getAttribute\('style'\)/);
  assert.match(sanitizer, /rich-font-size-fixed/);
});

test('indent toolbar still invokes native undo-aware indent and marks only generated indent wrappers', () => {
  const handler = app.slice(app.indexOf("document.addEventListener('click',function(e){const action=e.target.closest('[data-rich-action]')"));
  assert.match(handler, /document\.execCommand\(btn\.dataset\.richCommand,false/);
  assert.match(handler, /btn\.dataset\.richCommand==='indent'/);
  assert.match(handler, /const markIndent=btn\.dataset\.richCommand==='indent'/);
  assert.match(handler, /nativeIndent=.*block\.style\.borderStyle==='none'/);
  assert.match(handler, /if\(nativeIndent\)block\.classList\.add\('rich-plain-indent'\)/);
});

test('plain-indent presentation is distinct from semantic quote presentation', () => {
  assert.match(css, /\.rich-editor-surface blockquote\{border-left:3px solid #9bb99b[^}]*background:#f6f9f5/i);
  assert.match(css, /\.rich-editor-surface blockquote\.rich-plain-indent\{border:0[^}]*background:transparent/i);
  assert.match(css, /\.knowledge-rich-content blockquote\{border-left:3px solid #9bb99b[^}]*background:#f6f9f5/i);
  assert.match(css, /\.knowledge-rich-content blockquote\.rich-plain-indent\{border:0[^}]*background:transparent/i);
});
