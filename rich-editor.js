/*
 * Zhixing Workspace — Tiptap editor integration.
 * Tiptap 3.35.1 (MIT) is bundled into a same-origin browser ESM asset during the static build.
 * Content remains sanitized, interoperable HTML in the existing notes[].content field.
 * Uploads, Storage references, offline Data URLs and orphan cleanup remain app-owned.
 */
import { Editor, Extension, Node } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { TextStyle } from '@tiptap/extension-text-style';
import TextAlign from '@tiptap/extension-text-align';
import Superscript from '@tiptap/extension-superscript';
import Subscript from '@tiptap/extension-subscript';
import { TableKit } from '@tiptap/extension-table';
import { Placeholder } from '@tiptap/extensions';

const VERSION = '3.35.1';
const instances = new Map();

const FONT_FAMILIES = {
  Arial: 'Arial, Helvetica, sans-serif',
  'Microsoft YaHei': '"Microsoft YaHei", "Noto Sans CJK SC", sans-serif',
  SimHei: 'SimHei, "WenQuanYi Zen Hei", "Noto Sans CJK JP", sans-serif',
  SimSun: 'SimSun, "Noto Serif CJK SC", serif',
  KaiTi: 'KaiTi, STKaiti, "AR PL KaitiM GB", cursive',
  FangSong: 'FangSong, STFangsong, "AR PL SungtiL GB", serif',
  LiSu: 'LiSu, STLiti, "AR PL Mingti2L Big5", fantasy',
  YouYuan: 'YouYuan, STYuanti, "Noto Sans CJK HK", sans-serif',
  Georgia: 'Georgia, "Noto Serif", serif',
  Consolas: 'Consolas, "Noto Sans Mono CJK SC", monospace',
};

const safeFont = value => FONT_FAMILIES[value] || '';
const safeSize = value => {
  const match = /^(\d{1,2}(?:\.\d{1,3})?)(px|pt|em|rem)$/i.exec(String(value || '').trim());
  if (!match) return null;
  const amount = Number(match[1]);
  return Number.isFinite(amount) && amount >= 8 && amount <= 48
    ? `${amount}${match[2].toLowerCase()}`
    : null;
};
const safeDimension = (value, fallback) => {
  const n = Math.round(Number(value));
  return Number.isFinite(n) ? Math.max(80, Math.min(1600, n)) : fallback;
};
const safeColor = value => {
  const color = String(value || '').trim();
  if (/^#[0-9a-f]{3,8}$/i.test(color)) return color;
  if (/^(?:rgba?|hsla?)\([0-9.%\s,\/deg+-]+\)$/i.test(color)) return color;
  if (/^(?:black|white|red|green|blue|yellow|orange|purple|pink|gray|grey|silver|navy|teal|maroon|olive|lime|aqua|fuchsia|transparent)$/i.test(color)) return color;
  return null;
};
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[character]));

const RichTextStyle = TextStyle.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      fontFamily: {
        default: null,
        parseHTML: element => element.style.fontFamily || null,
        renderHTML: attrs => {
          const family = Object.keys(FONT_FAMILIES).find(key =>
            String(attrs.fontFamily || '').toLowerCase().includes(key.toLowerCase()),
          );
          return family ? { style: `font-family:${FONT_FAMILIES[family]}` } : {};
        },
      },
      fontSize: {
        default: null,
        parseHTML: element => safeSize(element.style.fontSize),
        renderHTML: attrs => {
          const size = safeSize(attrs.fontSize);
          return size ? { style: `font-size:${size}` } : {};
        },
      },
      color: {
        default: null,
        parseHTML: element => safeColor(element.style.color),
        renderHTML: attrs => safeColor(attrs.color) ? { style: `color:${safeColor(attrs.color)}` } : {},
      },
      backgroundColor: {
        default: null,
        parseHTML: element => safeColor(element.style.backgroundColor),
        renderHTML: attrs => safeColor(attrs.backgroundColor)
          ? { style: `background-color:${safeColor(attrs.backgroundColor)}` }
          : {},
      },
    };
  },
});

