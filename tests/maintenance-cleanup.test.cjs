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

test('V20.23 removes audited legacy CSS selectors without removing current component selectors', () => {
  const retiredClasses = [
    'check-control', 'learning-path-strip', 'page-section', 'plan-hero', 'plan-mini',
    'plan-summary', 'plan-task', 'target-ring', 'task-meta', 'task-right', 'week-badge',
    'week-block', 'week-heading', 'week-mini', 'week-pct', 'week-strip', 'form-panel',
    'record-layout', 'record-list', 'records-head', 'lesson-code-foot', 'lesson-diagram',
    'lesson-diagram-wrap', 'lesson-figure-check', 'lesson-figure-checks', 'lesson-visual',
    'lesson-visual-badge', 'lesson-visual-foot', 'lesson-visual-head', 'nav-count', 'hide',
    'hint', 'rich-tool-group-compact', 'rich-tool-group-selects', 'rich-tool-history',
    'rich-tool-media', 'rich-toolbar-label', 'toast-undo-target', 'toast-undo-targets'
  ];
  for (const name of retiredClasses) {
    assert.doesNotMatch(css, new RegExp(`\\.${name}(?![\\w-])`), `.${name} should be removed`);
  }

  for (const active of [
    'lesson-inline-figure', 'lesson-figure-flow', 'lesson-figure-node',
    'lesson-figure-compare', 'lesson-figure-bits', 'rich-tool-group-style',
    'rich-tool-group-history', 'rich-tool-controls-selects', 'rich-tool-group-media',
    'rich-tool-media-button', 'rich-editor-hint', 'record-edit-hint'
  ]) {
    assert.match(css, new RegExp(`\\.${active}(?![\\w-])`), `.${active} must remain`);
  }
});

test('V20.23 removes only unused CSS custom properties', () => {
  for (const name of [
    '--amber-bg', '--blue-bg', '--rose-bg', '--green-soft', '--green-strong',
    '--surface-soft', '--motion-quick', '--motion-base', '--motion-enter'
  ]) {
    assert.doesNotMatch(css, new RegExp(`${name}\\s*:`), `${name} definition should be removed`);
    assert.doesNotMatch(css, new RegExp(`var\\(\\s*${name}(?:\\s*[,\\)])`), `${name} should not be referenced`);
  }
});

