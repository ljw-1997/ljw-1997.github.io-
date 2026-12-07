const test = require('node:test');
const assert = require('node:assert/strict');
const schema = require('../workspace-schema.js');

function validWorkspace(overrides = {}) {
  return {
    version: 4,
    profileName: '朋友',
    records: [{ id: 'record-1', title: '本周项目复盘', date: '2026-11-23', minutes: 35, domain: '工作', category: '项目' }],
    resources: [{ id: 'resource-1', title: '项目协作工具', url: 'https://example.com/' }],
    notes: [{ id: 'note-1', title: '复盘方法', content: '<p>记录结果与改进点</p>' }],
    resourceFilter: '全部',
    ...overrides,
  };
}

test('accepts an older structurally valid workspace', () => {
  assert.deepEqual(schema.validate(validWorkspace()), []);
});

test('accepts older general workspaces without an explicit domain field', () => {
  const legacy = { version: 3, records: [{ id: 'r1', title: '旧记录', date: '2026-11-23' }], resources: [], notes: [] };
  assert.deepEqual(schema.validate(legacy), []);
});

test('rejects invalid record dates and non-finite durations', () => {
  const issues = schema.validate(validWorkspace({
    records: [{ id: 'r1', title: 'bad record', date: '23/11/2026', minutes: Infinity }],
  }));
  assert.ok(issues.some(message => message.includes('records[0].date')));
  assert.ok(issues.some(message => message.includes('records[0].minutes')));
});

test('rejects calendar-invalid dates even when their format looks correct', () => {
  const issues = schema.validate(validWorkspace({
    records: [{ id: 'r1', title: 'bad calendar date', date: '2026-02-31', minutes: 20 }],
  }));
  assert.ok(issues.some(message => message.includes('records[0].date')));
});

test('allows legacy record domains through schema gate so app migration can canonicalize them', () => {
  const issues = schema.validate(validWorkspace({
    records: [{ id: 'r1', title: 'legacy domain', date: '2026-11-23', domain: '课程' }],
  }));
  assert.deepEqual(issues, []);
});

test('rejects non-HTTP resource URLs', () => {
  const issues = schema.validate(validWorkspace({
    resources: [{ id: 'resource-1', title: 'unsafe', url: 'javascript:alert(1)' }],
  }));
  assert.ok(issues.some(message => message.includes('resources[0].url')));
});

test('rejects duplicate IDs within a collection', () => {
  const issues = schema.validate(validWorkspace({
    notes: [
      { id: 'duplicate', title: 'one' },
      { id: 'duplicate', title: 'two' },
    ],
  }));
  assert.ok(issues.some(message => message.includes('notes[1].id')));
});

test('rejects invalid workspace collection types', () => {
  const issues = schema.validate(validWorkspace({ notes: {} }));
  assert.ok(issues.some(message => message.includes('notes')));
});

test('rejects empty objects masquerading as workspaces', () => {
  assert.ok(schema.validate({}).some(message => message.includes('workspace')));
});

test('ignores obsolete unknown properties rather than validating retired data', () => {
  const input = validWorkspace({
    completedLessons: 'malformed legacy field',
    customCourses: [{ id: '', lessons: 'malformed' }],
    courseEdits: 99,
    lessonEdits: null,
    readingPosition: { anything: true },
  });
  assert.deepEqual(schema.validate(input), []);
});

test('unwraps valid backup envelopes and rejects an invalid state payload', () => {
  const payload = validWorkspace();
  assert.deepEqual(schema.unwrapBackup({ app: 'zhixing-workspace', version: 4, state: payload }), payload);
  assert.throws(() => schema.unwrapBackup({ app: 'zhixing-workspace', version: 4, state: [] }), /state/);
});


test('schema permits legacy domain values while retaining strict validation for other record fields', () => {
  const issues = schema.validate(validWorkspace({
    records: [{ id: 'r1', title: 'legacy', date: '2026-11-23', domain: { old: true } }],
  }));
  assert.deepEqual(issues, []);
});


test('validates v5 ledger people, categories, reusable items, and cent-based transactions', () => {
  const issues = schema.validate(validWorkspace({
    version: 5,
    ledgerPeople: [{ id: 'person-1', name: '我' }],
    ledgerCategories: [{ id: 'cat-food', name: '餐饮', type: 'expense', color: '#d89b65' }],
    ledgerItems: [{ id: 'item-breakfast', name: '早餐', type: 'expense', categoryId: 'cat-food', categoryName: '餐饮' }],
    ledgerTransactions: [{
      id: 'tx-1', date: '2026-12-04', type: 'expense', amountCents: 1280,
      personId: 'person-1', personName: '我', itemId: 'item-breakfast', itemName: '早餐',
      categoryId: 'cat-food', categoryName: '餐饮', note: '豆浆和包子'
    }]
  }));
  assert.deepEqual(issues, []);
});

test('rejects invalid ledger amounts, dates, and transaction types', () => {
  const issues = schema.validate(validWorkspace({
    ledgerTransactions: [{
      id: 'tx-bad', date: '2026-02-31', type: 'transfer', amountCents: 1.5,
      personId: 'p1', personName: '我', itemName: '事项', categoryId: 'c1', categoryName: '其他'
    }]
  }));
  assert.ok(issues.some(message => message.includes('ledgerTransactions[0].date')));
  assert.ok(issues.some(message => message.includes('ledgerTransactions[0].type')));
  assert.ok(issues.some(message => message.includes('ledgerTransactions[0].amountCents')));
});

test('allows rich-text content up to 2 MB for bounded offline media Data URLs', () => {
  const content = 'x'.repeat(1500000);
  assert.deepEqual(schema.validate(validWorkspace({
    records: [{ id: 'r-media', title: '离线媒体正文', date: '2026-12-07', content }],
    notes: [{ id: 'n-media', title: '离线媒体卡片', content }],
  })), []);
});

test('rejects rich-text content exceeding the 2 MB safety ceiling', () => {
  const content = 'x'.repeat(2000001);
  const issues = schema.validate(validWorkspace({
    notes: [{ id: 'n-too-large', title: '过大正文', content }],
  }));
  assert.ok(issues.some(message => message.includes('notes[0].content')));
});
