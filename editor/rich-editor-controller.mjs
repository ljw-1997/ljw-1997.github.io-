/*
 * DOM-side Rich Editor selection and toolbar controller.
 * Persistence sanitization is injected by the owning page/application layer.
 */
export function createRichEditorController({ sanitizeKnowledgeHtml } = {}) {
  if (typeof sanitizeKnowledgeHtml !== 'function') {
    throw new TypeError('createRichEditorController requires sanitizeKnowledgeHtml().');
  }
let richEditorSavedRange=null;
function richEditorFromNode(node){const el=node&&node.nodeType===1?node:node&&node.parentElement;return el&&el.closest?el.closest('[data-rich-editor]'):null;}
function richSelectionNode(editor){const sel=window.getSelection();if(sel&&sel.rangeCount&&editor.contains(sel.anchorNode))return sel.anchorNode;const saved=editor._richSavedRange||richEditorSavedRange;return saved&&saved.commonAncestorContainer&&editor.contains(saved.commonAncestorContainer)?saved.startContainer:null;}
function richClosestNode(node,editor,selector){let el=node&&node.nodeType===1?node:node&&node.parentElement;while(el&&el!==editor){if(el.matches&&el.matches(selector))return el;el=el.parentElement;}return null;}
function richComputed(node){const el=node&&node.nodeType===1?node:node&&node.parentElement;try{return el?getComputedStyle(el):null;}catch(_){return null;}}
function richCommandState(editor,command){
 try{return !!document.queryCommandState(command);}catch(_){}
 const node=richSelectionNode(editor);if(!node)return false;
 const selectors={bold:'b,strong',italic:'i,em',underline:'u',strikeThrough:'s,strike,del',superscript:'sup',subscript:'sub'};
 if(selectors[command]&&richClosestNode(node,editor,selectors[command]))return true;
 if(command==='superscript'||command==='subscript'){const expected=command==='superscript'?'super':'sub';let el=node&&node.nodeType===1?node:node&&node.parentElement;while(el&&el!==editor){if((richComputed(el)?.verticalAlign||'').toLowerCase()===expected)return true;el=el.parentElement;}}
 if(command==='bold'||command==='italic'||command==='underline'||command==='strikeThrough'){
  const blocks=new Set(['P','DIV','H1','H2','H3','H4','H5','H6','BLOCKQUOTE','PRE','LI','UL','OL']);let el=node.nodeType===1?node:node.parentElement;
  while(el&&el!==editor&&!blocks.has(el.tagName)){const computed=richComputed(el);if(command==='bold'&&((el.style.fontWeight&&Number.parseInt(el.style.fontWeight,10)>=600)||computed?.fontWeight==='bold'))return true;if(command==='italic'&&(el.style.fontStyle==='italic'||computed?.fontStyle==='italic'))return true;if((command==='underline'||command==='strikeThrough')){const decoration=el.style.textDecorationLine||el.style.textDecoration||computed?.textDecorationLine||'';if(command==='underline'&&decoration.includes('underline'))return true;if(command==='strikeThrough'&&decoration.includes('line-through'))return true;}el=el.parentElement;}
 }
 if(command==='insertUnorderedList')return !!richClosestNode(node,editor,'ul');
 if(command==='insertOrderedList')return !!richClosestNode(node,editor,'ol');
 if(command==='justifyLeft'||command==='justifyCenter'||command==='justifyRight'||command==='justifyFull'){
  const block=richClosestNode(node,editor,'p,h1,h2,h3,h4,h5,h6,blockquote,pre,li,div');const align=block?(block.style.textAlign||richComputed(block)?.textAlign||'') :'';
  return command==='justifyLeft'?(!align||align==='left'||align==='start'):command==='justifyCenter'?align==='center':command==='justifyRight'?(align==='right'||align==='end'):align==='justify';
 }
 return false;
}
function richNormalizeColor(value){const text=String(value||'').trim().toLowerCase();if(!text)return '';const hex=text.match(/^#([0-9a-f]{3,8})$/i);if(hex){let h=hex[1];if(h.length===3)h=h.split('').map(x=>x+x).join('');return h.length===6?'#'+h:'';}const rgb=text.match(/rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/i);if(rgb)return '#'+rgb.slice(1,4).map(x=>Math.max(0,Math.min(255,Number(x))).toString(16).padStart(2,'0')).join('');return '';}
function richReadCommandValue(command){try{return String(document.queryCommandValue(command)||'').trim();}catch(_){return '';}}
function richReadBlock(editor){const node=richSelectionNode(editor);const block=richClosestNode(node,editor,'p,h1,h2,h3,h4,h5,h6,blockquote,pre,li,div');if(!block)return 'P';const tag=block.tagName.toUpperCase();return tag==='DIV'||tag==='LI'?'P':tag;}
function richFontSizeBasePixels(node,editor){
 const px=Number.parseFloat(richComputed(node)?.fontSize||'');if(!Number.isFinite(px))return NaN;
 let depth=0,el=node&&node.nodeType===1?node:node&&node.parentElement;
 while(el&&el!==editor){if(el.tagName==='SUP'||el.tagName==='SUB')depth++;el=el.parentElement;}
 return px/Math.pow(5/6,depth);
}
function richFontSizeOptionFromPixels(value){
 const px=Number.parseFloat(value);
 if(!Number.isFinite(px))return '3';
 // Inverse of the Chromium legacy FONT size table used by sanitizeKnowledgeHtml:
 // 2=13px, 3=16px, 4=18px, 5=24px, 6=32px, 7=48px.
 if(px<=14.5)return '2';
 if(px<=17)return '3';
 if(px<=21)return '4';
 if(px<=28)return '5';
 if(px<=40)return '6';
 return '7';
}
function richActiveSelectionRange(editor){
 const selection=window.getSelection();
 if(selection&&selection.rangeCount&&editor.contains(selection.anchorNode)&&editor.contains(selection.focusNode))return selection.getRangeAt(0);
 const saved=editor._richSavedRange||richEditorSavedRange;
 return saved&&saved.commonAncestorContainer&&editor.contains(saved.commonAncestorContainer)?saved:null;
}
function richReadFontSize(editor){
 const range=richActiveSelectionRange(editor);
 if(range&&!range.collapsed){
  const values=new Set();
  const walker=document.createTreeWalker(editor,NodeFilter.SHOW_TEXT);
  let textNode;
  while((textNode=walker.nextNode())){
   if(!textNode.nodeValue||!textNode.nodeValue.trim())continue;
   try{if(!range.intersectsNode(textNode))continue;}catch(_){continue;}
   values.add(richFontSizeOptionFromPixels(richFontSizeBasePixels(textNode,editor)||15));
   if(values.size>1)return '';
  }
  if(values.size===1){const only=values.values().next().value;if(only!=='__unknown__')return only;}
 }
 const node=range?range.startContainer:richSelectionNode(editor);
 const px=richFontSizeBasePixels(node,editor)||Number.parseFloat(richComputed(editor)?.fontSize||'15px');
 return richFontSizeOptionFromPixels(px);
}
function richFontFamilyOptionFromValue(value,options){
 const primary=String(value||'').split(',')[0].replace(/["\']/g,'').trim().toLowerCase();
 return options.find(option=>option.value.toLowerCase()===primary)?.value||'';
}
function richReadFontName(editor){
 const options=Array.from(editor.closest('.rich-editor-shell')?.querySelector('[data-rich-select="fontName"]')?.options||[]);
 const range=richActiveSelectionRange(editor);
 if(range&&!range.collapsed){
  const values=new Set();const walker=document.createTreeWalker(editor,NodeFilter.SHOW_TEXT);let textNode;
  while((textNode=walker.nextNode())){
   if(!textNode.nodeValue||!textNode.nodeValue.trim())continue;
   try{if(!range.intersectsNode(textNode))continue;}catch(_){continue;}
   const family=richComputed(textNode)?.fontFamily||'';const option=richFontFamilyOptionFromValue(family,options);
   values.add(option||'__unknown__');if(values.size>1)return '';
  }
  if(values.size===1)return values.values().next().value;
 }
 const node=range?range.startContainer:richSelectionNode(editor);
 const computedFamily=richComputed(node)?.fontFamily||'';
 const computedOption=richFontFamilyOptionFromValue(computedFamily,options);if(computedOption)return computedOption;
 const commandOption=richFontFamilyOptionFromValue(richReadCommandValue('fontName'),options);
 return commandOption||'Arial';
}
function richReadColor(editor,command,cssProp){let value=richNormalizeColor(richReadCommandValue(command));if(!value&&command==='hiliteColor')value=richNormalizeColor(richReadCommandValue('backColor'));if(command==='hiliteColor'&&value==='#ffffff')return '';if(value)return value;const node=richSelectionNode(editor);let el=node&&node.nodeType===1?node:node&&node.parentElement;while(el&&el!==editor){const raw=richComputed(el)?.[cssProp]||'';const color=richNormalizeColor(raw);if(color)return color;if(cssProp==='backgroundColor'&&raw&&raw!=='transparent'&&!raw.includes('0, 0, 0, 0'))return '';el=el.parentElement;}return '';}
function richSetSelectState(select,value){if(!select)return;const option=Array.from(select.options).find(o=>o.value.toLowerCase()===String(value||'').toLowerCase());select.classList.toggle('is-mixed',!option);select.dataset.currentValue=String(value||'');if(option)select.value=option.value;else if(!select.matches(':focus'))select.selectedIndex=-1;if(select.dataset.richSelect==='fontName')select.style.fontFamily=option?(option.style.fontFamily||`"${option.value}",sans-serif`):'';}
function syncRichEditorToolbar(editor){if(!editor||!editor.isConnected)return;const shell=editor.closest('.rich-editor-shell');if(!shell)return;
 const states=['bold','italic','underline','strikeThrough','superscript','subscript','justifyLeft','justifyCenter','justifyRight','justifyFull','insertUnorderedList','insertOrderedList'];
 shell.querySelectorAll('[data-rich-command]').forEach(button=>{const command=button.dataset.richCommand;if(!states.includes(command))return;const active=richCommandState(editor,command);button.classList.toggle('is-active',active);button.setAttribute('aria-pressed',String(active));});
 richSetSelectState(shell.querySelector('[data-rich-select="fontName"]'),richReadFontName(editor));
 richSetSelectState(shell.querySelector('[data-rich-select="fontSize"]'),richReadFontSize(editor));
 richSetSelectState(shell.querySelector('[data-rich-select="formatBlock"]'),richReadBlock(editor));
 richSetSelectState(shell.querySelector('[data-rich-select="foreColor"]'),richReadColor(editor,'foreColor','color'));
 richSetSelectState(shell.querySelector('[data-rich-select="hiliteColor"]'),richReadColor(editor,'hiliteColor','backgroundColor'));
}
function rememberRichEditorSelection(){const sel=window.getSelection();if(!sel||!sel.rangeCount)return;const editor=richEditorFromNode(sel.anchorNode);if(editor){editor._richSavedRange=sel.getRangeAt(0).cloneRange();richEditorSavedRange=editor._richSavedRange;syncRichEditorToolbar(editor);}}
function restoreRichEditorSelection(editor){editor.focus();const sel=window.getSelection();const saved=editor._richSavedRange||richEditorSavedRange;if(saved&&saved.commonAncestorContainer&&editor.contains(saved.commonAncestorContainer)){try{sel.removeAllRanges();sel.addRange(saved);return true;}catch(_){}}return false;}
function updateRichEditorHidden(editor){const form=editor&&editor.closest('form');const hidden=form&&form.querySelector('textarea[name="content"]');if(hidden)hidden.value=sanitizeKnowledgeHtml(editor.innerHTML);}
function syncRichEditorSoon(editor){if(!editor)return;requestAnimationFrame(()=>syncRichEditorToolbar(editor));}
function resolveRichLocalMediaReferences(rootNode=document){
 const api=window.MediaService;if(!api||typeof api.resolveUrl!=='function'||!rootNode)return;
 const selector='img[src^="indexeddb-media://"],a.rich-attachment[href^="indexeddb-media://"],img[data-local-media-ref],a.rich-attachment[data-local-media-ref]';
 const nodes=[];if(rootNode.nodeType===1&&rootNode.matches&&rootNode.matches(selector))nodes.push(rootNode);
 if(rootNode.querySelectorAll)nodes.push(...rootNode.querySelectorAll(selector));
 for(const node of nodes){
  const isAttachment=node.tagName==='A';const attr=isAttachment?'href':'src';
  const reference=node.getAttribute('data-local-media-ref')||node.getAttribute(attr)||'';
  if(!reference.startsWith('indexeddb-media://')||node.getAttribute('data-local-media-resolved')===reference)continue;
  api.resolveUrl(reference).then(url=>{
   if(!url||!node.isConnected||((node.getAttribute('data-local-media-ref')||node.getAttribute(attr))!==reference))return;
   node.setAttribute('data-local-media-ref',reference);node.setAttribute(attr,url);node.setAttribute('data-local-media-resolved',reference);
  }).catch(error=>console.warn('[EmbeddedLearningHub] Local media could not be resolved.',error));
 }
}
function resolveRichStorageReferences(rootNode=document){
 const api=window.MediaService;if(!api||typeof api.resolveUrl!=='function'||!rootNode)return;
 const selector='img[src^="supabase-storage://"],a.rich-attachment[href^="supabase-storage://"],img[data-storage-ref],a.rich-attachment[data-storage-ref]';
 const nodes=[];if(rootNode.nodeType===1&&rootNode.matches&&rootNode.matches(selector))nodes.push(rootNode);
 if(rootNode.querySelectorAll)nodes.push(...rootNode.querySelectorAll(selector));
 for(const node of nodes){
  const isAttachment=node.tagName==='A';const attr=isAttachment?'href':'src';
  const reference=node.getAttribute('data-storage-ref')||node.getAttribute(attr)||'';
  if(!reference.startsWith('supabase-storage://')||node.getAttribute('data-storage-resolved')===reference)continue;
  api.resolveUrl(reference,{forceDownload:isAttachment,filename:isAttachment?(node.getAttribute('download')||'download'):undefined}).then(url=>{
   if(!url||!node.isConnected||((node.getAttribute('data-storage-ref')||node.getAttribute(attr))!==reference))return;
   node.setAttribute('data-storage-ref',reference);node.setAttribute(attr,url);node.setAttribute('data-storage-resolved',reference);
  }).catch(error=>console.warn('[EmbeddedLearningHub] Storage media could not be resolved.',error));
 }
}
function clearResolvedRichStorageReferences(){
 const lightbox=document.getElementById('rich-media-lightbox');if(lightbox)lightbox.remove();
 document.querySelectorAll('img[data-storage-ref],a.rich-attachment[data-storage-ref]').forEach(node=>{
  const reference=node.getAttribute('data-storage-ref');if(!reference||!reference.startsWith('supabase-storage://'))return;
  node.setAttribute(node.tagName==='A'?'href':'src',reference);node.removeAttribute('data-storage-resolved');
 });
}
if(typeof MutationObserver!=='undefined'){
 const richStorageObserver=new MutationObserver(records=>{for(const record of records)for(const node of record.addedNodes)if(node.nodeType===1){resolveRichStorageReferences(node);resolveRichLocalMediaReferences(node);}});
 richStorageObserver.observe(document.body||document.documentElement,{childList:true,subtree:true});
}

  function bindRichEditorEvents(dependencies = {}) {
    if (typeof document === 'undefined' || typeof window === 'undefined') return () => {};
    const {
      replaceSelectionWithHtml = () => {},
      replaceSelectionWithBlockHtml = () => {},
      escapeHtml = value => String(value ?? ''),
      showToast = () => {},
      openMediaLightbox = () => {},
      closeMediaLightbox = () => {},
      insertRichMediaFile = () => {}
    } = dependencies;
    const listeners = [];
    const on = (target, type, handler, options) => {
      target.addEventListener(type, handler, options);
      listeners.push([target, type, handler, options]);
    };

    on(document, 'selectionchange', rememberRichEditorSelection);
    on(document, 'focusin', event => {
      const editor = richEditorFromNode(event.target);
      if (editor) syncRichEditorSoon(editor);
    });
    on(document, 'input', event => {
      const editor = richEditorFromNode(event.target);
      if (editor) {
        updateRichEditorHidden(editor);
        syncRichEditorSoon(editor);
      }
    });
    on(document, 'keyup', event => {
      const editor = richEditorFromNode(event.target);
      if (editor) syncRichEditorSoon(editor);
    });
    on(document, 'mouseup', event => {
      const editor = richEditorFromNode(event.target);
      if (editor) syncRichEditorSoon(editor);
    });
    on(document, 'mousedown', event => {
      if (event.target.closest?.('[data-rich-command],[data-rich-insert],[data-rich-action]')) event.preventDefault();
    });

    on(document, 'click', event => {
      const action = event.target.closest?.('[data-rich-action]');
      const button = event.target.closest?.('[data-rich-command]');
      if (!action && !button) return;
      const target = action || button;
      const wrapper = target.closest('.rich-editor-shell');
      const editor = wrapper?.querySelector('[data-rich-editor]');
      if (!editor) return;
      restoreRichEditorSelection(editor);
      editor.focus();
      if (action) {
        if (action.dataset.richAction === 'link') {
          const url = window.prompt('输入链接地址（https://…）');
          if (url && /^https?:\/\//i.test(url.trim())) {
            const label = window.prompt('链接显示文字（可留空使用选中文字）') || '';
            if (label) replaceSelectionWithHtml(editor, `<a href="${escapeHtml(url.trim())}">${escapeHtml(label)}</a>`);
            else {
              restoreRichEditorSelection(editor);
              document.execCommand('createLink', false, url.trim());
            }
          } else if (url) showToast('链接必须以 http:// 或 https:// 开头。');
        } else if (action.dataset.richAction === 'table') {
          const rows = Math.max(1, Math.min(12, Number(window.prompt('表格行数（1–12）', '3')) || 3));
          const columns = Math.max(1, Math.min(8, Number(window.prompt('表格列数（1–8）', '3')) || 3));
          let html = '<table class="rich-content-table" style="width:100%;border-collapse:collapse;margin:12px 0"><tbody>';
          for (let row = 0; row < rows; row++) {
            html += '<tr>';
            for (let column = 0; column < columns; column++) {
              const tag = row === 0 ? 'th' : 'td';
              html += `<${tag} style="border:1px solid #dbe5d9;padding:8px;min-width:50px">${row === 0 ? '表头' : '单元格'}</${tag}>`;
            }
            html += '</tr>';
          }
          html += '</tbody></table><p><br></p>';
          replaceSelectionWithBlockHtml(editor, html);
        }
      } else {
        try {
          const markIndent = button.dataset.richCommand === 'indent';
          document.execCommand(button.dataset.richCommand, false, button.dataset.richValue || null);
          if (markIndent) {
            editor.querySelectorAll('blockquote').forEach(block => {
              const leftMargin = parseInt(block.style.marginLeft || '0', 10);
              const nativeIndent = (block.style.borderStyle === 'none' || block.style.border === 'none') &&
                (!block.style.padding || block.style.padding === '0px') && leftMargin > 0;
              if (nativeIndent) block.classList.add('rich-plain-indent');
            });
          }
        } catch (_) {}
      }
      updateRichEditorHidden(editor);
      rememberRichEditorSelection();
      syncRichEditorSoon(editor);
    });

    on(document, 'change', event => {
      const select = event.target.closest?.('[data-rich-select]');
      if (!select) return;
      const wrapper = select.closest('.rich-editor-shell');
      const editor = wrapper?.querySelector('[data-rich-editor]');
      if (!editor) return;
      const command = select.dataset.richSelect;
      const value = select.value;
      if (command === 'formatBlock' && !value) return;
      if (command === 'hiliteColor' && !value) return;
      restoreRichEditorSelection(editor);
      if (command === 'hiliteColor') {
        try {
          document.execCommand('styleWithCSS', false, true);
          const applied = document.execCommand('hiliteColor', false, value);
          if (!applied) document.execCommand('backColor', false, value);
        } catch (_) {} finally {
          // Do not leak styleWithCSS to subsequent formatting commands.
          try { document.execCommand('styleWithCSS', false, false); } catch (_) {}
        }
      } else {
        try { document.execCommand(command, false, value); } catch (_) {}
      }
      updateRichEditorHidden(editor);
      rememberRichEditorSelection();
      syncRichEditorSoon(editor);
    });

    let pointerResize = null;
    let recentlyResizedFrame = null;
    let recentlyResizedAt = 0;
    on(document, 'pointerdown', event => {
      const frame = event.target.closest?.('.rich-editor-surface .rich-image-frame');
      if (!frame) return;
      const rect = frame.getBoundingClientRect();
      if (event.clientX < rect.right - 26 || event.clientY < rect.bottom - 26) return;
      pointerResize = {
        frame, startX: event.clientX, startY: event.clientY,
        startW: rect.width, startH: rect.height, pointerId: event.pointerId, moved: false
      };
      try { frame.setPointerCapture(event.pointerId); } catch (_) {}
      document.documentElement.style.userSelect = 'none';
      event.preventDefault();
      event.stopPropagation();
    }, true);
    on(document, 'pointermove', event => {
      const drag = pointerResize;
      if (!drag || drag.pointerId !== event.pointerId) return;
      const editor = drag.frame.closest('[data-rich-editor]');
      const maxWidth = Math.max(100, Math.min(1800, (editor?.clientWidth || 720) - 20));
      const maxHeight = Math.max(80, Math.min(1400, (editor?.clientHeight || 480) * 2));
      const width = Math.max(90, Math.min(maxWidth, drag.startW + event.clientX - drag.startX));
      const height = Math.max(60, Math.min(maxHeight, drag.startH + event.clientY - drag.startY));
      drag.frame.style.width = Math.round(width) + 'px';
      drag.frame.style.height = Math.round(height) + 'px';
      if (Math.abs(event.clientX - drag.startX) + Math.abs(event.clientY - drag.startY) > 4) drag.moved = true;
      event.preventDefault();
    }, true);
    const finishPointerResize = event => {
      const drag = pointerResize;
      if (!drag || event.pointerId !== drag.pointerId) return;
      pointerResize = null;
      document.documentElement.style.userSelect = '';
      if (drag.moved) {
        recentlyResizedFrame = drag.frame;
        recentlyResizedAt = Date.now();
        const editor = drag.frame.closest('[data-rich-editor]');
        if (editor) updateRichEditorHidden(editor);
      }
    };
    on(document, 'pointerup', finishPointerResize, true);
    on(document, 'pointercancel', finishPointerResize, true);

    on(document, 'click', event => {
      if (recentlyResizedFrame && Date.now() - recentlyResizedAt < 500 &&
          event.target.closest?.('.rich-image-frame') === recentlyResizedFrame) {
        event.preventDefault();
        event.stopPropagation();
        recentlyResizedFrame = null;
        return;
      }
      const button = event.target.closest?.('[data-rich-insert]');
      if (button) {
        event.preventDefault();
        const wrapper = button.closest('.rich-editor-shell');
        const editor = wrapper?.querySelector('[data-rich-editor]');
        if (editor) {
          rememberRichEditorSelection();
          const input = wrapper.querySelector(`[data-rich-file-input="${button.dataset.richInsert}"]`);
          input?.click();
        }
        return;
      }
      const image = event.target.closest?.('.rich-image-frame img,.knowledge-rich-content img,.knowledge-plain-body img');
      if (image) {
        event.preventDefault();
        event.stopPropagation();
        openMediaLightbox(image.currentSrc || image.src, image.alt || image.title || '图片预览');
      }
    }, true);
    on(document, 'change', event => {
      const input = event.target.closest?.('[data-rich-file-input]');
      if (input && input.files && input.files[0]) insertRichMediaFile(input, input.files[0]);
    });
    on(window, 'keydown', event => {
      if (event.key === 'Escape') {
        const lightbox = document.getElementById('rich-media-lightbox');
        if (lightbox) {
          closeMediaLightbox(lightbox);
          event.preventDefault();
          event.stopImmediatePropagation();
        }
      }
    }, true);

    return () => {
      for (const [target, type, handler, options] of listeners) target.removeEventListener(type, handler, options);
      if (pointerResize) document.documentElement.style.userSelect = '';
      pointerResize = null;
    };
  }

  return { richEditorFromNode, richSelectionNode, richClosestNode, richComputed, richCommandState, richNormalizeColor, richReadCommandValue, richReadBlock, richFontSizeBasePixels, richFontSizeOptionFromPixels, richActiveSelectionRange, richReadFontSize, richFontFamilyOptionFromValue, richReadFontName, richReadColor, richSetSelectState, syncRichEditorToolbar, rememberRichEditorSelection, restoreRichEditorSelection, updateRichEditorHidden, syncRichEditorSoon, resolveRichLocalMediaReferences, resolveRichStorageReferences, clearResolvedRichStorageReferences, bindRichEditorEvents };
}
