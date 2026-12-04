from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
html = (ROOT / 'index.html').read_text(encoding='utf-8')
html = html.replace('<link rel="stylesheet" href="./styles.css?v=21.0.15" />', '')
for src in ['./workspace-schema.js?v=21.0.15', './media-store.js?v=21.0.15', './backup-archive.js?v=21.0.15', './app.js?v=21.0.15', './sync-config.js?v=21.0.15', 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0', './sync-client.js?v=21.0.15']:
    html = html.replace(f'<script src="{src}"></script>', '')

queued_path = '11111111-1111-4111-8111-111111111111/old-document.pdf'

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, executable_path='/usr/bin/chromium', args=['--no-sandbox', '--disable-dev-shm-usage'])
    page = browser.new_page(viewport={"width": 1440, "height": 1000})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.set_content(html, wait_until='domcontentloaded')
    page.add_style_tag(path=str(ROOT / 'styles.css'))
    page.evaluate("""({queuedPath}) => {
      const data = { version: 4, profileName: 'GC 测试', records: [], resources: [], notes: [], resourceFilter: '全部' };
      const store = new Map([['embedded-lab-workspace-v1', JSON.stringify(data)]]);
      Object.defineProperty(window, 'localStorage', { configurable: true, value: {
        getItem: key => store.has(key) ? store.get(key) : null,
        setItem: (key, value) => store.set(key, String(value)),
        removeItem: key => store.delete(key), clear: () => store.clear()
      }});
      Object.defineProperty(window, 'sessionStorage', { configurable: true, value: {
        getItem: () => null, setItem: () => {}, removeItem: () => {}, clear: () => {}
      }});
      window.__scanCalls = 0;
      window.__deleteCalls = [];
      window.__confirmMessage = '';
      window.confirm = message => { window.__confirmMessage = String(message); return true; };
      const report = () => ({
        userId: '11111111-1111-4111-8111-111111111111', totalObjects: 1, totalBytes: 8192,
        referencedObjects: 0, referencedBytes: 0, queuedObjects: 1, queuedBytes: 8192,
        orphanObjects: 0, orphanBytes: 0, orphanPaths: [], queuedPaths: [queuedPath],
        queuedItems: [{ path: queuedPath, name: 'old-document.pdf', size: 8192, scheduledAt: new Date().toISOString(), deleteAfter: Date.now() + 3600000 }],
        scannedAt: new Date().toISOString()
      });
      window.EmbeddedSync = {
        getConfig: () => ({ url: 'https://example.supabase.co', publishableKey: 'test-public-key' }),
        getStatus: () => ({ user: { id: '11111111-1111-4111-8111-111111111111', email: 'gc@example.test' }, mode: 'linked' }),
        scanStorageCleanup: async () => { window.__scanCalls++; return window.__scanCalls === 1 ? report() : { ...report(), totalObjects: 0, totalBytes: 0, queuedObjects: 0, queuedBytes: 0, queuedPaths: [], queuedItems: [] }; },
        deleteQueuedMediaImmediately: async paths => { window.__deleteCalls.push(paths); return { deletedObjects: 1, deletedBytes: 8192, protectedObjects: 0 }; }
      };
    }""", {"queuedPath": queued_path})
    page.add_script_tag(content=(ROOT / 'workspace-schema.js').read_text(encoding='utf-8'))
    page.add_script_tag(content=(ROOT / 'media-store.js').read_text(encoding='utf-8'))
    page.add_script_tag(content=(ROOT / 'backup-archive.js').read_text(encoding='utf-8'))
    page.add_script_tag(content=(ROOT / 'app.js').read_text(encoding='utf-8'))

    page.locator('.nav-item[data-action="navigate"][data-page="settings"]').click()
    page.locator('[data-action="scan-storage"]').click()
    page.wait_for_function('window.__scanCalls === 1')
    row = page.locator('.storage-gc-item').filter(has_text='old-document.pdf')
    assert row.count() == 1
    row.locator('[data-action="delete-queued-storage-now"]').click()
    page.wait_for_function('window.__deleteCalls.length === 1 && window.__scanCalls === 2')
    assert page.evaluate('window.__deleteCalls[0]') == [queued_path]
    warning = page.evaluate('window.__confirmMessage')
    assert '立即永久删除' in warning
    assert '其他尚未同步的离线设备引用无法被检测' in warning
    assert page.locator('.storage-gc-item').count() == 0
    assert not errors, errors
    print('PASS: Chromium verified queued-file immediate delete confirmation, API action, refresh, and no runtime errors.')
    browser.close()
