#!/usr/bin/env python3
"""Chromium UI regression for undo-preserving and immediate delete finalization."""
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
html = (ROOT / 'index.html').read_text(encoding='utf-8')
html = html.replace('<link rel="stylesheet" href="./styles.css?v=21.0.15" />', '')
for src in ['./workspace-schema.js?v=21.0.15', './media-store.js?v=21.0.15', './backup-archive.js?v=21.0.15', './app.js?v=21.0.15', './sync-config.js?v=21.0.15', 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0', './sync-client.js?v=21.0.15']:
    html = html.replace(f'<script src="{src}"></script>', '')

user_id = '11111111-1111-4111-8111-111111111111'
undo_ref = f'supabase-storage://knowledge-media/{user_id}/undo-file.pdf'
finalize_ref = f'supabase-storage://knowledge-media/{user_id}/finalize-file.pdf'

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, executable_path='/usr/bin/chromium', args=['--no-sandbox', '--disable-dev-shm-usage'])
    page = browser.new_page(viewport={"width": 1440, "height": 1000})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.set_content(html, wait_until='domcontentloaded')
    page.add_style_tag(path=str(ROOT / 'styles.css'))
    page.evaluate('''({userId, undoRef, finalizeRef}) => {
      const data = { version: 4, profileName: '撤销测试', records: [], resources: [], notes: [
        { id: 'note-undo', title: '保留撤销', category: '测试', content: `<p>undo</p><img src="${undoRef}">` },
        { id: 'note-finalize', title: '立即确认', category: '测试', content: `<p>finalize</p><img src="${finalizeRef}">` }
      ], resourceFilter: '全部' };
      const store = new Map([['embedded-lab-workspace-v1', JSON.stringify(data)]]);
      Object.defineProperty(window, 'localStorage', { configurable: true, value: {
        getItem: key => store.has(key) ? store.get(key) : null,
        setItem: (key, value) => store.set(key, String(value)),
        removeItem: key => store.delete(key), clear: () => store.clear()
      }});
      window.__cleanupCalls = [];
      window.EmbeddedSync = {
        getConfig: () => ({ url: '', publishableKey: '' }),
        getStatus: () => ({ user: null, mode: 'unconfigured' }),
        cleanupRemovedMedia: async refs => {
          window.__cleanupCalls.push(refs.slice());
          return { deletedObjects: 0, scheduledObjects: refs.length, gracePeriodMs: 86400000 };
        }
      };
    }''', {"userId": user_id, "undoRef": undo_ref, "finalizeRef": finalize_ref})
    page.add_script_tag(content=(ROOT / 'workspace-schema.js').read_text(encoding='utf-8'))
    page.add_script_tag(content=(ROOT / 'media-store.js').read_text(encoding='utf-8'))
    page.add_script_tag(content=(ROOT / 'backup-archive.js').read_text(encoding='utf-8'))
    page.add_script_tag(content=(ROOT / 'app.js').read_text(encoding='utf-8'))

    assert page.evaluate("typeof removeItem") == 'function'
    page.evaluate("removeItem('note', 'note-undo')")
    undo_toast = page.locator('.toast-undo').filter(has=page.locator('[data-action="undo-delete"]'))
    assert undo_toast.count() == 1
    undo_toast.locator('[data-action="undo-delete"]').click()
    assert page.locator('.toast-undo').count() == 0
    assert page.evaluate("window.EmbeddedLearningApp.getState().notes.some(note => note.id === 'note-undo')") is True
    assert page.evaluate('window.__cleanupCalls.length') == 0, 'normal Undo must not schedule attachment GC'

    page.evaluate("removeItem('note', 'note-finalize')")
    toast = page.locator('.toast-undo').filter(has=page.locator('[data-action="finalize-delete"]'))
    assert toast.count() == 1
    assert toast.locator('[data-action="undo-delete"]').count() == 1, 'Undo remains available until finalization is chosen'
    toast.locator('[data-action="finalize-delete"]').click()
    page.wait_for_function('window.__cleanupCalls.length === 1')
    assert page.locator('.toast-undo').count() == 0
    assert page.evaluate("window.EmbeddedLearningApp.getState().notes.some(note => note.id === 'note-finalize')") is False
    assert page.evaluate('window.__cleanupCalls[0]') == [finalize_ref]
    assert page.locator('#toast-root').get_by_text('24 小时延迟回收').count() >= 1
    assert not errors, errors
    print('PASS: Chromium verified regular Undo restores content without GC; immediate finalization ends Undo now and schedules remote media through the delayed GC API.')
    browser.close()
