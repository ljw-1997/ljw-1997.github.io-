const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const app = require('./helpers/runtime-source.cjs').readApplicationSource();
const css = fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8');
const sanitizerStart = app.indexOf('function sanitizeKnowledgeHtml(');
const sanitizerEnd = app.indexOf('\nfunction knowledgeEditorHtml', sanitizerStart);
assert.notEqual(sanitizerStart, -1);
assert.notEqual(sanitizerEnd, -1);
const sanitizer = app.slice(sanitizerStart, sanitizerEnd);

function rule(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`));
  assert.ok(match, `missing CSS rule: ${selector}`);
  return match[1];
}

test('underline and strike-through paint are moved to font-bearing inline runs', () => {
  assert.match(sanitizer, /normalizeInlinePaint\(node,'textDecorationLine'/);
  assert.match(sanitizer, /normalizeInlinePaint\(span,'textDecorationLine',decoration\)/);
  assert.match(sanitizer, /target\.style\.textDecorationLine=\[\.\.\.new Set\(\[\.\.\.current,\.\.\.incoming\]\)\]\.join\(' '\)/);
  assert.match(sanitizer, /normalizeScriptFontSizes\(doc\.body\)/);
});

test('highlight background is normalized onto the same font-sized text run', () => {
  assert.match(sanitizer, /normalizeInlinePaint\(span,'backgroundColor',background\)/);
  assert.match(sanitizer, /target\.style\.setProperty\(cssProperty,value\)/);
  assert.match(css, /box-decoration-break:clone/);
  assert.match(css, /-webkit-box-decoration-break:clone/);
});

test('superscript and subscript scale explicit nested font sizes exactly once', () => {
  assert.match(sanitizer, /const scale=5\/6/);
  assert.match(sanitizer, /Math\.pow\(scale,depth\)/);
  assert.match(sanitizer, /rich-script-size-fixed/);
  assert.match(sanitizer, /normalizeScriptFontSizes\(doc\.body\)/);
  assert.match(sanitizer, /\\d\{1,2\}\(\?:\\\.\\d\{1,3\}\)\?\(\?:px\|pt\|em\|rem\)/);
});

test('font size toolbar compensates script glyph scaling when reading a selected run', () => {
  const start = app.indexOf('function richFontSizeBasePixels(');
  const end = app.indexOf('\nfunction richFontSizeOptionFromPixels', start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const reader = app.slice(start, end);
  assert.match(reader, /el\.tagName==='SUP'\|\|el\.tagName==='SUB'/);
  assert.match(reader, /px\/Math\.pow\(5\/6,depth\)/);
  assert.match(app, /richFontSizeOptionFromPixels\(richFontSizeBasePixels\(textNode,editor\)\|\|15\)/);
});

test('semantic quote visuals remain unchanged while plain indent has no decoration', () => {
  for (const selector of ['.rich-editor-surface blockquote', '.knowledge-rich-content blockquote']) {
    const declaration = rule(selector);
    assert.match(declaration, /border-left:3px solid #9bb99b/);
    assert.match(declaration, /background:#f6f9f5/);
  }
  for (const selector of ['.rich-editor-surface blockquote.rich-plain-indent', '.knowledge-rich-content blockquote.rich-plain-indent']) {
    const declaration = rule(selector);
    assert.match(declaration, /border:0/);
    assert.match(declaration, /background:transparent/);
    assert.match(declaration, /box-shadow:none/);
  }
});

test('only the explicit Chromium indent wrapper receives the plain-indent class', () => {
  assert.match(sanitizer, /hasExplicitPlainFrame=.*child\.style\.borderStyle==='none'/);
  assert.doesNotMatch(sanitizer, /leftMargin>=24&&!child\.style\.borderLeft/);
  const controller = fs.readFileSync(path.join(__dirname, '..', 'editor/rich-editor-controller.mjs'), 'utf8');
  assert.match(controller, /if \(nativeIndent\) block\.classList\.add\('rich-plain-indent'\)/);
});

test('paragraph alignment is transferred to the list and its items after HTML parser repair', () => {
  assert.match(sanitizer, /const hasMeaningfulContent=Array\.from\(paragraph\.childNodes\)/);
  assert.match(sanitizer, /const list=paragraph\.nextElementSibling/);
  assert.match(sanitizer, /list\.style\.textAlign=align/);
  assert.match(sanitizer, /list\.querySelectorAll\('li'\)/);
});

test('Chromium audit scripts cover all 56 concrete tool values and their ordered pairs', () => {
  const matrix = fs.readFileSync(path.join(__dirname, 'rich-editor-full-tool-matrix-chromium.py'), 'utf8');
  assert.match(matrix, /assert len\(operations\) == 56/);
  assert.match(matrix, /operations\.length\*operations\.length/);
  assert.match(matrix, /standaloneResults/);
  const focus = fs.readFileSync(path.join(__dirname, 'rich-editor-composition-chromium.py'), 'utf8');
  assert.match(focus, /script_resize_count/);
  assert.match(focus, /quote_combo_count/);
  assert.match(focus, /alignment_list_test/);
});
