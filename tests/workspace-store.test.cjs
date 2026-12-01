const test = require('node:test');
const assert = require('node:assert/strict');

async function loadFactory() {
  const module = await import('../core/workspace-store.mjs');
  return module.createWorkspaceStore;
}

class MemoryStorage {
  constructor(entries = {}) {
    this.values = new Map(Object.entries(entries));
    this.failRead = null;
    this.failWrite = null;
  }
  getItem(key) {
    if (this.failRead) throw this.failRead;
    return this.values.has(key) ? this.values.get(key) : null;
  }
  setItem(key, value) {
    if (this.failWrite) throw this.failWrite;
    this.values.set(key, String(value));
  }
}

class FakeEventTarget {
  constructor() { this.listeners = new Map(); }
  addEventListener(type, callback) {
    const entries = this.listeners.get(type) || [];
    entries.push(callback);
    this.listeners.set(type, entries);
  }
  dispatch(type, event) {
    for (const callback of this.listeners.get(type) || []) callback(event);
  }
}

class FakeBroadcastChannel {
  static channels = [];
  constructor(name) {
    this.name = name;
    this.listeners = new Map();
    this.closed = false;
    FakeBroadcastChannel.channels.push(this);
  }
  addEventListener(type, callback) {
    const entries = this.listeners.get(type) || [];
    entries.push(callback);
    this.listeners.set(type, entries);
  }
  postMessage(data) {
    for (const channel of FakeBroadcastChannel.channels) {
      if (channel !== this && channel.name === this.name && !channel.closed) {
        for (const callback of channel.listeners.get('message') || []) callback({ data });
      }
    }
  }
  close() { this.closed = true; }
}

function validState(extra = {}) {
  return { version: 4, profileName: 'Learner', records: [], ...extra };
}

function createStore(createWorkspaceStore, storage, options = {}) {
  const eventTarget = options.eventTarget || new FakeEventTarget();
  let recovery = Boolean(options.recovery);
  const store = createWorkspaceStore({
    storageKey: 'workspace',
    storage,
    eventTarget,
    BroadcastChannelCtor: options.BroadcastChannelCtor,
    tabId: options.tabId,
    isRecoveryMode: () => recovery,
    onStale: options.onStale || (() => {}),
    onUpgradeWriteFailure: options.onUpgradeWriteFailure || (() => {})
  });
  return { store, eventTarget, setRecovery: value => { recovery = value; } };
}

test('loads a missing workspace from a fresh default state', async () => {
  const createWorkspaceStore = await loadFactory();
  const { store } = createStore(createWorkspaceStore, new MemoryStorage());
  const loaded = store.load({ defaultState: () => validState(), normalize: value => value });
  assert.deepEqual(loaded.state, validState());
  assert.equal(loaded.recovery.active, false);
  assert.equal(store.getLastPersistedSerialized(), null);
});

test('malformed JSON is preserved verbatim in recovery mode', async () => {
  const createWorkspaceStore = await loadFactory();
  const raw = '{broken workspace';
  const { store } = createStore(createWorkspaceStore, new MemoryStorage({ workspace: raw }));
  const loaded = store.load({ defaultState: () => validState(), normalize: value => value });
  assert.equal(loaded.recovery.active, true);
  assert.equal(loaded.recovery.raw, raw);
  assert.equal(loaded.state.profileName, 'Learner');
});

test('normalizes and commits a migrated workspace before exposing the migrated snapshot', async () => {
  const createWorkspaceStore = await loadFactory();
  const storage = new MemoryStorage({ workspace: JSON.stringify({ version: 1, old: true }) });
  const { store } = createStore(createWorkspaceStore, storage);
  const loaded = store.load({
    defaultState: () => validState(),
    normalize: value => ({ version: 4, profileName: value.profileName || 'Migrated', records: [] })
  });
  assert.equal(loaded.state.version, 4);
  assert.deepEqual(JSON.parse(storage.getItem('workspace')), loaded.state);
  assert.equal(store.getLastPersistedSerialized(), storage.getItem('workspace'));
  assert.equal(loaded.recovery.active, false);
});

test('storage boundary passes complete legacy snapshots to the application normalizer', async () => {
  const createWorkspaceStore = await loadFactory();
  const snapshot = {
    version: 1,
    tasks: [{ id: 'legacy-task' }],
    learningPathEdits: { old: true },
    profileName: 'Legacy'
  };
  const storage = new MemoryStorage({ workspace: JSON.stringify(snapshot) });
  const { store } = createStore(createWorkspaceStore, storage);
  let normalizedInput = null;
  const loaded = store.load({
    defaultState: () => validState(),
    normalize: value => {
      normalizedInput = value;
      return { version: 5, profileName: value.profileName, records: [] };
    }
  });
  assert.deepEqual(normalizedInput, snapshot);
  assert.equal(loaded.state.profileName, 'Legacy');
  assert.equal(Object.hasOwn(loaded.state, 'tasks'), false);
  assert.equal(Object.hasOwn(loaded.state, 'learningPathEdits'), false);
});

