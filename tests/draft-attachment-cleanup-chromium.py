#!/usr/bin/env python3
"""Chromium regression for cloud/local draft media cleanup on cancel and navigation."""
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
html = (ROOT / 'index.html').read_text(encoding='utf-8')
html = html.replace('<link rel="stylesheet" href="./styles.css?v=21.0.14" />', '')
for src in [
    './workspace-schema.js?v=21.0.14', './media-store.js?v=21.0.14',
    './backup-archive.js?v=21.0.14', './app.js?v=21.0.14',
    './sync-config.js?v=21.0.14',
    'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0',
    './sync-client.js?v=21.0.14'
]:
    html = html.replace(f'<script src="{src}"></script>', '')

USER = '11111111-1111-4111-8111-111111111111'

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, executable_path='/usr/bin/chromium', args=['--no-sandbox', '--disable-dev-shm-usage'])
    page = browser.new_page(viewport={"width": 1440, "height": 1000})
    page.set_default_timeout(7000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.set_content(html, wait_until='domcontentloaded')
    page.add_style_tag(path=str(ROOT / 'styles.css'))
    page.evaluate('''({userId}) => {
      const data = { version: 4, profileName: '草稿附件清理测试', records: [], resources: [], resourceFilter: '全部', notes: [
        { id: 'note-existing', title: '已有知识卡片', category: '测试', createdAt: '2026-12-03T00:00:00.000Z', content: '<p>已有正文</p>' }
      ] };
      const local = new Map([['embedded-lab-workspace-v1', JSON.stringify(data)]]);
      Object.defineProperty(window, 'localStorage', { configurable: true, value: { getItem: key => local.has(key) ? local.get(key) : null, setItem: (key, value) => local.set(key, String(value)), removeItem: key => local.delete(key), clear: () => local.clear() } });
      const session = new Map();
      Object.defineProperty(window, 'sessionStorage', { configurable: true, value: { getItem: key => session.get(key) || null, setItem: (key, value) => session.set(key, String(value)), removeItem: key => session.delete(key), clear: () => session.clear() } });
      window.confirm = () => true;
      window.__cache = new Map();
      window.__gcCalls = [];
      window.__uploadCounter = 0;
      window.ZhixingMediaStore = {
        async put(file, metadata) {
          const id = `draft-cache-${++window.__uploadCounter}`;
          const record = { id, blob: file, remoteRef: metadata.remoteRef, name: metadata.name, mime: metadata.mime, size: file.size };
          window.__cache.set(id, record);
          return { id, reference: `zhixing-media://${id}`, record };
        },
        async getByReference(reference) {
          for (const record of window.__cache.values()) if (record.remoteRef === reference || `zhixing-media://${record.id}` === reference) return record;
          return null;
        },
        async remove(id) { const existed = window.__cache.delete(id); return existed; },
        localRef(id) { return `zhixing-media://${id}`; },
        idFromReference(reference) { return String(reference).startsWith('zhixing-media://') ? String(reference).slice('zhixing-media://'.length) : ''; },
        async prune() { return { deleted: 0, bytes: 0 }; }
      };
      window.EmbeddedSync = {
        getStatus: () => ({ configured: true, user: { id: userId }, mode: 'linked', hasLocalChanges: false }),
        onLocalSave() {},
        async uploadMediaFile(file) { return `supabase-storage://knowledge-media/${userId}/draft-${window.__uploadCounter + 1}.pdf`; },
        async cleanupRemovedMedia(references, options) {
          window.__gcCalls.push({ references: references.slice(), options });
          return { scheduledObjects: references.length, deletedObjects: 0 };
        }
      };
    }''', {'userId': USER})
    page.add_script_tag(content=(ROOT / 'workspace-schema.js').read_text(encoding='utf-8'))
    page.add_script_tag(content=(ROOT / 'backup-archive.js').read_text(encoding='utf-8'))
    page.add_script_tag(content=(ROOT / 'app.js').read_text(encoding='utf-8'))

    # A new draft is cancelled after an uploaded cloud attachment was inserted.
    page.locator('.nav-item[data-action="navigate"][data-page="knowledge"]').click()
    page.locator('[data-action="open-modal"][data-modal="note"]').first.click()
    with page.expect_file_chooser() as chooser_info:
        page.locator('[data-rich-insert="file"]').click()
    chooser_info.value.set_files({"name": "cancel-new-draft.pdf", "mimeType": "application/pdf", "buffer": b"draft-pdf-body"})
    page.wait_for_function('window.__cache.size === 1 && document.querySelector("#modal-root a.rich-attachment") && window.localStorage.getItem("embedded-lab-rich-draft-media-v1")')
    new_ref = page.locator('#modal-root a.rich-attachment').get_attribute('data-storage-ref')
    assert new_ref.startswith(f'supabase-storage://knowledge-media/{USER}/'), new_ref
    page.get_by_role('button', name='取消').click()
    page.wait_for_timeout(500)
    first = page.evaluate('window.__gcCalls[0]')
    assert first['references'] == [new_ref], first
    assert first['options']['restorePayload']['mode'] == 'blocked', first
    assert page.evaluate('window.localStorage.getItem("embedded-lab-rich-draft-media-v1")') is None

    # A committed draft must retain its attachment and must not enter GC.
    page.locator('[data-action="open-modal"][data-modal="note"]').first.click()
    page.locator('#modal-root input[name="title"]').fill('已提交附件的卡片')
    with page.expect_file_chooser() as chooser_info:
        page.locator('[data-rich-insert="file"]').click()
    chooser_info.value.set_files({"name": "saved-draft.pdf", "mimeType": "application/pdf", "buffer": b"saved-pdf-body"})
    page.wait_for_function('window.__cache.size === 1 && document.querySelectorAll("#modal-root a.rich-attachment").length === 1')
    saved_ref = page.locator('#modal-root a.rich-attachment').get_attribute('data-storage-ref')
    page.locator('#modal-root button[type="submit"]').click()
    page.wait_for_function('window.EmbeddedLearningApp.getState().notes.some(note => note.title === "已提交附件的卡片")')
    assert page.evaluate('window.__gcCalls.length') == 1, 'committed attachments must not be scheduled for deletion'
    assert saved_ref in page.evaluate('JSON.stringify(window.EmbeddedLearningApp.getState())')
    assert page.evaluate('window.__cache.size') == 1, 'committed attachment offline cache must remain'
    assert page.evaluate('window.localStorage.getItem("embedded-lab-rich-draft-media-v1")') is None

    # An existing note edit cancelled by returning to reading mode must clean its newly uploaded draft media.
    page.locator('[data-action="edit-note"][data-id="note-existing"]').first.click()
    with page.expect_file_chooser() as chooser_info:
        page.locator('[data-rich-insert="file"]').click()
    chooser_info.value.set_files({"name": "cancel-edit-draft.pdf", "mimeType": "application/pdf", "buffer": b"edit-pdf-body"})
    page.wait_for_function('window.__cache.size === 2 && document.querySelectorAll("#modal-root a.rich-attachment").length === 1')
    edit_ref = page.locator('#modal-root a.rich-attachment').get_attribute('data-storage-ref')
    page.locator('#modal-root [data-action="view-note"]').click()
    page.wait_for_function('window.__gcCalls.length === 2 && window.__cache.size === 1')
    second = page.evaluate('window.__gcCalls[1]')
    assert second['references'] == [edit_ref], second
    assert page.evaluate('window.localStorage.getItem("embedded-lab-rich-draft-media-v1")') is None

    # Navigation away from an open draft is also a cancellation boundary.
    page.get_by_role('button', name='编辑内容').click()
    with page.expect_file_chooser() as chooser_info:
        page.locator('[data-rich-insert="file"]').click()
    chooser_info.value.set_files({"name": "navigate-away-draft.pdf", "mimeType": "application/pdf", "buffer": b"navigation-pdf-body"})
    page.wait_for_function('window.__cache.size === 2')
    nav_ref = page.locator('#modal-root a.rich-attachment').get_attribute('data-storage-ref')
    page.evaluate("navigate('dashboard')")
    page.wait_for_function('window.__gcCalls.length === 3 && window.__cache.size === 1')
    third = page.evaluate('window.__gcCalls[2]')
    assert third['references'] == [nav_ref], third
    assert not errors, errors
    print('PASS: Chromium verified draft cancel cleanup, committed media retention, edit cancellation, and navigation-away cleanup.')
    browser.close()
