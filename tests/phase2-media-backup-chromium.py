from pathlib import Path
import base64
import json
import zipfile
import struct
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]

def make_application_compatible_zip(path, entries):
    with zipfile.ZipFile(path, 'w', compression=zipfile.ZIP_STORED) as archive:
        for name, data in entries:
            archive.writestr(name, data)
    # The application ZIP reader requires the UTF-8 flag even when every test
    # archive filename is ASCII. Python omits it for ASCII-only names.
    raw = bytearray(path.read_bytes())
    with zipfile.ZipFile(path, 'r') as archive:
        for info in archive.infolist():
            offset = info.header_offset
            assert raw[offset:offset + 4] == b'PK\x03\x04'
            flags = struct.unpack_from('<H', raw, offset + 6)[0]
            struct.pack_into('<H', raw, offset + 6, flags | 0x0800)
        cursor = archive.start_dir
        for _ in archive.infolist():
            assert raw[cursor:cursor + 4] == b'PK\x01\x02'
            flags = struct.unpack_from('<H', raw, cursor + 8)[0]
            struct.pack_into('<H', raw, cursor + 8, flags | 0x0800)
            name_length, extra_length, comment_length = struct.unpack_from('<HHH', raw, cursor + 28)
            cursor += 46 + name_length + extra_length + comment_length
    path.write_bytes(raw)

