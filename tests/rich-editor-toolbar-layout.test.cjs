const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
const app = require('./helpers/runtime-source.cjs').readApplicationSource();

test('compact toolbar flattens both toolbar rows into one horizontal strip', () => {
  assert.match(css, /rich-editor-toolbar\.is-compact\s+\.rich-toolbar-groups\s*\{[^}]*flex-direction:row!important/s);
  assert.match(css, /rich-editor-toolbar\.is-compact\s+\.rich-toolbar-row\s*\{[^}]*display:contents!important/s);
  assert.match(css, /rich-editor-toolbar\.is-compact\s+\.rich-toolbar-groups\s*\{[^}]*overflow-x:auto!important/s);
});

test('compact media actions retain readable labels and a generous minimum width', () => {
  assert.match(app, /data-rich-insert="image"[\s\S]*?插入图片/);
  assert.match(app, /data-rich-insert="file"[\s\S]*?上传附件/);
  assert.match(css, /rich-editor-toolbar\.is-compact\s+\.rich-tool-media-button\s*\{[^}]*min-width:116px!important/s);
  assert.match(css, /rich-editor-toolbar\.is-compact\s+\.rich-tool-media-button span\s*\{[^}]*white-space:nowrap!important/s);
});

test('compact toolbar uses compact controls without shrinking media actions to icon-only buttons', () => {
  assert.match(css, /rich-editor-toolbar\.is-compact\s+\.rich-tool-button\s*\{[^}]*width:29px!important/s);
  assert.match(css, /rich-editor-toolbar\.is-compact\s+\.rich-tool-media-button\s*\{[^}]*flex:0 0 116px!important/s);
  assert.match(css, /rich-editor-toolbar\.is-compact\s+\.rich-tool-group-label\s*\{[^}]*display:none!important/s);
});

test('one-line dock preserves smooth animation and reduced-motion support', () => {
  assert.match(css, /@keyframes\s+rich-toolbar-dock-in/);
  assert.match(css, /rich-editor-toolbar\.is-compact\s+\.rich-tool-group\s*\{[^}]*transition:transform \.24s cubic-bezier/s);
  assert.match(css, /@media\s*\(prefers-reduced-motion:reduce\)[\s\S]*?rich-editor-toolbar\.is-compact\s+\.rich-tool-group\s*\{[^}]*animation:none!important;transition:none!important/s);
});
