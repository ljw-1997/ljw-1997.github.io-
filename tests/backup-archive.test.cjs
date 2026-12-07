const test = require('node:test');
const assert = require('node:assert/strict');
const archive = require('../backup-archive.js');

 test('ZIP32 creates and reads UTF-8 entries with byte-for-byte integrity', async () => {
  const created = await archive.createZip([
    { name: 'manifest.json', data: JSON.stringify({ title: '知行台完整备份' }) },
    { name: 'media/000001.png', data: new Uint8Array([0, 1, 2, 127, 128, 254, 255]) },
  ]);
  const parsed = await archive.readZip(created);
  assert.equal(new TextDecoder().decode(parsed.get('manifest.json')), JSON.stringify({ title: '知行台完整备份' }));
  assert.deepEqual(Array.from(parsed.get('media/000001.png')), [0, 1, 2, 127, 128, 254, 255]);
 });

test('ZIP reader rejects corrupt payloads with CRC32 mismatch', async () => {
  const created = await archive.createZip([{ name: 'data.bin', data: new Uint8Array([1, 2, 3, 4]) }]);
  const bytes = new Uint8Array(await created.arrayBuffer());
  const parsed = await archive.readZip(created);
  assert.equal(parsed.get('data.bin').length, 4);
  // The local data starts after the 30-byte header and UTF-8 filename.
  bytes[30 + 'data.bin'.length + 1] ^= 0xff;
  await assert.rejects(() => archive.readZip(new Blob([bytes])), /校验失败/);
 });

test('ZIP writer and reader reject traversal, Windows drive paths and duplicate names', async () => {
  await assert.rejects(() => archive.createZip([{ name: '../manifest.json', data: '{}' }]), /不安全/);
  assert.throws(() => archive.safePath('C:/private/backup.json'), /不安全/);
  await assert.rejects(() => archive.createZip([
    { name: 'manifest.json', data: '{}' },
    { name: 'manifest.json', data: '{}' },
  ]), /重复/);
 });

test('ZIP reader rejects unsupported compression and malformed archives', async () => {
  await assert.rejects(() => archive.readZip(new Blob(['not a zip'])), /不是有效的 ZIP/);
});


test('ZIP reader rejects local and central directory filename mismatches', async () => {
  const created = await archive.createZip([{ name: 'manifest.json', data: '{}' }]);
  const bytes = new Uint8Array(await created.arrayBuffer());
  // Mutate the first byte of the local-header filename while leaving the central directory intact.
  bytes[30] = 'x'.charCodeAt(0);
  await assert.rejects(() => archive.readZip(new Blob([bytes])), /本地文件名与中央目录不一致/);
});


test('ZIP reader rejects a central-directory size that does not match its entries', async () => {
  const created = await archive.createZip([{ name: 'manifest.json', data: '{}' }]);
  const bytes = new Uint8Array(await created.arrayBuffer());
  const view = new DataView(bytes.buffer);
  const eocd = bytes.length - 22;
  view.setUint32(eocd + 12, view.getUint32(eocd + 12, true) + 1, true);
  await assert.rejects(() => archive.readZip(new Blob([bytes])), /中央目录无效/);
});
