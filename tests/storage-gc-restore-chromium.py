#!/usr/bin/env python3
"""Chromium UI regression for single and bulk Storage GC queue restore."""
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
html = (ROOT / 'index.html').read_text(encoding='utf-8')
html = html.replace('<link rel="stylesheet" href="./styles.css?v=21.0.9" />', '')
for src in ['./workspace-schema.js?v=21.0.9', './media-store.js?v=21.0.9', './backup-archive.js?v=21.0.9', './app.js?v=21.0.9', './sync-config.js?v=21.0.9', 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0', './sync-client.js?v=21.0.9']:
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
      const data = { version: 4, profileName: '恢复测试', records: [], resources: [], notes: [], resourceFilter: '全部' };
      const store = new Map([['embedded-lab-workspace-v1', JSON.stringify(data)]]);
      Object.defineProperty(window, 'localStorage', { configurable: true, value: {
        getItem: key => store.has(key) ? store.get(key) : null,
        setItem: (key, value) => store.set(key, String(value)),
        removeItem: key => store.delete(key), clear: () => store.clear()
      }});
      Object.defineProperty(window, 'sessionStorage', { configurable: true, value: {
        getItem: () => null, setItem: () => {}, removeItem: () => {}, clear: () => {}
      }});
      window.__queue = [`${userId}/single-restore.pdf`].map((path, i) => ({ path, name: path.split('/').pop(), size: 2048 + i, scheduledAt: new Date().toISOString(), deleteAfter: Date.now() + 3600000 }));
      window.__restored = 0;
      window.__scanCalls = 0;
      window.__restoreBatches = [];
      window.__confirmMessage = '';
      window.confirm = message => { window.__confirmMessage = String(message); return true; };
      const makeReport = () => ({
        userId, totalObjects: window.__queue.length + window.__restored,
        totalBytes: window.__queue.reduce((n, item) => n + item.size, 0),
        referencedObjects: 0, referencedBytes: 0,
        queuedObjects: window.__queue.length, queuedBytes: window.__queue.reduce((n, item) => n + item.size, 0),
        restoredObjects: window.__restored, restoredBytes: window.__restored * 2048,
        orphanObjects: 0, orphanBytes: 0, orphanPaths: [],
        queuedPaths: window.__queue.map(item => item.path), queuedItems: window.__queue.slice(),
        scannedAt: new Date().toISOString()
      });
      window.EmbeddedSync = {
        getConfig: () => ({ url: 'https://example.supabase.co', publishableKey: 'test-public-key' }),
        getStatus: () => ({ user: { id: userId, email: 'gc@example.test' }, mode: 'linked' }),
        scanStorageCleanup: async () => { window.__scanCalls++; return makeReport(); },
        restoreQueuedMedia: async batch => {
          window.__restoreBatches.push(batch.slice());
          const set = new Set(batch);
          const found = window.__queue.filter(item => set.has(item.path));
          window.__queue = window.__queue.filter(item => !set.has(item.path));
          window.__restored += found.length;
          return { restoredObjects: found.length, missingObjects: 0, dequeuedObjects: found.length, durable: true };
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
    row = page.locator('.storage-gc-item').filter(has_text='single-restore.pdf')
    assert row.count() == 1
    row.locator('[data-action="restore-queued-storage"]').click()
    page.wait_for_function('window.__restoreBatches.length === 1 && window.__scanCalls === 2')
    assert page.evaluate('window.__restoreBatches[0]') == ['11111111-1111-4111-8111-111111111111/single-restore.pdf']
    assert page.locator('.storage-gc-item').count() == 0
    assert page.locator('#storage-cleanup-panel').get_by_text('已恢复保留').count() == 1

    # Exercise the bulk confirmation and every batch boundary with 205 entries.
    page.evaluate('''() => {
      const userId = '11111111-1111-4111-8111-111111111111';
      window.__queue = Array.from({ length: 205 }, (_, i) => {
        const path = `${userId}/bulk-restore-${String(i + 1).padStart(3, '0')}.pdf`;
        return { path, name: path.split('/').pop(), size: 1024, scheduledAt: new Date().toISOString(), deleteAfter: Date.now() + 3600000 };
      });
      window.__restored = 0;
      window.__restoreBatches = [];
    }''')
    page.locator('[data-action="scan-storage"]').click()
    page.wait_for_function('window.__scanCalls === 3')
    bulk = page.locator('[data-action="restore-all-queued-storage"]')
    assert bulk.count() == 1 and '205' in bulk.inner_text()
    bulk.click()
    page.wait_for_function('window.__restoreBatches.length === 3 && window.__scanCalls === 4')
    sizes = page.evaluate('window.__restoreBatches.map(batch => batch.length)')
    assert sizes == [100, 100, 5], sizes
    flattened = page.evaluate('window.__restoreBatches.flat()')
    assert len(flattened) == 205 and len(set(flattened)) == 205
    warning = page.evaluate('window.__confirmMessage')
    assert '全部 205 个附件' in warning
    assert '不会恢复已经删除的知识卡片' in warning
    assert page.locator('.storage-gc-item').count() == 0
    assert page.locator('#storage-cleanup-panel').get_by_text('已恢复保留').count() == 1
    assert page.locator('#toast-root').get_by_text('回收队列恢复完成').count() >= 1
    assert not errors, errors
    print('PASS: Chromium verified single restore, bulk restore confirmation, 205 items in [100, 100, 5] batches, and restored-object summary.')
    browser.close()
