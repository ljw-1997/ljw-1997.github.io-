/* Version-by-version workspace migrations. Never mutate the caller's object. */
(function (root) {
  'use strict';

  const CURRENT_VERSION = 4;
  const migrations = Object.freeze({
    1(workspace) {
      const next = { ...workspace };
      // These two properties belonged to the retired task/learning-path model.
      // They are intentionally removed only as part of the explicit v1 -> v2 step.
      delete next.tasks;
      delete next.learningPathEdits;
      next.version = 2;
      return next;
    },
    2(workspace) {
      const next = { ...workspace };
      const arrays = ['completedLessons', 'records', 'resources', 'notes', 'importedKnowledgeSets', 'customCourses', 'deletedCourseIds', 'deletedLessonIds'];
      const maps = ['courseEdits', 'lessonEdits', 'stageEdits', 'addedLessons'];
      arrays.forEach(key => { if (next[key] === undefined) next[key] = []; });
      maps.forEach(key => { if (next[key] === undefined) next[key] = {}; });
      next.version = 3;
      return next;
    },
    3(workspace) {
      const next = { ...workspace };
      // v4 uses stable media references (IndexedDB locally, Storage in the cloud)
      // instead of embedding new uploads in the workspace JSON.
      next.mediaFormat = 1;
      next.version = 4;
      return next;
    }
  });

  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function migrate(candidate) {
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) throw new Error('工作区必须是普通 JSON 对象。');
    let current = clone(candidate);
    if (Object.prototype.hasOwnProperty.call(current, 'version') && (!Number.isInteger(current.version) || current.version < 1)) {
      throw new Error('工作区版本号无效；拒绝将错误版本号当作旧版数据迁移。');
    }
    let version = current.version === undefined ? 1 : current.version;
    if (version > CURRENT_VERSION) throw new Error(`工作区版本 ${version} 高于当前程序支持的版本 ${CURRENT_VERSION}；为避免降级破坏数据，已拒绝打开。`);
    current.version = version;
    while (version < CURRENT_VERSION) {
      const step = migrations[version];
      if (typeof step !== 'function') throw new Error(`缺少工作区 v${version} → v${version + 1} 迁移程序。`);
      const expectedVersion = version + 1;
      current = step(current);
      if (!current || current.version !== expectedVersion) {
        throw new Error('工作区迁移未按顺序推进，已停止写入。');
      }
      version = expectedVersion;
    }
    return { state: current, fromVersion: candidate.version === undefined ? 1 : candidate.version, toVersion: CURRENT_VERSION, changed: JSON.stringify(candidate) !== JSON.stringify(current) };
  }

  const api = Object.freeze({ CURRENT_VERSION, migrations, migrate });
  root.EmbeddedWorkspaceMigrations = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