const IndentExtension = Extension.create({
  name: 'zhixingIndent',
  addGlobalAttributes() {
    return [{
      types: ['paragraph', 'heading'],
      attributes: {
        indentLevel: {
          default: 0,
          parseHTML: element => {
            const px = Number.parseFloat(element.style.marginLeft || '0');
            return Number.isFinite(px) ? Math.max(0, Math.min(6, Math.round(px / 24))) : 0;
          },
          renderHTML: attrs => {
            const level = Math.max(0, Math.min(6, Number(attrs.indentLevel) || 0));
            return level ? { style: `margin-left:${level * 24}px` } : {};
          },
        },
      },
    }];
  },
});

function imageAttrs(element) {
  const image = element.matches?.('img') ? element : element.querySelector?.('img');
  const source = image?.getAttribute('data-storage-ref') || image?.getAttribute('src') ||
    element.getAttribute('data-storage-ref') || element.getAttribute('src') || null;
  const widthValue = element.style?.width || image?.style?.width || '';
  const heightValue = element.style?.height || image?.style?.height || '';
  return {
    src: source,
    alt: image?.getAttribute('alt') || element.getAttribute('alt') || '插入的图片',
    title: image?.getAttribute('title') || element.getAttribute('title') || null,
    width: safeDimension(widthValue.replace('px', ''), 480),
    height: safeDimension(heightValue.replace('px', ''), 320),
  };
}

const RichImageFrame = Node.create({
  name: 'richImageFrame',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    return {
      src: { default: null, parseHTML: element => imageAttrs(element).src, renderHTML: () => ({}) },
      alt: { default: '插入的图片', parseHTML: element => imageAttrs(element).alt, renderHTML: () => ({}) },
      title: { default: null, parseHTML: element => imageAttrs(element).title, renderHTML: () => ({}) },
      width: { default: 480, parseHTML: element => imageAttrs(element).width, renderHTML: () => ({}) },
      height: { default: 320, parseHTML: element => imageAttrs(element).height, renderHTML: () => ({}) },
    };
  },
  parseHTML() {
    return [
      { tag: 'span.rich-image-frame' },
      { tag: 'img[src]' },
    ];
  },
  renderHTML({ node }) {
    const { src, alt, title, width, height } = node.attrs;
    const imageAttributes = {
      src,
      alt: alt || '插入的图片',
      style: 'width:100%;height:100%;object-fit:contain;display:block;max-width:100%',
    };
    if (title) imageAttributes.title = title;
    if (String(src || '').startsWith('supabase-storage://')) imageAttributes['data-storage-ref'] = src;
    return ['span', {
      class: 'rich-image-frame',
      contenteditable: 'false',
      style: `display:inline-block;width:${safeDimension(width, 480)}px;height:${safeDimension(height, 320)}px;max-width:100%;overflow:hidden;vertical-align:middle;box-sizing:border-box`,
    }, ['img', imageAttributes]];
  },
  addNodeView() {
    return ({ node, view, getPos }) => {
      const dom = document.createElement('span');
      dom.className = 'rich-image-frame';
      dom.contentEditable = 'false';
      dom.dataset.tiptapImageNode = 'true';
      const image = document.createElement('img');
      image.draggable = false;
      image.alt = node.attrs.alt || '插入的图片';
      image.style.cssText = 'width:100%;height:100%;object-fit:contain;display:block;max-width:100%';
      const handle = document.createElement('span');
      handle.className = 'rich-image-resize-handle';
      handle.setAttribute('role', 'slider');
      handle.setAttribute('aria-label', '拖动调整图片大小');
      handle.setAttribute('tabindex', '0');
      handle.contentEditable = 'false';
      dom.append(image, handle);

      const render = current => {
        const attrs = current.attrs;
        dom.style.cssText = `display:inline-block;position:relative;width:${safeDimension(attrs.width, 480)}px;height:${safeDimension(attrs.height, 320)}px;max-width:100%;overflow:hidden;vertical-align:middle;box-sizing:border-box`;
        image.src = attrs.src || '';
        image.alt = attrs.alt || '插入的图片';
        if (attrs.title) image.title = attrs.title;
        else image.removeAttribute('title');
        if (String(attrs.src || '').startsWith('supabase-storage://')) {
          image.setAttribute('data-storage-ref', attrs.src);
          image.removeAttribute('data-storage-resolved');
        } else {
          image.removeAttribute('data-storage-ref');
          image.removeAttribute('data-storage-resolved');
        }
      };
      render(node);

      let drag = null;
      handle.addEventListener('pointerdown', event => {
        event.preventDefault();
        event.stopPropagation();
        const rect = dom.getBoundingClientRect();
        drag = {
          x: event.clientX,
          y: event.clientY,
          width: rect.width,
          height: rect.height,
          pointerId: event.pointerId,
        };
        handle.setPointerCapture?.(event.pointerId);
      });
      handle.addEventListener('pointermove', event => {
        if (!drag || drag.pointerId !== event.pointerId) return;
        const width = Math.max(90, Math.min(1600, drag.width + event.clientX - drag.x));
        const height = Math.max(60, Math.min(1200, drag.height + event.clientY - drag.y));
        dom.style.width = `${Math.round(width)}px`;
        dom.style.height = `${Math.round(height)}px`;
      });
      const finishResize = event => {
        if (!drag || drag.pointerId !== event.pointerId) return;
        const width = safeDimension(dom.getBoundingClientRect().width, node.attrs.width);
        const height = safeDimension(dom.getBoundingClientRect().height, node.attrs.height);
        drag = null;
        try {
          const pos = getPos();
          if (typeof pos === 'number') {
            const current = view.state.doc.nodeAt(pos);
            if (current?.type.name === 'richImageFrame') {
              view.dispatch(view.state.tr.setNodeMarkup(pos, undefined, { ...current.attrs, width, height }));
            }
          }
        } catch (error) {
          console.warn('[ZhixingWorkspace] Could not persist image dimensions.', error);
        }
      };
      handle.addEventListener('pointerup', finishResize);
      handle.addEventListener('pointercancel', finishResize);
      handle.addEventListener('keydown', event => {
        if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        event.preventDefault();
        event.stopPropagation();
        try {
          const pos = getPos();
          const current = typeof pos === 'number' ? view.state.doc.nodeAt(pos) : null;
          if (!current || current.type.name !== 'richImageFrame') return;
          const step = event.shiftKey ? 20 : 5;
          const width = safeDimension(current.attrs.width + (event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0), current.attrs.width);
          const height = safeDimension(current.attrs.height + (event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0), current.attrs.height);
          view.dispatch(view.state.tr.setNodeMarkup(pos, undefined, { ...current.attrs, width, height }));
        } catch (error) {
          console.warn('[ZhixingWorkspace] Could not keyboard-resize image.', error);
        }
      });
      return {
        dom,
        update(nextNode) {
          if (nextNode.type.name !== 'richImageFrame') return false;
          render(nextNode);
          return true;
        },
      };
    };
  },
});

