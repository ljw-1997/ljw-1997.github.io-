const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const pkg = JSON.parse(read('package.json'));
const editor = read('rich-editor.js');
const loader = read('rich-editor-loader.js');
const html = read('index.html');
const serviceWorker = read('sw.js');
const registration = read('register-service-worker.js');
const buildEditor = read('scripts/build-editor.mjs');
const buildSite = read('scripts/build-site.mjs');
const workflow = read('.github/workflows/deploy-pages.yml');

const expectedTiptapVersion = '3.35.1';

test('all direct Tiptap packages are pinned to one exact version', () => {
  const entries = Object.entries(pkg.dependencies || {}).filter(([name]) => name.startsWith('@tiptap/'));
  assert.ok(entries.length >= 25, 'expected the full StarterKit dependency graph to be pinned');
  for (const [name, version] of entries) {
    assert.equal(version, expectedTiptapVersion, `${name} must use ${expectedTiptapVersion}`);
    assert.equal(pkg.overrides?.[name], expectedTiptapVersion, `${name} should also be protected by npm overrides`);
  }
  assert.equal(pkg.devDependencies?.esbuild, '0.28.2');
});

test('runtime editor imports npm package names only; it has no Tiptap CDN import', () => {
  assert.match(editor, /from '@tiptap\/core'/);
  assert.match(editor, /from '@tiptap\/starter-kit'/);
  assert.doesNotMatch(editor, /from\s+['"]https?:/);
  assert.doesNotMatch(editor, /https:\/\/cdn\.jsdelivr\.net\/@tiptap/);
});

test('loader imports a same-origin generated bundle, never the editable source module', () => {
  assert.match(loader, /\.\/vendor\/rich-editor\.bundle\.js/);
  assert.doesNotMatch(loader, /rich-editor\.js/);
  assert.match(html, /rich-editor-loader\.js\?v=21\.2\.0/);
});

test('build bundles all dependencies and rejects external runtime imports', () => {
  assert.match(buildEditor, /bundle:\s*true/);
  assert.match(buildEditor, /platform:\s*'browser'/);
  assert.match(buildEditor, /format:\s*'esm'/);
  assert.match(buildEditor, /legalComments:\s*'eof'/);
  assert.match(buildEditor, /externalImports/);
  assert.match(buildEditor, /THIRD-PARTY-LICENSES/);
  assert.match(buildEditor, /vendorDir/);
  assert.match(buildEditor, /rich-editor\.bundle\.js/);
  assert.match(buildSite, /dist/);
});

test('GitHub Pages workflow builds dist before publishing it', () => {
  assert.match(workflow, /npm install --no-audit --no-fund/);
  assert.match(workflow, /npm test/);
  assert.match(workflow, /npm run build/);
  assert.match(workflow, /actions\/upload-pages-artifact@v3/);
  assert.match(workflow, /path: dist/);
  assert.match(workflow, /actions\/deploy-pages@v4/);
});

test('service worker precaches the full local shell and bundled editor', () => {
  for (const file of [
    './index.html', './styles.css', './workspace-schema.js', './app.js',
    './rich-editor-loader.js', './sync-config.js', './sync-client.js',
    './register-service-worker.js', './vendor/rich-editor.bundle.js',
  ]) assert.ok(serviceWorker.includes(`'${file}'`), `offline precache missing ${file}`);
  assert.match(serviceWorker, /cache\.addAll\(SHELL_URLS\)/);
  assert.match(serviceWorker, /url\.origin !== self\.location\.origin/);
  assert.match(serviceWorker, /request\.mode === 'navigate'/);
  assert.match(registration, /navigator\.serviceWorker\.register\('\.\/sw\.js'/);
  assert.match(html, /register-service-worker\.js\?v=21\.2\.0/);
});

test('the editor bundle is the only Tiptap runtime and Supabase remains an explicitly online-only service', () => {
  assert.doesNotMatch(html, /cdn\.jsdelivr\.net\/@tiptap/);
  assert.match(html, /cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js/);
  assert.match(read('README.md'), /Supabase Auth、云同步、Storage 上传\/下载仍需要网络/);
  assert.match(read('README.md'), /首次成功打开并缓存完整应用后/);
});

test('service worker serves cached editor shell and does not intercept Supabase requests', async () => {
  const vm = require('node:vm');
  const handlers = new Map();
  const stored = new Map();
  const cache = {
    async addAll(urls) {
      urls.forEach(url => stored.set(url, new Response(`cached:${new URL(url).pathname}`)));
    },
    async match(url) { return stored.get(String(url)) || null; },
    async put(url, response) { stored.set(String(url), response); },
  };
  const fakeSelf = {
    location: { origin: 'https://example.test' },
    registration: { scope: 'https://example.test/zhixing/' },
    clients: { claim: async () => {} },
    addEventListener: (name, callback) => handlers.set(name, callback),
    skipWaiting: async () => {},
  };
  const fakeCaches = {
    async open() { return cache; },
    async keys() { return ['zhixing-app-shell-v21.2.0']; },
    async delete() { return true; },
  };
  vm.runInNewContext(serviceWorker, {
    self: fakeSelf,
    caches: fakeCaches,
    URL,
    fetch: async request => new Response(`network:${request.url}`),
  });

  let installPromise;
  handlers.get('install')({ waitUntil: promise => { installPromise = promise; } });
  await installPromise;

  let responsePromise;
  handlers.get('fetch')({
    request: new Request('https://example.test/zhixing/vendor/rich-editor.bundle.js?v=21.2.0'),
    respondWith: promise => { responsePromise = promise; },
  });
  assert.match(await (await responsePromise).text(), /^cached:\/zhixing\/vendor\/rich-editor\.bundle\.js$/);

  let interceptedExternal = false;
  handlers.get('fetch')({
    request: new Request('https://project.supabase.co/rest/v1/embedded_learning_workspaces'),
    respondWith: () => { interceptedExternal = true; },
  });
  assert.equal(interceptedExternal, false);
});
