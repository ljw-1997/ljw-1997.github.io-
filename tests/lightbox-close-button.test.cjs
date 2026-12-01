const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const app = require('./helpers/runtime-source.cjs').readApplicationSource();
const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');

test('image lightbox close control uses a vector X instead of a font glyph', () => {
  assert.match(app, /class="rich-media-lightbox-close"[^>]*>[\s\S]*?<svg viewBox="0 0 24 24"[\s\S]*?<path d="M18 6 6 18M6 6l12 12"/);
  assert.doesNotMatch(app, /class="rich-media-lightbox-close"[^>]*>×<\/button>/);
});

test('image lightbox close button centers its icon with a fixed square layout', () => {
  assert.match(css, /\.rich-media-lightbox-close\{[^}]*display:grid;place-items:center/s);
  assert.match(css, /\.rich-media-lightbox-close\{[^}]*width:42px;height:42px;min-width:42px;min-height:42px;padding:0/s);
  assert.match(css, /\.rich-media-lightbox-close svg\{[^}]*display:block;width:18px;height:18px/s);
  assert.match(css, /\.rich-media-lightbox-close\{[^}]*font-size:0;line-height:0/s);
});