const RichAttachment = Node.create({
  name: 'richAttachment',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    return {
      href: { default: null, parseHTML: element => element.getAttribute('data-storage-ref') || element.getAttribute('href') || null },
      download: { default: '附件', parseHTML: element => element.getAttribute('download') || '附件' },
      title: { default: null, parseHTML: element => element.getAttribute('title') || null },
      label: {
        default: '附件',
        parseHTML: element => element.querySelector('strong')?.textContent?.trim() ||
          element.textContent?.replace(/下载/g, '').trim() || element.getAttribute('download') || '附件',
      },
    };
  },
  parseHTML() { return [{ tag: 'a.rich-attachment[download]' }]; },
  renderHTML({ node }) {
    const { href, download, title, label } = node.attrs;
    const attributes = {
      class: 'rich-attachment',
      href,
      download: download || '附件',
      title: title || `下载附件：${download || '附件'}`,
      contenteditable: 'false',
    };
    if (String(href || '').startsWith('supabase-storage://')) attributes['data-storage-ref'] = href;
    return ['a', attributes,
      ['span', { class: 'rich-attachment-icon', 'aria-hidden': 'true' }, '📎'],
      ['strong', {}, label || download || '附件'],
      ['span', {}, '下载'],
    ];
  },
});

function extensions() {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3, 4, 5, 6] },
      link: { openOnClick: false, autolink: true, linkOnPaste: true },
      undoRedo: { depth: 100 },
    }),
    RichTextStyle,
    TextAlign.configure({ types: ['heading', 'paragraph'] }),
    Superscript,
    Subscript,
    Placeholder.configure({ placeholder: ({ editor }) => editor.options.editorProps.attributes['data-placeholder'] || '请输入正文内容…' }),
    TableKit.configure({
      table: { resizable: true, HTMLAttributes: { class: 'rich-content-table' } },
      tableCell: { HTMLAttributes: {} },
      tableHeader: { HTMLAttributes: {} },
    }),
    IndentExtension,
    RichImageFrame,
    RichAttachment,
  ];
}

