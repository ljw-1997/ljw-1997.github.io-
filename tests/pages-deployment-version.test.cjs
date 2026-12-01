const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const version = '24.6.1-20261201.1';

test('Pages entry point cache-busts all local assets with one release token', () => {
  const html = read('index.html');
  for (const file of ['styles.css', 'sync-config.js', 'file-runtime.js', 'app.js', 'sync-client.js']) {
    assert.ok(html.includes(`./${file}?v=${version}`), `${file} should carry the release token`);
  }
});

test('HTTP module graph cache-busts each local dependency', () => {
  const app = read('app.js');
  for (const file of [
    'workspace-schema.js', 'workspace-migrations.js', 'media-service.js', 'backup-service.js',
    'core/workspace-store.mjs', 'views/page-renderers.mjs', 'editor/rich-editor-controller.mjs'
  ]) {
    assert.ok(app.includes(`./${file}?v=${version}`), `${file} import should carry the release token`);
  }
});

test('Settings page exposes a visible runtime version and deployment verification token', () => {
  const views = read('views/page-renderers.mjs');
  assert.match(views, /当前运行版本：<strong>V24\.6\.1<\/strong>/);
  assert.match(views, /发布校验标识 20261201-01/);
});
