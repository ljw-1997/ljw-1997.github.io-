const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const archive = require('../backup-archive.js');

const appSource = fs.readFileSync(require.resolve('../app.js'), 'utf8');
function sourceSection(start, end) {
  const from = appSource.indexOf(start);
  const to = appSource.indexOf(end, from + start.length);
  assert.ok(from >= 0 && to > from, `missing app source section ${start}`);
  return appSource.slice(from, to);
}

const mediaHelpersSource = sourceSection('const STABLE_MEDIA_REFERENCE_PATTERN=', 'function collectLiveLocalMediaReferences()');
const collectorSource = sourceSection('function collectBackupMediaReferences(value,result=new Set()){', 'function replaceRichContentMediaReferences(');
const exporterSource = sourceSection('async function exportWorkspacePackage(){', 'async function exportData(){');

test('complete ZIP export uses one immutable workspace snapshot while media downloads are pending', async () => {
  const oldReference = 'supabase-storage://knowledge-media/123e4567-e89b-42d3-a456-426614174000/media-a.png';
  const nextReference = 'supabase-storage://knowledge-media/123e4567-e89b-42d3-a456-426614174000/media-b.png';
  let releaseDownload;
  let downloadStarted = false;
  const downloadGate = new Promise(resolve => { releaseDownload = resolve; });
  const context = {
    state: { version: 5, notes: [{ id: 'n1', title: 'snapshot', content: `<img src="${oldReference}">` }] },
    DOMParser: undefined,
    isRichKnowledgeHtml: value => /<\/?(?:img|a|p|div)\b/i.test(String(value || '')),
    sanitizeKnowledgeHtml: value => String(value || ''),
    workspaceRecovery: { active: false },
    window: {
      EmbeddedBackupArchive: archive,
      EmbeddedMediaStore: { isReference: () => false },
      EmbeddedSync: {
        async downloadMediaBlob(reference) {
          downloadStarted = true;
          await downloadGate;
          return { blob: new Blob(['media-binary']), name: reference.split('/').pop(), type: 'image/png' };
        },
      },
    },
    hasActiveWorkspaceDraft: () => false,
    migrateLegacyInlineMediaToIndexedDb: async () => ({ changed: false }),
    todayStr: () => '2026-12-08',
    downloadBlob(blob) { context.exportedBlob = blob; },
    showToast() {},
    console,
    Blob,
    TextEncoder,
    TextDecoder,
    Uint8Array,
    DataView,
    Map,
    Set,
    Array,
    JSON,
    Date,
    Promise,
    String,
    Number,
    Math,
    RegExp,
  };
  vm.createContext(context);
  vm.runInContext(`${mediaHelpersSource}\n${collectorSource}\n${exporterSource}`, context);

  const exportPromise = vm.runInContext('exportWorkspacePackage()', context);
  while (!downloadStarted) await new Promise(resolve => setImmediate(resolve));
  // Simulate a concurrent save/cloud state application after the exporter has
  // collected the old media reference but before it writes the ZIP manifest.
  context.state = { version: 5, notes: [{ id: 'n1', title: 'newer', content: `<img src="${nextReference}">` }] };
  releaseDownload();
  await exportPromise;

  const files = await archive.readZip(context.exportedBlob);
  const manifest = JSON.parse(await files.get('manifest.json').text());
  const manifestContent = manifest.state.notes[0].content;
  assert.match(manifestContent, new RegExp(oldReference.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.doesNotMatch(manifestContent, /media-b\.png/);
  assert.equal(manifest.media.length, 1);
  assert.equal(manifest.media[0].reference, oldReference);
  assert.equal(files.get(manifest.media[0].archivePath).size, 'media-binary'.length);
});
