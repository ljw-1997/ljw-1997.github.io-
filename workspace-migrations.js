/* Version-by-version workspace migrations. Never mutate the caller's object. */
(function (root) {
  'use strict';

  const CURRENT_VERSION = 5;
  const migrations = Object.freeze({
    1(workspace) {
      const next = { ...workspace };
      next.version = 2;
      return next;
    },
    2(workspace) {
      const next = { ...workspace };
      const arrays = ['records', 'resources', 'notes', 'importedKnowledgeSets'];
      arrays.forEach(key => { if (next[key] === undefined) next[key] = []; });
      next.version = 3;
      return next;
    },
    3(workspace) {
      const next = { ...workspace };
      next.mediaFormat = 1;
      next.version = 4;
      return next;
    },
    4(workspace) {
      const next = { ...workspace };
      // Legacy daily records came from the original study-only log.
      // Preserve their content and explicitly classify them as study records.
      next.records = Array.isArray(next.records)
        ? next.records.map(record => ({ ...record, domain: ['work', 'study', 'life'].includes(record.domain) ? record.domain : 'study' }))
        : [];
      // Retired learning-map, course-planning and task-list data are removed in v5.
      for (const key of [
        'tasks', 'learningPathEdits', 'completedLessons', 'customCourses', 'courseEdits',
        'lessonEdits', 'stageEdits', 'addedLessons', 'deletedCourseIds', 'deletedLessonIds',
        'courseFilter', 'courseSearch'
      ]) delete next[key];
      next.version = 5;
      return next;
    }
  });

  function migrateWorkspace(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      throw new TypeError('工作区必须是普通 JSON 对象。');
    }
    const explicit = Object.prototype.hasOwnProperty.call(input, 'version');
    if (explicit && (!Number.isInteger(input.version) || input.version < 1)) {
      throw new Error('工作区版本号无效。');
    }
    const fromVersion = explicit ? input.version : 1;
    if (fromVersion > CURRENT_VERSION) {
      throw new Error(`工作区版本 v${fromVersion} 高于当前程序支持的 v${CURRENT_VERSION}；为避免降级覆盖，请使用更新版本的程序。`);
    }
    let state = { ...input };
    let version = fromVersion;
    while (version < CURRENT_VERSION) {
      const step = migrations[version];
      if (!step) throw new Error(`缺少工作区 v${version} → v${version + 1} 迁移规则。`);
      state = step(state);
      version = state.version;
    }
    return { state, fromVersion, toVersion: CURRENT_VERSION, changed: JSON.stringify(input) !== JSON.stringify(state) };
  }

  const api = Object.freeze({ CURRENT_VERSION, migrate: migrateWorkspace });
  root.EmbeddedWorkspaceMigrations = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
