import { build } from 'esbuild';
import { copyFile, mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const packageJson = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
const expectedVersion = '3.35.1';

// Fail early if someone changes only part of the Tiptap dependency graph.
const tiptapPackages = Object.entries(packageJson.dependencies || {})
  .filter(([name]) => name.startsWith('@tiptap/'));
const mismatched = tiptapPackages.filter(([, version]) => version !== expectedVersion);
if (mismatched.length) {
  throw new Error(`All @tiptap/* packages must be pinned to ${expectedVersion}: ${mismatched.map(([name, version]) => `${name}=${version}`).join(', ')}`);
}
if (!tiptapPackages.some(([name]) => name === '@tiptap/core')) {
  throw new Error('Missing direct @tiptap/core dependency.');
}

// Verify the installed packages as well as package.json; npm overrides must not
// silently leave a second, incompatible Tiptap core inside the editor build.
for (const [name] of tiptapPackages) {
  const manifestPath = path.join(root, 'node_modules', ...name.split('/'), 'package.json');
  let installed;
  try {
    installed = JSON.parse(await readFile(manifestPath, 'utf8')).version;
  } catch {
    throw new Error(`Package ${name}@${expectedVersion} is not installed. Run npm install first.`);
  }
  if (installed !== expectedVersion) {
    throw new Error(`Installed ${name}@${installed}; expected exactly ${expectedVersion}. Remove node_modules and reinstall dependencies.`);
  }
}

const esbuildManifest = JSON.parse(await readFile(path.join(root, 'node_modules', 'esbuild', 'package.json'), 'utf8'));
if (esbuildManifest.version !== '0.28.2') {
  throw new Error(`Installed esbuild@${esbuildManifest.version}; expected exactly 0.28.2.`);
}

const dist = path.join(root, 'dist');
const vendorDir = path.join(dist, 'vendor');
await mkdir(vendorDir, { recursive: true });

const outfile = path.join(vendorDir, 'rich-editor.bundle.js');
const result = await build({
  absWorkingDir: root,
  entryPoints: ['rich-editor.js'],
  outfile,
  bundle: true,
  packages: 'bundle',
  platform: 'browser',
  format: 'esm',
  target: ['es2020'],
  minify: true,
  sourcemap: false,
  legalComments: 'eof',
  metafile: true,
  treeShaking: true,
  charset: 'utf8',
  banner: {
    js: '/*! Zhixing Workspace self-hosted editor bundle. Tiptap 3.35.1 / ProseMirror. See THIRD-PARTY-NOTICES.md. */',
  },
});

const outputInfo = result.metafile.outputs[path.relative(root, outfile).replaceAll('\\', '/')]
  || Object.values(result.metafile.outputs).find(output => output.entryPoint === 'rich-editor.js');
const externalImports = (outputInfo?.imports || []).filter(item => item.external);
if (externalImports.length) {
  throw new Error(`Editor bundle contains external runtime imports: ${externalImports.map(item => item.path).join(', ')}`);
}

const bundleStat = await stat(outfile);
console.log(`Built ${path.relative(root, outfile)} (${bundleStat.size.toLocaleString()} bytes)`);
console.log(`Bundled ${tiptapPackages.length} explicitly pinned @tiptap packages; no external runtime imports.`);

// Preserve license files from every installed runtime/build dependency in the distribution.
async function collectPackageLicenses(directory, outputDirectory) {
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name === '.bin') continue;
    const packagePath = path.join(directory, entry.name);
    if (entry.name.startsWith('@')) {
      await collectPackageLicenses(packagePath, outputDirectory);
      continue;
    }
    const manifestPath = path.join(packagePath, 'package.json');
    try {
      const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
      const files = await readdir(packagePath);
      const selected = files.filter(file => /^licen[cs]e(?:\.|$)/i.test(file));
      for (const file of selected) {
        const safeName = `${String(manifest.name || entry.name).replaceAll('/', '__').replaceAll('@', '')}@${manifest.version || 'unknown'}-${file}`;
        await copyFile(path.join(packagePath, file), path.join(outputDirectory, safeName));
      }
      const nested = path.join(packagePath, 'node_modules');
      try { await collectPackageLicenses(nested, outputDirectory); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    } catch (error) {
      if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error;
    }
  }
}

const licensesDir = path.join(dist, 'THIRD-PARTY-LICENSES');
await mkdir(licensesDir, { recursive: true });
const rootNodeModules = path.join(root, 'node_modules');
try {
  await collectPackageLicenses(rootNodeModules, licensesDir);
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
  throw new Error('node_modules is missing. Run `npm install` before building the site.');
}

await writeFile(path.join(licensesDir, 'README.txt'),
  'License files collected from installed runtime and build dependencies.\n' +
  'The bundle keeps legal comments via esbuild legalComments=eof.\n',
  'utf8');
