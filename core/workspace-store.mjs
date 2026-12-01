/**
 * Browser workspace persistence boundary.
 * Keeps localStorage snapshots, recovery reads and cross-tab stale-write detection
 * out of the application renderer. No business/UI state is stored here.
 */
export function createWorkspaceStore(options = {}) {
  const storageKey = String(options.storageKey || 'embedded-lab-workspace-v1');
  const broadcastName = String(options.broadcastName || `${storageKey}:updates`);
  const root = options.root || (typeof window !== 'undefined' ? window : globalThis);
  const eventTarget = options.eventTarget || root;
  const getStorage = typeof options.getStorage === 'function'
    ? options.getStorage
    : () => options.storage || root.localStorage;
  const isRecoveryMode = typeof options.isRecoveryMode === 'function' ? options.isRecoveryMode : () => false;
  const onStale = typeof options.onStale === 'function' ? options.onStale : () => {};
  const onUpgradeWriteFailure = typeof options.onUpgradeWriteFailure === 'function'
    ? options.onUpgradeWriteFailure : () => {};
  const BroadcastChannelCtor = options.BroadcastChannelCtor || root.BroadcastChannel;
  const tabId = options.tabId || createTabId(root);

  let lastPersistedSerialized = null;
  let lastError = null;
  let stale = false;
  let channel = null;
  let initialized = false;

  function markStale() {
    if (stale) return;
    stale = true;
    onStale();
  }

  function load({ defaultState, normalize } = {}) {
    if (typeof defaultState !== 'function' || typeof normalize !== 'function') {
      throw new TypeError('WorkspaceStore.load requires defaultState and normalize functions.');
    }

    let raw = null;
    try {
      raw = getStorage().getItem(storageKey);
      lastPersistedSerialized = raw;
    } catch (error) {
      return {
        state: defaultState(),
        recovery: {
          active: true,
          raw: null,
          reason: '浏览器拒绝访问 localStorage：' + String(error && error.message || error),
          originalExported: false
        }
      };
    }

    if (raw === null) {
      return { state: defaultState(), recovery: emptyRecovery() };
    }

    try {
      const parsed = JSON.parse(raw);
      if (!isPlainObject(parsed)) throw new Error('存储内容不是 JSON 对象。');
      // Business-schema migration and retired-key cleanup belong to the normalizer,
      // not this storage boundary. Pass the complete parsed snapshot through.
      const normalized = normalize(parsed, true);
      if (JSON.stringify(normalized) !== JSON.stringify(parsed)) {
        try {
          const upgradedSerialized = JSON.stringify(normalized);
          getStorage().setItem(storageKey, upgradedSerialized);
          lastPersistedSerialized = upgradedSerialized;
        } catch (error) {
          lastError = error;
          onUpgradeWriteFailure(error);
        }
      }
      return { state: normalized, recovery: emptyRecovery() };
    } catch (error) {
      return {
        state: defaultState(),
        recovery: {
          active: true,
          raw,
          reason: String(error && error.message || error || '未知数据错误'),
          originalExported: false
        }
      };
    }
  }

  function persistSerialized(serialized, persistOptions = {}) {
    if (typeof serialized !== 'string') throw new TypeError('Serialized workspace must be a string.');
    if (isRecoveryMode() && !persistOptions.allowRecovery) return false;

    let storage;
    try {
      storage = getStorage();
      if (!persistOptions.skipStaleCheck) {
        const current = storage.getItem(storageKey);
        if (current !== lastPersistedSerialized) {
          markStale();
          lastError = null;
          return false;
        }
      }
    } catch (error) {
      lastError = error;
      return false;
    }

    try {
      storage.setItem(storageKey, serialized);
      lastError = null;
    } catch (error) {
      lastError = error;
      return false;
    }

    lastPersistedSerialized = serialized;
    stale = false;
    const message = {
      type: 'workspace-updated',
      sender: tabId,
      updatedAt: Date.now(),
      revision: `${serialized.length}:${Date.now()}`
    };
    try { channel?.postMessage(message); } catch (_) {}
    return true;
  }

  function initializeCrossTabCoordination() {
    if (initialized) return Boolean(channel);
    initialized = true;
    if (typeof BroadcastChannelCtor === 'function') {
      try {
        channel = new BroadcastChannelCtor(broadcastName);
        channel.addEventListener('message', event => {
          const data = event && event.data;
          if (data && data.type === 'workspace-updated' && data.sender !== tabId) markStale();
        });
      } catch (_) {
        channel = null;
      }
    }
    eventTarget?.addEventListener?.('storage', event => {
      if (event && event.key === storageKey && event.newValue !== lastPersistedSerialized) markStale();
    });
    eventTarget?.addEventListener?.('beforeunload', () => close());
    return Boolean(channel);
  }

  function close() {
    try { channel?.close(); } catch (_) {}
    channel = null;
  }

  return Object.freeze({
    load,
    persistSerialized,
    initializeCrossTabCoordination,
    close,
    isStale: () => stale,
    getLastError: () => lastError,
    getLastPersistedSerialized: () => lastPersistedSerialized,
    getTabId: () => tabId
  });
}

function emptyRecovery() {
  return { active: false, raw: null, reason: '', originalExported: false };
}

function isPlainObject(value) {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function createTabId(root) {
  try {
    if (root.crypto && typeof root.crypto.randomUUID === 'function') return root.crypto.randomUUID();
  } catch (_) {}
  return 'tab-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}
