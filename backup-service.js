/* Dependency-free ZIP backup service (ZIP method STORE, CRC32 + SHA-256). */
(function (root) {
  'use strict';

  const encoder = new TextEncoder();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const MAX_ENTRIES = 20000;
  const MAX_TOTAL_BYTES = 1024 * 1024 * 1024;
  const REF_RE = /^(?:indexeddb-media:\/\/[^/?#]+|supabase-storage:\/\/knowledge-media\/[0-9a-f-]{36}\/[a-z0-9][a-z0-9._-]{0,159})$/i;
  const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let index = 0; index < 256; index++) {
      let value = index;
      for (let bit = 0; bit < 8; bit++) value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1;
      table[index] = value >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
  }

  function bytesOf(value) {
    if (value instanceof Uint8Array) return value;
    if (value instanceof ArrayBuffer) return new Uint8Array(value);
    return encoder.encode(String(value));
  }

  function normalizeMime(value) {
    const mime = String(value || 'application/octet-stream').toLowerCase().split(';')[0].trim();
    return /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i.test(mime) ? mime : 'application/octet-stream';
  }

  function joinBytes(parts) {
    const total = parts.reduce((sum, part) => sum + part.length, 0);
    const output = new Uint8Array(total);
    let offset = 0;
    for (const part of parts) { output.set(part, offset); offset += part.length; }
    return output;
  }

  function write16(view, offset, value) { view.setUint16(offset, value, true); }
  function write32(view, offset, value) { view.setUint32(offset, value >>> 0, true); }
  function read16(view, offset) { return view.getUint16(offset, true); }
  function read32(view, offset) { return view.getUint32(offset, true); }

  function dosDateTime(date = new Date()) {
    const year = Math.max(1980, date.getFullYear());
    return {
      time: (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2),
      date: ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()
    };
  }

  function makeLocalHeader(entry, stamp) {
    const header = new Uint8Array(30 + entry.nameBytes.length);
    const view = new DataView(header.buffer);
    write32(view, 0, 0x04034b50);
    write16(view, 4, 20);
    write16(view, 6, 0x0800);
    write16(view, 8, 0);
    write16(view, 10, stamp.time);
    write16(view, 12, stamp.date);
    write32(view, 14, entry.crc);
    write32(view, 18, entry.bytes.length);
    write32(view, 22, entry.bytes.length);
    write16(view, 26, entry.nameBytes.length);
    write16(view, 28, 0);
    header.set(entry.nameBytes, 30);
    return header;
  }

  function makeCentralHeader(entry, stamp) {
    const header = new Uint8Array(46 + entry.nameBytes.length);
    const view = new DataView(header.buffer);
    write32(view, 0, 0x02014b50);
    write16(view, 4, 20);
    write16(view, 6, 20);
    write16(view, 8, 0x0800);
    write16(view, 10, 0);
    write16(view, 12, stamp.time);
    write16(view, 14, stamp.date);
    write32(view, 16, entry.crc);
    write32(view, 20, entry.bytes.length);
    write32(view, 24, entry.bytes.length);
    write16(view, 28, entry.nameBytes.length);
    write16(view, 30, 0);
    write16(view, 32, 0);
    write16(view, 34, 0);
    write16(view, 36, 0);
    write32(view, 38, 0);
    write32(view, 42, entry.offset);
    header.set(entry.nameBytes, 46);
    return header;
  }

  async function createZip(files) {
    if (!Array.isArray(files) || files.length > MAX_ENTRIES) throw new Error('备份文件数量超出安全上限。');
    const stamp = dosDateTime();
    const localParts = [];
    const centralParts = [];
    const entries = [];
    let offset = 0;
    let total = 0;
    for (const file of files) {
      const name = String(file && file.name || '');
      if (!name || name.startsWith('/') || name.includes('..') || name.includes('\\') || name.includes('\0')) throw new Error('ZIP 中包含不安全的文件路径。');
      const source = file.bytes || file.blob || '';
      const bytes = source instanceof Blob ? new Uint8Array(await source.arrayBuffer()) : bytesOf(source);
      total += bytes.length;
      if (total > MAX_TOTAL_BYTES || bytes.length > 0xffffffff) throw new Error('完整备份超过当前 ZIP 格式支持的容量上限。');
      const entry = { name, nameBytes: encoder.encode(name), bytes, crc: crc32(bytes), offset };
      const localHeader = makeLocalHeader(entry, stamp);
      localParts.push(localHeader, bytes);
      offset += localHeader.length + bytes.length;
      entries.push(entry);
    }
    for (const entry of entries) centralParts.push(makeCentralHeader(entry, stamp));
    const central = joinBytes(centralParts);
    const centralOffset = offset;
    const centralSize = central.length;
    if (entries.length > 0xffff || centralOffset > 0xffffffff || centralSize > 0xffffffff) throw new Error('完整备份超过传统 ZIP 目录格式上限。');
    const end = new Uint8Array(22);
    const endView = new DataView(end.buffer);
    write32(endView, 0, 0x06054b50);
    write16(endView, 4, 0);
    write16(endView, 6, 0);
    write16(endView, 8, entries.length);
    write16(endView, 10, entries.length);
    write32(endView, 12, centralSize);
    write32(endView, 16, centralOffset);
    write16(endView, 20, 0);
    return new Blob([...localParts, central, end], { type: 'application/zip' });
  }

  function findEndRecord(bytes, view) {
    const min = Math.max(0, bytes.length - 65557);
    for (let offset = bytes.length - 22; offset >= min; offset--) {
      if (read32(view, offset) === 0x06054b50) {
        const commentLength = read16(view, offset + 20);
        if (offset + 22 + commentLength === bytes.length) return offset;
      }
    }
    throw new Error('ZIP 目录结束标记无效或文件不完整。');
  }

  async function readZip(input) {
    const buffer = input instanceof ArrayBuffer ? input : await input.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    if (bytes.length < 22 || bytes.length > MAX_TOTAL_BYTES + 100 * 1024 * 1024) throw new Error('ZIP 文件大小无效或超过 1 GiB 安全上限。');
    const view = new DataView(buffer);
    const endOffset = findEndRecord(bytes, view);
    const disk = read16(view, endOffset + 4);
    const centralDisk = read16(view, endOffset + 6);
    const entriesOnDisk = read16(view, endOffset + 8);
    const entryCount = read16(view, endOffset + 10);
    const centralSize = read32(view, endOffset + 12);
    const centralOffset = read32(view, endOffset + 16);
    if (disk || centralDisk || entriesOnDisk !== entryCount || entryCount > MAX_ENTRIES) throw new Error('不支持分卷 ZIP 或超出文件数量限制。');
    if (centralOffset + centralSize > endOffset) throw new Error('ZIP 中央目录范围无效。');
    const files = new Map();
    let cursor = centralOffset;
    let total = 0;
    for (let index = 0; index < entryCount; index++) {
      if (read32(view, cursor) !== 0x02014b50) throw new Error('ZIP 中央目录结构损坏。');
      const flags = read16(view, cursor + 8);
      const method = read16(view, cursor + 10);
      const crc = read32(view, cursor + 16);
      const compressedSize = read32(view, cursor + 20);
      const uncompressedSize = read32(view, cursor + 24);
      const nameLength = read16(view, cursor + 28);
      const extraLength = read16(view, cursor + 30);
      const commentLength = read16(view, cursor + 32);
      const localOffset = read32(view, cursor + 42);
      const nameBytes = bytes.subarray(cursor + 46, cursor + 46 + nameLength);
      const name = decoder.decode(nameBytes);
      cursor += 46 + nameLength + extraLength + commentLength;
      if (!name || name.startsWith('/') || name.includes('..') || name.includes('\\') || name.includes('\0') || name.endsWith('/')) throw new Error('ZIP 包含不安全路径。');
      if (files.has(name)) throw new Error('ZIP 包含重复文件名：' + name);
      if (flags & 0x0001) throw new Error('不支持加密 ZIP。');
      if (method !== 0 || compressedSize !== uncompressedSize) throw new Error('当前完整备份只接受未压缩的 ZIP（STORE）格式。');
      if (localOffset + 30 > centralOffset || read32(view, localOffset) !== 0x04034b50) throw new Error('ZIP 本地文件头损坏。');
      const localFlags = read16(view, localOffset + 6);
      const localMethod = read16(view, localOffset + 8);
      const localCrc = read32(view, localOffset + 14);
      const localCompressedSize = read32(view, localOffset + 18);
      const localUncompressedSize = read32(view, localOffset + 22);
      const localNameLength = read16(view, localOffset + 26);
      const localExtraLength = read16(view, localOffset + 28);
      const localNameStart = localOffset + 30;
      const localNameEnd = localNameStart + localNameLength;
      const dataOffset = localNameEnd + localExtraLength;
      const dataEnd = dataOffset + compressedSize;
      if (localNameEnd > centralOffset || dataOffset > centralOffset || dataEnd > centralOffset || dataEnd > bytes.length) throw new Error('ZIP 文件数据超出有效范围。');
      if (localFlags !== flags || (localFlags & 0x0009) || localMethod !== method || localCrc !== crc || localCompressedSize !== compressedSize || localUncompressedSize !== uncompressedSize || decoder.decode(bytes.subarray(localNameStart, localNameEnd)) !== name) throw new Error('ZIP 本地文件头与中央目录不一致：' + name);
      const data = bytes.slice(dataOffset, dataEnd);
      if (crc32(data) !== crc) throw new Error('ZIP CRC32 校验失败：' + name);
      total += data.length;
      if (total > MAX_TOTAL_BYTES) throw new Error('ZIP 解压数据超过 1 GiB 安全上限。');
      files.set(name, data);
    }
    return files;
  }

  async function sha256(blobOrBytes) {
    const cryptoObject = root.crypto;
    if (!cryptoObject || !cryptoObject.subtle) throw new Error('当前浏览器不支持 SHA-256 校验，无法创建/恢复完整备份。');
    const buffer = blobOrBytes instanceof Blob ? await blobOrBytes.arrayBuffer() : bytesOf(blobOrBytes).buffer;
    const digest = await cryptoObject.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, '0')).join('');
  }

  function clone(value) { return JSON.parse(JSON.stringify(value)); }

  async function createFullBackup(workspace, resolveMedia) {
    if (typeof resolveMedia !== 'function') throw new TypeError('缺少媒体读取适配器。');
    const state = clone(workspace);
    const idByReference = new Map();
    const mediaById = new Map();
    const files = [];
    const attributePattern = /((?:src|href)\s*=\s*)(["'])([^"']+)\2/gi;

    async function resolveReference(reference) {
      if (!REF_RE.test(reference) && !/^data:[a-z0-9.+-]+\/[a-z0-9.+-]+;base64,[a-z0-9+/=]+$/i.test(reference)) return null;
      if (idByReference.has(reference)) return idByReference.get(reference);
      let media;
      if (reference.startsWith('data:')) {
        const blob = root.EmbeddedMedia.dataUrlToBlob(reference);
        media = { blob, mime: blob.type, name: 'legacy-media' };
      } else {
        media = await resolveMedia(reference);
      }
      if (!media || !(media.blob instanceof Blob)) throw new Error('完整备份无法读取媒体对象：' + reference);
      const hash = await sha256(media.blob);
      const normalizedMime = normalizeMime(media.mime || media.blob.type);
      const duplicate = Array.from(mediaById.values()).find(item => item.sha256 === hash && item.size === media.blob.size && item.mime === normalizedMime);
      if (duplicate) {
        idByReference.set(reference, duplicate.id);
        return duplicate.id;
      }
      const localId = reference.startsWith('indexeddb-media://') ? root.EmbeddedMedia.idFromReference(reference) : root.EmbeddedMedia.makeId();
      const extension = String(normalizedMime.split('/')[1] || 'bin').replace(/[^a-z0-9.+-]/gi, '').slice(0, 12) || 'bin';
      const entry = { id: localId, blob: media.blob, mime: normalizedMime, name: String(media.name || 'media').slice(0, 180), size: media.blob.size, sha256: hash, path: `media/${localId}.${extension}` };
      mediaById.set(localId, entry);
      idByReference.set(reference, localId);
      return localId;
    }

    async function visit(value) {
      if (typeof value === 'string') {
        const matches = Array.from(value.matchAll(attributePattern));
        if (!matches.length) return value;
        let output = value;
        for (const match of matches) {
          const localId = await resolveReference(match[3]);
          if (!localId) continue;
          output = output.replace(match[0], match[1] + match[2] + root.EmbeddedMedia.referenceFor(localId) + match[2]);
        }
        return output;
      }
      if (Array.isArray(value)) {
        const result = [];
        for (const item of value) result.push(await visit(item));
        return result;
      }
      if (value && typeof value === 'object') {
        const result = {};
        for (const [key, item] of Object.entries(value)) result[key] = await visit(item);
        return result;
      }
      return value;
    }

    const rewritten = await visit(state);
    const workspaceBytes = encoder.encode(JSON.stringify({ app: 'embedded-learning-hub', version: 1, exportedAt: new Date().toISOString(), state: rewritten }, null, 2));
    const workspaceHash = await sha256(workspaceBytes);
    for (const item of mediaById.values()) {
      files.push({ name: item.path, blob: item.blob });
    }
    const manifest = {
      format: 'my-learning-hub-full-backup',
      formatVersion: 1,
      createdAt: new Date().toISOString(),
      workspaceSchemaVersion: Number(rewritten.version) || 1,
      workspace: { path: 'workspace.json', size: workspaceBytes.length, sha256: workspaceHash },
      media: Array.from(mediaById.values()).map(item => ({ id: item.id, path: item.path, mime: item.mime, name: item.name, size: item.size, sha256: item.sha256 }))
    };
    const manifestBytes = encoder.encode(JSON.stringify(manifest, null, 2));
    const zipFiles = [
      { name: 'manifest.json', bytes: manifestBytes },
      { name: 'workspace.json', bytes: workspaceBytes },
      ...files
    ];
    return { blob: await createZip(zipFiles), manifest, mediaCount: mediaById.size, workspace: rewritten };
  }

  async function readFullBackup(input) {
    const files = await readZip(input);
    const manifestBytes = files.get('manifest.json');
    const workspaceBytes = files.get('workspace.json');
    if (!manifestBytes || !workspaceBytes) throw new Error('完整备份缺少 manifest.json 或 workspace.json。');
    let manifest;
    let payload;
    try {
      manifest = JSON.parse(decoder.decode(manifestBytes));
      payload = JSON.parse(decoder.decode(workspaceBytes));
    } catch (_) { throw new Error('完整备份中的 JSON 文件无法解析。'); }
    if (!manifest || manifest.format !== 'my-learning-hub-full-backup' || manifest.formatVersion !== 1) throw new Error('不支持的完整备份格式或版本。');
    if (!manifest.workspace || manifest.workspace.path !== 'workspace.json' || manifest.workspace.size !== workspaceBytes.length) throw new Error('工作区备份大小与 manifest 不一致。');
    if (await sha256(workspaceBytes) !== manifest.workspace.sha256) throw new Error('工作区 SHA-256 校验失败。');
    if (!payload || typeof payload !== 'object' || !payload.state || typeof payload.state !== 'object' || Array.isArray(payload.state)) throw new Error('完整备份中的工作区结构无效。');
    const actualSchemaVersion = Number.isInteger(payload.state.version) ? payload.state.version : 1;
    if (!Number.isInteger(manifest.workspaceSchemaVersion) || manifest.workspaceSchemaVersion !== actualSchemaVersion) throw new Error('manifest 工作区 Schema 版本与实际数据不一致。');
    if (!Array.isArray(manifest.media)) throw new Error('manifest 的 media 字段必须是数组。');
    const seenIds = new Set();
    const media = [];
    for (const item of manifest.media) {
      if (!item || typeof item.id !== 'string' || !/^(?:media-[a-z0-9-]{1,100}|[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i.test(item.id) || typeof item.path !== 'string') throw new Error('manifest 中包含无效媒体条目。');
      const mediaPathMatch = /^media\/([a-z0-9-]+)\.([a-z0-9.+-]{1,12})$/i.exec(item.path);
      if (!mediaPathMatch || mediaPathMatch[1] !== item.id) throw new Error('manifest 中包含不安全或与媒体 ID 不匹配的文件路径。');
      if (typeof item.mime !== 'string' || !/^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i.test(item.mime)) throw new Error('manifest 媒体 MIME 类型无效。');
      if (item.name !== undefined && (typeof item.name !== 'string' || item.name.length > 180)) throw new Error('manifest 媒体文件名无效。');
      if (seenIds.has(item.id)) throw new Error('manifest 中包含重复媒体 ID。');
      seenIds.add(item.id);
      if (!Number.isSafeInteger(item.size) || item.size < 0 || typeof item.sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(item.sha256)) throw new Error('manifest 媒体校验信息无效。');
      const data = files.get(item.path);
      if (!data || data.length !== item.size) throw new Error('备份媒体文件缺失或大小不一致：' + item.path);
      const hash = await sha256(data);
      if (hash !== item.sha256) throw new Error('媒体 SHA-256 校验失败：' + item.path);
      media.push({ id: item.id, path: item.path, blob: new Blob([data], { type: item.mime || 'application/octet-stream' }), mime: item.mime || 'application/octet-stream', name: item.name || item.path, size: item.size, sha256: item.sha256, source: 'full-backup-restore' });
    }
    const declaredMediaPaths = new Set(media.map(item => item.path));
    for (const name of files.keys()) {
      if (name !== 'manifest.json' && name !== 'workspace.json' && !declaredMediaPaths.has(name)) throw new Error('完整备份包含未在 manifest 声明的文件：' + name);
    }
    return { manifest, workspace: payload.state, media };
  }

  const api = Object.freeze({ crc32, createZip, readZip, sha256, createFullBackup, readFullBackup });
  root.EmbeddedBackup = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
