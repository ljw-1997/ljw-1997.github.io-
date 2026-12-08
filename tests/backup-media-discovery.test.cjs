const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const app = fs.readFileSync(require.resolve('../app.js'), 'utf8');
function section(start, end) {
  const from = app.indexOf(start);
  const to = app.indexOf(end, from + start.length);
  assert.ok(from >= 0 && to > from, `missing source section ${start}`);
  return app.slice(from, to);
}

const mediaHelpers = section('const STABLE_MEDIA_REFERENCE_PATTERN=', 'function collectLiveLocalMediaReferences()');
const backupCollector = section('function collectBackupMediaReferences(value,result=new Set()){', 'function replaceRichContentMediaReferences(');
const mediaRemapper = section('function replaceRichContentMediaReferences(', 'let legacyMediaMigrationPromise=null;');
const migration = section('async function migrateLegacyInlineMediaToIndexedDb(){', 'async function exportWorkspacePackage(){');
const exporter = section('async function exportWorkspacePackage(){', 'async function exportData(){');
const importer = section('async function importBackupPackage(file)', 'async function importBackupFile(file)');

const imageRef = 'indexeddb-media://11111111-1111-4111-8111-111111111111';
const attachmentRef = 'supabase-storage://knowledge-media/22222222-2222-4222-8222-222222222222/manual.pdf';
const decoyRef = 'indexeddb-media://33333333-3333-4333-8333-333333333333';

function createParserContext() {
  const context = {
    DOMParser: undefined,
    isRichKnowledgeHtml: value => /<\/?(?:img|a|p|div)\b/i.test(String(value || '')),
    sanitizeKnowledgeHtml: value => String(value || ''),
    isPlainObject: value => Boolean(value && typeof value === 'object' && !Array.isArray(value)),
    console,
    Set, Map, Array, String, Number, Object, RegExp, JSON,
  };
  vm.createContext(context);
  vm.runInContext(`${mediaHelpers}\n${backupCollector}\n${mediaRemapper}\nfunction collectWorkspaceStorageMediaReferences(value,result=new Set()){\n if(typeof value==='string')return collectRichContentMediaReferences(value,result,false);\n if(!value||typeof value!=='object')return result;\n if(Array.isArray(value.notes))value.notes.forEach(note=>collectRichContentMediaReferences(note?.content,result,false));\n else if(value.kind==='object'||value.kind==='array'||value.kind==='value')collectUndoPatchMediaReferences(value,result,false);\n return result;\n}\n${section('function collectUndoPatchMediaReferences(', 'function collectWorkspaceStorageMediaReferences(')}`, context);
  return context;
}

test('backup discovery counts actual rich media nodes, not media-looking text in unrelated fields', () => {
  const context = createParserContext();
  const state = {
    notes: [{
      id: 'n1', title: 'two real attachments',
      content: `<p><img src="${imageRef}"></p><p><a class="rich-attachment" href="${attachmentRef}" download="manual.pdf">manual</a></p><p>普通文字中包含 ${decoyRef}</p>`,
    }],
    records: [{ id: 'r1', content: `普通记录正文 ${decoyRef}` }],
    resources: [{ id: 'res1', url: `https://example.test/?ref=${decoyRef}`, desc: `说明文字 ${decoyRef}` }],
    ledgerTransactions: [{ id: 'tx1', note: `备注 ${decoyRef}` }],
  };
  const refs = Array.from(vm.runInContext('collectBackupMediaReferences(state)', Object.assign(context, { state })));
  assert.deepEqual(refs.sort(), [imageRef, attachmentRef].sort());
  const live = Array.from(vm.runInContext('collectWorkspaceStorageMediaReferences(state)', context));
  assert.deepEqual(live.sort(), [imageRef, attachmentRef].sort());
});

test('ordinary hyperlinks are not packaged as attachment objects', () => {
  const context = createParserContext();
  context.state = { notes: [{ content: `<p><a href="${attachmentRef}">普通链接，没有附件 class 或 download 属性</a></p>` }] };
  const refs = Array.from(vm.runInContext('collectBackupMediaReferences(state)', context));
  assert.deepEqual(refs, []);
});

