#!/usr/bin/env python3
"""Smoke-test the actual file:// entry path in Chromium."""
from pathlib import Path
import json
import os
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
INDEX_URL = (ROOT / 'index.html').as_uri()

with sync_playwright() as playwright:
    launch_options = {'headless': True, 'args': ['--no-sandbox', '--disable-dev-shm-usage']}
    if os.environ.get('CHROMIUM_EXECUTABLE'):
        launch_options['executable_path'] = os.environ['CHROMIUM_EXECUTABLE']
    browser = playwright.chromium.launch(**launch_options)
    page = browser.new_page()
    page_errors = []
    requests = []
    page.on('pageerror', lambda error: page_errors.append(str(error)))
    page.on('request', lambda request: requests.append(request.url))
    # The local workspace must render even when optional cloud SDK CDNs are offline.
    page.route('https://cdn.jsdelivr.net/**', lambda route: route.abort())
    page.goto(INDEX_URL, wait_until='load', timeout=30000)
    page.wait_for_function(
        "(() => { const main = document.getElementById('main'); "
        "return main && main.textContent.trim().length > 40 && "
        "!main.textContent.includes('正在检查本地媒体与工作区数据'); })()",
        timeout=30000
    )

    app_api = page.evaluate("typeof window.EmbeddedLearningApp === 'object' && "
                            "typeof window.EmbeddedLearningApp.getState === 'function'")
    sync_api = page.evaluate("typeof window.EmbeddedSync === 'object'")
    main_text = page.locator('#main').inner_text()
    runtime_loaded = any(url.split('?', 1)[0].endswith('/file-runtime.js') or url.split('?', 1)[0].endswith('file-runtime.js') for url in requests)
    visible_content = bool(page.locator('#main .personal-hero, #main .workspace-recovery').count())

    assert page.evaluate('location.protocol') == 'file:', 'test did not use the file:// protocol'
    assert runtime_loaded, 'file-runtime.js was not requested by index.html'
    assert app_api, 'application compatibility API did not initialize'
    assert sync_api, 'sync compatibility API did not initialize'
    assert visible_content, 'main application content was not rendered'
    assert not page_errors, f'uncaught page errors: {page_errors}'

    print(json.dumps({
        'browser': 'Chromium',
        'protocol': 'file://',
        'file_runtime_loaded': runtime_loaded,
        'application_api': app_api,
        'sync_api': sync_api,
        'main_content_rendered': visible_content,
        'dashboard_visible': page.locator('#main .personal-hero').count() > 0,
        'storage_recovery_visible': page.locator('#main .workspace-recovery').count() > 0,
        'main_text_preview': main_text[:280],
        'page_errors': page_errors
    }, ensure_ascii=False, indent=2))
    browser.close()
