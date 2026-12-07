"""Chromium end-to-end regression for idempotent ZIP restore and local media GC."""
from pathlib import Path
import base64
import json
import tempfile
import io
import zipfile
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
html = (ROOT / 'index.html').read_text(encoding='utf-8')
html = html.replace('<link rel="stylesheet" href="./styles.css?v=21.2.1" />', '')
for src in [
    './workspace-schema.js?v=21.2.1', './media-store.js?v=21.2.1',
    './backup-archive.js?v=21.2.1', './app.js?v=21.2.1',
    './sync-config.js?v=21.2.1',
    'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0',
    './sync-client.js?v=21.2.1'
]:
    html = html.replace(f'<script src="{src}"></script>', '')

ID_A = '11111111-1111-4111-8111-111111111111'
ID_B = '22222222-2222-4222-8222-222222222222'
REF_A = 'indexeddb-media://' + ID_A
REF_B = 'indexeddb-media://' + ID_B


def workspace(content, note_id='note-1', title='测试卡片'):
    return {
        'version': 5,
        'profileName': 'V21.2.1 ZIP 生命周期回归',
        'records': [], 'resources': [],
        'notes': [{
            'id': note_id, 'title': title, 'category': '测试',
            'createdAt': '2026-12-07T00:00:00.000Z', 'content': content
        }],
        'ledgerPeople': [], 'ledgerCategories': [], 'ledgerItems': [], 'ledgerTransactions': []
    }


def start_page(browser, state, media_records):
    page = browser.new_page(viewport={'width': 1440, 'height': 1000}, accept_downloads=True)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.set_content(html, wait_until='domcontentloaded')
    page.add_style_tag(path=str(ROOT / 'styles.css'))
    state_json = json.dumps(json.dumps(state, ensure_ascii=False))
    records_json = json.dumps([
        {'id': record['id'], 'name': record['name'], 'type': record['type'],
         'size': len(record['text'].encode()), 'createdAt': 1}
        for record in media_records
    ], ensure_ascii=False)
    payload_json = json.dumps([
        {'id': record['id'], 'name': record['name'], 'type': record['type'], 'text': record['text']}
        for record in media_records
    ], ensure_ascii=False)
    page.evaluate(f"""() => {{
      const local = new Map([['embedded-lab-workspace-v1', {state_json}]]);
      const session = new Map();
      const storage = map => ({{
        getItem: key => map.has(key) ? map.get(key) : null,
        setItem: (key, value) => map.set(String(key), String(value)),
        removeItem: key => map.delete(String(key)), clear: () => map.clear(),
        key: index => Array.from(map.keys())[index] || null,
        get length() {{ return map.size; }}
      }});
      Object.defineProperty(window, 'localStorage', {{ configurable: true, value: storage(local) }});
      Object.defineProperty(window, 'sessionStorage', {{ configurable: true, value: storage(session) }});
      window.__localStorageMap = local;
      window.confirm = () => true;
      const database = new Map();
      for (const entry of {payload_json}) {{
        const blob = new Blob([entry.text], {{type: entry.type}});
        database.set(entry.id, {{ id: entry.id, blob, name: entry.name, type: entry.type, size: blob.size, createdAt: 1 }});
      }}
      window.__mediaDatabase = database;
      Object.defineProperty(window, 'indexedDB', {{ configurable: true, value: {{
        open: () => {{
          const request = {{ result: null, error: null }};
          setTimeout(() => {{
            const db = {{
              objectStoreNames: {{ contains: name => name === 'media' }},
              createObjectStore: () => ({{ createIndex() {{}} }}),
              transaction: () => {{
                let pending = 0, scheduled = false;
                const tx = {{ error: null, objectStore: () => ({{
                  put: record => database.set(record.id, record),
                  add: record => database.set(record.id, record),
                  delete: id => database.delete(id),
                  get: id => {{
                    pending++;
                    const req = {{}};
                    setTimeout(() => {{ req.result = database.get(id); req.onsuccess?.(); pending--; schedule(); }}, 0);
                    return req;
                  }},
                  getAll: () => {{
                    pending++;
                    const req = {{}};
                    setTimeout(() => {{ req.result = Array.from(database.values()); req.onsuccess?.(); pending--; schedule(); }}, 0);
                    return req;
                  }}
                }}) }};
                const schedule = () => {{
                  if (pending || scheduled) return;
                  scheduled = true;
                  setTimeout(() => {{ scheduled = false; if (!pending) tx.oncomplete?.(); else schedule(); }}, 0);
                }};
                setTimeout(schedule, 0);
                return tx;
              }},
              close() {{}}
            }};
            request.result = db;
            request.onupgradeneeded?.();
            setTimeout(() => request.onsuccess?.(), 0);
          }}, 0);
          return request;
        }}
      }} }});
    }}""")
    page.add_script_tag(path=str(ROOT / 'workspace-schema.js'))
    page.add_script_tag(path=str(ROOT / 'media-store.js'))
    page.add_script_tag(path=str(ROOT / 'backup-archive.js'))
    page.add_script_tag(path=str(ROOT / 'app.js'))
    page.wait_for_function('() => !!window.EmbeddedLearningApp')
    return page, errors


