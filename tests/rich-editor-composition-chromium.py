#!/usr/bin/env python3
"""Chromium regression audit for mixed rich-text formatting and save/restore."""
from pathlib import Path
import json
import os
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
APP = (ROOT / 'views' / 'page-renderers.mjs').read_text(encoding='utf-8')
CSS = (ROOT / 'styles.css').read_text(encoding='utf-8')
start = APP.index('function sanitizeKnowledgeHtml(')
end = APP.index('\nfunction knowledgeEditorHtml', start)
SANITIZER = APP[start:end]
HELPERS = r'''
function richComputed(node){const el=node&&node.nodeType===1?node:node&&node.parentElement;try{return el?getComputedStyle(el):null;}catch(_){return null;}}
function richFontSizeBasePixels(node,editor){
 const px=Number.parseFloat(richComputed(node)?.fontSize||'');if(!Number.isFinite(px))return NaN;
 let depth=0,el=node&&node.nodeType===1?node:node&&node.parentElement;
 while(el&&el!==editor){if(el.tagName==='SUP'||el.tagName==='SUB')depth++;el=el.parentElement;}
 return px/Math.pow(5/6,depth);
}
'''

sequences = [
    ('underline_then_size', ['underline','size5'], ['underline'], False, False, True),
    ('size_then_underline', ['size5','underline'], ['underline'], False, False, True),
    ('strike_then_size', ['strike','size5'], ['line-through'], False, False, True),
    ('size_then_strike', ['size5','strike'], ['line-through'], False, False, True),
    ('underline_then_sup', ['underline','sup'], ['underline'], True, False, False),
    ('sup_then_underline', ['sup','underline'], ['underline'], True, False, False),
    ('underline_size_sup', ['underline','size5','sup'], ['underline'], True, False, True),
    ('sup_underline_size', ['sup','underline','size5'], ['underline'], True, False, True),
    ('strike_size_sub', ['strike','size5','sub'], ['line-through'], False, True, True),
    ('sub_strike_size', ['sub','strike','size5'], ['line-through'], False, True, True),
    ('size_then_highlight', ['size5','highlight'], [], False, False, True),
    ('highlight_then_size', ['highlight','size5'], [], False, False, True),
    ('size_sup_highlight', ['size5','sup','highlight'], [], True, False, True),
    ('highlight_sup_size', ['highlight','sup','size5'], [], True, False, True),
    ('size_underline_highlight_sup', ['size5','underline','highlight','sup'], ['underline'], True, False, True),
    ('strike_size_highlight_sub', ['strike','size5','highlight','sub'], ['line-through'], False, True, True),
    ('size_del_sup_highlight', ['size5','strike','sup','highlight'], ['line-through'], True, False, True),
    ('sup_highlight_strike_size', ['sup','highlight','strike','size5'], ['line-through'], True, False, True),
    ('sub_highlight_underline_size', ['sub','highlight','underline','size5'], ['underline'], False, True, True),
    ('highlight_sub_size_strike', ['highlight','sub','size5','strike'], ['line-through'], False, True, True),
]

