const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const archive = require('../backup-archive.js');

const fromBlob = async blob => new Uint8Array(await blob.arrayBuffer());

test('ZIP STORE writer and reader round-trip UTF-8 manifests and binary attachments', async () => {
  const manifest = JSON.stringify({ format: 'zhixing-workspace-full-backup', formatVersion: 1 });
  const binary = new Uint8Array([0, 1, 2, 127, 128, 254, 255]);
  const blob = await archive.create([
    { path: 'manifest.json', data: manifest },
    { path: 'workspace.json', data: '{"version":5}' },
    { path: 'media/0001-test.bin', data: binary },
  ]);
  assert.equal(blob.type, 'application/zip');
  const entries = await archive.read(blob);
  assert.equal(new TextDecoder().decode(entries.get('manifest.json')), manifest);
  assert.deepEqual(Array.from(entries.get('media/0001-test.bin')), Array.from(binary));
});

test('ZIP reader detects altered file bytes through CRC32', async () => {
  const blob = await archive.create([{ path: 'workspace.json', data: 'safe-data' }]);
  const bytes = await fromBlob(blob);
  const payloadIndex = Buffer.from(bytes).indexOf(Buffer.from('safe-data'));
  assert.ok(payloadIndex >= 0);
  bytes[payloadIndex] ^= 0x01;
  await assert.rejects(() => archive.read(bytes), /CRC/);
});

test('ZIP reader rejects local-header metadata that disagrees with the central directory', async () => {
  const blob = await archive.create([{ path: 'workspace.json', data: 'x' }]);
  const bytes = await fromBlob(blob);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  assert.equal(view.getUint32(0, true), 0x04034b50);
  view.setUint16(8, 8, true); // Central directory still declares STORE (0).
  await assert.rejects(() => archive.read(bytes), /本地文件头与中央目录元数据不一致/);
});

test('ZIP writer rejects traversal, absolute paths, duplicate names and unsupported characters', async () => {
  await assert.rejects(() => archive.create([{ path: '../workspace.json', data: 'x' }]), /非法或重复/);
  await assert.rejects(() => archive.create([{ path: '/workspace.json', data: 'x' }]), /非法或重复/);
  await assert.rejects(() => archive.create([{ path: 'workspace.json', data: 'x' }, { path: 'workspace.json', data: 'y' }]), /非法或重复/);
  await assert.rejects(() => archive.create([{ path: 'media/evil name.bin', data: 'x' }]), /非法或重复/);
});

test('ZIP reader rejects compressed entries rather than risking decompression bombs', async () => {
  const blob = await archive.create([{ path: 'workspace.json', data: 'x' }]);
  const bytes = await fromBlob(blob);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const eocd = bytes.length - 22;
  const centralOffset = view.getUint32(eocd + 16, true);
  view.setUint16(centralOffset + 10, 8, true);
  await assert.rejects(() => archive.read(bytes), /仅接受未压缩 ZIP/);
});

test('SHA-256 is calculated over exact file bytes', async () => {
  const actual = await archive.sha256('abc');
  const expected = crypto.createHash('sha256').update('abc').digest('hex');
  assert.equal(actual, expected);
});

test('manifest paths are constrained to safe relative paths', () => {
  assert.equal(archive.safePath('manifest.json'), true);
  assert.equal(archive.safePath('media/0001-image.webp'), true);
  assert.equal(archive.safePath('../workspace.json'), false);
  assert.equal(archive.safePath('/workspace.json'), false);
  assert.equal(archive.safePath('C:/workspace.json'), false);
  assert.equal(archive.safePath('media\\file.bin'), false);
  assert.equal(archive.safePath('media/%2e%2e/file.bin'), false);
});
