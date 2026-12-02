/* Small dependency-free ZIP STORE writer/reader for complete workspace backups. */
(function (root) {
  'use strict';
  const MAX_ARCHIVE_BYTES = 512 * 1024 * 1024;
  const MAX_ENTRIES = 65534;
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
  function crc32Update(crc, bytes) {
    let value = crc >>> 0;
    for (let i = 0; i < bytes.length; i++) value = crcTable[(value ^ bytes[i]) & 0xff] ^ (value >>> 8);
    return value >>> 0;
  }
  async function blobCrc32(blob) {
    let crc = 0xffffffff;
    const chunkSize = 1024 * 1024;
    for (let offset = 0; offset < blob.size; offset += chunkSize) {
      const chunk = new Uint8Array(await blob.slice(offset, Math.min(blob.size, offset + chunkSize)).arrayBuffer());
      crc = crc32Update(crc, chunk);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }
  function safeName(name) {
    const value = String(name || '').replace(/\\/g, '/');
    if (!value || value.startsWith('/') || /^[a-z]:/i.test(value) || value.split('/').some(part => !part || part === '.' || part === '..')) {
      throw new Error('ZIP 包含不安全的文件路径。');
    }
    return value;
  }
  function u16(view, offset, value) { view.setUint16(offset, value, true); }
  function u32(view, offset, value) { view.setUint32(offset, value >>> 0, true); }
  function makeLocalHeader(nameBytes, crc, size) {
    const bytes = new Uint8Array(30 + nameBytes.length); const v = new DataView(bytes.buffer);
    u32(v, 0, 0x04034b50); u16(v, 4, 20); u16(v, 6, 0x0800); u16(v, 8, 0);
    u16(v, 10, 0); u16(v, 12, 0); u32(v, 14, crc); u32(v, 18, size); u32(v, 22, size);
    u16(v, 26, nameBytes.length); u16(v, 28, 0); bytes.set(nameBytes, 30); return bytes;
  }
  function makeCentralHeader(nameBytes, crc, size, offset) {
    const bytes = new Uint8Array(46 + nameBytes.length); const v = new DataView(bytes.buffer);
    u32(v, 0, 0x02014b50); u16(v, 4, 20); u16(v, 6, 20); u16(v, 8, 0x0800); u16(v, 10, 0);
    u16(v, 12, 0); u16(v, 14, 0); u32(v, 16, crc); u32(v, 20, size); u32(v, 24, size);
    u16(v, 28, nameBytes.length); u16(v, 30, 0); u16(v, 32, 0); u16(v, 34, 0); u16(v, 36, 0);
    u32(v, 38, 0); u32(v, 42, offset); bytes.set(nameBytes, 46); return bytes;
  }
  function makeEndRecord(count, centralSize, centralOffset) {
    const bytes = new Uint8Array(22); const v = new DataView(bytes.buffer);
    u32(v, 0, 0x06054b50); u16(v, 4, 0); u16(v, 6, 0); u16(v, 8, count); u16(v, 10, count);
    u32(v, 12, centralSize); u32(v, 16, centralOffset); u16(v, 20, 0); return bytes;
  }
  async function create(entries) {
    if (!Array.isArray(entries) || entries.length > MAX_ENTRIES) throw new Error('完整备份文件数量超出 ZIP 支持范围。');
    const names = new Set(); const localParts = []; const centralParts = []; let localOffset = 0; let totalBytes = 0;
    for (const entry of entries) {
      const name = safeName(entry.name); if (names.has(name)) throw new Error('完整备份包含重复文件名：' + name); names.add(name);
      const blob = entry.blob instanceof Blob ? entry.blob : new Blob([entry.data == null ? '' : entry.data], { type: entry.type || 'application/octet-stream' });
      totalBytes += blob.size; if (totalBytes > MAX_ARCHIVE_BYTES) throw new Error('完整备份超过 512 MiB 安全上限，请分批导出或移除大型附件。');
      if (blob.size > 0xffffffff) throw new Error('单个附件超过 ZIP32 文件大小上限。');
      const nameBytes = encoder.encode(name); if (nameBytes.length > 65535) throw new Error('ZIP 文件名过长。');
      const crc = await blobCrc32(blob); const header = makeLocalHeader(nameBytes, crc, blob.size);
      localParts.push(header, blob); centralParts.push(makeCentralHeader(nameBytes, crc, blob.size, localOffset));
      localOffset += header.length + blob.size;
      if (localOffset > 0xffffffff) throw new Error('完整备份超过 ZIP32 总大小上限。');
    }
    const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
    const end = makeEndRecord(entries.length, centralSize, localOffset);
    return new Blob([...localParts, ...centralParts, end], { type: 'application/zip' });
  }
  function findEnd(view) {
    const lower = Math.max(0, view.byteLength - 65557);
    for (let offset = view.byteLength - 22; offset >= lower; offset--) if (view.getUint32(offset, true) === 0x06054b50) return offset;
    throw new Error('不是有效的 ZIP 备份文件（缺少结束记录）。');
  }
  async function read(arrayBuffer) {
    if (!(arrayBuffer instanceof ArrayBuffer) || arrayBuffer.byteLength < 22 || arrayBuffer.byteLength > MAX_ARCHIVE_BYTES + 32 * 1024 * 1024) {
      throw new Error('ZIP 备份大小无效或超过 512 MiB 上限。');
    }
    const view = new DataView(arrayBuffer); const bytes = new Uint8Array(arrayBuffer); const end = findEnd(view);
    const disk = view.getUint16(end + 4, true), centralDisk = view.getUint16(end + 6, true);
    const diskCount = view.getUint16(end + 8, true), count = view.getUint16(end + 10, true);
    const centralSize = view.getUint32(end + 12, true), centralOffset = view.getUint32(end + 16, true);
    if (disk || centralDisk || diskCount !== count || count > MAX_ENTRIES || centralOffset + centralSize > end) throw new Error('ZIP 多卷、ZIP64 或目录结构不受支持。');
    const entries = new Map(); let offset = centralOffset;
    for (let i = 0; i < count; i++) {
      if (view.getUint32(offset, true) !== 0x02014b50) throw new Error('ZIP 中央目录损坏。');
      const flags = view.getUint16(offset + 8, true), method = view.getUint16(offset + 10, true);
      const crc = view.getUint32(offset + 16, true), compressed = view.getUint32(offset + 20, true), size = view.getUint32(offset + 24, true);
      const nameLen = view.getUint16(offset + 28, true), extraLen = view.getUint16(offset + 30, true), commentLen = view.getUint16(offset + 32, true);
      const localOffset = view.getUint32(offset + 42, true);
      const name = safeName(decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLen)));
      if ((flags & 1) || method !== 0 || compressed !== size) throw new Error('ZIP 使用了加密或压缩算法；仅支持本应用生成的 STORE 格式备份。');
      if (entries.has(name)) throw new Error('ZIP 中包含重复文件名。');
      if (view.getUint32(localOffset, true) !== 0x04034b50) throw new Error('ZIP 本地文件头损坏。');
      const localNameLen = view.getUint16(localOffset + 26, true), localExtraLen = view.getUint16(localOffset + 28, true);
      const localName = decoder.decode(bytes.subarray(localOffset + 30, localOffset + 30 + localNameLen));
      if (localName !== name) throw new Error('ZIP 本地文件头与中央目录文件名不一致。');
      const dataOffset = localOffset + 30 + localNameLen + localExtraLen;
      if (dataOffset < localOffset || dataOffset + size > centralOffset) throw new Error('ZIP 文件内容越界、重叠或被截断。');
      const payload = bytes.slice(dataOffset, dataOffset + size);
      if (((crc32Update(0xffffffff, payload) ^ 0xffffffff) >>> 0) !== crc) throw new Error('ZIP 文件校验失败：' + name);
      entries.set(name, new Blob([payload], { type: 'application/octet-stream' }));
      offset += 46 + nameLen + extraLen + commentLen;
    }
    if (offset !== centralOffset + centralSize) throw new Error('ZIP 中央目录长度不匹配。');
    return entries;
  }
  root.ZhixingBackupArchive = Object.freeze({ create, read, maxBytes: MAX_ARCHIVE_BYTES });
  if (typeof module !== 'undefined' && module.exports) module.exports = root.ZhixingBackupArchive;
})(typeof window !== 'undefined' ? window : globalThis);
