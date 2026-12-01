const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const media = fs.readFileSync(path.join(root, 'media-service.js'), 'utf8');
const views = fs.readFileSync(path.join(root, 'views/page-renderers.mjs'), 'utf8');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');

test('capacity monitor separates local IndexedDB, browser site usage and remote Supabase usage', () => {
  assert.match(media, /async function getStorageUsage\(\)/);
  assert.match(media, /mediaBytes/);
  assert.match(media, /mediaCount/);
  assert.match(views, /本机 IndexedDB 附件库/);
  assert.match(views, /浏览器站点存储（估算）/);
  assert.match(views, /Supabase Storage 仅统计已经上传到云端的对象/);
});

test('local storage monitoring refreshes without requiring a Supabase login', () => {
  assert.match(views, /if\(!current\.user\)\{\s*usageMonitorError='';\s*usageMonitorData=null;\s*await localTask;/);
  assert.match(views, /usageMonitorTimer=setInterval\(\(\)=>\{/);
});

test('storage usage changes refresh the monitor while the settings page is visible', () => {
  assert.match(app, /onStorageUsageChanged:\(\)=>\{if\(ui\.page==='settings'\)refreshSupabaseUsage\(true\);\}/);
});
