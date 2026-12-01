const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const app = require('./helpers/runtime-source.cjs').readApplicationSource();
const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
const v212 = css.slice(css.lastIndexOf('/* V20.12:'));

test('rich editor toolbar meets the fixed modal header with no body top gap', () => {
  assert.match(v212, /\.modal\.modal-rich-editor>\.modal-body\s*\{[^}]*padding-top:0!important/s);
  assert.match(v212, /\.modal\.modal-rich-editor>\.modal-body>form\s*\{[^}]*padding-top:17px!important/s);
  assert.match(v212, /\.modal\.modal-rich-editor \.rich-editor-shell\s*\{[^}]*border-top:0!important/s);
  assert.match(v212, /\.rich-editor-toolbar\s*\{[^}]*position:sticky!important[\s\S]*?top:0!important/s);
});

test('toolbar is opaque and layered above editor text while docked', () => {
  assert.match(v212, /\.rich-editor-toolbar\s*\{[^}]*z-index:40!important/s);
  assert.match(v212, /\.rich-editor-toolbar\s*\{[^}]*background:#fafcf8!important/s);
  assert.match(v212, /\.rich-editor-toolbar\.is-docked\s*\{[^}]*box-shadow:/s);
});

test('scrolling the modal body toggles a stable docked state only on change', () => {
  assert.match(app, /editorBody\.addEventListener\('scroll',updateDockState,\{passive:true\}\)/);
  assert.match(app, /editorBody\.scrollTop>1/);
  assert.match(app, /editorToolbar\.getBoundingClientRect\(\)\.top/);
  assert.match(app, /toolbarTop<=bodyTop\+1/);
  assert.match(app, /classList\.contains\('is-docked'\)!==docked/);
  assert.match(app, /classList\.toggle\('is-docked',docked\)/);
});

test('the docking accent animates without translating the toolbar away from the fixed edge', () => {
  assert.match(v212, /rich-editor-toolbar::before\s*\{[^}]*transition:opacity \.2s ease,transform \.24s/s);
  assert.match(v212, /rich-editor-toolbar\.is-docked::before\s*\{[^}]*opacity:\.9/);
  assert.match(v212, /rich-editor-toolbar\.is-docked::before\s*\{[^}]*transform:scaleX\(1\)/);
  assert.doesNotMatch(v212, /rich-editor-toolbar\.is-docked\s*\{[^}]*transform:\s*translate/s);
});

test('the horizontal ribbon reserves vertical room for complete tool-group borders', () => {
  assert.match(v212, /rich-editor-toolbar \.rich-toolbar-groups\s*\{[^}]*height:54px!important/s);
  assert.match(v212, /rich-editor-toolbar\.is-compact \.rich-tool-group\s*\{[^}]*border-block-width:1px!important/s);
  assert.match(v212, /rich-editor-toolbar\.is-compact \.rich-tool-group\s*\{[^}]*overflow:visible!important/s);
  assert.match(v212, /prefers-reduced-motion:reduce/);
});