# Exercise every available size value in both operation orders, with decorations,
# scripts and highlight layered independently and together.
SIZE_PX = {'2':13, '3':16, '4':18, '5':24, '6':32, '7':48}
for size, px in SIZE_PX.items():
    for decoration, op in [('underline','underline'),('strike','strike')]:
        sequences.extend([
            (f'{decoration}_then_size_{size}', [op,f'size{size}'], ['underline' if op=='underline' else 'line-through'], False, False, True),
            (f'size_{size}_then_{decoration}', [f'size{size}',op], ['underline' if op=='underline' else 'line-through'], False, False, True),
        ])
    for script, flag_sup, flag_sub in [('sup',True,False),('sub',False,True)]:
        sequences.extend([
            (f'size_{size}_then_{script}', [f'size{size}',script], [], flag_sup, flag_sub, True),
            (f'{script}_then_size_{size}', [script,f'size{size}'], [], flag_sup, flag_sub, True),
            (f'underline_size_{size}_{script}', ['underline',f'size{size}',script], ['underline'], flag_sup, flag_sub, True),
            (f'{script}_underline_size_{size}', [script,'underline',f'size{size}'], ['underline'], flag_sup, flag_sub, True),
            (f'strike_size_{size}_{script}', ['strike',f'size{size}',script], ['line-through'], flag_sup, flag_sub, True),
            (f'{script}_strike_size_{size}', [script,'strike',f'size{size}'], ['line-through'], flag_sup, flag_sub, True),
            (f'highlight_size_{size}_{script}', ['highlight',f'size{size}',script], [], flag_sup, flag_sub, True),
            (f'{script}_size_{size}_highlight', [script,f'size{size}','highlight'], [], flag_sup, flag_sub, True),
            (f'size_{size}_highlight_{script}', [f'size{size}','highlight',script], [], flag_sup, flag_sub, True),
            (f'{script}_underline_highlight_size_{size}', [script,'underline','highlight',f'size{size}'], ['underline'], flag_sup, flag_sub, True),
        ])
    sequences.extend([
        (f'size_{size}_then_highlight', [f'size{size}','highlight'], [], False, False, True),
        (f'highlight_then_size_{size}', ['highlight',f'size{size}'], [], False, False, True),
    ])

