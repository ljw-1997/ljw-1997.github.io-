#!/usr/bin/env python3
"""Chromium E2E: ZIP media integrity, visual restoration and idempotent cloud restore."""
from pathlib import Path
import base64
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

# Real 1x1 PNG, not just a byte array with a .png extension. Tests assert that
# Chromium can decode it (naturalWidth === 1) after restoration.
IMAGE_BYTES = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/iZsAAAAASUVORK5CYII=')
IMAGE_DATA = 'data:image/png;base64,' + base64.b64encode(IMAGE_BYTES).decode()
PDF_BYTES = b'%PDF-1.4\nbackup-test\n'
PDF_DATA = 'data:application/pdf;base64,' + base64.b64encode(PDF_BYTES).decode()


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
    with tempfile.TemporaryDirectory() as temp_dir:
        # Export an offline workspace: identical image references should be stored once.
        source, errors = boot(browser, source_state)
        source.locator('.nav-item[data-page="settings"]').click()
        archive_path = Path(temp_dir) / 'zhixing-complete-backup.zip'
        with source.expect_download(timeout=15000) as download_info:
            source.locator('[data-action="export-data"]').click()
        download_info.value.save_as(str(archive_path))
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

        # Restore offline and verify that Chromium actually decodes the restored image.
        target, target_errors = boot(browser, empty)
        target.locator('.nav-item[data-page="settings"]').click()
        target.locator('#import-file').set_input_files(str(archive_path))
        target.wait_for_function("document.querySelector('#toast-root')?.innerText.includes('完整备份恢复成功')", timeout=15000)
        restored = target.evaluate('window.EmbeddedLearningApp.getState()')
        content = restored['notes'][0]['content']
        assert IMAGE_DATA in content and PDF_DATA in content and content.count(IMAGE_DATA) == 2, content
        target.locator('.nav-item[data-page="knowledge"]').click()
        target.locator('[data-action="open-note"]').first.click()
        target.wait_for_function("document.querySelector('.knowledge-rich-content img')?.complete === true && document.querySelector('.knowledge-rich-content img')?.naturalWidth === 1", timeout=10000)
        rendered_image = target.locator('.knowledge-rich-content img').first.evaluate("img => ({src: img.getAttribute('src'), width: img.naturalWidth, height: img.naturalHeight})")
        assert rendered_image['width'] == 1 and rendered_image['height'] == 1, rendered_image
        assert not errors, errors
        assert not target_errors, target_errors

        # Large media is refused before changing the destination workspace when offline.
        large_zip_b64 = source.evaluate(r"""async () => {
          const size = 1024 * 1024 + 1;
          const bytes = new Uint8Array(size);
          bytes.set([137, 80, 78, 71, 13, 10, 26, 10]);
          const digest = await window.EmbeddedBackupArchive.sha256Hex(bytes);
          const state = window.EmbeddedLearningApp.getState();
          state.notes = [{ id: 'note-large-offline', title: '大附件', category: '测试', content: '<p><img alt="large.png" src="zhixing-backup-media://m000001" /></p>' }];
          const workspace = new TextEncoder().encode(JSON.stringify({ app: 'zhixing-workspace', version: 5, state }));
          const manifest = new TextEncoder().encode(JSON.stringify({
            format: 'zhixing-workspace-complete-backup', formatVersion: 1,
            workspace: { path: 'workspace.json', size: workspace.length, sha256: await window.EmbeddedBackupArchive.sha256Hex(workspace) },
            media: [{ id: 'm000001', path: 'media/m000001.png', mimeType: 'image/png', filename: 'large.png', size, sha256: digest, sourceType: 'inline' }], externalAssets: []
          }));
          const zip = window.EmbeddedBackupArchive.createZip([
            { name: 'manifest.json', data: manifest }, { name: 'workspace.json', data: workspace }, { name: 'media/m000001.png', data: bytes }
          ]);
          let binary = '';
          for (let offset = 0; offset < zip.length; offset += 0x8000) binary += String.fromCharCode(...zip.subarray(offset, Math.min(offset + 0x8000, zip.length)));
          return btoa(binary);
        }""")
        large_archive_path = Path(temp_dir) / 'zhixing-large-offline-backup.zip'
        large_archive_path.write_bytes(base64.b64decode(large_zip_b64))
        offline_guard, offline_guard_errors = boot(browser, empty)
        offline_guard.locator('.nav-item[data-page="settings"]').click()
        offline_guard.locator('#import-file').set_input_files(str(large_archive_path))
        offline_guard.wait_for_function("document.querySelector('#toast-root')?.innerText.includes('超过离线恢复安全上限 1 MiB')", timeout=15000)
        assert offline_guard.evaluate('window.EmbeddedLearningApp.getState()')['notes'] == []
        assert not offline_guard_errors, offline_guard_errors

        # Build a cloud-origin ZIP. The stored object's metadata deliberately says
        # application/octet-stream although the bytes are a valid PNG.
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
            restoreMediaFile: async file => 'supabase-storage://knowledge-media/' + userId + '/unexpected-duplicate.png',
            downloadMediaFile: async () => new Blob([new Uint8Array(bytes)], { type: 'application/octet-stream' })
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
            assert cloud_manifest['media'][0]['mimeType'] == 'image/png', cloud_manifest['media'][0]
            assert cloud_manifest['media'][0]['sourceReference'] == cloud_ref, cloud_manifest['media'][0]
            assert cloud_manifest['origin'] == {'projectUrl': 'https://mock.supabase.co', 'userId': user_id}
            assert zf.read(cloud_manifest['media'][0]['path']) == IMAGE_BYTES

        # Same account + same exact content + correct metadata: a literal no-op
        # import must perform neither an upload nor a Storage update.
        no_change_target, no_change_errors = boot(browser, cloud_state)
        no_change_target.route('https://mock.supabase.co/signed.png**', lambda route: route.fulfill(status=200, body=IMAGE_BYTES, content_type='image/png', headers={'Access-Control-Allow-Origin':'*','Access-Control-Expose-Headers':'Content-Disposition,Content-Type','Content-Disposition':'attachment; filename="sample.pdf"'}))
        no_change_target.evaluate("""({userId, bytes, imageData}) => {
          window.__uploadedMedia = []; window.__updatedMedia = [];
          window.EmbeddedSync = {
            getStatus: () => ({ user: { id: userId }, mode: 'linked', configured: true, sdkReady: true, message: '云端已连接' }),
            getConfig: () => ({ url: 'https://mock.supabase.co', publishableKey: 'mock-key' }),
            restoreMediaFile: async file => 'supabase-storage://knowledge-media/' + userId + '/unexpected-duplicate.png',
            downloadMediaFile: async () => new Blob([new Uint8Array(bytes)], {type:'image/png'}),
            updateMediaFileContentType: async (reference, file, contentType) => { window.__updatedMedia.push({reference,contentType}); return reference; },
            uploadMediaFile: async file => { window.__uploadedMedia.push({name:file.name,type:file.type,size:file.size}); return 'supabase-storage://knowledge-media/' + userId + '/unexpected-noop-duplicate.png'; },
            resolveMediaUrl: async (reference, forceDownload, downloadName) => 'https://mock.supabase.co/signed.png' + (forceDownload ? '?download=' + encodeURIComponent(downloadName || 'file') : ''),
            cleanupRemovedMedia: async refs => ({deletedObjects:refs.length}),
            removeUploadedMediaReferences: async refs => ({deletedObjects:refs.length})
          };
        }""", {'userId': user_id, 'bytes': list(IMAGE_BYTES), 'imageData': IMAGE_DATA})
        no_change_target.locator('.nav-item[data-page="settings"]').click()
        no_change_target.locator('#import-file').set_input_files(str(cloud_archive_path))
        no_change_target.wait_for_function("document.querySelector('#toast-root')?.innerText.includes('完整备份恢复成功')", timeout=15000)
        assert no_change_target.evaluate('window.__uploadedMedia') == []
        assert no_change_target.evaluate('window.__updatedMedia') == []
        assert cloud_ref in no_change_target.evaluate('window.EmbeddedLearningApp.getState()')['notes'][0]['content']
        assert not no_change_errors, no_change_errors

        # Same account + same exact content: no upload. Correct the stale content-type
        # on the original Storage object in place and keep its original reference.
        cloud_target, cloud_target_errors = boot(browser, cloud_state)
        cloud_target.evaluate("""({userId, bytes, imageData}) => {
          window.__uploadedMedia = []; window.__updatedMedia = [];
          window.EmbeddedSync = {
            getStatus: () => ({ user: { id: userId }, mode: 'linked', configured: true, sdkReady: true, message: '云端已连接' }),
            getConfig: () => ({ url: 'https://mock.supabase.co', publishableKey: 'mock-key' }),
            restoreMediaFile: async file => 'supabase-storage://knowledge-media/' + userId + '/unexpected-duplicate.png',
            downloadMediaFile: async () => new Blob([new Uint8Array(bytes)], { type: 'application/octet-stream' }),
            updateMediaFileContentType: async (reference, file, contentType) => { window.__updatedMedia.push({reference, fileType:file.type, contentType, size:file.size}); return reference; },
            uploadMediaFile: async file => { window.__uploadedMedia.push({name:file.name,type:file.type,size:file.size}); return 'supabase-storage://knowledge-media/' + userId + '/unexpected-duplicate.png'; },
            resolveMediaUrl: async (reference, forceDownload, downloadName) => 'https://mock.supabase.co/signed.png' + (forceDownload ? '?download=' + encodeURIComponent(downloadName || 'file') : ''),
            cleanupRemovedMedia: async refs => ({deletedObjects:refs.length}),
            removeUploadedMediaReferences: async refs => ({deletedObjects:refs.length})
          };
        }""", {'userId': user_id, 'bytes': list(IMAGE_BYTES), 'imageData': IMAGE_DATA})
        cloud_target.route('https://mock.supabase.co/signed.png**', lambda route: route.fulfill(status=200, body=IMAGE_BYTES, content_type='image/png', headers={'Access-Control-Allow-Origin':'*','Access-Control-Expose-Headers':'Content-Disposition,Content-Type','Content-Disposition':'attachment; filename="sample.pdf"'}))
        cloud_target.locator('.nav-item[data-page="settings"]').click()
        cloud_target.locator('#import-file').set_input_files(str(cloud_archive_path))
        cloud_target.wait_for_function("document.querySelector('#toast-root')?.innerText.includes('完整备份恢复成功')", timeout=15000)
        restored_cloud = cloud_target.evaluate('window.EmbeddedLearningApp.getState()')
        assert cloud_ref in restored_cloud['notes'][0]['content'], restored_cloud['notes'][0]['content']
        assert cloud_target.evaluate('window.__uploadedMedia') == []
        assert cloud_target.evaluate('window.__updatedMedia') == [{
            'reference': cloud_ref, 'fileType': 'image/png', 'contentType': 'image/png', 'size': len(IMAGE_BYTES)
        }]
        cloud_target.locator('.nav-item[data-page="knowledge"]').click()
        cloud_target.locator('[data-action="open-note"]').first.click()
        cloud_target.wait_for_function("document.querySelector('.knowledge-rich-content img')?.complete === true && document.querySelector('.knowledge-rich-content img')?.naturalWidth === 1", timeout=10000)

        # Different user: never reference the source owner's private Storage object.
        # Upload once into the destination account with the detected image/png MIME.
        other_user_id = '22222222-2222-4222-8222-222222222222'
        cross_target, cross_errors = boot(browser, empty)
        cross_target.evaluate("""({userId, imageData}) => {
          window.__uploadedMedia = [];
          window.EmbeddedSync = {
            getStatus: () => ({ user: { id: userId }, mode: 'linked', configured: true, sdkReady: true, message: '云端已连接' }),
            getConfig: () => ({ url: 'https://mock.supabase.co', publishableKey: 'mock-key' }),
            restoreMediaFile: async file => { window.__uploadedMedia.push({name:file.name,type:file.type,size:file.size}); window.__restoredCloudBytes = new Uint8Array(await file.arrayBuffer()); return 'supabase-storage://knowledge-media/' + userId + '/cross-account.png'; },
            downloadMediaFile: async () => new Blob([window.__restoredCloudBytes], {type:'image/png'}),
            resolveMediaUrl: async (reference, forceDownload, downloadName) => 'https://mock.supabase.co/signed.png' + (forceDownload ? '?download=' + encodeURIComponent(downloadName || 'file') : ''),
            removeUploadedMediaReferences: async refs => ({deletedObjects:refs.length})
          };
        }""", {'userId': other_user_id, 'imageData': IMAGE_DATA})
        cross_target.route('https://mock.supabase.co/signed.png**', lambda route: route.fulfill(status=200, body=IMAGE_BYTES, content_type='image/png', headers={'Access-Control-Allow-Origin':'*','Access-Control-Expose-Headers':'Content-Disposition,Content-Type','Content-Disposition':'attachment; filename="sample.pdf"'}))
        cross_target.locator('.nav-item[data-page="settings"]').click()
        cross_target.locator('#import-file').set_input_files(str(cloud_archive_path))
        cross_target.wait_for_function("document.querySelector('#toast-root')?.innerText.includes('完整备份恢复成功')", timeout=15000)
        assert cross_target.evaluate('window.__uploadedMedia') == [{'name':'cloud.png','type':'image/png','size':len(IMAGE_BYTES)}], cross_target.evaluate('window.__uploadedMedia')
        cross_target.locator('.nav-item[data-page="knowledge"]').click()
        cross_target.locator('[data-action="open-note"]').first.click()
        cross_target.wait_for_function("document.querySelector('.knowledge-rich-content img')?.naturalWidth === 1", timeout=10000)

        # V21.1.0 ZIPs did not contain origin/sourceReference. For no-op re-import,
        # content-hash indexing of the current workspace must still reuse the media.
        legacy_archive_path = Path(temp_dir) / 'zhixing-v21.1.0-legacy.zip'
        with zipfile.ZipFile(cloud_archive_path) as source_zip:
            legacy_manifest = json.loads(source_zip.read('manifest.json'))
            legacy_manifest.pop('origin', None)
            for media in legacy_manifest['media']:
                media.pop('sourceReference', None)
            with zipfile.ZipFile(legacy_archive_path, 'w', compression=zipfile.ZIP_STORED) as legacy_zip:
                for name in source_zip.namelist():
                    content_bytes = json.dumps(legacy_manifest, ensure_ascii=False).encode('utf-8') if name == 'manifest.json' else source_zip.read(name)
                    legacy_zip.writestr(name, content_bytes)
        legacy_target, legacy_errors = boot(browser, cloud_state)
        legacy_target.route('https://mock.supabase.co/signed.png**', lambda route: route.fulfill(status=200, body=IMAGE_BYTES, content_type='image/png', headers={'Access-Control-Allow-Origin':'*','Access-Control-Expose-Headers':'Content-Disposition,Content-Type','Content-Disposition':'attachment; filename="sample.pdf"'}))
        legacy_target.evaluate("""({userId, bytes, imageData}) => {
          window.__uploadedMedia = []; window.__updatedMedia = [];
          window.EmbeddedSync = {
            getStatus: () => ({ user: { id: userId }, mode: 'linked', configured: true, sdkReady: true, message: '云端已连接' }),
            getConfig: () => ({ url: 'https://mock.supabase.co', publishableKey: 'mock-key' }),
            restoreMediaFile: async file => 'supabase-storage://knowledge-media/' + userId + '/unexpected-duplicate.png',
            downloadMediaFile: async () => new Blob([new Uint8Array(bytes)], {type:'application/octet-stream'}),
            updateMediaFileContentType: async (reference, file, contentType) => { window.__updatedMedia.push({reference,contentType}); return reference; },
            uploadMediaFile: async file => { window.__uploadedMedia.push({name:file.name,type:file.type,size:file.size}); return 'supabase-storage://knowledge-media/' + userId + '/unexpected-legacy-duplicate.png'; },
            resolveMediaUrl: async (reference, forceDownload, downloadName) => 'https://mock.supabase.co/signed.png' + (forceDownload ? '?download=' + encodeURIComponent(downloadName || 'file') : ''),
            cleanupRemovedMedia: async refs => ({deletedObjects:refs.length}),
            removeUploadedMediaReferences: async refs => ({deletedObjects:refs.length})
          };
        }""", {'userId': user_id, 'bytes': list(IMAGE_BYTES), 'imageData': IMAGE_DATA})
        legacy_target.locator('.nav-item[data-page="settings"]').click()
        legacy_target.locator('#import-file').set_input_files(str(legacy_archive_path))
        legacy_target.wait_for_function("document.querySelector('#toast-root')?.innerText.includes('完整备份恢复成功')", timeout=15000)
        assert legacy_target.evaluate('window.__uploadedMedia') == []
        assert legacy_target.evaluate('window.__updatedMedia') == [{'reference':cloud_ref,'contentType':'image/png'}]

        for page_errors in (cloud_errors, cloud_target_errors, cross_errors, legacy_errors):
            assert not page_errors, page_errors

    print('PASS: real image decode, offline ZIP restore, same-account no-duplicate reuse, in-place MIME repair, cross-account safe copy, V21.1.0 legacy deduplication, and binary attachment integrity.')
    browser.close()
