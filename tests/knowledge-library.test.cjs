const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const start = app.indexOf('function knowledgeCategoryName(note)');
const end = app.indexOf('\nlet usageMonitorTimer', start);
assert.ok(start >= 0 && end > start, 'knowledge renderer source must remain discoverable');
const rendererSource = app.slice(start, end);

function createRenderer(notes) {
  const context = {
    state: { notes },
    ui: { knowledgeCategory: '' },
    esc(value = '') {
      return String(value).replace(/[&<>"']/g, character => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
      }[character]));
    },
    icon: () => '<svg></svg>',
    knowledgeExcerpt: value => String(value || ''),
    displayDate: value => value || '未设置',
    pageHead: () => '<header>我的知识库</header>',
    button: () => '<button>新建</button>',
  };
  vm.createContext(context);
  vm.runInContext(rendererSource, context);
  return context;
}

test('knowledge library groups cards and exposes dynamic category counts', () => {
  const context = createRenderer([
    { id: 'n1', title: 'DMA', category: '驱动', content: 'DMA 内容', createdAt: '2026-11-20' },
    { id: 'n2', title: 'Cache', category: 'C 语言', content: 'Cache 内容', createdAt: '2026-11-22' },
    { id: 'n3', title: 'ISR', category: '驱动', content: 'ISR 内容', createdAt: '2026-11-21' },
    { id: 'n4', title: '随手记', category: '', content: '未分类内容', createdAt: '2026-11-19' },
  ]);

  const html = context.renderKnowledge();
  assert.equal((html.match(/class="knowledge-category-section"/g) || []).length, 3);
  assert.equal((html.match(/class="note-card"/g) || []).length, 4);
  assert.match(html, /data-category="驱动"[^>]*>驱动 <span>2<\/span>/);
  assert.match(html, /data-category="C 语言"[^>]*>C 语言 <span>1<\/span>/);
  assert.match(html, /<h2>未分类<\/h2>/);
  assert.match(html, /当前显示 <strong>4<\/strong> \/ 4 张/);
});

test('selecting a category limits the rendered card group without hiding other filter options', () => {
  const context = createRenderer([
    { id: 'n1', title: 'DMA', category: '驱动', content: 'DMA 内容', createdAt: '2026-11-20' },
    { id: 'n2', title: 'Cache', category: 'C 语言', content: 'Cache 内容', createdAt: '2026-11-22' },
    { id: 'n3', title: 'ISR', category: '驱动', content: 'ISR 内容', createdAt: '2026-11-21' },
  ]);

  context.ui.knowledgeCategory = '驱动';
  const html = context.renderKnowledge();
  assert.equal((html.match(/class="knowledge-category-section"/g) || []).length, 1);
  assert.equal((html.match(/class="note-card"/g) || []).length, 2);
  assert.match(html, /<h2>驱动<\/h2>/);
  assert.match(html, /当前显示 <strong>2<\/strong> \/ 3 张/);
  assert.match(html, /data-category="C 语言"/);
});

test('empty categories are safely presented as uncategorized', () => {
  const context = createRenderer([
    { id: 'n1', title: 'No category', category: '   ', content: 'body', createdAt: '2026-11-20' },
  ]);
  const html = context.renderKnowledge();
  assert.match(html, /<h2>未分类<\/h2>/);
  assert.match(html, /data-category="未分类"/);
});


test('a removed category selection falls back to all cards', () => {
  const context = createRenderer([
    { id: 'n1', title: 'DMA', category: '驱动', content: 'DMA 内容', createdAt: '2026-11-20' },
  ]);
  context.ui.knowledgeCategory = '已经删除的分类';
  const html = context.renderKnowledge();
  assert.equal(context.ui.knowledgeCategory, '');
  assert.equal((html.match(/class="knowledge-category-section"/g) || []).length, 1);
  assert.match(html, /当前显示 <strong>1<\/strong> \/ 1 张/);
});
