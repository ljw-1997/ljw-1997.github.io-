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