function button(label, command, text = label) {
  return `<button type="button" class="rich-tool-button tiptap-tool-button" data-tiptap-command="${command}" title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}" aria-pressed="false">${text}</button>`;
}
function select(label, name, options, className = '') {
  return `<label class="rich-tool-select-wrap"><span class="tiptap-select-label">${escapeHtml(label)}</span><select class="rich-tool-select tiptap-tool-select ${className}" data-tiptap-select="${name}" aria-label="${escapeHtml(label)}">${options}</select></label>`;
}

export function renderToolbar() {
  const fonts = Object.keys(FONT_FAMILIES).map(font => `<option value="${escapeHtml(font)}">${escapeHtml(font)}</option>`).join('');
  const sizes = [[13, '小号 13'], [16, '标准 16'], [18, '大号 18'], [24, '较大 24'], [32, '特大 32'], [48, '超大 48']]
    .map(([value, label]) => `<option value="${value}">${label}</option>`).join('');
  const blocks = [['p', '正文'], ['h1', '标题 1'], ['h2', '标题 2'], ['h3', '标题 3'], ['h4', '标题 4'], ['blockquote', '引用'], ['codeBlock', '代码块']]
    .map(([value, label]) => `<option value="${value}">${label}</option>`).join('');
  const colors = [['#34463a', '默认'], ['#b42318', '红色'], ['#d97706', '橙色'], ['#15803d', '绿色'], ['#1d4ed8', '蓝色'], ['#7e22ce', '紫色'], ['#64748b', '灰色']]
    .map(([value, label]) => `<option value="${value}">${label}</option>`).join('');
  const highlights = [['', '无高亮'], ['#fff2a8', '黄色'], ['#d9f99d', '浅绿'], ['#bfdbfe', '浅蓝'], ['#fbcfe8', '浅粉'], ['#e9d5ff', '浅紫']]
    .map(([value, label]) => `<option value="${value}">${label}</option>`).join('');

  return `<div class="rich-editor-toolbar tiptap-toolbar" role="toolbar" aria-label="知识卡片富文本工具栏">
    <div class="rich-toolbar-head"><div><strong>编辑工具</strong><small>基于 Tiptap · 支持快捷键、表格和媒体</small></div><span class="rich-toolbar-tip">选择文字或定位光标后使用工具</span></div>
    <div class="rich-toolbar-groups">
      <div class="rich-toolbar-row rich-toolbar-row-primary">
        <section class="rich-tool-group rich-tool-group-style"><span class="rich-tool-group-label">字体与段落</span><div class="rich-tool-controls rich-tool-controls-selects">
          ${select('字体', 'fontFamily', `<option value="">默认字体</option>${fonts}`)}
          ${select('字号', 'fontSize', `<option value="">默认字号</option>${sizes}`)}
          ${select('段落样式', 'block', blocks, 'rich-heading-select')}
        </div></section>
        <section class="rich-tool-group rich-tool-group-history"><span class="rich-tool-group-label">编辑历史</span><div class="rich-tool-controls">
          ${button('撤销 Ctrl/⌘+Z', 'undo', '↶')}${button('重做 Ctrl/⌘+Shift+Z', 'redo', '↷')}
        </div></section>
        <section class="rich-tool-group rich-tool-group-format"><span class="rich-tool-group-label">文字强调</span><div class="rich-tool-controls">
          ${button('加粗 Ctrl/⌘+B', 'bold', '<strong>B</strong>')}${button('斜体 Ctrl/⌘+I', 'italic', '<em>I</em>')}${button('下划线 Ctrl/⌘+U', 'underline', '<u>U</u>')}${button('删除线', 'strike', '<s>S</s>')}${button('上标', 'superscript', 'x<sup>2</sup>')}${button('下标', 'subscript', 'x<sub>2</sub>')}${button('行内代码', 'code', '&lt;/&gt;')}${button('清除格式', 'clearFormat', '清除')}
        </div></section>
        <section class="rich-tool-group rich-tool-group-color"><span class="rich-tool-group-label">颜色与高亮</span><div class="rich-tool-controls">
          ${select('文字颜色', 'color', colors)}${select('文本高亮', 'backgroundColor', highlights)}
        </div></section>
      </div>
      <div class="rich-toolbar-row rich-toolbar-row-secondary">
        <section class="rich-tool-group rich-tool-group-paragraph"><span class="rich-tool-group-label">段落排版</span><div class="rich-tool-controls">
          ${button('左对齐', 'alignLeft', '左对齐')}${button('居中', 'alignCenter', '居中')}${button('右对齐', 'alignRight', '右对齐')}${button('两端对齐', 'alignJustify', '两端')}
          ${button('减少缩进', 'outdent', '减少缩进')}${button('增加缩进', 'indent', '增加缩进')}
          ${button('项目符号', 'bulletList', '• 列表')}${button('编号列表', 'orderedList', '1. 列表')}${button('引用', 'blockquote', '引用')}${button('分隔线', 'horizontalRule', '分隔线')}
        </div></section>
        <section class="rich-tool-group rich-tool-group-insert"><span class="rich-tool-group-label">链接与表格</span><div class="rich-tool-controls">
          ${button('插入或编辑链接', 'link', '链接')}${button('取消链接', 'unlink', '取消链接')}${button('插入表格', 'insertTable', '插入表格')}
          ${button('表格下方插行', 'addRow', '+ 行')}${button('表格右侧插列', 'addColumn', '+ 列')}${button('删除当前行', 'deleteRow', '删行')}${button('删除当前列', 'deleteColumn', '删列')}${button('删除表格', 'deleteTable', '删表')}
        </div></section>
        <section class="rich-tool-group rich-tool-group-media"><span class="rich-tool-group-label">图片与附件</span><div class="rich-tool-controls rich-tool-controls-media">
          <button type="button" class="rich-tool-button tiptap-tool-button rich-tool-media-button rich-media-primary" data-rich-insert="image" title="在光标位置插入图片">▧ <span>插入图片</span></button>
          <button type="button" class="rich-tool-button tiptap-tool-button rich-tool-media-button" data-rich-insert="file" title="在光标位置插入附件">📎 <span>上传附件</span></button>
        </div></section>
      </div>
    </div>
  </div>`;
}