html = (ROOT / 'index.html').read_text(encoding='utf-8')
html = html.replace('<link rel="stylesheet" href="./styles.css" />', '')
for src in ['./workspace-schema.js?v=21.2.10', './media-store.js?v=21.2.10', './backup-archive.js?v=21.2.10', './app.js?v=21.2.10', './sync-config.js?v=21.2.10', 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0', './sync-client.js?v=21.2.10']:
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
        openCursor: () => {{ const request = {{ result: null }}; setTimeout(() => request.onsuccess?.({{ target: request }}), 0); return request; }},
        index: name => {{
          const definition = uniqueIndexes.get(name);
          if (!definition) throw new Error('Missing media index: ' + name);
          const assertValidKey = key => {{
            if (key === undefined || key === null || typeof key === 'boolean') {{
              throw new DOMException('The parameter is not a valid key.', 'DataError');
            }}
          }};
          return {{
            get: key => {{ assertValidKey(key); return makeRequest(currentTx, () => Array.from(database.values()).find(record => record[definition.keyPath] === key)); }},
            getAll: key => {{ if (key !== undefined) assertValidKey(key); return makeRequest(currentTx, () => Array.from(database.values()).filter(record => key === undefined || record[definition.keyPath] === key)); }}
          }};
        }},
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
      const link = new DOMParser().parseFromString(state.notes[0].content, 'text/html').querySelector('a.rich-attachment');
      return { ref, refs: refs.map(entry => entry.reference), text: await blob.text(), href: link?.getAttribute('href'), dataMediaRef: link?.getAttribute('data-media-ref') };
    }""", payload_b64)
    assert import_result['text'] == legacy_text, import_result
    assert import_result['href'] == import_result['ref'] == import_result['dataMediaRef'], import_result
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
      const link = new DOMParser().parseFromString(state.notes[0].content, 'text/html').querySelector('a.rich-attachment');
      return { ref, refs: refs.map(entry => entry.reference), text: await blob.text(), href: link?.getAttribute('href'), dataMediaRef: link?.getAttribute('data-media-ref') };
    }""", payload_b64)
    assert restored_again['ref'] == modified['oldRef'], restored_again
    assert restored_again['text'] == legacy_text, restored_again
    assert restored_again['href'] == restored_again['ref'] == restored_again['dataMediaRef'], restored_again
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
    page.locator('#modal-root [data-action="close-modal"]').first.click()
    page.locator('#modal-root [role="dialog"]').wait_for(state='detached')

    # A full backup counts unique media objects actually embedded in knowledge
    # card content. Stable-looking URLs in record prose or plain note text are
    # not attachments and must not inflate the ZIP manifest or keep orphans alive.
    semantic_fixture = page.evaluate(r"""async () => {
      const imageRef = await window.EmbeddedMediaStore.put(new Blob(['image bytes'], { type: 'image/png' }), { name: 'real-image.png', mime: 'image/png' });
      const fileRef = await window.EmbeddedMediaStore.put(new Blob(['file bytes'], { type: 'application/pdf' }), { name: 'real-file.pdf', mime: 'application/pdf' });
      const decoyRef = await window.EmbeddedMediaStore.put(new Blob(['decoy bytes'], { type: 'text/plain' }), { name: 'decoy.txt', mime: 'text/plain' });
      const decoyId = window.EmbeddedMediaStore.parseReference(decoyRef);
      window.__mediaDatabase.get(decoyId).lastReferencedAt = Date.now() - 120000;
      const state = window.EmbeddedLearningApp.getState();
      state.records = [{ id: 'plain-record', title: '普通文本', date: '2026-12-08', minutes: 10, domain: '学习', category: '测试', content: `普通记录文本 ${decoyRef}`, next: '' }];
      state.resources = [{ id: 'plain-resource', title: '普通说明', url: 'https://example.test/', category: '测试', tag: '', desc: `资源说明 ${decoyRef}` }];
      state.notes = [{ id: 'semantic-note', title: '两个实际附件', category: '测试', content: `<p><img src="${imageRef}" alt="图片"></p><p><a class="rich-attachment" href="${fileRef}" download="real-file.pdf">真实文件</a></p><p>普通正文只包含文本引用 ${decoyRef}</p>` }];
      window.EmbeddedLearningApp.applyRemoteState(state, { preserveUndo: true });
      const released = await window.EmbeddedLearningApp.cleanupLocalMediaReferences([decoyRef]);
      const remaining = await window.EmbeddedMediaStore.list();
      return { imageRef, fileRef, decoyRef, released, remaining: remaining.map(item => item.reference).sort() };
    }""" )
    assert semantic_fixture['released'] == 1, semantic_fixture
    assert semantic_fixture['decoyRef'] not in semantic_fixture['remaining'], semantic_fixture
    assert set([semantic_fixture['imageRef'], semantic_fixture['fileRef']]).issubset(set(semantic_fixture['remaining'])), semantic_fixture

    page.locator('.nav-item[data-action="navigate"][data-page="settings"]').click()
    with page.expect_download(timeout=15000) as semantic_download_info:
        page.locator('[data-action="export-package"]').click()
    semantic_download = semantic_download_info.value
    semantic_archive_path = Path('/tmp') / semantic_download.suggested_filename
    semantic_download.save_as(str(semantic_archive_path))
    with zipfile.ZipFile(semantic_archive_path, 'r') as zf:
        semantic_manifest = json.loads(zf.read('manifest.json').decode('utf-8'))
        assert semantic_manifest['exporterVersion'] == '21.2.10', semantic_manifest
        assert len(semantic_manifest['media']) == 2, semantic_manifest['media']
        assert sorted(entry['reference'] for entry in semantic_manifest['media']) == sorted([semantic_fixture['imageRef'], semantic_fixture['fileRef']])
        assert len(zf.namelist()) == 3, zf.namelist()

    # V21.2.2 and earlier may have packaged a media-looking URL copied into
    # ordinary text. Import must validate the bytes but skip that unreferenced
    # manifest entry instead of creating a third IndexedDB object.
    false_reference = 'indexeddb-media://aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
    legacy_archive_path = Path('/tmp') / 'phase2-legacy-false-positive.zip'
    with zipfile.ZipFile(semantic_archive_path, 'r') as source_zip:
        old_files = {name: source_zip.read(name) for name in source_zip.namelist()}
    legacy_manifest = json.loads(old_files['manifest.json'].decode('utf-8'))
    legacy_manifest.pop('exporterVersion', None)
    legacy_manifest['media'].append({
        'reference': false_reference,
        'archivePath': 'media/000003.txt',
        'name': 'stale-text-reference.txt',
        'type': 'text/plain',
        'size': len(b'not a real attachment'),
    })
    make_application_compatible_zip(legacy_archive_path, [
        ('manifest.json', json.dumps(legacy_manifest, ensure_ascii=False).encode('utf-8')),
        *[(name, data) for name, data in old_files.items() if name != 'manifest.json'],
        ('media/000003.txt', b'not a real attachment'),
    ])
    legacy_payload_b64 = base64.b64encode(legacy_archive_path.read_bytes()).decode()
    legacy_import = page.evaluate(r"""async b64 => {
      const raw = atob(b64); const bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      const file = new File([bytes], 'legacy-v21.2.2.zip', { type: 'application/zip' });
      try { await importBackupPackage(file); return { ok: true, refs: (await window.EmbeddedMediaStore.list()).map(item => item.reference) }; }
      catch (error) { return { ok: false, error: String(error) }; }
    }""", legacy_payload_b64)
    assert legacy_import['ok'], legacy_import
    assert false_reference not in legacy_import['refs'], legacy_import
    assert len(legacy_import['refs']) >= 2, legacy_import

    # The same unreferenced entry is corruption in a current strict manifest;
    # it must be rejected before staging or committing any attachment.
    strict_manifest = dict(legacy_manifest)
    strict_manifest['exporterVersion'] = '21.2.10'
    strict_archive_path = Path('/tmp') / 'phase2-strict-unreferenced.zip'
    make_application_compatible_zip(strict_archive_path, [
        ('manifest.json', json.dumps(strict_manifest, ensure_ascii=False).encode('utf-8')),
        *[(name, data) for name, data in old_files.items() if name != 'manifest.json'],
        ('media/000003.txt', b'not a real attachment'),
    ])
    strict_payload_b64 = base64.b64encode(strict_archive_path.read_bytes()).decode()
    strict_import = page.evaluate(r"""async b64 => {
      const before = JSON.stringify(window.EmbeddedLearningApp.getState());
      const refsBefore = (await window.EmbeddedMediaStore.list()).map(item => item.reference).sort();
      const raw = atob(b64); const bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      const file = new File([bytes], 'strict-invalid.zip', { type: 'application/zip' });
      let error = '';
      try { await importBackupPackage(file); } catch (caught) { error = String(caught); }
      const refsAfter = (await window.EmbeddedMediaStore.list()).map(item => item.reference).sort();
      return { error, sameState: before === JSON.stringify(window.EmbeddedLearningApp.getState()), sameRefs: JSON.stringify(refsBefore) === JSON.stringify(refsAfter) };
    }""", strict_payload_b64)
    assert '未被真实附件节点引用' in strict_import['error'], strict_import
    assert strict_import['sameState'] and strict_import['sameRefs'], strict_import

    assert not page_errors, page_errors
    print('PASS: Chromium verified legacy migration, ZIP export/import, idempotent restore, semantic attachment counting, plain-text decoy exclusion, orphan release and stable-reference remapping.')
    browser.close()
