#!/usr/bin/env python3
"""Chromium end-to-end test: export and restore a ZIP containing real media bytes."""
from pathlib import Path
import json
import re
import tempfile
import zipfile
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
HTML = (ROOT / 'index.html').read_text(encoding='utf-8')
HTML = re.sub(r'<link\b[^>]*href="\./styles\.css[^\"]*"[^>]*>', '', HTML)
HTML = re.sub(r'<script\b[^>]*\bsrc="[^"]+"[^>]*>\s*</script>', '', HTML)
CSS = (ROOT / 'styles.css').read_text(encoding='utf-8')
SCHEMA = (ROOT / 'workspace-schema.js').read_text(encoding='utf-8')
ARCHIVE = (ROOT / 'backup-archive.js').read_text(encoding='utf-8')
APP = (ROOT / 'app.js').read_text(encoding='utf-8')

IMAGE_BYTES = bytes([0, 1, 2, 3, 127, 128, 254, 255])
PDF_BYTES = b'%PDF-1.4\nbackup-test\n'
IMAGE_DATA = 'data:image/png;base64,' + __import__('base64').b64encode(IMAGE_BYTES).decode()
PDF_DATA = 'data:application/pdf;base64,' + __import__('base64').b64encode(PDF_BYTES).decode()


def boot(browser, initial):
    page = browser.new_page(accept_downloads=True, viewport={'width': 1440, 'height': 1000})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.set_content(HTML, wait_until='domcontentloaded')
    page.add_style_tag(content=CSS)
    page.evaluate("""initial => {
      const store = new Map([['embedded-lab-workspace-v1', JSON.stringify(initial)]]);
      Object.defineProperty(window, 'localStorage', { configurable: true, value: {
        getItem: key => store.has(key) ? store.get(key) : null,
        setItem: (key, value) => store.set(key, String(value)),
        removeItem: key => store.delete(key), clear: () => store.clear()
      }});
      Object.defineProperty(window, 'sessionStorage', { configurable: true, value: {
        getItem: () => null, setItem: () => {}, removeItem: () => {}, clear: () => {}
      }});
      window.confirm = () => true;
    }""", initial)
    page.add_script_tag(content=SCHEMA)
    page.add_script_tag(content=ARCHIVE)
    page.add_script_tag(content=APP)
    return page, errors


