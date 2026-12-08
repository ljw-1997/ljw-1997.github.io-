const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const app = fs.readFileSync(require.resolve('../app.js'), 'utf8');

function section(startMarker, endMarker) {
  const start = app.indexOf(startMarker);
  const end = app.indexOf(endMarker, start + startMarker.length);
  assert.ok(start >= 0 && end > start, `source section not found: ${startMarker}`);
  return app.slice(start, end);
}

test('rich editor input is handled by one delegated listener while width control behavior remains wired', () => {
  const listeners = app.match(/document\.addEventListener\('input'/g) || [];
  assert.equal(listeners.length, 1, 'only one document-level input listener should remain');

  const handler = section("document.addEventListener('input',e=>", "document.addEventListener('keyup'");
  assert.match(handler, /scheduleKnowledgeDetailWidth\(width\.value\)/);
  assert.match(handler, /updateRichEditorHidden\(editor\)/);
  assert.match(handler, /syncRichEditorSoon\(editor\)/);
});

test('record date index preserves record ordering and calendar day count semantics', () => {
  const source = section('function recordDomainClass(domain)', 'function renderRecordDayItem(r)');
  const context = {
    esc: value => String(value ?? ''),
  };
  vm.createContext(context);
  vm.runInContext(source, context);

  const records = [
    { id: 'r1', date: '2026-12-08', title: '较新', domain: '工作' },
    { id: 'r2', date: '2026-12-07', title: '前一天', domain: '学习' },
    { id: 'r3', date: '2026-12-08', title: '第二条', domain: '生活' },
    { id: 'r4', date: '2026-12-08', title: '第三条', domain: '学习' },
    { id: 'r5', date: '2026-12-08', title: '第四条', domain: '工作' },
  ];
  const grouped = context.groupRecordsByDate(records);
  assert.equal(grouped.get('2026-12-08').length, 4);
  assert.deepEqual(Array.from(grouped.get('2026-12-08'), item => item.id), ['r1', 'r3', 'r4', 'r5']);

  const html = context.recordCalendarCell('2026-12-08', 8, grouped, '2026-12-08');
  assert.match(html, /class="calendar-cell selected has-records"/);
  assert.match(html, /4 条/);
  assert.match(html, /\+1 条/);
  assert.ok(html.indexOf('较新') < html.indexOf('第二条'));
  assert.ok(html.indexOf('第二条') < html.indexOf('第三条'));
  assert.ok(!html.includes('前一天'));
});

test('ledger overview indexes preserve all-time people counts and selected six-month totals', () => {
  const source = section('function buildLedgerOverviewIndexes(', 'function ledgerCategoryColor(');
  const context = {};
  vm.createContext(context);
  vm.runInContext(source, context);

  const transactions = [
    { personId: 'p1', date: '2026-12-01', type: 'expense', amountCents: 1200 },
    { personId: 'p1', date: '2026-11-12', type: 'income', amountCents: 5000 },
    { personId: 'p2', date: '2026-12-02', type: 'expense', amountCents: 3400 },
    { personId: 'p2', date: '2026-10-31', type: 'expense', amountCents: 900 },
    { personId: 'p1', date: '2026-09-03', type: 'expense', amountCents: 700 },
    { personId: 'p1', date: '2026-06-03', type: 'expense', amountCents: 800 },
  ];
  const indexes = context.buildLedgerOverviewIndexes(
    transactions,
    'expense',
    'p1',
    ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'],
  );

  assert.equal(indexes.peopleCounts.get('p1'), 4);
  assert.equal(indexes.peopleCounts.get('p2'), 2);
  assert.equal(indexes.monthTotals.get('2026-12'), 1200);
  assert.equal(indexes.monthTotals.get('2026-09'), 700);
  assert.equal(indexes.monthTotals.get('2026-10'), 0, 'other bookkeepers are excluded from trend totals');
  assert.equal(indexes.monthTotals.get('2026-11'), 0, 'opposite transaction types are excluded');
  assert.equal(indexes.monthTotals.has('2026-06'), false, 'months outside the six displayed slots are ignored');
});

test('knowledge card excerpt is cached per object and invalidated when its content changes', () => {
  const source = section('function knowledgeCategoryName(note)', 'function renderKnowledgeNoteCard(n)');
  let calls = 0;
  const context = {
    knowledgeExcerpt(value, max) {
      calls++;
      return String(value || '').slice(0, max);
    },
  };
  vm.createContext(context);
  vm.runInContext(source, context);

  const note = { id: 'n1', content: 'first version of the note' };
  assert.equal(context.knowledgeNoteExcerpt(note, 5), 'first');
  assert.equal(context.knowledgeNoteExcerpt(note, 12), 'first versio');
  assert.equal(calls, 1, 'different preview lengths reuse the same extracted text');

  note.content = 'updated note body';
  assert.equal(context.knowledgeNoteExcerpt(note, 7), 'updated');
  assert.equal(calls, 2, 'content changes invalidate the cached excerpt');
});

test('media liveness checks reread cross-tab storage while caching unchanged persisted workspace parsing', () => {
  const source = section('const workspaceNoteMediaReferenceCache=new WeakMap();', 'function scheduleLocalMediaGc(');
  const firstRef = 'indexeddb-media://11111111-1111-4111-8111-111111111111';
  const secondRef = 'indexeddb-media://22222222-2222-4222-8222-222222222222';
  let persisted = JSON.stringify({ notes: [{ content: `<img src="${firstRef}">` }] });
  let storageReads = 0;
  let parseCalls = 0;
  let richChecks = 0;
  let leaseChecks = 0;

  const context = {
    state: { notes: [{ content: `<img src="${firstRef}">` }] },
    STORAGE_KEY: 'workspace',
    pendingDeleteUndos: [],
    stagedLocalMediaReferences: new Set(),
    window: {
      EmbeddedMediaStore: {
        isReference: reference => String(reference).startsWith('indexeddb-media://'),
      },
    },
    localStorage: {
      getItem(key) {
        assert.equal(key, 'workspace');
        storageReads++;
        return persisted;
      },
    },
    collectCrossTabMediaLeaseReferences() {
      leaseChecks++;
      return new Set();
    },
    document: { querySelectorAll: () => [] },
    isRichKnowledgeHtml(value) {
      richChecks++;
      return /<img\b|<a\b/i.test(String(value || ''));
    },
    sanitizeKnowledgeHtml: value => String(value || ''),
    JSON: {
      parse(value) {
        parseCalls++;
        return JSON.parse(value);
      },
    },
  };
  vm.createContext(context);
  vm.runInContext(source, context);

  assert.deepEqual(Array.from(context.collectLiveLocalMediaReferences()).sort(), [firstRef]);
  assert.deepEqual(Array.from(context.collectLiveLocalMediaReferences()).sort(), [firstRef]);
  assert.equal(storageReads, 2, 'current localStorage is still checked on every liveness check');
  assert.equal(parseCalls, 1, 'unchanged persisted workspace is only parsed once');
  assert.equal(richChecks, 2, 'state and persisted note media parsing are reused while content stays unchanged');
  assert.equal(leaseChecks, 2, 'cross-tab leases continue to be checked on every liveness check');

  persisted = JSON.stringify({ notes: [{ content: `<img src="${secondRef}">` }] });
  const refreshed = Array.from(context.collectLiveLocalMediaReferences()).sort();
  assert.deepEqual(refreshed, [firstRef, secondRef]);
  assert.equal(parseCalls, 2, 'a changed persisted payload is parsed immediately');
  assert.equal(storageReads, 3);
  assert.equal(leaseChecks, 3);
});
