const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const views = fs.readFileSync(path.join(root, 'views', 'page-renderers.mjs'), 'utf8');
const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');

test('V24.2 uses 拾序 as public-facing brand and a custom open-book mark', () => {
  assert.match(html, /<title>拾序 · 个人工作台<\/title>/);
  assert.match(html, /aria-label="拾序个人工作台"/);
  assert.match(html, /<div class="brand-title">拾序<\/div>/);
  assert.match(html, /M3\.8 5\.8c3\.5-1\.2/);
  assert.match(html, /<span>拾序<\/span>/);
  assert.doesNotMatch(html, /我的工作学习生活站/);
});

test('V24.2 recent daily records render as accessible domain-colored cards with date, summary and duration', () => {
  assert.match(views, /class="dashboard-record-card domain-\$\{domain\}"/);
  assert.match(views, /dashboard-record-domain/);
  assert.match(views, /dashboard-record-excerpt/);
  assert.match(views, /dashboard-record-calendar/);
  assert.match(views, /dashboard-record-duration/);
  assert.match(views, /aria-label="查看日常记录：/);
  assert.match(css, /\.dashboard-record-card\.domain-work/);
  assert.match(css, /\.dashboard-record-card\.domain-study/);
  assert.match(css, /\.dashboard-record-card\.domain-life/);
  assert.match(css, /@media\(max-width:640px\)\{\.activity-list\{grid-template-columns:minmax\(0,1fr\)/);
});

test('V24.2 restores dedicated paths for editor tool actions, not the generic help fallback', () => {
  const names = ['align-left','align-center','align-right','align-justify','undo','redo','eraser','outdent','indent','list','listOrdered','table','separator'];
  for (const name of names) {
    assert.match(app, new RegExp(`(?:^|[,\\n])\\s*['"]?${name}['"]?\\s*:`), `${name} must exist in the SVG registry`);
  }
});

test('V24.2 preserves legacy storage, sync and media identifiers while changing only the displayed brand', () => {
  assert.match(app, /embedded-lab-workspace-v1/);
  assert.match(app, /my-learning-hub-workspace-v1/);
  assert.match(fs.readFileSync(path.join(root, 'sync-client.js'), 'utf8'), /embedded-learning-hub-supabase-config-v1/);
  assert.match(fs.readFileSync(path.join(root, 'media-service.js'), 'utf8'), /my-learning-hub-media/);
});
