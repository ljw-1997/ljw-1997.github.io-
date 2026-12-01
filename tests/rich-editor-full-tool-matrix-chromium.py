#!/usr/bin/env python3
"""Chromium matrix for every ordered pair of rich-editor tools and all standalone effects."""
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

operations = []
def add(kind, value, label):
    operations.append({'kind': kind, 'value': value, 'label': label})

for command in ['bold','italic','underline','strikeThrough','superscript','subscript','removeFormat','justifyLeft','justifyCenter','justifyRight','justifyFull','outdent','indent','insertUnorderedList','insertOrderedList','insertHorizontalRule']:
    add('command', command, command)
for value in ['Arial','Microsoft YaHei','SimHei','SimSun','KaiTi','FangSong','LiSu','YouYuan','Georgia','Consolas']:
    add('fontName', value, 'font:'+value)
for value in ['2','3','4','5','6','7']:
    add('fontSize', value, 'size:'+value)
for value in ['P','H1','H2','H3','H4','BLOCKQUOTE','PRE']:
    add('formatBlock', value, 'block:'+value)
for value in ['#34463a','#b42318','#d97706','#15803d','#1d4ed8','#7e22ce','#64748b']:
    add('foreColor', value, 'color:'+value)
for value in ['#fff2a8','#d9f99d','#bfdbfe','#fbcfe8','#e9d5ff','transparent']:
    add('hiliteColor', value, 'highlight:'+value)
for value in ['link','table','image','attachment']:
    add('insert', value, 'insert:'+value)
assert len(operations) == 56

