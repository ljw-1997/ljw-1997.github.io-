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

test('accepts a structurally valid v4 workspace', () => {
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


test('rejects future workspace versions to prevent old clients from truncating newer data', () => {
  assert.ok(schema.validate(validWorkspace({ version: 5 })).some(message => message.includes('高于当前客户端支持的 v4')));
  assert.throws(() => schema.unwrapBackup({ app: 'zhixing-workspace', version: 5, state: validWorkspace() }), /高于当前客户端支持的 v4/);
  assert.throws(() => schema.unwrapBackup({ app: 'zhixing-workspace', version: 4, state: validWorkspace({ version: 5 }) }), /高于当前客户端支持的 v4/);
});

test('allows bounded legacy Base64 media content to load for IndexedDB migration but keeps a hard ceiling', () => {
  const oversizedLegacy = 'data:image/png;base64,' + 'A'.repeat(1_050_000);
  assert.deepEqual(schema.validate(validWorkspace({ notes: [{ id: 'legacy-media', title: 'legacy', content: `<p><img src="${oversizedLegacy}"></p>` }] })), []);
  const tooLarge = 'data:image/png;base64,' + 'A'.repeat(8_100_000);
  assert.ok(schema.validate(validWorkspace({ notes: [{ id: 'too-large', title: 'legacy', content: `<p><img src="${tooLarge}"></p>` }] })).some(message => message.includes('8,000,000')));
});
