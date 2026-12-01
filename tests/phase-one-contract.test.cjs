const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const sync = fs.readFileSync(path.join(root, 'sync-client.js'), 'utf8');
const media = fs.readFileSync(path.join(root, 'media-service.js'), 'utf8');
const backup = fs.readFileSync(path.join(root, 'backup-service.js'), 'utf8');
const migrations = fs.readFileSync(path.join(root, 'workspace-migrations.js'), 'utf8');

test('phase 1 services load before the application and cloud sync', () => {
  const names = ['workspace-schema.js', 'workspace-migrations.js', 'media-service.js', 'backup-service.js', 'app.js', 'sync-client.js'];
  const positions = names.map(name => html.indexOf(`src="./${name}"`));
  assert.ok(positions.every(position => position >= 0));
  assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
});

test('legacy Base64 migration is awaited before rendering and cloud initialization', () => {
  assert.match(app, /const localMediaReady=initializeLocalMediaMigration\(\)/);
  assert.match(app, /EmbeddedLearningApp\.whenReady=localMediaReady/);
  assert.match(app, /persistWorkspaceSerialized\(serialized\)\)throw new Error[\s\S]{0,240}state=migrated/s);
  assert.match(sync, /appApi\.whenReady[\s\S]{0,100}await appApi\.whenReady/);
});

test('local uploads write Blobs to IndexedDB and keep stable references in workspace HTML', () => {
  assert.match(app, /window\.MediaService\.put\(file,/);
  assert.match(media, /indexeddb-media:\/\//);
  assert.match(media, /\.put\(record\)/);
  assert.match(sync, /return \{ localState: clone\(snapshot\), cloudState: result\.state \}/);
  assert.doesNotMatch(sync.slice(sync.indexOf('async function prepareStateForStorage'), sync.indexOf('async function migrateCloudRowMedia')), /applyRemoteState/);
});

test('cloud media is cached locally before remote workspace state is applied', () => {
  assert.match(sync, /async function localizeCloudMediaState/);
  assert.match(sync, /downloadMediaBlob\(reference\)/);
  assert.match(sync, /window\.EmbeddedMedia\.put\(media\.blob/);
  assert.match(sync, /const localizedState = await localizeCloudMediaState\(row\.state\)/);
  assert.match(sync, /a\.applyRemoteState\(localizedState\)/);
});

test('cloud media mapping is account-scoped and content-hash aware', () => {
  assert.match(sync, /MEDIA_MAP_PREFIX/);
  assert.match(sync, /getCachedCloudMediaReference\(sourceKey, hash\)/);
  assert.match(sync, /rememberCloudMediaReference\(sourceKey, hash, reference\)/);
  assert.match(sync, /item\.sha256 !== sha256/);
  assert.match(sync, /mediaReferenceToOwnedPath\(item\.reference\)/);
});

test('full backup validates manifest, workspace and media hashes before restore', () => {
  assert.match(backup, /format: 'my-learning-hub-full-backup'/);
  assert.match(backup, /workspaceSchemaVersion/);
  assert.match(backup, /await sha256\(workspaceBytes\)/);
  assert.match(backup, /await sha256\(data\)/);
  assert.match(backup, /未在 manifest 声明的文件/);
});

test('schema migrations are registered one version at a time and reject future versions', () => {
  assert.match(migrations, /const migrations = Object\.freeze/);
  assert.match(migrations, /const expectedVersion = version \+ 1/);
  assert.match(migrations, /高于当前程序支持的版本/);
});
