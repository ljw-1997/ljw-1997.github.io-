const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const sync = fs.readFileSync(path.join(root, 'sync-client.js'), 'utf8');
const sql = fs.readFileSync(path.join(root, 'supabase/sql/storage-media.sql'), 'utf8');

function extractFunction(source, signature) {
  const start = source.indexOf(signature);
  assert.notEqual(start, -1, `missing ${signature}`);
  const open = source.indexOf('{', start);
  let depth = 0;
  let quote = null;
  let escaped = false;
  for (let i = open; i < source.length; i++) {
    const ch = source[i];
    if (quote) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
    if (ch === '{') depth++;
    if (ch === '}' && --depth === 0) return source.slice(start, i + 1);
  }
  throw new Error(`unclosed function: ${signature}`);
}

const USER = '11111111-1111-4111-8111-111111111111';
const PATH_A = `${USER}/restore-me.pdf`;
const PATH_B = `${USER}/missing.pdf`;
const missingTable = { code: 'PGRST205', message: "Could not find the table 'public.knowledge_media_gc_queue' in the schema cache" };
const outdatedColumn = { code: '42703', message: 'column "status" does not exist' };

function makeRestoreHarness({
  rows = [{ object_path: PATH_A, status: 'scheduled' }],
  local = [{ userId: USER, path: PATH_A, reference: `supabase-storage://knowledge-media/${PATH_A}` }],
  objectPaths = [PATH_A],
  selectError = null,
  updateError = null,
  updateRows = null,
  listError = null,
  busy = false
} = {}) {
  let localQueue = local.slice();
  let updatePayload = null;
  let updatePaths = null;
  let updateCalls = 0;
  let persistCalls = 0;
  const client = {
    from() {
      let mode = 'select';
      return {
        select() { if (mode !== 'update') mode = 'select'; return this; },
        update(payload) { mode = 'update'; updatePayload = payload; return this; },
        eq() { return this; },
        in(_column, paths) {
          if (mode === 'update') {
            updateCalls++;
            updatePaths = paths;
            const returned = updateRows === null ? paths.map(path => ({ object_path: path })) : updateRows;
            return { select() { return Promise.resolve({ data: returned, error: updateError }); } };
          }
          return Promise.resolve(selectError ? { data: null, error: selectError } : { data: rows, error: null });
        }
      };
    }
  };
  const factory = new Function(
    'mediaGcInFlight','client','user','status','readMediaGcQueue','writeMediaGcQueue',
    'listStorageObjectsRecursive','persistLocalMediaGcQueue','isMediaGcQueueSchemaOutdatedError','mediaGcQueueUpgradeError',
    'isMediaGcQueueUnavailableError','console',
    `${extractFunction(sync, 'async function restoreQueuedMedia(')}; return { restoreQueuedMedia, isBusy: () => mediaGcInFlight };`
  );
  const instance = factory(
    busy, client, { id: USER }, { mode: 'linked' },
    () => localQueue,
    queue => { localQueue = queue; return true; },
    async () => { if (listError) throw listError; return objectPaths.map(path => ({ path, size: 512 })); },
    async () => { persistCalls++; return localQueue.length; },
    error => String(error && error.code || '').toUpperCase() === '42703' || /column ["']?status["']? does not exist/i.test(String(error && error.message || '')),
    () => new Error('upgrade required'),
    error => ['42P01','PGRST204','PGRST205'].includes(String(error && error.code || '').toUpperCase()),
    { warn() {} }
  );
  return {
    restore: instance.restoreQueuedMedia,
    isBusy: instance.isBusy,
    get localQueue() { return localQueue; },
    get updatePayload() { return updatePayload; },
    get updatePaths() { return updatePaths; },
    get updateCalls() { return updateCalls; },
    get persistCalls() { return persistCalls; }
  };
}

test('undo toast offers both reversible undo and immediate finalization actions', () => {
  const render = extractFunction(app, 'function renderUndoToasts(');
  assert.match(render, /data-action="undo-delete"/);
  assert.match(render, /data-action="finalize-delete"/);
  assert.match(render, />立即删除<\/button>/);
  assert.match(app, /const finalize=e\.target\.closest\('[^']*finalize-delete[^']*'\)[^;]*;[^}]*finalizeDeleteImmediately/);
  assert.match(app, /立即结束撤销等待；云端附件仍保留 24 小时回收期/);
});

