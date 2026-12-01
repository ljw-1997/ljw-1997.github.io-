const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const css = fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8');
const app = require('./helpers/runtime-source.cjs').readApplicationSource();

function ruleFor(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`));
  assert.ok(match, `missing CSS rule for ${selector}`);
  return match[1];
}

test('semantic quote blocks retain their original border, tint and spacing', () => {
  const expected = [
    ['.knowledge-plain-body blockquote', /border-left:\s*3px solid #9bb99b/i, /background:\s*#f6f9f5/i, /padding:\s*8px 13px/i],
    ['.rich-editor-surface blockquote', /border-left:\s*3px solid #9bb99b/i, /background:\s*#f6f9f5/i, /padding:\s*8px 13px/i],
    ['.knowledge-rich-content blockquote', /border-left:\s*3px solid #9bb99b/i, /background:\s*#f6f9f5/i, /padding:\s*8px 13px/i],
  ];
  for (const [selector, border, background, padding] of expected) {
    const rule = ruleFor(selector);
    assert.match(rule, border, `${selector} should retain the quote marker`);
    assert.match(rule, background, `${selector} should retain the quote tint`);
    assert.match(rule, padding, `${selector} should retain quote padding`);
  }
});

test('plain indentation has no line, background or shadow while preserving its left offset', () => {
  for (const selector of [
    '.rich-editor-surface blockquote.rich-plain-indent',
    '.knowledge-rich-content blockquote.rich-plain-indent',
    '.knowledge-plain-body blockquote.rich-plain-indent',
  ]) {
    const rule = ruleFor(selector);
    assert.match(rule, /border\s*:\s*0/i);
    assert.match(rule, /background\s*:\s*transparent/i);
    assert.match(rule, /box-shadow\s*:\s*none/i);
    assert.match(rule, /40px/);
  }
});

test('Chromium indent wrappers are marked separately from semantic quotes', () => {
  assert.match(app, /leftMargin=parseInt\(child\.style\.marginLeft\|\|'0',10\)/);
  assert.match(app, /classValue='rich-plain-indent'/);
  assert.match(app, /tag==='BLOCKQUOTE'\?\['rich-plain-indent'\]/);
  assert.match(app, /block\.classList\.add\('rich-plain-indent'\)/);
});
