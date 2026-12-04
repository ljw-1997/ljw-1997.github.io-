const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const schema = require('../workspace-schema.js');

const app = fs.readFileSync(require.resolve('../app.js'), 'utf8');
const start = app.indexOf('function defaultState()');
const end = app.indexOf('\nlet workspaceRecovery', start);
assert.ok(start >= 0 && end > start, 'workspace normalizer source must remain discoverable');
const source = app.slice(start, end);

function createNormalizer() {
  const context = {
    window: { EmbeddedWorkspaceSchema: schema },
    uid: prefix => `${prefix}-generated`,
    todayStr: () => '2026-12-02',
  };
  vm.createContext(context);
  vm.runInContext(source, context);
  return (value, strict = false) => JSON.parse(JSON.stringify(context.normalizeWorkspaceState(value, strict)));
}

test('v5 normalizer keeps the supported workspace collections and preferences', () => {
  const normalize = createNormalizer();
  const clean = normalize({
    version: 3,
    profileName: '知行者',
    resourceFilter: '全部',
    records: [{ id: 'r1', title: '旧记录', date: '2026-11-30', minutes: 25, notes: 'legacy', lessonId: 'l1' }],
    resources: [{ id: 'u1', title: '工具', url: 'https://example.com', legacyCourseId: 'c1' }],
    notes: [{ id: 'n1', title: '经验', content: '<p>保留正文</p>', lessonBody: 'retired' }],
    learningMap: [{ id: 'map-1' }],
    courses: [{ id: 'course-1' }],
    stages: [{ id: 'stage-1' }],
    completedLessons: ['lesson-1'],
    readingPosition: { lessonId: 'lesson-1', offset: 100 },
    undo: [{ type: 'lesson-delete' }],
  });

  assert.deepEqual(Object.keys(clean).sort(), ['ledgerCategories', 'ledgerItems', 'ledgerPeople', 'ledgerTransactions', 'notes', 'profileName', 'records', 'resourceFilter', 'resources', 'version']);
  assert.equal(clean.version, 5);
  assert.equal(clean.profileName, '知行者');
  assert.equal(clean.records[0].domain, '学习', 'older records without a domain remain classified as study');
  assert.equal(clean.ledgerPeople.length, 0);
  assert.equal(clean.ledgerTransactions.length, 0);
  assert.ok(clean.ledgerCategories.some(category => category.name === '餐饮' && category.type === 'expense'), 'v4 data receives default expense categories');
  assert.equal(Object.hasOwn(clean.records[0], 'lessonId'), false);
  assert.equal(Object.hasOwn(clean.resources[0], 'legacyCourseId'), false);
  assert.equal(Object.hasOwn(clean.notes[0], 'lessonBody'), false);
  assert.equal(clean.notes[0].content, '<p>保留正文</p>');
  assert.equal(Object.hasOwn(clean, 'learningMap'), false);
  assert.equal(Object.hasOwn(clean, 'completedLessons'), false);
  assert.equal(Object.hasOwn(clean, 'readingPosition'), false);
});

test('strict v4 backup import migrates to v5 while preserving existing records and media references', () => {
  const normalize = createNormalizer();
  const input = {
    version: 4,
    profileName: '朋友',
    records: [
      { id: 'w', title: '工作事项', date: '2026-12-01', domain: '工作', minutes: 30 },
      { id: 's', title: '学习笔记', date: '2026-12-01', domain: '学习', minutes: 40 },
      { id: 'l', title: '生活安排', date: '2026-12-01', domain: '生活', minutes: 20 },
    ],
    resources: [],
    notes: [{ id: 'n', title: '图片知识卡片', content: '<p><img src="supabase-storage://knowledge-media/00000000-0000-0000-0000-000000000001/image.png"></p>' }],
    courseEdits: [{ id: 'obsolete' }],
    lessonEdits: { old: true },
  };
  const clean = normalize(input, true);
  assert.deepEqual(clean.records.map(record => record.domain), ['工作', '学习', '生活']);
  assert.match(clean.notes[0].content, /supabase-storage:\/\/knowledge-media/);
  assert.equal(Object.hasOwn(clean, 'courseEdits'), false);
  assert.equal(Object.hasOwn(clean, 'lessonEdits'), false);
});

