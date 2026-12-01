#!/usr/bin/env python3
"""Execute the generated classic bundle against the actual application DOM in Chromium.

Some managed browser environments forbid all file:// and loopback navigation. This
harness therefore uses a blank document with the real index.html DOM, a minimal
localStorage shim, and the exact generated classic bundle. The CI file-url smoke test
separately verifies navigation through the real file:// entry point on hosted runners.
"""
from pathlib import Path
import json
import os
import re
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
html = (ROOT / 'index.html').read_text(encoding='utf-8')
html = re.sub(r'<script\b[^>]*>[\s\S]*?</script\s*>', '', html, flags=re.I)
html = html.replace('<head>', '<head><script>' + (ROOT / 'sync-config.js').read_text(encoding='utf-8') + '</script>', 1)
bundle = (ROOT / 'file-runtime.js').read_text(encoding='utf-8')

with sync_playwright() as playwright:
    launch_options = {'headless': True, 'args': ['--no-sandbox', '--disable-dev-shm-usage']}
    if os.environ.get('CHROMIUM_EXECUTABLE'):
        launch_options['executable_path'] = os.environ['CHROMIUM_EXECUTABLE']
    browser = playwright.chromium.launch(**launch_options)
    page = browser.new_page()
    page_errors = []
    page.on('pageerror', lambda error: page_errors.append(str(error)))
    page.set_content(html, wait_until='load')
    # about:blank has an opaque origin in Chromium; provide only the Storage API used
    # by the app so the full startup path can run without a synthetic recovery error.
    page.evaluate("""(() => {
      const data = new Map();
      Object.defineProperty(window, 'localStorage', { configurable: true, value: {
        getItem: key => data.has(key) ? data.get(key) : null,
        setItem: (key, value) => data.set(key, String(value)),
        removeItem: key => data.delete(key),
        clear: () => data.clear(),
        key: index => Array.from(data.keys())[index] || null,
        get length() { return data.size; }
      }});
    })()""")
    page.add_script_tag(content=bundle)
    page.wait_for_function(
        "(() => { const main = document.getElementById('main'); "
        "return main && main.textContent.trim().length > 40 && "
        "!main.textContent.includes('正在检查本地媒体与工作区数据'); })()",
        timeout=30000
    )
    payload = {
        'browser': 'Chromium',
        'classic_bundle_executed': True,
        'app_api': page.evaluate("typeof window.EmbeddedLearningApp === 'object' && typeof window.EmbeddedLearningApp.getState === 'function'"),
        'sync_api': page.evaluate("typeof window.EmbeddedSync === 'object'"),
        'main_content_rendered': page.locator('#main').inner_text()[:260],
        'recovery_mode': page.locator('#main .workspace-recovery').count() > 0,
        'page_errors': page_errors,
    }
    assert payload['app_api'], 'application API did not initialize'
    assert payload['sync_api'], 'sync compatibility API did not initialize'
    assert payload['main_content_rendered'], 'main application content did not render'
    assert not payload['recovery_mode'], 'browser storage unexpectedly entered recovery mode'

    # Exercise the page-renderer and rich-editor controller through real UI events.
    page_titles = {}
    for page_id in ['dashboard', 'records', 'resources', 'knowledge', 'settings']:
        page.locator(f'.nav-item[data-page="{page_id}"]').click()
        page.wait_for_function("document.querySelector('#main .page-head h1')?.textContent?.trim().length > 0")
        page_titles[page_id] = page.locator('#main .page-head h1').inner_text()
    payload['page_navigation'] = page_titles
    assert all(page_titles.values()), 'one or more page views failed to render'
    page.locator('.nav-item[data-page="settings"]').click()
    page.wait_for_selector('.app-build-stamp')
    payload['runtime_release_marker'] = page.locator('.app-build-stamp').inner_text()
    assert 'V24.6.1' in payload['runtime_release_marker'] and '20261201-01' in payload['runtime_release_marker']

    page.locator('.nav-item[data-page="knowledge"]').click()
    page.wait_for_function("document.querySelector('#main .page-head h1')?.textContent?.trim() === '我的知识库'")
    page.locator('#main button[data-modal="note"]').first.click()
    editor = page.locator('#modal-root [data-rich-editor]')
    editor.wait_for(state='visible')
    editor.evaluate('''el => {
      el.innerHTML = '<p>Module action test</p>';
      const text = el.querySelector('p').firstChild;
      const range = document.createRange();
      range.setStart(text, 0);
      range.setEnd(text, text.nodeValue.length);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: 'Module action test' }));
    }''')
    page.wait_for_timeout(100)
    page.locator('#modal-root [data-rich-command="bold"]').click()
    page.wait_for_function("""() => {
      const html = document.querySelector('#modal-root [data-rich-editor]')?.innerHTML || '';
      return /<(b|strong)>Module action test<\\/(b|strong)>/i.test(html);
    }""")
    payload['rich_editor_command'] = editor.inner_html()
    assert 'Module action test' in payload['rich_editor_command'], 'rich editor command did not preserve content'
    assert re.search(r'<(?:b|strong)>Module action test</(?:b|strong)>', payload['rich_editor_command'], re.I), 'bold command did not apply formatting'

    payload['page_errors'] = page_errors
    assert not page_errors, f'uncaught page errors: {page_errors}'
    print(json.dumps(payload, ensure_ascii=False, indent=2))
    browser.close()
