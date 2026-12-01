const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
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

test('new lesson, course, record, resource and knowledge card rollback when local save fails', () => {
  const cases = [
    ["if(type==='lesson-create')", "if(type==='course-edit')", 'lessonBucket.pop()'],
    ["if(type==='record')", "if(type==='course')", 'state.records.pop()'],
    ["if(type==='course')", "if(type==='resource-edit')", 'state.customCourses.pop()'],
    ["if(type==='resource')", "if(type==='note')", 'state.resources.pop()'],
    ["if(type==='note')", "if(type==='settings')", 'state.notes.pop()']
  ];
  for (const [start, end, rollback] of cases) {
    const source = branch(start, end);
    assert.match(source, /if\(!save\(\)\)/, `${start} must check persistence result`);
    assert.ok(source.includes(rollback), `${start} must roll back its in-memory append`);
    assert.ok(source.indexOf('if(!save())') < source.indexOf('renderApp()'), `${start} must not leave the form before persistence succeeds`);
  }
});

test('profile settings roll back when local persistence fails', () => {
  const settings = branch("if(type==='settings')", '});');
  assert.match(settings, /const previousProfileName=state\.profileName/);
  assert.match(settings, /if\(!save\(\)\)\{state\.profileName=previousProfileName;return;\}/);
});

test('course completion toggles roll back when local persistence fails', () => {
  const start = app.indexOf('function toggleLesson(');
  const end = app.indexOf('\nfunction collectWorkspaceStorageMediaReferences', start);
  const toggle = app.slice(start, end);
  assert.match(toggle, /if\(!save\(\)\)/);
  assert.match(toggle, /state\.completedLessons\.splice/);
  assert.ok(toggle.indexOf('if(!save())') < toggle.indexOf('renderApp()'));
});

test('delete undo checks persistence and restores its pending undo record when saving fails', () => {
  const start = app.indexOf('function undoLastDelete(');
  const end = app.indexOf('\nfunction showToast', start);
  const undo = app.slice(start, end);
  assert.match(undo, /const previousState=state/);
  assert.match(undo, /if\(!save\(\)\)/);
  assert.match(undo, /state=previousState/);
  assert.match(undo, /pendingDeleteUndos\.splice/);
  assert.match(undo, /persistPendingDeleteUndos\(\)/);
});
