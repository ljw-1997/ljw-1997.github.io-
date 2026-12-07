/* Dependency-free ZIP STORE archive writer/reader for Zhixing full backups. */
(function (root) {
  'use strict';

  const encoder = new TextEncoder();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const MAX_ENTRIES = 5000;
  const MAX_TOTAL_BYTES = 160 * 1024 * 1024;
  const MAX_FILE_BYTES = 128 * 1024 * 1024;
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

  async function crc32Async(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
      // Yield periodically so large attachments do not monopolize the UI thread.
      if (i > 0 && (i & 0xfffff) === 0) await new Promise(resolve => setTimeout(resolve, 0));
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  async function toBytes(value) {
    if (value instanceof Uint8Array) return value;
    if (value instanceof ArrayBuffer) return new Uint8Array(value);
    if (typeof Blob !== 'undefined' && value instanceof Blob) return new Uint8Array(await value.arrayBuffer());
    if (typeof value === 'string') return encoder.encode(value);
    throw new Error('ZIP 条目必须是字符串、ArrayBuffer、Uint8Array 或 Blob。');
  }

  function safePath(path) {
    return typeof path === 'string' && path.length > 0 && path.length <= 240 &&
      /^[A-Za-z0-9._/-]+$/.test(path) && !path.startsWith('/') &&
      path.split('/').every(part => part && part !== '.' && part !== '..' && !part.endsWith('.'));
  }

  function u16(view, offset, value) { view.setUint16(offset, value, true); }
  function u32(view, offset, value) { view.setUint32(offset, value >>> 0, true); }

  async function create(entries) {
    if (!Array.isArray(entries) || !entries.length || entries.length > MAX_ENTRIES) throw new Error('ZIP 条目数量不符合允许范围。');
    const seen = new Set();
    const prepared = [];
    let total = 0;
    for (const entry of entries) {
      if (!entry || !safePath(entry.path) || seen.has(entry.path)) throw new Error('ZIP 包含非法或重复的文件路径。');
      seen.add(entry.path);
      const name = encoder.encode(entry.path);
      if (name.length > 240) throw new Error('ZIP 文件路径过长。');
      const data = await toBytes(entry.data);
      if (data.length > MAX_FILE_BYTES) throw new Error('ZIP 单个文件超过 128 MiB 安全上限。');
      total += data.length;
      if (total > MAX_TOTAL_BYTES) throw new Error('完整备份超过 160 MiB 安全上限，请分批整理附件后再导出。');
      prepared.push({ name, data, crc: await crc32Async(data), offset: 0 });
    }
    const localParts = [];
    let offset = 0;
    for (const item of prepared) {
      const header = new Uint8Array(30 + item.name.length);
      const view = new DataView(header.buffer);
      u32(view, 0, 0x04034b50); u16(view, 4, 20); u16(view, 6, 0x0800); u16(view, 8, 0);
      u16(view, 10, 0); u16(view, 12, 0); u32(view, 14, item.crc);
      u32(view, 18, item.data.length); u32(view, 22, item.data.length);
      u16(view, 26, item.name.length); u16(view, 28, 0);
      header.set(item.name, 30);
      item.offset = offset;
      localParts.push(header, item.data);
      offset += header.length + item.data.length;
      if (offset > 0xffffffff) throw new Error('备份包过大，超出标准 ZIP 格式的文件偏移范围。');
    }
    const centralParts = [];
    let centralSize = 0;
    for (const item of prepared) {
      const header = new Uint8Array(46 + item.name.length);
      const view = new DataView(header.buffer);
      u32(view, 0, 0x02014b50); u16(view, 4, 20); u16(view, 6, 20); u16(view, 8, 0x0800); u16(view, 10, 0);
      u16(view, 12, 0); u16(view, 14, 0); u32(view, 16, item.crc);
      u32(view, 20, item.data.length); u32(view, 24, item.data.length);
      u16(view, 28, item.name.length); u16(view, 30, 0); u16(view, 32, 0);
      u16(view, 34, 0); u16(view, 36, 0); u32(view, 38, 0); u32(view, 42, item.offset);
      header.set(item.name, 46);
      centralParts.push(header);
      centralSize += header.length;
    }
    if (prepared.length > 0xffff || centralSize > 0xffffffff) throw new Error('ZIP 中央目录超出标准格式范围。');
    const end = new Uint8Array(22);
    const endView = new DataView(end.buffer);
    u32(endView, 0, 0x06054b50); u16(endView, 4, 0); u16(endView, 6, 0);
    u16(endView, 8, prepared.length); u16(endView, 10, prepared.length);
    u32(endView, 12, centralSize); u32(endView, 16, offset); u16(endView, 20, 0);
    return new Blob([...localParts, ...centralParts, end], { type: 'application/zip' });
  }

  async function read(input) {
    const bytes = await toBytes(input);
    if (bytes.length < 22 || bytes.length > MAX_TOTAL_BYTES + 16 * 1024 * 1024) throw new Error('ZIP 文件大小不符合允许范围。');
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const min = Math.max(0, bytes.length - 65557);
    let eocd = -1;
    for (let i = bytes.length - 22; i >= min; i--) {
      if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('不是有效的 ZIP 文件，或 ZIP 目录已损坏。');
    const disk = view.getUint16(eocd + 4, true);
    const centralDisk = view.getUint16(eocd + 6, true);
    const diskCount = view.getUint16(eocd + 8, true);
    const totalCount = view.getUint16(eocd + 10, true);
    const centralSize = view.getUint32(eocd + 12, true);
    const centralOffset = view.getUint32(eocd + 16, true);
    const commentLength = view.getUint16(eocd + 20, true);
    if (disk || centralDisk || diskCount !== totalCount || totalCount > MAX_ENTRIES) throw new Error('不支持分卷 ZIP 或 ZIP 条目数量过多。');
    if (eocd + 22 + commentLength !== bytes.length || centralOffset + centralSize !== eocd) throw new Error('ZIP 中央目录边界无效。');
    const entries = new Map();
    const localRanges = [];
    let cursor = centralOffset;
    let totalUncompressed = 0;
    for (let index = 0; index < totalCount; index++) {
      if (cursor + 46 > centralOffset + centralSize || view.getUint32(cursor, true) !== 0x02014b50) throw new Error('ZIP 中央目录结构损坏。');
      const flags = view.getUint16(cursor + 8, true);
      const method = view.getUint16(cursor + 10, true);
      const crc = view.getUint32(cursor + 16, true);
      const compressedSize = view.getUint32(cursor + 20, true);
      const uncompressedSize = view.getUint32(cursor + 24, true);
      const nameLength = view.getUint16(cursor + 28, true);
      const extraLength = view.getUint16(cursor + 30, true);
      const commentLen = view.getUint16(cursor + 32, true);
      const diskStart = view.getUint16(cursor + 34, true);
      const localOffset = view.getUint32(cursor + 42, true);
      const entryEnd = cursor + 46 + nameLength + extraLength + commentLen;
      if (entryEnd > centralOffset + centralSize) throw new Error('ZIP 文件名或扩展字段越界。');
      if (extraLength !== 0 || commentLen !== 0) throw new Error('ZIP 扩展字段或单文件注释不受支持。');
      if (flags !== 0x0800 || diskStart !== 0) throw new Error('ZIP 标志位、加密方式或分卷信息不受支持。');
      if (method !== 0) throw new Error('当前完整备份仅接受未压缩 ZIP（STORE）格式，请使用知行台生成的 ZIP 文件。');
      if (compressedSize !== uncompressedSize || uncompressedSize > MAX_FILE_BYTES) throw new Error('ZIP 文件大小或压缩信息无效。');
      const name = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLength));
      if (!safePath(name) || entries.has(name) || name.endsWith('/')) throw new Error('ZIP 中包含非法、重复或目录型路径。');
      if (localOffset + 30 > centralOffset || view.getUint32(localOffset, true) !== 0x04034b50) throw new Error('ZIP 本地文件头无效。');
      const localFlags = view.getUint16(localOffset + 6, true);
      const localMethod = view.getUint16(localOffset + 8, true);
      const localCrc = view.getUint32(localOffset + 14, true);
      const localCompressedSize = view.getUint32(localOffset + 18, true);
      const localUncompressedSize = view.getUint32(localOffset + 22, true);
      const localNameLength = view.getUint16(localOffset + 26, true);
      const localExtraLength = view.getUint16(localOffset + 28, true);
      const dataStart = localOffset + 30 + localNameLength + localExtraLength;
      const dataEnd = dataStart + compressedSize;
      if (dataEnd > centralOffset || localNameLength !== nameLength || localExtraLength !== 0) throw new Error('ZIP 文件数据边界无效。');
      if (localFlags !== flags || localMethod !== method || localCrc !== crc || localCompressedSize !== compressedSize || localUncompressedSize !== uncompressedSize) throw new Error('ZIP 本地文件头与中央目录元数据不一致。');
      const localName = decoder.decode(bytes.subarray(localOffset + 30, localOffset + 30 + localNameLength));
      if (localName !== name) throw new Error('ZIP 本地文件名与中央目录不一致。');
      localRanges.push({ start: localOffset, end: dataEnd });
      const data = bytes.slice(dataStart, dataEnd);
      if (await crc32Async(data) !== crc) throw new Error('ZIP 文件 CRC 校验失败：' + name);
      totalUncompressed += data.length;
      if (totalUncompressed > MAX_TOTAL_BYTES) throw new Error('ZIP 解包后超过 160 MiB 安全上限。');
      entries.set(name, data);
      cursor = entryEnd;
    }
    if (cursor !== centralOffset + centralSize) throw new Error('ZIP 中央目录长度不一致。');
    localRanges.sort((a, b) => a.start - b.start);
    if (localRanges.length && localRanges[0].start !== 0) throw new Error('ZIP 文件数据区存在未声明前缀。');
    for (let i = 1; i < localRanges.length; i++) {
      if (localRanges[i].start !== localRanges[i - 1].end) throw new Error('ZIP 文件数据区域重叠、重复或存在未声明数据。');
    }
    if (localRanges.length && localRanges[localRanges.length - 1].end !== centralOffset) throw new Error('ZIP 中央目录前存在未声明数据。');
    return entries;
  }

  async function sha256(input) {
    const bytes = await toBytes(input);
    if (!root.crypto || !root.crypto.subtle || typeof root.crypto.subtle.digest !== 'function') {
      throw new Error('当前环境不支持 SHA-256 完整性校验。请通过 HTTPS 或 localhost 打开知行台后重试。');
    }
    const digest = await root.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  }

  const api = Object.freeze({ create, read, sha256, crc32, safePath, maxEntries: MAX_ENTRIES, maxTotalBytes: MAX_TOTAL_BYTES, maxFileBytes: MAX_FILE_BYTES });
  root.ZhixingBackupArchive = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
