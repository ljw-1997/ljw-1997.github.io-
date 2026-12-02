from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
html = (ROOT / 'index.html').read_text(encoding='utf-8')
html = html.replace('<link rel="stylesheet" href="./styles.css" />', '')
for src in ['./workspace-schema.js', './app.js', './sync-config.js', 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0', './sync-client.js']:
    html = html.replace(f'<script src="{src}"></script>', '')

ref_removed = 'supabase-storage://knowledge-media/11111111-1111-4111-8111-111111111111/removed.pdf'
ref_shared = 'supabase-storage://knowledge-media/11111111-1111-4111-8111-111111111111/shared.png'

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, executable_path='/usr/bin/chromium', args=['--no-sandbox', '--disable-dev-shm-usage'])
    page = browser.new_page(viewport={"width": 1440, "height": 1000})
    page_errors = []
    page.on('pageerror', lambda error: page_errors.append(str(error)))
    page.set_content(html, wait_until='domcontentloaded')
    page.add_style_tag(path=str(ROOT / 'styles.css'))
    page.evaluate("""({refRemoved, refShared}) => {
      const data = { version: 4, profileName: '附件清理测试', records: [], resources: [], resourceFilter: '全部', notes: [
        { id: 'note-remove', title: '待清理附件卡片', category: '测试', createdAt: '2026-12-02T00:00:00.000Z', content: `<p>保留文本 <a class="rich-attachment" href="${refRemoved}" download="removed.pdf">孤立附件</a> <a class="rich-attachment" href="${refShared}" download="shared.png">共享附件</a></p>` },
        { id: 'note-shared', title: '引用共享附件的另一张卡片', category: '测试', createdAt: '2026-12-02T00:00:00.000Z', content: `<p><a class="rich-attachment" href="${refShared}" download="shared.png">共享附件</a></p>` }
      ]};
      const store = new Map([['embedded-lab-workspace-v1', JSON.stringify(data)]]);
      Object.defineProperty(window, 'localStorage', { configurable: true, value: {
        getItem: key => store.has(key) ? store.get(key) : null,
        setItem: (key, value) => store.set(key, String(value)),
        removeItem: key => store.delete(key), clear: () => store.clear()
      }});
      Object.defineProperty(window, 'sessionStorage', { configurable: true, value: {
        getItem: () => null, setItem: () => {}, removeItem: () => {}, clear: () => {}
      }});
      window.confirm = () => true;
      window.__cleanupCalls = [];
      window.EmbeddedSync = {
        onLocalSave() {},
        cleanupRemovedMedia: async references => {
          const currentState = window.EmbeddedLearningApp.getState();
          const serialized = JSON.stringify(currentState);
          const deleted = references.filter(reference => !serialized.includes(reference));
          const skippedReferenced = references.filter(reference => serialized.includes(reference));
          window.__cleanupCalls.push({ references, deleted, skippedReferenced, activeEditors: document.querySelectorAll('[data-rich-editor]').length });
          return { deletedObjects: deleted.length, skippedReferenced: skippedReferenced.length };
        }
      };
    }""", {'refRemoved': ref_removed, 'refShared': ref_shared})
    page.add_script_tag(content=(ROOT / 'workspace-schema.js').read_text(encoding='utf-8'))
    page.add_script_tag(content=(ROOT / 'app.js').read_text(encoding='utf-8'))

    page.locator('.nav-item[data-action="navigate"][data-page="knowledge"]').click()
    page.locator('[data-action="edit-note"][data-id="note-remove"]').click()
    editor = page.locator('#modal-root [data-rich-editor]')
    assert editor.count() == 1
    editor.locator('a.rich-attachment').filter(has_text='孤立附件').evaluate('(node) => node.remove()')
    # Remove the shared reference from this card as well; the other card must keep it alive.
    editor.locator('a.rich-attachment').filter(has_text='共享附件').evaluate('(node) => node.remove()')
    page.locator('#modal-root button[type="submit"]').click()

    page.wait_for_function('window.__cleanupCalls.length === 1')
    call = page.evaluate('window.__cleanupCalls[0]')
    assert sorted(call['references']) == sorted([ref_removed, ref_shared]), call
    assert call['deleted'] == [ref_removed], call
    assert call['skippedReferenced'] == [ref_shared], call
    assert call['activeEditors'] == 0, call
    saved = page.evaluate("() => JSON.stringify(window.EmbeddedLearningApp.getState())")
    assert ref_removed not in saved
    assert ref_shared in saved
    assert not page_errors, page_errors
    print('PASS: Chromium verified removed attachment cleanup after save and retained an attachment still referenced by another card.')
    browser.close()
