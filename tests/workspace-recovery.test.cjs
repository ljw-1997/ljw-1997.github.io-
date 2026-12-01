const test = require('node:test');
const assert = require('node:assert/strict');
const schema = require('../workspace-schema.js');

class MemoryStorage {
  constructor(raw, shouldThrowOnRead = false) {
    this.raw = raw;
    this.shouldThrowOnRead = shouldThrowOnRead;
  }
  getItem() {
    if (this.shouldThrowOnRead) throw new Error('storage denied');
    return this.raw;
  }
  setItem(_key, value) { this.raw = String(value); }
}

async function runLoadState(raw, shouldThrowOnRead = false) {
  const { createWorkspaceStore } = await import('../core/workspace-store.mjs');
  const storage = new MemoryStorage(raw, shouldThrowOnRead);
  const store = createWorkspaceStore({ storageKey: 'embedded-lab-workspace-v1', storage });
  const result = store.load({
    defaultState: () => ({ version: 3, records: [], resources: [], notes: [] }),
    normalize(candidate, strict) {
      const copy = JSON.parse(JSON.stringify(candidate));
      if (strict) {
        const errors = schema.validate(copy);
        if (errors.length) throw new Error(errors.slice(0, 5).join('; '));
      }
      return copy;
    }
  });
  return result;
}

test('valid local workspace loads without entering recovery mode', async () => {
  const raw = JSON.stringify({ version: 3, records: [], resources: [], notes: [] });
  const result = await runLoadState(raw);
  assert.equal(result.recovery.active, false);
  assert.deepEqual(result.state.records, []);
});

test('malformed JSON is preserved verbatim and enters recovery mode', async () => {
  const raw = '{"records": [broken json';
  const result = await runLoadState(raw);
  assert.equal(result.recovery.active, true);
  assert.equal(result.recovery.raw, raw);
  assert.match(result.recovery.reason, /JSON|Unexpected|property/i);
});

test('schema-invalid JSON is preserved and enters recovery mode', async () => {
  const raw = JSON.stringify({ version: 3, records: [{ id: 'r1', title: 'bad', date: 'not-a-date' }] });
  const result = await runLoadState(raw);
  assert.equal(result.recovery.active, true);
  assert.equal(result.recovery.raw, raw);
  assert.match(result.recovery.reason, /records\[0\]\.date/);
});

test('storage read failures enter recovery mode without inventing a source backup', async () => {
  const result = await runLoadState(null, true);
  assert.equal(result.recovery.active, true);
  assert.equal(result.recovery.raw, null);
  assert.match(result.recovery.reason, /storage denied/);
});
