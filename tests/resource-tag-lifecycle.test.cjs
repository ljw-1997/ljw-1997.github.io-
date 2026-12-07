const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const start = app.indexOf('function renderResources(){');
const end = app.indexOf('\nfunction isRichKnowledgeHtml', start);
assert.ok(start >= 0 && end > start, 'renderResources source must remain discoverable');
const renderResourcesSource = app.slice(start, end);

function createContext(resources, resourceTagFilter = '') {
  const context = {
    state: { resources },
    ui: { resourceFilter: '全部', resourceTagFilter },
    esc: value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    icon: () => '<svg></svg>',
    safeUrl: value => value,
    pageHead: () => '<header>资源收藏</header>',
    button: () => '<button>添加资源</button>',
  };
  vm.createContext(context);
  vm.runInContext(renderResourcesSource, context);
  return context;
}

const resource = (id, title, tag) => ({
  id, title, url: `https://example.com/${id}`, category: '官方文档', tag, desc: '',
});

test('resource tags are derived from existing resources and appear as filter chips', () => {
  const context = createContext([resource('r1', '资源一', '开发'), resource('r2', '资源二', '设计')]);
  const html = context.renderResources();
  assert.match(html, /data-action="resource-tag-filter" data-tag="开发"/);
  assert.match(html, /data-action="resource-tag-filter" data-tag="设计"/);
  assert.match(html, /全部标签/);
});

test('deleting one resource keeps a tag while another resource still uses it', () => {
  const context = createContext([resource('r1', '资源一', '开发'), resource('r2', '资源二', '开发')], '开发');
  context.state.resources = context.state.resources.filter(item => item.id !== 'r1');
  const html = context.renderResources();
  assert.equal(context.ui.resourceTagFilter, '开发');
  assert.match(html, /data-action="resource-tag-filter" data-tag="开发"/);
  assert.match(html, /资源二/);
  assert.doesNotMatch(html, /资源一/);
});

test('deleting the last resource using a tag removes its chip and clears the stale selected filter', () => {
  const context = createContext([resource('r1', '资源一', '开发'), resource('r2', '资源二', '设计')], '开发');
  context.state.resources = context.state.resources.filter(item => item.id !== 'r1');
  const html = context.renderResources();
  assert.equal(context.ui.resourceTagFilter, '');
  assert.doesNotMatch(html, /data-action="resource-tag-filter" data-tag="开发"/);
  assert.match(html, /data-action="resource-tag-filter" data-tag="设计"/);
  assert.match(html, /资源二/);
});

test('resource deletion clears the selected tag only when no surviving resource references it', () => {
  const deleteStart = app.indexOf('function removeItem(');
  const deleteEnd = app.indexOf('\nfunction downloadText', deleteStart);
  const removeSource = app.slice(deleteStart, deleteEnd);
  assert.match(removeSource, /if\(type==='resource'&&ui\.resourceTagFilter&&!state\.resources\.some\(resource=>String\(resource\.tag\|\|''\)\.trim\(\)===String\(ui\.resourceTagFilter\)\.trim\(\)\)\)ui\.resourceTagFilter='';/);
  assert.match(app, /if\(a==='resource-tag-filter'\)\{ui\.resourceTagFilter=el\.dataset\.tag\|\|'';renderApp\(\);return;\}/);
});