empty = {
    'version': 5, 'profileName': '完整备份测试', 'records': [], 'resources': [],
    'notes': [], 'ledgerPeople': [], 'ledgerCategories': [], 'ledgerItems': [],
    'ledgerTransactions': [], 'resourceFilter': '全部'
}
source_state = dict(empty)
source_state['notes'] = [{
    'id': 'note-backup-1', 'title': '媒体备份验收', 'category': '测试',
    'content': (
        f'<p><img alt="test.png" src="{IMAGE_DATA}" /></p>'
        f'<p><img alt="same.png" src="{IMAGE_DATA}" /></p>'
        f'<p><a class="rich-attachment" href="{PDF_DATA}" download="sample.pdf" title="下载附件：sample.pdf">sample.pdf</a></p>'
    )
}]

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, executable_path='/usr/bin/chromium', args=['--no-sandbox', '--disable-dev-shm-usage'])
    page, errors = boot(browser, source_state)
    page.locator('.nav-item[data-page="settings"]').click()
    with tempfile.TemporaryDirectory() as temp_dir:
        archive_path = Path(temp_dir) / 'zhixing-complete-backup.zip'
        with page.expect_download(timeout=15000) as download_info:
            page.locator('[data-action="export-data"]').click()
        download = download_info.value
        download.save_as(str(archive_path))
        assert archive_path.stat().st_size > 100

        with zipfile.ZipFile(archive_path) as zf:
            names = set(zf.namelist())
            assert {'manifest.json', 'workspace.json', 'media/m000001.png', 'media/m000002.pdf'} <= names, names
            manifest = json.loads(zf.read('manifest.json'))
            assert len(manifest['media']) == 2, manifest['media']
            assert zf.read('media/m000001.png') == IMAGE_BYTES
            assert zf.read('media/m000002.pdf') == PDF_BYTES
            assert {item['filename'] for item in manifest['media']} == {'test.png', 'sample.pdf'}
            portable_state = json.loads(zf.read('workspace.json'))['state']
            assert 'zhixing-backup-media://m000001' in portable_state['notes'][0]['content']
            assert 'zhixing-backup-media://m000002' in portable_state['notes'][0]['content']

        # Restore to a separate, empty workspace while offline. The binary files
        # must be reconstructed into portable Data URLs before local persistence.
        target, target_errors = boot(browser, empty)
        target.locator('.nav-item[data-page="settings"]').click()
        target.locator('#import-file').set_input_files(str(archive_path))
        target.wait_for_function("document.querySelector('#toast-root')?.innerText.includes('完整备份恢复成功')", timeout=15000)
        restored = target.evaluate('window.EmbeddedLearningApp.getState()')
        content = restored['notes'][0]['content']
        assert IMAGE_DATA in content, content
        assert PDF_DATA in content, content
        assert content.count(IMAGE_DATA) == 2, content
        assert not errors, errors
        assert not target_errors, target_errors

        # A browser without Supabase must refuse a media payload above the
        # conservative localStorage restore budget before changing workspace data.
        large_zip_b64 = page.evaluate(r"""async () => {
          const size = 1024 * 1024 + 1;
          const bytes = new Uint8Array(size);
          bytes[0] = 137; bytes[1] = 80; bytes[2] = 78; bytes[3] = 71;
          const digest = await window.EmbeddedBackupArchive.sha256Hex(bytes);
          const state = window.EmbeddedLearningApp.getState();
          state.notes = [{ id: 'note-large-offline', title: '大附件', category: '测试', content: '<p><img alt="large.png" src="zhixing-backup-media://m000001" /></p>' }];
          const workspace = new TextEncoder().encode(JSON.stringify({ app: 'zhixing-workspace', version: 5, state }));
          const manifest = new TextEncoder().encode(JSON.stringify({
            format: 'zhixing-workspace-complete-backup', formatVersion: 1,
            workspace: { path: 'workspace.json', size: workspace.length, sha256: await window.EmbeddedBackupArchive.sha256Hex(workspace) },
            media: [{ id: 'm000001', path: 'media/m000001.png', mimeType: 'image/png', filename: 'large.png', size, sha256: digest, sourceType: 'inline' }],
            externalAssets: []
          }));
          const zip = window.EmbeddedBackupArchive.createZip([
            { name: 'manifest.json', data: manifest },
            { name: 'workspace.json', data: workspace },
            { name: 'media/m000001.png', data: bytes }
          ]);
          let binary = '';
          for (let offset = 0; offset < zip.length; offset += 0x8000) binary += String.fromCharCode(...zip.subarray(offset, Math.min(offset + 0x8000, zip.length)));
          return btoa(binary);
        }""")
        import base64
        large_archive_path = Path(temp_dir) / 'zhixing-large-offline-backup.zip'
        large_archive_path.write_bytes(base64.b64decode(large_zip_b64))
        offline_guard, offline_guard_errors = boot(browser, empty)
        offline_guard.locator('.nav-item[data-page="settings"]').click()
        offline_guard.locator('#import-file').set_input_files(str(large_archive_path))
        offline_guard.wait_for_function("document.querySelector('#toast-root')?.innerText.includes('超过离线恢复安全上限 1 MiB')", timeout=15000)
        guard_state = offline_guard.evaluate('window.EmbeddedLearningApp.getState()')
        assert guard_state['notes'] == [], guard_state
        assert not offline_guard_errors, offline_guard_errors

        # Cloud-backed private media is exported via the authenticated sync
        # adapter and re-uploaded into the restoring account on import.
        user_id = '11111111-1111-4111-8111-111111111111'
        cloud_ref = f'supabase-storage://knowledge-media/{user_id}/source.png'
        cloud_state = dict(empty)
        cloud_state['notes'] = [{
            'id': 'note-cloud-backup', 'title': '云端媒体备份', 'category': '测试',
            'content': f'<p><img alt="cloud.png" src="{cloud_ref}" /></p>'
        }]
        cloud_source, cloud_errors = boot(browser, cloud_state)
        cloud_source.evaluate("""({userId, bytes}) => {
          window.EmbeddedSync = {
            getStatus: () => ({ user: { id: userId }, mode: 'linked', configured: true, sdkReady: true, message: '云端已连接' }),
            getConfig: () => ({ url: 'https://mock.supabase.co', publishableKey: 'mock-key' }),
            downloadMediaFile: async () => new Blob([new Uint8Array(bytes)], { type: 'image/png' })
          };
        }""", {'userId': user_id, 'bytes': list(IMAGE_BYTES)})
        cloud_source.locator('.nav-item[data-page="settings"]').click()
        cloud_archive_path = Path(temp_dir) / 'zhixing-cloud-media-backup.zip'
        with cloud_source.expect_download(timeout=15000) as cloud_download_info:
            cloud_source.locator('[data-action="export-data"]').click()
        cloud_download_info.value.save_as(str(cloud_archive_path))
        with zipfile.ZipFile(cloud_archive_path) as zf:
            cloud_manifest = json.loads(zf.read('manifest.json'))
            assert cloud_manifest['media'][0]['sourceType'] == 'supabase'
            assert zf.read(cloud_manifest['media'][0]['path']) == IMAGE_BYTES

        cloud_target, cloud_target_errors = boot(browser, empty)
        cloud_target.evaluate("""({userId}) => {
          window.EmbeddedSync = {
            getStatus: () => ({ user: { id: userId }, mode: 'linked', configured: true, sdkReady: true, message: '云端已连接' }),
            getConfig: () => ({ url: 'https://mock.supabase.co', publishableKey: 'mock-key' }),
            uploadMediaFile: async file => {
              window.__uploadedMedia = window.__uploadedMedia || [];
              window.__uploadedMedia.push({ name: file.name, type: file.type, size: file.size });
              return 'supabase-storage://knowledge-media/' + userId + '/restored-backup.png';
            },
            removeUploadedMediaReferences: async refs => ({ deletedObjects: refs.length })
          };
        }""", {'userId': user_id})
        cloud_target.locator('.nav-item[data-page="settings"]').click()
        cloud_target.locator('#import-file').set_input_files(str(cloud_archive_path))
        cloud_target.wait_for_function("document.querySelector('#toast-root')?.innerText.includes('完整备份恢复成功')", timeout=15000)
        restored_cloud = cloud_target.evaluate('window.EmbeddedLearningApp.getState()')
        assert 'supabase-storage://knowledge-media/' + user_id + '/restored-backup.png' in restored_cloud['notes'][0]['content']
        uploaded = cloud_target.evaluate('window.__uploadedMedia')
        assert uploaded == [{'name': 'cloud.png', 'type': 'image/png', 'size': len(IMAGE_BYTES)}], uploaded
        assert not cloud_errors, cloud_errors
        assert not cloud_target_errors, cloud_target_errors

    print('PASS: Chromium exported a ZIP with de-duplicated image bytes and an attachment, verified manifest filenames/hashes, then restored both media offline and re-uploaded private Storage media into another account.')
    browser.close()
