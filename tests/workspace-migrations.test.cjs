const test = require('node:test');
const assert = require('node:assert/strict');
const migrations = require('../workspace-migrations.js');

const legacyV1 = {
  version: 1,
  profileName: '旧工作区',
  tasks: [{ id: 'old-task' }],
  learningPathEdits: { old: { title: 'legacy' } },
  records: [],
  notes: [],
  resources: [],
  completedLessons: []
};

test('v1 workspace upgrades one step at a time to v4 with stable-media marker', () => {
  const result = migrations.migrate(legacyV1);
  assert.equal(result.fromVersion, 1);
  assert.equal(result.toVersion, 4);
  assert.equal(result.state.version, 4);
  assert.equal(result.state.mediaFormat, 1);
  assert.deepEqual(result.state.addedLessons, {});
  assert.deepEqual(result.state.courseEdits, {});
  assert.equal('tasks' in result.state, false);
  assert.equal('learningPathEdits' in result.state, false);
  assert.equal(result.changed, true);
});

test('v3 workspace receives only the v4 media-format marker and input is unchanged', () => {
  const v3 = { version: 3, records: [], resources: [], notes: [], customCourses: [] };
  const before = JSON.stringify(v3);
  const result = migrations.migrate(v3);
  assert.equal(result.state.version, 4);
  assert.equal(result.state.mediaFormat, 1);
  assert.equal(JSON.stringify(v3), before);
});

test('current v4 workspace is stable and does not create a new object mutation', () => {
  const v4 = { version: 4, mediaFormat: 1, records: [], resources: [], notes: [] };
  const result = migrations.migrate(v4);
  assert.equal(result.changed, false);
  assert.deepEqual(result.state, v4);
});

test('future workspace versions are rejected rather than downgraded', () => {
  assert.throws(() => migrations.migrate({ version: 5, records: [], notes: [] }), /高于当前程序支持/);
});

test('migration rejects non-object workspace input', () => {
  assert.throws(() => migrations.migrate([]), /普通 JSON 对象/);
});

test('v2 workspace receives collection defaults before the v3 and v4 steps', () => {
  const result = migrations.migrate({ version: 2, records: [], resources: [], notes: [] });
  assert.equal(result.state.version, 4);
  assert.deepEqual(result.state.completedLessons, []);
  assert.deepEqual(result.state.deletedCourseIds, []);
  assert.deepEqual(result.state.addedLessons, {});
  assert.equal(result.state.mediaFormat, 1);
});

test('migration does not mutate the original nested workspace data', () => {
  const original = { version: 1, notes: [{ id: 'n1', title: 'Keep' }], records: [] };
  const before = JSON.stringify(original);
  migrations.migrate(original);
  assert.equal(JSON.stringify(original), before);
});


test('invalid explicit workspace versions are rejected instead of being treated as v1', () => {
  for (const version of [0, -1, 1.5, '3', null]) {
    assert.throws(() => migrations.migrate({ version, records: [], notes: [] }), /版本号无效/);
  }
});
