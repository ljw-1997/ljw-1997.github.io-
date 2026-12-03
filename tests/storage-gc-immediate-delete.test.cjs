const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const sync = fs.readFileSync(path.join(root, 'sync-client.js'), 'utf8');

function extractFunction(source, signature) {
  const start = source.indexOf(signature);
  assert.notEqual(start, -1, `${signature} must exist`);
  const open = source.indexOf('{', start);
  let depth = 0, quote = '', escaped = false;
  for (let i = open; i < source.length; i++) {
    const ch = source[i];
    if (quote) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === quote) quote = '';
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
    if (ch === '{') depth++;
    if (ch === '}' && --depth === 0) return source.slice(start, i + 1);
  }
  throw new Error(`Unclosed function: ${signature}`);
}

test('Storage GC scan lists queued attachments and excludes them from new orphan scheduling', () => {
  const scan = extractFunction(sync, 'async function scanStorageCleanup(');
  const context = extractFunction(sync, 'async function getStorageCleanupContext(');
  assert.match(context, /queuedItemsByPath/);
  assert.match(context, /const queuedItems = Array\.from\(queuedItemsByPath\.values\(\)\)/);
  assert.match(scan, /queuedItems\.filter\(item => byPath\.has\(item\.path\)\)/);
  assert.match(scan, /!referencedPaths\.has\(object\.path\) && !queuedPaths\.has\(object\.path\)/);
  assert.match(scan, /queuedItems: queuedDetails/);
});

test('immediate delete is limited to owner paths that are already in the GC queue', () => {
  const removeStart = sync.indexOf('async function deleteQueuedMediaImmediately(');
  const removeEnd = sync.indexOf('async function cleanupOrphanedStorage(', removeStart);
  const remove = sync.slice(removeStart, removeEnd);
  assert.match(remove, /status\.mode !== 'linked'/);
  assert.match(remove, /path\.startsWith\(ownerPrefix\)/);
  assert.match(remove, /!path\.includes\('\.\.'\)/);
  assert.match(remove, /localQueued\.has\(path\) \|\| dbQueued\.has\(path\)/);
  assert.match(remove, /requested\.length > 100/);
});

test('immediate delete bypasses only the grace period and performs two live-reference checks before Storage removal', () => {
  const removeStart = sync.indexOf('async function deleteQueuedMediaImmediately(');
  const removeEnd = sync.indexOf('async function cleanupOrphanedStorage(', removeStart);
  const remove = sync.slice(removeStart, removeEnd);
  const first = remove.indexOf("getStorageCleanupContext({ protectQueued: false })");
  const second = remove.indexOf("getStorageCleanupContext({ protectQueued: false })", first + 1);
  const storageDelete = remove.indexOf('removeOwnedStoragePaths(safePaths)');
  assert.ok(first >= 0 && second > first && storageDelete > second);
  assert.match(remove, /firstContext\.referencedPaths\.has\(path\)/);
  assert.match(remove, /finalContext\.referencedPaths\.has\(path\)/);
  assert.match(remove, /safePaths = firstEligible\.filter/);
  assert.match(remove, /protectedObjects: protectedPaths\.length/);
});

test('referenced objects are preserved and removed from the queue instead of being deleted later', () => {
  const removeStart = sync.indexOf('async function deleteQueuedMediaImmediately(');
  const removeEnd = sync.indexOf('async function cleanupOrphanedStorage(', removeStart);
  const remove = sync.slice(removeStart, removeEnd);
  assert.match(remove, /const protectedPaths = queuedRequested\.filter/);
  assert.match(remove, /const completed = new Set\(queuedRequested\)/);
  assert.match(remove, /remainingLocal = localQueue\.filter/);
  assert.match(remove, /knowledge_media_gc_queue/);
});

test('settings UI exposes per-file immediate permanent deletion with explicit warning', () => {
  const panel = extractFunction(app, 'function renderStorageCleanupPanel(');
  const action = extractFunction(app, 'async function deleteQueuedStorageImmediately(');
  assert.match(panel, /data-action="delete-queued-storage-now"/);
  assert.match(panel, /立即永久删除/);
  assert.match(action, /confirm\(warning\)/);
  assert.match(action, /其他尚未同步的离线设备引用无法被检测/);
  assert.match(action, /api\.deleteQueuedMediaImmediately\(\[path\]\)/);
});

test('immediate deletion is wired through the delegated settings action and public sync API', () => {
  assert.match(app, /if\(a==='delete-queued-storage-now'\)\{deleteQueuedStorageImmediately\(el\.dataset\.path\|\|''\);return;\}/);
  assert.match(sync, /deleteQueuedMediaImmediately,/);
});

test('V21.0.12 cache-busts local scripts after adding the Storage GC action', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(app, /ZHIXING_APP_VERSION='21\.0\.12'/);
  assert.match(html, /sync-client\.js\?v=21\.0\.12/);
  assert.match(app, /发布说明 · V21\.0\.12/);
});

