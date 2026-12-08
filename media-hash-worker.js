/* Off-main-thread media fingerprinting. Keep this algorithm byte-for-byte
 * compatible with the fallback in media-store.js; it is a lookup hash only. */
'use strict';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index++) {
    let value = index;
    for (let bit = 0; bit < 8; bit++) value = (value & 1) ? (0xedb88320 ^ (value >>> 1)) : (value >>> 1);
    table[index] = value >>> 0;
  }
  return table;
})();

async function fingerprintBlob(blob) {
  let crc = 0xffffffff;
  let first = 2166136261;
  let second = 0x9e3779b9;
  for (let offset = 0; offset < blob.size; offset += 1024 * 1024) {
    const bytes = new Uint8Array(await blob.slice(offset, Math.min(blob.size, offset + 1024 * 1024)).arrayBuffer());
    for (let index = 0; index < bytes.length; index++) {
      const byte = bytes[index];
      crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
      first = Math.imul(first ^ byte, 16777619);
      second = Math.imul(second ^ (byte + 0x9e3779b9), 2246822519);
    }
    // Yield within the worker between chunks so multiple requests can be served
    // without monopolising its event loop for the duration of a large file.
    if (offset + bytes.length < blob.size) await new Promise(resolve => setTimeout(resolve, 0));
  }
  return [((crc ^ 0xffffffff) >>> 0), (first >>> 0), (second >>> 0)]
    .map(value => value.toString(16).padStart(8, '0')).join('');
}

self.onmessage = async event => {
  const message = event && event.data || {};
  if (message.operation !== 'fingerprint' || !message.blob || typeof message.blob.slice !== 'function') return;
  try {
    const hash = await fingerprintBlob(message.blob);
    self.postMessage({ id: message.id, hash });
  } catch (error) {
    self.postMessage({ id: message.id, error: String(error && error.message || error) });
  }
};
