const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync(require.resolve('../sync-client.js'), 'utf8');
const start = source.indexOf('  function getPushRetryDelay(');
const end = source.indexOf('\n  function schedulePush(', start);
assert.ok(start >= 0 && end > start, 'retry delay helper must remain discoverable');
const helperSource = source.slice(start, end).replace(/^  /gm, '');
const context = { Math, Number };
vm.createContext(context);
vm.runInContext(helperSource, context);

 test('sync retry uses exponential backoff with jitter and a five-minute ceiling', () => {
  const delay = context.getPushRetryDelay;
  assert.equal(delay(0, 0), 3200);
  assert.equal(delay(0, 1), 4800);
  assert.equal(delay(1, 0.5), 8000);
  assert.equal(delay(20, 1), 300000);
  assert.equal(delay(-1, 0.5), 4000);
});

test('the retry scheduler actually queues another attempt after a simulated transport failure', async () => {
  const scheduleStart = source.indexOf('  function schedulePush(delay) {');
  const pushStart = source.indexOf('  async function pushLocalNow()', scheduleStart);
  const scheduleSource = source.slice(scheduleStart, pushStart);
  const delays = [];
  const context = {
    client: {}, user: { id: 'test-user' }, status: { mode: 'linked', hasLocalChanges: true, error: '' },
    dirty: true, pushTimer: null, pushRetryAttempt: 0, Math, Number, clearTimeout() {},
    setTimeout(callback, delay) { delays.push(delay); context.nextCallback = callback; return delays.length; },
    pushLocalNow() { return Promise.reject(new Error('simulated offline')); },
    getPushRetryDelay() { return 4321; },
    setStatus(mode, message, error) { context.status.mode = mode; context.status.message = message; context.status.error = error.message; },
  };
  vm.createContext(context);
  vm.runInContext(scheduleSource, context);
  context.schedulePush(0);
  assert.deepEqual(delays, [0]);
  context.nextCallback();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(delays, [0, 4321]);
  assert.equal(context.dirty, true);
  assert.equal(context.status.hasLocalChanges, true);
  assert.match(context.status.message, /自动重试/);
  assert.equal(context.status.error, 'simulated offline');
});

test('automatic push failure remains dirty and schedules another retry instead of swallowing the final error', () => {
  const scheduleStart = source.indexOf('  function schedulePush(delay) {');
  const pushStart = source.indexOf('  async function pushLocalNow()', scheduleStart);
  assert.ok(scheduleStart >= 0 && pushStart > scheduleStart);
  const block = source.slice(scheduleStart, pushStart);
  assert.match(block, /pushLocalNow\(\)\.catch\(err\s*=>/);
  assert.match(block, /status\.hasLocalChanges\s*=\s*true/);
  assert.match(block, /pushRetryAttempt\+\+/);
  assert.match(block, /schedulePush\(retryDelay\)/);
  assert.doesNotMatch(block, /catch\(\(\)\s*=>\s*\{\s*\}\)/);
});

test('network recovery and tab visibility wake pending local changes', () => {
  assert.match(source, /window\.addEventListener\('online',[\s\S]*?dirty && status\.mode === 'linked'[\s\S]*?schedulePush\(0\)/);
  assert.match(source, /document\.addEventListener\('visibilitychange',[\s\S]*?!document\.hidden[\s\S]*?dirty && status\.mode === 'linked'[\s\S]*?schedulePush\(0\)/);
});

test('the retry path retains the existing linked-state and revision compare-and-swap guards', () => {
  assert.match(source, /if \(!client \|\| !user \|\| status\.mode !== 'linked' \|\| !dirty\) return;/);
  assert.match(source, /\.eq\('user_id', user\.id\)\.eq\('revision', expectedRevision\)/);
});
