const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const schema = require('../workspace-schema.js');

const appSource = fs.readFileSync(require.resolve('../app.js'), 'utf8');
const normalizerStart = appSource.indexOf('function defaultState()');
const normalizerEnd = appSource.indexOf('\nlet workspaceRecovery', normalizerStart);
const loadStart = appSource.indexOf('function loadState(){');
const loadEnd = appSource.indexOf('\nlet state=loadState();', loadStart);
assert.ok(normalizerStart >= 0 && normalizerEnd > normalizerStart, 'workspace normalizer source must remain discoverable');
assert.ok(loadStart >= 0 && loadEnd > loadStart, 'loadState source must remain discoverable');
const normalizerSource = appSource.slice(normalizerStart, normalizerEnd);
const loadStateSource = appSource.slice(loadStart, loadEnd);

function runLoadState(raw, shouldThrowOnRead = false) {
  const workspaceRecovery = { active: false, raw: null, reason: '', originalExported: false };
  let workspaceLoadedFromStorage = false;
  let persisted = null;
  const sessionStorageRemoved = [];
  const context = {
    STORAGE_KEY: 'embedded-lab-workspace-v1',
    UNDO_STORAGE_KEY: 'embedded-lab-delete-undo-v2',
    LEGACY_UNDO_STORAGE_KEY: 'embedded-lab-delete-undo-v1',
    workspaceRecovery,
    get workspaceLoadedFromStorage() { return workspaceLoadedFromStorage; },
    set workspaceLoadedFromStorage(value) { workspaceLoadedFromStorage = value; },
    window: { EmbeddedWorkspaceSchema: schema },
    JSON,
    Object,
    String,
    uid: prefix => `${prefix}-generated`,
    todayStr: () => '2026-12-02',
    localStorage: {
      getItem() {
        if (shouldThrowOnRead) throw new Error('storage denied');
        return raw;
      },
      setItem(key, value) { persisted = { key, value }; },
    },
    sessionStorage: { removeItem(key) { sessionStorageRemoved.push(key); } },
  };
  vm.createContext(context);
  vm.runInContext(normalizerSource, context);
  vm.runInContext(loadStateSource, context);
  return { state: context.loadState(), recovery: context.workspaceRecovery, persisted, sessionStorageRemoved, workspaceLoadedFromStorage: context.workspaceLoadedFromStorage };
}

test('valid local workspace loads without entering recovery mode', () => {
  const raw = JSON.stringify({ version: 4, profileName: '朋友', records: [], resources: [], notes: [], resourceFilter: '全部' });
  const result = runLoadState(raw);
  assert.equal(result.recovery.active, false);
  assert.equal(result.workspaceLoadedFromStorage, true);
  assert.deepEqual(result.state.records, []);
});


test('loading a valid workspace does not clear the pending delete-undo queue', () => {
  const raw = JSON.stringify({ version: 5, profileName: '朋友', records: [], resources: [], notes: [] });
  const result = runLoadState(raw);
  assert.equal(result.recovery.active, false);
  assert.deepEqual(result.sessionStorageRemoved, [], 'loadState must not erase either current or legacy undo state before restoration');
});

test('an empty browser store is not treated as a persisted workspace for undo restoration', () => {
  const result = runLoadState(null);
  assert.equal(result.recovery.active, false);
  assert.equal(result.workspaceLoadedFromStorage, false);
});

test('malformed JSON is preserved verbatim and enters recovery mode', () => {
  const raw = '{"records": [broken json';
  const result = runLoadState(raw);
  assert.equal(result.recovery.active, true);
  assert.equal(result.recovery.raw, raw);
  assert.match(result.recovery.reason, /JSON|Unexpected|property/i);
});

test('schema-invalid JSON is preserved and enters recovery mode', () => {
  const raw = JSON.stringify({ version: 4, records: [{ id: 'r1', title: 'bad', date: 'not-a-date' }] });
  const result = runLoadState(raw);
  assert.equal(result.recovery.active, true);
  assert.equal(result.recovery.raw, raw);
  assert.match(result.recovery.reason, /records\[0\]\.date/);
});


test('three records with legacy, whitespace-padded and non-string domains load and persist without recovery', () => {
  const raw = JSON.stringify({
    version: 4,
    records: [
      { id: 'r1', title: '事项一', date: '2026-12-01', domain: '项目' },
      { id: 'r2', title: '事项二', date: '2026-12-01', domain: ' 工作 ' },
      { id: 'r3', title: '事项三', date: '2026-12-01', domain: null },
    ],
    resources: [],
    notes: [],
  });
  const result = runLoadState(raw);
  assert.equal(result.recovery.active, false);
  assert.deepEqual(result.state.records.map(record => record.domain), ['学习', '工作', '学习']);
  assert.ok(result.persisted);
  assert.deepEqual(JSON.parse(result.persisted.value).records.map(record => record.domain), ['学习', '工作', '学习']);
});

test('storage read failures enter recovery mode without inventing a source backup', () => {
  const result = runLoadState(null, true);
  assert.equal(result.recovery.active, true);
  assert.equal(result.recovery.raw, null);
  assert.match(result.recovery.reason, /storage denied/);
});


test('legacy record domains are migrated and persisted locally instead of triggering recovery mode', () => {
  const raw = JSON.stringify({
    version: 4,
    profileName: '朋友',
    records: [
      { id: 'r1', title: '事项一', date: '2026-12-01', domain: '项目' },
      { id: 'r2', title: '事项二', date: '2026-12-01', domain: '个人' },
      { id: 'r3', title: '事项三', date: '2026-12-01', domain: '日常' },
    ],
    resources: [],
    notes: [],
    resourceFilter: '全部',
  });
  const result = runLoadState(raw);
  assert.equal(result.recovery.active, false);
  assert.deepEqual(result.state.records.map(record => record.domain), ['学习', '学习', '学习']);
  assert.ok(result.persisted, 'normalized workspace should be written back to localStorage');
  assert.deepEqual(JSON.parse(result.persisted.value).records.map(record => record.domain), ['学习', '学习', '学习']);
});
