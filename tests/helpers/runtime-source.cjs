const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');

// Architectural source view used by static contract tests. Application behavior
// is intentionally split across these modules, so tests must inspect the union.
function readApplicationSource() {
  return [
    'app.js',
    'views/page-renderers.mjs',
    'editor/rich-editor-controller.mjs',
    'media-service.js',
    'backup-service.js',
    'sync-client.js',
    'workspace-schema.js',
    'workspace-migrations.js'
  ].map(file => `\n/* source: ${file} */\n${fs.readFileSync(path.join(root, file), 'utf8')}`).join('\n');
}

module.exports = { root, readApplicationSource };