MATRIX_JS = r"""
(operations)=>{
  const editor=document.querySelector('#editor');
  const selectText=()=>{
    const walker=document.createTreeWalker(editor,NodeFilter.SHOW_TEXT);let node;
    while((node=walker.nextNode()))if(node.nodeValue.includes('Alpha'))break;
    const range=document.createRange();
    if(node){const index=node.nodeValue.indexOf('Alpha');range.setStart(node,index);range.setEnd(node,index+5);}
    else{range.selectNodeContents(editor);range.collapse(false);}
    const selection=getSelection();selection.removeAllRanges();selection.addRange(range);
  };
  const apply=op=>{
    if(op.kind==='command')document.execCommand(op.value,false,null);
    else if(op.kind==='fontName')document.execCommand('fontName',false,op.value);
    else if(op.kind==='fontSize')document.execCommand('fontSize',false,op.value);
    else if(op.kind==='formatBlock')document.execCommand('formatBlock',false,op.value);
    else if(op.kind==='foreColor'||op.kind==='hiliteColor'){
      document.execCommand('styleWithCSS',false,true);document.execCommand(op.kind,false,op.value);document.execCommand('styleWithCSS',false,false);
    }else if(op.kind==='insert'){
      if(op.value==='link')document.execCommand('createLink',false,'https://example.invalid/reference');
      else{
        const block=editor.querySelector('#run')||editor.firstElementChild||editor;
        if(op.value==='table')block.insertAdjacentHTML('afterend','<table class="rich-content-table" style="width:100%"><tbody><tr><th style="border:1px solid #dbe5d9;padding:8px">Header</th><td style="border:1px solid #dbe5d9;padding:8px">Cell</td></tr></tbody></table>');
        else if(op.value==='image')block.insertAdjacentHTML('afterend','<img src="https://example.invalid/image.png" alt="Image" style="width:120px;height:80px">');
        else if(op.value==='attachment')block.insertAdjacentHTML('afterend','<a class="rich-attachment" href="data:text/plain;base64,SGVsbG8=" download="note.txt">note.txt</a>');
      }
    }
  };
  const matrixFailures=[];
  for(const first of operations){
    for(const second of operations){
      editor.innerHTML='<p id="run">Alpha</p>';
      try{
        selectText();apply(first);
        selectText();apply(second);
        editor.innerHTML=window.auditSanitize(editor.innerHTML);
        editor.innerHTML=window.auditSanitize(editor.innerHTML);
        const hasRule=!!editor.querySelector('hr');
        const ruleWasUsed=first.value==='insertHorizontalRule'||second.value==='insertHorizontalRule';
        if(ruleWasUsed?!hasRule:!editor.textContent.includes('Alpha'))matrixFailures.push({first:first.label,second:second.label,reason:ruleWasUsed?'horizontal rule was lost':'original text was lost'});
        if((first.value==='image'||second.value==='image')&&!editor.querySelector('img[src]'))matrixFailures.push({first:first.label,second:second.label,reason:'image was lost'});
        if((first.value==='attachment'||second.value==='attachment')&&!editor.querySelector('a.rich-attachment[download]'))matrixFailures.push({first:first.label,second:second.label,reason:'attachment was lost'});
        if((first.value==='table'||second.value==='table')&&!editor.querySelector('table.rich-content-table td'))matrixFailures.push({first:first.label,second:second.label,reason:'table was lost'});
        if(!ruleWasUsed&&(first.value==='link'||second.value==='link')&&!editor.querySelector('a[href^="https://"]'))matrixFailures.push({first:first.label,second:second.label,reason:'link was lost'});
        if(editor.querySelector('font'))matrixFailures.push({first:first.label,second:second.label,reason:'legacy FONT tag survived sanitizer'});
      }catch(error){matrixFailures.push({first:first.label,second:second.label,reason:String(error)});}
    }
  }
  const standaloneResults=[];
  for(const op of operations){
    editor.innerHTML='<p id="run">Alpha</p>';
    const setup=op.value==='removeFormat'?['bold']:op.value==='outdent'?['indent']:[];
    for(const command of setup){selectText();document.execCommand(command,false,null);}
    selectText();apply(op);
    editor.innerHTML=window.auditSanitize(editor.innerHTML);
    const walker=document.createTreeWalker(editor,NodeFilter.SHOW_TEXT);let textNode;
    while((textNode=walker.nextNode()))if(textNode.nodeValue.includes('Alpha'))break;
    const textElement=textNode?.parentElement||editor;
    const ancestors=[];let current=textElement;while(current&&current!==editor){ancestors.push(current);current=current.parentElement;}
    const computed=getComputedStyle(textElement);let ok=true,reason='';
    if(op.value==='insertHorizontalRule')ok=!!editor.querySelector('hr'),reason='horizontal rule not retained';
    else if(op.value==='insertUnorderedList')ok=!!editor.querySelector('ul'),reason='unordered list not retained';
    else if(op.value==='insertOrderedList')ok=!!editor.querySelector('ol'),reason='ordered list not retained';
    else if(op.value==='indent')ok=!!editor.querySelector('blockquote.rich-plain-indent'),reason='plain indent not retained';
    else if(op.value==='outdent')ok=!editor.querySelector('blockquote.rich-plain-indent'),reason='outdent not applied';
    else if(op.value==='superscript')ok=!!editor.querySelector('sup'),reason='superscript not retained';
    else if(op.value==='subscript')ok=!!editor.querySelector('sub'),reason='subscript not retained';
    else if(op.value==='underline')ok=ancestors.some(x=>(x.style.textDecorationLine||'').includes('underline')),reason='underline not retained';
    else if(op.value==='strikeThrough')ok=ancestors.some(x=>(x.style.textDecorationLine||'').includes('line-through')),reason='strike-through not retained';
    else if(op.value==='bold')ok=parseInt(computed.fontWeight,10)>=600,reason='bold not retained';
    else if(op.value==='italic')ok=computed.fontStyle==='italic',reason='italic not retained';
    else if(op.value==='removeFormat')ok=!ancestors.some(x=>x.tagName==='STRONG'||x.tagName==='B'||x.style.fontWeight==='bold'),reason='removeFormat did not clear bold';
    else if(op.value.startsWith('justify')){
      const expected={justifyLeft:'left',justifyCenter:'center',justifyRight:'right',justifyFull:'justify'}[op.value];
      const block=editor.querySelector('p,h1,h2,h3,h4,blockquote,pre,li');const actual=block?getComputedStyle(block).textAlign:computed.textAlign;ok=expected==='left'?(actual==='left'||actual==='start'):actual===expected;reason='alignment not retained';
    }else if(op.kind==='fontName')ok=ancestors.some(x=>(x.style.fontFamily||'').toLowerCase().includes(op.value.toLowerCase())),reason='font family not retained';
    else if(op.kind==='fontSize'){
      const expected=({'2':13,'3':16,'4':18,'5':24,'6':32,'7':48})[op.value];ok=Math.abs(parseFloat(computed.fontSize)-expected)<.35;reason='font size not retained';
    }else if(op.kind==='formatBlock')ok=!!editor.querySelector(op.value.toLowerCase()),reason='block style not retained';
    else if(op.kind==='foreColor')ok=computed.color!=='rgb(0, 0, 0)',reason='font color not retained';
    else if(op.kind==='hiliteColor')ok=op.value==='transparent'||ancestors.some(x=>!!x.style.backgroundColor),reason='highlight not retained';
    else if(op.value==='link')ok=!!editor.querySelector('a[href^="https://"]'),reason='link not retained';
    else if(op.value==='table')ok=!!editor.querySelector('table.rich-content-table td'),reason='table not retained';
    else if(op.value==='image')ok=!!editor.querySelector('img[src]'),reason='image not retained';
    else if(op.value==='attachment')ok=!!editor.querySelector('a.rich-attachment[download]'),reason='attachment not retained';
    if(!editor.textContent.includes('Alpha')&&!['insertHorizontalRule','indent','outdent'].includes(op.value)){ok=false;reason='text unexpectedly lost';}
    standaloneResults.push({label:op.label,ok,reason});
  }
  return {pairCount:operations.length*operations.length,matrixFailures,standaloneCount:standaloneResults.length,standaloneFailures:standaloneResults.filter(x=>!x.ok)};
}
"""

