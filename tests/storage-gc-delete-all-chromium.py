#!/usr/bin/env python3
"""Chromium interaction regression for deleting every queued Storage object in batches."""
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
html = (ROOT / 'index.html').read_text(encoding='utf-8')
html = html.replace('<link rel="stylesheet" href="./styles.css?v=21.0.14" />', '')
for src in ['./workspace-schema.js?v=21.0.14', './media-store.js?v=21.0.14', './backup-archive.js?v=21.0.14', './app.js?v=21.0.14', './sync-config.js?v=21.0.14', 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0', './sync-client.js?v=21.0.14']:
    html = html.replace(f'<script src="{src}"></script>', '')

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, executable_path='/usr/bin/chromium', args=['--no-sandbox', '--disable-dev-shm-usage'])
    page = browser.new_page(viewport={"width": 1440, "height": 1000})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.set_content(html, wait_until='domcontentloaded')
    page.add_style_tag(path=str(ROOT / 'styles.css'))
    page.evaluate('''() => {
      const userId = '11111111-1111-4111-8111-111111111111';
      const data = { version: 4, profileName: '批量回收测试', records: [], resources: [], notes: [], resourceFilter: '全部' };
      const store = new Map([['embedded-lab-workspace-v1', JSON.stringify(data)]]);
      Object.defineProperty(window, 'localStorage', { configurable: true, value: {
        getItem: key => store.has(key) ? store.get(key) : null,
        setItem: (key, value) => store.set(key, String(value)),
        removeItem: key => store.delete(key), clear: () => store.clear()
      }});
      Object.defineProperty(window, 'sessionStorage', { configurable: true, value: {
        getItem: () => null, setItem: () => {}, removeItem: () => {}, clear: () => {}
      }});
      const paths = Array.from({ length: 205 }, (_, i) => `${userId}/bulk-${String(i + 1).padStart(3, '0')}.pdf`);
      const queuedItems = paths.map((path, i) => ({
        path, name: path.split('/').pop(), size: 1024 + i,
        scheduledAt: new Date().toISOString(), deleteAfter: Date.now() + 3600000
      }));
      const report = () => ({
        userId, totalObjects: paths.length, totalBytes: queuedItems.reduce((n, x) => n + x.size, 0),
        referencedObjects: 0, referencedBytes: 0, queuedObjects: paths.length,
        queuedBytes: queuedItems.reduce((n, x) => n + x.size, 0), orphanObjects: 0, orphanBytes: 0,
        orphanPaths: [], queuedPaths: paths.slice(), queuedItems: queuedItems.slice(), scannedAt: new Date().toISOString()
      });
      window.__scanCalls = 0;
      window.__batches = [];
      window.__confirmMessage = '';
      window.confirm = message => { window.__confirmMessage = String(message); return true; };
      window.EmbeddedSync = {
        getConfig: () => ({ url: 'https://example.supabase.co', publishableKey: 'test-public-key' }),
        getStatus: () => ({ user: { id: userId, email: 'gc@example.test' }, mode: 'linked' }),
        scanStorageCleanup: async () => {
          window.__scanCalls++;
          if (window.__scanCalls === 1) return report();
          return { ...report(), totalObjects: 0, totalBytes: 0, queuedObjects: 0, queuedBytes: 0, queuedPaths: [], queuedItems: [] };
        },
        deleteQueuedMediaImmediately: async batch => {
          window.__batches.push(batch.slice());
          return { deletedObjects: batch.length, deletedBytes: batch.length * 1024, protectedObjects: 0 };
        }
      };
    }''')
    page.add_script_tag(content=(ROOT / 'workspace-schema.js').read_text(encoding='utf-8'))
    page.add_script_tag(content=(ROOT / 'media-store.js').read_text(encoding='utf-8'))
    page.add_script_tag(content=(ROOT / 'backup-archive.js').read_text(encoding='utf-8'))
    page.add_script_tag(content=(ROOT / 'app.js').read_text(encoding='utf-8'))

    page.locator('.nav-item[data-action="navigate"][data-page="settings"]').click()
    page.locator('[data-action="scan-storage"]').click()
    page.wait_for_function('window.__scanCalls === 1')
    bulk = page.locator('[data-action="delete-all-queued-storage-now"]')
    assert bulk.count() == 1
    assert '205' in bulk.inner_text()
    assert page.locator('.storage-gc-item').count() == 100
    bulk.click()
    page.wait_for_function('window.__batches.length === 3 && window.__scanCalls === 2')
    sizes = page.evaluate('window.__batches.map(batch => batch.length)')
    assert sizes == [100, 100, 5], sizes
    flattened = page.evaluate('window.__batches.flat()')
    assert len(flattened) == 205 and len(set(flattened)) == 205
    warning = page.evaluate('window.__confirmMessage')
    assert '全部 205 个附件' in warning
    assert '其他尚未同步的离线设备引用无法被检测' in warning
    assert page.locator('.storage-gc-item').count() == 0
    assert not errors, errors
    print('PASS: Chromium deleted all 205 queued items in [100, 100, 5] batches and refreshed the queue.')
    browser.close()
