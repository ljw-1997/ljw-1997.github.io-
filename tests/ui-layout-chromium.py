#!/usr/bin/env python3
"""Responsive layout and progressive-disclosure checks for V21.0.9."""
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
EMPTY_WORKSPACE = {
    'version': 5, 'profileName': '布局测试', 'records': [], 'resources': [], 'notes': [],
    'ledgerPeople': [], 'ledgerItems': [], 'ledgerCategories': [], 'ledgerTransactions': [],
    'resourceFilter': '全部'
}


def boot(browser, viewport):
    page = browser.new_page(viewport=viewport)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.set_content(HTML, wait_until='domcontentloaded')
    page.add_style_tag(content=CSS)
    page.evaluate("""initial => {
      const store = new Map([['embedded-lab-workspace-v1', JSON.stringify(initial)]]);
      Object.defineProperty(window, 'localStorage', { configurable: true, value: {
        getItem: key => store.has(key) ? store.get(key) : null,
        setItem: (key, value) => store.set(key, String(value)),
        removeItem: key => store.delete(key), clear: () => store.clear()
      }});
      Object.defineProperty(window, 'sessionStorage', { configurable: true, value: {
        getItem: () => null, setItem: () => {}, removeItem: () => {}, clear: () => {}
      }});
      window.confirm = () => true;
    }""", EMPTY_WORKSPACE)
    page.add_script_tag(content=SCHEMA)
    page.add_script_tag(content=APP)
    return page, errors


def page_metrics(page, name):
    page.evaluate("name => document.querySelector(`.nav-item[data-page=\"${name}\"]`)?.click()", name)
    page.wait_for_function('(name) => document.querySelector("#main")?.dataset.page === name', arg=name)
    return page.evaluate("""() => ({
      page: document.querySelector('#main')?.dataset.page,
      width: document.documentElement.scrollWidth,
      height: Math.ceil(Math.max(...Array.from(document.querySelector('#main').children).map(el => el.getBoundingClientRect().bottom)) - document.querySelector('#main').getBoundingClientRect().top),
      viewport: window.innerWidth
    })""")


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, executable_path='/usr/bin/chromium', args=['--no-sandbox', '--disable-dev-shm-usage'])
    page, errors = boot(browser, {'width': 1440, 'height': 1000})
    desktop = {}
    for name in ['dashboard', 'records', 'ledger', 'resources', 'knowledge', 'settings']:
        desktop[name] = page_metrics(page, name)
        assert desktop[name]['width'] <= 1441, f'{name} overflows desktop: {desktop[name]}'

    assert desktop['ledger']['height'] < 1000, f'empty ledger page should remain compact: {desktop["ledger"]}'
    assert desktop['knowledge']['height'] < 600, f'empty knowledge page should use one compact CTA: {desktop["knowledge"]}'
    assert desktop['settings']['height'] < 1500, f'advanced settings should stay folded: {desktop["settings"]}'
    page.evaluate('document.querySelector(".nav-item[data-page=ledger]").click()')
    assert page.locator('.ledger-manage-accordion[open]').count() == 0
    assert page.locator('.ledger-month-empty').count() == 1
    assert page.locator('.ledger-month-chart.is-empty').evaluate('el => el.getBoundingClientRect().height < 70'), 'empty trends should not reserve the full chart height'
    ledger_tracks = page.locator('.ledger-dashboard-grid').evaluate("el => getComputedStyle(el).gridTemplateColumns.match(/\\d+(?:\\.\\d+)?px/g)?.length || 0")
    assert ledger_tracks == 2, f'ledger should use two balanced desktop columns, got {ledger_tracks}'
    page.evaluate('document.querySelector(".nav-item[data-page=knowledge]").click()')
    assert page.locator('.knowledge-empty-action').count() == 1
    assert page.locator('.knowledge-add-card').count() == 0
    page.evaluate('document.querySelector(".nav-item[data-page=settings]").click()')
    assert page.locator('.settings-advanced[open]').count() == 0
    assert page.locator('.release-notes-details[open]').count() == 0

    # Verify every main page at a narrow phone viewport, not just the ledger.
    page.set_viewport_size({'width': 390, 'height': 844})
    mobile = {}
    for name in ['dashboard', 'records', 'ledger', 'resources', 'knowledge', 'settings']:
        mobile[name] = page_metrics(page, name)
        assert mobile[name]['width'] <= mobile[name]['viewport'] + 1, f'{name} overflows mobile: {mobile[name]}'
    page.evaluate('document.querySelector(".nav-item[data-page=ledger]").click()')
    mobile_tracks = page.locator('.ledger-dashboard-grid').evaluate("el => getComputedStyle(el).gridTemplateColumns.match(/\\d+(?:\\.\\d+)?px/g)?.length || 0")
    assert mobile_tracks == 1, f'ledger should stack into one column on mobile, got {mobile_tracks}'
    assert page.locator('.ledger-manage-accordion[open]').count() == 0
    assert page.locator('.settings-advanced[open]').count() == 0
    assert page.locator('.release-notes-details[open]').count() == 0
    assert not errors, errors

    print('PASS: V21.0.9 layout checks verified compact empty states, folded low-frequency settings, balanced two-column desktop ledger, single-column mobile ledger, and zero horizontal overflow.')
    print('Desktop heights:', {k: v['height'] for k, v in desktop.items()})
    print('Mobile heights:', {k: v['height'] for k, v in mobile.items()})
    browser.close()
