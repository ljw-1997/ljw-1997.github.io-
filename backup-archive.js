/* Small ZIP32 reader/writer. Archives are stored without compression to keep the
   implementation dependency-free and compatible with static hosting. Payloads
   are kept as Blob slices so large backups do not require multiple full copies
   of the archive in JavaScript memory. */
(function (root) {
  'use strict';

  const MAX_ARCHIVE_BYTES = 512 * 1024 * 1024;
  const CRC_CHUNK_BYTES = 1024 * 1024;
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
  function updateCrc32(crc, bytes) {
    for (let i = 0; i < bytes.length; i++) crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    return crc >>> 0;
  }
  function crc32(bytes) {
    return (updateCrc32(0xffffffff, bytes) ^ 0xffffffff) >>> 0;
  }
  // Keep a single lazy Worker for ZIP CRC work. Worker failures always fall
  // back to the byte-identical main-thread implementation so backup remains
  // available in restricted/legacy browsers and static-hosting edge cases.
  const backupArchiveScriptUrl = root.document && root.document.currentScript
    ? root.document.currentScript.src
    : '';
  let crcWorker = null;
  let crcWorkerSequence = 0;
  const crcWorkerPending = new Map();

  async function crc32BlobFallback(blob) {
    let crc = 0xffffffff;
    for (let offset = 0; offset < blob.size; offset += CRC_CHUNK_BYTES) {
      const chunk = new Uint8Array(await blob.slice(offset, Math.min(blob.size, offset + CRC_CHUNK_BYTES)).arrayBuffer());
      crc = updateCrc32(crc, chunk);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function failCrcWorker(error) {
    const worker = crcWorker;
    crcWorker = null;
    if (worker) {
      worker.onmessage = null;
      worker.onerror = null;
      try { worker.terminate(); } catch (_) {}
    }
    for (const pending of crcWorkerPending.values()) pending.reject(error || new Error('ZIP CRC Worker 不可用。'));
    crcWorkerPending.clear();
  }

  function getCrcWorker() {
    if (crcWorker) return crcWorker;
    if (typeof root.Worker !== 'function' || typeof root.URL !== 'function' || !backupArchiveScriptUrl) {
      throw new Error('当前环境不支持 ZIP CRC Worker。');
    }
    const workerUrl = new root.URL('./backup-crc-worker.js', backupArchiveScriptUrl);
    const scriptUrl = new root.URL(backupArchiveScriptUrl);
    const version = scriptUrl.searchParams.get('v');
    if (version) workerUrl.searchParams.set('v', version);
    const worker = new root.Worker(workerUrl.href);
    worker.onmessage = event => {
      const message = event && event.data || {};
      const pending = crcWorkerPending.get(message.id);
      if (!pending) return;
      crcWorkerPending.delete(message.id);
      if (message.error) pending.reject(new Error(message.error));
      else pending.resolve(message.crc >>> 0);
    };
    worker.onerror = event => failCrcWorker(event && (event.error || event.message) || new Error('ZIP CRC Worker 执行失败。'));
    crcWorker = worker;
    return worker;
  }

  function crc32BlobInWorker(blob) {
    return new Promise((resolve, reject) => {
      let worker;
      try { worker = getCrcWorker(); }
      catch (error) { reject(error); return; }
      const id = ++crcWorkerSequence;
      crcWorkerPending.set(id, { resolve, reject });
      try { worker.postMessage({ id, operation: 'crc32', blob }); }
      catch (error) {
        crcWorkerPending.delete(id);
        reject(error);
      }
    });
  }

  async function crc32Blob(blob) {
    try {
      return await crc32BlobInWorker(blob);
    } catch (_) {
      return crc32BlobFallback(blob);
    }
  }
  function safePath(path) {
    const value = String(path || '').replace(/\\/g, '/');
    if (!value || value.startsWith('/') || /^[a-z]:/i.test(value) || value.split('/').some(part => !part || part === '.' || part === '..') || /[\u0000-\u001f]/.test(value)) {
      throw new Error('备份包包含不安全的文件路径。');
    }
    return value;
  }
  function blobOf(value) {
    if (value instanceof Blob) return value;
    if (value instanceof Uint8Array || value instanceof ArrayBuffer || typeof value === 'string') return new Blob([value]);
    throw new Error('ZIP 文件内容必须是字符串、Blob 或字节数组。');
  }
  function createZip(files) {
    return Promise.resolve().then(async () => {
      if (!Array.isArray(files) || !files.length) throw new Error('备份包不能为空。');
      if (files.length > 10000) throw new Error('备份文件数量超过安全上限。');
      const names = new Set();
      const localParts = [];
      const centrals = [];
      let offset = 0;
      let totalSize = 0;
      for (const file of files) {
        const name = safePath(file.name);
        if (names.has(name)) throw new Error('备份包包含重复文件名：' + name);
        names.add(name);
        const nameBytes = encoder.encode(name);
        if (nameBytes.length > 65535) throw new Error('ZIP 文件名过长。');
        const data = blobOf(file.data);
        if (data.size > 0xffffffff) throw new Error('单个文件超过 ZIP32 格式上限。');
        totalSize += data.size;
        if (totalSize > MAX_ARCHIVE_BYTES) throw new Error('完整备份超过 512 MiB 安全上限。');
        const crc = await crc32Blob(data);

        const local = new Uint8Array(30 + nameBytes.length);
        const lv = new DataView(local.buffer);
        lv.setUint32(0, 0x04034b50, true);
        lv.setUint16(4, 20, true);
        lv.setUint16(6, 0x0800, true);
        lv.setUint16(8, 0, true);
        lv.setUint16(10, 0, true); lv.setUint16(12, 0, true);
        lv.setUint32(14, crc, true);
        lv.setUint32(18, data.size, true); lv.setUint32(22, data.size, true);
        lv.setUint16(26, nameBytes.length, true); lv.setUint16(28, 0, true);
        local.set(nameBytes, 30);
        localParts.push(local, data);

        const central = new Uint8Array(46 + nameBytes.length);
        const cv = new DataView(central.buffer);
        cv.setUint32(0, 0x02014b50, true);
        cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
        cv.setUint16(8, 0x0800, true); cv.setUint16(10, 0, true);
        cv.setUint16(12, 0, true); cv.setUint16(14, 0, true);
        cv.setUint32(16, crc, true); cv.setUint32(20, data.size, true); cv.setUint32(24, data.size, true);
        cv.setUint16(28, nameBytes.length, true); cv.setUint16(30, 0, true); cv.setUint16(32, 0, true);
        cv.setUint16(34, 0, true); cv.setUint16(36, 0, true); cv.setUint32(38, 0, true);
        cv.setUint32(42, offset, true); central.set(nameBytes, 46); centrals.push(central);
        offset += local.length + data.size;
      }
      const centralSize = centrals.reduce((sum, part) => sum + part.length, 0);
      if (files.length > 65535 || offset > 0xffffffff || centralSize > 0xffffffff) throw new Error('备份包超过 ZIP32 格式上限。');
      if (offset + centralSize + 22 > MAX_ARCHIVE_BYTES) throw new Error('完整备份超过 512 MiB 安全上限。');
      const end = new Uint8Array(22);
      const ev = new DataView(end.buffer);
      ev.setUint32(0, 0x06054b50, true); ev.setUint16(4, 0, true); ev.setUint16(6, 0, true);
      ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true);
      ev.setUint32(12, centralSize, true); ev.setUint32(16, offset, true); ev.setUint16(20, 0, true);
      return new Blob([...localParts, ...centrals, end], { type: 'application/zip' });
    });
  }
  async function readZip(input) {
    const blob = input instanceof Blob ? input : new Blob([input]);
    if (blob.size > MAX_ARCHIVE_BYTES) throw new Error('备份文件超过 512 MiB 安全上限。');
    if (blob.size < 22) throw new Error('不是有效的 ZIP 备份文件。');

    // Search only the maximum EOCD/comment window. A valid candidate must have
    // a comment length that ends exactly at EOF, so a signature inside a comment
    // cannot hide the actual end record.
    const tailStart = Math.max(0, blob.size - 65557);
    const tail = new Uint8Array(await blob.slice(tailStart).arrayBuffer());
    const tailView = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);
    let eocdInTail = -1;
    for (let i = tail.length - 22; i >= 0; i--) {
      if (tailView.getUint32(i, true) !== 0x06054b50) continue;
      const commentLength = tailView.getUint16(i + 20, true);
      if (i + 22 + commentLength === tail.length) { eocdInTail = i; break; }
    }
    if (eocdInTail < 0) throw new Error('不是有效的 ZIP 备份文件。');
    const eocdOffset = tailStart + eocdInTail;
    const eocd = tailView;
    if (eocd.getUint16(eocdInTail + 4, true) !== 0 || eocd.getUint16(eocdInTail + 6, true) !== 0) throw new Error('不支持跨磁盘 ZIP 备份。');
    const countOnDisk = eocd.getUint16(eocdInTail + 8, true);
    const count = eocd.getUint16(eocdInTail + 10, true);
    const centralSize = eocd.getUint32(eocdInTail + 12, true);
    const centralOffset = eocd.getUint32(eocdInTail + 16, true);
    const commentLength = eocd.getUint16(eocdInTail + 20, true);
    if (countOnDisk !== count || count > 10000 || centralOffset + centralSize !== eocdOffset || eocdInTail + 22 + commentLength !== tail.length) throw new Error('ZIP 中央目录无效。');

    const centralBytes = new Uint8Array(await blob.slice(centralOffset, centralOffset + centralSize).arrayBuffer());
    const centralView = new DataView(centralBytes.buffer, centralBytes.byteOffset, centralBytes.byteLength);
    const files = new Map();
    const localRanges = [];
    let cursor = 0;
    let uncompressedTotal = 0;
    for (let n = 0; n < count; n++) {
      if (cursor + 46 > centralBytes.length || centralView.getUint32(cursor, true) !== 0x02014b50) throw new Error('ZIP 中央目录记录损坏。');
      const versionNeeded = centralView.getUint16(cursor + 6, true);
      const flags = centralView.getUint16(cursor + 8, true);
      const method = centralView.getUint16(cursor + 10, true);
      const crc = centralView.getUint32(cursor + 16, true);
      const compressedSize = centralView.getUint32(cursor + 20, true);
      const uncompressedSize = centralView.getUint32(cursor + 24, true);
      const nameLength = centralView.getUint16(cursor + 28, true);
      const extraLength = centralView.getUint16(cursor + 30, true);
      const entryCommentLength = centralView.getUint16(cursor + 32, true);
      const diskNumberStart = centralView.getUint16(cursor + 34, true);
      const localOffset = centralView.getUint32(cursor + 42, true);
      const recordEnd = cursor + 46 + nameLength + extraLength + entryCommentLength;
      if (recordEnd > centralBytes.length) throw new Error('ZIP 文件名记录损坏。');
      if (diskNumberStart !== 0) throw new Error('不支持跨磁盘 ZIP 备份。');
      if (flags !== 0x0800) throw new Error('ZIP 使用了不支持的标志位或文件名编码。');
      if (versionNeeded !== 20 || method !== 0) throw new Error('当前仅支持知行台生成的 ZIP32 无压缩完整备份。');
      if (extraLength !== 0 || entryCommentLength !== 0) throw new Error('ZIP 条目包含不支持的扩展字段。');
      if (compressedSize !== uncompressedSize) throw new Error('ZIP 文件长度信息不一致。');
      const nameStart = cursor + 46;
      const nameEnd = nameStart + nameLength;
      const name = safePath(decoder.decode(centralBytes.subarray(nameStart, nameEnd)));
      if (files.has(name)) throw new Error('ZIP 中存在重复文件名：' + name);
      if (localOffset >= centralOffset || localOffset + 30 > centralOffset) throw new Error('ZIP 本地文件头损坏。');

      const localHeaderBytes = new Uint8Array(await blob.slice(localOffset, localOffset + 30 + nameLength).arrayBuffer());
      if (localHeaderBytes.length !== 30 + nameLength) throw new Error('ZIP 本地文件名记录损坏。');
      const localView = new DataView(localHeaderBytes.buffer, localHeaderBytes.byteOffset, localHeaderBytes.byteLength);
      if (localView.getUint32(0, true) !== 0x04034b50) throw new Error('ZIP 本地文件头损坏。');
      const localVersionNeeded = localView.getUint16(4, true);
      const localFlags = localView.getUint16(6, true);
      const localMethod = localView.getUint16(8, true);
      const localCrc = localView.getUint32(14, true);
      const localCompressedSize = localView.getUint32(18, true);
      const localUncompressedSize = localView.getUint32(22, true);
      const localNameLength = localView.getUint16(26, true);
      const localExtraLength = localView.getUint16(28, true);
      if (localVersionNeeded !== versionNeeded || localFlags !== flags || localMethod !== method || localCrc !== crc || localCompressedSize !== compressedSize || localUncompressedSize !== uncompressedSize || localNameLength !== nameLength || localExtraLength !== 0) {
        throw new Error('ZIP 本地文件头与中央目录不一致。');
      }
      const localName = decoder.decode(localHeaderBytes.subarray(30));
      if (localName !== name) throw new Error('ZIP 本地文件名与中央目录不一致。');
      const dataStart = localOffset + 30 + localNameLength + localExtraLength;
      const dataEnd = dataStart + compressedSize;
      if (dataEnd > centralOffset || dataEnd < dataStart) throw new Error('ZIP 文件内容越界。');
      const dataBlob = blob.slice(dataStart, dataEnd);
      if (await crc32Blob(dataBlob) !== crc) throw new Error('ZIP 文件校验失败：' + name);
      uncompressedTotal += dataBlob.size;
      if (uncompressedTotal > MAX_ARCHIVE_BYTES) throw new Error('ZIP 解压后内容超过安全上限。');
      files.set(name, dataBlob);
      localRanges.push({ start: localOffset, end: dataEnd, name });
      cursor = recordEnd;
    }
    if (cursor !== centralBytes.length) throw new Error('ZIP 中央目录长度与记录数量不一致。');

    // Entries produced by this application are contiguous and non-overlapping.
    // Enforcing that layout also rejects forged offsets into another file's body.
    localRanges.sort((a, b) => a.start - b.start);
    let expectedOffset = 0;
    for (const range of localRanges) {
      if (range.start !== expectedOffset || range.end < range.start) throw new Error('ZIP 本地文件条目存在重叠或未声明的数据区。');
      expectedOffset = range.end;
    }
    if (expectedOffset !== centralOffset) throw new Error('ZIP 本地文件区与中央目录边界不一致。');
    return files;
  }
  const api = Object.freeze({ MAX_ARCHIVE_BYTES, createZip, readZip, crc32, safePath });
  root.EmbeddedBackupArchive = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
