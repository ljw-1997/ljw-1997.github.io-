const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');

function extractFunction(name, nextName) {
  const start = app.indexOf(`function ${name}(`);
  const end = app.indexOf(`\nfunction ${nextName}(`, start);
  assert.ok(start >= 0 && end > start, `${name} function source must remain discoverable`);
  return app.slice(start, end);
}

const rangeSource = extractFunction('ledgerRangeStart', 'ledgerFilteredTransactions');
const filterSource = extractFunction('ledgerFilteredTransactions', 'ledgerCategoryColor');
const rendererSource = extractFunction('renderLedger', 'renderResources');

function makeContext({ type = 'all', person = 'all' } = {}) {
  const context = {
    ui: { ledgerRange: 'all', ledgerTypeFilter: type, ledgerPersonFilter: person },
    state: {
      ledgerPeople: [{ id: 'p1', name: '小林' }, { id: 'p2', name: '小周' }],
      ledgerTransactions: [
        { id: 't1', date: '2026-12-01', type: 'expense', personId: 'p1', amountCents: 1200, createdAt: '2026-12-01' },
        { id: 't2', date: '2026-12-02', type: 'income', personId: 'p1', amountCents: 5000, createdAt: '2026-12-02' },
        { id: 't3', date: '2026-12-03', type: 'expense', personId: 'p2', amountCents: 3400, createdAt: '2026-12-03' },
        { id: 't4', date: '2026-12-04', type: 'income', personId: 'p2', amountCents: 9000, createdAt: '2026-12-04' },
      ],
    },
  };
  vm.createContext(context);
  vm.runInContext(`${rangeSource}\n${filterSource}`, context);
  return context;
}

test('ledger defaults to combined transactions from all bookkeepers', () => {
  const context = makeContext();
  const rows = context.ledgerFilteredTransactions();
  assert.equal(rows.length, 4);
  assert.deepEqual(rows.map(row => row.id).sort(), ['t1', 't2', 't3', 't4']);
});

test('ledger person filter limits records to the selected bookkeeper', () => {
  const context = makeContext({ person: 'p2' });
  const rows = context.ledgerFilteredTransactions();
  assert.equal(rows.length, 2);
  assert.ok(rows.every(row => row.personId === 'p2'));
});

test('ledger type and person filters are applied together', () => {
  const context = makeContext({ type: 'income', person: 'p2' });
  const rows = context.ledgerFilteredTransactions();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, 't4');
});

test('stale bookkeeper selection safely falls back to all bookkeepers', () => {
  const context = makeContext({ person: 'missing' });
  const rows = context.ledgerFilteredTransactions();
  assert.equal(context.ui.ledgerPersonFilter, 'all');
  assert.equal(rows.length, 4);
});

test('ledger renderer hides the opposite income or expense dashboard metrics when a type is selected', () => {
  assert.match(rendererSource, /typeFilter==='all'\s*\?/);
  assert.match(rendererSource, /ledger-stat-\$\{typeFilter\}/);
  assert.match(rendererSource, /const analysisType=typeFilter==='income'\?'income':'expense'/);
  assert.match(rendererSource, /const analysisRows=rows\.filter\(tx=>tx\.type===analysisType\)/);
  assert.match(rendererSource, /近六个月\$\{analysisTypeLabel\}趋势/);
});

test('ledger renderer exposes an all-bookkeepers default and selectable individual bookkeepers', () => {
  assert.match(rendererSource, /data-action="ledger-person-filter" data-person-id="all"/);
  assert.match(rendererSource, /data-action="ledger-person-filter" data-person-id="\$\{esc\(person\.id\)\}"/);
  assert.match(rendererSource, /只查看\$\{esc\(person\.name\)\}的记账/);
  assert.match(app, /if\(a==='ledger-person-filter'\)\{ui\.ledgerPersonFilter=el\.dataset\.personId\|\|'all';renderApp\(\);return;\}/);
});
