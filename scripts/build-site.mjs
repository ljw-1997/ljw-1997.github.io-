import { cp, mkdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const node = process.execPath;

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });

const build = spawnSync(node, [path.join(root, 'scripts', 'build-editor.mjs')], {
  cwd: root,
  stdio: 'inherit',
});
if (build.status !== 0) process.exit(build.status ?? 1);

const siteFiles = [
  'index.html',
  'styles.css',
  'workspace-schema.js',
  'app.js',
  'rich-editor-loader.js',
  'sync-config.js',
  'sync-client.js',
  'register-service-worker.js',
  'sw.js',
  '.nojekyll',
  'README.md',
  'THIRD-PARTY-NOTICES.md',
];
for (const file of siteFiles) {
  await cp(path.join(root, file), path.join(dist, file));
}
// The editor bundle and collected third-party licenses were already written into dist/ by build-editor.mjs.

const bundle = path.join(dist, 'vendor', 'rich-editor.bundle.js');
const bundleStat = await stat(bundle);
if (bundleStat.size < 100_000) throw new Error(`Unexpectedly small editor bundle (${bundleStat.size} bytes). Refusing to publish.`);
console.log(`Static site ready in dist/ (${bundleStat.size.toLocaleString()} byte self-hosted editor bundle).`);
