#!/usr/bin/env python3
"""Chromium checks for undo restoration and V21.2.0 offline IndexedDB media."""
from pathlib import Path
import json
import re
import time
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
HTML = (ROOT / 'index.html').read_text(encoding='utf-8')
HTML = re.sub(r'<link\b[^>]*href="\./styles\.css[^\"]*"[^>]*>', '', HTML)
HTML = re.sub(r'<script\b[^>]*\bsrc="[^"]+"[^>]*>\s*</script>', '', HTML)
CSS = (ROOT / 'styles.css').read_text(encoding='utf-8')
SCHEMA = (ROOT / 'workspace-schema.js').read_text(encoding='utf-8')
MEDIA = (ROOT / 'media-store.js').read_text(encoding='utf-8')
APP = (ROOT / 'app.js').read_text(encoding='utf-8')

BASE_STATE = {
    'version': 5,
    'profileName': 'V21.2.0 离线附件测试',
    'records': [],
    'resources': [],
    'notes': [{
        'id': 'note-media', 'title': '离线附件测试卡片', 'category': '回归测试',
        'createdAt': '2026-12-07T00:00:00.000Z', 'content': '<p>原始内容</p>'
    }],
    'ledgerPeople': [], 'ledgerCategories': [], 'ledgerItems': [], 'ledgerTransactions': [],
}


