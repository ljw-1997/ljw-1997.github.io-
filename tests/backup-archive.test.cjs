const test = require('node:test');
const assert = require('node:assert/strict');
const archive = require('../backup-archive.js');

test('complete backup ZIP preserves UTF-8 file names and binary media bytes', () => {
  const binary = Uint8Array.from([0, 1, 2, 3, 127, 128, 254, 255]);
  const zip = archive.createZip([
    { name: 'manifest.json', data: JSON.stringify({ format: 'zhixing-workspace-complete-backup' }) },
    { name: '媒体/图片-01.png', data: binary },
    { name: 'workspace.json', data: '{"state":{"notes":[]}}' }
  ]);
  const files = archive.readZip(zip);
  assert.equal(files.size, 3);
  assert.equal(new TextDecoder().decode(files.get('manifest.json')), JSON.stringify({ format: 'zhixing-workspace-complete-backup' }));
  assert.deepEqual([...files.get('媒体/图片-01.png')], [...binary]);
});

test('ZIP reader rejects corrupted payload using CRC32', () => {
  const zip = archive.createZip([{ name: 'media/test.bin', data: Uint8Array.from([1, 2, 3, 4]) }]);
  const corrupt = zip.slice();
  const nameLength = corrupt[26] | (corrupt[27] << 8);
  corrupt[30 + nameLength + 1] ^= 0xff;
  assert.throws(() => archive.readZip(corrupt), /校验失败/);
});

test('ZIP writer rejects unsafe traversal and duplicate paths', () => {
  assert.throws(() => archive.createZip([{ name: '../escape.txt', data: 'x' }]), /不安全/);
  assert.throws(() => archive.createZip([{ name: 'same.txt', data: 'a' }, { name: 'same.txt', data: 'b' }]), /重复/);
  assert.throws(() => archive.createZip([{ name: 'C:/escape.txt', data: 'x' }]), /不安全/);
});

test('ZIP reader rejects unsupported compression and invalid archive signature', () => {
  assert.throws(() => archive.readZip(new Uint8Array([1, 2, 3, 4])), /ZIP/);
  const zip = archive.createZip([{ name: 'a.txt', data: 'a' }]);
  const unsupported = zip.slice();
  // Set compression method to DEFLATE in both local header and central directory.
  unsupported[8] = 8;
  unsupported[9] = 0;
  const eocd = unsupported.length - 22;
  const centralOffset = new DataView(unsupported.buffer).getUint32(eocd + 16, true);
  unsupported[centralOffset + 10] = 8;
  unsupported[centralOffset + 11] = 0;
  assert.throws(() => archive.readZip(unsupported), /压缩方式/);
});

test('SHA-256 helper returns the known digest for a byte sequence', async () => {
  assert.equal(await archive.sha256Hex(new TextEncoder().encode('abc')), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

test('dependency-free SHA-256 fallback works when WebCrypto and Node crypto are unavailable', async () => {
  const vm = require('node:vm');
  const fs = require('node:fs');
  const source = fs.readFileSync(require.resolve('../backup-archive.js'), 'utf8');
  const context = {
    TextEncoder, TextDecoder, Uint8Array, ArrayBuffer, DataView, Map, Set,
    Math, Date, Number, Object, String, TypeError, Error,
    crypto: undefined,
    require: undefined
  };
  vm.runInNewContext(source, context);
  assert.equal(
    await context.EmbeddedBackupArchive.sha256Hex(new TextEncoder().encode('abc')),
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
  );
});
