/* ZIP CRC32 verification/calculation off the UI thread.
 * The result is the standard ZIP CRC32 value used by backup-archive.js.
 */
'use strict';

const CRC_CHUNK_BYTES = 1024 * 1024;
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index++) {
    let value = index;
    for (let bit = 0; bit < 8; bit++) {
      value = (value & 1) ? (0xedb88320 ^ (value >>> 1)) : (value >>> 1);
    }
    table[index] = value >>> 0;
  }
  return table;
})();

async function crc32Blob(blob) {
  let crc = 0xffffffff;
  for (let offset = 0; offset < blob.size; offset += CRC_CHUNK_BYTES) {
    const end = Math.min(blob.size, offset + CRC_CHUNK_BYTES);
    const bytes = new Uint8Array(await blob.slice(offset, end).arrayBuffer());
    for (let index = 0; index < bytes.length; index++) {
      crc = CRC_TABLE[(crc ^ bytes[index]) & 0xff] ^ (crc >>> 8);
    }
    // Yield between chunks so the worker can service other queued messages.
    if (end < blob.size) await new Promise(resolve => setTimeout(resolve, 0));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

self.onmessage = async event => {
  const message = event && event.data || {};
  if (message.operation !== 'crc32' || !message.blob || typeof message.blob.slice !== 'function') return;
  try {
    const crc = await crc32Blob(message.blob);
    self.postMessage({ id: message.id, crc });
  } catch (error) {
    self.postMessage({ id: message.id, error: String(error && error.message || error) });
  }
};