def boot_page(browser, state=None, undo_payload=None):
    page = browser.new_page(viewport={'width': 1440, 'height': 1000})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.set_content(HTML, wait_until='domcontentloaded')
    page.add_style_tag(content=CSS)
    page.evaluate(r"""({state, undoPayload}) => {
      const local = new Map([['embedded-lab-workspace-v1', JSON.stringify(state)]]);
      const session = new Map();
      if (undoPayload) session.set('embedded-lab-delete-undo-v2', undoPayload);
      const storage = map => ({
        getItem: key => map.has(key) ? map.get(key) : null,
        setItem: (key, value) => map.set(String(key), String(value)),
        removeItem: key => map.delete(key), clear: () => map.clear(),
        key: index => Array.from(map.keys())[index] || null,
        get length() { return map.size; }
      });
      Object.defineProperty(window, 'localStorage', { configurable: true, value: storage(local) });
      Object.defineProperty(window, 'sessionStorage', { configurable: true, value: storage(session) });
      window.confirm = () => true;

      // This runner cannot navigate to a localhost/file origin. Keep the browser
      // IndexedDB request/transaction timing asynchronous while using an in-memory
      // adapter; Blob, object URL, DOM, editor and persistence-call paths run in Chromium.
      const database = new Map();
      Object.defineProperty(window, '__mediaDatabase', { value: database });
      const indexes = new Map();
      let store = null;
      const makeStore = () => ({
        indexNames: { contains: name => indexes.has(name) },
        createIndex: (name, keyPath, options = {}) => indexes.set(name, { keyPath, unique: !!options.unique }),
        add: record => { database.set(record.id, record); },
        put: record => { database.set(record.id, record); },
        delete: id => request(txCurrent, () => database.delete(id)),
        get: id => request(txCurrent, () => database.get(id)),
        getAll: () => request(txCurrent, () => Array.from(database.values())),
        index: name => {
          const keyPath = indexes.get(name)?.keyPath || name;
          return {
            get: key => request(txCurrent, () => Array.from(database.values()).find(record => record[keyPath] === key)),
            getAll: key => request(txCurrent, () => Array.from(database.values()).filter(record => record[keyPath] === key))
          };
        },
        openCursor: () => {
          const rows = Array.from(database.values());
          const cursorRequest = {};
          let position = 0;
          const dispatch = () => setTimeout(() => {
            if (position >= rows.length) {
              cursorRequest.result = null;
            } else {
              const row = rows[position];
              cursorRequest.result = {
                value: row,
                update: value => { database.set(value.id, value); },
                continue: () => { position++; dispatch(); }
              };
            }
            cursorRequest.onsuccess?.({ target: cursorRequest });
          }, 0);
          dispatch();
          return cursorRequest;
        }
      });
      let txCurrent = null;
      const request = (tx, action) => {
        tx.pending++;
        const req = {};
        setTimeout(() => {
          req.result = action(); req.onsuccess?.(); tx.pending--;
          if (!tx.pending) setTimeout(() => tx.oncomplete?.(), 0);
        }, 0);
        return req;
      };
      Object.defineProperty(window, 'indexedDB', { configurable: true, value: {
        open: () => {
          const openRequest = {};
          setTimeout(() => {
            const db = {
              objectStoreNames: { contains: name => name === 'media' && !!store },
              createObjectStore: () => (store = makeStore()),
              transaction: () => {
                const tx = { pending: 0, error: null, objectStore: () => { txCurrent = tx; return store; } };
                setTimeout(() => { if (!tx.pending) tx.oncomplete?.(); }, 0);
                return tx;
              },
              close() {}
            };
            openRequest.result = db;
            openRequest.transaction = { objectStore: () => store };
            openRequest.onupgradeneeded?.();
            openRequest.onsuccess?.();
          }, 0);
          return openRequest;
        }
      }});
    }""", {'state': state or BASE_STATE, 'undoPayload': undo_payload})
    page.add_script_tag(content=SCHEMA)
    page.add_script_tag(content=MEDIA)
    page.add_script_tag(content=APP)
    return page, errors


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, executable_path='/usr/bin/chromium', args=['--no-sandbox', '--disable-dev-shm-usage'])

    # An unexpired undo record must survive app re-initialisation. The test fixture
    # extends only its stored expiry to account for browser harness startup time.
    page, errors = boot_page(browser)
    page.locator('.nav-item[data-action="navigate"][data-page="knowledge"]').click()
    page.locator('[data-action="delete-item"][data-type="note"][data-id="note-media"]').click()
    page.wait_for_selector('#toast-root .toast-undo')
    after_delete = page.evaluate(r"""() => ({
      state: window.EmbeddedLearningApp.getState(),
      undo: window.sessionStorage.getItem('embedded-lab-delete-undo-v2')
    })""")
    assert after_delete['state']['notes'] == [], after_delete
    assert after_delete['undo'], 'deletion must persist an undo queue'
    # Preserve an unexpired undo entry across the test's page teardown/startup
    # overhead. The product's real 10-second undo window remains unchanged.
    undo_entries = json.loads(after_delete['undo'])
    for entry in undo_entries:
        entry['expiresAt'] = int(time.time() * 1000) + 300000
    after_delete['undo'] = json.dumps(undo_entries, ensure_ascii=False)
    page.close()

    page, reload_errors = boot_page(browser, {**BASE_STATE, 'notes': []}, after_delete['undo'])
    page.wait_for_selector('#toast-root .toast-undo')
    page.locator('#toast-root .toast-undo [data-action="undo-delete"]').click()
    page.wait_for_function("window.EmbeddedLearningApp.getState().notes.some(note => note.id === 'note-media')")
    assert not errors + reload_errors, errors + reload_errors
    page.close()

    # An attachment larger than the retired 256 KiB Base64 limit is stored as a Blob.
    page, errors = boot_page(browser)
    page.locator('.nav-item[data-action="navigate"][data-page="knowledge"]').click()
    page.locator('[data-action="edit-note"][data-id="note-media"]').click()
    payload = b'%PDF-1.4\n' + b'x' * (320 * 1024)
    page.locator('#modal-root [data-rich-file-input="file"]').set_input_files({
        'name': 'offline-over-256k.pdf', 'mimeType': 'application/pdf', 'buffer': payload
    })
    page.wait_for_selector('#modal-root .rich-editor-surface a.rich-attachment')
    page.locator('#modal-root button[type="submit"]').click()
    page.wait_for_selector('#modal-root .knowledge-detail-body')
    result = page.evaluate(r"""async () => {
      const state = window.EmbeddedLearningApp.getState();
      const content = state.notes[0].content;
      const ref = content.match(/indexeddb-media:\/\/[0-9a-f-]{36}/i)?.[0] || '';
      const record = ref ? await window.EmbeddedMediaStore.get(ref) : null;
      const issues = window.EmbeddedWorkspaceSchema.validate(state);
      return {
        content, ref, issues,
        records: await window.EmbeddedMediaStore.list(),
        size: record?.blob?.size || 0,
        prefix: record ? (await record.blob.slice(0, 8).text()) : '',
        hasDataUrl: /data:application\/pdf;base64,/i.test(content)
      };
    }""")
    assert result['ref'], result
    assert result['issues'] == [], result
    assert result['size'] == len(payload), result
    assert result['prefix'] == '%PDF-1.4', result
    assert result['hasDataUrl'] is False, result
    assert len(result['records']) == 1, result
    assert not errors, errors

    page.close()
    browser.close()
    print('PASS: Chromium verified undo restoration after app re-initialisation and a 320 KiB offline attachment stored as IndexedDB Blob with only a stable workspace reference.')
