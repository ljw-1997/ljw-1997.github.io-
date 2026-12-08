const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const root = require('node:path').resolve(__dirname, '..');
const read = name => fs.readFileSync(require('node:path').join(root, name), 'utf8');

test('phase 2 uses a non-unique IndexedDB fingerprint index while retaining exact byte comparison and unique physical keys', () => {
  const media = read('media-store.js');
  assert.match(media, /const DB_VERSION = 5/);
  assert.match(media, /createIndex\('dedupeKey', 'dedupeKey', \{ unique: true \}\)/);
  assert.match(media, /createIndex\('fingerprintKey', 'fingerprintKey', \{ unique: false \}\)/);
  assert.match(media, /createIndex\('fingerprintPending', 'fingerprintPending', \{ unique: false \}\)/);
  assert.match(media, /index\.getAll\(key\)/);
  assert.match(media, /await blobsEqual\(item\.blob, candidate\.blob\)/);
  assert.match(media, /async function fingerprintBlobsBounded\(items, concurrency = 2\)/);
  assert.match(media, /fingerprintBlobsBounded\(normalized, 2\)/);
  const dedupe = media.slice(media.indexOf('async function putManyDeduplicatedInternal'), media.indexOf('function putManyDeduplicated(items)'));
  assert.doesNotMatch(dedupe, /objectStore\(STORE_NAME\)\.getAll\(\)/);
});

test('phase 2 lazily backfills pre-existing attachment hashes without removing byte-level collision checks', () => {
  const media = read('media-store.js');
  assert.match(media, /store\.openCursor\(\)/);
  assert.match(media, /next\.fingerprintPending = 'pending'/);
  assert.match(media, /async function backfillPendingFingerprintRecords\(db\)/);
  assert.match(media, /index\('fingerprintPending'\)\.get\('pending'\)/);
  assert.match(media, /await persistLegacyFingerprint\(db, record, hash\)/);
  assert.match(media, /await blobsEqual\(item\.blob, candidate\.blob\)/);
});

test('cloud sync uses one application-owned snapshot copy and reuses its prepared fingerprint through acknowledgement', () => {
  const sync = read('sync-client.js');
  assert.doesNotMatch(sync, /function clone\(value\)/);
  assert.match(sync, /EmbeddedLearningApp\.getState\(\) already returns an isolated JSON snapshot/);
  assert.match(sync, /const preparedFingerprint = result\.changed \? fingerprint\(result\.state\) : originalFingerprint/);
  assert.match(sync, /fingerprint: preparedFingerprint/);
  assert.match(sync, /requireCloudAcknowledgement\(data, snapshot, '工作区同步', prepared\.fingerprint\)/);
  assert.match(sync, /setLinked\(acknowledgedRow, snapshot, prepared\.fingerprint\)/);
  assert.match(sync, /fingerprint\(getAppStateOrThrow\(\)\) !== prepared\.fingerprint/);
});

test('cloud media uploads use bounded concurrency and still queue partial successful objects after a failure', () => {
  const sync = read('sync-client.js');
  assert.match(sync, /const workerCount = Math\.min\(2, uploadable\.length\)/);
  assert.match(sync, /await Promise\.all\(Array\.from\(\{ length: workerCount \}, \(\) => uploadWorker\(\)\)\)/);
  assert.match(sync, /const partialReferences = Array\.from\(referenceMap\.values\(\)\)/);
  assert.match(sync, /enqueuePendingStorageGc\(partialReferences\)/);
});

test('Supabase SDK is requested only when a saved cloud configuration exists or configure is explicitly called', () => {
  const html = read('index.html');
  const sync = read('sync-client.js');
  assert.doesNotMatch(html, /supabase-js@2\.119\.0/);
  assert.match(sync, /function loadSupabaseSdk\(\)/);
  assert.match(sync, /await loadSupabaseSdk\(\)/);
  assert.match(sync, /if \(!cfg\.url \|\| !cfg\.publishableKey\)/);
  assert.match(sync, /script\.async = true/);
  assert.match(sync, /script\.src = SDK_URL/);
});

test('media hash Worker is a separate same-origin asset and app static resources are cache-busted to V21.2.10', () => {
  const html = read('index.html');
  const media = read('media-store.js');
  const worker = read('media-hash-worker.js');
  assert.match(media, /new root\.URL\('\.\/media-hash-worker\.js', MEDIA_STORE_SCRIPT_URL\)/);
  assert.match(media, /workerUrl\.searchParams\.set\('v', scriptVersion\)/);
  assert.match(worker, /self\.onmessage/);
  assert.match(html, /media-store\.js\?v=21\.2\.10/);
  assert.match(html, /sync-client\.js\?v=21\.2\.10/);
  assert.match(read('app.js'), /ZHIXING_APP_VERSION='21\.2\.10'/);
});
