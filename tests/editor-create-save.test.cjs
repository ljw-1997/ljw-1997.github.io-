const test = require('node:test');
const assert = require('node:assert/strict');
const app = require('./helpers/runtime-source.cjs').readApplicationSource();
const submitStart = app.indexOf("document.addEventListener('submit'");
const submitEnd = app.indexOf("document.addEventListener('change'", submitStart);
const submit = app.slice(submitStart, submitEnd);

function branch(start, end) {
  const i = submit.indexOf(start);
  const j = submit.indexOf(end, i + start.length);
  assert.notEqual(i, -1, `${start} must exist`);
  assert.notEqual(j, -1, `${end} boundary must exist`);
  return submit.slice(i, j);
}

test('new record, resource and knowledge card roll back when local save fails', () => {
  const cases = [
    ["if(type==='record')", "if(type==='resource-edit')", 'state.records.pop()'],
    ["if(type==='resource')", "if(type==='note')", 'state.resources.pop()'],
    ["if(type==='note')", "if(type==='settings')", 'state.notes.pop()']
  ];
  for (const [start, end, rollback] of cases) {
    const source = branch(start, end);
    assert.match(source, /if\(!save\(\)\)/, `${start} must check persistence result`);
    assert.ok(source.includes(rollback), `${start} must roll back its append`);
    assert.ok(source.indexOf('if(!save())') < source.indexOf('renderApp()'), `${start} must not render success before persistence`);
  }
});

test('new and edited daily records keep a validated work/study/life domain and non-negative duration', () => {
  const create = branch("if(type==='record')", "if(type==='resource-edit')");
  const edit = branch("if(type==='record-edit')", "if(type==='record')");
  for (const source of [create, edit]) {
    assert.match(source, /\['work','study','life'\]\.includes\(val\('domain'\)\)/);
    assert.match(source, /minutes:Math\.max\(0,Math\.min\(1440/);
    assert.match(source, /if\(!save\(\)\)/);
  }
});

test('profile settings roll back when local persistence fails', () => {
  const settings = branch("if(type==='settings')", '});');
  assert.match(settings, /const previousProfileName=state\.profileName/);
  assert.match(settings, /if\(!save\(\)\)\{state\.profileName=previousProfileName;return;\}/);
});

test('delete undo checks persistence and restores pending undo state on failure', () => {
  const start = app.indexOf('function undoLastDelete(');
  const end = app.indexOf('\nfunction showToast', start);
  const undo = app.slice(start, end);
  assert.match(undo, /const previousState=state/);
  assert.match(undo, /if\(!save\(\)\)/);
  assert.match(undo, /state=previousState/);
  assert.match(undo, /pendingDeleteUndos\.splice/);
  assert.match(undo, /persistPendingDeleteUndos\(\)/);
});

test('legacy course, lesson and stage form submit handlers are absent', () => {
  assert.doesNotMatch(submit, /type==='(?:lesson-create|course|course-edit|lesson-edit|stage-edit)'/);
});
