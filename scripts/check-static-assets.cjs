'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const failures = [];
const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
function checkLocalReference(owner, rawReference, baseDirectory = root) {
  const reference = rawReference.split(/[?#]/, 1)[0];
  if (!reference || /^(?:[a-z]+:)?\/\//i.test(reference) || reference.startsWith('data:') || reference.startsWith('#')) return;
  const clean = decodeURIComponent(reference.replace(/^\.\//, ''));
  const target = path.resolve(baseDirectory, clean);
  if (!target.startsWith(root + path.sep) && target !== root) { failures.push(`${owner}: reference escapes project root: ${rawReference}`); return; }
  if (!fs.existsSync(target) || !fs.statSync(target).isFile()) failures.push(`${owner}: missing local asset ${rawReference}`);
}
for (const match of index.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)) checkLocalReference('index.html script', match[1]);
for (const match of index.matchAll(/<link\b[^>]*\bhref=["']([^"']+)["'][^>]*>/gi)) if (/stylesheet/i.test(match[0])) checkLocalReference('index.html stylesheet', match[1]);
if (!index.includes("window.location.protocol === 'file:'")) failures.push('index.html: missing file:// runtime selection.');
if (!/runtime\.src = '\.\/file-runtime\.js\?v=24\.6\.1-20261201\.1'/.test(index)) failures.push('index.html: file:// must load versioned file-runtime.js.');
if (!/appModule\.src = '\.\/app\.js\?v=24\.6\.1-20261201\.1'/.test(index) || !/syncModule\.src = '\.\/sync-client\.js\?v=24\.6\.1-20261201\.1'/.test(index)) failures.push('index.html: HTTP(S) module runtime missing versioned entry points.')
checkLocalReference('file:// runtime', './file-runtime.js');
if (fs.existsSync(path.join(root, 'data'))) failures.push('retired curriculum/course data directory must not be shipped.');
for (const retired of ['data-page=\"learning\"', '学习地图', '课程进度']) {
  if (index.includes(retired)) failures.push(`index.html: retired learning-map UI reference remains: ${retired}`);
}
const runtimeFiles = ['app.js','sync-client.js','core/workspace-store.mjs','views/page-renderers.mjs','editor/rich-editor-controller.mjs'];
const importPattern = /\b(?:import\s+(?:[^'";]*?\s+from\s+)?|export\s+[^'";]*?\s+from\s+)["'](\.{1,2}\/[^"']+)["']/g;
for (const relative of runtimeFiles) {
  const absolute=path.join(root,relative);
  if (!fs.existsSync(absolute)) { failures.push(`missing runtime module: ${relative}`); continue; }
  for (const match of fs.readFileSync(absolute,'utf8').matchAll(importPattern)) checkLocalReference(relative,match[1],path.dirname(absolute));
}
if (failures.length) { process.stderr.write(failures.map(x=>`✗ ${x}`).join('\n')+'\n'); process.exitCode=1; }
else process.stdout.write(`Static asset check passed (${runtimeFiles.length} runtime modules inspected; retired map data directory and navigation references absent).\n`);