test('immediate finalization removes the pending undo, persists it, and schedules media cleanup now', async () => {
  const entry = { id: 'undo-1', expiresAt: Date.now() + 10000, mediaCandidates: [`supabase-storage://knowledge-media/${PATH_A}`] };
  const pending = [entry];
  let persisted = 0, stopped = 0, rendered = 0, cleaned = [], toast = '';
  const node = { dataset: { undoId: 'undo-1' }, classList: { add() {} }, remove() {} };
  const document = { getElementById() { return { querySelectorAll() { return [node]; } }; } };
  const fn = extractFunction(app, 'function finalizeDeleteImmediately(');
  const finalize = new Function(
    'pendingDeleteUndos','removePendingUndoEntry','persistPendingDeleteUndos','stopUndoProgressTimerIfIdle',
    'document','setTimeout','renderUndoToasts','showToast','cleanupExpiredStorageMedia','console',
    `${fn}; return finalizeDeleteImmediately;`
  )(
    pending,
    id => { const index = pending.findIndex(item => item.id === id); if (index >= 0) pending.splice(index, 1); },
    () => { persisted++; },
    () => { stopped++; },
    document,
    callback => { callback(); return 1; },
    () => { rendered++; },
    message => { toast = message; },
    async value => { cleaned.push(value); return []; },
    { warn() {} }
  );
  assert.equal(finalize('undo-1'), true);
  await Promise.resolve();
  assert.equal(pending.length, 0);
  assert.equal(persisted, 1);
  assert.equal(stopped, 1);
  assert.equal(rendered, 1);
  assert.deepEqual(cleaned, [entry]);
  assert.match(toast, /24 小时延迟回收/);
  assert.equal(finalize('undo-1'), false, 'repeated click is idempotent');
  assert.equal(cleaned.length, 1);
});

test('immediate finalization is not permanent Storage deletion; cloud media still goes through delayed cleanup', () => {
  const cleanup = extractFunction(app, 'function cleanupExpiredStorageMedia(');
  assert.match(cleanup, /cleanupRemovedMedia\(remote\)/);
  assert.doesNotMatch(cleanup, /deleteQueuedMediaImmediately|removeOwnedStoragePaths/);
  const syncCleanup = extractFunction(sync, 'async function cleanupRemovedMedia(');
  assert.match(syncCleanup, /MEDIA_GC_GRACE_MS/);
  assert.match(syncCleanup, /deleteAfter: now \+ MEDIA_GC_GRACE_MS/);
  assert.match(syncCleanup, /deletedObjects: 0/);
});

test('restore a queued object writes a durable restored tombstone and removes its local queue entry', async () => {
  const harness = makeRestoreHarness();
  const result = await harness.restore([PATH_A]);
  assert.equal(result.restoredObjects, 1);
  assert.equal(result.missingObjects, 0);
  assert.equal(result.dequeuedObjects, 1);
  assert.equal(result.durable, true);
  assert.deepEqual(harness.localQueue, []);
  assert.deepEqual(harness.updatePayload.status, 'restored');
  assert.ok(harness.updatePayload.restored_at);
  assert.deepEqual(harness.updatePaths, [PATH_A]);
  assert.equal(harness.updateCalls, 1);
  assert.equal(harness.persistCalls, 1, 'local offline queue is promoted before durable restore');
  assert.equal(harness.isBusy(), false);
});

test('restore marks a missing Storage object as recovered from the queue without claiming the file exists', async () => {
  const harness = makeRestoreHarness({ objectPaths: [] });
  const result = await harness.restore([PATH_A]);
  assert.equal(result.restoredObjects, 0);
  assert.equal(result.missingObjects, 1);
  assert.deepEqual(result.missingPaths, [PATH_A]);
  assert.deepEqual(harness.localQueue, []);
  assert.equal(harness.updatePayload.status, 'restored');
});

test('restore rejects paths outside the authenticated owner folder', async () => {
  const harness = makeRestoreHarness();
  await assert.rejects(harness.restore(['22222222-2222-4222-8222-222222222222/other.pdf']), /当前登录账号目录/);
  assert.equal(harness.updateCalls, 0);
});

test('restore rejects a path that is no longer present in either queue', async () => {
  const harness = makeRestoreHarness({ rows: [], local: [] });
  await assert.rejects(harness.restore([PATH_A]), /不在待回收状态/);
  assert.equal(harness.updateCalls, 0);
});

test('restore rejects a path already marked as restored', async () => {
  const harness = makeRestoreHarness({ rows: [{ object_path: PATH_A, status: 'restored' }] });
  await assert.rejects(harness.restore([PATH_A]), /不在待回收状态/);
  assert.equal(harness.updateCalls, 0);
});

test('restore rejects batches larger than the server-safe limit of 100', async () => {
  const paths = Array.from({ length: 101 }, (_, i) => `${USER}/f-${i}.pdf`);
  const harness = makeRestoreHarness();
  await assert.rejects(harness.restore(paths), /最多恢复 100 个/);
  assert.equal(harness.updateCalls, 0);
});

test('restore refuses to race an active media GC operation', async () => {
  const harness = makeRestoreHarness({ busy: true });
  await assert.rejects(harness.restore([PATH_A]), /回收任务正在执行/);
  assert.equal(harness.updateCalls, 0);
});

