const test = require('node:test');
const assert = require('node:assert/strict');
const media = require('../media-service.js');
const backup = require('../backup-service.js');

test('CRC32 matches the standard check vector', () => {
  assert.equal(backup.crc32(new TextEncoder().encode('123456789')).toString(16), 'cbf43926');
});

test('ZIP STORE archive round-trips files and verifies CRC32', async () => {
  const zip = await backup.createZip([
    { name: 'manifest.json', bytes: new TextEncoder().encode('{"ok":true}') },
    { name: 'workspace.json', bytes: new TextEncoder().encode('{"state":{}}') }
  ]);
  const files = await backup.readZip(zip);
  assert.equal(new TextDecoder().decode(files.get('manifest.json')), '{"ok":true}');
  assert.equal(new TextDecoder().decode(files.get('workspace.json')), '{"state":{}}');
});

test('ZIP reader rejects path traversal and corrupted file data', async () => {
  await assert.rejects(backup.createZip([{ name: '../workspace.json', bytes: 'x' }]), /不安全的文件路径/);
  const zip = await backup.createZip([{ name: 'workspace.json', bytes: 'original' }]);
  const bytes = new Uint8Array(await zip.arrayBuffer());
  const pos = new TextDecoder().decode(bytes).indexOf('original');
  bytes[pos] ^= 1;
  await assert.rejects(backup.readZip(bytes.buffer), /CRC32 校验失败/);
});

test('complete backup packages inline Base64 media as stable IndexedDB refs and validates hashes', async () => {
  const dataUrl = 'data:image/png;base64,aGVsbG8=';
  const workspace = {
    version: 4,
    mediaFormat: 1,
    records: [], resources: [], notes: [{ id: 'n1', title: '含图笔记', content: `<p><img src="${dataUrl}" alt="x"></p>` }]
  };
  const result = await backup.createFullBackup(workspace, async () => { throw new Error('resolver should not be used for inline data URL'); });
  assert.equal(result.mediaCount, 1);
  assert.match(result.workspace.notes[0].content, /indexeddb-media:\/\//);
  const restored = await backup.readFullBackup(result.blob);
  assert.equal(restored.media.length, 1);
  assert.equal(restored.media[0].blob.size, 5);
  assert.equal(await restored.media[0].blob.text(), 'hello');
  assert.equal(restored.workspace.notes[0].content, result.workspace.notes[0].content);
});

test('full backup includes IndexedDB media through the provided resolver', async () => {
  const id = '123e4567-e89b-42d3-a456-426614174000';
  const reference = media.referenceFor(id);
  const workspace = { version: 4, mediaFormat: 1, records: [], resources: [], notes: [{ id: 'n1', title: '笔记', content: `<img src="${reference}">` }] };
  const result = await backup.createFullBackup(workspace, async ref => ({ blob: new Blob(['media bytes'], { type: 'image/png' }), mime: 'image/png', name: 'photo.png' }));
  const restored = await backup.readFullBackup(result.blob);
  assert.equal(restored.media.length, 1);
  assert.equal(restored.media[0].name, 'photo.png');
  assert.equal(await restored.media[0].blob.text(), 'media bytes');
});

test('full backup reader returns declared media paths and rejects files outside the manifest', async () => {
  const id = '123e4567-e89b-42d3-a456-426614174001';
  const reference = media.referenceFor(id);
  const result = await backup.createFullBackup({
    version: 4, mediaFormat: 1, records: [], resources: [], notes: [{ id: 'n1', title: '笔记', content: `<img src="${reference}">` }]
  }, async () => ({ blob: new Blob(['proof'], { type: 'image/png' }), mime: 'image/png', name: 'proof.png' }));
  const parsed = await backup.readFullBackup(result.blob);
  assert.equal(parsed.media[0].path, result.manifest.media[0].path);
  const files = await backup.readZip(result.blob);
  const entries = Array.from(files, ([name, bytes]) => ({ name, bytes }));
  entries.push({ name: 'unexpected.txt', bytes: 'not declared' });
  const malicious = await backup.createZip(entries);
  await assert.rejects(backup.readFullBackup(malicious), /未在 manifest 声明/);
});

test('full backup validates media SHA-256 even when the ZIP CRC is internally consistent', async () => {
  const id = '123e4567-e89b-42d3-a456-426614174002';
  const reference = media.referenceFor(id);
  const result = await backup.createFullBackup({
    version: 4, mediaFormat: 1, records: [], resources: [], notes: [{ id: 'n1', title: '笔记', content: `<img src="${reference}">` }]
  }, async () => ({ blob: new Blob(['original'], { type: 'image/png' }), mime: 'image/png', name: 'proof.png' }));
  const files = await backup.readZip(result.blob);
  const mediaEntry = result.manifest.media[0];
  files.set(mediaEntry.path, new TextEncoder().encode('alteredd'));
  const altered = await backup.createZip(Array.from(files, ([name, bytes]) => ({ name, bytes })));
  await assert.rejects(backup.readFullBackup(altered), /媒体 SHA-256 校验失败/);
});

test('full backup rejects unsafe manifest media paths and Schema version mismatches', async () => {
  const dataUrl = 'data:image/png;base64,aGVsbG8=';
  const result = await backup.createFullBackup({
    version: 4, mediaFormat: 1, records: [], resources: [], notes: [{ id: 'n1', title: '笔记', content: `<img src="${dataUrl}">` }]
  }, async () => null);
  const files = await backup.readZip(result.blob);
  const originalManifest = JSON.parse(new TextDecoder().decode(files.get('manifest.json')));

  const unsafeManifest = structuredClone(originalManifest);
  unsafeManifest.media[0].path = `media/${unsafeManifest.media[0].id}.`;
  const unsafeFiles = new Map(files);
  unsafeFiles.set('manifest.json', new TextEncoder().encode(JSON.stringify(unsafeManifest)));
  await assert.rejects(
    backup.readFullBackup(await backup.createZip(Array.from(unsafeFiles, ([name, bytes]) => ({ name, bytes })))),
    /不安全或与媒体 ID 不匹配/
  );

  const mismatchedManifest = structuredClone(originalManifest);
  mismatchedManifest.workspaceSchemaVersion = 3;
  const mismatchedFiles = new Map(files);
  mismatchedFiles.set('manifest.json', new TextEncoder().encode(JSON.stringify(mismatchedManifest)));
  await assert.rejects(
    backup.readFullBackup(await backup.createZip(Array.from(mismatchedFiles, ([name, bytes]) => ({ name, bytes })))),
    /Schema 版本与实际数据不一致/
  );
});

test('full backup normalizes MIME parameters before writing manifest metadata', async () => {
  const dataUrl = 'data:text/plain;base64,aGVsbG8=';
  const result = await backup.createFullBackup({
    version: 4, mediaFormat: 1, records: [], resources: [], notes: [{ id: 'n1', content: `<a href="${dataUrl}">file</a>` }]
  }, async () => ({ blob: new Blob(['hello'], { type: 'text/plain' }), mime: 'text/plain; charset=utf-8', name: 'hello.txt' }));
  const restored = await backup.readFullBackup(result.blob);
  assert.equal(restored.media[0].mime, 'text/plain');
});
