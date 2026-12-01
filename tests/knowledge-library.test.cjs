const test = require('node:test');
const assert = require('node:assert/strict');

async function createRenderer(notes) {
  const { createViewRenderers } = await import('../views/page-renderers.mjs');
  const state = { notes, resources: [], records: [] };
  const ui = { page: 'knowledge', knowledgeCategory: '' };
  const context = {
    getState: () => state,
    getUi: () => ui,
    getWorkspaceRecovery: () => ({ active: false }),
    getKnowledgeDetailWidth: () => 1080,
    KNOWLEDGE_DETAIL_WIDTH_MAX: 1480,
    KNOWLEDGE_DETAIL_WIDTH_MIN: 720,
    SVG: {},
    displayDate: value => value || '未设置',
    esc(value = '') {
      return String(value).replace(/[&<>"']/g, character => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
      }[character]));
    },
    icon: () => '<svg></svg>',
    navigate: () => {}, rememberRichEditorSelection: () => {},
    restoreRichEditorSelection: () => {}, safeUrl: value => value, save: () => true,
    showToast: () => {}, stampDate: () => ({ day: '01', month: '1月' }),
    todayStr: () => '2026-12-01',
    updateRichEditorHidden: () => {}, button: () => '<button>新建</button>',
    pageHead: () => '<header>我的知识库</header>'
  };
  return { views: createViewRenderers(context), state, ui };
}

test('knowledge library groups cards and exposes dynamic category counts', async () => {
  const { views } = await createRenderer([
    { id: 'n1', title: 'DMA', category: '驱动', content: 'DMA 内容', createdAt: '2026-11-20' },
    { id: 'n2', title: 'Cache', category: 'C 语言', content: 'Cache 内容', createdAt: '2026-11-22' },
    { id: 'n3', title: 'ISR', category: '驱动', content: 'ISR 内容', createdAt: '2026-11-21' },
    { id: 'n4', title: '随手记', category: '', content: '未分类内容', createdAt: '2026-11-19' },
  ]);
  const html = views.renderKnowledge();
  assert.equal((html.match(/class="knowledge-category-section"/g) || []).length, 3);
  assert.equal((html.match(/class="note-card"/g) || []).length, 4);
  assert.match(html, /data-category="驱动"[^>]*>驱动 <span>2<\/span>/);
  assert.match(html, /data-category="C 语言"[^>]*>C 语言 <span>1<\/span>/);
  assert.match(html, /<h2>未分类<\/h2>/);
  assert.match(html, /当前显示 <strong>4<\/strong> \/ 4 张/);
});

test('selecting a category limits the rendered card group without hiding other filter options', async () => {
  const { views, ui } = await createRenderer([
    { id: 'n1', title: 'DMA', category: '驱动', content: 'DMA 内容', createdAt: '2026-11-20' },
    { id: 'n2', title: 'Cache', category: 'C 语言', content: 'Cache 内容', createdAt: '2026-11-22' },
    { id: 'n3', title: 'ISR', category: '驱动', content: 'ISR 内容', createdAt: '2026-11-21' },
  ]);
  ui.knowledgeCategory = '驱动';
  const html = views.renderKnowledge();
  assert.equal((html.match(/class="knowledge-category-section"/g) || []).length, 1);
  assert.equal((html.match(/class="note-card"/g) || []).length, 2);
  assert.match(html, /<h2>驱动<\/h2>/);
  assert.match(html, /当前显示 <strong>2<\/strong> \/ 3 张/);
  assert.match(html, /data-category="C 语言"/);
});

test('empty categories are safely presented as uncategorized', async () => {
  const { views } = await createRenderer([
    { id: 'n1', title: 'No category', category: '   ', content: 'body', createdAt: '2026-11-20' },
  ]);
  const html = views.renderKnowledge();
  assert.match(html, /<h2>未分类<\/h2>/);
  assert.match(html, /data-category="未分类"/);
});

test('a removed category selection falls back to all cards', async () => {
  const { views, ui } = await createRenderer([
    { id: 'n1', title: 'DMA', category: '驱动', content: 'DMA 内容', createdAt: '2026-11-20' },
  ]);
  ui.knowledgeCategory = '已经删除的分类';
  const html = views.renderKnowledge();
  assert.equal(ui.knowledgeCategory, '');
  assert.equal((html.match(/class="knowledge-category-section"/g) || []).length, 1);
  assert.match(html, /当前显示 <strong>1<\/strong> \/ 1 张/);
});
