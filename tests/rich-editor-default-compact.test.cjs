const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const app = require('./helpers/runtime-source.cjs').readApplicationSource();
const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
const v211 = css.slice(css.lastIndexOf('/* V20.11:'));

test('rich editor toolbar starts in compact one-line mode on first render', () => {
  assert.match(app, /class="rich-editor-toolbar is-compact"/);
  assert.match(css, /rich-editor-toolbar\.is-compact\s+\.rich-toolbar-groups\s*\{[^}]*flex-direction:row!important/s);
  assert.match(css, /rich-editor-toolbar\.is-compact\s+\.rich-toolbar-row\s*\{[^}]*display:contents!important/s);
});

test('toolbar no longer toggles between expanded and compact on scroll', () => {
  assert.doesNotMatch(app, /classList\.(?:add|remove|toggle)\('is-compact'/);
  assert.doesNotMatch(app, /richEditorScrollIntent|expandRichToolbarAtTop/);
});

test('toolbar frame explicitly draws all four edges with rounded corners', () => {
  assert.match(v211, /rich-editor-toolbar\s*\{[^}]*border:1px solid #d4e2d0!important/s);
  assert.match(v211, /rich-editor-toolbar\s*\{[^}]*border-radius:14px!important/s);
  assert.match(v211, /rich-editor-toolbar::after\s*\{[^}]*border:1px solid #d4e2d0/s);
  assert.match(v211, /rich-editor-toolbar::after\s*\{[^}]*inset:0/s);
});

test('toolbar remains flush to the modal top edge and respects reduced motion', () => {
  assert.match(v211, /position:sticky!important/);
  assert.match(v211, /top:0!important/);
  assert.match(v211, /@media\s*\(prefers-reduced-motion:reduce\)/);
});
