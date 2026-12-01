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

test('script runs normalize explicit font sizes once to Chromium smaller-glyph metrics', () => {
  assert.match(sanitizer, /const normalizeScriptFontSizes=\(root\)=>/);
  assert.match(sanitizer, /const scale=5\/6/);
  assert.match(sanitizer, /Math\.pow\(scale,depth\)/);
  assert.match(sanitizer, /rich-script-size-fixed/);
  assert.match(sanitizer, /normalizeScriptFontSizes\(doc\.body\)/);
});

test('script-size normalization marker survives repeated sanitization with multiple approved classes', () => {
  assert.match(sanitizer, /const safeClass=\(tag,v\)=>\{const tokens=String\(v\|\|''\)\.trim\(\)\.split\(\/\\s\+\/\)/);
  assert.match(sanitizer, /'rich-font-size-fixed','rich-script-size-fixed'/);
  assert.match(sanitizer, /tokens\.filter\(token=>allowedClasses\.includes\(token\)\)\.join\(' '\)/);
});

test('font-size toolbar reads the selected script run as its chosen base size', () => {
  const readerStart = app.indexOf('function richFontSizeBasePixels(');
  const readerEnd = app.indexOf('\nfunction richFontSizeOptionFromPixels', readerStart);
  assert.notEqual(readerStart, -1);
  assert.notEqual(readerEnd, -1);
  const reader = app.slice(readerStart, readerEnd);
  assert.match(reader, /el\.tagName==='SUP'\|\|el\.tagName==='SUB'/);
  assert.match(reader, /px\/Math\.pow\(5\/6,depth\)/);
  assert.match(app, /richFontSizeOptionFromPixels\(richFontSizeBasePixels\(textNode,editor\)\|\|15\)/);
});

test('superscript and subscript use the same explicit 5/6 glyph scale in editing and reading views', () => {
  for (const selector of [
    '.rich-editor-surface sup,.knowledge-rich-content sup,.editable-lesson-body sup',
    '.rich-editor-surface sub,.knowledge-rich-content sub,.editable-lesson-body sub',
  ]) {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = css.match(new RegExp(`${escaped}\\{([^}]*)\\}`));
    assert.ok(match, `missing rule for ${selector}`);
    assert.match(match[1], /font-size:\.8333333333em/);
  }
});

test('quote styles are unchanged and only explicit native indent wrappers receive plain-indent styling', () => {
  assert.match(css, /\.rich-editor-surface blockquote\{border-left:3px solid #9bb99b[^}]*background:#f6f9f5/i);
  assert.match(css, /\.knowledge-rich-content blockquote\{border-left:3px solid #9bb99b[^}]*background:#f6f9f5/i);
  assert.match(sanitizer, /hasExplicitPlainFrame=.*child\.style\.borderStyle==='none'/);
  assert.doesNotMatch(sanitizer, /leftMargin>=24&&!child\.style\.borderLeft/);
});

test('toolbar indentation marks only newly-created blockquotes, leaving pre-existing semantic quotes alone', () => {
  const handlerStart = app.indexOf("document.addEventListener('click',function(e){const action=e.target.closest('[data-rich-action]')");
  const handlerEnd = app.indexOf("document.addEventListener('change',function(e){\n const select=e.target.closest('[data-rich-select]')", handlerStart);
  const handler = app.slice(handlerStart, handlerEnd);
  assert.match(handler, /const markIndent=btn\.dataset\.richCommand==='indent'/);
  assert.match(handler, /nativeIndent=.*block\.style\.borderStyle==='none'/);
  assert.match(handler, /if\(nativeIndent\)block\.classList\.add\('rich-plain-indent'\)/);
});

test('paragraph alignment moves onto list and list items when Chromium repairs P/UL nesting', () => {
  assert.match(sanitizer, /const hasMeaningfulContent=Array\.from\(paragraph\.childNodes\)/);
  assert.match(sanitizer, /const list=paragraph\.nextElementSibling/);
  assert.match(sanitizer, /list\.style\.textAlign=align/);
  assert.match(sanitizer, /for\(const item of Array\.from\(list\.querySelectorAll\('li'\)\)\)if\(!item\.style\.textAlign\)item\.style\.textAlign=align/);
});
