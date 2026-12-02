const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const submitStart = app.indexOf("document.addEventListener('submit'");
const submitEnd = app.indexOf("document.addEventListener('change'", submitStart);
assert.notEqual(submitStart, -1, 'form submit listener must exist');
assert.notEqual(submitEnd, -1, 'form submit listener must have a boundary');
const submitHandler = app.slice(submitStart, submitEnd);
const editStart = submitHandler.indexOf("if(type==='note-edit')");
const editEnd = submitHandler.indexOf("if(type==='resource-edit')", editStart);
assert.notEqual(editStart, -1, 'note edit submit branch must exist');
assert.notEqual(editEnd, -1, 'note edit branch must end before resource edit');
const noteEdit = submitHandler.slice(editStart, editEnd);

test('note edit synchronizes live Tiptap HTML before sanitizing and saving, not stale FormData', () => {
  assert.match(noteEdit, /form\.querySelector\('\[data-tiptap-mount\]'\)/);
  assert.match(noteEdit, /window\.RichEditor\.syncForm\(form\)/);
  assert.match(noteEdit, /sanitizeKnowledgeHtml\(hidden\?hidden\.value/);
});

test('note edit does not close or announce success when local persistence fails', () => {
  assert.match(noteEdit, /if\(!save\(\)\)\{Object\.assign\(note,previous\);return;\}/);
  assert.ok(noteEdit.indexOf('if(!save())') < noteEdit.indexOf("ui.noteMode='view'"));
  assert.ok(noteEdit.indexOf('if(!save())') < noteEdit.indexOf("showToast('知识卡片已更新')"));
});

test('note edit restores the in-memory card when localStorage rejects the write', () => {
  assert.match(noteEdit, /const previous=\{title:note\.title,category:note\.category,content:note\.content,updatedAt:note\.updatedAt\}/);
  assert.match(noteEdit, /Object\.assign\(note,previous\)/);
});

test('successful note edits only show completion after save returns true', () => {
  assert.match(noteEdit, /if\(!save\(\)\)[\s\S]*?ui\.noteMode='view'[\s\S]*?showToast\('知识卡片已更新'\)/);
});

test('other edit forms also preserve the editor when persistence fails', () => {
  const branches = [
    ["if(type==='record-edit')", "if(type==='record')"],
    ["if(type==='resource-edit')", "if(type==='resource')"]
  ];
  for (const [start, end] of branches) {
    const from = submitHandler.indexOf(start);
    const to = submitHandler.indexOf(end, from + start.length);
    assert.notEqual(from, -1, `${start} branch must exist`);
    assert.notEqual(to, -1, `${end} boundary must exist`);
    const branch = submitHandler.slice(from, to);
    assert.match(branch, /if\(!save\(\)\)/, `${start} must check save result`);
    assert.ok(branch.indexOf('if(!save())') < branch.indexOf('renderApp()'), `${start} must not render the success view before persistence`);
  }
});

test('note edit rollback behavior is exercised with a simulated failed persistence call', () => {
  const note = { id: 'note-1', title: '旧标题', category: '旧分类', content: '<p>旧正文</p>', updatedAt: 'old-time' };
  const state = { notes: [note] };
  const ui = { noteMode: 'edit', modal: 'knowledge-detail' };
  let rendered = 0;
  const hidden = { value: '<p>隐藏字段旧值</p>' };
  const form = {
    dataset: { id: 'note-1' },
    querySelector(selector) {
      if (selector === '[data-tiptap-mount]') return {};
      if (selector === 'textarea[name="content"]') return hidden;
      return null;
    }
  };
  const richEditor={get:()=>({commands:{focus(){}}}),syncForm:()=>{hidden.value='<p>新正文</p>';return true;}};
  const fn = new Function('type','form','state','ui','fd','val','save','sanitizeKnowledgeHtml','renderApp','showToast','cleanupRemovedKnowledgeMedia','window', `${noteEdit};`);
  fn('note-edit',form,state,ui,{get:()=>''},key=>key==='title'?'新标题':key==='category'?'新分类':'',()=>false,value=>value,()=>{rendered++;},()=>{},()=>{}, {RichEditor:richEditor});
  assert.deepEqual(note,{id:'note-1',title:'旧标题',category:'旧分类',content:'<p>旧正文</p>',updatedAt:'old-time'});
  assert.equal(ui.noteMode,'edit');
  assert.equal(ui.modal,'knowledge-detail');
  assert.equal(rendered,0);
});

test('note edit commits current rich content when persistence succeeds', () => {
  const note = { id: 'note-1', title: '旧标题', category: '旧分类', content: '<p>旧正文</p>' };
  const state = { notes: [note] };
  const ui = { noteMode: 'edit', modal: 'knowledge-detail' };
  let rendered = 0;
  let successMessage = '';
  const hidden = { value: '<p>过期隐藏值</p>' };
  const form = {
    dataset: { id: 'note-1' },
    querySelector(selector) {
      if (selector === '[data-tiptap-mount]') return {};
      if (selector === 'textarea[name="content"]') return hidden;
      return null;
    }
  };
  const richEditor={get:()=>({commands:{focus(){}}}),syncForm:()=>{hidden.value='<p>新正文</p>';return true;}};
  const fn = new Function('type','form','state','ui','fd','val','save','sanitizeKnowledgeHtml','renderApp','showToast','cleanupRemovedKnowledgeMedia','window', `${noteEdit};`);
  fn('note-edit',form,state,ui,{get:()=>''},key=>key==='title'?'新标题':key==='category'?'新分类':'',()=>true,value=>value,()=>{rendered++;},message=>{successMessage=message;},()=>{}, {RichEditor:richEditor});
  assert.equal(note.title,'新标题');
  assert.equal(note.category,'新分类');
  assert.equal(note.content,'<p>新正文</p>');
  assert.equal(ui.noteMode,'view');
  assert.equal(ui.modal,'knowledge-detail');
  assert.equal(rendered,1);
  assert.equal(successMessage,'知识卡片已更新');
});

test('failed localStorage writes do not clear pending delete undo state or notify cloud sync', () => {
  const vm = require('node:vm');
  const start = app.indexOf('function save(){');
  const end = app.indexOf('\n}', start) + 2;
  const saveSource = app.slice(start,end);
  assert.ok(start >= 0 && end > start);
  const events = [];
  const context = {
    workspaceRecovery: {active:false},
    STORAGE_KEY: 'embedded-lab-workspace-v1',
    preserveUndoOnNextSave: false,
    clearPendingDeleteUndo: () => events.push('clear-undo'),
    state: {notes:[]},
    localStorage: {setItem(){events.push('write');throw Object.assign(new Error('quota'),{name:'QuotaExceededError'});}},
    notifyEmbeddedSyncLocalSave: () => events.push('notify-sync'),
    showToast: message => events.push(`toast:${message}`),
    setTimeout: callback => { callback(); return 1; },
    JSON
  };
  vm.runInNewContext(`${saveSource}; globalThis.result = save();`,context);
  assert.equal(context.result,false);
  assert.deepEqual(events.filter(x=>x==='clear-undo'||x==='notify-sync'),[]);
  assert.ok(events.some(x=>String(x).includes('存储空间不足')));
});

test('pending delete undo state is cleared only after the localStorage write succeeds', () => {
  const vm = require('node:vm');
  const start = app.indexOf('function save(){');
  const end = app.indexOf('\n}', start) + 2;
  const saveSource = app.slice(start,end);
  const events = [];
  const context = {
    workspaceRecovery: {active:false},
    STORAGE_KEY: 'embedded-lab-workspace-v1',
    preserveUndoOnNextSave: false,
    clearPendingDeleteUndo: () => events.push('clear-undo'),
    state: {notes:[]},
    localStorage: {setItem(){events.push('write');}},
    notifyEmbeddedSyncLocalSave: () => events.push('notify-sync'),
    showToast: () => {}, setTimeout: callback => {callback();return 1;}, JSON
  };
  vm.runInNewContext(`${saveSource}; globalThis.result = save();`,context);
  assert.equal(context.result,true);
  assert.deepEqual(events,['write','clear-undo','notify-sync']);
});
