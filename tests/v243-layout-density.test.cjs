const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const views = fs.readFileSync(path.join(root, 'views', 'page-renderers.mjs'), 'utf8');
const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');

test('dashboard shows no more than four most recent daily records', () => {
  assert.match(views, /const recent=records\.slice\(0,4\)/);
  assert.match(views, /class="dashboard-record-card domain-\$\{domain\}"/);
});

test('settings modules are grouped into two compact vertical stacks', () => {
  const start = views.indexOf('function renderSettings()');
  const end = views.indexOf('function renderSearch()', start);
  assert.ok(start >= 0 && end > start, 'renderSettings should be present');
  const settings = views.slice(start, end);
  assert.match(settings, /class="settings-grid settings-layout"/);
  assert.match(settings, /settings-column settings-column-primary[\s\S]*个人工作台[\s\S]*cloud-sync-card/);
  assert.match(settings, /settings-column settings-column-secondary[\s\S]*数据备份与迁移[\s\S]*发布到 GitHub Pages/);
  assert.doesNotMatch(settings, /cloud-sync-card" style="margin-top/);
  assert.doesNotMatch(settings, /发布到 GitHub Pages[^`]*margin-top:17px/);
});

test('settings layout uses consistent stack gaps and collapses cleanly on mobile', () => {
  assert.match(css, /\.settings-grid\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\);gap:16px;align-items:start\}/);
  assert.match(css, /\.settings-column\{display:grid;align-content:start;gap:15px;min-width:0\}/);
  assert.match(css, /\.settings-grid\{grid-template-columns:1fr\}/);
});

test('recent record cards use a compact height and concise excerpt', () => {
  assert.match(css, /\.dashboard-record-card\{[\s\S]*?gap:6px;min-width:0;min-height:130px;width:100%;padding:12px 13px 10px 15px/);
  assert.match(css, /\.dashboard-record-excerpt\{[^}]*min-height:1\.5em[^}]*font-size:10px[^}]*line-height:1\.5[^}]*-webkit-line-clamp:1/);
  assert.match(css, /@media\(max-width:640px\)/);
  assert.match(css, /\.dashboard-record-card\{min-height:122px;padding:11px 12px 9px 14px/);
});
