#!/usr/bin/env python3
"""Chromium regression tests for V21.0.5 fixes."""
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
    'version': 4,
    'profileName': 'V21.0.5 回归测试',
    'records': [],
    'resources': [],
    'resourceFilter': '全部',
    'notes': [{
        'id': 'note-format',
        'title': '六段字号测试',
        'category': '回归测试',
        'createdAt': '2026-12-04T00:00:00.000Z',
        'content': '<p>Alpha Bravo Charlie Delta Echo Foxtrot</p>'
    }]
}
REF = 'supabase-storage://knowledge-media/11111111-1111-4111-8111-111111111111/draft.txt'


def boot_page(browser, state=None, with_sync=False):
    page = browser.new_page(viewport={'width': 1440, 'height': 1000})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.set_content(HTML, wait_until='domcontentloaded')
    page.add_style_tag(content=CSS)
    page.evaluate("""({state, withSync, ref}) => {
      const store = new Map([['embedded-lab-workspace-v1', JSON.stringify(state)]]);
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
      window.__uploadCalls = [];
      if (withSync) {
        window.EmbeddedSync = {
          onLocalSave() {},
          getStatus: () => ({ mode: 'linked', user: { id: '11111111-1111-4111-8111-111111111111' } }),
          uploadMediaFile: async (file, mime) => {
            window.__uploadCalls.push({ name: file.name, mime });
            return ref;
          },
          cleanupRemovedMedia: async references => {
            const state = window.EmbeddedLearningApp.getState();
            const serialized = JSON.stringify(state);
            const activeRefs = window.EmbeddedLearningApp.getActiveEditorStorageMediaReferences();
            const deleted = references.filter(reference => !serialized.includes(reference) && !activeRefs.includes(reference));
            const skippedReferenced = references.filter(reference => !deleted.includes(reference));
            window.__cleanupCalls.push({ references, deleted, skippedReferenced, activeEditors: document.querySelectorAll('[data-rich-editor]').length });
            return { deletedObjects: deleted.length, skippedReferenced: skippedReferenced.length };
          }
        };
      }
    }""", {'state': state or BASE_STATE, 'withSync': with_sync, 'ref': REF})
    page.add_script_tag(content=SCHEMA)
    page.add_script_tag(content=APP)
    return page, errors


def select_word(page, word):
    page.evaluate("""word => {
      const editor = document.querySelector('#modal-root [data-rich-editor]');
      if (!editor) throw new Error('Rich editor not found');
      const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
      let node = null;
      while ((node = walker.nextNode())) {
        const index = node.nodeValue.indexOf(word);
        if (index >= 0) {
          const range = document.createRange();
          range.setStart(node, index);
          range.setEnd(node, index + word.length);
          const selection = window.getSelection();
          selection.removeAllRanges();
          selection.addRange(range);
          editor._richSavedRange = range.cloneRange();
          return;
        }
      }
      throw new Error('Text run not found: ' + word);
    }""", word)


