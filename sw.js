/* Zhixing Workspace offline app-shell cache. Supabase APIs and external services are never cached. */
'use strict';

const CACHE_NAME = 'zhixing-app-shell-v21.2.0';
const SHELL_FILES = [
  './',
  './index.html',
  './styles.css',
  './workspace-schema.js',
  './app.js',
  './rich-editor-loader.js',
  './sync-config.js',
  './sync-client.js',
  './register-service-worker.js',
  './vendor/rich-editor.bundle.js',
];
const SHELL_URLS = SHELL_FILES.map(file => new URL(file, self.registration.scope).href);
const SHELL_PATHS = new Set(SHELL_URLS.map(value => new URL(value).pathname));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Installation fails as a unit if the compiled editor bundle is absent: do not claim offline-ready.
    await cache.addAll(SHELL_URLS);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith('zhixing-app-shell-') && name !== CACHE_NAME)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const navigation = request.mode === 'navigate';
  if (!navigation && !SHELL_PATHS.has(url.pathname)) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const key = navigation
      ? new URL('./index.html', self.registration.scope).href
      : new URL(url.pathname, self.location.origin).href;
    const cached = await cache.match(key);
    if (cached) return cached;

    try {
      const response = await fetch(request);
      if (response && response.ok && response.type !== 'opaque') {
        await cache.put(key, response.clone());
      }
      return response;
    } catch (error) {
      if (navigation) {
        const fallback = await cache.match(new URL('./index.html', self.registration.scope).href);
        if (fallback) return fallback;
      }
      throw error;
    }
  })());
});
