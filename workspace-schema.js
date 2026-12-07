/* Workspace schema validation shared by the browser app and Node tests. */
(function (root) {
  'use strict';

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
    if (!['records', 'resources', 'notes'].some(key => Object.prototype.hasOwnProperty.call(candidate, key))) {
      issue('workspace', '缺少日常记录、资源收藏或知识卡片集合；拒绝将空对象当作有效备份。');
    }
    if (candidate.version !== undefined && (!Number.isInteger(candidate.version) || candidate.version < 1)) {
      issue('version', '必须是大于等于 1 的整数。');
    }
    for (const key of ['profileName', 'resourceFilter']) {
      if (candidate[key] !== undefined && !isString(candidate[key])) issue(key, '必须是字符串。');
    }

    function validateArray(key, validator) {
      const value = candidate[key];
      if (value === undefined) return;
      if (!Array.isArray(value)) {
        issue(key, '必须是数组。');
        return;
      }
      const seen = new Set();
      value.forEach((item, index) => {
        const path = `${key}[${index}]`;
        if (!isPlainObject(item)) {
          issue(path, '必须是对象。');
          return;
        }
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
    const optionalString = (item, key, path, maxLength = 1000000) => {
      if (item[key] !== undefined && !isString(item[key])) issue(`${path}.${key}`, '必须是字符串。');
      else if (isString(item[key]) && item[key].length > maxLength) issue(`${path}.${key}`, `长度不能超过 ${maxLength} 个字符。`);
    };

    validateArray('records', (item, path) => {
      requiredString(item, 'id', path, 200);
      requiredString(item, 'title', path, 1000);
      if (!isString(item.date) || !validDate(item.date)) issue(`${path}.date`, '必须是 YYYY-MM-DD 格式的有效日期。');
      if (item.minutes !== undefined && (!isFiniteNumber(item.minutes) || item.minutes < 0 || item.minutes > 1440)) issue(`${path}.minutes`, '必须是 0 到 1440 之间的有限数字。');
      // `domain` is a migratable field: old workspaces may contain legacy/custom
      // labels or non-string values. The app normalizer canonicalizes it to one of
      // 工作 / 学习 / 生活 before strict validation and persistence. Do not reject
      // an otherwise recoverable workspace here, including during mixed-cache deploys.
      for (const key of ['category', 'content', 'next', 'createdAt', 'updatedAt']) optionalString(item, key, path);
    });

    validateArray('resources', (item, path) => {
      requiredString(item, 'id', path, 200);
      requiredString(item, 'title', path, 1000);
      requiredString(item, 'url', path, 4096);
      try {
        const url = new URL(item.url);
        if (!['http:', 'https:'].includes(url.protocol)) issue(`${path}.url`, '只允许 HTTP 或 HTTPS 地址。');
      } catch (_) {
        issue(`${path}.url`, '必须是有效的 HTTP 或 HTTPS 地址。');
      }
      for (const key of ['category', 'tag', 'desc', 'createdAt', 'updatedAt']) optionalString(item, key, path);
    });

    validateArray('notes', (item, path) => {
      requiredString(item, 'id', path, 200);
      requiredString(item, 'title', path, 1000);
      for (const key of ['category', 'content', 'createdAt', 'updatedAt']) optionalString(item, key, path);
    });

    // Ledger v5 collections are optional when validating older v4 workspaces;
    // the application normalizer supplies empty collections and default categories.
    validateArray('ledgerPeople', (item, path) => {
      requiredString(item, 'id', path, 200);
      requiredString(item, 'name', path, 80);
      optionalString(item, 'createdAt', path, 100);
    });
    validateArray('ledgerCategories', (item, path) => {
      requiredString(item, 'id', path, 200);
      requiredString(item, 'name', path, 80);
      if (!['expense', 'income'].includes(item.type)) issue(`${path}.type`, '必须是 expense 或 income。');
      if (item.color !== undefined && (!isString(item.color) || !/^#[0-9a-f]{6}$/i.test(item.color))) issue(`${path}.color`, '必须是六位十六进制颜色。');
      if (item.builtin !== undefined && typeof item.builtin !== 'boolean') issue(`${path}.builtin`, '必须是布尔值。');
      optionalString(item, 'createdAt', path, 100);
    });
    validateArray('ledgerItems', (item, path) => {
      requiredString(item, 'id', path, 200);
      requiredString(item, 'name', path, 100);
      requiredString(item, 'categoryId', path, 200);
      if (!['expense', 'income'].includes(item.type)) issue(`${path}.type`, '必须是 expense 或 income。');
      optionalString(item, 'categoryName', path, 80);
      optionalString(item, 'createdAt', path, 100);
    });
    validateArray('ledgerTransactions', (item, path) => {
      requiredString(item, 'id', path, 200);
      if (!isString(item.date) || !validDate(item.date)) issue(`${path}.date`, '必须是 YYYY-MM-DD 格式的有效日期。');
      if (!['expense', 'income'].includes(item.type)) issue(`${path}.type`, '必须是 expense 或 income。');
      if (!Number.isSafeInteger(item.amountCents) || item.amountCents <= 0 || item.amountCents > 1000000000000) issue(`${path}.amountCents`, '必须是 1 到 1,000,000,000,000 之间的安全整数。');
      requiredString(item, 'personId', path, 200);
      requiredString(item, 'personName', path, 80);
      requiredString(item, 'itemName', path, 120);
      requiredString(item, 'categoryId', path, 200);
      requiredString(item, 'categoryName', path, 80);
      optionalString(item, 'itemId', path, 200);
      optionalString(item, 'note', path, 2000);
      optionalString(item, 'createdAt', path, 100);
      optionalString(item, 'updatedAt', path, 100);
    });

    // Referential integrity is checked after field-level validation. Historical
    // display names remain snapshots and are intentionally not compared with the
    // current person/category names. `itemId` is also intentionally not required
    // to resolve: users may remove a reusable item template while keeping history.
    const indexById = key => new Map(
      (Array.isArray(candidate[key]) ? candidate[key] : [])
        .filter(isPlainObject)
        .filter(item => isString(item.id) && item.id.length > 0)
        .map(item => [item.id, item])
    );
    const peopleById = indexById('ledgerPeople');
    const categoriesById = indexById('ledgerCategories');

    if (Array.isArray(candidate.ledgerItems)) {
      candidate.ledgerItems.forEach((item, index) => {
        if (!isPlainObject(item) || !isString(item.categoryId) || !item.categoryId) return;
        const category = categoriesById.get(item.categoryId);
        if (!category) issue(`ledgerItems[${index}].categoryId`, '必须引用现有的收支类别。');
        else if (category.type !== item.type) issue(`ledgerItems[${index}].categoryId`, '事项类型必须与所引用类别的收支类型一致。');
      });
    }

    if (Array.isArray(candidate.ledgerTransactions)) {
      candidate.ledgerTransactions.forEach((item, index) => {
        if (!isPlainObject(item)) return;
        if (isString(item.personId) && item.personId) {
          if (!peopleById.has(item.personId)) issue(`ledgerTransactions[${index}].personId`, '必须引用现有的记账人。');
        }
        if (isString(item.categoryId) && item.categoryId) {
          const category = categoriesById.get(item.categoryId);
          if (!category) issue(`ledgerTransactions[${index}].categoryId`, '必须引用现有的收支类别。');
          else if (category.type !== item.type) issue(`ledgerTransactions[${index}].categoryId`, '记账类型必须与所引用类别的收支类型一致。');
        }
      });
    }

    // Unknown properties are deliberately ignored by the normalizer. This also
    // means obsolete module-specific backup payloads are never rehydrated.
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

  const api = Object.freeze({ validate: validateWorkspace, isPlainObject, unwrapBackup });
  root.EmbeddedWorkspaceSchema = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
