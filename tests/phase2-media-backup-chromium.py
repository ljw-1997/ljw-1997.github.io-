from pathlib import Path
import base64
import json
import zipfile
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
html = (ROOT / 'index.html').read_text(encoding='utf-8')
html = html.replace('<link rel="stylesheet" href="./styles.css" />', '')
for src in ['./workspace-schema.js?v=21.2.2', './media-store.js?v=21.2.2', './backup-archive.js?v=21.2.2', './app.js?v=21.2.2', './sync-config.js?v=21.2.2', 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0', './sync-client.js?v=21.2.2']:
    html = html.replace(f'<script src="{src}"></script>', '')

legacy_text = '知行台 V21.1.1 旧版附件迁移测试'
legacy_data_url = 'data:text/plain;base64,' + base64.b64encode(legacy_text.encode()).decode()
workspace = {
    'version': 5,
    'profileName': '第二阶段浏览器测试',
    'records': [],
    'resources': [],
    'notes': [{
        'id': 'phase2-legacy-note',
        'title': '旧版附件迁移测试卡片',
        'category': '自动化测试',
        'createdAt': '2026-12-07T00:00:00.000Z',
        'content': f'<p>迁移正文 <a class="rich-attachment" href="{legacy_data_url}" download="legacy-note.txt">旧版文本附件</a></p>'
    }],
    'ledgerPeople': [],
    'ledgerCategories': [],
    'ledgerItems': [],
    'ledgerTransactions': [],
}

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, executable_path='/usr/bin/chromium', args=['--no-sandbox', '--disable-dev-shm-usage'])
    page = browser.new_page(viewport={'width': 1440, 'height': 1000}, accept_downloads=True)
    page_errors = []
    page.on('pageerror', lambda error: page_errors.append(str(error)))
    page.set_content(html, wait_until='domcontentloaded')
    page.add_style_tag(path=str(ROOT / 'styles.css'))
    seed_json = json.dumps(json.dumps(workspace, ensure_ascii=False))
    page.evaluate(f"""() => {{
      const local = new Map([['embedded-lab-workspace-v1', {seed_json}]]);
      const session = new Map();
      const storage = map => ({{
        getItem: key => map.has(key) ? map.get(key) : null,
        setItem: (key, value) => map.set(String(key), String(value)),
        removeItem: key => map.delete(key), clear: () => map.clear(),
        key: index => Array.from(map.keys())[index] || null,
        get length() {{ return map.size; }}
      }});
      Object.defineProperty(window, 'localStorage', {{ configurable: true, value: storage(local) }});
      Object.defineProperty(window, 'sessionStorage', {{ configurable: true, value: storage(session) }});
      window.confirm = () => true;

      // The browser runner blocks navigation to local/http origins, so this page
      // uses an asynchronous IndexedDB API-compatible in-memory adapter. Blob,
      // object URL, DOM rendering and archive flows still run in Chromium.
      const database = new Map();
      window.__mediaDatabase = database;
      const uniqueIndexes = new Map();
      let objectStore = null;
      const makeRequest = (tx, action) => {{
        tx.pending++;
        const request = {{ result: undefined, error: null }};
        setTimeout(() => {{
          try {{ request.result = action(); request.onsuccess?.(); }}
          catch (error) {{ request.error = error; request.onerror?.(); tx.error = error; tx.onabort?.(); }}
          finally {{ tx.pending--; scheduleComplete(tx); }}
        }}, 0);
        return request;
      }};
      const makeStore = () => ({{
        indexNames: {{ contains: name => uniqueIndexes.has(name) }},
        createIndex: (name, keyPath, options = {{}}) => uniqueIndexes.set(name, {{ keyPath, unique: !!options.unique }}),
        add: record => {{ database.set(record.id, record); }},
        put: record => {{ database.set(record.id, record); }},
        delete: id => makeRequest(currentTx, () => database.delete(id)),
        get: id => makeRequest(currentTx, () => database.get(id)),
        getAll: () => makeRequest(currentTx, () => Array.from(database.values()))
      }});
      let currentTx = null;
      const scheduleComplete = tx => {{
        if (tx.pending || tx.completionScheduled) return;
        tx.completionScheduled = true;
        setTimeout(() => {{
          tx.completionScheduled = false;
          if (!tx.pending) tx.oncomplete?.();
        }}, 0);
      }};
      Object.defineProperty(window, 'indexedDB', {{ configurable: true, value: {{
        open: () => {{
          const request = {{ result: null, transaction: null, error: null }};
          setTimeout(() => {{
            const db = {{
              objectStoreNames: {{ contains: name => name === 'media' && !!objectStore }},
              createObjectStore: () => (objectStore = makeStore()),
              transaction: () => {{
                const tx = {{ error: null, pending: 0, completionScheduled: false, objectStore: () => {{
                  currentTx = tx;
                  return objectStore;
                }}}};
                scheduleComplete(tx);
                return tx;
              }},
              close() {{}}
            }};
            request.result = db;
            request.transaction = {{ objectStore: () => objectStore }};
            request.onupgradeneeded?.();
            setTimeout(() => request.onsuccess?.(), 0);
          }}, 0);
          return request;
        }}
      }}}});
    }}""")

    page.add_script_tag(content=(ROOT / 'workspace-schema.js').read_text(encoding='utf-8'))
    page.add_script_tag(content=(ROOT / 'media-store.js').read_text(encoding='utf-8'))
    page.add_script_tag(content=(ROOT / 'backup-archive.js').read_text(encoding='utf-8'))
    page.add_script_tag(content=(ROOT / 'app.js').read_text(encoding='utf-8'))

    # Startup migration: Data URL is replaced by a stable IndexedDB reference.
    page.wait_for_function("""() => {
      const state = window.EmbeddedLearningApp?.getState();
      return state && state.notes?.[0]?.content?.includes('indexeddb-media://');
    }""", timeout=10000)
    migrated = page.evaluate(r"""async () => {
      const state = window.EmbeddedLearningApp.getState();
      const refs = await window.EmbeddedMediaStore.list();
      const ref = state.notes[0].content.match(/indexeddb-media:\/\/[0-9a-f-]{36}/i)?.[0];
      const record = await window.EmbeddedMediaStore.get(ref);
      return { content: state.notes[0].content, refs, ref, blobText: await record.blob.text(), blobType: record.type };
    }""")
    assert 'data:text/plain' not in migrated['content'], migrated
    assert len(migrated['refs']) == 1, migrated
    assert migrated['blobText'] == legacy_text, migrated
    assert migrated['blobType'] == 'text/plain', migrated

    # Render the migrated attachment in the real Chromium DOM.
    page.locator('.nav-item[data-action="navigate"][data-page="knowledge"]').click()
    page.locator('[data-action="open-note"][data-id="phase2-legacy-note"]').last.click()
    page.locator('#modal-root a.rich-attachment').wait_for()
    page.wait_for_function("""() => {
      const a = document.querySelector('#modal-root a.rich-attachment');
      return a && a.href.startsWith('blob:');
    }""")
    rendered_text = page.evaluate(r"""async () => {
      const a = document.querySelector('#modal-root a.rich-attachment');
      return await (await fetch(a.href)).text();
    }""")
    assert rendered_text == legacy_text, rendered_text
    page.locator('#modal-root [data-action="close-modal"]').first.click()
    page.locator('#modal-root [role="dialog"]').wait_for(state='detached')

    # Export a complete ZIP from the settings UI.
    page.locator('.nav-item[data-action="navigate"][data-page="settings"]').click()
    with page.expect_download(timeout=15000) as download_info:
        page.locator('[data-action="export-package"]').click()
    download = download_info.value
    archive_path = Path('/tmp') / download.suggested_filename
    download.save_as(str(archive_path))
    with zipfile.ZipFile(archive_path, 'r') as zf:
        names = sorted(zf.namelist())
        assert 'manifest.json' in names, names
        assert any(name.startswith('media/') for name in names), names
        manifest = json.loads(zf.read('manifest.json').decode('utf-8'))
        assert len(manifest['media']) == 1, manifest
        media_path = manifest['media'][0]['archivePath']
        assert zf.read(media_path).decode('utf-8') == legacy_text

    # Delete the media entry and verify ZIP import restores the binary and rewrites its ID.
    page.evaluate(r"""async () => {
      const refs = await window.EmbeddedMediaStore.list();
      await window.EmbeddedMediaStore.deleteMany(refs.map(entry => entry.reference));
    }""")
    assert page.evaluate('async () => (await window.EmbeddedMediaStore.list()).length') == 0
    payload_b64 = base64.b64encode(archive_path.read_bytes()).decode()
    import_result = page.evaluate(r"""async b64 => {
      const raw = atob(b64);
      const bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      const file = new File([bytes], 'phase2-full-backup.zip', { type: 'application/zip' });
      await importBackupPackage(file);
      const state = window.EmbeddedLearningApp.getState();
      const refs = await window.EmbeddedMediaStore.list();
      const ref = state.notes[0].content.match(/indexeddb-media:\/\/[0-9a-f-]{36}/i)?.[0];
      const blob = await window.EmbeddedMediaStore.getBlob(ref);
      return { ref, refs: refs.map(entry => entry.reference), text: await blob.text() };
    }""", payload_b64)
    assert import_result['text'] == legacy_text, import_result
    assert import_result['ref'] != migrated['ref'], import_result
    assert import_result['refs'] == [import_result['ref']], import_result

    # Re-importing the same archive must be idempotent: the same canonical
    # IndexedDB ID is reused and physical storage does not grow.
    repeat_import = page.evaluate(r"""async b64 => {
      const raw = atob(b64); const bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      const file = new File([bytes], 'phase2-full-backup-again.zip', { type: 'application/zip' });
      await importBackupPackage(file);
      const state = window.EmbeddedLearningApp.getState();
      const refs = await window.EmbeddedMediaStore.list();
      const ref = state.notes[0].content.match(/indexeddb-media:\/\/[0-9a-f-]{36}/i)?.[0];
      return { ref, refs: refs.map(entry => entry.reference), count: refs.length };
    }""", payload_b64)
    assert repeat_import['ref'] == import_result['ref'], repeat_import
    assert repeat_import['count'] == 1 and repeat_import['refs'] == [import_result['ref']], repeat_import

    # Replace the attachment content, then restore the older backup. The old
    # Blob should be adopted again, and the modified Blob should be reclaimed.
    modified = page.evaluate(r"""async () => {
      const state = window.EmbeddedLearningApp.getState();
      const oldRef = state.notes[0].content.match(/indexeddb-media:\/\/[0-9a-f-]{36}/i)?.[0];
      const newRef = await window.EmbeddedMediaStore.put(new Blob(['modified attachment'], { type: 'text/plain' }), { name: 'modified.txt' });
      const id = window.EmbeddedMediaStore.parseReference(newRef);
      window.__mediaDatabase.get(id).lastReferencedAt = Date.now() - 120000;
      state.notes[0].content = state.notes[0].content.replace(oldRef, newRef);
      window.EmbeddedLearningApp.applyRemoteState(state, { preserveUndo: true });
      return { oldRef, newRef };
    }""")
    assert modified['oldRef'] != modified['newRef'], modified
    restored_again = page.evaluate(r"""async b64 => {
      const raw = atob(b64); const bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      const file = new File([bytes], 'phase2-old-backup.zip', { type: 'application/zip' });
      await importBackupPackage(file);
      const state = window.EmbeddedLearningApp.getState();
      const refs = await window.EmbeddedMediaStore.list();
      const ref = state.notes[0].content.match(/indexeddb-media:\/\/[0-9a-f-]{36}/i)?.[0];
      const blob = await window.EmbeddedMediaStore.getBlob(ref);
      return { ref, refs: refs.map(entry => entry.reference), text: await blob.text() };
    }""", payload_b64)
    assert restored_again['ref'] == modified['oldRef'], restored_again
    assert restored_again['text'] == legacy_text, restored_again
    assert restored_again['refs'] == [modified['oldRef']], restored_again

    # Verify that the restored reference also resolves in the live UI.
    page.locator('.nav-item[data-action="navigate"][data-page="knowledge"]').click()
    page.locator('[data-action="open-note"][data-id="phase2-legacy-note"]').last.click()
    page.wait_for_function("""() => {
      const a = document.querySelector('#modal-root a.rich-attachment');
      return a && a.href.startsWith('blob:');
    }""")
    after_import_text = page.evaluate(r"""async () => {
      const a = document.querySelector('#modal-root a.rich-attachment');
      return await (await fetch(a.href)).text();
    }""")
    assert after_import_text == legacy_text

    assert not page_errors, page_errors
    print('PASS: Chromium verified legacy migration, ZIP export/import, same-backup idempotency, modified-attachment rollback to an older backup, orphan reclamation, Blob rendering, and stable-reference remapping.')
    browser.close()
