#!/usr/bin/env python3
"""Chromium end-to-end smoke tests for the V21.0.9 personal ledger filters."""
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

LEGACY_V4 = {
    'version': 4, 'profileName': 'V4 数据迁移用户', 'records': [], 'resources': [], 'notes': [],
    'resourceFilter': '全部'
}


def boot(browser, initial=None):
    page = browser.new_page(viewport={'width': 1440, 'height': 1100})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.set_content(HTML, wait_until='domcontentloaded')
    page.add_style_tag(content=CSS)
    page.evaluate("""legacy => {
      const store = new Map([['embedded-lab-workspace-v1', JSON.stringify(legacy)]]);
      Object.defineProperty(window, 'localStorage', { configurable: true, value: {
        getItem: key => store.has(key) ? store.get(key) : null,
        setItem: (key, value) => store.set(key, String(value)),
        removeItem: key => store.delete(key), clear: () => store.clear()
      }});
      Object.defineProperty(window, 'sessionStorage', { configurable: true, value: {
        getItem: () => null, setItem: () => {}, removeItem: () => {}, clear: () => {}
      }});
      window.confirm = () => true;
    }""", initial or LEGACY_V4)
    page.add_script_tag(content=SCHEMA)
    page.add_script_tag(content=APP)
    return page, errors


