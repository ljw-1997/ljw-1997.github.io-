/* Dependency-free ZIP archive support for complete Zhixing Workspace backups.
 * ZIP entries use the standard STORE method (no compression) so browsers can
 * export/restore large media without a third-party runtime dependency.
 */
(function (root) {
  'use strict';

  const encoder = new TextEncoder();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const CRC_TABLE = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    CRC_TABLE[n] = c >>> 0;
  }

  function asBytes(value) {
    if (value instanceof Uint8Array) return value;
    if (value instanceof ArrayBuffer) return new Uint8Array(value);
    if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
    if (typeof value === 'string') return encoder.encode(value);
    throw new TypeError('ZIP entry data must be a string, ArrayBuffer or Uint8Array.');
  }

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
  }

  function safeEntryName(name) {
    const value = String(name || '').replace(/\\/g, '/');
    if (!value || value.startsWith('/') || /^[a-z]:/i.test(value) || value.split('/').some(part => part === '..' || part === '.')) {
      throw new Error('ZIP 包含不安全的文件路径。');
    }
    if (value.length > 1024) throw new Error('ZIP 文件路径过长。');
    return value;
  }

  function write16(view, offset, value) { view.setUint16(offset, value, true); }
  function write32(view, offset, value) { view.setUint32(offset, value >>> 0, true); }

  function createZip(entries) {
    if (!Array.isArray(entries) || !entries.length) throw new Error('没有可写入 ZIP 的文件。');
    if (entries.length > 65534) throw new Error('备份文件数量超过 ZIP 标准上限。');
    const seen = new Set();
    const prepared = entries.map(entry => {
      const name = safeEntryName(entry && entry.name);
      if (seen.has(name)) throw new Error('ZIP 中存在重复文件路径：' + name);
      seen.add(name);
      const nameBytes = encoder.encode(name);
      const data = asBytes(entry.data);
      if (data.byteLength > 0xffffffff) throw new Error('单个备份文件超过 ZIP 经典格式支持的大小。');
      return { name, nameBytes, data, crc: crc32(data), offset: 0 };
    });

    const localBytes = prepared.reduce((sum, item) => sum + 30 + item.nameBytes.length + item.data.length, 0);
    const centralBytes = prepared.reduce((sum, item) => sum + 46 + item.nameBytes.length, 0);
    const totalBytes = localBytes + centralBytes + 22;
    if (totalBytes > 0xffffffff) throw new Error('完整备份超过 ZIP 经典格式支持的总大小（4 GiB）。');

    const output = new Uint8Array(totalBytes);
    const view = new DataView(output.buffer);
    const now = new Date();
    const dosTime = ((now.getHours() & 31) << 11) | ((now.getMinutes() & 63) << 5) | ((Math.floor(now.getSeconds() / 2)) & 31);
    const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) & 127) << 9) | (((now.getMonth() + 1) & 15) << 5) | (now.getDate() & 31);
    let offset = 0;

    for (const item of prepared) {
      item.offset = offset;
      write32(view, offset, 0x04034b50);
      write16(view, offset + 4, 20);
      write16(view, offset + 6, 0x0800); // UTF-8 names
      write16(view, offset + 8, 0); // STORE
      write16(view, offset + 10, dosTime);
      write16(view, offset + 12, dosDate);
      write32(view, offset + 14, item.crc);
      write32(view, offset + 18, item.data.length);
      write32(view, offset + 22, item.data.length);
      write16(view, offset + 26, item.nameBytes.length);
      write16(view, offset + 28, 0);
      output.set(item.nameBytes, offset + 30);
      output.set(item.data, offset + 30 + item.nameBytes.length);
      offset += 30 + item.nameBytes.length + item.data.length;
    }

    const centralOffset = offset;
    for (const item of prepared) {
      write32(view, offset, 0x02014b50);
      write16(view, offset + 4, 0x0314); // Unix, ZIP 2.0
      write16(view, offset + 6, 20);
      write16(view, offset + 8, 0x0800);
      write16(view, offset + 10, 0);
      write16(view, offset + 12, dosTime);
      write16(view, offset + 14, dosDate);
      write32(view, offset + 16, item.crc);
      write32(view, offset + 20, item.data.length);
      write32(view, offset + 24, item.data.length);
      write16(view, offset + 28, item.nameBytes.length);
      write16(view, offset + 30, 0);
      write16(view, offset + 32, 0);
      write16(view, offset + 34, 0);
      write16(view, offset + 36, 0);
      write32(view, offset + 38, 0);
      write32(view, offset + 42, item.offset);
      output.set(item.nameBytes, offset + 46);
      offset += 46 + item.nameBytes.length;
    }

    const centralSize = offset - centralOffset;
    write32(view, offset, 0x06054b50);
    write16(view, offset + 4, 0);
    write16(view, offset + 6, 0);
    write16(view, offset + 8, prepared.length);
    write16(view, offset + 10, prepared.length);
    write32(view, offset + 12, centralSize);
    write32(view, offset + 16, centralOffset);
    write16(view, offset + 20, 0);
    return output;
  }

  function readZip(input, options = {}) {
    const bytes = asBytes(input);
    const maxEntries = Number.isInteger(options.maxEntries) ? options.maxEntries : 10000;
    const maxTotalBytes = Number.isSafeInteger(options.maxTotalBytes) ? options.maxTotalBytes : 1024 * 1024 * 1024;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const read16 = offset => view.getUint16(offset, true);
    const read32 = offset => view.getUint32(offset, true);
    const minEocd = Math.max(0, bytes.length - 22 - 65535);
    let eocd = -1;
    for (let i = bytes.length - 22; i >= minEocd; i--) {
      if (read32(i) === 0x06054b50) {
        const commentLength = read16(i + 20);
        if (i + 22 + commentLength === bytes.length) { eocd = i; break; }
      }
    }
    if (eocd < 0) throw new Error('文件不是有效的 ZIP 备份，或 ZIP 目录已损坏。');
    if (read16(eocd + 4) !== 0 || read16(eocd + 6) !== 0 || read16(eocd + 8) !== read16(eocd + 10)) {
      throw new Error('不支持分卷 ZIP 备份。');
    }
    const count = read16(eocd + 10);
    const centralSize = read32(eocd + 12);
    const centralOffset = read32(eocd + 16);
    if (count > maxEntries || centralOffset + centralSize > eocd) throw new Error('ZIP 文件目录超出允许范围。');

    const result = new Map();
    let cursor = centralOffset;
    let totalBytes = 0;
    for (let index = 0; index < count; index++) {
      if (cursor + 46 > bytes.length || read32(cursor) !== 0x02014b50) throw new Error('ZIP 中央目录结构无效。');
      const flags = read16(cursor + 8);
      const method = read16(cursor + 10);
      const expectedCrc = read32(cursor + 16);
      const compressedSize = read32(cursor + 20);
      const uncompressedSize = read32(cursor + 24);
      const nameLength = read16(cursor + 28);
      const extraLength = read16(cursor + 30);
      const commentLength = read16(cursor + 32);
      const localOffset = read32(cursor + 42);
      const nameStart = cursor + 46;
      const next = nameStart + nameLength + extraLength + commentLength;
      if (next > bytes.length) throw new Error('ZIP 文件名或扩展字段被截断。');
      if (flags & 1) throw new Error('不支持加密 ZIP；请使用知行台导出的未加密完整备份。');
      if (flags & 8) throw new Error('不支持带数据描述符的 ZIP 条目。');
      if (method !== 0) throw new Error('不支持压缩方式为 ' + method + ' 的 ZIP；请使用知行台导出的完整备份。');
      if (compressedSize !== uncompressedSize) throw new Error('ZIP 条目大小信息不一致。');
      const nameBytes = bytes.subarray(nameStart, nameStart + nameLength);
      const name = safeEntryName(decoder.decode(nameBytes));
      if (result.has(name)) throw new Error('ZIP 中存在重复文件：' + name);
      totalBytes += uncompressedSize;
      if (totalBytes > maxTotalBytes) throw new Error('备份解压后超过安全容量限制。');
      if (localOffset + 30 > bytes.length || read32(localOffset) !== 0x04034b50) throw new Error('ZIP 本地文件头无效。');
      const localFlags = read16(localOffset + 6);
      const localMethod = read16(localOffset + 8);
      const localCrc = read32(localOffset + 14);
      const localCompressedSize = read32(localOffset + 18);
      const localUncompressedSize = read32(localOffset + 22);
      const localNameLength = read16(localOffset + 26);
      const localExtraLength = read16(localOffset + 28);
      const localNameStart = localOffset + 30;
      const localName = decoder.decode(bytes.subarray(localNameStart, localNameStart + localNameLength));
      if (localName !== name || localFlags !== flags || localMethod !== method || localCrc !== expectedCrc || localCompressedSize !== compressedSize || localUncompressedSize !== uncompressedSize) {
        throw new Error('ZIP 本地文件头与中央目录不一致：' + name);
      }
      const dataStart = localOffset + 30 + localNameLength + localExtraLength;
      const dataEnd = dataStart + compressedSize;
      if (dataEnd > centralOffset || dataEnd > bytes.length) throw new Error('ZIP 文件内容不完整。');
      const data = bytes.slice(dataStart, dataEnd);
      if (crc32(data) !== expectedCrc) throw new Error('备份文件校验失败：' + name);
      result.set(name, data);
      cursor = next;
    }
    if (cursor !== centralOffset + centralSize) throw new Error('ZIP 中央目录长度不匹配。');
    return result;
  }

  async function sha256Hex(value) {
    const bytes = asBytes(value);
    if (root.crypto && root.crypto.subtle && typeof root.crypto.subtle.digest === 'function') {
      const digest = await root.crypto.subtle.digest('SHA-256', bytes);
      return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    }
    if (typeof require === 'function') {
      const crypto = require('node:crypto');
      return crypto.createHash('sha256').update(bytes).digest('hex');
    }
    // Small dependency-free SHA-256 fallback for file:// and opaque test origins
    // where WebCrypto is unavailable. This operates on bytes and supports the
    // archive's classic ZIP size ceiling.
    const K = [
      0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
      0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
      0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
      0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
      0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
      0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
      0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
      0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
    ];
    const H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    const bitLength = bytes.length * 8;
    const paddedLength = Math.ceil((bytes.length + 9) / 64) * 64;
    const padded = new Uint8Array(paddedLength);
    padded.set(bytes);
    padded[bytes.length] = 0x80;
    const paddedView = new DataView(padded.buffer);
    const highBits = Math.floor(bitLength / 0x100000000);
    const lowBits = bitLength >>> 0;
    paddedView.setUint32(paddedLength - 8, highBits, false);
    paddedView.setUint32(paddedLength - 4, lowBits, false);
    const W = new Uint32Array(64);
    const rotr = (value, amount) => (value >>> amount) | (value << (32 - amount));
    for (let offset = 0; offset < paddedLength; offset += 64) {
      for (let i = 0; i < 16; i++) W[i] = paddedView.getUint32(offset + i * 4, false);
      for (let i = 16; i < 64; i++) {
        const x = W[i - 15], y = W[i - 2];
        const s0 = rotr(x, 7) ^ rotr(x, 18) ^ (x >>> 3);
        const s1 = rotr(y, 17) ^ rotr(y, 19) ^ (y >>> 10);
        W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
      }
      let [a,b,c,d,e,f,g,h] = H;
      for (let i = 0; i < 64; i++) {
        const sum1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const choose = (e & f) ^ (~e & g);
        const t1 = (h + sum1 + choose + K[i] + W[i]) >>> 0;
        const sum0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const majority = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (sum0 + majority) >>> 0;
        h=g; g=f; f=e; e=(d+t1)>>>0; d=c; c=b; b=a; a=(t1+t2)>>>0;
      }
      H[0]=(H[0]+a)>>>0; H[1]=(H[1]+b)>>>0; H[2]=(H[2]+c)>>>0; H[3]=(H[3]+d)>>>0;
      H[4]=(H[4]+e)>>>0; H[5]=(H[5]+f)>>>0; H[6]=(H[6]+g)>>>0; H[7]=(H[7]+h)>>>0;
    }
    return H.map(value => value.toString(16).padStart(8, '0')).join('');
  }

  const api = Object.freeze({ crc32, createZip, readZip, sha256Hex });
  root.EmbeddedBackupArchive = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
