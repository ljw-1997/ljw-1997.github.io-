from pathlib import Path
import re
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
USER = '11111111-1111-4111-8111-111111111111'
LOCAL_REF = 'zhixing-media://local-attachment-0001'
REMOTE_REF = 'supabase-storage://knowledge-media/' + USER + '/promoted-image.png'
NOTE_ID = 'note-cross-device'

html = (ROOT / 'index.html').read_text(encoding='utf-8')
html = re.sub(r'<script\b[^>]*>.*?</script>', '', html, flags=re.I | re.S)
html = re.sub(r'<link rel="stylesheet" href="[^"]+"\s*/?>', '', html, flags=re.I)

STORAGE_STUB = r"""
const local = new Map(); const session = new Map();
Object.defineProperty(window, 'localStorage', { configurable: true, value: { getItem: key => local.has(key) ? local.get(key) : null, setItem: (key, value) => local.set(key, String(value)), removeItem: key => local.delete(key), clear: () => local.clear() } });
Object.defineProperty(window, 'sessionStorage', { configurable: true, value: { getItem: key => session.has(key) ? session.get(key) : null, setItem: (key, value) => session.set(key, String(value)), removeItem: key => session.delete(key), clear: () => session.clear() } });
"""

STORE_STUB = r"""
window.__mediaRows = new Map();
window.__recoveryRows = new Map();
window.ZhixingMediaStore = {
  put: async (blob, metadata = {}) => { const id = metadata.id || 'local-attachment-0001'; const row = { id, blob, name: metadata.name || 'attachment', mime: metadata.mime || blob.type, size: blob.size, remoteRef: metadata.remoteRef || '' }; window.__mediaRows.set(id, row); return { id, reference: 'zhixing-media://' + id, record: row }; },
  getByReference: async reference => { const prefix = 'zhixing-media://'; if (reference.startsWith(prefix)) return window.__mediaRows.get(reference.slice(prefix.length)) || null; for (const row of window.__mediaRows.values()) if (row.remoteRef === reference) return row; return null; },
  setRemoteReference: async (id, remoteRef) => { const row = window.__mediaRows.get(id); if (!row) throw new Error('missing'); row.remoteRef = remoteRef; return row; },
  setRecoveryPayload: async (id, payload) => { window.__recoveryRows.set(id, { id, payload }); },
  listRecoveryPayloads: async () => [...window.__recoveryRows.values()],
  removeRecoveryPayload: async id => window.__recoveryRows.delete(id),
  remove: async id => window.__mediaRows.delete(id),
  removeByReference: async reference => { const id = reference.replace('zhixing-media://', ''); return window.__mediaRows.delete(id); },
  list: async () => [...window.__mediaRows.values()],
  stats: async () => ({ count: window.__mediaRows.size, bytes: [...window.__mediaRows.values()].reduce((n, row) => n + row.size, 0) }),
  prune: async (localIds = [], remoteRefs = []) => { const keep = new Set(localIds); for (const entry of window.__recoveryRows.values()) for (const ref of (entry.payload.localReferences || [])) keep.add(ref.replace('zhixing-media://', '')); let deleted = 0; for (const id of [...window.__mediaRows.keys()]) if (!keep.has(id) && ![...window.__mediaRows.values()].some(row => row.id === id && remoteRefs.includes(row.remoteRef))) { window.__mediaRows.delete(id); deleted++; } return { deleted, bytes: 0 }; },
  idFromReference: reference => reference.startsWith('zhixing-media://') ? reference.slice('zhixing-media://'.length) : '',
  localRef: id => 'zhixing-media://' + id
};
"""

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, executable_path='/usr/bin/chromium', args=['--no-sandbox', '--disable-dev-shm-usage'])

    # Device A starts with a local-only IndexedDB attachment and an authenticated account.
    device_a = browser.new_page(viewport={'width': 1440, 'height': 1000})
    errors_a = []
    device_a.on('pageerror', lambda error: errors_a.append(str(error)))
    device_a.set_content(html, wait_until='domcontentloaded')
    device_a.evaluate(STORAGE_STUB + STORE_STUB)
    state = {
        'version': 4, 'profileName': '跨设备恢复测试', 'records': [], 'resources': [], 'resourceFilter': '全部',
        'notes': [{
            'id': NOTE_ID, 'title': '跨设备附件恢复', 'category': '测试',
            'createdAt': '2026-12-04T00:00:00.000Z', 'updatedAt': '2026-12-04T00:00:00.000Z',
            'content': '<p>保留文本 <img src="' + LOCAL_REF + '" alt="测试图片"></p>'
        }]
    }
    device_a.evaluate("""state => {
      localStorage.setItem('embedded-lab-workspace-v1', JSON.stringify(state));
      window.__sharedQueue = null;
      window.EmbeddedSync = {
        getStatus: () => ({ mode: 'linked', user: { id: '11111111-1111-4111-8111-111111111111' }, hasLocalChanges: false }),
        onLocalSave() {},
        promoteLocalMediaForRecovery: async references => ({
          promoted: references.map(sourceReference => ({ sourceReference, reference: 'supabase-storage://knowledge-media/11111111-1111-4111-8111-111111111111/promoted-image.png' })),
          failed: []
        }),
        cleanupRemovedMedia: async (references, options) => {
          window.__sharedQueue = {
            references,
            restoreGroupId: options.restoreGroupId,
            restorePayload: { ...options.restorePayload, groupPaths: references.map(reference => reference.split('/').slice(-2).join('/')) }
          };
          return { scheduledObjects: references.length, durableObjects: references.length };
        }
      };
    }""", state)
    device_a.add_script_tag(content=(ROOT / 'workspace-schema.js').read_text(encoding='utf-8'))
    device_a.evaluate("""async () => {
      await window.ZhixingMediaStore.put(new Blob(['cross-device-image-bytes'], { type: 'image/png' }), { id: 'local-attachment-0001', name: 'cross-device.png', mime: 'image/png' });
    }""")
    device_a.add_script_tag(content=(ROOT / 'app.js').read_text(encoding='utf-8'))

    device_a.locator('.nav-item[data-action="navigate"][data-page="knowledge"]').click()
    device_a.locator('[data-action="edit-note"][data-id="' + NOTE_ID + '"]').click()
    editor = device_a.locator('#modal-root [data-rich-editor]')
    assert editor.count() == 1
    editor.locator('img').evaluate('(node) => node.remove()')
    device_a.locator('#modal-root button[type="submit"]').click()
    device_a.wait_for_function('window.__sharedQueue !== null')

    shared = device_a.evaluate('window.__sharedQueue')
    assert shared['references'] == [REMOTE_REF], shared
    assert shared['restorePayload']['mode'] == 'replace-note-content', shared
    assert LOCAL_REF not in shared['restorePayload']['beforeContent'], shared
    assert REMOTE_REF in shared['restorePayload']['beforeContent'], shared
    assert shared['restorePayload']['carrierId'] == NOTE_ID, shared
    assert shared['restorePayload']['restoreFragments'][0]['reference'] == REMOTE_REF, shared
    device_a.wait_for_function("async () => (await window.ZhixingMediaStore.getByReference('" + LOCAL_REF + "')) === null")
    deleted_state = device_a.evaluate("() => JSON.parse(localStorage.getItem('embedded-lab-workspace-v1'))")
    assert LOCAL_REF not in str(deleted_state)
    assert not errors_a, errors_a

    # Device B has a separate browser storage context: no local media and no local GC queue.
    device_b = browser.new_page(viewport={'width': 390, 'height': 844})
    errors_b = []
    device_b.on('pageerror', lambda error: errors_b.append(str(error)))
    device_b.set_content(html, wait_until='domcontentloaded')
    device_b.evaluate(STORAGE_STUB + STORE_STUB)
    device_b.evaluate("""state => {
      localStorage.setItem('embedded-lab-workspace-v1', JSON.stringify(state));
      window.EmbeddedSync = {
        getStatus: () => ({ mode: 'linked', user: { id: '11111111-1111-4111-8111-111111111111' }, hasLocalChanges: false }),
        onLocalSave() {},
        syncNow: async () => {},
        restoreQueuedMedia: async (paths, commitRestore, restoreInfo) => {
          const result = await commitRestore({ items: [{ restorePayload: restoreInfo.restorePayload }] });
          return { restoredObjects: paths.length, dequeuedObjects: paths.length, durable: true, restorePosition: result.restorePosition || 'original' };
        }
      };
    }""", deleted_state)
    device_b.add_script_tag(content=(ROOT / 'workspace-schema.js').read_text(encoding='utf-8'))
    device_b.add_script_tag(content=(ROOT / 'app.js').read_text(encoding='utf-8'))
    assert device_b.evaluate("typeof window.restoreStorageQueueGroup === 'function'"), 'restore handler should be available to a second endpoint'
    result = device_b.evaluate("""async ({ restoreGroupId, restorePayload }) => window.restoreStorageQueueGroup({
      path: restorePayload.groupPaths[0], status: 'scheduled', restoreGroupId, restorePayload
    })""", {'restoreGroupId': shared['restoreGroupId'], 'restorePayload': shared['restorePayload']})
    restored = device_b.evaluate("() => window.EmbeddedLearningApp.getState().notes.find(note => note.id === '" + NOTE_ID + "').content")
    assert result['restorePosition'] == 'original', result
    assert REMOTE_REF in restored, restored
    assert LOCAL_REF not in restored, restored
    assert not errors_b, errors_b

    print('PASS: Chromium verified device A promotes a local-only Blob to shared Storage metadata, then device B restores it without the original local media Blob or local GC queue.')
    browser.close()