def export_zip(page, path):
    with page.expect_download(timeout=15000) as download_info:
        page.evaluate('exportWorkspacePackage()')
    download = download_info.value
    download.save_as(str(path))
    return path.read_bytes()


def import_zip(page, data):
    encoded = base64.b64encode(data).decode()
    return page.evaluate("""async encoded => {
      const raw = atob(encoded), bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      await importBackupPackage(new File([bytes], 'backup.zip', {type:'application/zip'}));
    }""", encoded)


def snapshot(page):
    return page.evaluate("""async () => ({
      state: window.EmbeddedLearningApp.getState(),
      media: await window.EmbeddedMediaStore.list(),
      undoCount: pendingDeleteUndos.length,
      undoRefs: window.EmbeddedLearningApp.getPendingUndoMediaReferences()
    })""")


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, executable_path='/usr/bin/chromium', args=['--no-sandbox', '--disable-dev-shm-usage'])
    with tempfile.TemporaryDirectory(prefix='zhixing-backup-v2121-') as tmp:
        tmp = Path(tmp)

        # Scenario 1: Export two attachments and immediately import the same ZIP.
        content = f'<p><a class="rich-attachment" href="{REF_A}" download="a.txt">A</a> <a class="rich-attachment" href="{REF_B}" download="b.txt">B</a></p>'
        page, errors = start_page(browser, workspace(content), [
            {'id': ID_A, 'name': 'a.txt', 'type': 'text/plain', 'text': 'alpha attachment bytes'},
            {'id': ID_B, 'name': 'b.txt', 'type': 'text/plain', 'text': 'beta attachment bytes'}
        ])
        archive = export_zip(page, tmp / 'two-attachments.zip')
        before = snapshot(page)
        assert len(before['media']) == 2, before
        import_zip(page, archive)
        after = snapshot(page)
        assert len(after['media']) == 2, after
        assert {x['reference'] for x in after['media']} == {REF_A, REF_B}, after
        assert after['undoCount'] == 0, after
        # Same archive again: still idempotent.
        import_zip(page, archive)
        repeated = snapshot(page)
        assert len(repeated['media']) == 2, repeated
        assert {x['reference'] for x in repeated['media']} == {REF_A, REF_B}, repeated

        # Scenario 2: Delete card (undo still pending), import backup, delete restored card.
        page.evaluate("removeItem('note','note-1')")
        deleted = snapshot(page)
        assert len(deleted['media']) == 2 and deleted['undoCount'] == 1, deleted
        import_zip(page, archive)
        restored = snapshot(page)
        assert len(restored['media']) == 2, restored
        assert restored['undoCount'] == 0, restored
        assert {x['reference'] for x in restored['media']} == {REF_A, REF_B}, restored
        page.evaluate("removeItem('note','note-1')")
        pending = page.evaluate('pendingDeleteUndos.map(entry => entry.id)')
        assert len(pending) == 1, pending
        page.evaluate("expireUndoEntry(pendingDeleteUndos[0].id, true)")
        page.wait_for_function("async () => (await window.EmbeddedMediaStore.list()).length === 0", timeout=5000)
        released = page.locator('#toast-root').inner_text()
        assert '已释放 2 个' in released or '已释放2个' in released, released
        assert not errors, errors
        page.close()

        # Scenario 3: Original backup refs disappeared after edits; first and repeated restore remain idempotent.
        page, errors = start_page(browser, workspace(content), [
            {'id': ID_A, 'name': 'a.txt', 'type': 'text/plain', 'text': 'alpha attachment bytes'},
            {'id': ID_B, 'name': 'b.txt', 'type': 'text/plain', 'text': 'beta attachment bytes'}
        ])
        archive = export_zip(page, tmp / 'after-edit-backup.zip')
        page.evaluate("""async () => {
          const added = await window.EmbeddedMediaStore.put(new Blob(['edited attachment'], {type:'text/plain'}), {name:'edited.txt'});
          const current = window.EmbeddedLearningApp.getState();
          current.notes[0].content = `<p><a class=\"rich-attachment\" href=\"${added}\" download=\"edited.txt\">Edited</a></p>`;
          state = current;
          if (!save()) throw new Error('test workspace write failed');
          await cleanupRemovedLocalMedia(['__REF_A__', '__REF_B__']);
        }""".replace('__REF_A__', REF_A).replace('__REF_B__', REF_B))
        before_restore = snapshot(page)
        assert len(before_restore['media']) == 1, before_restore
        assert 'indexeddb-media://' in before_restore['state']['notes'][0]['content']
        import_zip(page, archive)
        first_restore = snapshot(page)
        assert len(first_restore['media']) == 2, first_restore
        first_ids = sorted(x['reference'] for x in first_restore['media'])
        import_zip(page, archive)
        second_restore = snapshot(page)
        assert len(second_restore['media']) == 2, second_restore
        assert sorted(x['reference'] for x in second_restore['media']) == first_ids, second_restore
        assert second_restore['undoCount'] == 0, second_restore
        assert not errors, errors

        # Scenario 4: Two cards sharing one attachment export and restore as one object.
        shared = f'<p><a class="rich-attachment" href="{REF_A}" download="shared.txt">Shared</a></p>'
        shared_state = workspace(shared, 'note-shared-1', '共享附件卡片一')
        shared_state['notes'].append({
            'id': 'note-shared-2', 'title': '共享附件卡片二', 'category': '测试',
            'createdAt': '2026-12-07T00:00:00.000Z', 'content': shared
        })
        page, errors = start_page(browser, shared_state, [
            {'id': ID_A, 'name': 'shared.txt', 'type': 'text/plain', 'text': 'one shared binary'}
        ])
        archive = export_zip(page, tmp / 'shared-attachment.zip')
        import zipfile
        with zipfile.ZipFile(tmp / 'shared-attachment.zip') as zf:
            shared_manifest = json.loads(zf.read('manifest.json'))
            assert len(shared_manifest['media']) == 1, shared_manifest
        import_zip(page, archive)
        shared_after = snapshot(page)
        refs = [note['content'].split('indexeddb-media://')[1].split('"')[0] for note in shared_after['state']['notes']]
        assert len(set(refs)) == 1 and len(shared_after['media']) == 1, shared_after
        assert not errors, errors
        page.close()

        # Scenario 5: A corrupt ZIP must leave both current state and media untouched.
        page, errors = start_page(browser, workspace(content), [
            {'id': ID_A, 'name': 'a.txt', 'type': 'text/plain', 'text': 'alpha attachment bytes'},
            {'id': ID_B, 'name': 'b.txt', 'type': 'text/plain', 'text': 'beta attachment bytes'}
        ])
        archive = export_zip(page, tmp / 'corrupt-source.zip')
        marker = b'alpha attachment bytes'
        at = archive.find(marker)
        assert at >= 0, 'marker missing from stored ZIP payload'
        corrupt = bytearray(archive)
        corrupt[at] ^= 1
        before = snapshot(page)
        failed = page.evaluate("""async encoded => {
          const raw = atob(encoded), bytes = new Uint8Array(raw.length);
          for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
          try { await importBackupPackage(new File([bytes], 'corrupt.zip', {type:'application/zip'})); return false; }
          catch (error) { return /校验失败/.test(String(error.message)); }
        }""", base64.b64encode(corrupt).decode())
        assert failed is True
        after = snapshot(page)
        assert after['state'] == before['state'] and after['media'] == before['media'], after
        assert not errors, errors
        page.close()

        # Scenario 6: Storage write failure rolls back only newly restored objects.
        page, errors = start_page(browser, workspace(content), [
            {'id': ID_A, 'name': 'a.txt', 'type': 'text/plain', 'text': 'alpha attachment bytes'},
            {'id': ID_B, 'name': 'b.txt', 'type': 'text/plain', 'text': 'beta attachment bytes'}
        ])
        archive = export_zip(page, tmp / 'rollback-source.zip')
        # Remove archived-origin records, then make the local workspace point to an unrelated attachment.
        page.evaluate("""async () => {
          await window.EmbeddedMediaStore.deleteMany(['__REF_A__','__REF_B__']);
          const other = await window.EmbeddedMediaStore.put(new Blob(['keep me'], {type:'text/plain'}), {name:'keep.txt'});
          state.notes[0].content = `<p><a class=\"rich-attachment\" href=\"${other}\" download=\"keep.txt\">Keep</a></p>`;
          if (!save()) throw new Error('test write failed');
        }""".replace('__REF_A__', REF_A).replace('__REF_B__', REF_B))
        before = snapshot(page)
        page.evaluate("""() => {
          const original = localStorage.setItem.bind(localStorage);
          localStorage.setItem = (key, value) => {
            if (key === 'embedded-lab-workspace-v1') throw new DOMException('quota', 'QuotaExceededError');
            return original(key, value);
          };
        }""")
        rollback = page.evaluate("""async encoded => {
          const raw = atob(encoded), bytes = new Uint8Array(raw.length);
          for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
          try { await importBackupPackage(new File([bytes], 'rollback.zip', {type:'application/zip'})); return false; }
          catch (error) { return /无法保存导入后的工作区/.test(String(error.message)); }
        }""", base64.b64encode(archive).decode())
        assert rollback is True
        after = snapshot(page)
        assert after['state'] == before['state'], after
        assert after['media'] == before['media'], after
        assert not errors, errors
        page.close()


        # Scenario 7: Empty backups are valid and must reclaim all replaced local media.
        page, errors = start_page(browser, workspace('<p>无附件工作区</p>'), [])
        await_orphan = page.evaluate("""async () => {
          await window.EmbeddedMediaStore.put(new Blob(['stale local media'], {type:'text/plain'}), {name:'stale.txt'});
          return (await window.EmbeddedMediaStore.list()).length;
        }""")
        assert await_orphan == 1
        empty_archive = export_zip(page, tmp / 'empty-backup.zip')
        import_zip(page, empty_archive)
        empty_after = snapshot(page)
        assert len(empty_after['media']) == 0 and len(empty_after['state']['notes']) == 1, empty_after
        assert not errors, errors
        page.close()

        # Scenario 8: Repeated restore of a cloud-origin archive reuses sourceReference.
        cloud_ref = 'supabase-storage://knowledge-media/33333333-3333-4333-8333-333333333333/cloud.txt'
        cloud_content = f'<p><a class="rich-attachment" href="{cloud_ref}" download="cloud.txt">Cloud attachment</a></p>'
        cloud_state = workspace(cloud_content)
        cloud_bytes = b'cloud-origin attachment bytes'
        cloud_manifest = {
            'app': 'zhixing-workspace', 'format': 'zhixing-workspace-full-backup',
            'formatVersion': 1, 'workspaceVersion': 5, 'createdAt': '2026-12-07T00:00:00.000Z',
            'state': cloud_state,
            'media': [{'reference': cloud_ref, 'archivePath': 'media/000001.txt', 'name': 'cloud.txt',
                       'type': 'text/plain', 'size': len(cloud_bytes)}]
        }
        cloud_zip_buffer = io.BytesIO()
        with zipfile.ZipFile(cloud_zip_buffer, 'w', compression=zipfile.ZIP_STORED) as zf:
            zf.writestr('manifest.json', json.dumps(cloud_manifest, ensure_ascii=False))
            zf.writestr('media/000001.txt', cloud_bytes)
        cloud_archive = cloud_zip_buffer.getvalue()
        page, errors = start_page(browser, workspace('<p>当前本地工作区</p>'), [])
        import_zip(page, cloud_archive)
        cloud_first = snapshot(page)
        assert len(cloud_first['media']) == 1, cloud_first
        cloud_local_ref = cloud_first['media'][0]['reference']
        assert cloud_ref not in cloud_first['state']['notes'][0]['content']
        import_zip(page, cloud_archive)
        cloud_second = snapshot(page)
        assert len(cloud_second['media']) == 1, cloud_second
        assert cloud_second['media'][0]['reference'] == cloud_local_ref, cloud_second
        assert not errors, errors
        page.close()

        # Scenario 9: A valid ZIP with a changed payload under an old stable ID is rejected.
        page, errors = start_page(browser, workspace(content), [
            {'id': ID_A, 'name': 'a.txt', 'type': 'text/plain', 'text': 'alpha attachment bytes'},
            {'id': ID_B, 'name': 'b.txt', 'type': 'text/plain', 'text': 'beta attachment bytes'}
        ])
        archive = export_zip(page, tmp / 'stable-id-source.zip')
        with zipfile.ZipFile(tmp / 'stable-id-source.zip') as zf:
            stable_manifest = json.loads(zf.read('manifest.json'))
            stable_media_path = stable_manifest['media'][0]['archivePath']
        tampered_valid = page.evaluate("""async ({encoded, mediaPath}) => {
          const raw = atob(encoded), bytes = new Uint8Array(raw.length);
          for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
          const entries = await window.EmbeddedBackupArchive.readZip(new Blob([bytes]));
          const files = Array.from(entries.entries()).map(([name, data]) => ({name, data}));
          const target = files.find(file => file.name === mediaPath);
          target.data = target.data.slice(); target.data[0] ^= 1;
          const rebuilt = await window.EmbeddedBackupArchive.createZip(files);
          return btoa(String.fromCharCode(...new Uint8Array(await rebuilt.arrayBuffer())));
        }""", {'encoded': base64.b64encode(archive).decode(), 'mediaPath': stable_media_path})
        before = snapshot(page)
        conflict = page.evaluate("""async encoded => {
          const raw = atob(encoded), bytes = new Uint8Array(raw.length);
          for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
          try { await importBackupPackage(new File([bytes], 'stable-id-conflict.zip', {type:'application/zip'})); return false; }
          catch (error) { return /内容不一致/.test(String(error.message)); }
        }""", tampered_valid)
        assert conflict is True
        after = snapshot(page)
        assert after['state'] == before['state'] and after['media'] == before['media'], after
        assert not errors, errors

        # Scenario 10: Duplicate source references and unlisted files fail closed.
        duplicate_manifest = dict(stable_manifest)
        duplicate_manifest['media'] = list(stable_manifest['media']) + [dict(stable_manifest['media'][0], archivePath='media/duplicate.txt')]
        duplicate_buffer = io.BytesIO()
        with zipfile.ZipFile(duplicate_buffer, 'w', compression=zipfile.ZIP_STORED) as zf:
            zf.writestr('manifest.json', json.dumps(duplicate_manifest, ensure_ascii=False))
            with zipfile.ZipFile(tmp / 'stable-id-source.zip') as original:
                original_files = [(name, original.read(name)) for name in original.namelist() if name != 'manifest.json']
            for name, data in original_files: zf.writestr(name, data)
            zf.writestr('media/duplicate.txt', original_files[0][1])
        duplicate_archive = duplicate_buffer.getvalue()
        duplicate_rejected = page.evaluate("""async encoded => {
          const raw = atob(encoded), bytes = new Uint8Array(raw.length);
          for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
          try { await importBackupPackage(new File([bytes], 'duplicate.zip', {type:'application/zip'})); return false; }
          catch (error) { return /重复/.test(String(error.message)); }
        }""", base64.b64encode(duplicate_archive).decode())
        assert duplicate_rejected is True
        extra_buffer = io.BytesIO()
        with zipfile.ZipFile(extra_buffer, 'w', compression=zipfile.ZIP_STORED) as zf:
            with zipfile.ZipFile(tmp / 'stable-id-source.zip') as original:
                for name in original.namelist(): zf.writestr(name, original.read(name))
            zf.writestr('media/unlisted.txt', b'unlisted attachment')
        extra_rejected = page.evaluate("""async encoded => {
          const raw = atob(encoded), bytes = new Uint8Array(raw.length);
          for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
          try { await importBackupPackage(new File([bytes], 'extra-file.zip', {type:'application/zip'})); return false; }
          catch (error) { return /额外文件/.test(String(error.message)); }
        }""", base64.b64encode(extra_buffer.getvalue()).decode())
        assert extra_rejected is True
        after_invalid = snapshot(page)
        assert after_invalid['state'] == before['state'] and after_invalid['media'] == before['media'], after_invalid
        assert not errors, errors
        page.close()

        # Scenario 11: Two overlapping restore requests in one tab serialize and share one object.
        page, errors = start_page(browser, workspace('<p>并发导入保护</p>'), [])
        concurrent = page.evaluate("""async () => {
          const sourceReference = 'indexeddb-media://77777777-7777-4777-8777-777777777777';
          const item = {blob: new Blob(['same concurrent payload'], {type:'text/plain'}),
                        name:'parallel.txt', mime:'text/plain', sourceReference};
          const [first, second] = await Promise.all([
            window.EmbeddedMediaStore.restoreMany([item]),
            window.EmbeddedMediaStore.restoreMany([item])
          ]);
          return {first:first.references[0], second:second.references[0],
                  firstCreated:first.createdReferences.length,
                  secondCreated:second.createdReferences.length,
                  mediaCount:(await window.EmbeddedMediaStore.list()).length};
        }""")
        assert concurrent['first'] == concurrent['second'], concurrent
        assert concurrent['firstCreated'] + concurrent['secondCreated'] == 1, concurrent
        assert concurrent['mediaCount'] == 1, concurrent
        assert not errors, errors
        page.close()

        # Scenario 12: Re-importing an older archive sweeps duplicate orphan objects left by previous releases.
        page, errors = start_page(browser, workspace(content), [
            {'id': ID_A, 'name': 'a.txt', 'type': 'text/plain', 'text': 'alpha attachment bytes'},
            {'id': ID_B, 'name': 'b.txt', 'type': 'text/plain', 'text': 'beta attachment bytes'}
        ])
        legacy_orphan_archive = export_zip(page, tmp / 'legacy-orphans.zip')
        seeded_orphans = page.evaluate("""async () => {
          await window.EmbeddedMediaStore.put(new Blob(['alpha attachment bytes'], {type:'text/plain'}), {name:'old-copy-a.txt'});
          await window.EmbeddedMediaStore.put(new Blob(['beta attachment bytes'], {type:'text/plain'}), {name:'old-copy-b.txt'});
          return (await window.EmbeddedMediaStore.list()).length;
        }""")
        assert seeded_orphans == 4, seeded_orphans
        import_zip(page, legacy_orphan_archive)
        reconciled = snapshot(page)
        assert len(reconciled['media']) == 2, reconciled
        assert sorted(entry['reference'] for entry in reconciled['media']) == sorted([REF_A, REF_B]), reconciled
        assert not errors, errors
        page.close()

    browser.close()

print('PASS: 12 Chromium backup lifecycle scenarios: idempotent/concurrent restore; deletion/undo cleanup; edit restore; legacy orphan sweep; shared attachments; empty backups; corrupt/changed payload rejection; duplicate/unlisted entry rejection; failed commit rollback.')
