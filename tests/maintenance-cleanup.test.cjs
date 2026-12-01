const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const app = require('./helpers/runtime-source.cjs').readApplicationSource();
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
  assert.doesNotMatch(app, /(?:^|\s)record-card(?:\s|['"])/);
  assert.doesNotMatch(css, /(?<![\w-])\.record-card(?![\w-])/);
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

test('V20.23 audited CSS cleanup remains intact for still-active shared components', () => {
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
    'rich-tool-group-style', 'rich-tool-group-history',
    'rich-tool-controls-selects', 'rich-tool-group-media',
    'rich-tool-media-button', 'rich-editor-hint'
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



test('V24 removes learning-map and course-specific selectors while retaining knowledge and work-life styles', () => {
  const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
  for (const retired of ['.course-card', '.course-grid', '.lesson-article', '.lesson-list', '.lesson-stage-group', '.welcome-card', '.quick-course-grid', '.learning-context-bar', '.editable-lesson-body', '.back-link', '.catalog-tools', '.chip-art', '.cover-mark', '.cover-orbit', '.exercise-box', '.takeaway-box', '.side-panel', '.priority', '.editor-tip', '.footer-note', '.record-edit-hint', '.orbit', '.code-block']) {
    assert.equal(css.includes(retired), false, `${retired} should not remain in the active stylesheet`);
  }
  for (const active of ['.knowledge-plain-body', '.step-index', '.personal-hero', '.domain-grid', '.domain-work', '.domain-study', '.domain-life', '.today-prompt']) {
    assert.ok(css.includes(active), `${active} must style the work-life product UI`);
  }
});

test('V24 application runtime contains only retired-key cleanup for the removed learning map', () => {
  const migration = fs.readFileSync(path.join(root, 'workspace-migrations.js'), 'utf8');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const views = fs.readFileSync(path.join(root, 'views/page-renderers.mjs'), 'utf8');
  assert.match(app, /localStorage\.removeItem\('embedded-lab-last-reading-position-v1'\)/);
  assert.doesNotMatch(views, /renderCourse|renderLesson|allCourses|allLessons|courseProgress|getLastReadPosition/);
  assert.doesNotMatch(html, /data-page="learning"|学习地图|学习总览/);
  assert.match(migration, /'tasks', 'learningPathEdits', 'completedLessons'/);
});

test('V24 dashboard domain and hero icons are defined in the inline SVG registry', () => {
  assert.match(app, /briefcase:'<rect/);
  assert.match(app, /heart:'<path/);
  assert.match(app, /compass:'<circle/);
});


test('V24.1 removes unused SVG paths and defines every icon requested by current renderers', () => {
  const appSource = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  const views = fs.readFileSync(path.join(root, 'views', 'page-renderers.mjs'), 'utf8');
  const registryMatch = appSource.match(/const SVG = \{([\s\S]*?)\n\};/);
  assert.ok(registryMatch, 'SVG registry should be present');
  const registry = registryMatch[1];
  const retiredIcons = [
    'home', 'settings', 'left', 'target', 'cpu', 'zap', 'code', 'signal', 'wrench',
    'spark', 'flag', 'menu', 'bookmark', 'sun', 'folder', 'chart', 'highlight'
  ];
  for (const name of retiredIcons) {
    assert.doesNotMatch(registry, new RegExp(`(?:^|[,\n])\\s*['\"]?${name}['\"]?\\s*:`), `${name} SVG path should not remain`);
  }

  const iconCalls = [...views.matchAll(/\bicon\(\s*(['\"])([^'\"]+)\1/g)].map(match => match[2]);
  const dynamicIconNames = ['briefcase', 'book', 'heart', 'terminal', 'file'];
  for (const name of [...new Set([...iconCalls, ...dynamicIconNames, 'help'])]) {
    assert.match(registry, new RegExp(`(?:^|[,\n])\\s*['\"]?${name}['\"]?\\s*:`), `${name} must have an SVG path`);
  }
});


test('V24.2 rich editor SVG registry covers every toolbar icon referenced by tool() and action()', () => {
  const appSource = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  const views = fs.readFileSync(path.join(root, 'views', 'page-renderers.mjs'), 'utf8');
  const registryMatch = appSource.match(/const SVG = \{([\s\S]*?)\n\};/);
  assert.ok(registryMatch, 'SVG registry should be present');
  const registry = registryMatch[1];
  const toolbar = views.slice(views.indexOf('function renderRichNoteEditor('), views.indexOf('function renderKnowledgeBody('));
  const referenced = new Set();
  for (const match of toolbar.matchAll(/(?:tool|action)\('(?:[^']*)','(?:[^']*)','([^']+)'/g)) referenced.add(match[1]);
  assert.ok(referenced.size >= 12, 'toolbar icon references should be discovered dynamically');
  for (const name of referenced) {
    assert.match(registry, new RegExp(`(?:^|[,\n])\\s*['\"]?${name}['\"]?\\s*:`), `${name} must have a dedicated SVG path`);
  }
  assert.doesNotMatch(toolbar, /tool\([^)]*,'(?:home|settings|bookmark)'/);
});

test('V24.1 removes stale CSS selectors and unreferenced custom properties without removing --muted', () => {
  for (const name of ['--green-2', '--amber', '--blue', '--workspace-topbar-height']) {
    assert.doesNotMatch(css, new RegExp(`${name}\\s*:`), `${name} definition should be removed`);
    assert.doesNotMatch(css, new RegExp(`var\\(\\s*${name}(?:\\s*[,\\)])`), `${name} must not be referenced`);
  }
  assert.match(css, /--muted\s*:/, '--muted is still consumed by application UI');
  assert.doesNotMatch(css, /\.editor-modal(?![\w-])/);
  assert.doesNotMatch(css, /\.muted(?![\w-])/);
  assert.equal((css.match(/\.recent-note-icon\s*\{/g) || []).length, 1);
  assert.match(css, /\.knowledge-editor-modal/);
  assert.match(css, /\.knowledge-detail-modal/);
});

test('V24.1 moves historical editor audits out of the automated test directory', () => {
  const names = [
    'rich-editor-combination-audit.md',
    'rich-editor-final-composition-audit.md',
    'rich-editor-font-sizing-audit.md'
  ];
  for (const name of names) {
    assert.equal(fs.existsSync(path.join(root, 'tests', name)), false, `${name} should not remain in tests/`);
    assert.equal(fs.existsSync(path.join(root, 'docs', 'archive', 'editor-audits', name)), true, `${name} should be archived`);
  }
});