test('failed schema-upgrade write keeps the exact original workspace bytes', async () => {
  const createWorkspaceStore = await loadFactory();
  const raw = JSON.stringify({ version: 1, legacy: true });
  const storage = new MemoryStorage({ workspace: raw });
  storage.failWrite = Object.assign(new Error('quota full'), { name: 'QuotaExceededError' });
  let upgradeFailure = null;
  const { store } = createStore(createWorkspaceStore, storage, {
    onUpgradeWriteFailure: error => { upgradeFailure = error; }
  });
  const loaded = store.load({
    defaultState: () => validState(),
    normalize: () => validState({ migrated: true })
  });
  assert.equal(loaded.state.migrated, true);
  assert.equal(storage.getItem('workspace'), raw);
  assert.equal(upgradeFailure.name, 'QuotaExceededError');
  assert.equal(loaded.recovery.active, false);
});

test('refuses a stale tab write after another tab has saved a newer snapshot', async () => {
  const createWorkspaceStore = await loadFactory();
  FakeBroadcastChannel.channels = [];
  const storage = new MemoryStorage({ workspace: JSON.stringify(validState()) });
  let staleNotices = 0;
  const a = createStore(createWorkspaceStore, storage, { BroadcastChannelCtor: FakeBroadcastChannel, tabId: 'A' });
  const b = createStore(createWorkspaceStore, storage, { BroadcastChannelCtor: FakeBroadcastChannel, tabId: 'B', onStale: () => staleNotices++ });
  const loadOptions = { defaultState: () => validState(), normalize: value => value };
  a.store.load(loadOptions);
  b.store.load(loadOptions);
  a.store.initializeCrossTabCoordination();
  b.store.initializeCrossTabCoordination();

  const newer = JSON.stringify(validState({ profileName: 'Saved in A' }));
  assert.equal(a.store.persistSerialized(newer), true);
  assert.equal(b.store.isStale(), true);
  assert.equal(staleNotices, 1);
  assert.equal(b.store.persistSerialized(JSON.stringify(validState({ profileName: 'Stale B' }))), false);
  assert.deepEqual(JSON.parse(storage.getItem('workspace')), JSON.parse(newer));
  a.store.close();
  b.store.close();
});

test('storage events mark the current tab stale when BroadcastChannel is unavailable', async () => {
  const createWorkspaceStore = await loadFactory();
  const storage = new MemoryStorage({ workspace: JSON.stringify(validState()) });
  let staleNotices = 0;
  const { store, eventTarget } = createStore(createWorkspaceStore, storage, { onStale: () => staleNotices++ });
  store.load({ defaultState: () => validState(), normalize: value => value });
  store.initializeCrossTabCoordination();
  eventTarget.dispatch('storage', { key: 'workspace', newValue: JSON.stringify(validState({ profileName: 'Other tab' })) });
  assert.equal(store.isStale(), true);
  assert.equal(staleNotices, 1);
  store.close();
});

test('records storage write errors and does not advance the last committed snapshot', async () => {
  const createWorkspaceStore = await loadFactory();
  const storage = new MemoryStorage({ workspace: JSON.stringify(validState()) });
  const { store } = createStore(createWorkspaceStore, storage);
  store.load({ defaultState: () => validState(), normalize: value => value });
  const original = store.getLastPersistedSerialized();
  storage.failWrite = Object.assign(new Error('quota full'), { name: 'QuotaExceededError' });
  assert.equal(store.persistSerialized(JSON.stringify(validState({ profileName: 'Not saved' }))), false);
  assert.equal(store.getLastError().name, 'QuotaExceededError');
  assert.equal(store.getLastPersistedSerialized(), original);
  assert.equal(storage.getItem('workspace'), original);
});

test('recovery mode blocks ordinary writes but permits an explicit recovery commit', async () => {
  const createWorkspaceStore = await loadFactory();
  const storage = new MemoryStorage({ workspace: JSON.stringify(validState()) });
  const context = createStore(createWorkspaceStore, storage, { recovery: true });
  context.store.load({ defaultState: () => validState(), normalize: value => value });
  const replacement = JSON.stringify(validState({ profileName: 'Recovered' }));
  assert.equal(context.store.persistSerialized(replacement), false);
  assert.equal(context.store.persistSerialized(replacement, { allowRecovery: true }), true);
  assert.deepEqual(JSON.parse(storage.getItem('workspace')), JSON.parse(replacement));
});
