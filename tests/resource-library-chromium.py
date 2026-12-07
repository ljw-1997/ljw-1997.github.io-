from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
html = (ROOT / 'index.html').read_text(encoding='utf-8')
html = html.replace('<link rel="stylesheet" href="./styles.css" />', '')
for src in ['./workspace-schema.js', './app.js', './sync-config.js', 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0', './sync-client.js']:
    html = html.replace(f'<script src="{src}"></script>', '')

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, executable_path='/usr/bin/chromium', args=['--no-sandbox', '--disable-dev-shm-usage'])
    page = browser.new_page(viewport={"width": 1440, "height": 1000})
    page_errors = []
    page.on('pageerror', lambda error: page_errors.append(str(error)))
    page.set_content(html, wait_until='domcontentloaded')
    page.add_style_tag(path=str(ROOT / 'styles.css'))
    page.evaluate("""() => {
      const data = { version: 4, profileName: '测试用户', records: [], resources: [
        { id: 'test-resource-1', title: '测试资源文档', url: 'https://example.com/docs', category: '官方文档', tag: 'TEST', desc: '资源详情内容', createdAt: '2026-12-01T09:00:00.000Z' },
        { id: 'test-resource-2', title: '共享标签资源二', url: 'https://example.com/two', category: '工作工具', tag: 'SHARED', desc: '共享标签测试', createdAt: '2026-12-02T09:00:00.000Z' },
        { id: 'test-resource-3', title: '共享标签资源三', url: 'https://example.com/three', category: '资料与教程', tag: 'SHARED', desc: '共享标签测试', createdAt: '2026-12-03T09:00:00.000Z' }
      ], notes: [], resourceFilter: '全部' };
      const store = new Map([['embedded-lab-workspace-v1', JSON.stringify(data)]]);
      Object.defineProperty(window, 'localStorage', { configurable: true, value: {
        getItem: key => store.has(key) ? store.get(key) : null,
        setItem: (key, value) => store.set(key, String(value)),
        removeItem: key => store.delete(key),
        clear: () => store.clear()
      }});
      Object.defineProperty(window, 'sessionStorage', { configurable: true, value: {
        getItem: () => null, setItem: () => {}, removeItem: () => {}, clear: () => {}
      }});
      window.confirm = () => true;
    }""")
    page.add_script_tag(content=(ROOT / 'workspace-schema.js').read_text(encoding='utf-8'))
    page.add_script_tag(content=(ROOT / 'app.js').read_text(encoding='utf-8'))

    page.locator('.nav-item[data-action="navigate"][data-page="resources"]').click()
    assert page.locator('[data-action="resource-tag-filter"][data-tag="TEST"]').count() == 1
    assert page.locator('[data-action="resource-tag-filter"][data-tag="SHARED"]').count() == 1
    page.locator('[data-action="resource-tag-filter"][data-tag="TEST"]').click()
    assert page.locator('.resource-grid .resource-card').count() == 1
    page.locator('[data-action="view-resource"][data-id="test-resource-1"]').click()
    page.locator('#modal-root [role="dialog"]').wait_for()
    assert page.locator('#modal-root [role="dialog"]').count() == 1
    assert page.locator('#modal-root').get_by_text('资源详情内容').count() == 1
    assert page.locator('#modal-root a.resource-detail-url').get_attribute('href') == 'https://example.com/docs'

    page.locator('#modal-root [data-action="edit-resource"]').click()
    form = page.locator('#modal-root form[data-form="resource-edit"]')
    form.locator('input[name="title"]').fill('已修改的资源标题')
    form.locator('textarea[name="desc"]').fill('更新后的说明')
    page.locator('#modal-root button[type="submit"][form]').click()
    assert page.locator('#modal-root').get_by_text('已修改的资源标题').count() == 1
    assert page.locator('#modal-root').get_by_text('更新后的说明').count() == 1

    page.locator('#modal-root [data-action="delete-item"][data-type="resource"]').click()
    page.locator('#modal-root [role="dialog"]').wait_for(state='detached', timeout=3000)
    assert page.locator('#modal-root [role="dialog"]').count() == 0
    assert page.locator('.resource-grid .resource-card').count() == 2, 'deleting a tag owner clears the stale filter and reveals surviving resources'
    assert page.locator('[data-action="resource-tag-filter"][data-tag="TEST"]').count() == 0, 'orphan tag must disappear after its last resource is deleted'
    assert page.locator('[data-action="resource-tag-filter"][data-tag="SHARED"]').count() == 1, 'tag used by other resources must remain'
    page.locator('[data-action="resource-tag-filter"][data-tag="SHARED"]').click()
    assert page.locator('.resource-grid .resource-card').count() == 2
    assert not page_errors, page_errors
    print('PASS: Chromium verified resource CRUD, tag filtering, orphan-tag cleanup, shared-tag retention, and no runtime errors.')
    browser.close()
