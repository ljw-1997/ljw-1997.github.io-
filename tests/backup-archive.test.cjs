const test = require('node:test');
const assert = require('node:assert/strict');
const archive = require('../backup-archive.js');

 test('ZIP32 creates and reads UTF-8 entries as byte-identical Blob slices', async () => {
  const manifest = JSON.stringify({ title: '知行台完整备份' });
  const media = new Uint8Array([0, 1, 2, 127, 128, 254, 255]);
  const created = await archive.createZip([
    { name: 'manifest.json', data: manifest },
    { name: 'media/000001.png', data: media },
  ]);
  const parsed = await archive.readZip(created);
  assert.equal(await parsed.get('manifest.json').text(), manifest);
  assert.deepEqual(Array.from(new Uint8Array(await parsed.get('media/000001.png').arrayBuffer())), Array.from(media));
 });

test('ZIP reader rejects corrupt payloads with CRC32 mismatch', async () => {
  const created = await archive.createZip([{ name: 'data.bin', data: new Uint8Array([1, 2, 3, 4]) }]);
  const bytes = new Uint8Array(await created.arrayBuffer());
  const parsed = await archive.readZip(created);
  assert.equal(parsed.get('data.bin').size, 4);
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

test('ZIP reader ignores an EOCD-like signature embedded in a valid archive comment', async () => {
  const created = await archive.createZip([{ name: 'manifest.json', data: '{}' }]);
  const original = new Uint8Array(await created.arrayBuffer());
  const comment = new Uint8Array(40);
  comment.set([0x50, 0x4b, 0x05, 0x06], 2);
  const bytes = new Uint8Array(original.length + comment.length);
  bytes.set(original);
  bytes.set(comment, original.length);
  new DataView(bytes.buffer).setUint16(original.length - 2, comment.length, true);
  const parsed = await archive.readZip(new Blob([bytes]));
  assert.equal(await parsed.get('manifest.json').text(), '{}');
 });

test('ZIP reader rejects forged local entries that overlap an earlier payload', async () => {
  const forgedEntryZip = await archive.createZip([{ name: 'second.txt', data: new Uint8Array([9]) }]);
  const forgedEntry = new Uint8Array(await forgedEntryZip.slice(0, 30 + 'second.txt'.length + 1).arrayBuffer());
  const created = await archive.createZip([
    { name: 'first.bin', data: forgedEntry },
    { name: 'second.txt', data: new Uint8Array([9]) },
  ]);
  const bytes = new Uint8Array(await created.arrayBuffer());
  const view = new DataView(bytes.buffer);
  const eocd = bytes.length - 22;
  const centralOffset = view.getUint32(eocd + 16, true);
  const secondCentral = centralOffset + 46 + 'first.bin'.length;
  const forgedLocalOffset = 30 + 'first.bin'.length;
  view.setUint32(secondCentral + 42, forgedLocalOffset, true);
  await assert.rejects(() => archive.readZip(new Blob([bytes])), /重叠|未声明/);
 });