test('restore preserves the scheduled queue if durable tombstone update fails', async () => {
  const harness = makeRestoreHarness({ updateError: { message: 'network rejected update' } });
  await assert.rejects(harness.restore([PATH_A]), /无法写入云端恢复标记/);
  assert.equal(harness.localQueue.length, 1);
  assert.equal(harness.isBusy(), false);
});

test('restore rejects a row that changed from scheduled before the durable update returns', async () => {
  const harness = makeRestoreHarness({ updateRows: [] });
  await assert.rejects(harness.restore([PATH_A]), /在恢复过程中已被其他回收任务处理/);
  assert.equal(harness.localQueue.length, 1, 'local queue remains for a fresh scan/reconciliation');
  assert.equal(harness.isBusy(), false);
});

test('restore does not mutate queues when Storage verification fails', async () => {
  const harness = makeRestoreHarness({ listError: new Error('Storage list failed') });
  await assert.rejects(harness.restore([PATH_A]), /Storage list failed/);
  assert.equal(harness.localQueue.length, 1);
  assert.equal(harness.updateCalls, 0);
});

test('restore only allows local fallback when durable queue table is unavailable and all paths are local-queued', async () => {
  const harness = makeRestoreHarness({ rows: [], selectError: missingTable });
  const result = await harness.restore([PATH_A]);
  assert.equal(result.durable, false);
  assert.equal(result.restoredObjects, 1);
  assert.deepEqual(harness.localQueue, []);
});

test('restore refuses legacy queue schemas without the status column and asks for SQL migration', async () => {
  const harness = makeRestoreHarness({ selectError: outdatedColumn });
  await assert.rejects(harness.restore([PATH_A]), /upgrade required/);
  assert.equal(harness.localQueue.length, 1);
});

test('restore checks linked auth state before touching any queue', async () => {
  const fn = extractFunction(sync, 'async function restoreQueuedMedia(');
  const restore = new Function('mediaGcInFlight','client','user','status', `${fn}; return restoreQueuedMedia;`)(false, {}, { id: USER }, { mode: 'signed-out' });
  await assert.rejects(restore([PATH_A]), /请先登录并完成云端同步/);
});

test('old local queue entries are discarded when a durable restored tombstone exists', async () => {
  const fn = extractFunction(sync, 'async function persistLocalMediaGcQueue(');
  const oldItem = { userId: USER, path: PATH_A, scheduledAt: '2026-01-01T00:00:00.000Z', deleteAfter: Date.parse('2026-01-02T00:00:00.000Z') };
  let localQueue = [oldItem];
  let upserts = 0;
  const client = { from() { return {
    select() { return this; }, eq() { return this; }, in() {
      return Promise.resolve({ data: [{ object_path: PATH_A, status: 'restored', restored_at: '2026-01-03T00:00:00.000Z' }], error: null });
    }, upsert() { upserts++; return Promise.resolve({ error: null }); }
  }; }};
  const persist = new Function('client','user','status','readMediaGcQueue','writeMediaGcQueue','isMediaGcQueueSchemaOutdatedError','mediaGcQueueUpgradeError',
    `${fn}; return persistLocalMediaGcQueue;`)(client, { id: USER }, { mode: 'linked' }, () => localQueue, queue => { localQueue = queue; return true; }, () => false, () => new Error('upgrade'));
  assert.equal(await persist(), 0);
  assert.deepEqual(localQueue, []);
  assert.equal(upserts, 0, 'stale device must not resurrect the scheduled queue row');
});

test('a later explicit deletion can re-schedule a previously restored attachment', async () => {
  const fn = extractFunction(sync, 'async function persistLocalMediaGcQueue(');
  const newItem = { userId: USER, path: PATH_A, scheduledAt: '2026-01-04T00:00:00.000Z', deleteAfter: Date.parse('2026-01-05T00:00:00.000Z') };
  let localQueue = [newItem];
  let upsertRows = null;
  const client = { from() { return {
    select() { return this; }, eq() { return this; }, in() {
      return Promise.resolve({ data: [{ object_path: PATH_A, status: 'restored', restored_at: '2026-01-03T00:00:00.000Z' }], error: null });
    }, upsert(rows) { upsertRows = rows; return Promise.resolve({ error: null }); }
  }; }};
  const persist = new Function('client','user','status','readMediaGcQueue','writeMediaGcQueue','isMediaGcQueueSchemaOutdatedError','mediaGcQueueUpgradeError',
    `${fn}; return persistLocalMediaGcQueue;`)(client, { id: USER }, { mode: 'linked' }, () => localQueue, queue => { localQueue = queue; return true; }, () => false, () => new Error('upgrade'));
  assert.equal(await persist(), 1);
  assert.equal(upsertRows.length, 1);
  assert.equal(upsertRows[0].status, 'scheduled');
  assert.equal(upsertRows[0].restored_at, null);
});

