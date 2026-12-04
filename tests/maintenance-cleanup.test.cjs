const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const sync = fs.readFileSync(path.join(root, 'sync-client.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');

test('unreferenced legacy application helpers and collection are removed', () => {
  for (const name of ['makeSeedTasks', 'renderLessonDiagram', 'pageButton', 'figureBox', 'renderRecordCard']) {
    assert.doesNotMatch(app, new RegExp(`function\\s+${name}\\s*\\(`), `${name} should not remain`);
  }
  assert.doesNotMatch(app, /foundationCourses/);
  assert.doesNotMatch(sync, /function\s+isStorageMediaReference\s*\(/);
});

test('retired record-card renderer and delegated event branches are removed', () => {
  assert.doesNotMatch(app, /record-card/);
  assert.doesNotMatch(css, /\.record-card(?:[\w-]|\b)/);
  assert.doesNotMatch(css, /\.records-list(?:[\w-]|\b)/);
});

test('retired animation states and keyframes are absent while current toolbar states remain', () => {
  for (const retired of ['section-arrive', 'modal-in', 'rich-toolbar-expand-enter-v210', 'is-expanding']) {
    assert.equal(css.includes(retired), false, `${retired} should be removed`);
  }
  assert.match(css, /rich-toolbar-compact-enter-v210/);
  assert.match(css, /rich-toolbar-dock-in/);
});

test('standalone editor preview is not shipped in the production project', () => {
  assert.equal(fs.existsSync(path.join(root, 'toolbar-preview.html')), false);
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.doesNotMatch(html, /toolbar-preview\.html/);
});

test('Supabase usage monitor source and setup assets are retained', () => {
  const functionPath = path.join(root, 'supabase', 'functions', 'usage-monitor', 'index.ts');
  assert.equal(fs.existsSync(functionPath), true);
  const source = fs.readFileSync(functionPath, 'utf8');
  assert.match(source, /withSupabase/);
  assert.match(source, /get_project_usage/);
});

test('V21.0.14 retains V21.0.13 cleanup of unused application helpers', () => {
  for (const name of ['totalRecordedMinutes', 'progressLine', 'normalizeRichDataUrlMime']) {
    assert.doesNotMatch(app, new RegExp(`function\\s+${name}\\s*\\(`), `${name} should be removed`);
    assert.doesNotMatch(app, new RegExp(`\\b${name}\\s*\\(`), `${name} should have no remaining call sites`);
  }
});

test('V21.0.14 retains cleanup of retired page, toolbar and undo selectors', () => {
  const retiredClasses = [
    'welcome-card', 'welcome-content', 'welcome-kicker', 'welcome-art', 'orbit', 'chip-art',
    'week-strip', 'week-mini', 'plan-summary', 'plan-hero', 'plan-mini', 'week-block',
    'week-heading', 'week-badge', 'plan-task', 'target-ring', 'focus-progress', 'mini-progress',
    'page-section', 'cover-mark', 'cover-orbit', 'back-link', 'takeaway-box', 'exercise-box',
    'side-panel', 'side-progress', 'code-block', 'record-layout', 'form-panel', 'records-head',
    'record-list', 'record-edit-hint', 'footer-note', 'rich-toolbar-label',
    'rich-tool-group-selects', 'rich-tool-group-compact', 'rich-tool-history', 'rich-tool-media',
    'nav-count', 'progress-line', 'toast-undo-targets', 'toast-undo-target',
    'search-target-highlight', 'editor-tip', 'cat-custom', 'check-control',
    'editor-modal', 'priority', 'task-meta'
  ];
  for (const className of retiredClasses) {
    assert.doesNotMatch(css, new RegExp(`\\.${className}(?![\\w-])`), `.${className} should be removed`);
  }
  assert.doesNotMatch(css, /@keyframes\s+(?:undo-progress|orbit-breathe|spark-drift|search-target-pulse)\b/);
  assert.doesNotMatch(css, /\.toast-undo::after/);
  for (const active of [
    '.rich-tool-group-style', '.rich-tool-group-history', '.rich-tool-group-media',
    '.rich-tool-controls-selects', '.rich-tool-media-button', '.toast-undo-progress',
    '.hide', '.muted', '.field .hint'
  ]) {
    assert.ok(css.includes(active), `${active} must remain`);
  }
});

test('V21.0.14 documents non-destructive attachment restoration and cache version', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(readme, /当前版本：V21\.0\.14/);
  assert.match(readme, /只有正文与卡片编辑时间戳都未发生变化时/);
  assert.match(readme, /历史回收记录若没有保存编辑时间戳/);
  assert.doesNotMatch(readme, /正文未发生后续修改且 Storage 对象仍存在；如果载体已删除、正文内容已变化/);
  assert.match(html, /styles\.css\?v=21\.0\.14/);
  assert.match(app, /ZHIXING_APP_VERSION='21\.0\.14'/);
});
