const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const submitStart = app.indexOf("document.addEventListener('submit'");
const submitEnd = app.indexOf("document.addEventListener('change'", submitStart);
const submitHandler = app.slice(submitStart, submitEnd);

function branch(start, end) {
  const i = submitHandler.indexOf(start);
  const j = submitHandler.indexOf(end, i + start.length);
  assert.notEqual(i, -1, `${start} branch must exist`);
  assert.notEqual(j, -1, `${end} boundary must exist`);
  return submitHandler.slice(i, j);
}

test('new records, resources and knowledge cards roll back when local save fails', () => {
  const cases = [
    ["if(type==='record')", "if(type==='note-edit')", 'state.records.pop()'],
    ["if(type==='resource')", "if(type==='note')", 'state.resources.pop()'],
    ["if(type==='note')", '});', 'state.notes.pop()'],
  ];
  for (const [start, end, rollback] of cases) {
    const source = branch(start, end);
    assert.match(source, /if\(!save\(\)\)/, `${start} must check persistence result`);
    assert.ok(source.includes(rollback), `${start} must roll back its in-memory append`);
    assert.ok(source.indexOf('if(!save())') < source.indexOf('renderApp()'), `${start} must not leave the form before persistence succeeds`);
  }
});

test('record edits roll back when local persistence fails', () => {
  const source = branch("if(type==='record-edit')", "if(type==='record')");
  assert.match(source, /const previous=\{\.\.\.record\}/);
  assert.match(source, /if\(!save\(\)\)/);
  assert.match(source, /Object\.assign\(record,previous\)/);
});

test('profile settings roll back when local persistence fails', () => {
  const settings = branch("if(type==='settings')", "if(type==='record-edit')");
  assert.match(settings, /const previous=state\.profileName/);
  assert.match(settings, /if\(!save\(\)\)\{state\.profileName=previous;return;\}/);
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

test('retired map and course-progress code is absent from the application runtime', () => {
  assert.doesNotMatch(app, /completedLessons|customCourses|courseEdits|lessonEdits|stageEdits|addedLessons|deletedCourseIds|deletedLessonIds/);
  assert.doesNotMatch(app, /function\s+(?:toggleLesson|renderLearning|renderCourse|renderLesson)\s*\(/);
  assert.match(app, /domain:\['工作','学习','生活'\]/);
});