def measure_words(page, root_selector, words):
    return page.evaluate("""({rootSelector, words}) => {
      const root = document.querySelector(rootSelector);
      const output = {};
      for (const word of words) {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let node = null;
        while ((node = walker.nextNode())) if (node.nodeValue.includes(word)) break;
        if (!node) throw new Error('Could not find rendered word: ' + word);
        output[word] = Number.parseFloat(getComputedStyle(node.parentElement).fontSize);
      }
      return output;
    }""", {'rootSelector': root_selector, 'words': words})


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, executable_path='/usr/bin/chromium', args=['--no-sandbox', '--disable-dev-shm-usage'])

    # Case 1: six different font sizes remain unchanged across block-format changes and save.
    page, page_errors = boot_page(browser)
    words = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot']
    page.locator('.nav-item[data-action="navigate"][data-page="knowledge"]').click()
    page.locator('[data-action="edit-note"][data-id="note-format"]').click()
    size_select = page.locator('#modal-root [data-rich-select="fontSize"]')
    for word, size in zip(words, ['2', '3', '4', '5', '6', '7']):
        select_word(page, word)
        page.wait_for_timeout(30)
        if size_select.input_value() != size:
            size_select.select_option(value=size)
            page.wait_for_timeout(30)
    before = measure_words(page, '#modal-root [data-rich-editor]', words)
    assert len({round(value, 2) for value in before.values()}) == 6, before
    for block in ['H1', 'H2', 'H3', 'H4', 'BLOCKQUOTE', 'PRE']:
        select_word(page, 'Foxtrot')
        page.wait_for_timeout(20)
        page.locator('#modal-root [data-rich-select="formatBlock"]').select_option(value=block)
        page.wait_for_timeout(30)
        after = measure_words(page, '#modal-root [data-rich-editor]', words)
        assert all(abs(after[word] - before[word]) < 0.1 for word in words), {'block': block, 'before': before, 'after': after}
    assert page.locator('#modal-root [data-rich-editor] .rich-font-size-fixed').count() >= 1
    page.locator('#modal-root button[type="submit"]').click()
    page.wait_for_selector('#modal-root .knowledge-detail-body')
    saved = page.evaluate("() => window.EmbeddedLearningApp.getState().notes.find(note => note.id === 'note-format').content")
    assert 'rich-font-size-fixed' in saved, saved
    reopened_sizes = measure_words(page, '#modal-root .knowledge-detail-body', words)
    assert all(abs(reopened_sizes[word] - before[word]) < 0.1 for word in words), {'before': before, 'reopened': reopened_sizes}
    assert not page_errors, page_errors
    page.close()

    # Case 2: explicitly confirm deletion immediately without waiting for the undo timeout.
    page, page_errors = boot_page(browser)
    page.locator('.nav-item[data-action="navigate"][data-page="knowledge"]').click()
    page.locator('[data-action="delete-item"][data-type="note"][data-id="note-format"]').click()
    toast = page.locator('#toast-root .toast-undo')
    assert toast.count() == 1
    assert toast.locator('[data-action="undo-delete"]').count() == 1
    immediate = toast.locator('[data-action="delete-now"]')
    assert immediate.inner_text() == '立即删除'
    page.evaluate('window.__immediateDeleteAt = Date.now()')
    immediate.click()
    page.wait_for_function("document.querySelectorAll('#toast-root .toast-undo').length === 0")
    elapsed = page.evaluate('Date.now() - window.__immediateDeleteAt')
    assert elapsed < 1500, elapsed
    assert page.evaluate('window.EmbeddedLearningApp.getState().notes.length') == 0
    assert not page_errors, page_errors
    page.close()

    # Case 3: after upload, cancel editing; only the uncommitted media is reclaimed.
    page, page_errors = boot_page(browser, with_sync=True)
    page.locator('.nav-item[data-action="navigate"][data-page="knowledge"]').click()
    page.locator('[data-action="edit-note"][data-id="note-format"]').click()
    page.locator('#modal-root [data-rich-file-input="file"]').set_input_files({
        'name': 'draft.txt', 'mimeType': 'text/plain', 'buffer': b'draft attachment'
    })
    page.wait_for_function('window.__uploadCalls.length === 1')
    page.wait_for_selector('#modal-root .rich-editor-surface a.rich-attachment')
    active_refs = page.evaluate('window.EmbeddedLearningApp.getActiveEditorStorageMediaReferences()')
    assert REF in active_refs, active_refs
    page.locator('#modal-root [data-action="view-note"]').click()
    page.wait_for_function('window.__cleanupCalls.length === 1')
    call = page.evaluate('window.__cleanupCalls[0]')
    assert call['references'] == [REF], call
    assert call['deleted'] == [REF], call
    assert call['skippedReferenced'] == [], call
    assert call['activeEditors'] == 0, call
    assert page.evaluate("window.EmbeddedLearningApp.getState().notes[0].content") == BASE_STATE['notes'][0]['content']
    assert not page_errors, page_errors
    page.close()

    # Case 4: after successful save, the current workspace reference protects the uploaded object.
    page, page_errors = boot_page(browser, with_sync=True)
    page.locator('.nav-item[data-action="navigate"][data-page="knowledge"]').click()
    page.locator('[data-action="edit-note"][data-id="note-format"]').click()
    page.locator('#modal-root [data-rich-file-input="file"]').set_input_files({
        'name': 'draft.txt', 'mimeType': 'text/plain', 'buffer': b'draft attachment'
    })
    page.wait_for_function('window.__uploadCalls.length === 1')
    page.wait_for_selector('#modal-root .rich-editor-surface a.rich-attachment')
    page.locator('#modal-root button[type="submit"]').click()
    page.wait_for_function('window.__cleanupCalls.length === 1')
    call = page.evaluate('window.__cleanupCalls[0]')
    assert call['references'] == [REF], call
    assert call['deleted'] == [], call
    assert call['skippedReferenced'] == [REF], call
    assert REF in page.evaluate("window.EmbeddedLearningApp.getState().notes[0].content")
    assert not page_errors, page_errors
    page.close()


    # Case 5: closing the whole modal reclaims draft media only after the
    # modal exit transition has detached the rich editor from the document.
    page, page_errors = boot_page(browser, with_sync=True)
    page.locator('.nav-item[data-action="navigate"][data-page="knowledge"]').click()
    page.locator('[data-action="edit-note"][data-id="note-format"]').click()
    page.locator('#modal-root [data-rich-file-input="file"]').set_input_files({
        'name': 'close-modal-draft.txt', 'mimeType': 'text/plain', 'buffer': b'close modal draft'
    })
    page.wait_for_function('window.__uploadCalls.length === 1')
    page.wait_for_selector('#modal-root .rich-editor-surface a.rich-attachment')
    page.evaluate("document.querySelector('#modal-root [data-action=\"close-modal\"]').click()")
    page.wait_for_function('window.__cleanupCalls.length === 1')
    close_call = page.evaluate('window.__cleanupCalls[0]')
    assert close_call['references'] == [REF], close_call
    assert close_call['deleted'] == [REF], close_call
    assert close_call['activeEditors'] == 0, close_call
    assert page.evaluate("window.EmbeddedLearningApp.getState().notes[0].content") == BASE_STATE['notes'][0]['content']
    assert not page_errors, page_errors
    page.close()

    # Case 6: a file over the 50 MiB Free-plan cap is rejected before upload.
    page, page_errors = boot_page(browser, with_sync=True)
    page.locator('.nav-item[data-action="navigate"][data-page="knowledge"]').click()
    page.locator('[data-action="edit-note"][data-id="note-format"]').click()
    rejected = page.evaluate("""() => {
      const input = document.querySelector('#modal-root [data-rich-file-input="file"]');
      const file = new File(['x'], 'over-limit.txt', { type: 'text/plain' });
      Object.defineProperty(file, 'size', { configurable: true, value: 50 * 1024 * 1024 + 1 });
      const transfer = new DataTransfer();
      transfer.items.add(file);
      input.files = transfer.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return { size: file.size, limit: window.ZHIXING_STORAGE_LIMITS?.maxFileBytes || 50 * 1024 * 1024 };
    }""")
    assert rejected['size'] == rejected['limit'] + 1, rejected
    assert page.evaluate('window.__uploadCalls.length') == 0
    assert page.locator('#modal-root .rich-editor-surface a.rich-attachment').count() == 0
    assert '超过单文件上传上限 50 MB' in page.locator('#toast-root').inner_text()
    assert page.locator('#modal-root [data-rich-upload-status]').get_attribute('data-state') == 'error'
    assert not page_errors, page_errors
    page.close()

    browser.close()
    print('PASS: Chromium verified six-size block-format preservation, immediate deletion, draft-media cleanup, saved-media retention, modal-close cleanup and the 50 MiB upload cap.')
