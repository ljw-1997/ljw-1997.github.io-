const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'sync-client.js'), 'utf8');
const start = source.indexOf('  function encodeTusMetadataValue(value) {');
const end = source.indexOf('  async function uploadStorageObject(', start);
assert.ok(start >= 0 && end > start, 'TUS upload helpers must remain grouped in sync-client.js');
const helperSource = 'const TUS_CHUNK_BYTES = 6 * 1024 * 1024;\n' + source.slice(start, end) + '\n globalThis.__tusTest = { getTusEndpoint, uploadTusResumable };';

function createFakeXhrHarness({ partialCommitOnFirstPatch = false } = {}) {
  const server = {
    offset: 0,
    uploadLength: 0,
    patches: [],
    metadata: '',
    postHeaders: null,
    authHeaders: null,
    firstPatchInterrupted: false
  };
  class FakeXHR {
    constructor() {
      this.headers = {};
      this.responseHeaders = {};
      this.uploadListeners = {};
      this.upload = {
        addEventListener: (name, callback) => { this.uploadListeners[name] = callback; }
      };
      this.status = 0;
      this.responseText = '';
      this.statusText = '';
    }
    open(method, url) { this.method = method; this.url = url; }
    setRequestHeader(name, value) { this.headers[name.toLowerCase()] = String(value); }
    getResponseHeader(name) { return this.responseHeaders[name.toLowerCase()] || null; }
    send(body) {
      queueMicrotask(() => {
        if (this.method === 'POST') {
          server.uploadLength = Number(this.headers['upload-length']);
          server.metadata = this.headers['upload-metadata'];
          server.postHeaders = { ...this.headers };
          this.status = 201;
          this.responseHeaders.location = '/storage/v1/upload/resumable/session-123';
          this.onload();
          return;
        }
        if (this.method === 'HEAD') {
          this.status = 204;
          this.responseHeaders['upload-offset'] = String(server.offset);
          this.onload();
          return;
        }
        if (this.method === 'PATCH') {
          const requestedOffset = Number(this.headers['upload-offset']);
          const size = Number(body && body.size || 0);
          server.patches.push({ requestedOffset, size, contentType: this.headers['content-type'] });
          if (requestedOffset !== server.offset) {
            this.status = 409;
            this.responseText = JSON.stringify({ message: 'Upload offset mismatch' });
            this.onload();
            return;
          }
          if (partialCommitOnFirstPatch && !server.firstPatchInterrupted) {
            server.firstPatchInterrupted = true;
            server.offset += Math.max(1, Math.floor(size / 2));
            this.onerror(); // Simulate the server committing bytes while the response is lost.
            return;
          }
          server.offset += size;
          this.status = 204;
          this.responseHeaders['upload-offset'] = String(server.offset);
          const progress = this.uploadListeners.progress;
          if (progress) progress({ lengthComputable: true, loaded: size, total: size });
          this.onload();
          return;
        }
        this.status = 405;
        this.onload();
      });
    }
  }
  const context = {
    XMLHttpRequest: FakeXHR,
    TextEncoder,
    URL,
    Blob,
    btoa,
    setTimeout: callback => { queueMicrotask(callback); return 1; },
    console,
    Uint8Array,
    Math,
    Promise,
    globalThis: null
  };
  context.globalThis = context;
  vm.runInNewContext(helperSource, context, { filename: 'sync-client-tus-helpers.js' });
  return { api: context.__tusTest, server };
}

test('TUS endpoint prefers the project direct Storage hostname', () => {
  const { api } = createFakeXhrHarness();
  assert.equal(
    api.getTusEndpoint('https://abc123xyz.supabase.co'),
    'https://abc123xyz.storage.supabase.co/storage/v1/upload/resumable'
  );
  assert.equal(
    api.getTusEndpoint('https://storage.example.test'),
    'https://storage.example.test/storage/v1/upload/resumable'
  );
});

test('TUS uploads use 6 MiB chunks, authenticated metadata and report completion', async () => {
  const { api, server } = createFakeXhrHarness();
  const size = 12 * 1024 * 1024 + 123;
  const file = new Blob([new Uint8Array(size)], { type: 'application/pdf' });
  const progress = [];
  await api.uploadTusResumable(
    file,
    'https://abc123xyz.storage.supabase.co/storage/v1/upload/resumable',
    { apikey: 'public-key', Authorization: 'Bearer test-access-token' },
    { bucketName: 'knowledge-media', objectName: 'user-id/file.pdf', contentType: 'application/pdf', cacheControl: '3600' },
    value => progress.push(value)
  );
  assert.equal(server.uploadLength, size);
  assert.equal(server.offset, size);
  assert.deepEqual(server.patches.map(item => item.size), [6 * 1024 * 1024, 6 * 1024 * 1024, 123]);
  assert.ok(server.patches.every(item => item.contentType === 'application/offset+octet-stream'));
  assert.match(server.metadata, /bucketName [A-Za-z0-9+/=]+/);
  assert.match(server.metadata, /objectName [A-Za-z0-9+/=]+/);
  assert.equal(server.postHeaders['tus-resumable'], '1.0.0');
  assert.equal(server.postHeaders['authorization'], 'Bearer test-access-token');
  assert.equal(progress[0], 0);
  assert.equal(progress.at(-1), 100);
});

test('TUS resumes at the server committed offset when a PATCH response is lost', async () => {
  const { api, server } = createFakeXhrHarness({ partialCommitOnFirstPatch: true });
  const size = 10 * 1024 * 1024 + 17;
  const file = new Blob([new Uint8Array(size)], { type: 'application/zip' });
  await api.uploadTusResumable(
    file,
    'https://abc123xyz.storage.supabase.co/storage/v1/upload/resumable',
    { apikey: 'public-key', Authorization: 'Bearer test-access-token' },
    { bucketName: 'knowledge-media', objectName: 'user-id/archive.zip', contentType: 'application/zip', cacheControl: '3600' }
  );
  assert.equal(server.offset, size);
  assert.equal(server.patches[0].requestedOffset, 0);
  assert.equal(server.patches[1].requestedOffset, Math.floor((6 * 1024 * 1024) / 2));
  assert.equal(server.patches.reduce((sum, item) => sum + item.size, 0), size + Math.floor((6 * 1024 * 1024) / 2));
});
