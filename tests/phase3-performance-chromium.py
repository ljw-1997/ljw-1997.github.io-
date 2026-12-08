#!/usr/bin/env python3
"""Chromium verifies page/modal render isolation and real Worker ZIP CRC execution."""
from pathlib import Path
import re
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
HTML = (ROOT / 'index.html').read_text(encoding='utf-8')
HTML = re.sub(r'<link\b[^>]*href="\./styles\.css[^\"]*"[^>]*>', '', HTML)
HTML = re.sub(r'<script\b[^>]*\bsrc="[^"]+"[^>]*>\s*</script>', '', HTML)
CSS = (ROOT / 'styles.css').read_text(encoding='utf-8')
SCHEMA = (ROOT / 'workspace-schema.js').read_text(encoding='utf-8')
APP = (ROOT / 'app.js').read_text(encoding='utf-8')
ARCHIVE = (ROOT / 'backup-archive.js').read_text(encoding='utf-8')
CRC_WORKER = (ROOT / 'backup-crc-worker.js').read_text(encoding='utf-8')

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, executable_path='/usr/bin/chromium', args=['--no-sandbox', '--disable-dev-shm-usage'])
    page = browser.new_page(viewport={'width': 1440, 'height': 1000})
    page_errors = []
    page.on('pageerror', lambda error: page_errors.append(str(error)))
    page.set_content(HTML, wait_until='domcontentloaded')
    page.add_style_tag(content=CSS)
    page.evaluate(r"""() => {
      const seed = {
        version: 5, profileName: '阶段三回归',
        records: [{ id: 'phase3-record', title: '选中日期刷新验证', date: '2026-12-01', domain: '工作', minutes: 25, category: '', content: '', nextStep: '', createdAt: '2026-12-01T10:00:00.000Z' }],
        resources: [], notes: [], resourceFilter: '全部',
        ledgerPeople: [], ledgerCategories: [], ledgerItems: [], ledgerTransactions: []
      };
      const storage = new Map([['embedded-lab-workspace-v1', JSON.stringify(seed)]]);
      const makeStorage = map => ({
        getItem: key => map.has(key) ? map.get(key) : null,
        setItem: (key, value) => map.set(String(key), String(value)),
        removeItem: key => map.delete(key), clear: () => map.clear(),
        key: index => Array.from(map.keys())[index] || null,
        get length() { return map.size; }
      });
      Object.defineProperty(window, 'localStorage', { configurable: true, value: makeStorage(storage) });
      Object.defineProperty(window, 'sessionStorage', { configurable: true, value: makeStorage(new Map()) });
      window.confirm = () => true;
    }""")
    page.add_script_tag(content=SCHEMA)

    # The sandbox blocks HTTP/file navigation. For this browser regression only,
    # route the archive's resolved same-origin Worker URL to a Blob containing the
    # exact shipped worker source; the browser still executes it in a real Worker.
    page.evaluate(r"""source => {
      const NativeWorker = window.Worker;
      Object.defineProperty(document, 'currentScript', {
        configurable: true,
        get: () => ({ src: 'https://zhixing.test/backup-archive.js?v=21.2.10' })
      });
      window.__phase3WorkerSource = source;
      window.Worker = class {
        constructor(url) {
          window.__phase3WorkerRequestedUrl = String(url);
          const blobUrl = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
          this._worker = new NativeWorker(blobUrl);
        }
        set onmessage(handler) { this._worker.onmessage = handler; }
        set onerror(handler) { this._worker.onerror = handler; }
        postMessage(message) { this._worker.postMessage(message); }
        terminate() { this._worker.terminate(); }
      };
    }""", CRC_WORKER)
    page.add_script_tag(content=ARCHIVE)
    page.evaluate("delete document.currentScript")
    page.add_script_tag(content=APP)
    page.wait_for_selector('#main .page-head')

    # Opening and closing a modal should preserve the existing page subtree.
    page.evaluate("window.__phase3MainChild = document.querySelector('#main').firstElementChild")
    page.locator('#main [data-action="open-modal"][data-modal="record-create"]').first.click()
    page.wait_for_selector('#modal-root [role="dialog"]')
    same_after_open = page.evaluate("window.__phase3MainChild === document.querySelector('#main').firstElementChild")
    assert same_after_open, 'opening a modal unexpectedly rebuilt the main page DOM'
    page.locator('#modal-root [data-action="close-modal"]').first.click()
    page.wait_for_selector('#modal-root [role="dialog"]', state='detached')
    same_after_close = page.evaluate("window.__phase3MainChild === document.querySelector('#main').firstElementChild")
    assert same_after_close, 'closing a modal unexpectedly rebuilt the main page DOM'

    # Page navigation remains a full render and updates the current page.
    page.evaluate("window.__phase3BeforeNavigation = document.querySelector('#main').firstElementChild")
    page.locator('.nav-item[data-page="records"]').click()
    page.wait_for_function("document.querySelector('#main').dataset.page === 'records'")
    changed_on_navigation = page.evaluate("window.__phase3BeforeNavigation !== document.querySelector('#main').firstElementChild")
    assert changed_on_navigation, 'page navigation did not rebuild the requested page content'

    # Opening a record from its calendar changes the selected day, so this path
    # must retain the full render rather than using the modal-only fast path.
    page.evaluate("window.__phase3RecordsBeforeOpen = document.querySelector('#main').firstElementChild")
    page.locator('#main [data-action="view-record"][data-id="phase3-record"]').first.click()
    page.wait_for_selector('#modal-root [role="dialog"]')
    selected_date_refreshed = page.evaluate("window.__phase3RecordsBeforeOpen !== document.querySelector('#main').firstElementChild && document.querySelector('#main .record-day-list')?.innerText.includes('选中日期刷新验证')")
    assert selected_date_refreshed, 'opening a record on the records page failed to refresh the selected-day panel'
    page.locator('#modal-root [data-action="close-modal"]').first.click()
    page.wait_for_selector('#modal-root [role="dialog"]', state='detached')

    # Exercise archive create/read. Both CRC calculations pass through the actual
    # shipped worker algorithm, while fallback remains covered by Node tests.
    archive_result = page.evaluate(r"""async () => {
      const bytes = new Uint8Array(2 * 1024 * 1024 + 37);
      for (let index = 0; index < bytes.length; index++) bytes[index] = (index * 17 + 11) % 256;
      const zip = await window.EmbeddedBackupArchive.createZip([
        { name: 'manifest.json', data: '{"version":1}' },
        { name: 'media/payload.bin', data: new Blob([bytes]) }
      ]);
      const files = await window.EmbeddedBackupArchive.readZip(zip);
      const payload = new Uint8Array(await files.get('media/payload.bin').arrayBuffer());
      let mismatch = payload.length !== bytes.length;
      for (let index = 0; !mismatch && index < bytes.length; index++) mismatch = payload[index] !== bytes[index];
      return { zipSize: zip.size, mismatch, manifest: await files.get('manifest.json').text() };
    }""")
    assert archive_result['mismatch'] is False, archive_result
    assert archive_result['manifest'] == '{"version":1}', archive_result
    assert archive_result['zipSize'] > 2 * 1024 * 1024, archive_result
    worker_url = page.evaluate('window.__phase3WorkerRequestedUrl')
    assert worker_url.endswith('/backup-crc-worker.js?v=21.2.10'), worker_url
    assert not page_errors, page_errors
    browser.close()
    print('PASS: modal open/close preserved page DOM; navigation still performed a full render; ZIP create/read executed the shipped CRC algorithm in a real Worker and remained byte-identical.')
