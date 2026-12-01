const test = require('node:test');
const assert = require('node:assert/strict');
const schema = require('../workspace-schema.js');

function validWorkspace(overrides = {}) {
  return {
    version: 5,
    profileName: '自己',
    mediaFormat: 1,
    records: [{ id: 'record-1', title: '工作复盘', date: '2026-11-23', minutes: 35, domain: 'work', category: '项目' }],
    resources: [{ id: 'resource-1', title: '官方文档', url: 'https://example.com/' }],
    notes: [{ id: 'note-1', title: '知识卡片', content: '<p>...</p>' }],
    importedKnowledgeSets: [],
    ...overrides,
  };
}

test('accepts a valid v5 work-life workspace with all three domains', () => {
  const candidate = validWorkspace({ records: ['work','study','life'].map((domain, i) => ({ id: `r${i}`, title: domain, date: '2026-11-23', minutes: 25, domain })) });
  assert.deepEqual(schema.validate(candidate), []);
});

test('accepts legacy workspaces for migration before validation', () => {
  const legacy = { records: [], resources: [], notes: [], completedLessons: [] };
  assert.deepEqual(schema.validate(legacy), []);
});

test('rejects invalid record dates, negative/non-finite durations and invalid domains', () => {
  const issues = schema.validate(validWorkspace({
    records: [
      { id: 'r1', title: 'bad date', date: '23/11/2026', minutes: Infinity, domain: 'work' },
      { id: 'r2', title: 'negative', date: '2026-11-23', minutes: -1, domain: 'study' },
      { id: 'r3', title: 'bad domain', date: '2026-11-23', minutes: 10, domain: 'hobby' }
    ]
  }));
  assert.ok(issues.some(message => message.includes('records[0].date')));
  assert.ok(issues.some(message => message.includes('records[0].minutes')));
  assert.ok(issues.some(message => message.includes('records[1].minutes')));
  assert.ok(issues.some(message => message.includes('records[2].domain')));
});

test('rejects calendar-invalid dates even when their format looks correct', () => {
  const issues = schema.validate(validWorkspace({ records: [{ id: 'r1', title: 'bad date', date: '2026-02-31', minutes: 20, domain: 'life' }] }));
  assert.ok(issues.some(message => message.includes('records[0].date')));
});

test('rejects non-HTTP resource URLs', () => {
  const issues = schema.validate(validWorkspace({ resources: [{ id: 'resource-1', title: 'unsafe', url: 'javascript:alert(1)' }] }));
  assert.ok(issues.some(message => message.includes('resources[0].url')));
});

test('rejects duplicate IDs within a collection', () => {
  const issues = schema.validate(validWorkspace({ notes: [{ id: 'duplicate', title: 'one' }, { id: 'duplicate', title: 'two' }] }));
  assert.ok(issues.some(message => message.includes('notes[1].id')));
});

test('rejects invalid collection types and empty workspace markers', () => {
  assert.ok(schema.validate(validWorkspace({ notes: {} })).some(message => message.includes('notes')));
  assert.ok(schema.validate({}).some(message => message.includes('workspace')));
});

test('unwraps valid backup envelopes and rejects invalid state payloads', () => {
  const payload = validWorkspace();
  assert.deepEqual(schema.unwrapBackup({ app: 'worklife-hub', version: 5, state: payload }), payload);
  assert.throws(() => schema.unwrapBackup({ app: 'worklife-hub', version: 5, state: [] }), /state/);
});

test('legacy map/course properties are not part of the current schema contract', () => {
  const candidate = validWorkspace({ completedLessons: ['obsolete'], customCourses: [{ id: 'old' }] });
  assert.deepEqual(schema.validate(candidate), [], 'legacy properties are removed by the version migration before persistence');
});