function getHost(target) {
  if (!target) return null;
  if (target.matches?.('[data-tiptap-mount]')) return target;
  return target.querySelector?.('[data-tiptap-mount]') || null;
}
function findEditor(target) {
  const host = getHost(target);
  return host ? instances.get(host) || null : null;
}
function syncHidden(host, editor) {
  const hidden = host.closest('.rich-editor-shell')?.querySelector('textarea[name="content"]');
  if (hidden) hidden.value = editor.getHTML();
}
function updateToolbar(wrap, editor) {
  if (!wrap?.isConnected || editor.isDestroyed) return;
  const active = {
    bold: editor.isActive('bold'), italic: editor.isActive('italic'), underline: editor.isActive('underline'),
    strike: editor.isActive('strike'), superscript: editor.isActive('superscript'), subscript: editor.isActive('subscript'),
    code: editor.isActive('code'), bulletList: editor.isActive('bulletList'), orderedList: editor.isActive('orderedList'),
    blockquote: editor.isActive('blockquote'), alignLeft: editor.isActive({ textAlign: 'left' }),
    alignCenter: editor.isActive({ textAlign: 'center' }), alignRight: editor.isActive({ textAlign: 'right' }),
    alignJustify: editor.isActive({ textAlign: 'justify' }),
  };
  wrap.querySelectorAll('[data-tiptap-command]').forEach(control => {
    const key = control.dataset.tiptapCommand;
    if (Object.hasOwn(active, key)) {
      control.classList.toggle('is-active', active[key]);
      control.setAttribute('aria-pressed', String(active[key]));
    }
    if (['addRow', 'addColumn', 'deleteRow', 'deleteColumn', 'deleteTable'].includes(key)) control.disabled = !editor.isActive('table');
    if (key === 'unlink') control.disabled = !editor.isActive('link');
  });
  const block = editor.isActive('heading') ? `h${editor.getAttributes('heading').level}`
    : editor.isActive('blockquote') ? 'blockquote' : editor.isActive('codeBlock') ? 'codeBlock' : 'p';
  const blockSelect = wrap.querySelector('[data-tiptap-select="block"]');
  if (blockSelect) blockSelect.value = block;
  const textAttrs = editor.getAttributes('textStyle') || {};
  const fontSelect = wrap.querySelector('[data-tiptap-select="fontFamily"]');
  if (fontSelect) fontSelect.value = Object.keys(FONT_FAMILIES).find(key =>
    String(textAttrs.fontFamily || '').toLowerCase().includes(key.toLowerCase()),
  ) || '';
  const sizeSelect = wrap.querySelector('[data-tiptap-select="fontSize"]');
  if (sizeSelect) sizeSelect.value = String(Number.parseInt(textAttrs.fontSize, 10) || '');
  const colorSelect = wrap.querySelector('[data-tiptap-select="color"]');
  if (colorSelect) colorSelect.value = safeColor(textAttrs.color) || '#34463a';
  const backgroundSelect = wrap.querySelector('[data-tiptap-select="backgroundColor"]');
  if (backgroundSelect) backgroundSelect.value = safeColor(textAttrs.backgroundColor) || '';
}
function setIndent(editor, delta) {
  if (editor.isActive('bulletList') || editor.isActive('orderedList')) {
    const command = delta > 0
      ? editor.chain().focus().sinkListItem('listItem')
      : editor.chain().focus().liftListItem('listItem');
    command.run();
    return;
  }
  const type = editor.isActive('heading') ? 'heading' : 'paragraph';
  const current = Number(editor.getAttributes(type).indentLevel) || 0;
  editor.chain().focus().updateAttributes(type, { indentLevel: Math.max(0, Math.min(6, current + delta)) }).run();
}
function handleCommand(editor, command) {
  const chain = editor.chain().focus();
  switch (command) {
    case 'undo': chain.undo().run(); break;
    case 'redo': chain.redo().run(); break;
    case 'bold': chain.toggleBold().run(); break;
    case 'italic': chain.toggleItalic().run(); break;
    case 'underline': chain.toggleUnderline().run(); break;
    case 'strike': chain.toggleStrike().run(); break;
    case 'superscript': chain.toggleSuperscript().run(); break;
    case 'subscript': chain.toggleSubscript().run(); break;
    case 'code': chain.toggleCode().run(); break;
    case 'clearFormat': chain.unsetAllMarks().clearNodes().run(); break;
    case 'alignLeft': chain.setTextAlign('left').run(); break;
    case 'alignCenter': chain.setTextAlign('center').run(); break;
    case 'alignRight': chain.setTextAlign('right').run(); break;
    case 'alignJustify': chain.setTextAlign('justify').run(); break;
    case 'indent': setIndent(editor, 1); break;
    case 'outdent': setIndent(editor, -1); break;
    case 'bulletList': chain.toggleBulletList().run(); break;
    case 'orderedList': chain.toggleOrderedList().run(); break;
    case 'blockquote': chain.toggleBlockquote().run(); break;
    case 'horizontalRule': chain.setHorizontalRule().run(); break;
    case 'addRow': chain.addRowAfter().run(); break;
    case 'addColumn': chain.addColumnAfter().run(); break;
    case 'deleteRow': chain.deleteRow().run(); break;
    case 'deleteColumn': chain.deleteColumn().run(); break;
    case 'deleteTable': chain.deleteTable().run(); break;
    case 'insertTable': {
      const rows = Math.max(1, Math.min(12, Number(window.prompt('表格行数（1–12）', '3')) || 3));
      const cols = Math.max(1, Math.min(8, Number(window.prompt('表格列数（1–8）', '3')) || 3));
      chain.insertTable({ rows, cols, withHeaderRow: true }).run();
      break;
    }
    case 'link': {
      const existing = editor.getAttributes('link').href || '';
      const url = window.prompt('输入链接地址（http:// 或 https://）', existing);
      if (url === null) break;
      const normalized = String(url).trim();
      if (!/^https?:\/\//i.test(normalized)) {
        window.EmbeddedLearningApp?.notify?.('链接必须以 http:// 或 https:// 开头。');
        break;
      }
      if (editor.state.selection.empty) {
        editor.chain().focus().insertContent({ type: 'text', text: normalized, marks: [{ type: 'link', attrs: { href: normalized } }] }).run();
      } else {
        editor.chain().focus().setLink({ href: normalized }).run();
      }
      break;
    }
    case 'unlink': chain.unsetLink().run(); break;
  }
}
function bindToolbar(wrap, editor) {
  if (wrap.dataset.tiptapToolbarBound === '1') return;
  wrap.dataset.tiptapToolbarBound = '1';
  wrap.addEventListener('mousedown', event => {
    if (event.target.closest('.tiptap-toolbar button')) event.preventDefault();
  });
  wrap.addEventListener('click', event => {
    const control = event.target.closest('[data-tiptap-command]');
    if (!control) return;
    event.preventDefault();
    handleCommand(editor, control.dataset.tiptapCommand);
    updateToolbar(wrap, editor);
  });
  wrap.addEventListener('change', event => {
    const control = event.target.closest('[data-tiptap-select]');
    if (!control) return;
    const value = control.value;
    const chain = editor.chain().focus();
    switch (control.dataset.tiptapSelect) {
      case 'fontFamily':
        if (safeFont(value)) chain.setMark('textStyle', { fontFamily: safeFont(value) }).run();
        else chain.setMark('textStyle', { fontFamily: null }).run();
        break;
      case 'fontSize':
        if (safeSize(value)) chain.setMark('textStyle', { fontSize: safeSize(value) }).run();
        else chain.setMark('textStyle', { fontSize: null }).run();
        break;
      case 'color': chain.setMark('textStyle', { color: safeColor(value) }).run(); break;
      case 'backgroundColor': chain.setMark('textStyle', { backgroundColor: safeColor(value) }).run(); break;
      case 'block':
        if (value === 'p') chain.setParagraph().run();
        else if (/^h[1-6]$/.test(value)) chain.toggleHeading({ level: Number(value.slice(1)) }).run();
        else if (value === 'blockquote') chain.toggleBlockquote().run();
        else if (value === 'codeBlock') chain.toggleCodeBlock().run();
        break;
    }
    updateToolbar(wrap, editor);
  });
}

