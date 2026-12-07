/* Small ZIP32 reader/writer. Archives are stored without compression to keep the
   implementation dependency-free and compatible with static hosting. */
(function (root) {
  'use strict';

  const MAX_ARCHIVE_BYTES = 512 * 1024 * 1024;
  const encoder = new TextEncoder();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const crcTable = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      table[n] = c >>> 0;
    }
    return table;
  })();
  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
  }
  function safePath(path) {
    const value = String(path || '').replace(/\\/g, '/');
    if (!value || value.startsWith('/') || /^[a-z]:/i.test(value) || value.split('/').some(part => !part || part === '.' || part === '..') || /[\u0000-\u001f]/.test(value)) {
      throw new Error('备份包包含不安全的文件路径。');
    }
    return value;
  }
  async function bytesOf(value) {
    if (value instanceof Uint8Array) return value;
    if (value instanceof ArrayBuffer) return new Uint8Array(value);
    if (typeof Blob !== 'undefined' && value instanceof Blob) return new Uint8Array(await value.arrayBuffer());
    if (typeof value === 'string') return encoder.encode(value);
    throw new Error('ZIP 文件内容必须是字符串、Blob 或字节数组。');
  }
  function createZip(files) {
    return Promise.resolve().then(async () => {
      if (!Array.isArray(files) || !files.length) throw new Error('备份包不能为空。');
      if (files.length > 10000) throw new Error('备份文件数量超过安全上限。');
      const names = new Set();
      const locals = [];
      const centrals = [];
      let offset = 0;
      let totalSize = 0;
      for (const file of files) {
        const name = safePath(file.name);
        if (names.has(name)) throw new Error('备份包包含重复文件名：' + name);
        names.add(name);
        const nameBytes = encoder.encode(name);
        if (nameBytes.length > 65535) throw new Error('ZIP 文件名过长。');
        const data = await bytesOf(file.data);
        totalSize += data.length;
        if (totalSize > MAX_ARCHIVE_BYTES) throw new Error('完整备份超过 512 MiB 安全上限。');
        const crc = crc32(data);
        const local = new Uint8Array(30 + nameBytes.length + data.length);
        const lv = new DataView(local.buffer);
        lv.setUint32(0, 0x04034b50, true);
        lv.setUint16(4, 20, true);
        lv.setUint16(6, 0x0800, true);
        lv.setUint16(8, 0, true);
        lv.setUint16(10, 0, true); lv.setUint16(12, 0, true);
        lv.setUint32(14, crc, true);
        lv.setUint32(18, data.length, true); lv.setUint32(22, data.length, true);
        lv.setUint16(26, nameBytes.length, true); lv.setUint16(28, 0, true);
        local.set(nameBytes, 30); local.set(data, 30 + nameBytes.length);
        locals.push(local);

        const central = new Uint8Array(46 + nameBytes.length);
        const cv = new DataView(central.buffer);
        cv.setUint32(0, 0x02014b50, true);
        cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
        cv.setUint16(8, 0x0800, true); cv.setUint16(10, 0, true);
        cv.setUint16(12, 0, true); cv.setUint16(14, 0, true);
        cv.setUint32(16, crc, true); cv.setUint32(20, data.length, true); cv.setUint32(24, data.length, true);
        cv.setUint16(28, nameBytes.length, true); cv.setUint16(30, 0, true); cv.setUint16(32, 0, true);
        cv.setUint16(34, 0, true); cv.setUint16(36, 0, true); cv.setUint32(38, 0, true);
        cv.setUint32(42, offset, true); central.set(nameBytes, 46); centrals.push(central);
        offset += local.length;
      }
      const centralSize = centrals.reduce((sum, part) => sum + part.length, 0);
      if (files.length > 65535 || offset > 0xffffffff || centralSize > 0xffffffff) throw new Error('备份包超过 ZIP32 格式上限。');
      if (offset + centralSize + 22 > MAX_ARCHIVE_BYTES) throw new Error('完整备份超过 512 MiB 安全上限。');
      const end = new Uint8Array(22);
      const ev = new DataView(end.buffer);
      ev.setUint32(0, 0x06054b50, true); ev.setUint16(4, 0, true); ev.setUint16(6, 0, true);
      ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true);
      ev.setUint32(12, centralSize, true); ev.setUint32(16, offset, true); ev.setUint16(20, 0, true);
      return new Blob([...locals, ...centrals, end], { type: 'application/zip' });
    });
  }
  async function readZip(input) {
    const blob = input instanceof Blob ? input : new Blob([input]);
    if (blob.size > MAX_ARCHIVE_BYTES) throw new Error('备份文件超过 512 MiB 安全上限。');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const min = Math.max(0, bytes.length - 65557);
    let eocd = -1;
    for (let i = bytes.length - 22; i >= min; i--) {
      if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('不是有效的 ZIP 备份文件。');
    if (view.getUint16(eocd + 4, true) !== 0 || view.getUint16(eocd + 6, true) !== 0) throw new Error('不支持跨磁盘 ZIP 备份。');
    const countOnDisk = view.getUint16(eocd + 8, true);
    const count = view.getUint16(eocd + 10, true);
    const centralSize = view.getUint32(eocd + 12, true);
    const centralOffset = view.getUint32(eocd + 16, true);
    const commentLength = view.getUint16(eocd + 20, true);
    if (eocd + 22 + commentLength !== bytes.length || countOnDisk !== count || count > 10000 || centralOffset + centralSize !== eocd) throw new Error('ZIP 中央目录无效。');
    const files = new Map();
    let cursor = centralOffset;
    let uncompressedTotal = 0;
    for (let n = 0; n < count; n++) {
      if (cursor + 46 > bytes.length || view.getUint32(cursor, true) !== 0x02014b50) throw new Error('ZIP 中央目录记录损坏。');
      const flags = view.getUint16(cursor + 8, true);
      const method = view.getUint16(cursor + 10, true);
      const crc = view.getUint32(cursor + 16, true);
      const compressedSize = view.getUint32(cursor + 20, true);
      const uncompressedSize = view.getUint32(cursor + 24, true);
      const nameLength = view.getUint16(cursor + 28, true);
      const extraLength = view.getUint16(cursor + 30, true);
      const commentLength = view.getUint16(cursor + 32, true);
      const localOffset = view.getUint32(cursor + 42, true);
      const diskNumberStart = view.getUint16(cursor + 34, true);
      if (diskNumberStart !== 0) throw new Error('不支持跨磁盘 ZIP 备份。');
      if (flags & 1) throw new Error('不支持加密 ZIP 备份。');
      if (flags & 8) throw new Error('不支持使用数据描述符的 ZIP 备份。');
      if (method !== 0) throw new Error('当前仅支持知行台生成的无压缩 ZIP 完整备份。');
      if (compressedSize !== uncompressedSize) throw new Error('ZIP 文件长度信息不一致。');
      const nameStart = cursor + 46;
      const nameEnd = nameStart + nameLength;
      if (nameEnd + extraLength + commentLength > bytes.length) throw new Error('ZIP 文件名记录损坏。');
      const name = safePath(decoder.decode(bytes.slice(nameStart, nameEnd)));
      if (files.has(name)) throw new Error('ZIP 中存在重复文件名：' + name);
      if (localOffset + 30 > bytes.length || view.getUint32(localOffset, true) !== 0x04034b50) throw new Error('ZIP 本地文件头损坏。');
      const localFlags = view.getUint16(localOffset + 6, true);
      const localMethod = view.getUint16(localOffset + 8, true);
      const localNameLength = view.getUint16(localOffset + 26, true);
      const localExtraLength = view.getUint16(localOffset + 28, true);
      if (localFlags !== flags || localMethod !== method) throw new Error('ZIP 本地文件头与中央目录不一致。');
      if (view.getUint32(localOffset + 14, true) !== crc || view.getUint32(localOffset + 18, true) !== compressedSize || view.getUint32(localOffset + 22, true) !== uncompressedSize) throw new Error('ZIP 本地文件长度或校验信息与中央目录不一致。');
      if (localOffset + 30 + localNameLength > bytes.length) throw new Error('ZIP 本地文件名记录损坏。');
      const localName = decoder.decode(bytes.slice(localOffset + 30, localOffset + 30 + localNameLength));
      if (localName !== name) throw new Error('ZIP 本地文件名与中央目录不一致。');
      const dataStart = localOffset + 30 + localNameLength + localExtraLength;
      const dataEnd = dataStart + compressedSize;
      if (dataEnd > centralOffset || dataEnd < dataStart) throw new Error('ZIP 文件内容越界。');
      const data = bytes.slice(dataStart, dataEnd);
      if (crc32(data) !== crc) throw new Error('ZIP 文件校验失败：' + name);
      uncompressedTotal += data.length;
      if (uncompressedTotal > MAX_ARCHIVE_BYTES) throw new Error('ZIP 解压后内容超过安全上限。');
      files.set(name, data);
      cursor = nameEnd + extraLength + commentLength;
    }
    if (cursor !== centralOffset + centralSize) throw new Error('ZIP 中央目录长度与记录数量不一致。');
    return files;
  }
  const api = Object.freeze({ MAX_ARCHIVE_BYTES, createZip, readZip, crc32, safePath });
  root.EmbeddedBackupArchive = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
