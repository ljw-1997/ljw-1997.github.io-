const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');

function referenceCrc32(bytes) {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index++) {
    let value = index;
    for (let bit = 0; bit < 8; bit++) value = (value & 1) ? (0xedb88320 ^ (value >>> 1)) : (value >>> 1);
    table[index] = value >>> 0;
  }
  let crc = 0xffffffff;
  for (const byte of bytes) crc = table[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

test('modal-only render path leaves the page body untouched and still delegates modal media-session lifecycle', () => {
  const app = read('app.js');
  assert.match(app, /function renderApp\(options=\{\}\)/);
  assert.match(app, /const renderMain=options\.renderMain!==false/);
  assert.match(app, /if\(renderMain\)\s*\{[\s\S]*?main\.innerHTML=/);
  assert.match(app, /function renderModalApp\(\)\{renderApp\(\{renderMain:false\}\);\}/);
  assert.match(app, /function openRecord\(id\)[\s\S]*?if\(ui\.page==='records'\)renderApp\(\);else renderModalApp\(\);/);
  for (const action of ['close-modal', 'open-modal', 'view-resource', 'edit-resource', 'open-note', 'view-note', 'edit-note', 'edit-record', 'cancel-record-edit']) {
    const line = app.split('\n').find(value => value.includes(`a==='${action}'`));
    assert.ok(line, `missing action ${action}`);
    assert.match(line, /renderModalApp\(\)/, `${action} should not rebuild the page body`);
  }
  assert.match(app, /captureRichEditorMediaSessions\(\)/);
  assert.match(app, /finalizeRichEditorMediaSessions\(previousRichEditorSessions\)/);
});

test('page-changing and data-changing operations retain the full render path', () => {
  const app = read('app.js');
  assert.match(app, /function navigate\(page\)[\s\S]*?renderApp\(\)/);
  assert.match(app, /if\(a==='ledger-range'\)[\s\S]*?renderApp\(\)/);
  assert.match(app, /if\(a==='select-record-date'\)[\s\S]*?renderApp\(\)/);
  assert.match(app, /if\(a==='delete-ledger-entry'[\s\S]*?renderApp\(\)/);
  assert.match(app, /if\(type==='settings'\)[\s\S]*?renderApp\(\)/);
});

test('ZIP archive calculates CRC32 in a lazy same-origin Worker and retains a main-thread fallback', () => {
  const archive = read('backup-archive.js');
  const worker = read('backup-crc-worker.js');
  assert.match(archive, /new root\.Worker\(workerUrl\.href\)/);
  assert.match(archive, /new root\.URL\('\.\/backup-crc-worker\.js', backupArchiveScriptUrl\)/);
  assert.match(archive, /async function crc32BlobFallback\(blob\)/);
  assert.match(archive, /return crc32BlobFallback\(blob\)/);
  assert.match(archive, /operation: 'crc32'/);
  assert.match(worker, /message\.operation !== 'crc32'/);
  assert.match(worker, /self\.postMessage\(\{ id: message\.id, crc \}\)/);
});

test('ZIP CRC Worker returns byte-identical standard CRC32 across chunk boundaries', async () => {
  const source = read('backup-crc-worker.js');
  const messages = [];
  const self = { postMessage: message => messages.push(message), onmessage: null };
  const context = { self, Blob, Uint8Array, Uint32Array, Math, setTimeout, Promise, String };
  vm.runInNewContext(source, context, { filename: 'backup-crc-worker.js' });
  const bytes = Uint8Array.from({ length: 1024 * 1024 + 791 }, (_, index) => (index * 43 + 29) % 256);
  await self.onmessage({ data: { id: 71, operation: 'crc32', blob: new Blob([bytes]) } });
  assert.equal(messages.length, 1);
  assert.equal(messages[0].id, 71);
  assert.equal(messages[0].crc, referenceCrc32(bytes));
  assert.equal(messages[0].error, undefined);
});

test('ZIP generation and verification fall back safely when Worker construction or execution fails', async () => {
  const source = read('backup-archive.js');
  for (const WorkerStub of [
    class WorkerConstructionFailure { constructor() { throw new Error('Worker blocked'); } },
    class WorkerExecutionFailure {
      constructor() { this.onmessage = null; this.onerror = null; }
      postMessage(message) { setImmediate(() => this.onmessage?.({ data: { id: message.id, error: 'Worker failed' } })); }
      terminate() {}
    },
  ]) {
    const context = {
      URL, Blob, TextEncoder, TextDecoder, Uint8Array, DataView,
      Map, Set, Promise, Math, JSON, Array, Object, String, Number, Error,
      Worker: WorkerStub,
      document: { currentScript: { src: 'https://zhixing.test/backup-archive.js?v=21.2.10' } },
    };
    context.window = context;
    vm.runInNewContext(source, context, { filename: 'backup-archive.js' });
    const archive = context.EmbeddedBackupArchive;
    const zip = await archive.createZip([{ name: 'fallback.bin', data: new Uint8Array([0, 3, 17, 128, 255]) }]);
    const parsed = await archive.readZip(zip);
    assert.deepEqual(Array.from(new Uint8Array(await parsed.get('fallback.bin').arrayBuffer())), [0, 3, 17, 128, 255]);
  }
});

test('V21.2.10 ships the CRC Worker, keeps workspace schema v5 and ZIP format v1', () => {
  const html = read('index.html');
  const app = read('app.js');
  const readme = read('README.md');
  const schema = read('workspace-schema.js');
  assert.match(app, /ZHIXING_APP_VERSION='21\.2\.10'/);
  assert.match(app, /exporterVersion:'21\.2\.10'/);
  assert.match(html, /backup-archive\.js\?v=21\.2\.10/);
  assert.match(html, /app\.js\?v=21\.2\.10/);
  assert.match(readme, /backup-crc-worker\.js/);
  assert.match(app, /function defaultState\(\)\{return \{version:5/);
  assert.match(app, /formatVersion:1,workspaceVersion:5/);
});
