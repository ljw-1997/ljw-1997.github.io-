#!/usr/bin/env python3
"""Chromium end-to-end checks for V21.1.0 undo and offline attachment safeguards."""
from pathlib import Path
import re
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
HTML = (ROOT / 'index.html').read_text(encoding='utf-8')
HTML = re.sub(r'<link\b[^>]*href="\./styles\.css[^"]*"[^>]*>', '', HTML)
HTML = re.sub(r'<script\b[^>]*\bsrc="[^"]+"[^>]*>\s*</script>', '', HTML)
CSS = (ROOT / 'styles.css').read_text(encoding='utf-8')
SCHEMA = (ROOT / 'workspace-schema.js').read_text(encoding='utf-8')
APP = (ROOT / 'app.js').read_text(encoding='utf-8')

BASE_STATE = {
    'version': 5,
    'profileName': 'V21.1.0 安全回归',
    'records': [],
    'resources': [],
    'notes': [{
        'id': 'note-safety', 'title': '数据安全测试卡片', 'category': '回归测试',
        'createdAt': '2026-12-07T00:00:00.000Z', 'content': '<p>保留内容</p>'
    }],
}


def boot_page(browser, state=None, undo_payload=None):
    page = browser.new_page(viewport={'width': 1440, 'height': 1000})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.set_content(HTML, wait_until='domcontentloaded')
    page.add_style_tag(content=CSS)
    page.evaluate("""({state, undoPayload}) => {
      const local = new Map([['embedded-lab-workspace-v1', JSON.stringify(state)]]);
      const session = new Map();
      if (undoPayload) session.set('embedded-lab-delete-undo-v2', undoPayload);
      Object.defineProperty(window, 'localStorage', { configurable: true, value: {
        getItem: key => local.has(key) ? local.get(key) : null,
        setItem: (key, value) => local.set(key, String(value)),
        removeItem: key => local.delete(key), clear: () => local.clear()
      }});
      Object.defineProperty(window, 'sessionStorage', { configurable: true, value: {
        getItem: key => session.has(key) ? session.get(key) : null,
        setItem: (key, value) => session.set(key, String(value)),
        removeItem: key => session.delete(key), clear: () => session.clear()
      }});
      window.confirm = () => true;
      window.__store = { local, session };
    }""", {'state': state or BASE_STATE, 'undoPayload': undo_payload})
    page.add_script_tag(content=SCHEMA)
    page.add_script_tag(content=APP)
    return page, errors


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, executable_path='/usr/bin/chromium', args=['--no-sandbox', '--disable-dev-shm-usage'])

    # Case 1: a just-deleted note remains undoable after app re-initialisation.
    page, errors = boot_page(browser)
    page.locator('.nav-item[data-action="navigate"][data-page="knowledge"]').click()
    page.locator('[data-action="delete-item"][data-type="note"][data-id="note-safety"]').click()
    page.wait_for_selector('#toast-root .toast-undo')
    after_delete = page.evaluate("""() => ({
      state: window.EmbeddedLearningApp.getState(),
      undo: window.sessionStorage.getItem('embedded-lab-delete-undo-v2')
    })""")
    assert after_delete['state']['notes'] == [], after_delete
    assert after_delete['undo'], 'deletion must persist an undo queue'

    # Recreate the page with the exact persisted local and session state, like a reload.
    page, reload_errors = boot_page(browser, after_delete['state'], after_delete['undo'])
    page.wait_for_selector('#toast-root .toast-undo')
    page.locator('#toast-root .toast-undo [data-action="undo-delete"]').click()
    page.wait_for_function("window.EmbeddedLearningApp.getState().notes.some(note => note.id === 'note-safety')")
    assert page.evaluate("window.EmbeddedLearningApp.getState().notes.length") == 1
    assert not errors + reload_errors, errors + reload_errors
    page.close()

    # Case 2: an offline attachment just over 256 KiB is rejected before FileReader.
    page, errors = boot_page(browser)
    page.locator('.nav-item[data-action="navigate"][data-page="knowledge"]').click()
    page.locator('[data-action="edit-note"][data-id="note-safety"]').click()
    rejected = page.evaluate("""() => {
      const input = document.querySelector('#modal-root [data-rich-file-input="file"]');
      const file = new File(['x'], 'offline-large.pdf', { type: 'application/pdf' });
      Object.defineProperty(file, 'size', { configurable: true, value: 256 * 1024 + 1 });
      const transfer = new DataTransfer(); transfer.items.add(file); input.files = transfer.files;
      window.__fileReaderCreated = false;
      const NativeFileReader = window.FileReader;
      window.FileReader = function(...args) { window.__fileReaderCreated = true; return new NativeFileReader(...args); };
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return { readerCreated: window.__fileReaderCreated, state: window.EmbeddedLearningApp.getState() };
    }""")
    assert rejected['readerCreated'] is False, rejected
    assert page.locator('#toast-root').inner_text().find('256 KiB') >= 0
    assert rejected['state']['notes'][0]['content'] == BASE_STATE['notes'][0]['content']
    assert not errors, errors
    page.close()

    # Case 3: an offline attachment at the 256 KiB boundary inserts and saves as valid v5 data.
    page, errors = boot_page(browser)
    page.locator('.nav-item[data-action="navigate"][data-page="knowledge"]').click()
    page.locator('[data-action="edit-note"][data-id="note-safety"]').click()
    page.locator('#modal-root [data-rich-file-input="file"]').set_input_files({
        'name': 'offline-small.pdf', 'mimeType': 'application/pdf', 'buffer': b'x' * (256 * 1024)
    })
    page.wait_for_selector('#modal-root .rich-editor-surface a.rich-attachment')
    page.locator('#modal-root button[type="submit"]').click()
    page.wait_for_selector('#modal-root .knowledge-detail-body')
    result = page.evaluate("""() => ({
      issues: window.EmbeddedWorkspaceSchema.validate(window.EmbeddedLearningApp.getState()),
      contentLength: window.EmbeddedLearningApp.getState().notes[0].content.length,
      containsDataUrl: window.EmbeddedLearningApp.getState().notes[0].content.includes('data:application/pdf;base64,')
    })""")
    assert result['issues'] == [], result
    assert result['contentLength'] < 1000000, result
    assert result['containsDataUrl'] is True, result
    assert not errors, errors
    page.close()

    browser.close()
    print('PASS: Chromium verified undo restoration after reload, pre-FileReader rejection of oversized offline attachments, and Schema-valid save at the 256 KiB offline boundary.')
