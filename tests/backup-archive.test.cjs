const test = require('node:test');
const assert = require('node:assert/strict');
const archive = require('../backup-archive.js');

test('full backup ZIP round-trips UTF-8 documents and binary media with CRC validation', async () => {
  const binary = new Uint8Array([0, 1, 2, 127, 128, 254, 255]);
  const zip = await archive.create([
    { name: 'workspace.json', data: JSON.stringify({ title: '知行台' }), type: 'application/json' },
    { name: 'media/000001.bin', blob: new Blob([binary], { type: 'application/octet-stream' }) }
  ]);
  const entries = await archive.read(await zip.arrayBuffer());
  assert.equal(await entries.get('workspace.json').text(), JSON.stringify({ title: '知行台' }));
  assert.deepEqual(Array.from(new Uint8Array(await entries.get('media/000001.bin').arrayBuffer())), Array.from(binary));
});

test('ZIP reader rejects a payload altered after export', async () => {
  const zip = await archive.create([{ name: 'media/a.bin', data: 'original' }]);
  const bytes = new Uint8Array(await zip.arrayBuffer());
  const payloadOffset = 30 + new TextEncoder().encode('media/a.bin').length;
  bytes[payloadOffset] ^= 0xff;
  await assert.rejects(() => archive.read(bytes.buffer), /校验失败/);
});

test('ZIP writer rejects traversal paths and duplicate file names', async () => {
  await assert.rejects(() => archive.create([{ name: '../escape.txt', data: 'x' }]), /不安全的文件路径/);
  await assert.rejects(() => archive.create([
    { name: 'workspace.json', data: '{}' },
    { name: 'workspace.json', data: '{}' }
  ]), /重复文件名/);
});