test('immediate deletion removes an unreferenced queued object and its local queue entry', async () => {
  const removeStart = sync.indexOf('async function deleteQueuedMediaImmediately(');
  const removeEnd = sync.indexOf('async function cleanupOrphanedStorage(', removeStart);
  const source = sync.slice(removeStart, removeEnd);
  const path = '11111111-1111-4111-8111-111111111111/document.pdf';
  let contexts = 0;
  let removed = [];
  let localQueue = [{ userId: '11111111-1111-4111-8111-111111111111', path, reference: `supabase-storage://knowledge-media/${path}` }];
  let dbQuery = 0;
  const client = { from() {
    const query = {
      select() { return this; },
      delete() { return this; },
      eq() { return this; },
      in() {
        dbQuery++;
        return Promise.resolve(dbQuery === 1 ? { data: [{ object_path: path }], error: null } : { error: null });
      }
    };
    return query;
  }};
  const factory = new Function(
    'client','user','status','mediaGcInFlight','readMediaGcQueue','getStorageCleanupContext','listStorageObjectsRecursive','removeOwnedStoragePaths','writeMediaGcQueue','console',
    `${source}; return deleteQueuedMediaImmediately;`
  );
  const run = factory(
    client,
    { id: '11111111-1111-4111-8111-111111111111' },
    { mode: 'linked' },
    false,
    () => localQueue,
    async () => { contexts++; return { queuedPaths: new Set([path]), referencedPaths: new Set() }; },
    async () => [{ path, size: 4096 }],
    async paths => { removed = paths; return paths.length; },
    queue => { localQueue = queue; return true; },
    { warn() {} }
  );
  const result = await run([path]);
  assert.equal(contexts, 2, 'must recheck references twice');
  assert.deepEqual(removed, [path]);
  assert.equal(result.deletedObjects, 1);
  assert.equal(result.deletedBytes, 4096);
  assert.equal(result.protectedObjects, 0);
  assert.equal(localQueue.length, 0);
});

test('immediate deletion preserves a queued object still referenced by the workspace', async () => {
  const removeStart = sync.indexOf('async function deleteQueuedMediaImmediately(');
  const removeEnd = sync.indexOf('async function cleanupOrphanedStorage(', removeStart);
  const source = sync.slice(removeStart, removeEnd);
  const path = '22222222-2222-4222-8222-222222222222/shared.png';
  let removed = false;
  let localQueue = [{ userId: '22222222-2222-4222-8222-222222222222', path }];
  let dbQuery = 0;
  const client = { from() {
    return { select(){return this;}, delete(){return this;}, eq(){return this;}, in(){dbQuery++;return Promise.resolve(dbQuery===1?{data:[{object_path:path}],error:null}:{error:null});} };
  }};
  const factory = new Function('client','user','status','mediaGcInFlight','readMediaGcQueue','getStorageCleanupContext','listStorageObjectsRecursive','removeOwnedStoragePaths','writeMediaGcQueue','console', `${source}; return deleteQueuedMediaImmediately;`);
  const run = factory(
    client,
    { id: '22222222-2222-4222-8222-222222222222' },
    { mode: 'linked' },
    false,
    () => localQueue,
    async () => ({ queuedPaths: new Set([path]), referencedPaths: new Set([path]) }),
    async () => [{ path, size: 2048 }],
    async () => { removed = true; return 1; },
    queue => { localQueue = queue; return true; },
    { warn() {} }
  );
  const result = await run([path]);
  assert.equal(removed, false);
  assert.equal(result.deletedObjects, 0);
  assert.equal(result.protectedObjects, 1);
  assert.deepEqual(result.protectedPaths, [path]);
  assert.equal(localQueue.length, 0, 'referenced objects are dequeued to prevent future automatic deletion');
});

test('immediate deletion rejects arbitrary paths outside the signed-in user folder', async () => {
  const removeStart = sync.indexOf('async function deleteQueuedMediaImmediately(');
  const removeEnd = sync.indexOf('async function cleanupOrphanedStorage(', removeStart);
  const source = sync.slice(removeStart, removeEnd);
  const factory = new Function('client','user','status','mediaGcInFlight', `${source}; return deleteQueuedMediaImmediately;`);
  const run = factory({}, { id: '33333333-3333-4333-8333-333333333333' }, { mode: 'linked' }, false);
  await assert.rejects(run(['44444444-4444-4444-8444-444444444444/other.pdf']), /本账号附件路径/);
});

test('immediate deletion still works with the local-only fallback when the durable queue table is not installed', async () => {
  const removeStart = sync.indexOf('async function deleteQueuedMediaImmediately(');
  const removeEnd = sync.indexOf('async function cleanupOrphanedStorage(', removeStart);
  const source = sync.slice(removeStart, removeEnd);
  const path = '55555555-5555-4555-8555-555555555555/local-fallback.pdf';
  let removed = false;
  let localQueue = [{ userId: '55555555-5555-4555-8555-555555555555', path }];
  const client = { from() { return { select(){return this;}, eq(){return this;}, in(){return Promise.resolve({ data: null, error: { code: 'PGRST205', message: "Could not find the table 'public.knowledge_media_gc_queue' in the schema cache" } });} }; } };
  const factory = new Function('client','user','status','mediaGcInFlight','readMediaGcQueue','getStorageCleanupContext','listStorageObjectsRecursive','removeOwnedStoragePaths','writeMediaGcQueue','isMediaGcQueueUnavailableError','isMediaGcQueueSchemaOutdatedError','mediaGcQueueUpgradeError','console', `${source}; return deleteQueuedMediaImmediately;`);
  const run = factory(
    client,
    { id: '55555555-5555-4555-8555-555555555555' },
    { mode: 'linked' },
    false,
    () => localQueue,
    async () => ({ queuedPaths: new Set([path]), referencedPaths: new Set() }),
    async () => [{ path, size: 1024 }],
    async () => { removed = true; return 1; },
    queue => { localQueue = queue; return true; },
    error => ['42P01','PGRST204','PGRST205'].includes(String(error && error.code || '').toUpperCase()) || /knowledge_media_gc_queue.*schema cache/i.test(String(error && error.message || error || '')),
    () => false,
    () => new Error('upgrade'),
    { warn() {} }
  );
  const result = await run([path]);
  assert.equal(removed, true);
  assert.equal(result.deletedObjects, 1);
  assert.equal(localQueue.length, 0);
});
