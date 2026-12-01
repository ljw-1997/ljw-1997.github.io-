const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const app = require('./helpers/runtime-source.cjs').readApplicationSource();
const progressStart = app.indexOf('function setRichUploadProgress(');
const progressEnd = app.indexOf('\nfunction finishRichUploadProgress', progressStart);
const progress = app.slice(progressStart, progressEnd);
const submitStart = app.indexOf("document.addEventListener('submit'");
const submitEnd = app.indexOf("document.addEventListener('change'", submitStart);
const submit = app.slice(submitStart, submitEnd);

test('save buttons are disabled while rich media is being read or uploaded', () => {
  assert.match(progress, /phase==='uploading'/);
  assert.match(progress, /Array\.from\(form\.elements\|\|\[\]\)/);
  assert.match(progress, /button\.matches\('button\[type=\\\"submit\\\"\],input\[type=\\\"submit\\\"\]'\)/);
  assert.match(progress, /button\.disabled=true/);
  assert.match(progress, /entry\.button\.disabled=entry\.disabled/);
});

test('upload progress includes submit buttons associated from outside the form via form.elements', () => {
  assert.match(progress, /Array\.from\(form\.elements\|\|\[\]\)/);
  assert.match(progress, /button\.matches/);
  assert.match(progress, /_richUploadSubmitStates/);
});

test('form submission is blocked while image or attachment insertion is pending', () => {
  assert.match(submit, /pendingRichUpload/);
  assert.match(submit, /hasPendingRichUpload\(form\)/);
  assert.match(app, /panel\.dataset\.state==='uploading'/);
  assert.match(submit, /请等待完成后再保存/);
});

test('media insertion updates the hidden form field after insertion', () => {
  const start = app.indexOf('function replaceSelectionWithHtml(');
  const end = app.indexOf('\nfunction closeMediaLightbox', start);
  const insert = app.slice(start, end);
  assert.match(insert, /updateRichEditorHidden\(editor\)/);
  assert.match(insert, /dispatchEvent\(new Event\('input'/);
});

test('the editor cannot be closed or returned to reading mode while an upload is pending', () => {
  assert.match(app, /hasPendingRichUpload\(document\.querySelector\('#modal-root'\)\|\|document\)&&\['close-modal','view-note'\]/);
  assert.match(app, /e\.key==='Escape'&&ui\.modal\)\{if\(hasPendingRichUpload/);
  assert.match(app, /请等待插入完成后再关闭编辑窗口/);
});

test('pending rich uploads are detected only while the progress panel is visible and uploading', () => {
  assert.match(app, /function hasPendingRichUpload\(root=document\)\{return Array\.from\(root\.querySelectorAll\('\[data-rich-upload-status\]'\)\)\.some\(panel=>!panel\.hidden&&panel\.dataset\.state==='uploading'\)/);
});
