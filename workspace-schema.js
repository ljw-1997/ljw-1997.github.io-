/* Runtime workspace schema validation shared by the browser app and Node tests. */
(function (root) {
  'use strict';

  const DOMAINS = new Set(['work', 'study', 'life']);
  function isPlainObject(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    const proto = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
  }
  function validateWorkspace(candidate) {
    const errors = [];
    const issue = (path, message) => errors.push(`${path}: ${message}`);
    const isString = value => typeof value === 'string';
    const isFiniteNumber = value => typeof value === 'number' && Number.isFinite(value);
    const validDate = value => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
      const parsed = new Date(`${value}T00:00:00Z`);
      return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
    };
    if (!isPlainObject(candidate)) return ['工作区必须是普通 JSON 对象。'];
    const markers = ['records', 'resources', 'notes'];
    if (!markers.some(key => Object.prototype.hasOwnProperty.call(candidate, key))) {
      issue('workspace', '缺少工作区核心数据字段；拒绝将空对象当作有效备份。');
    }
    if (candidate.version !== undefined && (!Number.isInteger(candidate.version) || candidate.version < 1)) {
      issue('version', '必须是大于等于 1 的整数。');
    }
    if (candidate.version !== undefined && candidate.version > 5) issue('version', '当前程序不支持该工作区版本。');
    if (candidate.mediaFormat !== undefined && candidate.mediaFormat !== 1) issue('mediaFormat', '当前只支持稳定媒体引用格式版本 1。');
    for (const key of ['profileName', 'resourceFilter']) {
      if (candidate[key] !== undefined && !isString(candidate[key])) issue(key, '必须是字符串。');
    }
    if (candidate.importedKnowledgeSets !== undefined && (!Array.isArray(candidate.importedKnowledgeSets) || candidate.importedKnowledgeSets.some(value => !isString(value) || !value.trim()))) {
      issue('importedKnowledgeSets', '必须是非空字符串组成的数组。');
    }

    function validateArray(key, validator) {
      const value = candidate[key];
      if (value === undefined) return;
      if (!Array.isArray(value)) { issue(key, '必须是数组。'); return; }
      const seen = new Set();
      value.forEach((item, index) => {
        const path = `${key}[${index}]`;
        if (!isPlainObject(item)) { issue(path, '必须是对象。'); return; }
        if (typeof item.id === 'string') {
          if (seen.has(item.id)) issue(`${path}.id`, '同一集合中不能重复。');
          seen.add(item.id);
        }
        validator(item, path);
      });
    }
    const requiredString = (item, key, path, maxLength = 1000) => {
      if (!isString(item[key]) || !item[key].trim()) issue(`${path}.${key}`, '必须是非空字符串。');
      else if (item[key].length > maxLength) issue(`${path}.${key}`, `长度不能超过 ${maxLength} 个字符。`);
    };
    const optionalString = (item, key, path) => {
      if (item[key] !== undefined && !isString(item[key])) issue(`${path}.${key}`, '必须是字符串。');
    };

    validateArray('records', (item, path) => {
      requiredString(item, 'id', path, 200);
      requiredString(item, 'title', path, 1000);
      if (!isString(item.date) || !validDate(item.date)) issue(`${path}.date`, '必须是 YYYY-MM-DD 格式的有效日期。');
      if (item.minutes !== undefined && (!isFiniteNumber(item.minutes) || item.minutes < 0)) issue(`${path}.minutes`, '必须是大于等于 0 的有限数字。');
      if (candidate.version >= 5 && !DOMAINS.has(item.domain)) issue(`${path}.domain`, '必须是 work、study 或 life。');
      if (item.domain !== undefined && !DOMAINS.has(item.domain)) issue(`${path}.domain`, '必须是 work、study 或 life。');
      for (const key of ['category', 'content', 'next', 'createdAt', 'updatedAt']) optionalString(item, key, path);
    });
    validateArray('resources', (item, path) => {
      requiredString(item, 'id', path, 200);
      requiredString(item, 'title', path, 1000);
      requiredString(item, 'url', path, 4096);
      try { const url = new URL(item.url); if (!['http:', 'https:'].includes(url.protocol)) issue(`${path}.url`, '只允许 HTTP 或 HTTPS 地址。'); }
      catch (_) { issue(`${path}.url`, '必须是有效的 HTTP 或 HTTPS 地址。'); }
      for (const key of ['category', 'tag', 'desc', 'createdAt', 'updatedAt']) optionalString(item, key, path);
    });
    validateArray('notes', (item, path) => {
      requiredString(item, 'id', path, 200);
      requiredString(item, 'title', path, 1000);
      for (const key of ['category', 'content', 'createdAt', 'updatedAt']) optionalString(item, key, path);
    });
    return errors;
  }
  function unwrapBackup(parsed) {
    if (!isPlainObject(parsed)) throw new Error('备份文件必须是 JSON 对象。');
    if (Object.prototype.hasOwnProperty.call(parsed, 'state')) {
      if (!isPlainObject(parsed.state)) throw new Error('备份文件包含 state 字段，但其内容不是有效的工作区对象。');
      return parsed.state;
    }
    return parsed;
  }
  const api = Object.freeze({ validate: validateWorkspace, isPlainObject, unwrapBackup, DOMAINS: Object.freeze([...DOMAINS]) });
  root.EmbeddedWorkspaceSchema = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
