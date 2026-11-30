const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const css = fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8');
const v213 = css.slice(css.lastIndexOf('/* V20.13:'));

test('compact toolbar reserves enough vertical space for tool-group borders', () => {
  assert.match(v213, /rich-toolbar-groups\s*\{[^}]*height:68px!important/s);
  assert.match(v213, /rich-toolbar-groups\s*\{[^}]*padding:8px 5px!important/s);
  assert.match(v213, /rich-tool-group\s*\{[^}]*height:48px!important/s);
});

test('tool groups explicitly retain visible top and bottom borders', () => {
  assert.match(v213, /rich-tool-group\s*\{[^}]*border:1px solid #cadbc5!important/s);
  assert.match(v213, /rich-tool-group\s*\{[^}]*border-block-width:1px!important/s);
  assert.match(v213, /rich-tool-group\s*\{[^}]*overflow:visible!important/s);
  assert.match(v213, /rich-tool-group\s*\{[^}]*background-clip:padding-box!important/s);
});

test('controls fit inside the taller group frames without touching their borders', () => {
  assert.match(v213, /rich-tool-button\s*\{[^}]*height:34px!important/s);
  assert.match(v213, /rich-tool-group-style[^}]*height:34px!important/s);
  assert.match(v213, /rich-tool-media-button\s*\{[^}]*height:36px!important/s);
});

test('mobile compact toolbar keeps the same vertical frame clearance', () => {
  assert.match(v213, /@media\(max-width:740px\)[\s\S]*?rich-toolbar-groups\s*\{[^}]*height:68px!important/s);
  assert.match(v213, /@media\(max-width:740px\)[\s\S]*?rich-tool-group\s*\{[^}]*height:48px!important/s);
});
