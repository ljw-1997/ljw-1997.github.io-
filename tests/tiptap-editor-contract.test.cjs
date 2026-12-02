const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const app = read('app.js');
const editor = read('rich-editor.js');
const loader = read('rich-editor-loader.js');
const html = read('index.html');
const css = read('styles.css');
const readme = read('README.md');

const start = editor.indexOf('function extensions()');
const end = editor.indexOf('\n}', start) + 2;
const extensionsSource = editor.slice(start, end);
const toolbarStart = editor.indexOf('export function renderToolbar()');
const toolbarEnd = editor.indexOf('\nfunction getHost', toolbarStart);
const toolbarSource = editor.slice(toolbarStart, toolbarEnd);

test('the production editor uses bare Tiptap imports bundled into a local runtime asset', () => {
  for (const packageName of [
    '@tiptap/core', '@tiptap/starter-kit', '@tiptap/extension-text-style',
    '@tiptap/extension-text-align', '@tiptap/extension-superscript',
    '@tiptap/extension-subscript', '@tiptap/extension-table', '@tiptap/extensions',
  ]) assert.ok(editor.includes(`from '${packageName}'`), `missing import ${packageName}`);
  assert.doesNotMatch(editor, /https?:\/\/[^'\"]*\/@tiptap\//);
  assert.match(editor, /const VERSION = '3\.35\.1'/);
  assert.match(loader, /const version = '21\.2\.0'/);
  assert.match(loader, /import\(`\.\/vendor\/rich-editor\.bundle\.js\?v=\$\{version\}`\)/);
  assert.match(html, /rich-editor-loader\.js\?v=21\.2\.0/);
  assert.match(html, /register-service-worker\.js\?v=21\.2\.0/);
});

test('the previous contenteditable/execCommand engine is removed from runtime', () => {
  assert.doesNotMatch(app, /document\.execCommand\s*\(/);
  assert.doesNotMatch(editor, /document\.execCommand\s*\(/);
  assert.doesNotMatch(app, /richEditorSavedRange|richEditorCommand/);
  assert.doesNotMatch(editor, /richEditorSavedRange|richEditorCommand/);
});

test('Tiptap StarterKit and dedicated extensions cover the document schema', () => {
  assert.match(extensionsSource, /StarterKit\.configure\(/);
  assert.match(extensionsSource, /heading:\s*\{\s*levels:\s*\[1,\s*2,\s*3,\s*4,\s*5,\s*6\]/);
  assert.match(extensionsSource, /link:\s*\{\s*openOnClick:\s*false/);
  assert.match(extensionsSource, /undoRedo:\s*\{\s*depth:\s*100\s*\}/);
  assert.match(extensionsSource, /RichTextStyle/);
  assert.match(extensionsSource, /TextAlign\.configure/);
  assert.match(extensionsSource, /Superscript/);
  assert.match(extensionsSource, /Subscript/);
  assert.match(extensionsSource, /Placeholder\.configure/);
  assert.match(extensionsSource, /TableKit\.configure/);
  assert.match(extensionsSource, /IndentExtension/);
  // Preserve custom legacy CSS font sizes when opening and re-saving old HTML,
  // while keeping the toolbar's six preset choices as a UI convenience.
  assert.match(editor, /amount >= 8 && amount <= 48/);
  assert.match(editor, /match\[2\]\.toLowerCase\(\)/);
});

test('the toolbar maps formatting, history, table and link controls to Tiptap commands', () => {
  for (const command of [
    'undo', 'redo', 'bold', 'italic', 'underline', 'strike', 'superscript',
    'subscript', 'code', 'clearFormat', 'alignLeft', 'alignCenter', 'alignRight',
    'alignJustify', 'indent', 'outdent', 'bulletList', 'orderedList', 'blockquote',
    'horizontalRule', 'addRow', 'addColumn', 'deleteRow', 'deleteColumn', 'deleteTable',
    'insertTable', 'link', 'unlink',
  ]) {
    assert.match(editor, new RegExp(`case '${command}'`), `missing Tiptap command ${command}`);
    assert.ok(toolbarSource.includes(`'${command}'`), `missing toolbar control ${command}`);
  }
  assert.match(editor, /setMark\('textStyle'/);
  assert.match(editor, /toggleHeading\(/);
  assert.match(editor, /setTextAlign\(/);
});

test('custom image node can parse and serialize old image-frame and plain-image HTML', () => {
  const imageNodeStart = editor.indexOf('const RichImageFrame = Node.create');
  const attachmentNodeStart = editor.indexOf('const RichAttachment = Node.create');
  const imageNode = editor.slice(imageNodeStart, attachmentNodeStart);
  assert.match(imageNode, /\{ tag: 'span\.rich-image-frame' \}/);
  assert.match(imageNode, /\{ tag: 'img\[src\]' \}/);
  assert.match(imageNode, /data-storage-ref/);
  assert.match(imageNode, /supabase-storage:\/\//);
  assert.match(imageNode, /rich-image-resize-handle/);
  assert.match(imageNode, /pointerdown/);
  assert.match(imageNode, /ArrowUp/);
  assert.match(imageNode, /setNodeMarkup/);
  assert.match(imageNode, /renderHTML\(/);
});

test('custom attachment node preserves the previous rich-attachment anchor format', () => {
  const nodeStart = editor.indexOf('const RichAttachment = Node.create');
  const nodeEnd = editor.indexOf('\nfunction extensions()', nodeStart);
  const node = editor.slice(nodeStart, nodeEnd);
  assert.match(node, /a\.rich-attachment\[download\]/);
  assert.match(node, /data-storage-ref/);
  assert.match(node, /download:/);
  assert.match(node, /label:/);
  assert.match(node, /renderHTML\(/);
});

test('existing HTML remains the persistence format and is synchronized before save', () => {
  assert.match(app, /function renderRichNoteEditor\(/);
  assert.match(app, /<textarea class="rich-editor-content-hidden" name="\$\{esc\(fieldName\)\}"/);
  assert.match(editor, /function syncHidden\(host, editor\)/);
  assert.match(editor, /hidden\.value = editor\.getHTML\(\)/);
  assert.match(editor, /export function syncForm\(form\)/);
  assert.match(editor, /hidden\.value = editor\.getHTML\(\)/);
  assert.match(app, /window\.RichEditor\.syncForm\(form\)/);
  assert.match(app, /sanitizeKnowledgeHtml\(hidden\?hidden\.value/);
});

test('the app-owned media pipeline still handles both Supabase and offline media', () => {
  assert.match(app, /syncApi\.uploadMediaFile\(file,mime/);
  assert.match(app, /new FileReader\(\)/);
  assert.match(app, /readAsDataURL\(file\)/);
  assert.match(app, /editorApi\.insertImage\(host/);
  assert.match(app, /editorApi\.insertAttachment\(host/);
  assert.match(editor, /export function insertImage\(/);
  assert.match(editor, /export function insertAttachment\(/);
  assert.match(editor, /resolveRichStorageReferences/);
  assert.match(app, /cleanupRemovedKnowledgeMedia\(previous\.content,note\.content\)/);
});

test('storage references and HTML allowlist remain compatible with knowledge-card HTML', () => {
  assert.match(app, /function sanitizeKnowledgeHtml\(/);
  for (const tag of ['P', 'H1', 'H2', 'H3', 'STRONG', 'EM', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'PRE', 'CODE', 'A', 'IMG', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD']) {
    assert.ok(app.includes(`'${tag}'`), `sanitizer should continue to support ${tag}`);
  }
  assert.match(app, /knowledge-media/);
  assert.match(app, /data-storage-ref/);
  assert.match(app, /font-family:/);
  assert.match(app, /font-size:/);
  assert.match(app, /background-color:/);
  assert.match(app, /margin-left:/);
  assert.match(app, /child\.getAttribute\('data-colwidth'\)\|\|child\.getAttribute\('colwidth'\)/);
  assert.match(app, /attrs\['data-colwidth'\]=widths\.join\(','\)/);
  assert.match(app, /result\.push\('width:'\+width\)/);
});

test('editor load and initialization failures preserve the original HTML and block saving', () => {
  assert.match(loader, /\.catch\(error =>/);
  assert.match(loader, /rich-editor-error/);
  assert.match(app, /window\.addEventListener\('rich-editor-error'/);
  assert.match(app, /当前禁止保存以避免数据丢失/);
  assert.match(editor, /编辑器启动失败，正文尚未修改/);
  assert.match(editor, /control\.disabled = true/);
});

test('editor lifecycle is tied to modal render and close to avoid stale instances', () => {
  assert.match(app, /window\.RichEditor\?\.destroyAll\?\.\(modalRoot\)/);
  assert.match(app, /window\.RichEditor\?\.mountAll\?\.\(modalRoot\)/);
  assert.match(editor, /export function destroyAll\(root = document\)/);
  assert.match(editor, /editor\.destroy\(\)/);
  assert.match(editor, /instances\.delete\(host\)/);
});

test('the editor toolbar and content surface have visible and accessible Tiptap styling', () => {
  assert.match(css, /\.tiptap-toolbar/);
  assert.match(css, /\.rich-editor-surface\.tiptap/);
  assert.match(css, /\.rich-image-resize-handle/);
  assert.match(css, /\.tiptap\s*\{/);
  assert.match(editor, /role: 'textbox'/);
  assert.match(editor, /aria-multiline/);
  assert.match(editor, /aria-label/);
  assert.match(editor, /toolbarPlaceholder\.setAttribute\(attribute/);
  assert.match(editor, /toolbarPlaceholder\.removeAttribute\('aria-live'\)/);
  assert.match(editor, /role="toolbar"/);
  assert.match(editor, /aria-label="知识卡片富文本工具栏"/);
});

test('documentation accurately describes local bundling, offline cache, backup and legacy-test status', () => {
  assert.match(readme, /Tiptap 3\.35\.1/);
  assert.match(readme, /自托管/);
  assert.match(readme, /Service Worker/);
  assert.match(readme, /不包含 Storage 二进制文件/);
  assert.doesNotMatch(readme, /tests\/rich-editor-composition-chromium\.py/);
  assert.doesNotMatch(readme, /tests\/rich-editor-full-tool-matrix-chromium\.py/);
});