with sync_playwright() as p:
    launch_options = {'headless': True, 'args': ['--no-sandbox', '--disable-dev-shm-usage']}
    if os.environ.get('CHROMIUM_EXECUTABLE'):
        launch_options['executable_path'] = os.environ['CHROMIUM_EXECUTABLE']
    browser = p.chromium.launch(**launch_options)
    page=browser.new_page()
    page.set_content(f'<html><head><style>{CSS}</style></head><body><div id="editor" class="rich-editor-surface" contenteditable="true" style="font-size:16px"><p id="run">Alpha</p></div></body></html>')
    page.add_script_tag(content=SANITIZER+'\nwindow.auditSanitize=sanitizeKnowledgeHtml;')
    report=page.evaluate(MATRIX_JS,operations)
    undo_page=browser.new_page()
    undo_page.set_content('<div id="undo-editor" contenteditable="true"><p>Alpha</p></div>')
    undo_result=undo_page.evaluate('''()=>{const editor=document.querySelector('#undo-editor');const text=editor.querySelector('p').firstChild;const range=document.createRange();range.selectNodeContents(text);const selection=getSelection();selection.removeAllRanges();selection.addRange(range);document.execCommand('bold',false,null);const afterEdit=!!editor.querySelector('b,strong');document.execCommand('undo',false,null);const afterUndo=!editor.querySelector('b,strong');document.execCommand('redo',false,null);const afterRedo=!!editor.querySelector('b,strong');return {afterEdit,afterUndo,afterRedo,text:editor.textContent.trim()};}''')
    browser.close()

summary={
  'browser':'Chromium','operation_count':len(operations),'ordered_pair_count':report['pairCount'],
  'ordered_pair_failures':len(report['matrixFailures']),'standalone_operation_count':report['standaloneCount'],
  'standalone_operation_failures':len(report['standaloneFailures']),'undo_redo':undo_result,
  'failures':report['matrixFailures'][:100]+report['standaloneFailures'][:100]
}
print(json.dumps(summary,ensure_ascii=False,indent=2))
if summary['ordered_pair_failures'] or summary['standalone_operation_failures'] or not all(undo_result[k] for k in ['afterEdit','afterUndo','afterRedo']) or undo_result['text']!='Alpha':
    raise SystemExit(1)
