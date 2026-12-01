const test = require('node:test');
const assert = require('node:assert/strict');
const migrations = require('../workspace-migrations.js');

const legacyV1 = {
  version: 1,
  profileName: '旧工作区',
  tasks: [{ id: 'old-task' }],
  learningPathEdits: { old: { title: 'legacy' } },
  records: [{ id: 'r1', title: '学习 GPIO', date: '2026-11-23', minutes: 35, category: '嵌入式', content: '原正文', next: '继续练习' }],
  notes: [{ id: 'n1', title: '知识卡片' }],
  resources: [{ id: 'u1', title: '资源' }],
  completedLessons: ['lesson-1'],
  customCourses: [{ id: 'c1' }],
  courseEdits: { c1: { title: 'custom' } },
  courseSearch: 'legacy query'
};

const retiredKeys = [
  'tasks', 'learningPathEdits', 'completedLessons', 'customCourses', 'courseEdits', 'lessonEdits', 'stageEdits',
  'addedLessons', 'deletedCourseIds', 'deletedLessonIds', 'courseFilter', 'courseSearch'
];

test('legacy v1 workspace migrates to v5; old records become study records and course/map state is removed', () => {
  const result = migrations.migrate(legacyV1);
  assert.equal(result.fromVersion, 1);
  assert.equal(result.toVersion, 5);
  assert.equal(result.state.version, 5);
  assert.equal(result.state.mediaFormat, 1);
  assert.equal(result.state.records[0].domain, 'study');
  assert.deepEqual(
    Object.fromEntries(['id','title','date','minutes','category','content','next'].map(k => [k, result.state.records[0][k]])),
    { id: 'r1', title: '学习 GPIO', date: '2026-11-23', minutes: 35, category: '嵌入式', content: '原正文', next: '继续练习' }
  );
  for (const key of retiredKeys) assert.equal(Object.hasOwn(result.state, key), false, `${key} must be removed`);
  assert.equal('tasks' in result.state, false);
  assert.equal('learningPathEdits' in result.state, false);
  assert.equal(result.state.notes[0].title, '知识卡片');
  assert.equal(result.state.resources[0].title, '资源');
  assert.equal(result.changed, true);
});

test('v4 migration preserves valid work and life domains while classifying older/missing domains as study', () => {
  const v4 = {
    version: 4, mediaFormat: 1,
    records: [
      { id: 'w', title: '工作', date: '2026-11-28', domain: 'work' },
      { id: 's', title: '学习', date: '2026-11-29', domain: 'study' },
      { id: 'l', title: '生活', date: '2026-11-30', domain: 'life' },
      { id: 'old', title: '旧记录', date: '2026-11-30' },
      { id: 'bad', title: '异常域', date: '2026-11-30', domain: 'other' }
    ],
    resources: [{ id: 'u', title: '资源' }], notes: [{ id: 'n', title: '笔记' }],
    completedLessons: ['l1'], customCourses: [{ id: 'c1' }],
    courseEdits: {}, lessonEdits: {}, stageEdits: {}, addedLessons: {},
    deletedCourseIds: [], deletedLessonIds: [], courseFilter: '全部', courseSearch: 'old',
    tasks: [{ id: 'legacy-task' }], learningPathEdits: { old: true }
  };
  const before = JSON.stringify(v4);
  const result = migrations.migrate(v4);
  assert.deepEqual(result.state.records.map(r => r.domain), ['work','study','life','study','study']);
  for (const key of retiredKeys) assert.equal(Object.hasOwn(result.state, key), false);
  assert.equal(result.state.resources.length, 1);
  assert.equal(result.state.notes.length, 1);
  assert.equal(JSON.stringify(v4), before, 'migration must not mutate input');
});

test('current v5 workspace is stable', () => {
  const v5 = { version: 5, mediaFormat: 1, records: [], resources: [], notes: [] };
  const result = migrations.migrate(v5);
  assert.equal(result.changed, false);
  assert.deepEqual(result.state, v5);
});

test('future workspace versions are rejected rather than downgraded', () => {
  assert.throws(() => migrations.migrate({ version: 6, records: [], notes: [] }), /高于当前程序支持/);
});

test('migration rejects non-object workspace input', () => {
  assert.throws(() => migrations.migrate([]), /普通 JSON 对象/);
});

test('v2 and v3 workspaces migrate safely through stable media references into v5', () => {
  const v2 = migrations.migrate({ version: 2, records: [], resources: [], notes: [] });
  assert.equal(v2.state.version, 5);
  assert.equal(v2.state.mediaFormat, 1);
  for (const key of retiredKeys) assert.equal(Object.hasOwn(v2.state, key), false);
  const v3 = migrations.migrate({ version: 3, records: [], resources: [], notes: [] });
  assert.equal(v3.state.version, 5);
  assert.equal(v3.state.mediaFormat, 1);
});

test('migration does not mutate original nested user data', () => {
  const original = { version: 4, records: [{ id: 'r', title: 'T', date: '2026-11-28', nested: { keep: true } }], notes: [], resources: [] };
  const before = JSON.stringify(original);
  migrations.migrate(original);
  assert.equal(JSON.stringify(original), before);
});

test('invalid explicit workspace versions are rejected', () => {
  for (const version of [0, -1, 1.5, '3', null]) {
    assert.throws(() => migrations.migrate({ version, records: [], notes: [] }), /版本号无效/);
  }
});