function mount(host) {
  if (instances.has(host)) return instances.get(host);
  const wrap = host.closest('.rich-editor-shell');
  const hidden = wrap?.querySelector('textarea[name="content"]');
  const initial = hidden?.value || '';
  const toolbarPlaceholder = wrap?.querySelector('[data-tiptap-toolbar-placeholder]');
  if (toolbarPlaceholder) {
    const template = document.createElement('template');
    template.innerHTML = renderToolbar();
    const toolbar = template.content.firstElementChild;
    toolbarPlaceholder.innerHTML = toolbar.innerHTML;
    // Keep the existing toolbar host in place for the app's dock/scroll observer,
    // but transfer the semantics from the generated toolbar root.
    for (const attribute of ['role', 'aria-label']) {
      if (toolbar.hasAttribute(attribute)) toolbarPlaceholder.setAttribute(attribute, toolbar.getAttribute(attribute));
    }
    toolbarPlaceholder.removeAttribute('aria-live');
    toolbarPlaceholder.classList.remove('tiptap-toolbar-loading');
    toolbarPlaceholder.classList.add('tiptap-toolbar');
  }
  host.innerHTML = '';
  const editor = new Editor({
    element: host,
    extensions: extensions(),
    content: initial,
    autofocus: false,
    injectCSS: false,
    editorProps: {
      attributes: {
        class: 'tiptap rich-editor-surface',
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': host.dataset.label || '知识卡片正文',
        'data-placeholder': host.dataset.placeholder || '在这里输入内容。可在光标位置插入图片或附件。',
      },
    },
    onCreate: ({ editor: instance }) => syncHidden(host, instance),
    onUpdate: ({ editor: instance }) => {
      syncHidden(host, instance);
      window.EmbeddedLearningApp?.resolveRichStorageReferences?.(host);
    },
  });
  instances.set(host, editor);
  if (wrap) {
    bindToolbar(wrap, editor);
    editor.on('update', () => updateToolbar(wrap, editor));
    editor.on('selectionUpdate', () => updateToolbar(wrap, editor));
    updateToolbar(wrap, editor);
  }
  host.dataset.tiptapState = 'ready';
  const form = host.closest('form');
  Array.from(form?.elements || []).filter(control => control.matches?.('button[type="submit"],input[type="submit"]')).forEach(control => {
    if (control.dataset.tiptapLoadingDisabled === '1') { control.disabled = false; delete control.dataset.tiptapLoadingDisabled; }
  });
  window.EmbeddedLearningApp?.resolveRichStorageReferences?.(host);
  return editor;
}