def close_modal(page):
    page.wait_for_selector('#modal-root [role="dialog"]', state='detached', timeout=4000)


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, executable_path='/usr/bin/chromium', args=['--no-sandbox', '--disable-dev-shm-usage'])
    page, errors = boot(browser)

    # V4 migration preserves the old workspace and initializes ledger defaults.
    migrated = page.evaluate('window.EmbeddedLearningApp.getState()')
    assert migrated['version'] == 5, migrated
    assert len([c for c in migrated['ledgerCategories'] if c['type'] == 'expense']) >= 8
    assert migrated['records'] == [] and migrated['notes'] == []

    page.locator('.nav-item[data-page="ledger"]').click()
    assert page.locator('#breadcrumb-title').inner_text() == '记账'
    assert page.locator('.ledger-donut').count() == 0, 'empty-state should not render a fake chart'
    assert page.locator('.ledger-month-empty').count() == 1, 'empty monthly trends should use a compact text state, not six empty bars'
    assert not page.locator('.ledger-manage-accordion').evaluate('(el) => el.open'), 'low-frequency management should be collapsed by default'

    # Create a bookkeeper.
    page.locator('[data-action="new-ledger-person"]').first.click()
    person_form = page.locator('#modal-root form[data-form="ledger-person"]')
    person_form.locator('input[name="name"]').fill('小林')
    page.locator('#modal-root button[type="submit"]').click()
    close_modal(page)
    assert page.evaluate("window.EmbeddedLearningApp.getState().ledgerPeople.map(p => p.name)") == ['小林']

    # Add a second bookkeeper so aggregate and per-person views can be checked.
    page.locator('[data-action="new-ledger-person"]').first.click()
    second_person_form = page.locator('#modal-root form[data-form="ledger-person"]')
    second_person_form.locator('input[name="name"]').fill('小周')
    page.locator('#modal-root button[type="submit"]').click()
    close_modal(page)
    people = page.evaluate("window.EmbeddedLearningApp.getState().ledgerPeople.map(p => ({id:p.id,name:p.name}))")
    assert [p['name'] for p in people] == ['小林', '小周']

    # Open low-frequency management only when maintaining templates and categories.
    page.locator('.ledger-manage-accordion > summary').click()

    # Create a reusable custom item and a custom expense category.
    page.locator('[data-action="new-ledger-category"]').click()
    category_form = page.locator('#modal-root form[data-form="ledger-category"]')
    category_form.locator('input[name="name"]').fill('宠物')
    category_form.locator('select[name="type"]').select_option('expense')
    category_form.locator('input[name="color"]').fill('#6b9a82')
    page.locator('#modal-root button[type="submit"]').click()
    close_modal(page)
    category_id = page.evaluate("window.EmbeddedLearningApp.getState().ledgerCategories.find(c => c.name === '宠物').id")
    page.locator('[data-action="new-ledger-item"]').click()
    item_form = page.locator('#modal-root form[data-form="ledger-item"]')
    item_form.locator('input[name="name"]').fill('猫粮')
    item_form.locator('select[name="type"]').select_option('expense')
    item_form.locator('select[name="categoryId"]').select_option(category_id)
    page.locator('#modal-root button[type="submit"]').click()
    close_modal(page)

    # Record an expense: amount is stored in cents and summarized by category/person.
    page.locator('[data-action="new-ledger-expense"]').click()
    expense = page.locator('#modal-root form[data-form="ledger-entry"]')
    expense.locator('select[name="personId"]').select_option(label='小林')
    expense.locator('input[name="amount"]').fill('36.99')
    expense.locator('input[name="itemName"]').fill('猫粮')
    expense.locator('input[name="itemName"]').dispatch_event('change')
    assert expense.locator('select[name="categoryId"]').input_value() == category_id, 'saved items should restore their default category'
    page.locator('#modal-root button[type="submit"]').click()
    close_modal(page)
    state = page.evaluate('window.EmbeddedLearningApp.getState()')
    assert len(state['ledgerTransactions']) == 1
    assert state['ledgerTransactions'][0]['amountCents'] == 3699
    assert state['ledgerTransactions'][0]['categoryName'] == '宠物'
    assert state['ledgerTransactions'][0]['personName'] == '小林'
    assert state['ledgerItems'][0]['name'] == '猫粮' or any(i['name'] == '猫粮' for i in state['ledgerItems'])
    assert page.locator('.ledger-donut').count() == 1
    assert page.locator('.ledger-table tbody tr').count() == 1
    assert page.locator('.ledger-category-bars').get_by_text('宠物').count() == 1

    # Record income and verify aggregation.
    page.locator('[data-action="new-ledger-income"]').click()
    income = page.locator('#modal-root form[data-form="ledger-entry"]')
    income.locator('select[name="personId"]').select_option(label='小林')
    income.locator('input[name="amount"]').fill('8000.00')
    income.locator('input[name="itemName"]').fill('工资')
    income.locator('select[name="categoryId"]').select_option('ledger-inc-salary')
    page.locator('#modal-root button[type="submit"]').click()
    close_modal(page)
    assert page.locator('.ledger-table tbody tr').count() == 2
    assert '¥8,000.00' in page.locator('.ledger-stats').inner_text()
    assert page.locator('.ledger-month-chart .ledger-month-col').count() == 6

    # Add an expense and income for the second bookkeeper.
    page.locator('[data-action="new-ledger-expense"]').click()
    second_expense = page.locator('#modal-root form[data-form="ledger-entry"]')
    second_expense.locator('select[name="personId"]').select_option(label='小周')
    second_expense.locator('input[name="amount"]').fill('18.50')
    second_expense.locator('input[name="itemName"]').fill('猫粮')
    second_expense.locator('select[name="categoryId"]').select_option(category_id)
    page.locator('#modal-root button[type="submit"]').click()
    close_modal(page)
    page.locator('[data-action="new-ledger-income"]').click()
    second_income = page.locator('#modal-root form[data-form="ledger-entry"]')
    second_income.locator('select[name="personId"]').select_option(label='小周')
    second_income.locator('input[name="amount"]').fill('3200.00')
    second_income.locator('input[name="itemName"]').fill('奖金')
    second_income.locator('select[name="categoryId"]').select_option('ledger-inc-bonus')
    page.locator('#modal-root button[type="submit"]').click()
    close_modal(page)

    # The default view combines both bookkeepers. Type filters must then isolate
    # every dashboard component (stats, category, person, trend and detail rows).
    assert page.locator('[data-action="ledger-person-filter"][data-person-id="all"].active').count() == 1
    assert page.locator('.ledger-table tbody tr').count() == 4
    assert '¥11,200.00' in page.locator('.ledger-stats').inner_text()
    page.locator('[data-action="ledger-type-filter"][data-type="income"]').click()
    assert page.locator('.ledger-table tbody tr').count() == 2
    assert page.locator('.ledger-stat-income').count() == 1
    assert page.locator('.ledger-stat-expense').count() == 0
    income_categories = page.locator('.ledger-table .ledger-category-pill').all_text_contents()
    assert '宠物' not in income_categories
    assert page.locator('.ledger-person-stat').count() == 2
    page.locator('[data-action="ledger-type-filter"][data-type="expense"]').click()
    assert page.locator('.ledger-table tbody tr').count() == 2
    assert page.locator('.ledger-stat-expense').count() == 1
    assert page.locator('.ledger-stat-income').count() == 0
    expense_categories = page.locator('.ledger-table .ledger-category-pill').all_text_contents()
    assert all(category == '宠物' for category in expense_categories)

    # The shortcut in the bookkeeper statistics and the toolbar both select an
    # individual ledger; switching back to all restores the combined totals.
    page.locator('[data-action="ledger-type-filter"][data-type="all"]').click()
    page.locator('[aria-label="只查看小周的记账"]').click()
    assert page.locator('.ledger-table tbody tr').count() == 2
    assert all('小周' in row for row in page.locator('.ledger-table tbody tr').all_text_contents())
    assert page.locator('[data-action="ledger-person-filter"][data-person-id="all"]:not(.active)').count() == 1
    page.locator('[data-action="ledger-person-filter"][data-person-id="all"]').click()
    assert page.locator('.ledger-table tbody tr').count() == 4

    # Filter by income, then edit the expense and verify amounts.
    page.locator('[data-action="ledger-type-filter"][data-type="income"]').click()
    assert page.locator('.ledger-table tbody tr').count() == 2
    page.locator('[data-action="ledger-type-filter"][data-type="all"]').click()
    expense_row = page.locator('.ledger-table tbody tr').filter(has_text='猫粮').filter(has_text='小林')
    expense_row.locator('[data-action="edit-ledger-entry"]').click()
    edit_form = page.locator('#modal-root form[data-form="ledger-entry"]')
    edit_form.locator('input[name="amount"]').fill('40.00')
    page.locator('#modal-root button[type="submit"]').click()
    close_modal(page)
    assert page.evaluate("window.EmbeddedLearningApp.getState().ledgerTransactions.find(t => t.itemName === '猫粮' && t.personName === '小林').amountCents") == 4000

    # Used bookkeepers cannot be deleted because historical transactions depend on them.
    page.locator('[data-action="delete-ledger-person"]').first.click()
    assert page.evaluate("window.EmbeddedLearningApp.getState().ledgerPeople.length") == 2
    assert '不能删除' in page.locator('#toast-root').inner_text()

    # All changes survive a reload through the workspace persistence layer.
    saved = page.evaluate('window.EmbeddedLearningApp.getState()')
    page.close()
    page, reload_errors = boot(browser, saved)
    reloaded = page.evaluate('window.EmbeddedLearningApp.getState()')
    assert reloaded['version'] == 5
    assert reloaded['ledgerTransactions'] == saved['ledgerTransactions']
    assert reloaded['ledgerPeople'] == saved['ledgerPeople']
    page.locator('.nav-item[data-page="ledger"]').click()
    page.set_viewport_size({'width': 390, 'height': 844})
    chart_columns = page.locator('.ledger-chart-grid').evaluate('(el) => getComputedStyle(el).gridTemplateColumns.split(" " ).length')
    assert chart_columns == 1, f'ledger charts should stack on mobile, got {chart_columns} columns'
    page_width = page.evaluate('document.documentElement.scrollWidth')
    viewport_width = page.evaluate('window.innerWidth')
    assert page_width <= viewport_width + 1, f'ledger page should not cause horizontal overflow: {page_width} > {viewport_width}'
    assert not errors and not reload_errors, errors + reload_errors
    print('PASS: Chromium verified v4 migration, multi-bookkeeper aggregate and individual views, isolated income/expense dashboards, custom categories/items, editing, guarded deletion, persistence, and mobile layout.')
    browser.close()
