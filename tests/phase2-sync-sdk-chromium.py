#!/usr/bin/env python3
"""Chromium verifies Supabase SDK stays unloaded locally and loads on explicit config."""
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SYNC_CLIENT = (ROOT / 'sync-client.js').read_text(encoding='utf-8')
SDK_URL = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0'
MOCK_SDK = r"""window.supabase = {
  createClient: function () {
    return {
      auth: {
        onAuthStateChange: function () {
          return { data: { subscription: { unsubscribe: function () {} } } };
        },
        getSession: async function () {
          return { data: { session: null }, error: null };
        }
      },
      removeChannel: async function () {}
    };
  }
};"""

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, executable_path='/usr/bin/chromium', args=['--no-sandbox', '--disable-dev-shm-usage'])
    page = browser.new_page()
    page.set_content('<!doctype html><html><head></head><body></body></html>')
    page.evaluate(r"""() => {
      const values = new Map();
      Object.defineProperty(window, 'localStorage', { configurable: true, value: {
        getItem: key => values.has(key) ? values.get(key) : null,
        setItem: (key, value) => values.set(String(key), String(value)),
        removeItem: key => values.delete(key)
      }});
    }""")
    sdk_requests = []
    page.on('request', lambda request: sdk_requests.append(request.url) if 'supabase-js' in request.url else None)
    page.route(SDK_URL, lambda route: route.fulfill(status=200, content_type='application/javascript', body=MOCK_SDK))
    page.add_script_tag(content=SYNC_CLIENT)
    page.wait_for_function('window.EmbeddedSync && window.EmbeddedSync.getStatus().mode === "unconfigured"')
    assert not sdk_requests, sdk_requests
    before = page.evaluate('window.EmbeddedSync.getStatus()')
    assert before['sdkReady'] is False, before

    configured = page.evaluate(r"""async () => {
      await window.EmbeddedSync.configure('https://example-project.supabase.co', 'sb_publishable_test_key');
      return window.EmbeddedSync.getStatus();
    }""")
    assert len(sdk_requests) == 1, sdk_requests
    assert configured['sdkReady'] is True, configured
    assert configured['configured'] is True, configured
    assert configured['mode'] == 'signed-out', configured
    injected = page.locator('script[data-zhixing-supabase-sdk="true"]').count()
    assert injected == 1, injected
    browser.close()
    print('PASS: local-only startup made no Supabase SDK request; explicit configuration dynamically loaded the SDK once and completed the signed-out initialization path.')
