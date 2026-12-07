#!/usr/bin/env python3
"""Chromium regression checks for draft-safe remote apply and attachment integrity."""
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

MEDIA_REF = 'supabase-storage://knowledge-media/11111111-1111-4111-8111-111111111111/knowledge.png'
BASE_STATE = {
    'version': 5,
    'profileName': '第一阶段回归',
    'records': [], 'resources': [],
    'notes': [{
        'id': 'note-race', 'title': '原始标题', 'category': '回归测试',
        'createdAt': '2026-12-07T00:00:00.000Z',
        'content': f'<p>附件引用保持完整</p><p><img src="{MEDIA_REF}" alt="知识附件"></p>'
    }],
}


def boot_page(browser):
    page = browser.new_page(viewport={'width': 1440, 'height': 1000})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.set_content(HTML, wait_until='domcontentloaded')
    page.add_style_tag(content=CSS)
    page.evaluate("""state => {
      const local = new Map([['embedded-lab-workspace-v1', JSON.stringify(state)]]);
      Object.defineProperty(window, 'localStorage', { configurable: true, value: {
        getItem: key => local.has(key) ? local.get(key) : null,
        setItem: (key, value) => local.set(key, String(value)),
        removeItem: key => local.delete(key), clear: () => local.clear()
      }});
      Object.defineProperty(window, 'sessionStorage', { configurable: true, value: {
        getItem: () => null, setItem: () => {}, removeItem: () => {}, clear: () => {}
      }});
      window.__localStore = local;
      window.confirm = () => true;
    }""", BASE_STATE)
    page.add_script_tag(content=SCHEMA)
    page.add_script_tag(content=APP)
    return page, errors


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, executable_path='/usr/bin/chromium', args=['--no-sandbox', '--disable-dev-shm-usage'])

    page, errors = boot_page(browser)
    page.locator('.nav-item[data-action="navigate"][data-page="knowledge"]').click()
    page.locator('[data-action="open-note"][data-id="note-race"]').click()
    page.locator('[data-action="edit-note"][data-id="note-race"]').last.click()
    assert page.evaluate('window.EmbeddedLearningApp.hasActiveDraft()') is True
    page.locator('#modal-root input[name="title"]').fill('本机尚未保存的草稿')

    remote_state = page.evaluate("""() => {
      const snapshot = window.EmbeddedLearningApp.getState();
      snapshot.notes[0].title = '另一台设备已保存的标题';
      snapshot.notes[0].content = snapshot.notes[0].content.replace('附件引用保持完整', '云端新正文');
      return snapshot;
    }""")
    guarded = page.evaluate("""remoteState => {
      try {
        window.EmbeddedLearningApp.applyRemoteState(remoteState);
        return { blocked: false, error: '' };
      } catch (error) {
        return { blocked: true, error: error.message };
      }
    }""", remote_state)
    assert guarded['blocked'] is True, guarded
    assert '尚未保存' in guarded['error'], guarded
    assert page.locator('#modal-root input[name="title"]').input_value() == '本机尚未保存的草稿'
    assert page.evaluate("window.EmbeddedLearningApp.getState().notes[0].title") == '原始标题'

    # Only an explicit remote-version decision may discard the current draft.
    page.evaluate("remoteState => window.EmbeddedLearningApp.applyRemoteState(remoteState, { discardDraft: true })", remote_state)
    assert page.evaluate("window.EmbeddedLearningApp.getState().notes[0].title") == '另一台设备已保存的标题'
    assert page.locator('#modal-root input[name="title"]').input_value() == '另一台设备已保存的标题'

    # Stable Supabase Storage references survive schema normalization and remote apply.
    media_check = page.evaluate("""() => {
      const state = window.EmbeddedLearningApp.getState();
      const normalized = window.EmbeddedLearningApp.normalizeWorkspaceState(state);
      const content = normalized.notes[0].content;
      return {
        containsReference: content.includes('supabase-storage://knowledge-media/'),
        containsExactObject: content.includes('knowledge.png'),
        issues: window.EmbeddedWorkspaceSchema.validate(state)
      };
    }""")
    assert media_check['containsReference'] is True, media_check
    assert media_check['containsExactObject'] is True, media_check
    assert media_check['issues'] == [], media_check
    assert not errors, errors
    page.close()

    browser.close()
    print('PASS: Chromium verified that remote snapshots are blocked while an unsaved editor draft is open, explicit remote acceptance refreshes the draft, and stable Storage attachment references survive validation/normalization.')
