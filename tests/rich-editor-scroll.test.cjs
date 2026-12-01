const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const css = fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8');

test('rich editor content uses the modal body as the scrolling surface', () => {
  assert.match(css, /#modal-root\s+\.modal\.modal-rich-editor\s*>\s*\.modal-body\s*\{[^}]*overflow-y:auto!important/s);
  assert.match(css, /#modal-root\s+\.modal\.modal-rich-editor\s+\.rich-editor-surface\s*\{[^}]*max-height:none!important/s);
  assert.match(css, /#modal-root\s+\.modal\.modal-rich-editor\s+\.rich-editor-surface\s*\{[^}]*overflow:visible!important/s);
});

test('rich editor toolbar remains sticky while the modal body scrolls', () => {
  assert.match(css, /#modal-root\s+\.modal\.modal-rich-editor\s+\.rich-editor-toolbar\s*\{[^}]*position:sticky!important/s);
  assert.match(css, /#modal-root\s+\.modal\.modal-rich-editor\s+\.rich-editor-toolbar\s*\{[^}]*top:0!important/s);
  assert.match(css, /#modal-root\s+\.modal\.modal-rich-editor\s+\.rich-editor-toolbar\s*\{[^}]*z-index:12!important/s);
});

test('rich editor shell uses rounded clipping without becoming a scroll container', () => {
  assert.match(css, /#modal-root\s+\.modal\.modal-rich-editor\s+\.rich-editor-shell\s*\{[^}]*overflow:clip!important/s);
});

test('sticky toolbar has compact dimensions and a lightweight transition contract', () => {
  assert.match(css, /rich-editor-toolbar\.is-compact\s*\{[^}]*padding:4px 7px 4px!important/s);
  assert.match(css, /rich-editor-toolbar\.is-compact\s+\.rich-tool-button\s*\{[^}]*height:30px!important/s);
  const v210 = css.slice(css.lastIndexOf('/* V20.10:'));
  assert.match(v210, /transition-property:opacity,transform,background-color,border-color,color!important/);
  assert.doesNotMatch(v210, /transition:[^;]*(?:padding|height|gap|flex-basis|min-width|min-height)/);
  assert.match(css, /@media\s*\(prefers-reduced-motion:reduce\)\s*\{[\s\S]*?\.rich-editor-toolbar,\s*#modal-root[\s\S]*?\{transition:none!important/s);
});

test('compact toolbar is present from first render and does not toggle with scroll state', () => {
  const app = require('./helpers/runtime-source.cjs').readApplicationSource();
  assert.match(app, /class=\"rich-editor-toolbar is-compact\"/);
  assert.doesNotMatch(app, /richEditorScrollIntent|expandRichToolbarAtTop/);
  assert.doesNotMatch(app, /classList\.(?:add|remove|toggle)\('is-compact'/);
});

test('toolbar guidance text has compact clipping and fades through opacity', () => {
  assert.match(css, /rich-toolbar-head small,[\s\S]*?rich-toolbar-tip\s*\{[^}]*max-height:26px/s);
  const v210 = css.slice(css.lastIndexOf('/* V20.10:'));
  assert.match(v210, /transition-property:opacity,transform,background-color,border-color,color!important/);
  assert.match(css, /rich-toolbar-tip\s*\{[^}]*max-height:0!important/);
});



test('compact font, size and paragraph selects fit inside their group container', () => {
  assert.match(css, /rich-editor-toolbar\.is-compact\s+\.rich-tool-group-style\s*\{[^}]*height:40px!important/s);
  assert.match(css, /rich-editor-toolbar\.is-compact\s+\.rich-tool-group-style\s+\.rich-tool-select\s*,[\s\S]*?height:30px!important/s);
  assert.match(css, /rich-editor-toolbar\.is-compact\s+\.rich-tool-group-style\s+\[data-rich-select="formatBlock"\]\s*\{[^}]*max-height:30px!important/s);
});

test('toolbar frame clips to rounded corners while its groups retain visible border padding', () => {
  assert.match(css, /rich-editor-shell\s*\{[^}]*overflow:clip!important/s);
  assert.match(css, /rich-editor-toolbar\.is-compact\s+\.rich-toolbar-groups\s*\{[^}]*padding:3px 4px!important/s);
  assert.match(css, /rich-editor-toolbar\.is-compact\s+\.rich-tool-group\s*\{[^}]*border-radius:9px!important/s);
});

test('sticky ribbon is flush with the modal scrollport top edge', () => {
  assert.match(css, /rich-editor-toolbar\s*\{[^}]*position:sticky!important[\s\S]*?top:0!important/s);
  assert.match(css, /rich-editor-toolbar\s*\{[^}]*z-index:20!important/s);
});


test('V20.10 restores all four corners of the compact toolbar frame', () => {
  const v210 = css.slice(css.lastIndexOf('/* V20.10:'));
  assert.match(v210, /rich-editor-toolbar\.is-compact\s*\{[^}]*border:1px solid #d4e2d0!important/s);
  assert.match(v210, /rich-editor-toolbar\.is-compact\s*\{[^}]*border-radius:14px!important/s);
  assert.doesNotMatch(v210, /rich-editor-toolbar\.is-compact\s*\{[^}]*border-top:0!important/s);
});

test('V20.10 avoids layout-property transitions and expensive toolbar blur', () => {
  const v210 = css.slice(css.lastIndexOf('/* V20.10:'));
  assert.match(v210, /transition-property:opacity,transform,background-color,border-color,color!important/);
  assert.match(v210, /will-change:transform,opacity/);
  assert.doesNotMatch(v210, /transition:[^;]*(?:padding|height|gap|flex-basis|min-width|min-height)/);
  assert.match(v210, /backdrop-filter:none!important/);
  assert.doesNotMatch(v210, /animation:rich-toolbar-frame-settle-v210/);
  assert.match(v210, /rich-toolbar-compact-enter-v210/);
  assert.doesNotMatch(v210, /rich-toolbar-expand-enter-v210|\.is-expanding/);
});

test('V20.11 uses a fixed compact toolbar state instead of scroll-driven expansion callbacks', () => {
  const app = require('./helpers/runtime-source.cjs').readApplicationSource();
  assert.match(app, /class=\"rich-editor-toolbar is-compact\"/);
  assert.doesNotMatch(app, /richEditorExpandPending|is-expanding|expandRichToolbarAtTop/);
});