test('unknown record domains safely fall back to study and removed properties are not copied', () => {
  const normalize = createNormalizer();
  const clean = normalize({
    records: [{ id: 'r1', title: '事项', date: '2026-12-02', domain: '课程', minutes: 15, courseId: 'legacy' }],
    resources: [],
    notes: [],
    activeCourse: 'legacy-course',
  });
  assert.equal(clean.records[0].domain, '学习');
  assert.equal(Object.hasOwn(clean.records[0], 'courseId'), false);
  assert.equal(Object.hasOwn(clean, 'activeCourse'), false);
});


test('strict normalization migrates legacy, custom and missing record domains before validation', () => {
  const normalize = createNormalizer();
  const input = {
    version: 4,
    records: [
      { id: 'r1', title: '旧工作记录', date: '2026-12-01', domain: '项目' },
      { id: 'r2', title: '旧个人记录', date: '2026-12-01', domain: '个人' },
      { id: 'r3', title: '旧记录', date: '2026-12-01' },
      { id: 'r4', title: '新工作记录', date: '2026-12-01', domain: '工作' },
      { id: 'r5', title: '新生活记录', date: '2026-12-01', domain: '生活' },
    ],
    resources: [],
    notes: [],
  };

  const clean = normalize(input, true);
  assert.deepEqual(clean.records.map(record => record.domain), ['学习', '学习', '学习', '工作', '生活']);
  assert.deepEqual(input.records.map(record => record.domain), ['项目', '个人', undefined, '工作', '生活'], 'migration must not mutate the source backup');
});


test('strict normalization canonicalizes whitespace, non-string and arbitrary legacy domains before schema validation', () => {
  const normalize = createNormalizer();
  const clean = normalize({
    version: 4,
    records: [
      { id: 'r1', title: '空格领域', date: '2026-12-01', domain: ' 工作 ' },
      { id: 'r2', title: '空值领域', date: '2026-12-01', domain: null },
      { id: 'r3', title: '对象领域', date: '2026-12-01', domain: { legacy: true } },
      { id: 'r4', title: '数字领域', date: '2026-12-01', domain: 42 },
    ],
    resources: [],
    notes: [],
  }, true);
  assert.deepEqual(clean.records.map(record => record.domain), ['工作', '学习', '学习', '学习']);
});

test('strict normalization still rejects unrelated structural errors after domain migration', () => {
  const normalize = createNormalizer();
  assert.throws(() => normalize({
    version: 4,
    records: [{ id: 'r1', title: '', date: '2026-12-01', domain: '旧分类' }],
    resources: [],
    notes: [],
  }, true), /records\[0\]\.title/);
});


test('v4 workspaces migrate to v5 and preserve all valid ledger collections', () => {
  const normalize = createNormalizer();
  const clean = normalize({
    version: 4, profileName: '家庭', records: [], resources: [], notes: [],
    ledgerPeople: [{ id: 'p1', name: '我' }],
    ledgerCategories: [{ id: 'c1', name: '宠物', type: 'expense', color: '#123456' }],
    ledgerItems: [{ id: 'i1', name: '猫粮', type: 'expense', categoryId: 'c1', categoryName: '宠物' }],
    ledgerTransactions: [{ id: 't1', date: '2026-12-04', type: 'expense', amountCents: 3699, personId: 'p1', personName: '我', itemId: 'i1', itemName: '猫粮', categoryId: 'c1', categoryName: '宠物', note: '月度采购' }]
  }, true);
  assert.equal(clean.version, 5);
  assert.equal(clean.ledgerPeople[0].name, '我');
  assert.equal(clean.ledgerCategories[0].name, '宠物');
  assert.equal(clean.ledgerItems[0].name, '猫粮');
  assert.equal(clean.ledgerTransactions[0].amountCents, 3699);
  assert.equal(clean.ledgerTransactions[0].note, '月度采购');
});
