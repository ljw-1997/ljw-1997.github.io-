const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');

function extractFunction(name, nextMarker) {
  const start = app.indexOf(`function ${name}(`);
  const end = app.indexOf(`\nfunction ${nextMarker}(`, start);
  assert.ok(start >= 0 && end > start, `${name} source must remain discoverable`);
  return app.slice(start, end);
}

const resourceListSource = extractFunction('renderResources', 'isRichKnowledgeHtml');
const resourceDetailSource = extractFunction('renderResourceDetailModal', 'renderKnowledgeDetailModal');

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[character]));
}

function renderContext(resources, ui = {}) {
  const context = {
    state: { resources },
    ui: { resourceFilter: '全部', resourceId: resources[0]?.id, resourceMode: 'view', ...ui },
    esc: escapeHtml,
    icon: () => '<svg></svg>',
    safeUrl(value) {
      try {
        const url = new URL(value);
        return ['http:', 'https:'].includes(url.protocol) ? url.href : '#';
      } catch { return '#'; }
    },
    displayDate: value => value || '未设置',
    pageHead: () => '<header>资源收藏</header>',
    button: () => '<button>添加资源</button>',
  };
  vm.createContext(context);
  vm.runInContext(`${resourceListSource}\n${resourceDetailSource}`, context);
  return context;
}

const sample = {
  id: 'resource-1',
  title: 'Supabase 文档',
  url: 'https://supabase.com/docs',
  category: '官方文档',
  tag: '开发',
  desc: '项目数据库与认证参考。',
  createdAt: '2026-12-01T09:30:00.000Z',
};

test('resource list provides view, edit and external-open actions for every saved resource', () => {
  const context = renderContext([sample]);
  const html = context.renderResources();
  assert.match(html, /data-action="view-resource" data-id="resource-1"/);
  assert.match(html, /data-action="edit-resource" data-id="resource-1"/);
  assert.match(html, /href="https:\/\/supabase\.com\/docs"[^>]*target="_blank"/);
  assert.match(html, /官方文档/);
});

test('resource details render safely with description, category, tag and working URL', () => {
  const context = renderContext([sample]);
  const html = context.renderResourceDetailModal();
  assert.match(html, /role="dialog"/);
  assert.match(html, /Supabase 文档/);
  assert.match(html, /项目数据库与认证参考。/);
  assert.match(html, /class="pill">官方文档<\/span>/);
  assert.match(html, /class="resource-detail-url" href="https:\/\/supabase\.com\/docs"/);
  assert.match(html, /data-action="delete-item" data-type="resource" data-id="resource-1"/);
  assert.match(html, /data-action="edit-resource" data-id="resource-1"/);
});

test('resource edit modal keeps current category and exposes save, cancel and delete controls', () => {
  const legacy = { ...sample, category: '工具与调试' };
  const context = renderContext([legacy], { resourceMode: 'edit' });
  const html = context.renderResourceDetailModal();
  assert.match(html, /data-form="resource-edit" data-id="resource-1"/);
  assert.match(html, /<option selected>工具与调试<\/option>/);
  assert.match(html, /name="title"[^>]*value="Supabase 文档"/);
  assert.match(html, /name="url"[^>]*value="https:\/\/supabase\.com\/docs"/);
  assert.match(html, /data-action="view-resource" data-id="resource-1">取消修改/);
  assert.match(html, /type="submit"/);
  assert.match(html, /data-action="delete-item" data-type="resource"/);
});

test('legacy and custom resource categories remain visible as filter chips', () => {
  const context = renderContext([
    sample,
    { ...sample, id: 'resource-2', title: '旧工具', category: '工具与调试' },
    { ...sample, id: 'resource-3', title: '生活服务', category: '生活服务' },
  ]);
  const html = context.renderResources();
  assert.match(html, /data-filter="工具与调试"/);
  assert.match(html, /data-filter="生活服务"/);
  context.ui.resourceFilter = '工具与调试';
  const filtered = context.renderResources();
  assert.match(filtered, /旧工具/);
  assert.doesNotMatch(filtered, /Supabase 文档/);
  assert.doesNotMatch(filtered, /<h3>生活服务<\/h3>/);
});

test('missing resource id closes the stale detail dialog without throwing', () => {
  const context = renderContext([sample], { resourceId: 'missing-resource' });
  assert.equal(context.renderResourceDetailModal(), '');
  assert.equal(context.ui.modal, null);
  assert.equal(context.ui.resourceId, null);
});

test('resource edit handler only switches to details after a successful save and rolls back on failure', () => {
  const submitStart = app.indexOf("document.addEventListener('submit'");
  const submitEnd = app.indexOf("document.addEventListener('change'", submitStart);
  assert.ok(submitStart >= 0 && submitEnd > submitStart);
  const handler = app.slice(submitStart, submitEnd);
  const editStart = handler.indexOf("if(type==='resource-edit')");
  const editEnd = handler.indexOf("if(type==='resource')", editStart);
  assert.ok(editStart >= 0 && editEnd > editStart);
  const branch = handler.slice(editStart, editEnd);
  assert.match(branch, /Object\.assign\(resource,\{title,url,category:val\('category'\)\|\|'自定义',tag:val\('tag'\),desc:val\('desc'\),updatedAt:new Date\(\)\.toISOString\(\)\}\)/);
  assert.match(branch, /if\(!save\(\)\)[\s\S]*?Object\.assign\(resource,previous\);return;/);
  assert.ok(branch.indexOf('if(!save())') < branch.indexOf("ui.resourceMode='view'"));
  assert.ok(branch.indexOf('if(!save())') < branch.indexOf("showToast('资源已更新')"));
});

test('resource view and edit actions are connected to the resource detail renderer', () => {
  assert.match(app, /if\(a==='view-resource'\)\{ui\.resourceId=el\.dataset\.id;ui\.resourceMode='view';ui\.modal='resource-detail';renderModalApp\(\);return;\}/);
  assert.match(app, /if\(a==='edit-resource'\)\{ui\.resourceId=el\.dataset\.id\|\|ui\.resourceId;ui\.resourceMode='edit';ui\.modal='resource-detail';renderModalApp\(\);return;\}/);
  assert.match(app, /if\(type==='resource-detail'\)return renderResourceDetailModal\(\)/);
  assert.ok(resourceDetailSource.includes('function renderResourceDetailModal()'));
});
