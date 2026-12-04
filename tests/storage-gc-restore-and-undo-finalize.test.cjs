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
  rows = null,
  local = null,
  objectPaths = [PATH_A],
  selectError = null,
  updateError = null,
  updateRows = null,
  listError = null,
  busy = false
} = {}) {
  const reference = `supabase-storage://knowledge-media/${PATH_A}`;
  const payload = { version: 1, mode: 'replace-note-content', carrierType: 'note', carrierId: 'note-1', beforeContent: `<p><img src="${reference}"></p>`, afterContent: '<p></p>', removedReferences: [reference], groupPaths: [PATH_A] };
  let dbRows = (rows || [{ object_path: PATH_A, status: 'scheduled', restore_group_id: 'group-1', restore_payload: payload }]).map(row => ({ ...row }));
  let localQueue = (local || [{ userId: USER, path: PATH_A, reference, restoreGroupId: 'group-1', restorePayload: payload }]).map(item => ({ ...item }));
  const updates = [];
  let persistCalls = 0;
  const client = {
    from() {
      let mode = 'select';
      let payloadToWrite = null;
      const filters = {};
      const builder = {
        select() { if (mode !== 'update') mode = 'select'; return builder; },
        update(payload) { mode = 'update'; payloadToWrite = payload; return builder; },
        eq(column, value) { filters[column] = value; return builder; },
        in(column, values) { filters[column] = { in: values }; return builder; },
        limit() { return builder; },
        then(resolve, reject) {
          let result;
          if (mode === 'select') {
            result = selectError ? { data: null, error: selectError } : { data: dbRows.filter(row => {
              if (filters.user_id && row.user_id && row.user_id !== filters.user_id) return false;
              const exactPath = filters.object_path && typeof filters.object_path === 'string' ? filters.object_path : null;
              const inPaths = filters.object_path && filters.object_path.in;
              if (exactPath && row.object_path !== exactPath) return false;
              return !inPaths || inPaths.includes(row.object_path);
            }).map(row => ({ ...row })), error: null };
          } else {
            updates.push({ ...payloadToWrite });
            if (updateError && payloadToWrite.status === 'restored') {
              result = { data: null, error: updateError };
            } else {
              const paths = filters.object_path && filters.object_path.in || [];
              let changed = dbRows.filter(row => paths.includes(row.object_path) && (!filters.status || row.status === filters.status));
              if (payloadToWrite.status === 'restoring' && updateRows !== null) changed = changed.slice(0, updateRows.length);
              changed.forEach(row => Object.assign(row, payloadToWrite));
              result = { data: changed.map(row => ({ ...row })), error: null };
            }
          }
          return Promise.resolve(result).then(resolve, reject);
        }
      };
      return builder;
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
    error => String(error && error.code || '').toUpperCase() === '42703' || /column ["']?(?:status|restore_started_at|restore_group_id|restore_payload)["']? does not exist/i.test(String(error && error.message || '')),
    () => new Error('upgrade required'),
    error => ['42P01','PGRST204','PGRST205'].includes(String(error && error.code || '').toUpperCase()),
    { warn() {} }
  );
  return {
    restore: (paths, callback = async () => {}, restoreInfo = null) => instance.restoreQueuedMedia(paths, callback, restoreInfo),
    isBusy: instance.isBusy,
    get localQueue() { return localQueue; },
    get rows() { return dbRows; },
    get updates() { return updates; },
    get updatePayload() { return updates.at(-1) || null; },
    get updatePaths() { return updates.length ? [PATH_A] : []; },
    get updateCalls() { return updates.length; },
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
  assert.match(cleanup, /cleanupRemovedMedia\(remote,entry&&entry\.mediaRestore/);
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
  assert.equal(harness.updateCalls, 2, 'durable restore must claim first, then write the restored tombstone');
  assert.equal(harness.updates[0].status, 'restoring');
  assert.equal(harness.updates[1].status, 'restored');
  assert.equal(harness.persistCalls, 1, 'local offline queue is promoted before durable restore');
  assert.equal(harness.isBusy(), false);
});

test('restore blocks a missing Storage object and leaves its original queue state untouched', async () => {
  const harness = makeRestoreHarness({ objectPaths: [] });
  await assert.rejects(harness.restore([PATH_A]), /附件对象已不存在.*已阻止恢复原始内容/);
  assert.equal(harness.localQueue.length, 1);
  assert.equal(harness.rows[0].status, 'scheduled');
  assert.equal(harness.updateCalls, 0);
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
  await assert.rejects(harness.restore([PATH_A]), /恢复过程中队列状态已被其他设备修改/);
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

test('a second device restores from the shared Supabase queue without a local queue entry', async () => {
  const payload = {
    version: 1, mode: 'replace-note-content', carrierType: 'note', carrierId: 'note-1',
    beforeContent: '<p><img src="supabase-storage://knowledge-media/' + PATH_A + '"></p>',
    afterContent: '<p></p>', removedReferences: ['supabase-storage://knowledge-media/' + PATH_A], groupPaths: [PATH_A]
  };
  const harness = makeRestoreHarness({
    local: [],
    rows: [{ object_path: PATH_A, status: 'scheduled', restore_group_id: 'shared-group', restore_payload: payload }]
  });
  let receivedSharedPayload = false;
  await harness.restore([PATH_A], async context => {
    assert.equal(context.durable, true);
    assert.equal(context.items[0].restoreGroupId, 'shared-group');
    assert.deepEqual(context.items[0].restorePayload, payload);
    receivedSharedPayload = true;
  });
  assert.equal(receivedSharedPayload, true);
  assert.equal(harness.rows[0].status, 'restored');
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

test('new carrier recovery metadata is uploaded even when an older queue row has a later grace deadline', async () => {
  const fn = extractFunction(sync, 'async function persistLocalMediaGcQueue(');
  const newPayload = { version: 1, mode: 'replace-note-content', carrierType: 'note', carrierId: 'new-note', beforeContent: '<p><img src="new"></p>', afterContent: '<p></p>', groupPaths: [PATH_A] };
  const newItem = {
    userId: USER, path: PATH_A, reference: 'supabase-storage://knowledge-media/' + PATH_A,
    scheduledAt: '2026-12-04T00:00:00.000Z', deleteAfter: Date.parse('2026-12-05T00:00:00.000Z'),
    restoreGroupId: 'new-group', restorePayload: newPayload
  };
  let localQueue = [newItem];
  let upsertRows = null;
  const client = { from() { return {
    select() { return this; }, eq() { return this; }, in() {
      return Promise.resolve({ data: [{
        object_path: PATH_A, status: 'scheduled',
        scheduled_at: '2026-12-01T00:00:00.000Z', delete_after: '2026-12-10T00:00:00.000Z',
        restore_group_id: 'old-group', restore_payload: { version: 1, mode: 'blocked' }
      }], error: null });
    }, upsert(rows) { upsertRows = rows; return Promise.resolve({ error: null }); }
  }; }};
  const persist = new Function('client','user','status','readMediaGcQueue','writeMediaGcQueue','isMediaGcQueueSchemaOutdatedError','mediaGcQueueUpgradeError',
    `${fn}; return persistLocalMediaGcQueue;`)(client, { id: USER }, { mode: 'linked' }, () => localQueue, queue => { localQueue = queue; return true; }, () => false, () => new Error('upgrade'));
  assert.equal(await persist(), 1);
  assert.equal(upsertRows.length, 1, 'metadata changes must trigger an upsert even when delete_after does not advance');
  assert.equal(upsertRows[0].restore_group_id, 'new-group');
  assert.deepEqual(upsertRows[0].restore_payload, newPayload);
  assert.equal(Date.parse(upsertRows[0].delete_after), Date.parse('2026-12-10T00:00:00.000Z'), 'existing later grace deadline remains monotonic');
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
  assert.match(remove, /item\.status === 'restored' \|\| item\.status === 'restoring'/);
  assert.match(remove, /protectedInRestore/);
  assert.match(remove, /\.eq\('status', 'scheduled'\)/);
});

test('restore API requires a real carrier restore callback before it can tombstone queue rows', async () => {
  const harness = makeRestoreHarness();
  await assert.rejects(harness.restore([PATH_A], null), /缺少原始载体恢复步骤/);
  assert.equal(harness.rows[0].status, 'scheduled');
  assert.equal(harness.updateCalls, 0);
  assert.equal(harness.localQueue.length, 1);
});

test('restore API verifies auth before checking for a restore callback', async () => {
  const fn = extractFunction(sync, 'async function restoreQueuedMedia(');
  const restore = new Function('mediaGcInFlight','client','user','status', `${fn}; return restoreQueuedMedia;`)(false, {}, { id: USER }, { mode: 'signed-out' });
  await assert.rejects(restore([PATH_A]), /请先登录并完成云端同步/);
});

test('restore payload metadata is validated before claiming or mutating any queue item', async () => {
  const payload = { version: 1, mode: 'blocked', reason: '载体状态不明确' };
  const harness = makeRestoreHarness({ rows: [{ object_path: PATH_A, status: 'scheduled', restore_group_id: 'group-1', restore_payload: payload }] });
  await assert.rejects(harness.restore([PATH_A]), /没有记录原始载体及插入位置/);
  assert.equal(harness.rows[0].status, 'scheduled');
  assert.equal(harness.updateCalls, 0);
});

test('queue API requires every requested object to exist before running the carrier restore callback', async () => {
  const harness = makeRestoreHarness({ objectPaths: [] });
  let callbackCalls = 0;
  await assert.rejects(harness.restore([PATH_A], async () => { callbackCalls++; }), /附件对象已不存在/);
  assert.equal(callbackCalls, 0);
  assert.equal(harness.rows[0].status, 'scheduled');
});

test('restore queue claim is released when restoring the original carrier fails', async () => {
  const harness = makeRestoreHarness();
  await assert.rejects(harness.restore([PATH_A], async () => { throw new Error('原始知识卡片已经删除'); }), /原始知识卡片已经删除/);
  assert.deepEqual(harness.rows[0].status, 'scheduled');
  assert.deepEqual(harness.updates.map(row => row.status), ['restoring', 'scheduled']);
  assert.equal(harness.localQueue.length, 1);
});

test('carrier deletion blocks restore, while a modified carrier remains eligible for append-to-end restoration', () => {
  const reason = extractFunction(app, 'function getStorageQueueRestoreBlockedReason(');
  const restore = extractFunction(app, 'async function restoreStorageQueueGroup(');
  assert.match(reason, /原始知识卡片已删除/);
  assert.doesNotMatch(reason, /currentContent!==payload\.afterContent/);
  assert.match(restore, /currentUpdatedAt===snapshotUpdatedAt/);
  assert.match(restore, /allAttachmentsAlreadyPresent/);
  assert.match(restore, /appendWorkspaceMediaFragments\(currentContent,restoreFragments,currentReferences\)/);
  assert.match(restore, /chunkRestorePosition='end'/);
});

test('mixed text edits keep restorable cloud attachment fragments and original carrier identity', () => {
  const cleanup = extractFunction(app, 'function cleanupRemovedKnowledgeMedia(');
  assert.match(cleanup, /stripWorkspaceMediaElements\(promotedBeforeContent,failedLocal\)/);
  assert.match(cleanup, /extractWorkspaceMediaFragments\(restoreContent,cloudReferences\)/);
  assert.match(cleanup, /const canRestore=Boolean\(noteId\)&&cloudReferences\.every/);
  assert.match(cleanup, /setRecoveryPayload/);
  assert.match(cleanup, /promoteLocalMediaForRecovery/);
  assert.match(cleanup, /已完成云端备份的本地附件缓存/);
});

test('SQL migration adds durable restore-state columns, check constraint and scheduled-only due index', () => {
  assert.match(sql, /add column if not exists status text not null default 'scheduled'/);
  assert.match(sql, /add column if not exists restored_at timestamptz/);
  assert.match(sql, /check \(status in \('scheduled', 'restoring', 'restored'\)\)/);
  assert.match(sql, /add column if not exists restore_group_id text/);
  assert.match(sql, /add column if not exists restore_payload jsonb/);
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
  const restoreGroup = extractFunction(app, 'async function restoreStorageQueueGroup(');
  assert.match(single, /restoreStorageQueueGroup\(item\)/);
  assert.match(restoreGroup, /for\(let offset=0;offset<paths\.length;offset\+=100\)/);
  assert.match(restoreGroup, /api\.restoreQueuedMedia\(batch,async context=>/);
  assert.match(restoreGroup, /restoreGroupId:item\.restoreGroupId,restorePayload:payload/);
  assert.match(restoreGroup, /nextContent=beforeContent/);
  assert.match(restoreGroup, /note\.content=nextContent/);
  assert.match(panel, /恢复附件/);
  assert.match(restoreGroup, /await api\.syncNow\(\)/);
  assert.match(bulk, /new Map\(\)/);
  assert.match(bulk, /restoreStorageQueueGroup\(item\)/);
  assert.match(bulk, /confirm\(/);
  assert.match(app, /if\(a==='restore-queued-storage'\)/);
  assert.match(app, /if\(a==='restore-all-queued-storage'\)/);
});

test('restore API supports multiple bounded chunks from one original carrier group', async () => {
  const paths = Array.from({ length: 205 }, (_, index) => `${USER}/group-${String(index).padStart(3, '0')}.png`);
  const references = paths.map(path => `supabase-storage://knowledge-media/${path}`);
  const payload = {
    version: 1, mode: 'replace-note-content', carrierType: 'note', carrierId: 'note-large',
    beforeContent: `<p>${references.map(reference => `<img src="${reference}">`).join('')}</p>`,
    afterContent: '<p></p>', removedReferences: references, groupPaths: paths
  };
  const rows = paths.map((object_path, index) => ({
    object_path, status: 'scheduled', restore_group_id: 'large-group', restore_payload: index === 0 ? payload : null
  }));
  const local = paths.map((path, index) => ({
    userId: USER, path, reference: references[index], restoreGroupId: 'large-group', restorePayload: index === 0 ? payload : null
  }));
  const harness = makeRestoreHarness({ rows, local, objectPaths: paths });
  const batches = [];
  for (let offset = 0; offset < paths.length; offset += 100) {
    const batch = paths.slice(offset, offset + 100);
    const result = await harness.restore(batch, async () => {}, { restoreGroupId: 'large-group', restorePayload: payload });
    batches.push(result.restoredObjects);
  }
  assert.deepEqual(batches, [100, 100, 5]);
  assert.equal(harness.rows.filter(row => row.status === 'restored').length, 205);
  assert.equal(harness.localQueue.length, 0);
  assert.equal(harness.isBusy(), false);
});

test('app restores a single original carrier group in 100/100/5 chunks', async () => {
  const paths = Array.from({ length: 205 }, (_, index) => `${USER}/app-${String(index).padStart(3, '0')}.png`);
  const references = paths.map(path => `supabase-storage://knowledge-media/${path}`);
  const beforeContent = `<p>${references.map(reference => `<img src="${reference}">`).join('')}</p>`;
  const afterContent = '<p>附件已移除</p>';
  const payload = { version: 1, mode: 'replace-note-content', carrierType: 'note', carrierId: 'note-large', beforeContent, afterContent, afterUpdatedAt: '2026-12-04T00:00:00.000Z', removedReferences: references, groupPaths: paths };
  const batches = [];
  const note = { id: 'note-large', title: '大附件分组', content: afterContent, updatedAt: '2026-12-04T00:00:00.000Z' };
  const state = { notes: [note] };
  const api = {
    async syncNow() {},
    getStatus() { return { mode: 'linked', hasLocalChanges: false }; },
    async restoreQueuedMedia(batch, callback, restoreInfo) {
      batches.push({ size: batch.length, restoreInfo });
      await callback({ items: [{ restorePayload: payload }] });
      return { restoredObjects: batch.length, dequeuedObjects: batch.length, durable: true };
    }
  };
  const fn = extractFunction(app, 'async function restoreStorageQueueGroup(');
  const extractFragments = (html, refs) => refs.filter(reference => String(html).includes(reference)).map(reference => ({ reference, html: `<img src=\"${reference}\">` }));
  const collectReferences = html => new Set([...String(html).matchAll(/supabase-storage:\/\/knowledge-media\/[0-9a-f-]{36}\/[a-z0-9][a-z0-9._-]{0,159}/ig)].map(match => match[0]));
  const appendFragments = (html, fragments, present) => String(html) + fragments.filter(fragment => !present.has(fragment.reference)).map(fragment => `<p>${fragment.html}</p>`).join('');
  const restore = new Function('window','getStorageQueueRestoreBlockedReason','state','save','renderApp','extractWorkspaceMediaFragments','collectAllWorkspaceMediaReferences','appendWorkspaceMediaFragments',
    `${fn}; return restoreStorageQueueGroup;`)({ EmbeddedSync: api }, () => '', state, () => true, () => {}, extractFragments, collectReferences, appendFragments);
  const result = await restore({ restoreGroupId: 'large-group', restorePayload: payload });
  assert.deepEqual(batches.map(batch => batch.size), [100, 100, 5]);
  assert.ok(batches.every(batch => batch.restoreInfo.restoreGroupId === 'large-group'));
  assert.equal(note.content, beforeContent);
  assert.equal(result.restoredObjects, 205);
  assert.equal(result.dequeuedObjects, 205);
});


test('attachment restore never replaces the current note body when the edit revision is newer or unavailable', async () => {
  const reference = `supabase-storage://knowledge-media/${USER}/keep-edits.png`;
  const beforeContent = `<p>删除前内容 <img src="${reference}" alt="原图"></p>`;
  const afterContent = '<p>删除后内容</p>';
  const editedContent = '<p>用户后来编辑的新内容</p>';
  const makeHarness = async ({ payload, content, updatedAt }) => {
    const note = { id: 'note-preserve', title: '已编辑的卡片', category: '新分类', content, updatedAt };
    const state = { notes: [note] };
    const api = {
      async syncNow() {},
      getStatus() { return { mode: 'linked', hasLocalChanges: false }; },
      async restoreQueuedMedia(batch, callback) {
        const context = { items: [{ restorePayload: payload }] };
        await callback(context);
        return { restoredObjects: batch.length, dequeuedObjects: batch.length, durable: true, restorePosition: context.restorePosition };
      }
    };
    const fn = extractFunction(app, 'async function restoreStorageQueueGroup(');
    const extractFragments = (html, refs) => refs.filter(ref => String(html).includes(ref)).map(ref => ({ reference: ref, html: `<img src="${ref}" alt="原图">` }));
    const collectReferences = html => new Set([...String(html).matchAll(/supabase-storage:\/\/knowledge-media\/[0-9a-f-]{36}\/[a-z0-9][a-z0-9._-]{0,159}/ig)].map(match => match[0]));
    const appendFragments = (html, fragments, present) => String(html) + fragments.filter(fragment => !present.has(fragment.reference)).map(fragment => `<p>${fragment.html}</p>`).join('');
    const restore = new Function('window','getStorageQueueRestoreBlockedReason','state','save','renderApp','extractWorkspaceMediaFragments','collectAllWorkspaceMediaReferences','appendWorkspaceMediaFragments', `${fn}; return restoreStorageQueueGroup;`)({ EmbeddedSync: api }, () => '', state, () => true, () => {}, extractFragments, collectReferences, appendFragments);
    const result = await restore({ restoreGroupId: 'preserve-group', restorePayload: payload });
    return { note, result };
  };

  const revision = '2026-12-04T00:00:00.000Z';
  const laterRevision = '2026-12-04T00:05:00.000Z';
  const basePayload = { version: 1, mode: 'replace-note-content', carrierType: 'note', carrierId: 'note-preserve', beforeContent, afterContent, removedReferences: [reference], groupPaths: [`${USER}/keep-edits.png`] };

  const edited = await makeHarness({
    payload: { ...basePayload, afterUpdatedAt: revision },
    content: editedContent,
    updatedAt: laterRevision
  });
  assert.ok(edited.note.content.includes('用户后来编辑的新内容'));
  assert.ok(edited.note.content.includes(reference));
  assert.ok(!edited.note.content.includes('删除前内容'), 'the historical full-body snapshot must not replace a newer body');
  assert.equal(edited.result.restorePosition, 'end');

  const legacy = await makeHarness({ payload: basePayload, content: afterContent, updatedAt: revision });
  assert.ok(legacy.note.content.includes('删除后内容'));
  assert.ok(legacy.note.content.includes(reference));
  assert.ok(!legacy.note.content.includes('删除前内容'), 'legacy snapshots without an edit timestamp must use a non-destructive fragment merge');
  assert.equal(legacy.result.restorePosition, 'end');

  const metadataEdited = await makeHarness({
    payload: { ...basePayload, afterUpdatedAt: revision },
    content: afterContent,
    updatedAt: laterRevision
  });
  assert.equal(metadataEdited.note.title, '已编辑的卡片');
  assert.equal(metadataEdited.note.category, '新分类');
  assert.ok(metadataEdited.note.content.includes('删除后内容'));
  assert.ok(metadataEdited.note.content.includes(reference));
  assert.equal(metadataEdited.result.restorePosition, 'end', 'any later card edit invalidates wholesale snapshot restoration');
});

test('local-only restore fallback retains the original group snapshot across 100/100/5 chunks', async () => {
  const paths = Array.from({ length: 205 }, (_, index) => `${USER}/offline-${String(index).padStart(3, '0')}.png`);
  const references = paths.map(path => `supabase-storage://knowledge-media/${path}`);
  const payload = {
    version: 1, mode: 'replace-note-content', carrierType: 'note', carrierId: 'note-offline',
    beforeContent: `<p>${references.map(reference => `<img src="${reference}">`).join('')}</p>`,
    afterContent: '<p></p>', removedReferences: references, groupPaths: paths
  };
  const local = paths.map((path, index) => ({ userId: USER, path, restoreGroupId: 'offline-group', restorePayload: index === 0 ? payload : null }));
  const harness = makeRestoreHarness({ rows: [], local, objectPaths: paths, selectError: missingTable });
  const batches = [];
  for (let offset = 0; offset < paths.length; offset += 100) {
    const batch = paths.slice(offset, offset + 100);
    const result = await harness.restore(batch, async () => {}, { restoreGroupId: 'offline-group', restorePayload: payload });
    batches.push(result.restoredObjects);
  }
  assert.deepEqual(batches, [100, 100, 5]);
  assert.equal(harness.localQueue.length, 0);
});

test('queue scans retain restore snapshots from an already-restored anchor for interrupted groups', () => {
  const context = extractFunction(sync, 'async function getStorageCleanupContext(');
  assert.match(context, /const restorePayloadByGroup = new Map\(\)/);
  assert.match(context, /if \(item\.restore_group_id && item\.restore_payload\) restorePayloadByGroup\.set\(item\.restore_group_id, item\.restore_payload\)/);
  assert.match(context, /queuedItems\.forEach\(item => \{\s*if \(!item\.restorePayload && item\.restoreGroupId && restorePayloadByGroup\.has\(item\.restoreGroupId\)\)/);
});

