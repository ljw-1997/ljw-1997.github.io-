const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const sanitizerStart = app.indexOf('function sanitizeKnowledgeHtml(');
const sanitizerEnd = app.indexOf('\nfunction knowledgeEditorHtml', sanitizerStart);
assert.notEqual(sanitizerStart, -1);
assert.notEqual(sanitizerEnd, -1);
const sanitizer = app.slice(sanitizerStart, sanitizerEnd);
const formatterStart = app.indexOf('function richApplyBlockFormat(');
const formatterEnd = app.indexOf('\nasync function resolveRichStorageReferences', formatterStart);
assert.notEqual(formatterStart, -1);
assert.notEqual(formatterEnd, -1);
const formatter = app.slice(formatterStart, formatterEnd);
const changeStart = app.indexOf("document.addEventListener('change',function(e){\n const select=e.target.closest('[data-rich-select]')");
const changeEnd = app.indexOf("\ndocument.addEventListener('input',function(e){const width=e.target.closest('[data-knowledge-width]')", changeStart);
const changeHandler = app.slice(changeStart, changeEnd);

test('sanitizer preserves Chromium absolute font-size keywords as explicit pixel runs', () => {
  for (const [keyword, px] of [['small','13px'],['medium','16px'],['large','18px'],['x-large','24px'],['xx-large','32px'],['xxx-large','48px']]) {
    assert.ok(sanitizer.includes(`'${keyword}':'${px}'`), `${keyword} must map to ${px}`);
  }
  assert.match(sanitizer, /const keywordSizes=\{/);
  assert.match(sanitizer, /const size=keywordSizes\[rawSize\]\|\|rawSize/);
  assert.ok(sanitizer.includes("if(absoluteSizeKeywords.has((child.style.fontSize||'').trim().toLowerCase()))child.classList.add('rich-font-size-fixed');"));
});

test('paragraph style changes use a block wrapper replacement instead of execCommand(formatBlock)', () => {
  assert.match(changeHandler, /cmd==='formatBlock'/);
  assert.match(changeHandler, /richApplyBlockFormat\(editor,value\)/);
  assert.match(formatter, /replaceChild\(replacement,block\)/);
  assert.match(formatter, /while\(block\.firstChild\)replacement\.appendChild\(block\.firstChild\)/);
  assert.match(formatter, /richEditorSavedRange=editor\._richSavedRange/);
});

test('block formatter preserves inline text spans and formats every selected paragraph block', () => {
  assert.match(formatter, /range\.intersectsNode\(block\)/);
  assert.match(formatter, /candidates\.filter\(block=>!candidates\.some/);
  assert.match(formatter, /for\(const attribute of Array\.from\(block\.attributes\)\)replacement\.setAttribute/);
  assert.match(formatter, /\['P','H1','H2','H3','H4','BLOCKQUOTE','PRE'\]/);
});