test('automatic due deletion only processes rows still scheduled and pauses if cloud queue state cannot be verified', () => {
  const process = extractFunction(sync, 'async function processPendingMediaDeletion(');
  assert.match(process, /\.eq\('status', 'scheduled'\)/);
  assert.match(process, /无法确认云端回收队列状态；为避免删除已恢复的附件，本次回收已暂停/);
  assert.match(process, /context\.queuedPaths\.has\(path\)/);
  assert.match(process, /context\.referencedPaths\.has\(path\)/);
});

test('automatic GC does not delete a restored local queue entry after tombstone reconciliation', async () => {
  const process = extractFunction(sync, 'async function processPendingMediaDeletion(');
  let removed = false;
  let localQueue = [{ userId: USER, path: PATH_A, reference: `supabase-storage://knowledge-media/${PATH_A}`, deleteAfter: Date.now() - 1000 }];
  const client = { from() { return {
    select() { return this; }, eq() { return this; }, lte() { return this; }, limit() { return Promise.resolve({ data: [], error: null }); }
  }; }};
  const run = new Function('mediaGcInFlight','client','user','status','readMediaGcQueue','persistLocalMediaGcQueue',
    'isMediaGcQueueUnavailableError','isMediaGcQueueSchemaOutdatedError','mediaGcQueueUpgradeError','getStorageCleanupContext',
    'mediaReferenceToOwnedPath','removeOwnedStoragePaths','writeMediaGcQueue','console',
    `${process}; return processPendingMediaDeletion;`)(
      false, client, { id: USER }, { mode: 'linked' },
      () => localQueue,
      async () => { localQueue = []; return 0; },
      () => false, () => false, () => new Error('upgrade'),
      async () => ({ queuedPaths: new Set(), referencedPaths: new Set() }),
      () => PATH_A,
      async () => { removed = true; return 1; },
      queue => { localQueue = queue; return true; },
      { warn() {} }
    );
  const result = await run();
  assert.equal(result.deletedObjects, 0);
  assert.equal(removed, false);
  assert.deepEqual(localQueue, []);
});

test('automatic GC fails closed when it cannot verify the durable restored status', async () => {
  const process = extractFunction(sync, 'async function processPendingMediaDeletion(');
  let removed = false;
  const run = new Function('mediaGcInFlight','client','user','status','readMediaGcQueue','persistLocalMediaGcQueue',
    'isMediaGcQueueUnavailableError','console',
    `${process}; return processPendingMediaDeletion;`)(
      false, {}, { id: USER }, { mode: 'linked' },
      () => [{ userId: USER, path: PATH_A, deleteAfter: 0 }],
      async () => { throw new Error('network unavailable'); },
      () => false,
      { warn() {} }
    );
  await assert.rejects(run(), /为避免删除已恢复的附件，本次回收已暂停/);
  assert.equal(removed, false);
});

test('immediate permanent-delete API ignores durable restored tombstones', () => {
  const remove = extractFunction(sync, 'async function deleteQueuedMediaImmediately(');
  assert.match(remove, /filter\(item => item\.status !== 'restored'\)/);
  assert.match(remove, /restoredTombstones/);
  assert.match(remove, /\.eq\('status', 'scheduled'\)/);
});

test('SQL migration adds durable restore-state columns, check constraint and scheduled-only due index', () => {
  assert.match(sql, /add column if not exists status text not null default 'scheduled'/);
  assert.match(sql, /add column if not exists restored_at timestamptz/);
  assert.match(sql, /check \(status in \('scheduled', 'restored'\)\)/);
  assert.match(sql, /where status = 'scheduled'/);
  assert.match(sql, /restored rows are durable tombstones/i);
  assert.match(sql, /knowledge_media_gc_update_own/);
});

test('single and bulk restore actions are wired and bulk work is capped at 100 items per request', () => {
  const panel = extractFunction(app, 'function renderStorageCleanupPanel(');
  const single = extractFunction(app, 'async function restoreQueuedStorage(');
  const bulk = extractFunction(app, 'async function restoreAllQueuedStorage(');
  assert.match(panel, /data-action="restore-queued-storage"/);
  assert.match(panel, /data-action="restore-all-queued-storage"/);
  assert.match(single, /api\.restoreQueuedMedia\(\[path\]\)/);
  assert.match(bulk, /paths\.slice\(offset,offset\+100\)/);
  assert.match(bulk, /api\.restoreQueuedMedia\(batch\)/);
  assert.match(bulk, /confirm\(/);
  assert.match(app, /if\(a==='restore-queued-storage'\)/);
  assert.match(app, /if\(a==='restore-all-queued-storage'\)/);
});