export function mountAll(root = document) {
  const hosts = [];
  if (root.matches?.('[data-tiptap-mount]')) hosts.push(root);
  if (root.querySelectorAll) hosts.push(...root.querySelectorAll('[data-tiptap-mount]'));
  hosts.forEach(host => {
    try { mount(host); }
    catch (error) {
      host.dataset.tiptapState = 'error';
      const wrap = host.closest('.rich-editor-shell');
      const placeholder = wrap?.querySelector('[data-tiptap-toolbar-placeholder]');
      if (placeholder) { placeholder.textContent = '编辑器启动失败，正文尚未修改。请检查本地构建资源后重新打开。'; placeholder.classList.add('tiptap-toolbar-load-error'); }
      host.textContent = '富文本编辑器初始化失败；原有内容仍保留在隐藏字段中，暂时禁止保存以避免数据丢失。';
      const form = host.closest('form');
      Array.from(form?.elements || []).filter(control => control.matches?.('button[type="submit"],input[type="submit"]')).forEach(control => { control.disabled = true; });
      console.error('[ZhixingWorkspace] Self-hosted Tiptap editor initialization failed.', error);
    }
  });
}

export function get(target) { return findEditor(target); }
export function getHTML(target) { return findEditor(target)?.getHTML() || ''; }
export function getText(target) { return findEditor(target)?.getText() || ''; }
export function hasMedia(target) {
  const editor = findEditor(target);
  if (!editor) return false;
  let found = false;
  editor.state.doc.descendants(node => {
    if (node.type.name === 'richImageFrame' || node.type.name === 'richAttachment') found = true;
  });
  return found;
}
export function insertImage(target, attrs) {
  const editor = findEditor(target);
  if (!editor) throw new Error('富文本编辑器尚未初始化。');
  editor.chain().focus().insertContent({ type: 'richImageFrame', attrs: {
    src: attrs.src,
    alt: attrs.alt || '插入的图片',
    title: attrs.title || null,
    width: safeDimension(attrs.width, 480),
    height: safeDimension(attrs.height, 320),
  } }).run();
}
export function insertAttachment(target, attrs) {
  const editor = findEditor(target);
  if (!editor) throw new Error('富文本编辑器尚未初始化。');
  editor.chain().focus().insertContent({ type: 'richAttachment', attrs: {
    href: attrs.href,
    download: attrs.download || '附件',
    title: attrs.title || `下载附件：${attrs.download || '附件'}`,
    label: attrs.label || attrs.download || '附件',
  } }).run();
}
export function syncForm(form) {
  const host = form?.querySelector('[data-tiptap-mount]');
  const editor = host && instances.get(host);
  const hidden = form?.querySelector('textarea[name="content"]');
  if (!editor || !hidden) return false;
  hidden.value = editor.getHTML();
  return true;
}
export function destroyAll(root = document) {
  for (const [host, editor] of [...instances.entries()]) {
    if (host === root || root.contains?.(host)) {
      editor.destroy();
      instances.delete(host);
    }
  }
}

window.RichEditor = {
  version: VERSION,
  mountAll,
  get,
  getHTML,
  getText,
  hasMedia,
  insertImage,
  insertAttachment,
  syncForm,
  destroyAll,
};
window.dispatchEvent(new CustomEvent('rich-editor-ready', { detail: { version: VERSION } }));