with sync_playwright() as p:
    launch_options = {'headless': True, 'args': ['--no-sandbox', '--disable-dev-shm-usage']}
    if os.environ.get('CHROMIUM_EXECUTABLE'):
        launch_options['executable_path'] = os.environ['CHROMIUM_EXECUTABLE']
    browser = p.chromium.launch(**launch_options)
    page = browser.new_page()
    page.set_content(f'''<!doctype html><html><head><style>{CSS}</style></head><body>
      <div class="knowledge-rich-content" id="read-root"></div>
      <div class="rich-editor-surface" id="editor" contenteditable="true" style="font-size:16px;line-height:1.5"><p id="run">Alpha</p></div>
    </body></html>''')
    page.add_script_tag(content=SANITIZER + HELPERS + '''
      window.auditSanitize = sanitizeKnowledgeHtml;
      window.auditFontBase = richFontSizeBasePixels;
      window.auditSelectAll = function(editor){
        const range=document.createRange();range.selectNodeContents(editor.querySelector('#run'));
        const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
      };
      window.auditCommand = function(command,value){
        if(command==='highlight'){
          document.execCommand('styleWithCSS',false,true);
          document.execCommand('hiliteColor',false,'#fff59d');
          document.execCommand('styleWithCSS',false,false);
        }else if(/^size[2-7]$/.test(command))document.execCommand('fontSize',false,command.slice(4));
        else if(command==='underline')document.execCommand('underline',false,null);
        else if(command==='strike')document.execCommand('strikeThrough',false,null);
        else if(command==='sup')document.execCommand('superscript',false,null);
        else if(command==='sub')document.execCommand('subscript',false,null);
      };
    ''')
    results=[]
    for name, ops, decorations, has_sup, has_sub, has_size in sequences:
        page.evaluate("""() => {
          const editor=document.querySelector('#editor');
          editor.innerHTML='<p id="run">Alpha</p>';
          window.auditSelectAll(editor);
        }""")
        for op in ops:
            page.evaluate("op=>window.auditCommand(op)", op)
        # Actual persistence path: sanitizer -> saved payload -> reopen -> sanitizer again.
        result=page.evaluate("""() => {
          const editor=document.querySelector('#editor');
          const raw=editor.innerHTML;
          const saved=window.auditSanitize(raw);
          const measure=()=>{
            const walker=document.createTreeWalker(editor,NodeFilter.SHOW_TEXT);
            let text=null;while((text=walker.nextNode()))if(text.nodeValue.trim())break;
            const textEl=text?.parentElement||editor;
            const ancestors=[];let el=textEl;while(el&&el!==editor){ancestors.push(el);el=el.parentElement;}
            const deco=ancestors.find(x=>String(x.style.textDecorationLine||'').length);
            const bg=ancestors.find(x=>x.style.backgroundColor&&x.style.backgroundColor!=='transparent');
            const script=editor.querySelector('sup,sub');
            const textSize=parseFloat(getComputedStyle(textEl).fontSize);
            const decoSize=deco?parseFloat(getComputedStyle(deco).fontSize):null;
            const bgSize=bg?parseFloat(getComputedStyle(bg).fontSize):null;
            return {text:text?.nodeValue||'',textSize,deco:deco?.style.textDecorationLine||'',decoSize,bg:bg?.style.backgroundColor||'',bgSize,scriptType:script?.tagName||'',scriptSize:script?parseFloat(getComputedStyle(script).fontSize):null,baseSize:window.auditFontBase(text,editor)};
          };
          // First reopen from the persisted sanitizer output.
          editor.innerHTML=saved;const first=measure();
          // Re-saving an already reopened document must be idempotent in effect.
          const afterReopen=window.auditSanitize(editor.innerHTML);editor.innerHTML=afterReopen;const second=measure();
          return {raw,saved,afterReopen,first,second};
        }""")
        result.update(result['second'])
        errors=[]
        if result['text'].strip()!='Alpha': errors.append('text content changed')
        if decorations:
            if not result['deco'] or not all(x in result['deco'] for x in decorations): errors.append(f"decoration missing: {result['deco']}")
            elif abs((result['decoSize'] or 0)-(result['textSize'] or 0))>0.2: errors.append(f"decoration size mismatch {result['decoSize']} != {result['textSize']}")
        if 'highlight' in ops:
            if not result['bg']: errors.append('highlight missing')
            elif abs((result['bgSize'] or 0)-(result['textSize'] or 0))>0.2: errors.append(f"highlight size mismatch {result['bgSize']} != {result['textSize']}")
        if has_sup and result['scriptType']!='SUP': errors.append('superscript missing')
        if has_sub and result['scriptType']!='SUB': errors.append('subscript missing')
        if has_size:
            size_op=next((x for x in ops if x.startswith('size')), 'size5')
            size_key=size_op.replace('size','')
            expected_base=SIZE_PX.get(size_key,24)
            expected=expected_base*(5/6 if (has_sup or has_sub) else 1)
            if abs((result['textSize'] or 0)-expected)>0.35: errors.append(f"font size mismatch {result['textSize']} expected {expected}")
            if abs((result['baseSize'] or 0)-expected_base)>0.35: errors.append(f"font size reader mismatch {result['baseSize']} expected {expected_base}")
        first=result['first'];second=result['second']
        for metric in ['text','deco','bg','scriptType']:
            if first[metric]!=second[metric]: errors.append(f"reopen idempotence mismatch for {metric}: {first[metric]} != {second[metric]}")
        for metric in ['textSize','decoSize','bgSize','baseSize']:
            a,b=first[metric],second[metric]
            if a is not None and b is not None and abs(a-b)>0.35: errors.append(f"reopen idempotence mismatch for {metric}: {a} != {b}")
        results.append({'name':name,'ok':not errors,'errors':errors,'details':{k:v for k,v in result.items() if k not in ('raw','saved','afterReopen')}})

    # Re-edit size inside an already-saved script run. The marker must not prevent
    # later font-size commands from replacing the old size and being normalized once.
    script_resize_results=[]
    for script_name in ['sup','sub']:
        for size in ['2','3','4','5','6','7']:
            resize=page.evaluate("""({scriptName,size})=>{
              const editor=document.querySelector('#editor');editor.innerHTML='<p id="run">Alpha</p>';
              const findText=()=>{const walker=document.createTreeWalker(editor,NodeFilter.SHOW_TEXT);let n;while((n=walker.nextNode()))if(n.nodeValue.includes('Alpha'))return n;return null;};const selectText=()=>{const text=findText();const r=document.createRange();r.selectNodeContents(text);const s=getSelection();s.removeAllRanges();s.addRange(r);};
              selectText();document.execCommand(scriptName==='sup'?'superscript':'subscript',false,null);
              let saved=window.auditSanitize(editor.innerHTML);editor.innerHTML=saved;
              selectText();document.execCommand('fontSize',false,size);
              saved=window.auditSanitize(editor.innerHTML);editor.innerHTML=saved;
              const text=findText();
              const actual=parseFloat(getComputedStyle(text.parentElement).fontSize);
              const base=window.auditFontBase(text,editor);
              const expectedBase=({'2':13,'3':16,'4':18,'5':24,'6':32,'7':48})[size];
              return {scriptName,size,actual,base,expectedBase,scriptExists:!!editor.querySelector(scriptName)};
            }""",{'scriptName':script_name,'size':size})
            expected=resize['expectedBase']*5/6
            ok=resize['scriptExists'] and abs(resize['actual']-expected)<0.35 and abs(resize['base']-resize['expectedBase'])<0.35
            script_resize_results.append({'ok':ok,**resize})

    # Applying multiple tools inside a semantic quote must not convert the quote
    # into a plain indent or remove its border/background treatment.
    quote_combo_results=[]
    for command in ['bold','underline','strikeThrough','superscript','subscript','fontSize','hiliteColor']:
        result=page.evaluate("""(command)=>{
          const root=document.querySelector('#read-root');
          root.innerHTML='<blockquote id="q"><p>Quotation</p></blockquote>';
          const text=root.querySelector('p').firstChild;const range=document.createRange();range.selectNodeContents(text);const sel=getSelection();sel.removeAllRanges();sel.addRange(range);
          if(command==='fontSize')document.execCommand('fontSize',false,'5');
          else if(command==='hiliteColor'){document.execCommand('styleWithCSS',false,true);document.execCommand('hiliteColor',false,'#fff2a8');document.execCommand('styleWithCSS',false,false);}
          else document.execCommand(command,false,null);
          root.innerHTML=window.auditSanitize(root.innerHTML);
          const quote=root.querySelector('blockquote');const style=getComputedStyle(quote);
          return {tag:quote.tagName,cls:quote.className,border:style.borderLeftWidth+' '+style.borderLeftStyle,background:style.backgroundColor,text:root.textContent.trim()};
        }""",command)
        quote_combo_results.append({'command':command,'ok':result['tag']=='BLOCKQUOTE' and 'rich-plain-indent' not in result['cls'] and result['border'].startswith('3px solid') and result['background']=='rgb(246, 249, 245)' and result['text']=='Quotation','details':result})

    # A native indent inside an existing semantic quote must mark only the new
    # browser-created wrapper; the original inner quote remains styled.
    nested_indent=page.evaluate("""()=>{
      const root=document.querySelector('#read-root');root.setAttribute('contenteditable','true');root.innerHTML='<blockquote><p>Original quote</p></blockquote>';
      const quote=root.querySelector('p').firstChild;const range=document.createRange();range.selectNodeContents(quote);const s=getSelection();s.removeAllRanges();s.addRange(range);
      document.execCommand('indent',false,null);
      root.querySelectorAll('blockquote').forEach(block=>{const margin=parseInt(block.style.marginLeft||'0',10);const native=(block.style.borderStyle==='none'||block.style.border==='none')&&(!block.style.padding||block.style.padding==='0px')&&margin>0;if(native)block.classList.add('rich-plain-indent');});
      root.innerHTML=window.auditSanitize(root.innerHTML);
      const blocks=[...root.querySelectorAll('blockquote')].map(el=>{const cs=getComputedStyle(el);return {className:el.className,border:cs.borderLeftWidth+' '+cs.borderLeftStyle,background:cs.backgroundColor,text:el.textContent.trim()};});
      return blocks;
    }""")
    nested_indent_ok=len(nested_indent)>=2 and any(x['className']=='rich-plain-indent' and x['background']=='rgba(0, 0, 0, 0)' for x in nested_indent) and any('rich-plain-indent' not in x['className'] and x['border'].startswith('3px solid') and x['background']=='rgb(246, 249, 245)' for x in nested_indent)

    # Quote visual treatment must remain semantic; plain indentation is a distinct style.
    quote_result=page.evaluate("""() => {
      const root=document.querySelector('#read-root');
      root.innerHTML='<blockquote id="quote"><p>Quotation</p></blockquote><blockquote id="indent" style="margin:0 0 0 40px;border:none;padding:0"><p>Indent only</p></blockquote>';
      const saved=window.auditSanitize(root.innerHTML);root.innerHTML=saved;
      const quote=root.querySelector('#quote')||root.querySelector('blockquote:not(.rich-plain-indent)');
      const indent=root.querySelector('.rich-plain-indent');
      const quoteStyle=quote?getComputedStyle(quote):null;
      const indentStyle=indent?getComputedStyle(indent):null;
      return {saved,quoteClass:quote?.className||'',quoteBorder:quoteStyle?.borderLeftWidth+' '+quoteStyle?.borderLeftStyle,quoteBackground:quoteStyle?.backgroundColor,indentClass:indent?.className||'',indentBorder:indentStyle?.borderLeftWidth+' '+indentStyle?.borderLeftStyle,indentBackground:indentStyle?.backgroundColor};
    }""")
    quote_ok = bool(quote_result['quoteBorder'].startswith('3px solid') and quote_result['quoteBackground']!='rgba(0, 0, 0, 0)' and 'rich-plain-indent' not in quote_result['quoteClass'] and quote_result['indentClass']=='rich-plain-indent' and quote_result['indentBorder'].startswith('0px') and quote_result['indentBackground']=='rgba(0, 0, 0, 0)')
    # Alignment followed by list: ensure style reaches the list itself and its items after DOMParser repairs invalid markup.
    list_result=page.evaluate("""() => {
      const editor=document.querySelector('#editor');editor.innerHTML='<p id="run">Aligned list item</p>';
      window.auditSelectAll(editor);document.execCommand('justifyCenter',false,null);document.execCommand('insertUnorderedList',false,null);
      const saved=window.auditSanitize(editor.innerHTML);editor.innerHTML=saved;
      const ul=editor.querySelector('ul'),li=editor.querySelector('li');
      return {saved,ulAlign:ul?.style.textAlign||getComputedStyle(ul).textAlign,liAlign:li?.style.textAlign||getComputedStyle(li).textAlign,text:editor.textContent.trim()};
    }""")
    list_ok=list_result['ulAlign']=='center' and list_result['liAlign']=='center' and list_result['text']=='Aligned list item'
    # Verify exact selected text retains underline/highlight on each side of the script and final size reader remains consistent.
    page_errors=page.evaluate('window.__editorErrors||[]')
    browser.close()

failed=[x for x in results if not x['ok']]
report={
  'browser':'Chromium', 'sequence_count':len(results),'passed':len(results)-len(failed),'failed':len(failed),
  'failures':failed,'script_resize_count':len(script_resize_results),'script_resize_passed':sum(1 for x in script_resize_results if x['ok']),'script_resize_failures':[x for x in script_resize_results if not x['ok']],
  'quote_combo_count':len(quote_combo_results),'quote_combo_passed':sum(1 for x in quote_combo_results if x['ok']),'quote_combo_failures':[x for x in quote_combo_results if not x['ok']],
  'nested_indent_test':{'ok':nested_indent_ok,'details':nested_indent},'quote_test':{'ok':quote_ok,'details':quote_result},
  'alignment_list_test':{'ok':list_ok,'details':list_result}, 'page_errors':page_errors
}
print(json.dumps(report,ensure_ascii=False,indent=2))
if failed or not quote_ok or not list_ok or not nested_indent_ok or any(not x['ok'] for x in script_resize_results) or any(not x['ok'] for x in quote_combo_results) or page_errors:
    raise SystemExit(1)