test('repeated rich nodes referencing one media object count as one unique attachment object', () => {
  const context = createParserContext();
  context.state = { notes: [{ content: `<p><img src="${imageRef}"></p><p><img src="${imageRef}"></p><p><a class="rich-attachment" href="${attachmentRef}" download="one.pdf">one</a><a class="rich-attachment" href="${attachmentRef}" download="copy.pdf">copy</a>` }] };
  const refs = Array.from(vm.runInContext('collectBackupMediaReferences(state)', context));
  assert.deepEqual(refs.sort(), [imageRef, attachmentRef].sort());
});

test('backup reference remapping only changes actual image and downloadable attachment nodes', () => {
  const context = createParserContext();
  const source = {
    notes: [{ id: 'n1', content: `<img src="${imageRef}"><a class="rich-attachment" href="${attachmentRef}" download="x.pdf">x</a>` }],
    records: [{ id: 'r1', content: `literal ${imageRef}` }],
  };
  const map = new Map([[imageRef, 'indexeddb-media://44444444-4444-4444-8444-444444444444'], [attachmentRef, 'indexeddb-media://55555555-5555-4555-8555-555555555555']]);
  context.source = source;
  context.map = map;
  const output = vm.runInContext('replaceBackupMediaReferences(source,map)', context);
  assert.match(output.notes[0].content, /44444444-4444-4444-8444-444444444444/);
  assert.match(output.notes[0].content, /55555555-5555-4555-8555-555555555555/);
  assert.match(mediaRemapper, /node\.setAttribute\('data-media-ref',next\)/);
  assert.match(mediaRemapper, /node\.removeAttribute\('data-storage-ref'\)/);
  assert.equal(output.records[0].content, `literal ${imageRef}`);
  assert.equal(source.notes[0].content.includes('44444444'), false, 'source snapshot is not mutated');
});

test('deleted knowledge-card media remains live only through a note-path Undo patch', () => {
  const context = createParserContext();
  const patch = {
    kind: 'object',
    changes: [{ key: 'notes', op: 'update', patch: {
      kind: 'array', path: ['notes'], changes: [{ op: 'restore', key: 'id:n1', index: 0, value: { id: 'n1', title: 'deleted', category: 'test', content: `<img src=\"${imageRef}\">` } }],
    } }],
  };
  context.patch = patch;
  const refs = Array.from(vm.runInContext('collectWorkspaceStorageMediaReferences(patch)', context));
  assert.deepEqual(refs, [imageRef]);
  const nonNotePatch = { kind: 'object', changes: [{ key: 'records', op: 'update', patch: { kind: 'array', path: ['records'], changes: [{ op: 'restore', value: { id: 'r1', content: `<img src=\"${decoyRef}\">` } }] } }] };
  context.patch = nonNotePatch;
  assert.deepEqual(Array.from(vm.runInContext('collectWorkspaceStorageMediaReferences(patch)', context)), []);
});

test('legacy inline-media migration only extracts Data URLs from actual media nodes in note content', () => {
  assert.match(migration, /original\.notes\)\?original\.notes:\[\]/);
  assert.match(migration, /collectRichContentMediaReferences\(note\?\.content,matches,true\)/);
  assert.match(migration, /filter\(reference=>reference\.startsWith\('data:'\)\)/);
  assert.doesNotMatch(migration, /const scan=value/);
});

test('ZIP export asserts one manifest entry and one archive file per unique semantic media reference', () => {
  assert.match(exporter, /collectBackupMediaReferences\(backupState\)/);
  assert.match(exporter, /manifestReferences\.size!==references\.length/);
  assert.match(exporter, /files\.length!==references\.length/);
  assert.match(exporter, /exporterVersion:'21\.2\.10'/);
  assert.match(exporter, /包含 \$\{manifest\.media\.length\} 个附件对象/);
});

test('legacy ZIP import skips unreferenced false-positive media but current archives stay strict', () => {
  assert.match(importer, /const strictMediaManifest=typeof manifest\.exporterVersion==='string'/);
  assert.match(importer, /if\(!workspaceRefs\.has\(entry\.reference\)\)/);
  assert.match(importer, /if\(strictMediaManifest\)throw new Error/);
  assert.match(importer, /skippedUnreferencedCount/);
  assert.match(importer, /if\(!seen\.has\(reference\)\)throw new Error/);
});
