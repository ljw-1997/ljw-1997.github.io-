'use strict';
if(typeof window!=='undefined')window.ZHIXING_APP_VERSION='21.0.15';
const STORAGE_KEY = 'embedded-lab-workspace-v1';
const UNDO_STORAGE_KEY = 'embedded-lab-delete-undo-v2';
const LEGACY_UNDO_STORAGE_KEY = 'embedded-lab-delete-undo-v1';
const UNDO_DELETE_WINDOW_MS = 10000;
const RICH_MEDIA_MAX_FILE_BYTES = 50 * 1024 * 1024;
const RICH_DRAFT_MEDIA_STORAGE_KEY = 'embedded-lab-rich-draft-media-v1';
const RICH_DRAFT_SESSION_STORAGE_KEY = 'embedded-lab-rich-draft-session-v1';
const RICH_DRAFT_STALE_MS = 24 * 60 * 60 * 1000;
let richDraftSessionId = ''; 
const ROADMAP_NOTE_ID = 'zhixing-roadmap-four-phase-v1';
const ROADMAP_SEEDED_KEY = 'zhixing-roadmap-seeded-v1';
const localMediaObjectUrls = new Map();
const SVG = {
 'align-left':'<path d="M4 6h16M4 10h10M4 14h16M4 18h10"/>', 'align-center':'<path d="M4 6h16M7 10h10M4 14h16M7 18h10"/>', 'align-right':'<path d="M4 6h16M10 10h10M4 14h16M10 18h10"/>', 'align-justify':'<path d="M4 6h16M4 10h16M4 14h16M4 18h16"/>', image:'<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>', paperclip:'<path d="m21.4 11.1-8.5 8.5a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5"/>',
 home:'<rect x="3" y="3" width="7" height="8" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="11" width="7" height="10" rx="1.5"/><rect x="3" y="15" width="7" height="6" rx="1.5"/>',
 book:'<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21z"/><path d="M4 5.5v13A2.5 2.5 0 0 1 6.5 16H20M8 7h8M8 10h6"/>',
 calendar:'<rect x="3" y="4.5" width="18" height="17" rx="2"/><path d="M8 2.5v4M16 2.5v4M3 9h18M8 13h3M8 17h7"/>',
 note:'<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v19H6.5A2.5 2.5 0 0 0 4 23z"/><path d="M8 7h8M8 11h8M8 15h5"/>',
 link:'<path d="M10 13a5 5 0 0 0 7.1 0l2-2A5 5 0 0 0 12 3.9l-1.1 1.1"/><path d="M14 11a5 5 0 0 0-7.1 0l-2 2A5 5 0 0 0 12 20.1l1.1-1.1"/>',
 library:'<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21z"/><path d="M8 7h8M8 11h8M8 15h5"/><path d="M4 5.5v13"/>',
 settings:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15.2 21 16.5l-1.5 2.6-1.9-.6a8.5 8.5 0 0 1-1.7 1l-.3 2h-3l-.3-2a8.5 8.5 0 0 1-1.7-1l-1.9.6-1.5-2.6 1.6-1.3a7 7 0 0 1 0-2L5.2 12l1.5-2.6 1.9.6a8.5 8.5 0 0 1 1.7-1l.3-2h3l.3 2a8.5 8.5 0 0 1 1.7 1l1.9-.6L21 12l-1.6 1.2a7 7 0 0 1 0 2Z"/>',
 plus:'<path d="M12 5v14M5 12h14"/>', arrow:'<path d="M5 12h14M13 6l6 6-6 6"/>', left:'<path d="M19 12H5M11 18l-6-6 6-6"/>', chevron:'<path d="m9 18 6-6-6-6"/>', search:'<circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.5 4.5"/>', clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>', target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>', check:'<path d="m5 12 4 4L19 6"/>', checkcircle:'<circle cx="12" cy="12" r="9"/><path d="m8 12 2.5 2.5L16 9"/>', cpu:'<rect x="5" y="5" width="14" height="14" rx="2"/><path d="M9 9h6v6H9zM9 1v4M15 1v4M9 19v4M15 19v4M1 9h4M1 15h4M19 9h4M19 15h4"/>', zap:'<path d="m13 2-9 12h7l-1 8 10-13h-7z"/>', code:'<path d="m8 8-4 4 4 4M16 8l4 4-4 4M14 4l-4 16"/>', layers:'<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 12 9 5 9-5M3 16l9 5 9-5"/>', terminal:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m7 9 3 3-3 3M13 15h4"/>', signal:'<path d="M2 20h20M5 16v-3M10 16V8M15 16V4M20 16v-6"/>', radio:'<circle cx="12" cy="12" r="2"/><path d="M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.5 5.5a9 9 0 0 0 0 13M18.5 5.5a9 9 0 0 1 0 13"/>', wrench:'<path d="M14.7 6.3a5.5 5.5 0 0 0-7.4 7.4L3 18l3 3 4.3-4.3a5.5 5.5 0 0 0 7.4-7.4L14 13l-3-3z"/>', file:'<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5M9 13h7M9 17h7"/>', external:'<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>', trash:'<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 10v6M14 10v6"/>', download:'<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>', upload:'<path d="M12 16V4M7 9l5-5 5 5M4 21h16"/>', close:'<path d="m6 6 12 12M18 6 6 18"/>', spark:'<path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-2-5.8L4 11l6-2.2z"/><path d="m19 15 1 2.5 2.5 1-2.5 1L19 22l-1-2.5-2.5-1 2.5-1z"/>', flag:'<path d="M5 21V4M5 4c6-4 8 4 14 0v11c-6 4-8-4-14 0"/>', menu:'<path d="M4 6h16M4 12h16M4 18h16"/>', bookmark:'<path d="M6 3h12v18l-6-4-6 4z"/>', sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>', folder:'<path d="M3 6a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>', chart:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'
};
Object.assign(SVG,{
 undo:'<path d="M9 14 4 9l5-5"/><path d="M4 9h9a7 7 0 1 1 0 14h-2"/>',
 redo:'<path d="m15 14 5-5-5-5"/><path d="M20 9h-9a7 7 0 1 0 0 14h2"/>',
 outdent:'<path d="M4 6h16M10 10h10M10 14h10M4 18h16"/><path d="m7 10-3 2 3 2"/>',
 indent:'<path d="M4 6h16M4 10h10M4 14h10M4 18h16"/><path d="m7 10 3 2-3 2"/>',
 table:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 4v16M15 4v16"/>',
 list:'<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6h.01M4 12h.01M4 18h.01" stroke-width="3"/>',
 listOrdered:'<path d="M10 6h10M10 12h10M10 18h10"/><path d="M4 5h2v3M4 11h2l-2 2h2M4 17c0-1 2-1 2 0s-2 1-2 2h2"/>',
 eraser:'<path d="m7 21 12-12a2.8 2.8 0 0 0-4-4L3 17l4 4Z"/><path d="M7 21h14"/><path d="m11 9 4 4"/>',
 separator:'<path d="M4 12h16"/><path d="M7 8v8M17 8v8"/>',
 help:'<circle cx="12" cy="12" r="9"/><path d="M9.6 9a2.5 2.5 0 1 1 4.4 1.6c-.9 1-2 1.3-2 2.9M12 17h.01" stroke-width="2"/>',
 highlight:'<path d="m8 4 8 8M6 10l8 8M3 21h18"/><path d="m5 12 7-7 7 7-7 7z"/>',
});
function icon(name, size=18){return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SVG[name]||SVG.help}</svg>`}
function esc(v=''){return String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function safeUrl(value){try{const u=new URL(value);return ['https:','http:'].includes(u.protocol)?u.href:'#'}catch{return '#'}}
function uid(prefix='item'){return prefix+'-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7)}
function dateOffset(offset){const d=new Date();d.setDate(d.getDate()+offset);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
function todayStr(){return dateOffset(0)}
function displayDate(value, opts={month:'short',day:'numeric'}){if(!value)return '未设置';const d=new Date(value+'T12:00:00');return isNaN(d)?value:new Intl.DateTimeFormat('zh-CN',opts).format(d)}
function stampDate(value){const d=new Date(value+'T12:00:00');return isNaN(d)?{day:'--',month:'--'}:{day:d.getDate(),month:`${d.getMonth()+1}月`}}
function defaultState(){return {version:4,profileName:'朋友',records:[],resources:[],notes:[],resourceFilter:'全部'};}
function isPlainObject(value){return Boolean(value&&typeof value==='object'&&!Array.isArray(value));}
function canonicalRecordDomain(value){
 const domain=typeof value==='string'?value.trim():'';
 return ['工作','学习','生活'].includes(domain)?domain:'学习';
}
function migrateRecordDomains(candidate){
 if(!isPlainObject(candidate)||!Array.isArray(candidate.records))return candidate;
 // Always migrate on a detached copy before any strict validator can see legacy values.
 // This also tolerates values such as null, numbers, objects and whitespace-padded strings.
 return Object.assign(Object.create(Object.getPrototypeOf(candidate)),candidate,{records:candidate.records.map(record=>{
  if(!isPlainObject(record))return record;
  return Object.assign(Object.create(Object.getPrototypeOf(record)),record,{domain:canonicalRecordDomain(record.domain)});
 })});
}
function normalizeWorkspaceState(candidate,strict=false){
 if(!isPlainObject(candidate))throw new Error('工作区数据必须是 JSON 对象。');
 const migratedCandidate=migrateRecordDomains(candidate);
 if(strict&&window.EmbeddedWorkspaceSchema&&typeof window.EmbeddedWorkspaceSchema.validate==='function'){
  const issues=window.EmbeddedWorkspaceSchema.validate(migratedCandidate);
  if(issues.length)throw new Error('工作区校验失败：'+issues.slice(0,5).join('；'));
 }
 const source=migratedCandidate;
 const base=defaultState();
 const cleanRecords=Array.isArray(source.records)?source.records.filter(isPlainObject).map(record=>({
  id:String(record.id||uid('record')),title:String(record.title||'未命名记录'),date:/^\d{4}-\d{2}-\d{2}$/.test(String(record.date||''))?String(record.date):todayStr(),
  minutes:Math.max(0,Math.min(1440,Number(record.minutes)||0)),domain:canonicalRecordDomain(record.domain),
  category:String(record.category||''),content:String(record.content||''),next:String(record.next||''),
  ...(record.createdAt?{createdAt:String(record.createdAt)}:{}),...(record.updatedAt?{updatedAt:String(record.updatedAt)}:{})
 })) : [];
 const cleanResources=Array.isArray(source.resources)?source.resources.filter(isPlainObject).map(resource=>({
  id:String(resource.id||uid('resource')),title:String(resource.title||'未命名资源'),url:String(resource.url||''),
  category:String(resource.category||'自定义'),tag:String(resource.tag||''),desc:String(resource.desc||''),
  ...(resource.createdAt?{createdAt:String(resource.createdAt)}:{}),...(resource.updatedAt?{updatedAt:String(resource.updatedAt)}:{}),
  ...(resource.custom?{custom:true}:{})
 })) : base.resources;
 const cleanNotes=Array.isArray(source.notes)?source.notes.filter(isPlainObject).map(note=>({
  id:String(note.id||uid('note')),title:String(note.title||'未命名知识卡片'),category:String(note.category||'未分类'),content:String(note.content||''),
  ...(note.createdAt?{createdAt:String(note.createdAt)}:{}),...(note.updatedAt?{updatedAt:String(note.updatedAt)}:{}),
  ...(note.custom?{custom:true}:{})
 })) : [];
 return {version:4,profileName:typeof source.profileName==='string'?source.profileName.slice(0,60):base.profileName,
  records:cleanRecords,resources:cleanResources,notes:cleanNotes,
  resourceFilter:typeof source.resourceFilter==='string'?source.resourceFilter:'全部'};
}
let workspaceRecovery={active:false,raw:null,reason:'',originalExported:false};
function loadState(){
 try{localStorage.removeItem('embedded-lab-last-reading-position-v1');}catch(_){}
 // Clear stale transient deletion state; only records, resources and notes support undo.
 try{sessionStorage.removeItem(UNDO_STORAGE_KEY);sessionStorage.removeItem(LEGACY_UNDO_STORAGE_KEY);}catch(_){}
 let raw=null;
 try{raw=localStorage.getItem(STORAGE_KEY);}catch(e){workspaceRecovery={active:true,raw:null,reason:'浏览器拒绝访问 localStorage：'+String(e&&e.message||e),originalExported:false};return defaultState();}
 if(raw===null)return defaultState();
 try{
  const parsed=JSON.parse(raw);
  if(!isPlainObject(parsed))throw new Error('存储内容不是 JSON 对象。');
  const normalized=normalizeWorkspaceState(parsed,true);
  // Persist the compact schema so removed module data is physically purged locally.
  try{localStorage.setItem(STORAGE_KEY,JSON.stringify(normalized));}catch(_){}
  return normalized;
 }catch(e){
  workspaceRecovery={active:true,raw,reason:String(e&&e.message||e||'未知数据错误'),originalExported:false};
  return defaultState();
 }
}
let state=loadState();
let ui={page:'dashboard',recordFilter:'全部',resourceFilter:'全部',knowledgeCategory:'',query:'',modal:null,recordId:null,recordModalMode:'view',recordDraftDomain:'学习',recordDraftDate:'',recordMonth:todayStr().slice(0,7),recordSelectedDate:todayStr()};
const KNOWLEDGE_DETAIL_WIDTH_KEY='embedded-lab-knowledge-detail-width-v1';
const KNOWLEDGE_DETAIL_WIDTH_DEFAULT=1080;
const KNOWLEDGE_DETAIL_WIDTH_MIN=720;
const KNOWLEDGE_DETAIL_WIDTH_MAX=1480;
function clampKnowledgeDetailWidth(value){const n=Number(value);if(!Number.isFinite(n))return KNOWLEDGE_DETAIL_WIDTH_DEFAULT;return Math.max(KNOWLEDGE_DETAIL_WIDTH_MIN,Math.min(KNOWLEDGE_DETAIL_WIDTH_MAX,Math.round(n)));}
function loadKnowledgeDetailWidth(){try{const saved=localStorage.getItem(KNOWLEDGE_DETAIL_WIDTH_KEY);return saved===null?KNOWLEDGE_DETAIL_WIDTH_DEFAULT:clampKnowledgeDetailWidth(saved);}catch(_){return KNOWLEDGE_DETAIL_WIDTH_DEFAULT;}}
let knowledgeDetailWidth=loadKnowledgeDetailWidth();
let knowledgeWidthFrame=null;
let knowledgeWidthFrameKind='';
let pendingKnowledgeDetailWidth=knowledgeDetailWidth;
function applyKnowledgeDetailWidth(value){
 knowledgeDetailWidth=clampKnowledgeDetailWidth(value);
 const modal=document.querySelector('#modal-root .knowledge-detail-modal:not(.knowledge-editor-modal)');
 if(modal)modal.style.setProperty('--knowledge-detail-width',`${knowledgeDetailWidth}px`);
 const range=document.querySelector('#knowledge-width-range');if(range){const value=String(knowledgeDetailWidth);if(range.value!==value)range.value=value;if(range.getAttribute('aria-valuenow')!==value)range.setAttribute('aria-valuenow',value);range.setAttribute('aria-valuetext',`${knowledgeDetailWidth} 像素`);if(range.style)range.style.setProperty('--knowledge-width-progress',`${((knowledgeDetailWidth-KNOWLEDGE_DETAIL_WIDTH_MIN)/(KNOWLEDGE_DETAIL_WIDTH_MAX-KNOWLEDGE_DETAIL_WIDTH_MIN))*100}%`);}
 const output=document.querySelector('#knowledge-width-value');if(output){const label=`${knowledgeDetailWidth} px`;if(output.textContent!==label)output.textContent=label;}
 return knowledgeDetailWidth;
}
function cancelKnowledgeWidthFrame(){
 if(knowledgeWidthFrame===null)return;
 if(knowledgeWidthFrameKind==='raf'){if(typeof cancelAnimationFrame==='function')cancelAnimationFrame(knowledgeWidthFrame);}
 else clearTimeout(knowledgeWidthFrame);
 knowledgeWidthFrame=null;knowledgeWidthFrameKind='';
}
function scheduleKnowledgeDetailWidth(value){
 pendingKnowledgeDetailWidth=clampKnowledgeDetailWidth(value);
 if(knowledgeWidthFrame!==null)return pendingKnowledgeDetailWidth;
 const flush=()=>{knowledgeWidthFrame=null;knowledgeWidthFrameKind='';applyKnowledgeDetailWidth(pendingKnowledgeDetailWidth);};
 if(typeof requestAnimationFrame==='function'){knowledgeWidthFrameKind='raf';knowledgeWidthFrame=requestAnimationFrame(flush);}
 else{knowledgeWidthFrameKind='timeout';knowledgeWidthFrame=setTimeout(flush,16);}
 return pendingKnowledgeDetailWidth;
}
function setKnowledgeDetailWidth(value,persist=false){
 const next=clampKnowledgeDetailWidth(value);
 if(!persist)return scheduleKnowledgeDetailWidth(next);
 cancelKnowledgeWidthFrame();pendingKnowledgeDetailWidth=next;applyKnowledgeDetailWidth(next);
 try{localStorage.setItem(KNOWLEDGE_DETAIL_WIDTH_KEY,String(next));}catch(_){showToast('无法保存阅读宽度设置；本次调整仍然生效。');}
 return next;
}
let pendingDeleteUndos=[];
let undoExpiryTimers=new Map();
let undoProgressTimer=null;
let preserveUndoOnNextSave=false;
function clearPendingDeleteUndo(clearVisible=true){
 const cancelledEntries=pendingDeleteUndos.slice();
 pendingDeleteUndos=[];
 undoExpiryTimers.forEach(timer=>clearTimeout(timer));undoExpiryTimers.clear();
 if(undoProgressTimer){clearInterval(undoProgressTimer);undoProgressTimer=null;}
 try{sessionStorage.removeItem(UNDO_STORAGE_KEY);sessionStorage.removeItem(LEGACY_UNDO_STORAGE_KEY);}catch(_){}
 // Remove pending undo references before cleanup: otherwise the entries protect their
 // own now-cancelled local Blob caches forever.
 cancelledEntries.forEach(cleanupExpiredStorageMedia);
 if(clearVisible){const root=document.getElementById('toast-root');root?.querySelectorAll('.toast-undo').forEach(node=>node.remove());}
}
function notifyEmbeddedSyncLocalSave(){
 try{if(window.EmbeddedSync&&typeof window.EmbeddedSync.onLocalSave==='function')window.EmbeddedSync.onLocalSave(state);}
 catch(error){console.warn('[ZhixingWorkspace] Local data was saved, but the sync notification failed.',error);}
}
function save(){
 if(workspaceRecovery.active){showToast('本地数据处于恢复保护模式，已阻止保存，避免覆盖原始数据。请先导入有效备份或明确重置。');return false;}
 let serialized;
 try{serialized=JSON.stringify(state);}
 catch(e){setTimeout(()=>showToast('当前工作区无法序列化；本次更改尚未可靠保存，请导出可用备份并检查数据结构。'),0);return false;}
 try{localStorage.setItem(STORAGE_KEY,serialized);}
 catch(e){
  const quota=!!(e&&(e.name==='QuotaExceededError'||e.code===22||e.code===1014));
  const message=quota
   ?'浏览器本地存储空间不足：本次更改尚未可靠保存。请立即导出当前数据备份，避免刷新后丢失；大型媒体建议迁移到 Supabase Storage。'
   :'浏览器未能写入本地存储；请立即导出当前数据备份，并检查浏览器站点存储权限。';
  setTimeout(()=>showToast(message),0);
  return false;
 }
 // A failed write must not discard pending delete-undo data or media.
 if(preserveUndoOnNextSave)preserveUndoOnNextSave=false;else clearPendingDeleteUndo();
 notifyEmbeddedSyncLocalSave();
 return true;
}
function renderPlainKnowledgeText(source){
 const lines=String(source||'').replace(/\r/g,'').split('\n');let out='',i=0;
 while(i<lines.length){const line=lines[i];if(!line.trim()){i++;continue;}
  if(/^```/.test(line.trim())){const lang=line.trim().slice(3).trim();const code=[];i++;while(i<lines.length&&!/^```/.test(lines[i].trim()))code.push(lines[i++]);if(i<lines.length)i++;out+=`<pre><code class="language-${esc(lang||'text')}">${esc(code.join('\n'))}</code></pre>`;continue;}
  const h=line.match(/^#{1,3}\s+(.+)$/);if(h){out+=`<h3>${esc(h[1])}</h3>`;i++;continue;}
  if(/^\s*[-*•]\s+/.test(line)){const arr=[];while(i<lines.length&&/^\s*[-*•]\s+/.test(lines[i]))arr.push(lines[i++].replace(/^\s*[-*•]\s+/,''));out+='<ul>'+arr.map(x=>`<li>${esc(x)}</li>`).join('')+'</ul>';continue;}
  if(/^\s*\d+[.)、]\s+/.test(line)){const arr=[];while(i<lines.length&&/^\s*\d+[.)、]\s+/.test(lines[i]))arr.push(lines[i++].replace(/^\s*\d+[.)、]\s+/,''));out+='<ol>'+arr.map(x=>`<li>${esc(x)}</li>`).join('')+'</ol>';continue;}
  const para=[line];i++;while(i<lines.length&&lines[i].trim()&&!/^```/.test(lines[i].trim())&&!/^#{1,3}\s+/.test(lines[i])&&!/^\s*[-*•]\s+/.test(lines[i])&&!/^\s*\d+[.)、]\s+/.test(lines[i]))para.push(lines[i++]);out+=`<p>${para.map(esc).join('<br>')}</p>`;
 }
 return `<div class="knowledge-plain-content">${out||'<p>还没有正文内容。</p>'}</div>`;
}
function pageMeta(){return ({dashboard:['总览','工作、学习与生活的近期进展和个人积累。'],records:['日常记录','按领域、日期回看进展、投入、收获与下一步。'],resources:['资源收藏','集中管理常用文档、工具、文章与参考资料。'],knowledge:['知识库','沉淀个人理解、经验、方法与可复用内容。'],settings:['设置与数据','管理个人偏好、设备同步与工作区数据。'],search:['搜索结果','跨日常记录、知识卡片和资源收藏检索。']})[ui.page]||['总览',''];}

function pageHead(title,desc,action=''){return `<div class="page-head"><div><div class="eyebrow">ZHIXING WORKSPACE / ${esc(ui.page.toUpperCase())}</div><h1>${title}</h1><p>${desc}</p></div>${action?`<div class="head-actions">${action}</div>`:''}</div>`}
function button(label,action,kind='secondary',extra=''){return `<button class="btn ${kind==='primary'?'primary':kind==='soft'?'soft':kind==='danger'?'danger':''}" data-action="${action}" ${extra}>${label}</button>`}function getGreeting(){const h=new Date().getHours();return h<11?'早上好':h<14?'中午好':h<18?'下午好':'晚上好'}
let mobileNavReturnFocus=null;
let modalReturnFocus=null;
let modalCloseTimer=null;
let modalClosing=false;
let lastRenderedPage=null;
let pageEnterTimer=null;
function finishModalClose(root=document.getElementById('modal-root')){
 if(modalCloseTimer){clearTimeout(modalCloseTimer);modalCloseTimer=null;}
 modalClosing=false;
 if(root){root.innerHTML='';root.classList.remove('is-closing');}
 document.body.classList.remove('modal-open');
 if(modalReturnFocus&&modalReturnFocus.isConnected){modalReturnFocus.focus({preventScroll:true});}
 modalReturnFocus=null;
}
function setMobileNav(open,restoreFocus=true){
 const sidebar=document.getElementById('sidebar');
 const backdrop=document.getElementById('mobile-nav-backdrop');
 const toggle=document.getElementById('mobile-menu');
 if(!sidebar||!backdrop||!toggle)return;
 const mobile=window.matchMedia('(max-width: 900px)').matches;
 const shouldOpen=Boolean(open&&mobile);
 if(shouldOpen&&!sidebar.classList.contains('open'))mobileNavReturnFocus=document.activeElement;
 sidebar.classList.toggle('open',shouldOpen);
 backdrop.classList.toggle('is-visible',shouldOpen);
 backdrop.setAttribute('aria-hidden',String(!shouldOpen));
 toggle.setAttribute('aria-expanded',String(shouldOpen));
 toggle.setAttribute('aria-label',shouldOpen?'关闭导航':'打开导航');
 sidebar.setAttribute('aria-hidden',String(mobile&&!shouldOpen));
 if('inert' in sidebar)sidebar.inert=mobile&&!shouldOpen;
 document.body.classList.toggle('mobile-nav-open',shouldOpen);
 if(shouldOpen){
  requestAnimationFrame(()=>sidebar.querySelector('.nav-item:not([disabled])')?.focus({preventScroll:true}));
 }else if(restoreFocus&&mobileNavReturnFocus&&mobileNavReturnFocus.isConnected){
  mobileNavReturnFocus.focus({preventScroll:true});mobileNavReturnFocus=null;
 }
}
function normalizeModalChrome(root){
 if(!root)return;
 root.querySelectorAll('.modal').forEach(modal=>{
  if(modal.dataset.chromeReady==='1')return;
  const head=modal.querySelector(':scope > .modal-head');if(!head)return;
  const body=document.createElement('div');body.className='modal-body';body.dataset.modalZone='content';body.setAttribute('tabindex','0');
  const footer=document.createElement('div');footer.className='modal-footer';footer.dataset.modalZone='footer';footer.setAttribute('aria-label','弹窗操作');
  const originalChildren=Array.from(modal.childNodes);
  originalChildren.forEach(node=>{
   if(node===head)return;
   if(node.nodeType===1&&node.matches('.modal-actions,.record-detail-actions'))footer.append(node);
   else body.append(node);
  });
  // Move every action group into the opaque footer. Submit controls retain their
  // native form association after being moved outside the form's scroll region.
  const actionGroups=Array.from(body.querySelectorAll('.modal-actions,.record-detail-actions'));
  actionGroups.forEach(actions=>{
   const form=actions.closest('form');
   if(form){
    if(!form.id)form.id=`elh-modal-form-${++normalizeModalChrome.sequence}`;
    actions.querySelectorAll('button:not([type]),button[type="submit"],input[type="submit"]').forEach(button=>button.setAttribute('form',form.id));
   }
   footer.append(actions);
  });
  body.dataset.modalZone='content';
  head.dataset.modalZone='header';
  modal.append(body);
  if(footer.childElementCount)modal.append(footer);
  // Every modal that contains the shared rich-text editor uses the same
  // reference dimensions and ribbon layout, independent of its entry point.
  const hasRichEditor=Boolean(modal.querySelector('.rich-editor-shell [data-rich-editor], [data-rich-editor]'));
  modal.classList.toggle('modal-rich-editor',hasRichEditor);
  if(hasRichEditor){
   modal.dataset.editorLayout='reference-v1';
   const editorBody=modal.querySelector(':scope > .modal-body');
   const editorToolbar=modal.querySelector('.rich-editor-toolbar');
   if(editorBody&&editorToolbar&&modal.dataset.richToolbarDockBound!=='1'){
    const updateDockState=()=>{
     const bodyTop=editorBody.getBoundingClientRect().top+editorBody.clientTop;
     const toolbarTop=editorToolbar.getBoundingClientRect().top;
     const docked=editorBody.scrollTop>1&&toolbarTop<=bodyTop+1;
     if(editorToolbar.classList.contains('is-docked')!==docked)editorToolbar.classList.toggle('is-docked',docked);
    };
    editorBody.addEventListener('scroll',updateDockState,{passive:true});
    updateDockState();
    modal.dataset.richToolbarDockBound='1';
   }
  }
  modal.dataset.chromeLayout='three-zone-grid';
  modal.dataset.chromeReady='1';
 });
}
normalizeModalChrome.sequence=0;
function renderWorkspaceRecovery(){
 const hasRaw=typeof workspaceRecovery.raw==='string';
 const resetDisabled=hasRaw&&!workspaceRecovery.originalExported;
 return `<section class="workspace-recovery" role="alert" aria-labelledby="workspace-recovery-title"><div class="workspace-recovery-mark">DATA RECOVERY MODE</div><h1 id="workspace-recovery-title">本地工作区无法安全读取</h1><p>检测到当前浏览器中的工作区数据无法通过完整性校验。为避免把临时空白数据写回并覆盖原始内容，应用已进入只读恢复模式，普通编辑和云同步均已暂停。</p><div class="workspace-recovery-reason"><strong>检测信息</strong><span>${esc(workspaceRecovery.reason||'无法读取本地工作区。')}</span></div><div class="workspace-recovery-actions"><button class="btn primary" type="button" data-action="recovery-export-original" ${hasRaw?'':'disabled'}>${icon('download',15)} 下载原始本地数据</button><label class="btn recovery-import-label" for="recovery-import-file">${icon('upload',15)} 导入有效 JSON / ZIP 备份<input id="recovery-import-file" type="file" accept="application/json,.json,.zip,application/zip" /></label><button class="btn danger" type="button" data-action="recovery-reset" ${resetDisabled?'disabled':''}>放弃损坏数据并初始化空工作区</button></div><p class="workspace-recovery-help">建议先下载原始数据文件，再尝试导入最近一次备份。重置会用初始工作区覆盖当前浏览器中的损坏数据；如果没有可用备份，请先保留下载的原始文件。</p></section>`;
}
function renderApp(){
 if(workspaceRecovery.active){
  const main=document.getElementById('main');if(main)main.innerHTML=renderWorkspaceRecovery();
  const title=document.getElementById('breadcrumb-title');if(title)title.textContent='数据恢复';
  const date=document.getElementById('top-date');if(date)date.textContent='本地数据保护';
  const avatar=document.getElementById('avatar-initial');if(avatar)avatar.textContent='!';
  const modalRoot=document.getElementById('modal-root');if(modalCloseTimer){clearTimeout(modalCloseTimer);modalCloseTimer=null;}
  modalClosing=false;modalReturnFocus=null;if(modalRoot){modalRoot.innerHTML='';modalRoot.classList.remove('is-closing');}
  document.body.classList.remove('modal-open');stopUsageMonitor();return;
 }
 const main=document.getElementById('main');const pageChanged=lastRenderedPage!==ui.page;lastRenderedPage=ui.page;
 if(pageEnterTimer){clearTimeout(pageEnterTimer);pageEnterTimer=null;}
 if(main){main.classList.remove('is-page-entering');if(pageChanged)main.classList.add('is-page-entering');}
 const [title]=pageMeta();const breadcrumb=document.getElementById('breadcrumb-title');if(breadcrumb)breadcrumb.textContent=title;
 const topDate=document.getElementById('top-date');if(topDate)topDate.textContent=new Intl.DateTimeFormat('zh-CN',{month:'long',day:'numeric',weekday:'short'}).format(new Date());
 const avatar=document.getElementById('avatar-initial');if(avatar)avatar.textContent=(state.profileName||'我').trim().slice(0,1);
 document.querySelectorAll('.nav-item[data-page]').forEach(b=>b.classList.toggle('active',b.dataset.page===ui.page));
 if(main)main.innerHTML=({dashboard:renderDashboard,records:renderRecords,resources:renderResources,knowledge:renderKnowledge,settings:renderSettings,search:renderSearch})[ui.page]?.()||renderDashboard();
 if(pageChanged)pageEnterTimer=setTimeout(()=>{if(main&&main.classList.contains('is-page-entering'))main.classList.remove('is-page-entering');pageEnterTimer=null;},430);
 if(ui.page==='settings')startUsageMonitor();else stopUsageMonitor();
 const modalRoot=document.getElementById('modal-root');const hadModal=Boolean(modalRoot.querySelector('[role="dialog"]'));
 if(ui.modal){if(modalCloseTimer){clearTimeout(modalCloseTimer);modalCloseTimer=null;}modalClosing=false;modalRoot.classList.remove('is-closing');if(!hadModal)modalReturnFocus=document.activeElement;modalRoot.innerHTML=renderModal();normalizeModalChrome(modalRoot);const dialog=modalRoot.querySelector('[role="dialog"]');if(dialog){document.body.classList.add('modal-open');dialog.setAttribute('tabindex','-1');const target=dialog.querySelector('input:not([type="hidden"]):not([data-avoid-modal-autofocus]),textarea,select,[contenteditable="true"]')||dialog.querySelector('button:not([disabled])')||dialog;requestAnimationFrame(()=>{if(dialog.isConnected&&!modalClosing)target.focus({preventScroll:true});});}else document.body.classList.remove('modal-open');}
 else if(hadModal){if(!modalClosing){modalClosing=true;modalRoot.classList.add('is-closing');const backdrop=modalRoot.querySelector('.modal-backdrop'),dialog=modalRoot.querySelector('[role="dialog"]');backdrop?.classList.add('is-closing');if(dialog){dialog.classList.add('is-closing');dialog.setAttribute('aria-hidden','true');if('inert' in dialog)dialog.inert=true;}const reducedMotion=Boolean(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches);const closeDelay=reducedMotion?0:190;if(closeDelay===0)finishModalClose(modalRoot);else modalCloseTimer=setTimeout(()=>finishModalClose(modalRoot),closeDelay);}}
 else{if(modalCloseTimer){clearTimeout(modalCloseTimer);modalCloseTimer=null;}modalClosing=false;modalRoot.classList.remove('is-closing');modalRoot.innerHTML='';document.body.classList.remove('modal-open');}
 resolveRichStorageReferences(document);resolveLocalMediaReferences(document);
 setMobileNav(false,false);
}
function renderDashboard(){
 const now=new Date();const monday=new Date(now.getFullYear(),now.getMonth(),now.getDate());monday.setDate(monday.getDate()-(monday.getDay()+6)%7);const mondayKey=`${monday.getFullYear()}-${String(monday.getMonth()+1).padStart(2,'0')}-${String(monday.getDate()).padStart(2,'0')}`;
 const recent=[...state.records].sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.createdAt||'').localeCompare(a.createdAt||''));
 const weekRecords=recent.filter(r=>(r.date||'')>=mondayKey);const weekMinutes=weekRecords.reduce((sum,r)=>sum+(Number(r.minutes)||0),0);
 const domainCounts={工作:0,学习:0,生活:0};weekRecords.forEach(r=>{domainCounts[r.domain in domainCounts?r.domain:'学习']++;});
 const recentNotes=[...state.notes].sort((a,b)=>(b.updatedAt||b.createdAt||'').localeCompare(a.updatedAt||a.createdAt||'')).slice(0,3);
 const recentResources=[...state.resources].slice(0,3);const recentRecords=recent.slice(0,5);
 const domains=[['工作','briefcase','把项目、任务、会议与协作过程记下来','cat-work'],['学习','book','记录理解、练习、阅读与新知','cat-study'],['生活','sun','收纳日常安排、体验与个人目标','cat-life']];
 return `${pageHead(`${getGreeting()}，${esc(state.profileName||'朋友')}。`,'把工作推进、持续学习与日常生活放在同一处。回看近期进展，也为下一步留出空间。',button('新增记录','open-modal','primary','data-modal="record-create"')+button('新建知识卡片','open-modal','soft','data-modal="note"'))}
 <div class="grid stats"><div class="stat-card"><div class="stat-head"><span>本周记录</span><span class="stat-icon">${icon('calendar')}</span></div><div class="stat-value">${weekRecords.length}</div><div class="stat-foot">自周一以来的记录条目</div></div><div class="stat-card"><div class="stat-head"><span>本周投入</span><span class="stat-icon">${icon('clock')}</span></div><div class="stat-value">${(weekMinutes/60).toFixed(weekMinutes%60===0?0:1)}<span style="font-size:13px;font-weight:600;letter-spacing:0"> 小时</span></div><div class="stat-foot">工作、学习与生活的记录用时</div></div><div class="stat-card"><div class="stat-head"><span>知识卡片</span><span class="stat-icon">${icon('library')}</span></div><div class="stat-value">${state.notes.length}</div><div class="stat-foot">沉淀经验、方法与想法</div></div><div class="stat-card"><div class="stat-head"><span>资源收藏</span><span class="stat-icon">${icon('link')}</span></div><div class="stat-value">${state.resources.length}</div><div class="stat-foot">文档、工具与参考资料</div></div></div>
 <section class="domain-grid">${domains.map(([name,ico,desc,tone])=>`<article class="domain-card ${tone}"><div class="domain-card-top"><span class="domain-icon">${icon(ico,20)}</span><span class="domain-count">本周 ${domainCounts[name]} 条</span></div><h3>${name}</h3><p>${desc}</p><button class="text-link" data-action="open-modal" data-modal="record-create" data-domain="${name}">记录${name}进展 ${icon('arrow',13)}</button></article>`).join('')}</section>
 <div class="grid dashboard-grid"><div><section class="panel"><div class="panel-head"><div><div class="panel-title">最近动态</div><div class="panel-sub">近期工作、学习与生活记录</div></div><button class="text-link" data-action="navigate" data-page="records">全部记录 ${icon('arrow',13)}</button></div>${recentRecords.map(r=>`<div class="task-row"><span class="activity-mark ${recordDomainClass(r.domain)}">${icon(r.domain==='工作'?'briefcase':r.domain==='生活'?'sun':'book',17)}</span><div class="task-copy"><strong>${esc(r.title)}</strong><div class="sub">${esc(r.domain||'学习')} · ${displayDate(r.date)}${Number(r.minutes)>0?` · ${Number(r.minutes)} 分钟`:''}</div></div><button class="icon-btn" data-action="view-record" data-id="${esc(r.id)}" aria-label="查看记录">${icon('chevron',14)}</button></div>`).join('')||`<div class="empty"><strong>还没有日常记录</strong>从一条简短记录开始，把正在推进的事留个痕迹。${button('新增记录','open-modal','soft','data-modal="record-create"')}</div>`}</section>
 <section class="panel section-spacer"><div class="panel-head"><div><div class="panel-title">最近沉淀</div><div class="panel-sub">把经验整理为以后能复用的内容</div></div><button class="text-link" data-action="navigate" data-page="knowledge">打开知识库 ${icon('arrow',13)}</button></div>${recentNotes.map(n=>`<button class="recent-note-row" data-action="open-note" data-id="${esc(n.id)}"><span class="recent-note-icon">${icon('library',17)}</span><span><strong>${esc(n.title)}</strong><small>${esc(knowledgeExcerpt(n.content,72))}</small></span>${icon('chevron',15)}</button>`).join('')||`<div class="empty"><strong>让知识库从一张卡片开始</strong>整理项目复盘、学习心得、生活经验或实用方法。${button('新建知识卡片','open-modal','soft','data-modal="note"')}</div>`}</section></div>
 <div><section class="panel"><div class="panel-head"><div><div class="panel-title">常用资源</div><div class="panel-sub">集中放置经常查阅的外部资料</div></div><button class="text-link" data-action="navigate" data-page="resources">全部资源 ${icon('arrow',13)}</button></div>${recentResources.map(r=>`<div class="task-row"><span class="activity-mark">${icon('link',17)}</span><div class="task-copy"><strong>${esc(r.title)}</strong><div class="sub">${esc(r.category||'自定义')}</div></div><button class="icon-btn" data-action="view-resource" data-id="${esc(r.id)}" aria-label="查看资源">${icon('chevron',14)}</button></div>`).join('')||'<div class="empty">还没有收藏资源。</div>'}</section>
 <section class="panel section-spacer overview-prompt"><span class="eyebrow">WORK · LEARN · LIVE</span><h3>重要的事情，都值得被看见。</h3><p>不必写得完整。记录一个进展、一点收获，或一个生活中的小发现。</p>${button('写下一条记录','open-modal','soft','data-modal="record-create"')}</section></div></div>`;
}
function recordDomainClass(domain){return ({'工作':'cat-work','学习':'cat-study','生活':'cat-life'})[domain]||'cat-study';}
function recordCalendarCell(dateKey,day,records,selectedDate){
 const dayRecords=records.filter(r=>(r.date||'')===dateKey);
 const blocks=dayRecords.slice(0,3).map(r=>`<button type="button" class="calendar-event ${recordDomainClass(r.domain)}" data-action="view-record" data-id="${esc(r.id)}" title="查看：${esc(r.title)}" aria-label="查看记录：${esc(r.title)}"><span class="calendar-event-dot"></span><span class="calendar-event-label">${esc(r.title)}</span></button>`).join('');
 const more=dayRecords.length>3?`<button class="calendar-more" data-action="select-record-date" data-date="${esc(dateKey)}">+${dayRecords.length-3} 条</button>`:'';
 return `<div class="calendar-cell ${dateKey===selectedDate?'selected':''} ${dayRecords.length?'has-records':''}"><button class="calendar-day-button" data-action="select-record-date" data-date="${esc(dateKey)}" aria-label="查看 ${esc(dateKey)} 的记录"><span class="calendar-day-number">${day}</span>${dayRecords.length?`<span class="calendar-day-count">${dayRecords.length} 条</span>`:''}</button><div class="calendar-events">${blocks}${more}</div></div>`;
}
function renderRecordDayItem(r){return `<article class="record-day-item"><button type="button" class="record-day-open" data-action="view-record" data-id="${esc(r.id)}"><span class="record-day-color ${recordDomainClass(r.domain)}"></span><span class="record-day-copy"><strong>${esc(r.title||'未命名记录')}</strong><small>${esc(r.domain||'学习')}${r.category?` · ${esc(r.category)}`:''}${Number(r.minutes)>0?` · ${Number(r.minutes)} 分钟`:''}</small>${r.content?`<span>${esc(knowledgeExcerpt(r.content,120))}</span>`:''}</span><span class="record-day-arrow">${icon('arrow',14)}</span></button><button class="icon-btn" data-action="delete-item" data-type="record" data-id="${esc(r.id)}" aria-label="删除记录：${esc(r.title)}">${icon('trash',14)}</button></article>`;}
function renderRecords(){
 const records=[...state.records].sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.createdAt||'').localeCompare(a.createdAt||''));
 const selected=ui.recordFilter==='全部'?records:records.filter(r=>(r.domain||'学习')===ui.recordFilter);
 const total=selected.reduce((n,r)=>n+Number(r.minutes||0),0);
 const monthKey=/^\d{4}-\d{2}$/.test(ui.recordMonth||'')?ui.recordMonth:todayStr().slice(0,7);
 const selectedDate=/^\d{4}-\d{2}-\d{2}$/.test(ui.recordSelectedDate||'')?ui.recordSelectedDate:todayStr();
 const [year,month]=monthKey.split('-').map(Number);const firstOffset=(new Date(year,month-1,1).getDay()+6)%7;const dayCount=new Date(year,month,0).getDate();const rows=Math.ceil((firstOffset+dayCount)/7);let cells='';
 for(let i=0;i<rows*7;i++){const day=i-firstOffset+1;if(day<1||day>dayCount){cells+='<div class="calendar-cell blank" aria-hidden="true"></div>';continue;}const dateKey=`${monthKey}-${String(day).padStart(2,'0')}`;cells+=recordCalendarCell(dateKey,day,selected,selectedDate);}
 const selectedDateRecords=selected.filter(r=>(r.date||'')===selectedDate).sort((a,b)=>(b.createdAt||'').localeCompare(a.createdAt||''));
 const dayTotal=selectedDateRecords.reduce((n,r)=>n+Number(r.minutes||0),0);const monthRecords=selected.filter(r=>(r.date||'').slice(0,7)===monthKey);const monthMinutes=monthRecords.reduce((n,r)=>n+Number(r.minutes||0),0);
 const monthDisplay=new Intl.DateTimeFormat('zh-CN',{year:'numeric',month:'long'}).format(new Date(year,month-1,1));
 const dateDisplay=displayDate(selectedDate,{year:'numeric',month:'long',day:'numeric',weekday:'long'});const domains=['全部','工作','学习','生活'];
 return `${pageHead('日常记录','用月历回看三个生活领域的进展。按工作、学习或生活筛选，查看每天的记录与投入。',button('新增记录','open-modal','primary','data-modal="record-create"'))}
 <div class="record-overview-stats"><div class="record-overview-stat"><span>累计记录</span><strong>${records.length}</strong><small>已沉淀的日常条目</small></div><div class="record-overview-stat"><span>当前筛选投入</span><strong>${(total/60).toFixed(total%60===0?0:1)}<em>h</em></strong><small>所有匹配记录合计</small></div><div class="record-overview-stat"><span>${monthDisplay}</span><strong>${monthRecords.length}</strong><small>本月记录 · ${(monthMinutes/60).toFixed(monthMinutes%60===0?0:1)} 小时</small></div></div>
 <section class="record-calendar-panel panel"><div class="record-calendar-head"><div><span class="eyebrow">DAILY LOG</span><h3>日常日历</h3><p>用领域颜色快速识别记录，点击条目查看详情。</p></div><div class="calendar-month-control"><button class="icon-btn calendar-nav" data-action="record-month-prev" aria-label="上一个月">‹</button><strong>${monthDisplay}</strong><button class="icon-btn calendar-nav" data-action="record-month-next" aria-label="下一个月">›</button></div></div>
 <div class="record-calendar-toolbar"><div class="calendar-legend"><span><i class="cat-work"></i>工作</span><span><i class="cat-study"></i>学习</span><span><i class="cat-life"></i>生活</span></div><label class="calendar-filter-label">选择日期 <input type="date" id="record-date-jump" aria-label="选择年月日" value="${esc(selectedDate)}" /></label><label class="calendar-filter-label">领域筛选 <select id="record-filter" aria-label="筛选记录领域">${domains.map(c=>`<option ${ui.recordFilter===c?'selected':''}>${c}</option>`).join('')}</select></label></div>
 <div class="record-calendar-grid"><div class="calendar-weekday">一</div><div class="calendar-weekday">二</div><div class="calendar-weekday">三</div><div class="calendar-weekday">四</div><div class="calendar-weekday">五</div><div class="calendar-weekday weekend">六</div><div class="calendar-weekday weekend">日</div>${cells}</div>
 <div class="calendar-hint">点击日期查看当天记录；每种颜色代表一个领域，最多显示 3 条，其余可通过“+N 条”查看。</div></section>
 <section class="record-day-panel panel"><div class="record-day-heading"><div><span class="eyebrow">SELECTED DAY</span><h3>${esc(dateDisplay)}</h3><p>${selectedDateRecords.length?`共 ${selectedDateRecords.length} 条记录 · ${(dayTotal/60).toFixed(dayTotal%60===0?0:1)} 小时投入`:'这一天还没有匹配的记录'}</p></div><button class="btn" data-action="open-modal" data-modal="record-create" data-date="${esc(selectedDate)}">${icon('plus',14)} 记下今天</button></div><div class="record-day-list">${selectedDateRecords.map(renderRecordDayItem).join('')||`<div class="record-day-empty"><div class="empty-calendar-mark">${icon('calendar',22)}</div><strong>${records.length?'这一天还没有记录':'从一条简短记录开始'}</strong><p>${records.length?'选择日历中有标记的日期，或为这一天新增一条记录。':'记录一个进展、一点收获，或日常生活中的小发现。'}</p><button class="btn soft" data-action="open-modal" data-modal="record-create" data-date="${esc(selectedDate)}">＋ 新增记录</button></div>`}</div></section>`;
}
function renderResources(){
 const baseCategories=['官方文档','工作工具','资料与教程','自定义'];
 // Keep legacy/custom categories filterable rather than making old resources appear only under “全部”.
 const categories=[...new Set([...baseCategories,...state.resources.map(r=>String(r.category||'自定义').trim()).filter(Boolean)])];
 const cats=['全部',...categories];
 const selectedCategory=cats.includes(ui.resourceFilter)?ui.resourceFilter:'全部';
 if(selectedCategory!==ui.resourceFilter)ui.resourceFilter=selectedCategory;
 const resources=selectedCategory==='全部'?state.resources:state.resources.filter(r=>(r.category||'自定义')===selectedCategory);
 return `${pageHead('资源收藏','收藏并整理工作工具、参考资料、文章与生活服务链接，形成随时可查的个人资源库。',button('＋ 添加资源','open-modal','primary','data-modal="resource"'))}<div class="filter-row">${cats.map(c=>`<button class="filter-chip ${selectedCategory===c?'active':''}" data-action="resource-filter" data-filter="${esc(c)}">${esc(c)}</button>`).join('')}</div><div class="resource-grid">${resources.map(r=>`<article class="resource-card resource-card-interactive" data-resource-id="${esc(r.id)}" tabindex="0" aria-label="查看资源：${esc(r.title)}"><div class="resource-type"><div class="resource-icon">${icon(r.category==='工作工具'?'terminal':r.category==='资料与教程'?'book':'file',19)}</div><span class="pill">${esc(r.category||'自定义')}</span></div><h3>${esc(r.title)}</h3><p>${esc(r.desc||'个人收藏资源。')}</p><div class="resource-foot"><span>${esc(r.tag||'MY RESOURCE')}</span><div class="resource-card-actions"><button class="btn small" data-action="view-resource" data-id="${esc(r.id)}">查看详情 ${icon('arrow',12)}</button><button class="icon-btn" data-action="edit-resource" data-id="${esc(r.id)}" aria-label="编辑资源：${esc(r.title)}">${icon('note',13)}</button><a href="${esc(safeUrl(r.url))}" target="_blank" rel="noopener noreferrer" aria-label="在新窗口打开 ${esc(r.title)}">${icon('external',13)}</a></div></div></article>`).join('')||`<div class="empty" style="grid-column:1/-1"><strong>这里还没有资源</strong>添加文档链接、教程或你常用的工具。</div>`}</div><div class="notice"><strong>使用建议：</strong>按使用场景整理资源，并通过分类与标签快速找到常用链接。</div>`;
}
function isRichKnowledgeHtml(source){const text=String(source||'');const richTag=/<\/?(?:div|p|h[1-6]|span|ul|ol|li|blockquote|pre|code|strong|b|em|i|u|s|strike|del|sup|sub|br|hr|font|a|img|table|thead|tbody|tfoot|tr|th|td|caption)\b[^>]*>/i;return richTag.test(text)||/<(?:img|table|thead|tbody|tfoot|tr|th|td|caption)\b|<span\s+class=(?:"|')rich-image-frame(?:"|')|<a\s+class=(?:"|')rich-attachment(?:"|')/i.test(text);}
function sanitizeKnowledgeHtml(source){
 const raw=String(source||'');if(!raw.trim())return '';
 if(typeof DOMParser==='undefined')return esc(raw).replace(/\r?\n/g,'<br>');
 const doc=new DOMParser().parseFromString(raw,'text/html');
 // Chromium may keep a paragraph's alignment on an empty P immediately before
 // a list (e.g. justifyCenter -> insertUnorderedList). HTML parsing repairs the
 // invalid P/UL nesting by moving UL/OL to a sibling, so carry that alignment
 // onto the list before sanitizing or the visual setting would be lost.
 for(const paragraph of Array.from(doc.body.querySelectorAll('p'))){
  const hasMeaningfulContent=Array.from(paragraph.childNodes).some(node=>node.nodeType===3?Boolean(node.nodeValue.trim()):node.nodeType===1&&!['BR','UL','OL'].includes(node.tagName));
  if(hasMeaningfulContent)continue;
  const list=paragraph.nextElementSibling;
  if(!list||!['UL','OL'].includes(list.tagName))continue;
  const align=(paragraph.getAttribute('align')||paragraph.style.textAlign||'').toLowerCase();
  if(['left','center','right','justify'].includes(align)){
   if(!list.style.textAlign)list.style.textAlign=align;
   for(const item of Array.from(list.querySelectorAll('li')))if(!item.style.textAlign)item.style.textAlign=align;
  }
  paragraph.remove();
 }
 const allowed=new Set(['DIV','P','BR','SPAN','H1','H2','H3','H4','H5','H6','STRONG','B','EM','I','U','S','STRIKE','DEL','SUP','SUB','UL','OL','LI','BLOCKQUOTE','PRE','CODE','HR','FONT','A','IMG','TABLE','THEAD','TBODY','TFOOT','TR','TH','TD','CAPTION']);
 const blocked=new Set(['SCRIPT','STYLE','IFRAME','OBJECT','EMBED','SVG','MATH','TEMPLATE','LINK','META','VIDEO','AUDIO','FORM','INPUT','BUTTON']);
 const fontFamilies={
  arial:'Arial, Helvetica, sans-serif',
  yahei:'"Microsoft YaHei", "Noto Sans CJK SC", sans-serif',
  simhei:'SimHei, "WenQuanYi Zen Hei", "Noto Sans CJK JP", sans-serif',
  simsun:'SimSun, "Noto Serif CJK SC", serif',
  kaiti:'KaiTi, STKaiti, "AR PL KaitiM GB", cursive',
  fangsong:'FangSong, STFangsong, "AR PL SungtiL GB", serif',
  lisu:'LiSu, STLiti, "AR PL Mingti2L Big5", fantasy',
  youyuan:'YouYuan, STYuanti, "Noto Sans CJK HK", sans-serif',
  consolas:'Consolas, "Noto Sans Mono CJK SC", monospace',
  georgia:'Georgia, "Noto Serif", serif'
 };
 const normalizeFamily=v=>{const x=String(v||'').toLowerCase();if(x.includes('consolas')||x.includes('noto sans mono')||x.includes('monospace'))return fontFamilies.consolas;if(x.includes('youyuan')||x.includes('styuanti')||x.includes('noto sans cjk hk')||x.includes('幼圆'))return fontFamilies.youyuan;if(x.includes('simhei')||x.includes('wenquanyi zen hei')||x.includes('noto sans cjk jp')||x.includes('黑体'))return fontFamilies.simhei;if(x.includes('fangsong')||x.includes('stfangsong')||x.includes('ar pl sungti')||x.includes('仿宋'))return fontFamilies.fangsong;if(x.includes('lisu')||x.includes('stliti')||x.includes('ar pl mingti')||x.includes('隶书'))return fontFamilies.lisu;if(x.includes('kaiti')||x.includes('st kaiti')||x.includes('ar pl kaiti')||x.includes('楷体'))return fontFamilies.kaiti;if(x.includes('simsun')||x.includes('宋体'))return fontFamilies.simsun;if(x.includes('georgia')||x.includes('noto serif'))return fontFamilies.georgia;if(x.includes('yahei')||x.includes('微软雅黑')||x.includes('noto sans cjk sc'))return fontFamilies.yahei;if(x.includes('arial')||x.includes('helvetica'))return fontFamilies.arial;return '';};
 const safeMediaUrl=(v,kind='link')=>{
  const value=String(v||'').trim();
  if(/^https?:\/\//i.test(value))return value;
  // Stable private Storage references are persisted in HTML; they are resolved to
  // short-lived signed URLs only in the rendered DOM, never saved back to state.
  if(/^supabase-storage:\/\/knowledge-media\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/[a-z0-9][a-z0-9._-]{0,159}$/i.test(value))return value;
  if(/^zhixing-media:\/\/[a-z0-9-]{8,80}$/i.test(value)&&(kind==='attachment'||kind==='image'))return value;
  if(kind!=='attachment'&&kind!=='image')return '';
  const match=/^data:([a-z0-9.+-]+\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/i.exec(value);
  if(!match)return '';
  const mime=match[1].toLowerCase();
  const rasterImages=new Set(['image/png','image/jpeg','image/gif','image/webp','image/avif','image/bmp']);
  const downloadable=new Set(['application/pdf','text/plain','text/csv','text/markdown','application/json','application/zip','application/x-zip-compressed','application/x-zip','multipart/x-zip','application/gzip','application/octet-stream','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.openxmlformats-officedocument.presentationml.presentation','application/msword','application/vnd.ms-excel','application/vnd.ms-powerpoint','image/png','image/jpeg','image/gif','image/webp','image/avif','image/bmp']);
  if(kind==='image'&&!rasterImages.has(mime))return '';
  if(kind==='attachment'&&!downloadable.has(mime))return '';
  return value;
 };
 const safeClass=(tag,v)=>{const tokens=String(v||'').trim().split(/\s+/).filter(Boolean);const allowedClasses=tag==='SPAN'?['rich-image-frame','rich-font-size-fixed','rich-script-size-fixed']:tag==='A'?['rich-attachment']:tag==='P'?['rich-attachment-row']:tag==='TABLE'?['rich-content-table']:tag==='BLOCKQUOTE'?['rich-plain-indent']:tag==='SUP'||tag==='SUB'?['rich-script-size-fixed']:[];return tokens.filter(token=>allowedClasses.includes(token)).join(' ');};
 const safeCssColor=value=>{
  const color=String(value||'').trim().toLowerCase();
  if(!color)return '';
  if(/^#[0-9a-f]{3,8}$/i.test(color))return color;
  if(/^rgba?\(\s*[0-9.%\s,\/]+\)$/i.test(color))return color;
  if(/^hsla?\(\s*[0-9.%\s,\/deg]+\)$/i.test(color))return color;
  if(['black','white','red','green','blue','yellow','orange','purple','pink','gray','grey','silver','navy','teal','maroon','olive','lime','aqua','fuchsia','transparent'].includes(color))return color;
  return '';
 };
 const cleanStyle=(node,tag)=>{
  const result=[];const style=node.style;
  const align=(node.getAttribute('align')||style.textAlign||'').toLowerCase();if(['left','center','right','justify'].includes(align))result.push('text-align:'+align);
  const fam=normalizeFamily(style.fontFamily);if(fam)result.push('font-family:'+fam);
  const rawSize=(style.fontSize||'').trim().toLowerCase();const keywordSizes={'xx-small':'9px','x-small':'10px','small':'13px','medium':'16px','large':'18px','x-large':'24px','xx-large':'32px','xxx-large':'48px'};const size=keywordSizes[rawSize]||rawSize;if(/^\d{1,2}(?:\.\d{1,3})?(?:px|pt|em|rem)$/.test(size)&&parseFloat(size)>=8&&parseFloat(size)<=48)result.push('font-size:'+size);
  const foreground=safeCssColor(style.color);if(foreground)result.push('color:'+foreground);
  const background=safeCssColor(style.backgroundColor);if(background)result.push('background-color:'+background);
  // Preserve CSS-based rich formatting as well as semantic tags. Chromium can
  // emit these spans after styleWithCSS has been enabled by the color picker.
  const weight=(style.fontWeight||'').toLowerCase();
  if(['normal','bold','bolder','lighter'].includes(weight)||/^[1-9]00$/.test(weight))result.push('font-weight:'+weight);
  const fontStyle=(style.fontStyle||'').toLowerCase();
  if(['italic','oblique','normal'].includes(fontStyle))result.push('font-style:'+fontStyle);
  const decoration=(style.textDecorationLine||style.textDecoration||'').toLowerCase().trim();
  if(decoration&&decoration.split(/\s+/).every(token=>['underline','line-through','overline'].includes(token)))result.push('text-decoration-line:'+decoration);
  const vertical=(style.verticalAlign||'').toLowerCase();
  if(['super','sub'].includes(vertical))result.push('vertical-align:'+vertical);
  if(tag==='BLOCKQUOTE'){
   for(const property of ['marginLeft','marginRight']){
    const value=style[property]||'';if(/^\d{1,3}px$/.test(value)&&parseInt(value,10)<=240)result.push((property==='marginLeft'?'margin-left:':'margin-right:')+value);
   }
   for(const property of ['marginTop','marginBottom']){
    const value=style[property]||'';if(/^\d{1,2}px$/.test(value)&&parseInt(value,10)<=48)result.push((property==='marginTop'?'margin-top:':'margin-bottom:')+value);
   }
  }
  if(tag==='SPAN'&&node.classList.contains('rich-image-frame')){
   const width=style.width||'';if(/^(?:\d{1,4}(?:\.\d+)?px|\d{1,3}(?:\.\d+)?%)$/.test(width))result.push('width:'+width);
   const height=style.height||'';if(/^(?:\d{1,4}(?:\.\d+)?px|\d{1,3}(?:\.\d+)?%)$/.test(height))result.push('height:'+height);
   result.push('display:inline-block','max-width:100%','resize:both','overflow:hidden','vertical-align:middle','box-sizing:border-box');
  }
  if(tag==='IMG'){
   const width=style.width||'';if(/^(?:\d{1,4}(?:\.\d+)?px|\d{1,3}(?:\.\d+)?%)$/.test(width))result.push('width:'+width);
   const height=style.height||'';if(/^(?:\d{1,4}(?:\.\d+)?px|\d{1,3}(?:\.\d+)?%)$/.test(height))result.push('height:'+height);
   const fit=(style.objectFit||'').toLowerCase();if(['contain','cover','fill','scale-down'].includes(fit))result.push('object-fit:'+fit);
   result.push('display:block','max-width:100%');
  }
  if(tag==='TABLE')result.push('border-collapse:collapse','width:100%','table-layout:auto');
  if(tag==='TH'||tag==='TD'){
   const padding=style.padding||'';if(/^\d{1,2}px$/.test(padding)&&parseInt(padding,10)<=24)result.push('padding:'+padding);
   const vertical=(style.verticalAlign||'').toLowerCase();if(['top','middle','bottom'].includes(vertical))result.push('vertical-align:'+vertical);
   const bg=safeCssColor(style.backgroundColor);if(bg)result.push('background-color:'+bg);
   const minWidth=style.minWidth||'';if(/^\d{1,3}px$/.test(minWidth)&&parseInt(minWidth,10)>=20&&parseInt(minWidth,10)<=400)result.push('min-width:'+minWidth);
   const borderColor=safeCssColor(style.borderColor);if(borderColor)result.push('border-color:'+borderColor);
   const borderWidth=style.borderWidth||'';if(/^\d{1,2}px$/.test(borderWidth)&&parseInt(borderWidth,10)<=4)result.push('border-width:'+borderWidth);
   const borderStyle=(style.borderStyle||'').toLowerCase();if(['solid','dashed','dotted','double'].includes(borderStyle))result.push('border-style:'+borderStyle);
  }
  return result.join(';');
 };
 const clean=node=>{
  for(const child of Array.from(node.childNodes)){
   if(child.nodeType===3)continue;if(child.nodeType!==1){child.remove();continue;}
   const tag=child.tagName;if(blocked.has(tag)){child.remove();continue;}
   clean(child);
   if(!allowed.has(tag)){child.replaceWith(...Array.from(child.childNodes));continue;}
   if(tag==='FONT'){
    const span=doc.createElement('span');const fam=normalizeFamily(child.getAttribute('face')||child.style.fontFamily);/* Match Chromium's actual legacy FONT size table: 1=10, 2=13, 3=16, 4=18, 5=24, 6=32, 7=48px. */const size=child.style.fontSize||({'1':'10px','2':'13px','3':'16px','4':'18px','5':'24px','6':'32px','7':'48px'}[String(child.getAttribute('size'))]||'');const legacyColor=safeCssColor(child.getAttribute('color')||child.style.color);const legacyBackground=safeCssColor(child.style.backgroundColor);if(fam)span.style.fontFamily=fam;if(/^\d{1,2}(?:\.\d{1,3})?(?:px|pt|em|rem)$/.test(size)&&parseFloat(size)>=8&&parseFloat(size)<=48){span.style.fontSize=size;span.classList.add('rich-font-size-fixed');}if(legacyColor)span.style.color=legacyColor;if(legacyBackground)span.style.backgroundColor=legacyBackground;while(child.firstChild)span.appendChild(child.firstChild);child.replaceWith(span);continue;
   }
   const attrs={};
   if(tag==='IMG'){
    const stableRef=child.getAttribute('data-local-media-ref')||child.getAttribute('data-storage-ref')||child.getAttribute('src');
    const src=safeMediaUrl(stableRef,'image');if(!src){child.replaceWith(...Array.from(child.childNodes));continue;}attrs.src=src;
    if(src.startsWith('supabase-storage://'))attrs['data-storage-ref']=src;else if(src.startsWith('zhixing-media://'))attrs['data-local-media-ref']=src;
    attrs.alt=String(child.getAttribute('alt')||'插入的图片').slice(0,240);const title=child.getAttribute('title');if(title)attrs.title=String(title).slice(0,240);
   }else if(tag==='A'){
    const rawHref=child.getAttribute('data-local-media-ref')||child.getAttribute('data-storage-ref')||child.getAttribute('href')||'';
    const isAttachment=child.classList.contains('rich-attachment')&&child.hasAttribute('download');
    const href=isAttachment?safeMediaUrl(rawHref,'attachment'):safeMediaUrl(rawHref,'link');
    if(!href){child.replaceWith(...Array.from(child.childNodes));continue;}attrs.href=href;
    if(isAttachment&&href.startsWith('supabase-storage://'))attrs['data-storage-ref']=href;else if(isAttachment&&href.startsWith('zhixing-media://'))attrs['data-local-media-ref']=href;
    if(isAttachment){const dl=child.getAttribute('download');attrs.download=String(dl||'download').replace(/[\\/:*?"<>|]/g,'_').slice(0,180)||'download';}
    const title=child.getAttribute('title');if(title)attrs.title=String(title).slice(0,240);
   }
   if(tag==='TABLE')attrs.class='rich-content-table';
   if(tag==='TH'||tag==='TD'){
    for(const key of ['colspan','rowspan']){const n=Number(child.getAttribute(key));if(Number.isInteger(n)&&n>=1&&n<=20)attrs[key]=String(n);}
    if(tag==='TH'){const scope=(child.getAttribute('scope')||'').toLowerCase();if(['row','col','rowgroup','colgroup'].includes(scope))attrs.scope=scope;}
   }
   if(tag==='SPAN'&&!child.classList.contains('rich-font-size-fixed')){
    // CSS absolute-size keywords from styleWithCSS are normalized below to
    // fixed px values. Mark them before the legacy px migration so a later
    // sanitizer pass never mistakes a fresh 16px/18px run for old data.
    const absoluteSizeKeywords=new Set(['xx-small','x-small','small','medium','large','x-large','xx-large','xxx-large']);
    if(absoluteSizeKeywords.has((child.style.fontSize||'').trim().toLowerCase()))child.classList.add('rich-font-size-fixed');
    // One-time compatibility repair for V20.19 and earlier stored spans. Their
    // sanitizer converted FONT sizes with the wrong px table, so the saved text
    // was already one visual size smaller. Mark converted spans to prevent a
    // second pass from upgrading them again.
    const legacyFontSizes={'12px':'13px','14px':'16px','16px':'18px','18px':'24px','24px':'32px','32px':'48px'};
    const oldSize=child.style.fontSize||'';
    if(!child.classList.contains('rich-font-size-fixed')&&legacyFontSizes[oldSize]){child.style.fontSize=legacyFontSizes[oldSize];child.classList.add('rich-font-size-fixed');}
   }
   let classValue=child.getAttribute('class');
   // Chromium's execCommand('indent') creates a BLOCKQUOTE with explicit
   // border:none and padding:0. Mark only this browser-generated wrapper as
   // plain indentation so semantic quotes keep their original visual treatment.
   if(tag==='BLOCKQUOTE'&&!classValue){
    // Only auto-classify the exact Chromium shape emitted by execCommand('indent').
    // A semantic quote can also carry a left margin; treating any margin-only
    // blockquote as indentation would silently strip its quote presentation.
    const leftMargin=parseInt(child.style.marginLeft||'0',10);
    const hasExplicitPlainFrame=(child.style.borderStyle==='none'||child.style.border==='none')&&(!child.style.padding||child.style.padding==='0px');
    if(hasExplicitPlainFrame&&leftMargin>0)classValue='rich-plain-indent';
   }
   const cls=safeClass(tag,classValue);if(cls)attrs.class=cls;
   if(tag==='SPAN'&&attrs.class==='rich-image-frame'){attrs.contenteditable='false';}
   const style=cleanStyle(child,tag);if(style)attrs.style=style;
   for(const attr of Array.from(child.attributes))child.removeAttribute(attr.name);
   for(const [k,v] of Object.entries(attrs))child.setAttribute(k,v);
  }
 };
 const normalizeInlinePaint=(container,property,value)=>{
  if(!value)return;
  const cssProperty=property.replace(/[A-Z]/g,letter=>'-'+letter.toLowerCase());
  const walker=doc.createTreeWalker(container,4);
  const textNodes=[];let textNode;
  while((textNode=walker.nextNode()))if(textNode.nodeValue&&textNode.nodeValue.length)textNodes.push(textNode);
  for(const text of textNodes){
   // SUP/SUB establish their own reduced glyph metrics. If decoration or
   // highlight is inherited from an outer font-size wrapper, place its paint
   // in the script run so line/background geometry follows the actual glyphs.
   let scriptRoot=text.parentElement;
   while(scriptRoot&&scriptRoot!==container&&!['SUP','SUB'].includes(scriptRoot.tagName))scriptRoot=scriptRoot.parentElement;
   const hasScriptRoot=scriptRoot&&scriptRoot!==container&&['SUP','SUB'].includes(scriptRoot.tagName);
   const boundary=hasScriptRoot?scriptRoot:container;
   let target=text.parentElement;
   while(target&&target!==boundary&&target.tagName!=='SPAN')target=target.parentElement;
   if(target&&target!==boundary&&!target.classList.contains('rich-image-frame')){
    if(property==='textDecorationLine'){
     const current=(target.style.textDecorationLine||'').split(/\s+/).filter(Boolean);
     const incoming=String(value).split(/\s+/).filter(Boolean);
     target.style.textDecorationLine=[...new Set([...current,...incoming])].join(' ');
    }else if(!target.style.getPropertyValue(cssProperty))target.style.setProperty(cssProperty,value);
   }else{
    const wrapper=doc.createElement('span');wrapper.style.setProperty(cssProperty,value);
    text.parentNode.insertBefore(wrapper,text);wrapper.appendChild(text);
   }
  }
 };
 const unwrapInline=(node)=>node.replaceWith(...Array.from(node.childNodes));
 const normalizeInlineMarkup=(root)=>{
  // Paint applied directly to a script element is moved to its text run. This
  // keeps the highlight/decoration box tied to the actual script glyph metrics.
  for(const script of Array.from(root.querySelectorAll('sup,sub'))){
   const decoration=script.style.textDecorationLine||script.style.textDecoration||'';
   const background=script.style.backgroundColor||'';
   if(decoration){normalizeInlinePaint(script,'textDecorationLine',decoration);script.style.removeProperty('text-decoration-line');script.style.removeProperty('text-decoration');}
   if(background){normalizeInlinePaint(script,'backgroundColor',background);script.style.removeProperty('background-color');}
  }
  // Semantic underline/strike tags are converted to CSS on the innermost
  // text span. This makes their line position follow the final font size,
  // including text inside SUP/SUB and mixed-size selections.
  for(const node of Array.from(root.querySelectorAll('u,s,strike,del'))){
   if(!node.isConnected)continue;
   normalizeInlinePaint(node,'textDecorationLine',node.tagName==='U'?'underline':'line-through');
   // Chromium may attach a selected highlight (or another inline appearance)
   // directly to U/S/STRIKE/DEL. Move those safe paint/font properties before
   // unwrapping the semantic tag, otherwise a later sanitizer pass drops them.
   for(const property of ['backgroundColor','color','fontFamily','fontSize','fontWeight','fontStyle','verticalAlign']){
    if(node.style[property])normalizeInlinePaint(node,property,node.style[property]);
   }
   unwrapInline(node);
  }
  // Highlight and CSS decoration may be wrapped around a FONT/SPAN/SUP node
  // by different browsers depending on command order. Move paint properties
  // down to the innermost existing SPAN so the highlight box and decoration
  // use the same computed font metrics as the glyphs.
  for(const span of Array.from(root.querySelectorAll('span:not(.rich-image-frame)'))){
   if(!span.isConnected)continue;
   const decoration=span.style.textDecorationLine||span.style.textDecoration||'';
   const background=span.style.backgroundColor||'';
   if(decoration){normalizeInlinePaint(span,'textDecorationLine',decoration);span.style.removeProperty('text-decoration-line');span.style.removeProperty('text-decoration');}
   if(background){normalizeInlinePaint(span,'backgroundColor',background);span.style.removeProperty('background-color');}
  }
  // Remove empty anonymous wrappers left behind by decoration propagation.
  for(const span of Array.from(root.querySelectorAll('span:not(.rich-image-frame)')).reverse()){
   if(!span.isConnected||span.className||span.getAttribute('style'))continue;
   unwrapInline(span);
  }
 };
 const normalizeScriptFontSizes=(root)=>{
  // Chromium's default SUP/SUB glyph size is 5/6 of its surrounding text. The
  // font-size command may be applied after the script command and emit an
  // explicit FONT/SPAN inside SUP/SUB, overriding that default. Scale those
  // explicit sizes once so either operation order has the same final metrics.
  const scale=5/6;
  const scaleFontSize=(value,depth)=>{
   const match=/^([0-9]+(?:\.[0-9]+)?)(px|pt|rem)$/i.exec(String(value||'').trim());
   if(!match||depth<1)return '';
   const scaled=Number(match[1])*Math.pow(scale,depth);
   return `${Number(scaled.toFixed(3))}${match[2]}`;
  };
  const scriptDepth=(element)=>{let depth=0,current=element;while(current&&current!==root){if(current.tagName==='SUP'||current.tagName==='SUB')depth++;current=current.parentElement;}return depth;};
  for(const script of Array.from(root.querySelectorAll('sup,sub'))){
   if(!script.isConnected)continue;
   // If a browser places the explicit size on SUP/SUB itself, move it to an
   // inner span. This allows future font-size edits to replace only the run.
   const ownSize=script.style.fontSize||'';
   if(ownSize&&!script.classList.contains('rich-script-size-fixed')){
    const scaled=scaleFontSize(ownSize,scriptDepth(script));
    if(scaled){
     const run=doc.createElement('span');run.style.fontSize=scaled;run.classList.add('rich-script-size-fixed');
     while(script.firstChild)run.appendChild(script.firstChild);
     script.appendChild(run);script.style.removeProperty('font-size');
    }
   }
  }
  for(const span of Array.from(root.querySelectorAll('span:not(.rich-image-frame)[style]'))){
   if(!span.isConnected||span.classList.contains('rich-script-size-fixed'))continue;
   const depth=scriptDepth(span);if(!depth)continue;
   const scaled=scaleFontSize(span.style.fontSize,depth);if(!scaled)continue;
   span.style.fontSize=scaled;span.classList.add('rich-script-size-fixed');
  }
 };
 clean(doc.body);normalizeInlineMarkup(doc.body);normalizeScriptFontSizes(doc.body);return doc.body.innerHTML;
}
function knowledgeEditorHtml(content){const source=String(content||'');if(!source.trim())return '';if(isRichKnowledgeHtml(source))return sanitizeKnowledgeHtml(source);const rendered=renderPlainKnowledgeText(source);return rendered.replace(/^<div class="knowledge-plain-content">/,'').replace(/<\/div>$/,'');}
function richHtmlPlainText(value){if(typeof DOMParser==='undefined')return String(value||'').replace(/<[^>]*>/g,' ').trim();const doc=new DOMParser().parseFromString(String(value||''),'text/html');return (doc.body.textContent||'').replace(/\u00a0/g,' ').replace(/\s+/g,' ').trim();}
function replaceSelectionWithHtml(editor,html){restoreRichEditorSelection(editor);const before=editor.innerHTML;let inserted=false;try{document.execCommand('insertHTML',false,html);inserted=editor.innerHTML!==before;}catch(_){}if(!inserted){const sel=window.getSelection();if(sel&&sel.rangeCount&&editor.contains(sel.anchorNode)){const range=sel.getRangeAt(0);range.deleteContents();const holder=document.createElement('template');holder.innerHTML=html;const frag=holder.content;const last=frag.lastChild;range.insertNode(frag);if(last){range.setStartAfter(last);range.collapse(true);sel.removeAllRanges();sel.addRange(range);}}else editor.insertAdjacentHTML('beforeend',html);}updateRichEditorHidden(editor);editor.dispatchEvent(new Event('input',{bubbles:true}));}
function replaceSelectionWithBlockHtml(editor,html){
 restoreRichEditorSelection(editor);
 const selection=window.getSelection();
 if(!selection||!selection.rangeCount||!editor.contains(selection.anchorNode)){replaceSelectionWithHtml(editor,html);return;}
 const range=selection.getRangeAt(0);
 let node=range.commonAncestorContainer;node=node&&node.nodeType===1?node:node&&node.parentElement;
 let container=null;
 while(node&&node!==editor){
  if(node.tagName==='LI'){container=node.parentElement&&['UL','OL'].includes(node.parentElement.tagName)?node.parentElement:node;break;}
  if(['P','H1','H2','H3','H4','H5','H6','PRE','BLOCKQUOTE','TABLE'].includes(node.tagName)){container=node;break;}
  node=node.parentElement;
 }
 if(!container||!container.contains(range.startContainer)||!container.contains(range.endContainer)){replaceSelectionWithHtml(editor,html);return;}
 const beforeRange=document.createRange();beforeRange.selectNodeContents(container);beforeRange.setEnd(range.startContainer,range.startOffset);
 const afterRange=document.createRange();afterRange.selectNodeContents(container);afterRange.setStart(range.endContainer,range.endOffset);
 const beforeContent=beforeRange.cloneContents(),afterContent=afterRange.cloneContents();
 const beforeWrapper=beforeContent.childNodes.length?container.cloneNode(false):null;
 const afterWrapper=afterContent.childNodes.length?container.cloneNode(false):null;
 if(beforeWrapper)beforeWrapper.append(beforeContent);
 if(afterWrapper)afterWrapper.append(afterContent);
 const template=document.createElement('template');template.innerHTML=html;
 const insertedNodes=Array.from(template.content.childNodes);
 if(!insertedNodes.length){replaceSelectionWithHtml(editor,html);return;}
 const parent=container.parentNode;if(!parent){replaceSelectionWithHtml(editor,html);return;}
 const replacement=document.createDocumentFragment();
 if(beforeWrapper)replacement.appendChild(beforeWrapper);
 replacement.appendChild(template.content);
 if(afterWrapper)replacement.appendChild(afterWrapper);
 parent.replaceChild(replacement,container);
 const caret=document.createRange();
 if(afterWrapper){caret.setStart(afterWrapper,0);caret.collapse(true);}
 else if(insertedNodes.length){const last=insertedNodes[insertedNodes.length-1];caret.setStartAfter(last);caret.collapse(true);}
 selection.removeAllRanges();selection.addRange(caret);
 updateRichEditorHidden(editor);editor.dispatchEvent(new Event('input',{bubbles:true}));
}
function closeMediaLightbox(root=document.getElementById('rich-media-lightbox')){
 if(!root||!root.isConnected||root.classList.contains('is-closing'))return;
 root.classList.add('is-closing');root.setAttribute('aria-hidden','true');
 const reducedMotion=Boolean(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches);
 setTimeout(()=>root.remove(),reducedMotion?0:150);
}
function openMediaLightbox(src,alt='图片预览'){const previous=document.getElementById('rich-media-lightbox');if(previous)previous.remove();const root=document.createElement('div');root.id='rich-media-lightbox';root.className='rich-media-lightbox';root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-label','图片放大预览');root.innerHTML=`<button type="button" class="rich-media-lightbox-close" aria-label="关闭图片预览"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="M18 6 6 18M6 6l12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button><img src="${esc(src)}" alt="${esc(alt)}"><div class="rich-media-lightbox-caption">${esc(alt||'图片预览')} · 点击右上角关闭或按 Esc 退出</div>`;root.addEventListener('click',e=>{if(e.target.closest('.rich-media-lightbox-close'))closeMediaLightbox(root);});document.body.appendChild(root);}
function richAttachmentMime(file){
 const rawMime=String(file?.type||'').toLowerCase().split(';')[0].trim();
 const extension=String(file?.name||'').toLowerCase().match(/\.([a-z0-9]+)$/)?.[1]||'';
 // ZIP MIME differs across browsers and operating systems. Normalize aliases
 // and extension-recognized ZIP files so the saved Data URL remains allowlisted.
 const zipMimes=new Set(['application/zip','application/x-zip-compressed','application/x-zip','multipart/x-zip']);
 if(extension==='zip'||zipMimes.has(rawMime))return 'application/zip';
 return rawMime||'application/octet-stream';
}
function richAttachmentHtml(dataUrl,file){const mime=String(file?.type||'application/octet-stream').replace(/[^a-zA-Z0-9!#$&^_.+\/-]/g,'')||'application/octet-stream';const safeName=String(file?.name||'附件').replace(/[\\/:*?"<>|]/g,'_').slice(0,180)||'附件';return `<a class="rich-attachment" href="${esc(dataUrl)}" download="${esc(safeName)}" title="下载附件：${esc(safeName)}" contenteditable="false">${icon('paperclip',13)} <strong>${esc(safeName)}</strong><span>下载</span></a>`;}
function setRichUploadProgress(wrap,phase,percent,fileName,detail){
 const panel=wrap?.querySelector('[data-rich-upload-status]');if(!panel)return;
 if(wrap._richUploadHideTimer){clearTimeout(wrap._richUploadHideTimer);wrap._richUploadHideTimer=null;}
 panel.hidden=false;panel.dataset.state=phase;
 const message=panel.querySelector('[data-rich-upload-message]');const file=panel.querySelector('[data-rich-upload-file]');const value=panel.querySelector('[data-rich-upload-percent]');const track=panel.querySelector('[role="progressbar"]');const bar=panel.querySelector('[data-rich-upload-bar]');
 if(message)message.textContent=detail||({uploading:'正在上传',success:'已完成',error:'上传失败'}[phase]||'处理中');
 if(file)file.textContent=fileName||'';
 const known=Number.isFinite(percent);const shown=known?Math.max(0,Math.min(100,Math.round(percent))):null;
 if(value)value.textContent=known?shown+'%':'…';
 if(bar)bar.style.width=known?shown+'%':'32%';
 if(track){track.setAttribute('aria-valuenow',known?String(shown):'0');track.setAttribute('aria-valuetext',known?shown+'%':(detail||'正在上传'));}
 panel.classList.toggle('is-indeterminate',!known);
 wrap.querySelectorAll('[data-rich-insert]').forEach(button=>{button.disabled=phase==='uploading';});
 const form=wrap.closest('form');
 if(phase==='uploading'){
  // The modal footer is outside the form and associates its submit button with
  // the form via the `form` attribute. HTMLFormElement.elements includes both
  // in-form and externally associated controls; querySelectorAll does not.
  if(form&&!wrap._richUploadSubmitStates)wrap._richUploadSubmitStates=Array.from(form.elements||[]).filter(button=>button.matches&&button.matches('button[type=\"submit\"],input[type=\"submit\"]')).map(button=>({button,disabled:button.disabled}));
  (wrap._richUploadSubmitStates||[]).forEach(entry=>{if(entry.button.isConnected)entry.button.disabled=true;});
 }else if(wrap._richUploadSubmitStates){
  wrap._richUploadSubmitStates.forEach(entry=>{if(entry.button.isConnected)entry.button.disabled=entry.disabled;});
  wrap._richUploadSubmitStates=null;
 }
}
function hasPendingRichUpload(root=document){return Array.from(root.querySelectorAll('[data-rich-upload-status]')).some(panel=>!panel.hidden&&panel.dataset.state==='uploading');}
function finishRichUploadProgress(wrap,phase,fileName,detail){
 setRichUploadProgress(wrap,phase,100,fileName,detail);
 const panel=wrap?.querySelector('[data-rich-upload-status]');
 if(wrap&&panel)wrap._richUploadHideTimer=setTimeout(()=>{if(panel.dataset.state===phase)panel.hidden=true;wrap._richUploadHideTimer=null;},phase==='error'?5200:2400);
}
function insertRichMediaFile(input,file){
 const wrap=input.closest('.rich-editor-shell');const editor=wrap?.querySelector('[data-rich-editor]');if(!editor||!file)return;
 const kind=input.dataset.richFileInput;input.value='';
 const detectedMime=String(file.type||'').toLowerCase().split(';')[0].trim();
 const mime=kind==='image'?detectedMime:richAttachmentMime(file);
 const rasterMimes=new Set(['image/png','image/jpeg','image/gif','image/webp','image/avif','image/bmp']);
 const attachmentMimes=new Set(['application/pdf','text/plain','text/csv','text/markdown','application/json','application/zip','application/x-zip-compressed','application/x-zip','multipart/x-zip','application/gzip','application/octet-stream','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.openxmlformats-officedocument.presentationml.presentation','application/msword','application/vnd.ms-excel','application/vnd.ms-powerpoint',...rasterMimes]);
 if(kind==='image'&&!rasterMimes.has(mime)){showToast('请选择 PNG、JPEG、GIF、WebP、AVIF 或 BMP 图片；SVG 等主动内容不作为图片内嵌。');return;}
 if(kind!=='image'&&!attachmentMimes.has(mime)){showToast('该文件类型不支持内嵌。支持 PDF、文本/CSV/Markdown、JSON、ZIP、Office 文档和常见位图；HTML、SVG 与脚本文件请勿作为附件插入。');return;}
 if(Number(file.size||0)>RICH_MEDIA_MAX_FILE_BYTES){showToast(`单个附件不能超过 ${Math.round(RICH_MEDIA_MAX_FILE_BYTES/1024/1024)} MB；请压缩文件后重试。`);return;}
 const syncApi=window.EmbeddedSync;const syncStatus=syncApi&&typeof syncApi.getStatus==='function'?syncApi.getStatus():null;
 setRichUploadProgress(wrap,'uploading',0,file.name||'未命名文件',syncStatus&&syncStatus.user?'准备上传到云端':'正在读取到本机');
 const insertReference=(mediaRef,previewUrl,releasePreview,offlineCached=true)=>{
  registerRichDraftMedia(editor,mediaRef);
  if(kind!=='image'){replaceSelectionWithHtml(editor,richAttachmentHtml(mediaRef,file));rememberRichEditorSelection();finishRichUploadProgress(wrap,'success',file.name||'附件',mediaRef.startsWith('zhixing-media://')?'本机保存完成，已插入正文':'上传完成，已插入正文');showToast(mediaRef.startsWith('supabase-storage://')?(offlineCached?'附件已上传 Supabase Storage，并保留本机离线缓存；工作区仅保存稳定引用。':'附件已上传 Supabase Storage，但本机缓存未能保存，离线时无法查看。'):'附件已保存到本机 IndexedDB；登录后将自动迁移至 Supabase Storage。');return;}
  const preview=new Image();
  preview.onerror=()=>{if(releasePreview)URL.revokeObjectURL(previewUrl);replaceSelectionWithHtml(editor,richAttachmentHtml(mediaRef,file));rememberRichEditorSelection();finishRichUploadProgress(wrap,'success',file.name||'图片','图片已上传，已作为附件插入');showToast(offlineCached?'当前浏览器无法直接预览该图片格式，已将 Storage 文件作为附件插入；本机保留离线缓存。':'图片已上传云端，但本机缓存未能保存；当前浏览器无法直接预览该格式，仍可下载后用本地应用打开。');};
  preview.onload=()=>{const naturalW=preview.naturalWidth||480,naturalH=preview.naturalHeight||320;const width=Math.max(100,Math.min(640,naturalW));const height=Math.max(70,Math.round(width*naturalH/naturalW));const safeName=esc(file.name||'插入图片');const html=`<span class="rich-image-frame" contenteditable="false" style="display:inline-block;width:${width}px;height:${height}px;max-width:100%;resize:both;overflow:hidden;vertical-align:middle;box-sizing:border-box"><img src="${esc(mediaRef)}" alt="${safeName}" title="${safeName}" style="width:100%;height:100%;object-fit:contain;display:block;max-width:100%"></span>`;replaceSelectionWithHtml(editor,html);rememberRichEditorSelection();if(releasePreview)URL.revokeObjectURL(previewUrl);finishRichUploadProgress(wrap,'success',file.name||'图片','图片已上传并插入正文');showToast(mediaRef.startsWith('supabase-storage://')?(offlineCached?'图片已上传云端并保留本机离线缓存；可拖动右下角手柄调整尺寸，点击图片放大。':'图片已上传云端，但本机缓存未能保存；可拖动右下角手柄调整尺寸，点击图片放大。'):mediaRef.startsWith('zhixing-media://')?'图片已保存到本机 IndexedDB；可拖动右下角手柄调整尺寸，点击图片放大。':'图片已插入；可拖动右下角手柄调整尺寸，点击图片放大。');};
  preview.src=previewUrl;
 };
 // When signed in, upload the binary directly to the private Storage bucket. Never
 // fall back to a Base64 workspace write on a Storage failure.
 if(syncStatus&&syncStatus.user&&syncApi&&typeof syncApi.uploadMediaFile==='function'){
  input.disabled=true;
  syncApi.uploadMediaFile(file,mime,{onProgress:progress=>setRichUploadProgress(wrap,'uploading',progress,file.name||'附件','正在上传到云端')}).then(async storageRef=>{
   let offlineCached=false;
   try{const localStore=window.ZhixingMediaStore;if(localStore){await localStore.put(file,{name:file.name||'附件',mime,remoteRef:storageRef});offlineCached=true;}}
   catch(cacheError){console.warn('[ZhixingWorkspace] Cloud media uploaded, but local offline cache could not be saved.',cacheError);}
   setRichUploadProgress(wrap,'uploading',100,file.name||'附件','上传完成，正在插入正文');
   if(kind==='image'){const previewUrl=URL.createObjectURL(file);insertReference(storageRef,previewUrl,true,offlineCached);}
   else insertReference(storageRef,'',false,offlineCached);
  }).catch(error=>{finishRichUploadProgress(wrap,'error',file.name||'附件','上传失败，请检查网络或稍后重试');showToast('Supabase Storage 上传失败，附件未插入：'+String(error&&error.message||error||'请检查 Storage Bucket 与 RLS 策略。'));}).finally(()=>{input.disabled=false;});
  return;
 }
 // Offline/local-first: store the binary Blob in IndexedDB. The workspace keeps
 // only a stable zhixing-media:// reference, never a Base64 payload in localStorage.
 const mediaStore=window.ZhixingMediaStore;
 if(!mediaStore){finishRichUploadProgress(wrap,'error',file.name||'文件','本地附件存储不可用');showToast('浏览器未能加载本地附件数据库；附件未插入，原内容保持不变。');return;}
 mediaStore.put(file,{name:file.name||'附件',mime}).then(result=>{
  const reference=result.reference;
  if(kind==='image'){const previewUrl=URL.createObjectURL(file);insertReference(reference,previewUrl,true);}
  else insertReference(reference,'',false);
 }).catch(error=>{finishRichUploadProgress(wrap,'error',file.name||'文件','本地保存失败');showToast('附件无法保存到本机：'+String(error&&error.message||error));});
}
function renderRichNoteEditor(content='',config={}){
 const html=knowledgeEditorHtml(content);
 const label=config.label||'正文内容';
 const placeholder=config.placeholder||'在这里输入内容。可在任意光标位置插入图片或附件。';
 const fieldName=config.name||'content';
 const select=(name,aria,options,extra='')=>`<select class="rich-tool-select ${extra}" data-rich-select="${name}" aria-label="${aria}" title="${aria}">${options}</select>`;
 const tool=(labelText,command,svg,title=labelText)=>`<button type="button" class="rich-tool-button" data-rich-command="${command}" title="${title}" aria-label="${labelText}">${svg?icon(svg,15):''}</button>`;
 const action=(labelText,actionName,svg,title=labelText)=>`<button type="button" class="rich-tool-button" data-rich-action="${actionName}" title="${title}" aria-label="${labelText}">${icon(svg,15)}</button>`;
 return `<div class="rich-editor-shell">
  <div class="rich-editor-toolbar is-compact" role="toolbar" aria-label="正文格式工具栏">
   <div class="rich-toolbar-head"><div><strong>编辑工具</strong><small>让知识内容更清晰、更易阅读</small></div><span class="rich-toolbar-tip">先选中文字或定位光标，再使用下方工具</span></div>
   <div class="rich-toolbar-groups">
    <div class="rich-toolbar-row rich-toolbar-row-primary" role="group" aria-label="文字格式工具">
    <section class="rich-tool-group rich-tool-group-style" aria-label="字体与段落样式"><span class="rich-tool-group-label">字体与段落样式</span><div class="rich-tool-controls rich-tool-controls-selects">
     ${select('fontName','字体',`<option value="Arial" style="font-family:Arial,Helvetica,sans-serif">Arial · 无衬线</option><option value="Microsoft YaHei" style='font-family:"Microsoft YaHei","Noto Sans CJK SC",sans-serif'>微软雅黑 · 现代黑体</option><option value="SimHei" style='font-family:SimHei,"WenQuanYi Zen Hei","Noto Sans CJK JP",sans-serif'>黑体 · 粗笔画</option><option value="SimSun" style='font-family:SimSun,"Noto Serif CJK SC",serif'>宋体 · 衬线</option><option value="KaiTi" style='font-family:KaiTi,STKaiti,"AR PL KaitiM GB",cursive'>楷体 · 楷书笔形</option><option value="FangSong" style='font-family:FangSong,STFangsong,"AR PL SungtiL GB",serif'>仿宋 · 书本文风</option><option value="LiSu" style='font-family:LiSu,STLiti,"AR PL Mingti2L Big5",fantasy'>隶书 · 书法笔形</option><option value="YouYuan" style='font-family:YouYuan,STYuanti,"Noto Sans CJK HK",sans-serif'>幼圆 · 圆润字形</option><option value="Georgia" style='font-family:Georgia,"Noto Serif",serif'>Georgia · 衬线</option><option value="Consolas" style='font-family:Consolas,"Noto Sans Mono CJK SC",monospace'>Consolas · 等宽</option>`)}
     ${select('fontSize','字号',`<option value="2">小号 · 13px</option><option value="3">标准 · 16px</option><option value="4">大号 · 18px</option><option value="5">较大 · 24px</option><option value="6">特大 · 32px</option><option value="7">超大 · 48px</option>`)}
     ${select('formatBlock','段落样式',`<option value="P">正文</option><option value="H1">标题 1</option><option value="H2">标题 2</option><option value="H3">标题 3</option><option value="H4">标题 4</option><option value="BLOCKQUOTE">引用</option><option value="PRE">代码段</option>`,'rich-heading-select')}
    </div></section>
    <section class="rich-tool-group rich-tool-group-history" aria-label="编辑历史"><span class="rich-tool-group-label">编辑历史</span><div class="rich-tool-controls">${tool('撤销编辑','undo','undo')}${tool('重做编辑','redo','redo')}</div></section>
    <section class="rich-tool-group rich-tool-group-format" aria-label="文字强调"><span class="rich-tool-group-label">文字强调</span><div class="rich-tool-controls">
     <button type="button" class="rich-tool-button rich-letter-tool" data-rich-command="bold" aria-label="加粗" title="加粗（Ctrl/⌘ + B）"><strong>B</strong></button>
     <button type="button" class="rich-tool-button rich-letter-tool" data-rich-command="italic" aria-label="斜体" title="斜体（Ctrl/⌘ + I）"><em>I</em></button>
     <button type="button" class="rich-tool-button rich-letter-tool" data-rich-command="underline" aria-label="下划线" title="下划线（Ctrl/⌘ + U）"><u>U</u></button>
     <button type="button" class="rich-tool-button rich-letter-tool" data-rich-command="strikeThrough" aria-label="删除线" title="删除线"><s>S</s></button>
     <button type="button" class="rich-tool-button rich-text-symbol" data-rich-command="superscript" aria-label="上标" title="上标">x<sup>2</sup></button>
     <button type="button" class="rich-tool-button rich-text-symbol" data-rich-command="subscript" aria-label="下标" title="下标">x<sub>2</sub></button>
     ${tool('清除文字格式','removeFormat','eraser')}
    </div></section>
    <section class="rich-tool-group rich-tool-group-color" aria-label="文字颜色与高亮"><span class="rich-tool-group-label">颜色与高亮</span><div class="rich-tool-controls">
     <label class="rich-color-control" title="文字颜色"><span class="rich-color-letter">A</span><select data-rich-select="foreColor" aria-label="文字颜色"><option value="#34463a">文字颜色</option><option value="#b42318">红色</option><option value="#d97706">橙色</option><option value="#15803d">绿色</option><option value="#1d4ed8">蓝色</option><option value="#7e22ce">紫色</option><option value="#64748b">灰色</option></select></label>
     <label class="rich-color-control rich-highlight-control" title="文本高亮"><span class="rich-highlight-mark">▰</span><select data-rich-select="hiliteColor" aria-label="文本高亮"><option value="" selected>选择高亮</option><option value="#fff2a8">黄色高亮</option><option value="#d9f99d">浅绿</option><option value="#bfdbfe">浅蓝</option><option value="#fbcfe8">浅粉</option><option value="#e9d5ff">浅紫</option><option value="transparent">无底色</option></select></label>
    </div></section>
    </div>
    <div class="rich-toolbar-row rich-toolbar-row-secondary" role="group" aria-label="段落与内容插入工具">
    <section class="rich-tool-group rich-tool-group-paragraph" aria-label="段落排版"><span class="rich-tool-group-label">段落排版</span><div class="rich-tool-controls">
     ${tool('左对齐','justifyLeft','align-left')}${tool('居中对齐','justifyCenter','align-center')}${tool('右对齐','justifyRight','align-right')}${tool('两端对齐','justifyFull','align-justify')}
     ${tool('减少缩进','outdent','outdent')}${tool('增加缩进','indent','indent')}
     ${tool('项目符号列表','insertUnorderedList','list')}${tool('编号列表','insertOrderedList','listOrdered')}
    </div></section>
    <section class="rich-tool-group rich-tool-group-insert" aria-label="内容结构与链接"><span class="rich-tool-group-label">结构与链接</span><div class="rich-tool-controls">
     ${action('插入链接','link','link')}${action('插入表格','table','table')}${tool('插入分隔线','insertHorizontalRule','separator')}
    </div></section>
    <section class="rich-tool-group rich-tool-group-media" aria-label="图片与附件"><span class="rich-tool-group-label">图片与附件</span><div class="rich-tool-controls rich-tool-controls-media">
     <button type="button" class="rich-tool-button rich-tool-media-button rich-media-primary" data-rich-insert="image" title="在光标位置插入图片">${icon('image',15)}<span>插入图片</span></button>
     <button type="button" class="rich-tool-button rich-tool-media-button" data-rich-insert="file" title="在光标位置插入附件">${icon('paperclip',15)}<span>上传附件</span></button>
    </div></section>
    </div>
   </div>
  </div>
  <div class="rich-upload-progress" data-rich-upload-status hidden aria-live="polite">
   <div class="rich-upload-progress-head"><span class="rich-upload-status-mark" aria-hidden="true"></span><div class="rich-upload-progress-copy"><strong data-rich-upload-message>准备上传</strong><small data-rich-upload-file></small></div><span class="rich-upload-progress-value" data-rich-upload-percent>0%</span></div>
   <div class="rich-upload-progress-track" role="progressbar" aria-label="附件上传进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span data-rich-upload-bar></span></div>
  </div>
  <input class="rich-file-input" data-rich-file-input="image" type="file" accept="image/*" tabindex="-1" aria-hidden="true">
  <input class="rich-file-input" data-rich-file-input="file" type="file" accept="*/*" tabindex="-1" aria-hidden="true">
  <div class="rich-editor-surface" data-rich-editor contenteditable="true" role="textbox" aria-multiline="true" aria-label="${esc(label)}" data-placeholder="${esc(placeholder)}">${html}</div>
  <textarea class="rich-editor-content-hidden" name="${esc(fieldName)}" tabindex="-1" aria-hidden="true"></textarea>
  <div class="rich-editor-hint"><span><strong>编辑提示：</strong>先定位光标再插入图片或附件；拖动图片右下角可调整尺寸，查看正文时点击图片可放大。</span><span>附件二进制保存在本机 IndexedDB；登录同步后自动迁移到 Supabase Storage。单个附件最大 50 MB；超过 6 MiB 使用 Supabase TUS 分块上传。</span></div>
 </div>`;
}
function renderKnowledgeBody(content){const source=String(content||'');if(isRichKnowledgeHtml(source))return `<div class="knowledge-rich-content">${sanitizeKnowledgeHtml(source)||'<p>暂无内容。</p>'}</div>`;return renderPlainKnowledgeText(source||'暂无内容');}
function knowledgeExcerpt(text,max=180){const raw=String(text||'');let plain=raw;if(isRichKnowledgeHtml(raw)){if(typeof DOMParser!=='undefined'){const d=new DOMParser().parseFromString(sanitizeKnowledgeHtml(raw),'text/html');plain=d.body.textContent||'';}else plain=raw.replace(/<[^>]+>/g,' ');}else plain=raw.replace(/```[\s\S]*?```/g,' [代码片段] ').replace(/^#{1,4}\s+/gm,'').replace(/^\s*[-*•]\s+/gm,'').replace(/^\s*\d+[.)、]\s+/gm,'').replace(/^>\s?/gm,'');return plain.replace(/\s+/g,' ').trim().slice(0,max);}
function knowledgeCategoryName(note){return String(note&&note.category||'').trim()||'未分类';}
function renderKnowledgeNoteCard(n){return `<article class="note-card" data-note-id="${esc(n.id)}" data-action="open-note" tabindex="0" role="button" aria-label="放大查看 ${esc(n.title)}"><div class="note-label">${esc(knowledgeCategoryName(n))}</div><h3>${esc(n.title)}</h3><p>${esc(knowledgeExcerpt(n.content,210))}</p><div class="note-footer"><span>${displayDate((n.createdAt||'').slice(0,10))}</span><span class="note-card-actions"><button class="btn small" data-action="edit-note" data-id="${esc(n.id)}">${icon('note',12)} 编辑</button><button class="btn small soft" data-action="open-note" data-id="${esc(n.id)}">${icon('external',12)} 放大</button><button class="icon-btn" data-action="delete-item" data-type="note" data-id="${esc(n.id)}" aria-label="删除笔记">${icon('trash',13)}</button></span></div></article>`}
function renderKnowledge(){
 const notes=[...state.notes].sort((a,b)=>(b.createdAt||'').localeCompare(a.createdAt||''));
 const groups=new Map();
 notes.forEach(note=>{
  const category=knowledgeCategoryName(note);
  if(!groups.has(category))groups.set(category,[]);
  groups.get(category).push(note);
 });
 const categories=[...groups.keys()];
 const requestedCategory=ui.knowledgeCategory||'';
 const selected=categories.includes(requestedCategory)?requestedCategory:'';
 if(requestedCategory&&!selected)ui.knowledgeCategory='';
 const visibleCount=selected?(groups.get(selected)||[]).length:notes.length;
 const filterButtons=[
  `<button class="filter-chip ${selected===''?'active':''}" data-action="knowledge-filter" data-category="" aria-pressed="${selected===''?'true':'false'}">全部 <span>${notes.length}</span></button>`,
  ...categories.map(category=>`<button class="filter-chip ${selected===category?'active':''}" data-action="knowledge-filter" data-category="${esc(category)}" aria-pressed="${selected===category?'true':'false'}">${esc(category)} <span>${groups.get(category).length}</span></button>`)
 ].join('');
 const visibleGroups=selected?[[selected,groups.get(selected)||[]]]:[...groups.entries()];
 const groupMarkup=visibleGroups.map(([category,items])=>`<section class="knowledge-category-section"><div class="knowledge-category-heading"><div><span class="knowledge-category-kicker">KNOWLEDGE CATEGORY</span><h2>${esc(category)}</h2></div><span class="knowledge-category-count">${items.length} 张卡片</span></div><div class="knowledge-grid">${items.map(renderKnowledgeNoteCard).join('')}</div></section>`).join('');
 const content=notes.length?groupMarkup:`<div class="knowledge-empty empty"><strong>你的知识库还是空白</strong>从一次驱动调试、一段代码或一个难点解释开始。</div>`;
 return `${pageHead('我的知识库','按分类整理和筛选你的知识卡片；点击卡片可放大阅读，标题、分类和正文均可编辑。',button('＋ 写一条笔记','open-modal','primary','data-modal="note"'))}
 <section class="knowledge-browser" aria-label="知识卡片分类筛选">
  <div class="knowledge-browser-summary">
   <div><strong>按分类浏览</strong><span>选择一个分类，快速聚焦对应主题；全部视图会按分类分组展示。</span></div>
   <div class="knowledge-browser-total"><strong>${notes.length}</strong><span>张知识卡片</span></div>
  </div>
  <div class="knowledge-category-filters" role="group" aria-label="知识卡片分类">
   ${filterButtons||'<span class="knowledge-no-categories">添加卡片后，分类会显示在这里。</span>'}
  </div>
  <div class="knowledge-results-meta"><span>当前显示 <strong>${visibleCount}</strong> / ${notes.length} 张</span><span>${selected?`当前分类：${esc(selected)}`:'按分类分组 · 最新创建优先'}</span></div>
 </section>
 ${content}
 <button class="knowledge-add-card" data-action="open-modal" data-modal="note"><span class="knowledge-add-icon">${icon('plus',20)}</span><span><strong>追加你自己的内容</strong><small>加入项目复盘、面试题、代码片段或日后想继续研究的问题。</small></span><span class="knowledge-add-action">新建知识卡片 ${icon('arrow',13)}</span></button>`;
}
let usageMonitorTimer = null;
let usageMonitorBusy = false;
let usageMonitorData = null;
let usageMonitorError = '';
let usageMonitorUpdatedAt = null;
let usageMonitorForUserId = '';
let storageCleanupBusy = false;
let storageCleanupError = '';
let storageCleanupReport = null;
const USAGE_MONITOR_REFRESH_MS = 60000;
// Supabase plan quotas are expressed in decimal MB/GB; use the same byte basis.
const USAGE_DATABASE_QUOTA_BYTES = 500 * 1000 * 1000;
const USAGE_STORAGE_QUOTA_BYTES = 1000 * 1000 * 1000;

function usageFormatBytes(value) {
 const bytes=Math.max(0,Number(value)||0);
 if(bytes<1000)return `${bytes.toLocaleString('zh-CN')} B`;
 const units=['KB','MB','GB','TB'];let size=bytes/1000,index=0;
 while(size>=1000&&index<units.length-1){size/=1000;index++;}
 return `${size>=100?size.toFixed(0):size>=10?size.toFixed(1):size.toFixed(2)} ${units[index]}`;
}
function usageMeter(title,bytes,quota,description,tone='') {
 const safeBytes=Math.max(0,Number(bytes)||0),percent=quota>0?safeBytes/quota*100:0;
 const width=Math.min(100,percent),statusClass=percent>=90?'is-danger':percent>=75?'is-warning':tone;
 return `<article class="usage-metric ${statusClass}"><div class="usage-metric-top"><span>${title}</span><strong>${usageFormatBytes(safeBytes)}</strong></div><div class="usage-meter-track"><span style="width:${width.toFixed(2)}%"></span></div><div class="usage-metric-bottom"><span>参考配额 ${usageFormatBytes(quota)}</span><strong>${percent.toFixed(1)}%</strong></div><small>${description}</small></article>`;
}
function renderUsageMonitor(ss) {
 const user=ss&&ss.user;
 if(!user) return `<section class="usage-monitor" id="supabase-usage-panel"><div class="usage-monitor-head"><div><h4>Supabase 容量监控</h4><p>登录云端账号后，可查看当前项目的数据库与文件存储用量。</p></div></div><div class="usage-monitor-empty">请先登录 Supabase 账号。</div></section>`;
 const db=usageMonitorData;
 const updated=usageMonitorUpdatedAt?new Date(usageMonitorUpdatedAt).toLocaleString('zh-CN'):'尚未查询';
 const body=db?`<div class="usage-metrics-grid">${usageMeter('PostgreSQL 数据库',db.database_bytes,USAGE_DATABASE_QUOTA_BYTES,'整个项目的 PostgreSQL 数据库大小（含表、索引等）。')}${usageMeter('Supabase Storage',db.storage_bytes,USAGE_STORAGE_QUOTA_BYTES,`${Number(db.storage_file_count)||0} 个文件对象的大小合计。`)}</div><div class="usage-workspace-row"><span>个人工作区表（embedded_learning_workspaces）</span><strong>${usageFormatBytes(db.workspace_table_bytes||0)}</strong></div>`:`<div class="usage-monitor-empty">${usageMonitorBusy?'正在读取 Supabase 容量数据…':usageMonitorError?esc(usageMonitorError):'点击“立即刷新”读取用量。'}</div>`;
 return `<section class="usage-monitor" id="supabase-usage-panel"><div class="usage-monitor-head"><div><h4>Supabase 容量监控</h4><p>近实时查询 · 设置页打开时每 60 秒自动刷新</p></div><button class="btn small ${usageMonitorBusy?'soft':'primary'}" data-action="refresh-usage" ${usageMonitorBusy?'disabled':''}>${usageMonitorBusy?'查询中…':'↻ 立即刷新'}</button></div>${body}<div class="usage-monitor-foot"><span>最近查询：${esc(updated)}</span><span>参考上限：数据库 500 MB · 文件存储 1 GB</span></div>${usageMonitorError?`<p class="usage-monitor-error">本次刷新失败：${esc(usageMonitorError)}；上方保留的是上次成功查询的数据。</p>`:''}<p class="usage-monitor-note">配额按 Free Plan 参考值显示，可用容量以你的 Supabase 套餐和 Dashboard 为准。数据库大小查询为即时 SQL 估算；Supabase Dashboard 的数据库用量报表可能采用不同统计口径或刷新周期。此处显示的是容量占用，不是服务器 RAM。</p></section>`;
}
function renderStorageCleanupPanel(ss){
 const user=ss&&ss.user;
 const report=storageCleanupReport&&user&&storageCleanupReport.userId===user.id?storageCleanupReport:null;
 const ready=Boolean(user&&ss.mode==='linked');
 const queuedItems=report&&Array.isArray(report.queuedItems)?report.queuedItems:[];
 const queuedBytes=queuedItems.reduce((sum,item)=>sum+Math.max(0,Number(item.size)||0),0);
 const restorableItems=queuedItems.filter(item=>!getStorageQueueRestoreBlockedReason(item));
 const queuedList=queuedItems.length?`<div class="storage-gc-queue"><div class="storage-gc-queue-head"><div class="storage-gc-queue-head-copy"><strong>待回收附件</strong><span>${queuedItems.length} 个 · ${usageFormatBytes(queuedBytes)} · 载体仍存在即可恢复；正文未变更时回到原位置，正文已修改时追加到末尾</span></div><div class="storage-gc-queue-head-actions">${restorableItems.length?`<button class="btn soft small" type="button" data-action="restore-all-queued-storage" ${!ready||storageCleanupBusy?'disabled':''}>${storageCleanupBusy?'处理中…':`全部恢复附件（${restorableItems.length}）`}</button>`:''}<button class="btn danger small" type="button" data-action="delete-all-queued-storage-now" ${!ready||storageCleanupBusy?'disabled':''}>${storageCleanupBusy?'处理中…':`全部立即永久删除（${queuedItems.length}）`}</button></div></div>${queuedItems.slice(0,100).map(item=>{const due=Number(item.deleteAfter)||0;const dueLabel=due<=Date.now()?'已到期，等待安全复核':`预计 ${new Date(due).toLocaleString('zh-CN')} 自动删除`;const blocked=getStorageQueueRestoreBlockedReason(item);const canRestore=!blocked;return `<div class="storage-gc-item"><div class="storage-gc-item-meta"><strong title="${esc(item.path)}">${esc(item.name||item.path.split('/').pop())}</strong><span>${usageFormatBytes(item.size||0)} · ${esc(dueLabel)}${blocked?` · ${esc(blocked)}`:''}</span></div><div class="storage-gc-item-actions">${canRestore?`<button class="btn soft small" type="button" data-action="restore-queued-storage" data-path="${esc(item.path)}" ${!ready||storageCleanupBusy?'disabled':''}>恢复附件</button>`:`<span class="storage-gc-not-restorable" aria-label="不可恢复">不可恢复</span>`}<button class="btn danger small" type="button" data-action="delete-queued-storage-now" data-path="${esc(item.path)}" ${!ready||storageCleanupBusy?'disabled':''}>立即永久删除</button></div></div>`;}).join('')}${queuedItems.length>100?`<p class="usage-monitor-note">列表仅展示前 100 个附件；批量恢复按原始知识卡片分组，批量永久删除会处理当前扫描到的 ${queuedItems.length} 个队列项目。</p>`:''}</div>`:'<div class="usage-monitor-empty">当前没有等待回收的 Storage 附件。</div>';
 const summary=report?`<div class="setting-row"><div><strong>Storage 文件对象</strong><span>${report.totalObjects} 个 · ${usageFormatBytes(report.totalBytes)}</span></div><span class="pill">全部</span></div><div class="setting-row"><div><strong>仍被内容引用</strong><span>${report.referencedObjects} 个 · ${usageFormatBytes(report.referencedBytes)}</span></div><span class="pill green">保留</span></div>${report.restoredObjects?`<div class="setting-row"><div><strong>已恢复保留</strong><span>${report.restoredObjects} 个 · ${usageFormatBytes(report.restoredBytes||0)}</span></div><span class="pill green">已取消回收</span></div>`:''}<div class="setting-row"><div><strong>24 小时回收队列</strong><span>${report.queuedObjects||0} 个 · ${usageFormatBytes(report.queuedBytes||0)}</span></div><span class="pill amber">等待复核</span></div><div class="setting-row"><div><strong>未被引用（待加入队列）</strong><span>${report.orphanObjects} 个 · ${usageFormatBytes(report.orphanBytes)} </span></div><span class="pill ${report.orphanObjects?'amber':'green'}">${report.orphanObjects?'可排队':'已干净'}</span></div>`:'';
 return `<section class="setting-card storage-cleanup-panel" id="storage-cleanup-panel"><div class="cloud-sync-head"><div><div class="cloud-sync-eyebrow">STORAGE MAINTENANCE</div><h3>Supabase Storage 清理</h3><p>扫描当前账号目录，识别本机与云端工作区都不再引用的孤儿文件。仍被知识卡片、当前编辑内容或撤销队列引用的附件会被保留。</p></div></div>${!user?'<div class="usage-monitor-empty">请先登录 Supabase 账号。</div>':!ready?'<div class="usage-monitor-empty">请先完成云端同步并解决冲突，确保状态为“云端已连接”后再清理。</div>':''}${summary}<div class="sync-auth-actions"><button class="btn ${storageCleanupBusy?'soft':'primary'}" data-action="scan-storage" ${!ready||storageCleanupBusy?'disabled':''}>${storageCleanupBusy?'扫描中…':'扫描未引用文件'}</button>${report&&report.orphanObjects?`<button class="btn danger" data-action="cleanup-storage" ${!ready||storageCleanupBusy?'disabled':''}>加入 24 小时回收队列：${report.orphanObjects} 个（${usageFormatBytes(report.orphanBytes)}）</button>`:''}</div>${report?queuedList:''}${storageCleanupError?`<p class="usage-monitor-error">${esc(storageCleanupError)}</p>`:''}<p class="usage-monitor-note">附件上传上限为 50 MB；请同时在 Supabase Dashboard → Storage → Settings 将 Global file size limit 设为 50 MB，再运行 supabase/sql/storage-media.sql 设置 Bucket 上限。超过 6 MiB 的附件使用 TUS 6 MiB 分块上传。Supabase 全局限制优先于 Bucket 限制。</p><p class="usage-monitor-note">默认等待 24 小时并在到期后复核引用。也可以对单个附件或整个回收队列执行“立即永久删除”；批量删除会分批处理，系统仍会检查本机、云端、撤销记录和当前编辑器引用，但立即删除会跳过等待期，其他尚未同步的离线设备引用无法被检测。</p>${report?`<p class="usage-monitor-foot">最近扫描：${esc(new Date(report.scannedAt).toLocaleString('zh-CN'))}</p>`:''}</section>`;
}
function updateStorageCleanupDom(){
 const panel=document.getElementById('storage-cleanup-panel');
 if(!panel||ui.page!=='settings')return;
 const ss=window.EmbeddedSync?window.EmbeddedSync.getStatus():{};
 panel.outerHTML=renderStorageCleanupPanel(ss);
}
async function scanStorageForCleanup(){
 const api=window.EmbeddedSync;
 if(!api||typeof api.scanStorageCleanup!=='function'){storageCleanupError='Storage 清理功能尚未加载，请刷新页面。';updateStorageCleanupDom();return;}
 storageCleanupBusy=true;storageCleanupError='';updateStorageCleanupDom();
 try{storageCleanupReport=await api.scanStorageCleanup();}
 catch(error){storageCleanupReport=null;storageCleanupError=String(error&&error.message||error||'Storage 扫描失败。');}
 finally{storageCleanupBusy=false;updateStorageCleanupDom();}
}
async function cleanupStorageNow(){
 const api=window.EmbeddedSync;
 if(!api||typeof api.cleanupOrphanedStorage!=='function'){storageCleanupError='Storage 清理功能尚未加载，请刷新页面。';updateStorageCleanupDom();return;}
 const previous=storageCleanupReport;
 if(!previous||!previous.orphanObjects)return;
 if(!confirm(`将把当前扫描发现的 ${previous.orphanObjects} 个未被引用的 Storage 文件（约 ${usageFormatBytes(previous.orphanBytes)}）加入 24 小时回收队列。等待期结束后系统会再次检查云端和本机引用，才会永久删除。现在不会立即删除。确定继续吗？`))return;
 storageCleanupBusy=true;storageCleanupError='';updateStorageCleanupDom();
 try{
  storageCleanupReport=await api.cleanupOrphanedStorage();
  showToast(`已将 ${storageCleanupReport.scheduledObjects||0} 个文件加入 24 小时回收队列（约 ${usageFormatBytes(storageCleanupReport.scheduledBytes||0)}）；到期后会再次检查引用。`);
 }catch(error){storageCleanupError=String(error&&error.message||error||'Storage 清理失败。');}
 finally{storageCleanupBusy=false;updateStorageCleanupDom();}
}
function getStorageQueueRestoreBlockedReason(item){
 const payload=item&&item.restorePayload;
 if(!payload||payload.version!==1)return '缺少原始载体及附件内容记录，无法恢复。';
 if(payload.mode==='carrier-deleted')return '原始知识卡片已删除，已阻止恢复。';
 if(payload.mode==='blocked')return String(payload.reason||'附件缺少可恢复的原始内容，已阻止恢复。');
 if(payload.mode!=='replace-note-content'||payload.carrierType!=='note'||typeof payload.carrierId!=='string'||!payload.carrierId||typeof payload.beforeContent!=='string'||typeof payload.afterContent!=='string'||!Array.isArray(payload.removedReferences)||!payload.removedReferences.length||!Array.isArray(payload.groupPaths)||!payload.groupPaths.length)return '原始载体及附件内容记录不完整，无法恢复。';
 const note=Array.isArray(state.notes)?state.notes.find(entry=>entry.id===payload.carrierId):null;
 if(!note)return '原始知识卡片已删除，已阻止恢复。';
 // Content edits do not invalidate a queued attachment. The restore operation
 // keeps the current body and appends missing attachment fragments at its end.
 return '';
}
function isRestorableStorageQueueItem(item){return !getStorageQueueRestoreBlockedReason(item);}
function stripWorkspaceMediaElements(html,references){
 const targets=new Set(Array.isArray(references)?references:[]);
 const holder=document.createElement('div');holder.innerHTML=String(html||'');
 if(!targets.size)return sanitizeKnowledgeHtml(holder.innerHTML);
 holder.querySelectorAll('img[src],a.rich-attachment[href],img[data-storage-ref],a.rich-attachment[data-storage-ref]').forEach(node=>{
  const reference=node.getAttribute('data-local-media-ref')||node.getAttribute('data-storage-ref')||node.getAttribute('src')||node.getAttribute('href')||'';
  if(!targets.has(reference))return;
  const removeTarget=node.tagName==='IMG'?(node.closest('.rich-image-frame')||node):node;
  removeTarget.remove();
 });
 return sanitizeKnowledgeHtml(holder.innerHTML);
}
function extractWorkspaceMediaFragments(html,references){
 const targets=new Set(Array.isArray(references)?references:[]);
 if(!targets.size)return [];
 const holder=document.createElement('div');holder.innerHTML=String(html||'');
 const fragments=[];
 holder.querySelectorAll('img[src],a.rich-attachment[href],img[data-storage-ref],a.rich-attachment[data-storage-ref]').forEach(node=>{
  const reference=node.getAttribute('data-local-media-ref')||node.getAttribute('data-storage-ref')||node.getAttribute('src')||node.getAttribute('href')||'';
  if(!targets.has(reference))return;
  const element=node.tagName==='IMG'?(node.closest('.rich-image-frame')||node):node;
  const wrapper=document.createElement('div');wrapper.appendChild(element.cloneNode(true));
  const fragmentHtml=sanitizeKnowledgeHtml(wrapper.innerHTML);
  if(fragmentHtml)fragments.push({reference,html:fragmentHtml});
 });
 return fragments;
}
function appendWorkspaceMediaFragments(html,fragments,alreadyPresentReferences=[]){
 const holder=document.createElement('div');holder.innerHTML=String(html||'');
 const alreadyPresent=new Set(alreadyPresentReferences||[]);
 const missingReferences=new Set((fragments||[]).map(item=>item&&item.reference).filter(Boolean).filter(reference=>!alreadyPresent.has(reference)));
 if(!missingReferences.size)return sanitizeKnowledgeHtml(holder.innerHTML);
 (fragments||[]).forEach(item=>{
  if(!item||!missingReferences.has(item.reference)||typeof item.html!=='string')return;
  const template=document.createElement('template');template.innerHTML=sanitizeKnowledgeHtml(item.html);
  if(!template.content.childNodes.length)return;
  const paragraph=document.createElement('p');
  paragraph.appendChild(template.content.cloneNode(true));
  holder.appendChild(paragraph);
 });
 return sanitizeKnowledgeHtml(holder.innerHTML);
}
async function restoreStorageQueueGroup(item){
 const api=window.EmbeddedSync;
 if(!api||typeof api.restoreQueuedMedia!=='function')throw new Error('回收队列恢复功能尚未加载，请刷新页面。');
 const blockedReason=getStorageQueueRestoreBlockedReason(item);
 if(blockedReason)throw new Error(blockedReason+'附件仍保留在回收队列中。');
 const payload=item.restorePayload;
 const paths=Array.from(new Set(payload.groupPaths));
 if(!paths.length)throw new Error('没有可恢复的附件。');
 let restoredTitle='原知识卡片';
 let restoredObjects=0,dequeuedObjects=0,durable=true,restorePosition='original';
 // Supabase updates are capped at 100 rows. Restore one source-edit group in
 // bounded chunks while carrying the same immutable source snapshot to every
 // chunk. The first chunk restores the carrier; later chunks recognize the
 // references already present and must not replay the historical body snapshot.
 for(let offset=0;offset<paths.length;offset+=100){
  const batch=paths.slice(offset,offset+100);
  const result=await api.restoreQueuedMedia(batch,async context=>{
   // First settle any earlier local changes and receive newer remote state while
   // the durable queue rows are claimed as "restoring" (GC cannot delete them).
   await api.syncNow();
   const syncStatus=api.getStatus();
   if(!syncStatus||syncStatus.mode!=='linked'||syncStatus.hasLocalChanges)throw new Error('云端工作区尚未同步完成或存在冲突，已阻止恢复。请先处理同步状态后重试。');
   const rows=Array.isArray(context&&context.items)?context.items:[];
   const storedPayload=rows.map(row=>row.restorePayload).find(value=>value&&value.version===1)||payload;
   if(storedPayload.carrierType!=='note'||storedPayload.mode!=='replace-note-content'||storedPayload.carrierId!==payload.carrierId)throw new Error('云端回收记录的原始载体信息不一致，已阻止恢复。');
   const note=Array.isArray(state.notes)?state.notes.find(entry=>entry.id===storedPayload.carrierId):null;
   if(!note)throw new Error('原始知识卡片已经删除，已阻止恢复；附件仍保留在回收队列中。');
   restoredTitle=note.title||'未命名知识卡片';
   const beforeContent=String(storedPayload.beforeContent||'');
   const afterContent=String(storedPayload.afterContent||'');
   const removedReferences=Array.isArray(storedPayload.removedReferences)?storedPayload.removedReferences:[];
   if(!removedReferences.length||removedReferences.some(reference=>typeof reference!=='string'||!beforeContent.includes(reference)))throw new Error('原始附件内容快照不完整，已阻止恢复；回收队列保持不变。');
   // V21.0.11 queue rows only carried the full pre-removal HTML snapshot.
   // Derive fragments from it for backward compatibility; V21.0.12 also stores
   // compact, sanitized fragments explicitly for future recovery operations.
   const restoreFragments=Array.isArray(storedPayload.restoreFragments)&&storedPayload.restoreFragments.length
    ?storedPayload.restoreFragments:extractWorkspaceMediaFragments(beforeContent,removedReferences);
   const fragmentReferences=new Set(restoreFragments.map(fragment=>fragment&&fragment.reference).filter(Boolean));
   if(removedReferences.some(reference=>!fragmentReferences.has(reference)))throw new Error('原始附件的 HTML 片段缺失或不完整，已阻止恢复；回收队列保持不变。');
   const currentContent=String(note.content||'');
   const currentReferences=collectAllWorkspaceMediaReferences(currentContent);
   const currentUpdatedAt=String(note.updatedAt||'');
   const snapshotUpdatedAt=typeof storedPayload.afterUpdatedAt==='string'?storedPayload.afterUpdatedAt:'';
   const allAttachmentsAlreadyPresent=removedReferences.every(reference=>currentReferences.has(reference));
   let nextContent=currentContent;
   let chunkRestorePosition='already-present';
   if(allAttachmentsAlreadyPresent){
    // A prior chunk or another safe restore may already have reinserted these
    // references. Never replay the historical body snapshot in that case.
    chunkRestorePosition='already-present';
   }else if(snapshotUpdatedAt&&currentContent===afterContent&&currentUpdatedAt===snapshotUpdatedAt){
    // Reinsert the original body only when both the body and the carrier edit
    // timestamp still match the exact post-removal snapshot. Comparing HTML
    // alone is insufficient: title/category and other card edits also advance
    // updatedAt and must invalidate wholesale snapshot replacement.
    nextContent=beforeContent;
    chunkRestorePosition='original';
   }else{
    // Legacy queue entries do not contain afterUpdatedAt. Treat them as
    // potentially edited and merge only the missing media fragments into the
    // current body. This intentionally favours data preservation over exact
    // historical placement when the edit revision cannot be proven unchanged.
    nextContent=appendWorkspaceMediaFragments(currentContent,restoreFragments,currentReferences);
    chunkRestorePosition='end';
   }
   if(nextContent!==currentContent){
    const previousUpdatedAt=note.updatedAt;
    note.content=nextContent;
    note.updatedAt=new Date().toISOString();
    if(!save()){
     note.content=currentContent;
     if(previousUpdatedAt===undefined)delete note.updatedAt;else note.updatedAt=previousUpdatedAt;
     throw new Error('原始知识卡片恢复内容未能保存到本机，已阻止取消回收。');
    }
    try{
     await api.syncNow();
     const afterSync=api.getStatus();
     if(!afterSync||afterSync.mode!=='linked'||afterSync.hasLocalChanges)throw new Error('原始知识卡片已保存到本机，但云端尚未确认同步。');
    }catch(error){
     note.content=currentContent;
     if(previousUpdatedAt===undefined)delete note.updatedAt;else note.updatedAt=previousUpdatedAt;
     save();
     throw error;
    }
   }
   context.restorePosition=chunkRestorePosition;
   return {restorePosition:chunkRestorePosition};
  },{restoreGroupId:item.restoreGroupId,restorePayload:payload});
  restoredObjects+=Math.max(0,Number(result&&result.restoredObjects)||0);
  dequeuedObjects+=Math.max(0,Number(result&&result.dequeuedObjects)||0);
  if(result&&result.restorePosition==='end')restorePosition='end';
  durable=durable&&result.durable!==false;
 }
 renderApp();
 return { restoredObjects, dequeuedObjects, durable, restoredTitle, restorePosition };
}
async function restoreQueuedStorage(path){
 const api=window.EmbeddedSync;
 const report=storageCleanupReport;
 const item=report&&Array.isArray(report.queuedItems)?report.queuedItems.find(entry=>entry.path===path):null;
 if(!item){storageCleanupError='这个附件已不在当前回收队列中，请重新扫描。';updateStorageCleanupDom();return;}
 if(!isRestorableStorageQueueItem(item)){
  const payload=item.restorePayload;
  storageCleanupError=payload&&payload.mode==='carrier-deleted'?'原始知识卡片已经删除，已阻止恢复；附件仍保留在回收队列中。':payload&&payload.reason||'该附件没有可验证的原始载体和插入位置，无法恢复。';
  updateStorageCleanupDom();return;
 }
 storageCleanupBusy=true;storageCleanupError='';updateStorageCleanupDom();
 try{
  const result=await restoreStorageQueueGroup(item);
  storageCleanupReport=await api.scanStorageCleanup();
  showToast(result.restorePosition==='end'?`原知识卡片已有修改，已保留现有正文并将附件追加到末尾；已取消 ${result.dequeuedObjects||0} 个附件的自动回收。`:`已将附件恢复到知识卡片「${result.restoredTitle}」的原始位置，并取消 ${result.dequeuedObjects||0} 个附件的自动回收。`);
 }catch(error){storageCleanupError=String(error&&error.message||error||'恢复附件失败。');}
 finally{storageCleanupBusy=false;updateStorageCleanupDom();}
}
async function restoreAllQueuedStorage(){
 const api=window.EmbeddedSync;
 if(!api||typeof api.restoreQueuedMedia!=='function'){storageCleanupError='回收队列恢复功能尚未加载，请刷新页面。';updateStorageCleanupDom();return;}
 const items=storageCleanupReport&&Array.isArray(storageCleanupReport.queuedItems)?storageCleanupReport.queuedItems:[];
 const groups=new Map();
 items.filter(isRestorableStorageQueueItem).forEach(item=>{
  const key=item.restoreGroupId||item.restorePayload.carrierId;
  if(!groups.has(key))groups.set(key,item);
 });
 if(!groups.size){storageCleanupError='当前回收队列没有可恢复的附件。';updateStorageCleanupDom();return;}
 const total=Array.from(groups.values()).reduce((sum,item)=>sum+new Set(item.restorePayload.groupPaths).size,0);
 if(!confirm(`确定恢复 ${groups.size} 组、共 ${total} 个附件吗？\n\n系统会先同步当前知识卡片，再恢复附件引用并取消自动回收。原始载体已删除的项目会被阻止；正文已修改的附件会追加到末尾，不覆盖现有内容。`))return;
 storageCleanupBusy=true;storageCleanupError='';updateStorageCleanupDom();
 let restoredObjects=0,restoredGroups=0,blockedGroups=0;const failures=[];
 try{
  for(const item of groups.values()){
   try{
    const result=await restoreStorageQueueGroup(item);
    restoredObjects+=Math.max(0,Number(result.restoredObjects)||0);
    restoredGroups++;
   }catch(error){blockedGroups++;failures.push(String(error&&error.message||error));}
  }
  storageCleanupReport=await api.scanStorageCleanup();
  if(failures.length)storageCleanupError=`已恢复 ${restoredGroups} 组、${restoredObjects} 个附件；另有 ${blockedGroups} 组被保护性阻止：${failures.slice(0,3).join('；')}`;
  else showToast(`回收队列恢复完成：已恢复 ${restoredGroups} 组、${restoredObjects} 个附件；正文未变更的恢复到原位置，已修改的载体追加到末尾。`);
 }catch(error){storageCleanupError=String(error&&error.message||error||'批量恢复失败。');}
 finally{storageCleanupBusy=false;updateStorageCleanupDom();}
}

async function deleteQueuedStorageImmediately(path){
 const api=window.EmbeddedSync;
 if(!api||typeof api.deleteQueuedMediaImmediately!=='function'){storageCleanupError='立即删除功能尚未加载，请刷新页面。';updateStorageCleanupDom();return;}
 const report=storageCleanupReport;
 const item=report&&Array.isArray(report.queuedItems)?report.queuedItems.find(entry=>entry.path===path):null;
 if(!item){storageCleanupError='这个附件已不在当前回收队列中，请重新扫描。';updateStorageCleanupDom();return;}
 const name=item.name||String(path).split('/').pop();
 const warning=`确定立即永久删除附件“${name}”（${usageFormatBytes(item.size||0)}）吗？\n\n此操作会跳过 24 小时等待期，删除后无法从 Supabase Storage 恢复。系统会再次检查当前本机、云端工作区、撤销记录和打开的编辑器；如果仍被引用，将拒绝删除。\n\n注意：其他尚未同步的离线设备引用无法被检测。建议仅对确认不再需要的附件使用立即删除。`;
 if(!confirm(warning))return;
 storageCleanupBusy=true;storageCleanupError='';updateStorageCleanupDom();
 try{
  const result=await api.deleteQueuedMediaImmediately([path]);
  storageCleanupReport=await api.scanStorageCleanup();
  if(result.protectedObjects)showToast('安全检查发现附件仍被引用，未删除；已将其从回收队列移除。');
  else showToast(`已立即永久删除附件：${result.deletedObjects||0} 个，释放 ${usageFormatBytes(result.deletedBytes||0)}。`);
 }catch(error){storageCleanupError=String(error&&error.message||error||'立即删除失败。');}
 finally{storageCleanupBusy=false;updateStorageCleanupDom();}
}
async function deleteAllQueuedStorageImmediately(){
 const api=window.EmbeddedSync;
 if(!api||typeof api.deleteQueuedMediaImmediately!=='function'){storageCleanupError='立即删除功能尚未加载，请刷新页面。';updateStorageCleanupDom();return;}
 const items=storageCleanupReport&&Array.isArray(storageCleanupReport.queuedItems)?storageCleanupReport.queuedItems:[];
 const paths=Array.from(new Set(items.map(item=>item&&item.path).filter(path=>typeof path==='string'&&path)));
 if(!paths.length){storageCleanupError='当前回收队列为空，请重新扫描。';updateStorageCleanupDom();return;}
 const totalBytes=items.reduce((sum,item)=>sum+Math.max(0,Number(item&&item.size)||0),0);
 const warning=`确定立即永久删除回收队列中的全部 ${paths.length} 个附件（约 ${usageFormatBytes(totalBytes)}）吗？\n\n系统将每次处理最多 100 个，并对每批附件重新检查账号归属、本机与云端工作区、撤销记录和当前编辑器引用。仍被引用的文件会被保护，不会删除。\n\n此操作会跳过 24 小时等待期，已删除的 Storage 对象无法恢复。其他尚未同步的离线设备引用无法被检测；请确认队列中所有附件都可以永久删除。`;
 if(!confirm(warning))return;
 storageCleanupBusy=true;storageCleanupError='';updateStorageCleanupDom();
 let deletedObjects=0,deletedBytes=0,protectedObjects=0,processed=0,failure=null;
 try{
  for(let offset=0;offset<paths.length;offset+=100){
   const batch=paths.slice(offset,offset+100);
   const result=await api.deleteQueuedMediaImmediately(batch);
   deletedObjects+=Math.max(0,Number(result&&result.deletedObjects)||0);
   deletedBytes+=Math.max(0,Number(result&&result.deletedBytes)||0);
   protectedObjects+=Math.max(0,Number(result&&result.protectedObjects)||0);
   processed+=batch.length;
  }
 }catch(error){failure=String(error&&error.message||error||'批量立即删除失败。');}
 try{storageCleanupReport=await api.scanStorageCleanup();}
 catch(error){if(!failure)failure='重新扫描剩余附件失败：'+String(error&&error.message||error||'未知错误');}
 if(failure){storageCleanupError=`批量操作已处理 ${processed}/${paths.length} 个队列项目；已永久删除 ${deletedObjects} 个，保护 ${protectedObjects} 个，释放 ${usageFormatBytes(deletedBytes)}。${failure} 请重新扫描后继续。`;}
 else if(protectedObjects){showToast(`批量处理完成：永久删除 ${deletedObjects} 个，保护 ${protectedObjects} 个仍被引用的附件，释放 ${usageFormatBytes(deletedBytes)}。`);}
 else{showToast(`已全部立即永久删除：${deletedObjects} 个附件，释放 ${usageFormatBytes(deletedBytes)}。`);}
 storageCleanupBusy=false;updateStorageCleanupDom();
}

function updateUsageMonitorDom() {
 const panel=document.getElementById('supabase-usage-panel');
 if(!panel||ui.page!=='settings')return;
 const ss=window.EmbeddedSync?window.EmbeddedSync.getStatus():{};
 panel.outerHTML=renderUsageMonitor(ss);
}
async function refreshSupabaseUsage(silent=false) {
 if(usageMonitorBusy)return;
 const api=window.EmbeddedSync;
 if(!api||typeof api.getProjectUsage!=='function'){
  usageMonitorError='云同步模块尚未准备好，请刷新页面后重试。';
  if(!silent)updateUsageMonitorDom();
  return;
 }
 const current=api.getStatus();
 if(!current.user){usageMonitorError='请先登录 Supabase 账号。';updateUsageMonitorDom();return;}
 usageMonitorBusy=true;usageMonitorError='';updateUsageMonitorDom();
 try{
  usageMonitorData=await api.getProjectUsage();
  usageMonitorUpdatedAt=usageMonitorData.measured_at||new Date().toISOString();
 }catch(err){
  usageMonitorError=String(err&&err.message||err||'容量查询失败。');
 }finally{
  usageMonitorBusy=false;
  updateUsageMonitorDom();
 }
}
function startUsageMonitor() {
 const userId=window.EmbeddedSync?.getStatus()?.user?.id||'';
 if(usageMonitorTimer&&userId===usageMonitorForUserId)return;
 if(usageMonitorTimer)clearInterval(usageMonitorTimer);
 usageMonitorTimer=null;
 if(userId!==usageMonitorForUserId){usageMonitorData=null;usageMonitorError='';usageMonitorUpdatedAt=null;}
 usageMonitorForUserId=userId;
 if(userId){
  refreshSupabaseUsage(true);
  usageMonitorTimer=setInterval(()=>{if(ui.page==='settings'&&window.EmbeddedSync?.getStatus()?.user?.id)refreshSupabaseUsage(true);},USAGE_MONITOR_REFRESH_MS);
 }
}
function stopUsageMonitor() {
 if(usageMonitorTimer){clearInterval(usageMonitorTimer);usageMonitorTimer=null;}
 usageMonitorForUserId='';
}

function renderSettings(){
 const sync=window.EmbeddedSync;const ss=sync?sync.getStatus():{configured:false,sdkReady:false,user:null,mode:'unconfigured',message:'同步模块正在加载…',error:''};
 const cfg=sync?sync.getConfig():(window.EMBEDDED_LEARNING_SUPABASE_CONFIG||{url:'',publishableKey:''});
 const labels={unconfigured:'未配置','signed-out':'未登录',loading:'检查中',syncing:'同步中',linked:'云端已连接','needs-upload':'等待首次迁移','needs-restore':'等待恢复',conflict:'需要处理冲突',offline:'暂时离线',error:'连接异常','password-recovery':'设置新密码'};
 const stateTone=ss.mode==='linked'?'green':(['conflict','error','offline'].includes(ss.mode)?'rose':'amber');let cloudActions='';
 if(!ss.sdkReady)cloudActions=`<div class="sync-action-block"><p>Supabase 客户端脚本没有成功加载。知行台的本地功能仍然可用；请检查网络/CDN 访问后刷新页面。</p></div>`;
 else if(ss.mode==='password-recovery')cloudActions=`<form data-form="cloud-password-update" class="sync-auth-form"><p class="sync-help">已通过邮箱重置链接验证身份。请设置一个新密码。</p><div class="field-row"><div class="field"><label for="sync-new-password">新密码（至少 8 位）</label><input id="sync-new-password" name="password" type="password" autocomplete="new-password" minlength="8" required placeholder="输入新密码" /></div><div class="field"><label for="sync-confirm-password">确认新密码</label><input id="sync-confirm-password" name="confirmPassword" type="password" autocomplete="new-password" minlength="8" required placeholder="再次输入新密码" /></div></div><div class="sync-auth-actions"><button class="btn primary" type="submit">${icon('check',14)} 更新密码</button></div></form>`;
 else if(ss.user){
  if(ss.mode==='needs-upload')cloudActions=`<div class="sync-action-block"><p>云端尚无该账号的数据。这是首次迁移入口，不会自动覆盖云端内容。</p><button class="btn primary" data-action="sync-upload-local">${icon('upload',15)} 将此设备的数据迁移到云端</button><button class="btn" data-action="export-data">先导出本机备份</button></div>`;
  else if(ss.mode==='needs-restore')cloudActions=`<div class="sync-action-block"><p>检测到该账号已有云端工作区。新设备建议优先恢复云端数据。</p><button class="btn primary" data-action="sync-restore-cloud">${icon('download',15)} 从云端恢复到此设备</button><button class="btn danger" data-action="sync-force-upload">${icon('upload',15)} 用此设备数据覆盖云端</button></div>`;
  else if(ss.mode==='conflict')cloudActions=`<div class="sync-action-block conflict-block"><strong>检测到并发修改</strong><p>自动上传已暂停。请选择要保留的版本。</p><button class="btn primary" data-action="sync-conflict-remote">${icon('download',15)} 采用云端版本（覆盖本机）</button><button class="btn danger" data-action="sync-conflict-local">${icon('upload',15)} 采用本机版本（覆盖云端）</button></div>`;
  else cloudActions=`<div class="sync-action-block"><button class="btn primary" data-action="sync-now">${icon('radio',15)} 立即检查 / 同步</button>${ss.mode==='error'||ss.mode==='offline'?'<button class="btn" data-action="sync-reconnect">重新连接</button>':''}</div>`;
  cloudActions+=`<div class="sync-account-row"><div><span class="sync-account-label">当前账号</span><strong>${esc(ss.user.email||'已登录账号')}</strong><small>用户 ID：${esc(ss.user.id)}</small></div><button class="btn" data-action="sync-sign-out">退出登录</button></div>`;
 }else if(ss.configured)cloudActions=`<form class="sync-auth-form" data-form="cloud-auth"><div class="field-row"><div class="field"><label for="sync-email">邮箱地址</label><input id="sync-email" name="email" type="email" autocomplete="username" required placeholder="you@example.com" /></div><div class="field"><label for="sync-password">密码（至少 8 位）</label><input id="sync-password" name="password" type="password" autocomplete="current-password" minlength="8" required placeholder="输入账号密码" /></div></div><div class="sync-auth-actions"><button class="btn primary" type="submit" name="intent" value="signin">${icon('check',14)} 登录并同步</button><button class="btn" type="submit" name="intent" value="signup">创建账号</button><button class="btn soft" type="button" data-action="sync-reset-password">忘记密码</button></div></form><p class="sync-help">若新账号启用了邮箱验证，请先完成邮件验证，再返回这里登录。</p>`;
 else cloudActions=`<div class="sync-action-block"><p>填写 Supabase 项目的 Project URL 和 publishable key（旧版 anon key 也可以），然后注册或登录。新项目需先初始化工作区数据表与 RLS 安全策略。</p><ol class="sync-steps"><li>从 Project Connect / API Keys 页面复制 URL 和 publishable key。</li><li>配置 Authentication 允许的站点地址与登录方式。</li><li>保存连接配置后，创建账号或登录。</li></ol></div>`;
 return `${pageHead('设置与数据','管理个人偏好、跨设备云同步与工作区数据。')}<div class="settings-grid"><section class="setting-card"><h3>个人偏好</h3><p>自定义显示称呼，让工作、学习与生活空间更贴合你的使用习惯。</p><form id="settings-form" data-form="settings"><div class="field"><label for="profile-name">显示称呼</label><input id="profile-name" name="profileName" maxlength="30" value="${esc(state.profileName||'朋友')}" placeholder="例如：小林" /></div><button class="btn primary" type="submit">保存偏好</button></form><div class="setting-row"><div><strong>当前本机数据</strong><span>日常记录、知识卡片与资源收藏</span></div><span class="pill">${state.records.length+state.notes.length+state.resources.length} 项</span></div><div class="setting-row"><div><strong>领域记录</strong><span>工作、学习与生活统一记录</span></div><span class="pill">3 个领域</span></div></section>
 <section class="setting-card"><h3>数据备份与迁移</h3><p>JSON 备份保存工作区索引；完整 ZIP 备份额外包含图片和附件二进制，适合跨设备、跨 Supabase 项目迁移。</p><div class="setting-actions"><button class="btn" data-action="export-data">${icon('download',15)} 导出工作区 JSON</button><button class="btn primary" data-action="export-full-backup">${icon('download',15)} 导出完整 ZIP 备份</button><label class="btn" for="import-file" style="cursor:pointer">${icon('upload',15)} 导入 JSON / ZIP</label><input id="import-file" type="file" accept="application/json,.json,.zip,application/zip" style="display:none" /></div><div class="notice"><strong>数据保护：</strong>导入会替换当前本机工作区；完整 ZIP 会先校验清单、路径、CRC 和附件大小，再写入 IndexedDB。完整备份上限 512 MiB；JSON 不包含附件二进制。新附件单文件上限 50 MB（适配 Supabase Free 套餐最高限制）；超过 6 MiB 自动使用 TUS 分块上传。既有更大附件仍保留在原位置；若需重新上传，须确认套餐并同步提高 Supabase 全局/桶限制及应用上限。云端与本机同时修改时，系统会暂停自动上传并让你选择版本。</div><div class="setting-row" style="margin-top:12px"><div><strong>恢复初始数据</strong><span>清除此浏览器的记录、知识卡片与资源收藏</span></div><button class="btn danger small" data-action="reset-data">重置</button></div></section></div>
 <section class="setting-card cloud-sync-card"><div class="cloud-sync-head"><div><div class="cloud-sync-eyebrow">CLOUD WORKSPACE</div><h3>跨设备云同步</h3><p>在电脑、手机和平板登录同一账号，自动同步日常记录、知识卡片、资源收藏和个人偏好。</p></div><span class="pill ${stateTone}">${esc(labels[ss.mode]||'同步状态')}</span></div><div class="sync-status-panel"><span class="sync-status-dot ${ss.mode==='linked'?'is-online':ss.mode==='conflict'?'is-conflict':''}"></span><div><strong>${esc(ss.message||'等待同步状态')}</strong>${ss.updatedAt?`<small>云端最近更新：${esc(new Date(ss.updatedAt).toLocaleString('zh-CN'))} · 版本 ${Number(ss.revision)||1}</small>`:''}${ss.error?`<small class="sync-error-text">${esc(ss.error)}</small>`:''}</div></div>${cloudActions}${renderUsageMonitor(ss)}${renderStorageCleanupPanel(ss)}<details class="sync-config-details" ${ss.configured?'':'open'}><summary>Supabase 连接配置</summary><form data-form="cloud-config" class="sync-config-form"><div class="field"><label for="sync-project-url">Project URL</label><input id="sync-project-url" name="url" type="url" required value="${esc(cfg.url||'')}" placeholder="https://your-project.supabase.co" autocomplete="url" /></div><div class="field"><label for="sync-publishable-key">Publishable key / anon key</label><input id="sync-publishable-key" name="publishableKey" type="text" required value="${esc(cfg.publishableKey||'')}" placeholder="sb_publishable_… 或旧版 eyJ… anon key" autocomplete="off" /></div><p class="sync-help">只能使用公开的 publishable/anon key。不要填写 secret 或 service_role 密钥。</p><div class="sync-auth-actions"><button class="btn primary" type="submit">${icon('check',14)} 保存并连接</button><button class="btn" type="button" data-action="sync-reconnect">重新初始化连接</button></div></form></details></section>
 <section class="setting-card" style="margin-top:17px"><h3>发布说明 · V21.0.15</h3><p class="sub">当前运行版本：<strong>V21.0.15</strong>（修复电脑端与手机端之间的附件恢复共享；本机附件先保护再上传，云端队列快照按最新删除事件更新）</p><p>知行台继续采用无构建步骤的 HTML/CSS/JavaScript 页面；媒体二进制统一缓存在本机 IndexedDB，已登录时同步上传 Supabase Storage，完整 ZIP 备份包含媒体二进制。</p><div class="task-list"><div class="task-row"><div class="step-index">01</div><div class="task-copy"><strong>上传网站文件</strong><div class="sub">上传 index.html、styles.css、workspace-schema.js、media-store.js、backup-archive.js、app.js、sync-client.js、sync-config.js 和 .nojekyll；若此前尚未应用 Storage 回收队列迁移，请先运行 storage-media.sql；已完成 V21.0.9/V21.0.11 回收队列升级的项目无需重复执行。无需重建工作区表或重跑 workspace-schema.sql。</div></div></div><div class="task-row"><div class="step-index">02</div><div class="task-copy"><strong>配置 Supabase 认证</strong><div class="sub">允许 GitHub Pages 的实际站点地址，按需配置邮箱验证与回调地址。</div></div></div><div class="task-row"><div class="step-index">03</div><div class="task-copy"><strong>首次迁移并测试多设备</strong><div class="sub">首次正常启动自动迁移旧 Data URL 附件到 IndexedDB；首次登录后将本机媒体迁移至 Supabase；登录状态下删除本机附件会先上传到私有 Storage，再写入跨设备恢复队列；离线删除会在原设备重新登录后补传。其他设备需更新至当前版本并登录同一账号。</div></div></div></div><p style="margin-top:15px"><a href="https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site" target="_blank" rel="noopener noreferrer" style="font-size:11px;color:var(--green);font-weight:700">查看 GitHub Pages 官方指南 ${icon('external',12)}</a></p></section>`;
}
function renderSearch(){
 const q=ui.query.trim().toLowerCase();const found=[];
 if(q){state.notes.forEach(n=>{if((n.title||'').concat(n.content||'',n.category||'').toLowerCase().includes(q))found.push({type:'note',id:n.id,title:n.title,desc:`知识库 · ${richHtmlPlainText(n.content||'')}`});});
  state.resources.forEach(r=>{if((r.title||'').concat(r.desc||'',r.category||'',r.url||'').toLowerCase().includes(q))found.push({type:'resource',id:r.id,title:r.title,desc:`${r.category||'资源'} · ${r.desc||r.url||''}`});});
  state.records.forEach(r=>{if((r.title||'').concat(r.content||'',r.next||'',r.category||'',r.domain||'').toLowerCase().includes(q))found.push({type:'record',id:r.id,title:r.title,desc:`${r.domain||'学习'} · ${r.content||'没有补充内容'}`});});
 }
 return `${pageHead('搜索结果',q?`关键词：“${esc(ui.query)}” · 找到 ${found.length} 项相关内容。`:'跨日常记录、知识卡片和资源收藏检索。')}<form id="search-page-form" class="inline-search" style="width:min(520px,100%);margin-bottom:19px">${icon('search',16)}<input name="q" value="${esc(ui.query)}" placeholder="例如：项目复盘、时间管理、代码片段…" /><button class="btn small" type="submit">搜索</button></form><div class="search-results">${found.slice(0,80).map(f=>`<button class="search-result" data-action="search-open" data-type="${esc(f.type)}" data-id="${esc(f.id)}"><span class="sr-icon">${icon(f.type==='note'?'library':f.type==='resource'?'link':'note',19)}</span><span style="min-width:0"><strong>${esc(f.title)}</strong><small>${esc(f.desc).slice(0,180)}</small></span><span style="margin-left:auto;color:#9ba69d">${icon('chevron',16)}</span></button>`).join('')||`<div class="empty"><strong>${q?'没有找到匹配内容':'开始搜索工作区'}</strong>${q?'试试更短的关键词，或检查记录、卡片和资源中的其他词语。':'搜索会覆盖日常记录、知识卡片和资源收藏。'}</div>`}</div>`;
}
function renderRecordModal(){
 const r=state.records.find(x=>x.id===ui.recordId);if(!r){ui.modal=null;return '';}
 if(ui.recordModalMode==='edit')return `<div class="modal-backdrop"><section class="modal record-modal" role="dialog" aria-modal="true" aria-label="编辑日常记录"><div class="modal-head"><div><h2>编辑记录</h2><p>调整领域、日期、投入时间与记录内容。</p></div><button class="modal-close" data-action="close-modal" aria-label="关闭">${icon('close',16)}</button></div><form class="record-edit-form" data-form="record-edit" data-id="${esc(r.id)}"><div class="field"><label>记录标题 *</label><input name="title" required maxlength="120" value="${esc(r.title||'')}" placeholder="这次推进了什么？" /></div><div class="field-row"><div class="field"><label>所属领域</label><select name="domain">${['工作','学习','生活'].map(d=>`<option ${((r.domain||'学习')===d)?'selected':''}>${d}</option>`).join('')}</select></div><div class="field"><label>日期</label><input type="date" name="date" value="${esc(r.date||todayStr())}" required /></div></div><div class="field-row"><div class="field"><label>用时（分钟，可选）</label><input type="number" name="minutes" min="0" max="1440" value="${Math.max(0,Math.min(1440,Number(r.minutes)||0))}" /></div><div class="field"><label>分类 / 标签</label><input name="category" maxlength="60" value="${esc(r.category||'')}" placeholder="如：项目推进 / 会议沟通" /></div></div><div class="field"><label>记录内容</label><textarea name="content" placeholder="记下进展、收获、感受或遇到的问题。">${esc(r.content||'')}</textarea></div><div class="field"><label>下一步 / 待办</label><textarea name="next" placeholder="下一步准备做什么？">${esc(r.next||'')}</textarea></div><div class="modal-actions"><button type="button" class="btn" data-action="cancel-record-edit">取消</button><button class="btn primary" type="submit">${icon('check',15)} 保存修改</button></div></form></section></div>`;
 const d=stampDate(r.date);return `<div class="modal-backdrop"><section class="modal record-modal" role="dialog" aria-modal="true" aria-label="日常记录详情"><div class="modal-head"><div><h2>记录详情</h2><p>回看这条记录的背景、进展与下一步。</p></div><button class="modal-close" data-action="close-modal" aria-label="关闭">${icon('close',16)}</button></div><div class="record-detail-top"><div class="record-detail-date"><strong>${d.day}</strong><span>${d.month}</span></div><div class="record-detail-heading"><h3>${esc(r.title||'未命名记录')}</h3><p>记录日期：${esc(r.date||'未填写日期')}</p></div></div><div class="record-detail-meta"><span>${icon(r.domain==='工作'?'briefcase':r.domain==='生活'?'sun':'book',14)} ${esc(r.domain||'学习')}</span>${r.category?`<span>${esc(r.category)}</span>`:''}${Number(r.minutes)>0?`<span>${icon('clock',14)} ${Number(r.minutes)} 分钟</span>`:''}<span>${icon('calendar',14)} ${esc(displayDate(r.date,{year:'numeric',month:'long',day:'numeric',weekday:'long'}))}</span>${r.updatedAt?`<span>${icon('checkcircle',14)} 已编辑</span>`:''}</div><section class="record-detail-section"><h3>记录内容</h3><div class="record-detail-text ${r.content?'':'record-detail-empty'}">${esc(r.content||'尚未补充内容。')}</div></section><section class="record-detail-section"><h3>下一步 / 待办</h3><div class="record-detail-text ${r.next?'':'record-detail-empty'}">${esc(r.next||'尚未设置下一步。')}</div></section><div class="record-detail-actions"><div class="record-detail-actions-left"><button class="btn danger" data-action="delete-item" data-type="record" data-id="${esc(r.id)}">${icon('trash',14)} 删除记录</button></div><div class="record-detail-actions-right"><button class="btn" data-action="close-modal">关闭</button><button class="btn primary" data-action="edit-record">${icon('note',15)} 编辑记录</button></div></div></section></div>`;
}
function renderResourceDetailModal(){
 const resource=state.resources.find(item=>item.id===ui.resourceId);
 if(!resource){ui.modal=null;ui.resourceId=null;ui.resourceMode='view';return '';}
 const categories=['官方文档','工作工具','资料与教程','自定义'];
 // Preserve an existing legacy/custom category when editing so the current value is never silently lost.
 if(resource.category&&!categories.includes(resource.category))categories.unshift(resource.category);
 if(ui.resourceMode==='edit')return `<div class="modal-backdrop"><section class="modal resource-detail-modal" role="dialog" aria-modal="true" aria-label="编辑收藏资源"><div class="modal-head"><div><span class="eyebrow">RESOURCE LIBRARY</span><h2>编辑资源</h2><p>修改名称、链接、分类、标签和使用说明。</p></div><button class="modal-close" data-action="close-modal" aria-label="关闭">${icon('close',16)}</button></div><form data-form="resource-edit" data-id="${esc(resource.id)}"><div class="field"><label>资源名称 *</label><input name="title" required maxlength="140" value="${esc(resource.title||'')}" /></div><div class="field"><label>链接 URL *</label><input name="url" type="url" required value="${esc(resource.url||'')}" placeholder="https://…" /></div><div class="field-row"><div class="field"><label>分类</label><select name="category">${categories.map(category=>`<option ${((resource.category||'自定义')===category)?'selected':''}>${esc(category)}</option>`).join('')}</select></div><div class="field"><label>标签</label><input name="tag" maxlength="50" value="${esc(resource.tag||'')}" placeholder="例如：项目 / 设计" /></div></div><div class="field"><label>资源说明</label><textarea name="desc" style="min-height:145px" placeholder="这份资源适用于什么场景？有哪些需要留意的内容？">${esc(resource.desc||'')}</textarea></div><div class="modal-actions"><button type="button" class="btn danger" data-action="delete-item" data-type="resource" data-id="${esc(resource.id)}">${icon('trash',14)} 删除资源</button><span style="flex:1"></span><button type="button" class="btn" data-action="view-resource" data-id="${esc(resource.id)}">取消修改</button><button class="btn primary" type="submit">${icon('check',15)} 保存修改</button></div></form></section></div>`;
 const validUrl=safeUrl(resource.url);
 const created=resource.createdAt?`<span>收藏于 ${esc(displayDate(String(resource.createdAt).slice(0,10),{year:'numeric',month:'long',day:'numeric'}))}</span>`:'';
 return `<div class="modal-backdrop"><section class="modal resource-detail-modal" role="dialog" aria-modal="true" aria-label="资源详情"><div class="modal-head"><div><span class="eyebrow">RESOURCE LIBRARY</span><h2>${esc(resource.title||'未命名资源')}</h2><p>查看收藏信息、链接和使用说明。</p></div><button class="modal-close" data-action="close-modal" aria-label="关闭">${icon('close',16)}</button></div><div class="resource-detail-meta"><span class="pill">${esc(resource.category||'自定义')}</span><span class="resource-detail-tag">${esc(resource.tag||'MY RESOURCE')}</span>${created}</div><section class="resource-detail-section"><h3>资源说明</h3><div class="resource-detail-description">${esc(resource.desc||'尚未添加说明。可以编辑资源，补充使用场景、重点章节或注意事项。')}</div></section><section class="resource-detail-section"><h3>资源链接</h3>${validUrl!=='#'?`<a class="resource-detail-url" href="${esc(validUrl)}" target="_blank" rel="noopener noreferrer"><span>${esc(resource.url||validUrl)}</span>${icon('external',14)}</a>`:`<div class="resource-detail-description">当前资源没有有效的 HTTP/HTTPS 链接。请编辑资源并补充有效地址。</div>`}</section><div class="modal-actions resource-detail-actions"><button class="btn danger" data-action="delete-item" data-type="resource" data-id="${esc(resource.id)}">${icon('trash',14)} 删除资源</button><div><button class="btn" data-action="close-modal">关闭</button><button class="btn primary" data-action="edit-resource" data-id="${esc(resource.id)}">${icon('note',14)} 编辑资源</button></div></div></section></div>`;
}
function renderKnowledgeDetailModal(){const n=state.notes.find(x=>x.id===ui.noteId);if(!n){ui.modal=null;return '';}if(ui.noteMode==='edit')return `<div class="modal-backdrop"><section class="modal knowledge-detail-modal knowledge-editor-modal" role="dialog" aria-modal="true" aria-label="编辑知识卡片"><div class="modal-head"><div><h2>编辑知识卡片</h2><p>可调整字体、字号、标题等级和段落对齐；保存后格式会随卡片一起保留。</p></div><button class="modal-close" data-action="close-modal" aria-label="关闭">${icon('close',16)}</button></div><form data-form="note-edit" data-id="${esc(n.id)}"><div class="field"><label>标题 *</label><input name="title" required maxlength="160" value="${esc(n.title||'')}" /></div><div class="field"><label>分类 / 标签</label><input name="category" maxlength="80" value="${esc(n.category||'')}" placeholder="例如：排错经验、代码模式、项目复盘" /></div><div class="field"><label>正文与格式</label>${renderRichNoteEditor(n.content||'')}</div><div class="modal-actions"><button type="button" class="btn" data-action="view-note">返回阅读</button><button class="btn primary" type="submit">${icon('check',15)} 保存修改</button></div></form></section></div>`;const width=knowledgeDetailWidth;return `<div class="modal-backdrop"><section class="modal knowledge-detail-modal" style="--knowledge-detail-width:${width}px" role="dialog" aria-modal="true" aria-label="知识卡片详情"><div class="modal-head knowledge-detail-modal-head"><div class="knowledge-detail-heading"><span class="note-label">${esc(n.category||'MY NOTE')}</span><h2 title="${esc(n.title||'未命名知识卡片')}">${esc(n.title||'未命名知识卡片')}</h2><p>创建于 ${displayDate((n.createdAt||'').slice(0,10),{year:'numeric',month:'long',day:'numeric'})}</p></div><button class="modal-close knowledge-detail-close" data-action="close-modal" aria-label="关闭">${icon('close',16)}</button></div><div class="knowledge-detail-body">${renderKnowledgeBody(n.content||'暂无内容')}</div><div class="modal-actions knowledge-detail-modal-footer"><div class="knowledge-detail-footer-delete"><button class="btn danger" data-action="delete-item" data-type="note" data-id="${esc(n.id)}">${icon('trash',14)} 删除卡片</button></div><div class="knowledge-width-footer-control" aria-label="知识卡片阅读宽度控制"><label for="knowledge-width-range">阅读宽度</label><input id="knowledge-width-range" type="range" min="${KNOWLEDGE_DETAIL_WIDTH_MIN}" max="${KNOWLEDGE_DETAIL_WIDTH_MAX}" step="1" value="${width}" style="--knowledge-width-progress:${((width-KNOWLEDGE_DETAIL_WIDTH_MIN)/(KNOWLEDGE_DETAIL_WIDTH_MAX-KNOWLEDGE_DETAIL_WIDTH_MIN))*100}%" data-knowledge-width data-avoid-modal-autofocus aria-label="调整知识卡片阅读宽度" aria-valuetext="${width} 像素" /><output id="knowledge-width-value">${width} px</output><button class="knowledge-width-reset-link" type="button" data-action="reset-knowledge-width" aria-label="恢复默认宽度" title="恢复默认宽度">默认</button></div><div class="knowledge-detail-footer-actions"><button class="btn" data-action="close-modal">关闭</button><button class="btn primary" data-action="edit-note" data-id="${esc(n.id)}">${icon('note',14)} 编辑内容</button></div></div></section></div>`;}
function renderModal(){
 const type=ui.modal;if(type==='record')return renderRecordModal();if(type==='resource-detail')return renderResourceDetailModal();if(type==='knowledge-detail')return renderKnowledgeDetailModal();
 const modalHead=({'record-create':['新增日常记录','选择所属领域，记下进展、收获或下一步。'],resource:['添加资源收藏','保存常用文档、文章、工具或项目链接。'],note:['新建知识卡片','写下经验、方法、想法或可复用的知识。']})[type];if(!modalHead)return '';
 let form='';
 if(type==='record-create')form=`<form data-form="record"><div class="field"><label>记录标题 *</label><input name="title" required maxlength="120" placeholder="例如：梳理本周项目计划" /></div><div class="field-row"><div class="field"><label>所属领域</label><select name="domain">${['工作','学习','生活'].map(d=>`<option ${((ui.recordDraftDomain||'学习')===d)?'selected':''}>${d}</option>`).join('')}</select></div><div class="field"><label>日期</label><input type="date" name="date" value="${esc(ui.recordDraftDate||ui.recordSelectedDate||todayStr())}" required /></div></div><div class="field-row"><div class="field"><label>用时（分钟，可选）</label><input type="number" name="minutes" min="0" max="1440" value="0" /></div><div class="field"><label>分类 / 标签</label><input name="category" maxlength="60" placeholder="如：项目推进 / 会议沟通" /></div></div><div class="field"><label>记录内容</label><textarea name="content" placeholder="记下进展、收获、感受或遇到的问题。"></textarea></div><div class="field"><label>下一步 / 待办</label><textarea name="next" style="min-height:78px" placeholder="下一步准备做什么？"></textarea></div><div class="modal-actions"><button type="button" class="btn" data-action="close-modal">取消</button><button class="btn primary" type="submit">${icon('check',15)} 保存记录</button></div></form>`;
 if(type==='resource')form=`<form data-form="resource"><div class="field"><label>资源名称 *</label><input name="title" required maxlength="100" placeholder="例如：项目规范与接口文档" /></div><div class="field"><label>链接 URL *</label><input name="url" required type="url" placeholder="https://…" /></div><div class="field-row"><div class="field"><label>分类</label><select name="category"><option>官方文档</option><option>工作工具</option><option>资料与教程</option><option>自定义</option></select></div><div class="field"><label>标签</label><input name="tag" maxlength="30" placeholder="例如：项目 / 设计" /></div></div><div class="field"><label>说明</label><textarea name="desc" style="min-height:65px" placeholder="这份资源适用于什么场景？"></textarea></div><div class="modal-actions"><button type="button" class="btn" data-action="close-modal">取消</button><button class="btn primary" type="submit">保存资源</button></div></form>`;
 if(type==='note')form=`<form data-form="note"><div class="field"><label>标题 *</label><input name="title" required maxlength="100" placeholder="例如：项目复盘的五个问题" /></div><div class="field"><label>分类 / 标签</label><input name="category" maxlength="40" placeholder="例如：方法、项目复盘、灵感" /></div><div class="field"><label>正文与格式</label>${renderRichNoteEditor('')}</div><div class="modal-actions"><button type="button" class="btn" data-action="close-modal">取消</button><button class="btn primary" type="submit">保存到知识库</button></div></form>`;
 return `<div class="modal-backdrop"><section class="modal ${type==='note'?'knowledge-editor-modal':''}" role="dialog" aria-modal="true" aria-label="${esc(modalHead[0])}"><div class="modal-head"><div><h2>${modalHead[0]}</h2><p>${modalHead[1]}</p></div><button class="modal-close" data-action="close-modal" aria-label="关闭">${icon('close',16)}</button></div>${form}</section></div>`;
}
function undoItemTypeName(item){
 const typeNames={record:'日常记录',resource:'资源收藏',note:'知识卡片'};
 return typeNames[item?.type]||'项目';
}
function undoJsonEqual(a,b){
 if(a===b)return true;
 if(a===undefined||b===undefined)return false;
 try{return JSON.stringify(a)===JSON.stringify(b);}catch(_){return false;}
}
function undoIdentity(value){
 if(isPlainObject(value)&&typeof value.id==='string')return `id:${value.id}`;
 if(typeof value==='string')return `string:${value}`;
 return `json:${JSON.stringify(value)}`;
}
function buildUndoPatch(before,after,path=[]){
 if(undoJsonEqual(before,after))return null;
 if(Array.isArray(before)&&Array.isArray(after)){
  const beforeMap=new Map(before.map((value,index)=>[undoIdentity(value),{value,index}]));
  const afterMap=new Map(after.map((value,index)=>[undoIdentity(value),{value,index}]));
  const changes=[];
  beforeMap.forEach((entry,key)=>{
   if(!afterMap.has(key))changes.push({op:'restore',key,index:entry.index,value:entry.value});
   else{const pathPart=isPlainObject(entry.value)&&typeof entry.value.id==='string'?{id:entry.value.id}:entry.value;const nested=buildUndoPatch(entry.value,afterMap.get(key).value,[...path,pathPart]);if(nested)changes.push({op:'update',key,patch:nested});}
  });
  afterMap.forEach((entry,key)=>{if(!beforeMap.has(key))changes.push({op:'remove',key,value:entry.value});});
  return changes.length?{kind:'array',path:path.slice(),changes}:null;
 }
 if(isPlainObject(before)&&isPlainObject(after)){
  const keys=new Set([...Object.keys(before),...Object.keys(after)]),changes=[];
  keys.forEach(key=>{
   const beforeExists=Object.prototype.hasOwnProperty.call(before,key),afterExists=Object.prototype.hasOwnProperty.call(after,key);
   if(beforeExists&&!afterExists)changes.push({key,op:'restore',value:before[key]});
   else if(!beforeExists&&afterExists)changes.push({key,op:'remove',value:after[key]});
   else if(beforeExists&&afterExists){const nested=buildUndoPatch(before[key],after[key],[...path,key]);if(nested)changes.push({key,op:'update',patch:nested});}
  });
  return changes.length?{kind:'object',changes}:null;
 }
 return {kind:'value',before,after};
}
function undoPathValue(root,path){
 let value=root;
 for(const part of path||[]){
  if(typeof part==='string')value=value?.[part];
  else if(part&&typeof part.id==='string'&&Array.isArray(value))value=value.find(item=>item?.id===part.id);
  else return undefined;
 }
 return value;
}
function collectPendingArrayRestores(patch,result=[]){
 if(!patch||typeof patch!=='object')return result;
 if(patch.kind==='array'){
  result.push({path:JSON.stringify(patch.path||[]),changes:(patch.changes||[]).filter(change=>change.op==='restore')});
  (patch.changes||[]).filter(change=>change.op==='update').forEach(change=>collectPendingArrayRestores(change.patch,result));
 }else if(patch.kind==='object'){
  (patch.changes||[]).filter(change=>change.op==='update').forEach(change=>collectPendingArrayRestores(change.patch,result));
 }
 return result;
}
function adjustUndoPatchArrayIndexes(patch,beforeState,pendingEntries){
 if(!patch||typeof patch!=='object')return;
 if(patch.kind==='array'){
  const pathKey=JSON.stringify(patch.path||[]),existing=undoPathValue(beforeState,patch.path||[]);
  const virtual=Array.isArray(existing)?existing.slice():[];
  const prior=pendingEntries.flatMap(entry=>collectPendingArrayRestores(entry.patch,[])).filter(group=>group.path===pathKey).flatMap(group=>group.changes);
  prior.sort((a,b)=>a.index-b.index);
  prior.forEach(change=>{if(!virtual.some(item=>undoIdentity(item)===change.key))virtual.splice(Math.max(0,Math.min(virtual.length,change.index)),0,change.value);});
  (patch.changes||[]).filter(change=>change.op==='restore').forEach(change=>{const index=virtual.findIndex(item=>undoIdentity(item)===change.key);if(index>=0)change.index=index;});
  (patch.changes||[]).filter(change=>change.op==='update').forEach(change=>adjustUndoPatchArrayIndexes(change.patch,beforeState,pendingEntries));
 }else if(patch.kind==='object'){
  (patch.changes||[]).filter(change=>change.op==='update').forEach(change=>adjustUndoPatchArrayIndexes(change.patch,beforeState,pendingEntries));
 }
}
function adjustUndoPatchForRemainingDeletes(patch,otherPendingEntries){
 if(!patch||typeof patch!=='object')return;
 if(patch.kind==='array'){
  const pathKey=JSON.stringify(patch.path||[]);
  const pendingRestores=otherPendingEntries.flatMap(entry=>collectPendingArrayRestores(entry.patch,[]))
   .filter(group=>group.path===pathKey).flatMap(group=>group.changes);
  (patch.changes||[]).filter(change=>change.op==='restore').forEach(change=>{
   const earlierPendingCount=pendingRestores.filter(other=>other.key!==change.key&&other.index<change.index).length;
   change.index=Math.max(0,change.index-earlierPendingCount);
  });
  (patch.changes||[]).filter(change=>change.op==='update').forEach(change=>adjustUndoPatchForRemainingDeletes(change.patch,otherPendingEntries));
 }else if(patch.kind==='object'){
  (patch.changes||[]).filter(change=>change.op==='update').forEach(change=>adjustUndoPatchForRemainingDeletes(change.patch,otherPendingEntries));
 }
}
function mergeRestoredValue(current,restored){
 if(Array.isArray(current)&&Array.isArray(restored)){
  const result=current.slice();
  restored.forEach((value,index)=>{const key=undoIdentity(value);if(!result.some(item=>undoIdentity(item)===key))result.splice(Math.min(index,result.length),0,value);});
  return result;
 }
 if(isPlainObject(current)&&isPlainObject(restored)){
  const result={...current};Object.keys(restored).forEach(key=>{if(!Object.prototype.hasOwnProperty.call(result,key))result[key]=restored[key];else if(isPlainObject(result[key])&&isPlainObject(restored[key])||Array.isArray(result[key])&&Array.isArray(restored[key]))result[key]=mergeRestoredValue(result[key],restored[key]);});return result;
 }
 return current===undefined?restored:current;
}
function applyUndoPatch(current,patch){
 if(!patch)return current;
 if(patch.kind==='value')return undoJsonEqual(current,patch.after)?patch.before:current;
 if(patch.kind==='object'){
  const result=isPlainObject(current)?{...current}:{};
  patch.changes.forEach(change=>{
   const exists=Object.prototype.hasOwnProperty.call(result,change.key);
   if(change.op==='restore')result[change.key]=exists?mergeRestoredValue(result[change.key],change.value):change.value;
   else if(change.op==='remove'){if(exists&&undoJsonEqual(result[change.key],change.value))delete result[change.key];}
   else result[change.key]=applyUndoPatch(exists?result[change.key]:undefined,change.patch);
  });
  return result;
 }
 if(patch.kind==='array'){
  const result=Array.isArray(current)?current.slice():[];
  patch.changes.filter(change=>change.op==='restore').sort((a,b)=>a.index-b.index).forEach(change=>{
   const at=result.findIndex(value=>undoIdentity(value)===change.key);
   if(at<0)result.splice(Math.max(0,Math.min(result.length,change.index)),0,change.value);
  });
  patch.changes.filter(change=>change.op==='update').forEach(change=>{
   const at=result.findIndex(value=>undoIdentity(value)===change.key);
   if(at>=0)result[at]=applyUndoPatch(result[at],change.patch);
  });
  patch.changes.filter(change=>change.op==='remove').forEach(change=>{
   const at=result.findIndex(value=>undoIdentity(value)===change.key);
   if(at>=0&&undoJsonEqual(result[at],change.value))result.splice(at,1);
  });
  return result;
 }
 return current;
}
function persistPendingDeleteUndos(){
 try{if(pendingDeleteUndos.length)sessionStorage.setItem(UNDO_STORAGE_KEY,JSON.stringify(pendingDeleteUndos));else sessionStorage.removeItem(UNDO_STORAGE_KEY);}catch(_){}
}
function stopUndoProgressTimerIfIdle(){
 if(!pendingDeleteUndos.length&&undoProgressTimer){clearInterval(undoProgressTimer);undoProgressTimer=null;}
}
function removePendingUndoEntry(id){
 const index=pendingDeleteUndos.findIndex(entry=>entry.id===id);
 if(index<0)return null;
 const [entry]=pendingDeleteUndos.splice(index,1);
 const timer=undoExpiryTimers.get(id);if(timer)clearTimeout(timer);undoExpiryTimers.delete(id);
 return entry;
}
function collectWorkspaceLocalMediaReferences(value,result=new Set()){
 if(typeof value==='string'){
  const pattern=/zhixing-media:\/\/[a-z0-9-]{8,80}/ig;let match;while((match=pattern.exec(value)))result.add(match[0]);
 }else if(Array.isArray(value))value.forEach(item=>collectWorkspaceLocalMediaReferences(item,result));
 else if(value&&typeof value==='object')Object.keys(value).forEach(key=>collectWorkspaceLocalMediaReferences(value[key],result));
 return result;
}
function collectAllWorkspaceMediaReferences(value,result=new Set()){
 collectWorkspaceStorageMediaReferences(value,result);collectWorkspaceLocalMediaReferences(value,result);return result;
}
function currentAllMediaReferences(excludedEditor=null){
 const refs=collectAllWorkspaceMediaReferences(state);
 pendingDeleteUndos.forEach(entry=>collectAllWorkspaceMediaReferences(entry.patch,refs));
 document.querySelectorAll('[data-rich-editor]').forEach(editor=>{if(editor!==excludedEditor)collectAllWorkspaceMediaReferences(editor.innerHTML,refs);});
 return refs;
}
async function cleanupRemovedLocalMedia(references,excludedEditor=null){
 const store=window.ZhixingMediaStore;if(!store||!Array.isArray(references)||!references.length)return {deletedObjects:0,skippedReferenced:0};
 const current=currentAllMediaReferences(excludedEditor);let deletedObjects=0,skippedReferenced=0;
 for(const reference of new Set(references)){
  const record=await store.getByReference(reference);if(!record)continue;
  const localReference=store.localRef(record.id);
  if(current.has(reference)||current.has(localReference)||(record.remoteRef&&current.has(record.remoteRef))){skippedReferenced++;continue;}
  await store.remove(record.id);revokeLocalMediaObjectUrl(reference);revokeLocalMediaObjectUrl(localReference);deletedObjects++;
 }
 return {deletedObjects,skippedReferenced};
}
function readRichDraftMediaRegistry(){
 try{const raw=localStorage.getItem(RICH_DRAFT_MEDIA_STORAGE_KEY);const rows=raw?JSON.parse(raw):[];return Array.isArray(rows)?rows.filter(item=>item&&typeof item.reference==='string'&&typeof item.sessionId==='string'):[];}catch(_){return [];}
}
function writeRichDraftMediaRegistry(rows){
 try{if(rows&&rows.length)localStorage.setItem(RICH_DRAFT_MEDIA_STORAGE_KEY,JSON.stringify(rows));else localStorage.removeItem(RICH_DRAFT_MEDIA_STORAGE_KEY);return true;}catch(error){console.warn('[ZhixingWorkspace] Could not persist temporary rich-media upload registry.',error);return false;}
}
function rotateRichDraftSession(){
 let previous='';try{previous=sessionStorage.getItem(RICH_DRAFT_SESSION_STORAGE_KEY)||'';}catch(_){}
 richDraftSessionId=uid('rich-draft-session');
 try{sessionStorage.setItem(RICH_DRAFT_SESSION_STORAGE_KEY,richDraftSessionId);}catch(_){}
 return previous;
}
function registerRichDraftMedia(editor,reference){
 const value=String(reference||'');if(!editor||!(/^(?:zhixing-media:\/\/[a-z0-9-]{8,80}|supabase-storage:\/\/knowledge-media\/[0-9a-f-]{36}\/[a-z0-9][a-z0-9._-]{0,159})$/i.test(value)))return false;
 if(!editor._zhixingDraftMediaReferences)editor._zhixingDraftMediaReferences=new Set();
 editor._zhixingDraftMediaReferences.add(value);
 const rows=readRichDraftMediaRegistry(),now=Date.now(),existing=rows.find(item=>item.reference===value);
 const next=rows.filter(item=>item.reference!==value);
 next.push({reference:value,sessionId:richDraftSessionId||rotateRichDraftSession()||richDraftSessionId,createdAt:existing&&Number(existing.createdAt)||now,updatedAt:now});
 writeRichDraftMediaRegistry(next);return true;
}
function collectRichDraftMediaReferences(editor){
 return editor&&editor._zhixingDraftMediaReferences instanceof Set?Array.from(editor._zhixingDraftMediaReferences):[];
}
function forgetRichDraftMediaReferences(references){
 const targets=new Set(Array.isArray(references)?references:[]);if(!targets.size)return;
 writeRichDraftMediaRegistry(readRichDraftMediaRegistry().filter(item=>!targets.has(item.reference)));
}
async function cleanupAbandonedRichDraftMedia(references,reason='未保存的知识卡片草稿已取消，附件已加入安全回收流程。',excludedEditor=null){
 const refs=Array.from(new Set(Array.isArray(references)?references:[]));if(!refs.length)return {scheduledObjects:0,deletedObjects:0};
 const current=currentAllMediaReferences(excludedEditor);
 const abandoned=refs.filter(reference=>!current.has(reference));
 const remote=abandoned.filter(reference=>reference.startsWith('supabase-storage://'));
 let localResult={deletedObjects:0,skippedReferenced:0},remoteResult={scheduledObjects:0};
 // Remove any IndexedDB cache for both local-only and cloud-backed references.
 // Cloud-backed references are then independently queued for delayed Storage GC.
 if(abandoned.length)localResult=await cleanupRemovedLocalMedia(abandoned,excludedEditor);
 if(remote.length){
  const api=window.EmbeddedSync;
  if(!api||typeof api.cleanupRemovedMedia!=='function')throw new Error('云端草稿附件回收功能尚未加载；临时附件记录将保留并在下次启动时重试。');
  remoteResult=await api.cleanupRemovedMedia(remote,{restoreGroupId:uid('abandoned-draft'),restorePayload:{version:1,mode:'blocked',reason}});
 }
 // Keep the registry until every unreferenced object has either been deleted
 // locally or durably added to the delayed remote queue. Entries already used
 // by a committed workspace item are safe to retire without scheduling GC.
 forgetRichDraftMediaReferences(refs);
 if(remoteResult&&remoteResult.scheduledObjects)showToast(`已将 ${remoteResult.scheduledObjects} 个未提交草稿附件加入 24 小时延迟回收队列。`);
 if(localResult&&localResult.deletedObjects)showToast(`已清理 ${localResult.deletedObjects} 个未提交草稿附件的本地缓存。`);
 return {scheduledObjects:Math.max(0,Number(remoteResult&&remoteResult.scheduledObjects)||0),deletedObjects:Math.max(0,Number(localResult&&localResult.deletedObjects)||0)};
}
function cleanupAbandonedRichDraftEditor(editor){
 const references=collectRichDraftMediaReferences(editor);if(!references.length)return Promise.resolve({scheduledObjects:0,deletedObjects:0});
 // The editor is being closed/discarded; its transient DOM references must not
 // be mistaken for committed workspace references during orphan detection.
 return cleanupAbandonedRichDraftMedia(references,'未保存的知识卡片草稿已取消，附件已加入安全回收流程。',editor);
}
async function cleanupStaleRichDraftMediaOnStartup(){
 const previousSession=rotateRichDraftSession();
 const now=Date.now();
 const stale=readRichDraftMediaRegistry().filter(item=>item.sessionId===previousSession||!Number.isFinite(Number(item.updatedAt))||now-Number(item.updatedAt)>RICH_DRAFT_STALE_MS);
 if(!stale.length)return {scheduledObjects:0,deletedObjects:0};
 try{return await cleanupAbandonedRichDraftMedia(stale.map(item=>item.reference),'未保存草稿因页面刷新或异常退出而失效，附件已加入安全回收流程。');}
 catch(error){console.warn('[ZhixingWorkspace] Stale rich-media draft cleanup will be retried.',error);return {scheduledObjects:0,deletedObjects:0,error};}
}
async function pruneLocalMediaStoreForWorkspace(workspace=state){
 const store=window.ZhixingMediaStore;if(!store)return {deleted:0,bytes:0};
 // Keep media referenced by the active workspace, still-valid delete Undo
 // snapshots, or an open editor. Startup restores Undo before running this pass.
 const refs=collectAllWorkspaceMediaReferences(workspace);
 pendingDeleteUndos.forEach(entry=>collectAllWorkspaceMediaReferences(entry.patch,refs));
 document.querySelectorAll('[data-rich-editor]').forEach(editor=>collectAllWorkspaceMediaReferences(editor.innerHTML,refs));
 const localIds=Array.from(refs).map(ref=>store.idFromReference(ref)).filter(Boolean);
 const remoteRefs=Array.from(refs).filter(ref=>ref.startsWith('supabase-storage://'));
 return store.prune(localIds,remoteRefs);
}
function cleanupReplacedWorkspaceMedia(previousWorkspace,nextWorkspace){
 const previous=collectAllWorkspaceMediaReferences(previousWorkspace),next=collectAllWorkspaceMediaReferences(nextWorkspace);
 const removed=Array.from(previous).filter(reference=>!next.has(reference));
 if(!removed.length)return Promise.resolve({deletedObjects:0,scheduledObjects:0});
 const localCache=cleanupRemovedLocalMedia(removed);
 const cloud=removed.filter(reference=>reference.startsWith('supabase-storage://'));
 const api=window.EmbeddedSync;
 const remote=cloud.length&&api&&typeof api.cleanupRemovedMedia==='function'?api.cleanupRemovedMedia(cloud,{restoreGroupId:uid('workspace-replace'),restorePayload:{version:1,mode:'blocked',reason:'该附件来自工作区替换或重置操作，原始载体位置没有保留，已阻止恢复。'}}):Promise.resolve({scheduledObjects:0});
 return Promise.all([localCache,remote]).then(([localResult,remoteResult])=>({deletedObjects:localResult.deletedObjects||0,scheduledObjects:remoteResult.scheduledObjects||0}));
}
function cleanupExpiredStorageMedia(entry){
 const references=Array.isArray(entry?.mediaCandidates)?entry.mediaCandidates:[];
 const remote=references.filter(reference=>String(reference).startsWith('supabase-storage://'));
 const tasks=[];
 if(references.length)tasks.push(cleanupRemovedLocalMedia(references).then(result=>{if(result.deletedObjects)showToast(`已释放 ${result.deletedObjects} 个本地附件缓存。`);return result;}));
 const api=window.EmbeddedSync;
 if(remote.length&&api&&typeof api.cleanupRemovedMedia==='function')tasks.push(Promise.resolve().then(()=>api.cleanupRemovedMedia(remote,entry&&entry.mediaRestore?{restoreGroupId:entry.mediaRestore.restoreGroupId,restorePayload:entry.mediaRestore}:null)).then(result=>{
  if(result&&result.scheduledObjects)showToast(`已将 ${result.scheduledObjects} 个云端附件加入 24 小时延迟回收队列。`);
  return result;
 }));
 return Promise.all(tasks);
}
async function cleanupRemovedKnowledgeMedia(previousContent,nextContent,noteId,afterUpdatedAt){
 const previousReferences=collectAllWorkspaceMediaReferences(previousContent);
 const nextReferences=collectAllWorkspaceMediaReferences(nextContent);
 const removedReferences=Array.from(previousReferences).filter(reference=>!nextReferences.has(reference));
 if(!removedReferences.length)return {deletedObjects:0,skippedReferenced:0,scheduledObjects:0};
 const local=removedReferences.filter(reference=>reference.startsWith('zhixing-media://'));
 const remote=removedReferences.filter(reference=>reference.startsWith('supabase-storage://'));
 const api=window.EmbeddedSync;
 const store=window.ZhixingMediaStore;
 const targetContent=sanitizeKnowledgeHtml(String(nextContent||''));
 let recoveryId='';
 let originalLocalFragments=[];
 // Persist a recovery manifest before starting any upload or remote queue write.
 // If the page closes or Storage/DB fails midway, IndexedDB still protects the
 // source Blobs and the next authenticated session can finish publishing them.
 if(local.length){
  if(!store||typeof store.setRecoveryPayload!=='function'||typeof store.getByReference!=='function'){
   throw new Error('本机附件恢复存储不可用；已停止清理，请先导出完整备份。');
  }
  originalLocalFragments=extractWorkspaceMediaFragments(previousContent,local);
  const fragmentRefs=new Set(originalLocalFragments.map(item=>item&&item.reference).filter(Boolean));
  if(local.some(reference=>!fragmentRefs.has(reference)))throw new Error('部分本机附件缺少原始内容片段；已停止清理，避免失去恢复能力。');
  for(const reference of local){
   const record=await store.getByReference(reference);
   if(!record||!record.blob)throw new Error('本机缺少待恢复附件的二进制内容；已停止清理，请先从完整备份恢复。');
  }
  recoveryId=uid('local-media-recovery');
  await store.setRecoveryPayload(recoveryId,{
   version:1,mode:'pending-local-note-recovery',carrierId:String(noteId||''),
   beforeContent:String(previousContent||''),afterContent:targetContent,
   afterUpdatedAt:String(afterUpdatedAt||''),localReferences:local,
   restoreFragments:originalLocalFragments,restoreGroupId:uid('local-note-restore')
  });
 }
 let promoted=[];
 let failedLocal=local.slice();
 if(local.length&&api&&typeof api.promoteLocalMediaForRecovery==='function'){
  const syncStatus=typeof api.getStatus==='function'?api.getStatus():null;
  if(syncStatus&&syncStatus.user){
   try{
    const result=await api.promoteLocalMediaForRecovery(local);
    promoted=Array.isArray(result&&result.promoted)?result.promoted:[];
    const promotedSources=new Set(promoted.map(item=>item.sourceReference));
    failedLocal=local.filter(reference=>!promotedSources.has(reference));
   }catch(error){console.warn('[ZhixingWorkspace] Local media promotion for cross-device recovery failed.',error);}
  }
 }
 const replacements=Object.fromEntries(promoted.filter(item=>item&&item.sourceReference&&item.reference).map(item=>[item.sourceReference,item.reference]));
 const cloudReferences=Array.from(new Set(remote.concat(promoted.map(item=>item.reference).filter(Boolean))));
 let scheduledObjects=0;
 let durableObjects=0;
 const promotedBeforeContent=Object.entries(replacements).reduce((html,pair)=>String(html||'').split(pair[0]).join(pair[1]),String(previousContent||''));
 if(cloudReferences.length){
  // Only shared Storage references are published to the cross-device queue.
  // Unpromoted local references remain in the local recovery manifest until a
  // later authenticated session can upload them.
  const restoreContent=stripWorkspaceMediaElements(promotedBeforeContent,failedLocal);
  const extracted=extractWorkspaceMediaFragments(restoreContent,cloudReferences);
  const fragmentMap=new Map();
  extracted.forEach(fragment=>{if(fragment&&fragment.reference&&!fragmentMap.has(fragment.reference))fragmentMap.set(fragment.reference,fragment);});
  const restoreFragments=Array.from(fragmentMap.values());
  const fragmentReferences=new Set(restoreFragments.map(fragment=>fragment.reference));
  const canRestore=Boolean(noteId)&&cloudReferences.every(reference=>fragmentReferences.has(reference));
  const restorePayload=canRestore?{
   version:1,mode:'replace-note-content',carrierType:'note',carrierId:String(noteId),
   beforeContent:restoreContent,afterContent:targetContent,afterUpdatedAt:String(afterUpdatedAt||''),removedReferences:cloudReferences,restoreFragments
  }:{
   version:1,mode:'blocked',carrierType:'note',carrierId:String(noteId||''),
   reason:!noteId?'缺少原始知识卡片 ID，无法安全恢复。':'未能从原始正文提取完整的附件内容片段，已阻止自动恢复。'
  };
  if(!api||typeof api.cleanupRemovedMedia!=='function')throw new Error('云端附件恢复队列不可用；原附件缓存已保留，请连接云同步后重试。');
  const result=await api.cleanupRemovedMedia(cloudReferences,{restoreGroupId:uid('note-restore'),restorePayload});
  scheduledObjects=Math.max(0,Number(result&&result.scheduledObjects)||0);
  durableObjects=Math.max(0,Number(result&&result.durableObjects)||0);
  const syncStatus=typeof api.getStatus==='function'?api.getStatus():null;
  if(syncStatus&&syncStatus.user&&durableObjects<cloudReferences.length){
   throw new Error('云端尚未确认全部附件恢复记录；为保证其他设备能够恢复，已保留本机附件缓存。');
  }
  if(scheduledObjects)showToast('已将 '+scheduledObjects+' 个云端附件加入 24 小时延迟回收队列。');
 }
 if(failedLocal.length){
  // Keep only the local Blobs not yet promoted. Already-promoted references are
  // rewritten in the manifest so a later retry never publishes browser-local
  // zhixing-media:// references to another device.
  const failedSet=new Set(failedLocal);
  const pendingFragments=originalLocalFragments.filter(fragment=>fragment&&failedSet.has(fragment.reference)).map(fragment=>({
   reference:fragment.reference,
   html:Object.entries(replacements).reduce((html,pair)=>String(html||'').split(pair[0]).join(pair[1]),String(fragment.html||''))
  }));
  await store.setRecoveryPayload(recoveryId,{
   version:1,mode:'pending-local-note-recovery',carrierId:String(noteId||''),
   beforeContent:promotedBeforeContent,afterContent:targetContent,
   afterUpdatedAt:String(afterUpdatedAt||''),localReferences:failedLocal,
   restoreFragments:pendingFragments,restoreGroupId:uid('local-note-restore')
  });
  showToast('有 '+failedLocal.length+' 个本机附件暂未上传云端，已安全保留；此设备下次登录并同步后会开放跨设备恢复。');
 }else if(recoveryId){
  // Remove the local manifest only after every promoted reference has a durable
  // cross-device queue row in Supabase.
  if(typeof store.removeRecoveryPayload==='function')await store.removeRecoveryPayload(recoveryId);
 }
 if(promoted.length){
  const promotedLocal=promoted.map(item=>item.sourceReference);
  const localResult=await cleanupRemovedLocalMedia(promotedLocal);
  if(localResult&&localResult.deletedObjects)showToast('已释放 '+localResult.deletedObjects+' 个已完成云端备份的本地附件缓存。');
 }
 return {deletedObjects:promoted.length,skippedReferenced:failedLocal.length,scheduledObjects,durableObjects};
}

function expireUndoEntry(id){
 const entry=pendingDeleteUndos.find(item=>item.id===id);
 if(!entry)return;
 const remaining=entry.expiresAt-Date.now();
 if(remaining>0){scheduleUndoExpiry(entry);return;}
 removePendingUndoEntry(id);persistPendingDeleteUndos();cleanupExpiredStorageMedia(entry).catch(error=>console.warn('[ZhixingWorkspace] Expired media cleanup deferred.',error));
 const root=document.getElementById('toast-root');root?.querySelectorAll('.toast-undo').forEach(node=>{if(node.dataset.undoId===id){node.classList.add('is-leaving');setTimeout(()=>node.remove(),170);}});
 stopUndoProgressTimerIfIdle();
}
function finalizeDeleteImmediately(id){
 const entry=pendingDeleteUndos.find(item=>item.id===id);
 if(!entry)return false;
 removePendingUndoEntry(id);persistPendingDeleteUndos();stopUndoProgressTimerIfIdle();
 const root=document.getElementById('toast-root');
 root?.querySelectorAll('.toast-undo').forEach(node=>{if(node.dataset.undoId===id){node.classList.add('is-leaving');setTimeout(()=>node.remove(),170);}});
 renderUndoToasts();
 showToast('已立即结束这次删除的撤销等待。关联云端附件仍会进入 24 小时延迟回收，不会立即永久删除。');
 cleanupExpiredStorageMedia(entry).catch(error=>{
  console.warn('[ZhixingWorkspace] Immediate undo finalization cleanup deferred.',error);
  showToast('删除已确认，但部分附件回收计划暂未写入；可在设置与数据中重新扫描未引用文件。');
 });
 return true;
}
function scheduleUndoExpiry(entry){
 const existing=undoExpiryTimers.get(entry.id);if(existing)clearTimeout(existing);
 const delay=Math.max(0,entry.expiresAt-Date.now())+25;
 undoExpiryTimers.set(entry.id,setTimeout(()=>expireUndoEntry(entry.id),delay));
}
function ensureUndoProgressTimer(){
 if(!undoProgressTimer&&pendingDeleteUndos.length)undoProgressTimer=setInterval(updateUndoToastProgress,50);
}
function updateUndoToastProgress(){
 if(!pendingDeleteUndos.length){stopUndoProgressTimerIfIdle();return;}
 const now=Date.now();
 const expired=pendingDeleteUndos.filter(entry=>entry.expiresAt<=now).map(entry=>entry.id);
 expired.forEach(id=>expireUndoEntry(id));
 const root=document.getElementById('toast-root');
 pendingDeleteUndos.forEach(entry=>{
  const toast=Array.from(root?.querySelectorAll('.toast-undo')||[]).find(node=>node.dataset.undoId===entry.id);
  if(!toast)return;
  const remaining=Math.max(0,entry.expiresAt-now),ratio=Math.max(0,Math.min(1,remaining/UNDO_DELETE_WINDOW_MS));
  const bar=toast.querySelector('[data-undo-progress]');if(bar)bar.style.width=`${(ratio*100).toFixed(2)}%`;
  const seconds=toast.querySelector('[data-undo-seconds]');if(seconds){const next=Math.ceil(remaining/1000);if(seconds.textContent!==String(next))seconds.textContent=String(next);}
 });
 stopUndoProgressTimerIfIdle();
}
function renderUndoToasts(){
 const root=document.getElementById('toast-root');if(!root)return;
 root.querySelectorAll('.toast-undo').forEach(node=>node.remove());
 const now=Date.now();pendingDeleteUndos.filter(entry=>entry.expiresAt<=now).map(entry=>entry.id).forEach(expireUndoEntry);
 pendingDeleteUndos=pendingDeleteUndos.filter(entry=>entry.expiresAt>now);
 const activeIds=new Set(pendingDeleteUndos.map(entry=>entry.id));undoExpiryTimers.forEach((timer,id)=>{if(!activeIds.has(id)){clearTimeout(timer);undoExpiryTimers.delete(id);}});
 pendingDeleteUndos.sort((a,b)=>(a.createdAt||0)-(b.createdAt||0));
 pendingDeleteUndos.forEach(entry=>{
  const remaining=Math.max(0,entry.expiresAt-now),ratio=Math.max(0,Math.min(1,remaining/UNDO_DELETE_WINDOW_MS));
  const affectedCount=Math.max(1,Math.min(500,Number(entry.affectedCount)||1));
  const typeName=undoItemTypeName(entry),label=String(entry.label||'未命名项目'),detail=String(entry.detail||'');
  const title=`已删除${typeName}`;
  const subtitle=`${typeName}「${label}」${detail?` · ${detail}`:''}`;
  const node=document.createElement('div');node.className='toast toast-undo';node.dataset.undoId=entry.id;node.setAttribute('role','status');node.setAttribute('aria-live','polite');
  node.innerHTML=`<span class="toast-undo-icon" aria-hidden="true">↶</span><span class="toast-undo-copy"><strong>${esc(title)}</strong><small>${esc(subtitle)} · <span data-undo-seconds>${Math.ceil(remaining/1000)}</span> 秒内可单独撤销</small></span><div class="toast-undo-actions"><button type="button" class="toast-undo-action" data-action="undo-delete" data-undo-id="${esc(entry.id)}" aria-keyshortcuts="Control+Z Meta+Z" aria-label="撤销删除：${esc(label)}">撤销</button><button type="button" class="toast-undo-finalize-action" data-action="finalize-delete" data-undo-id="${esc(entry.id)}" title="立即结束撤销等待；云端附件仍保留 24 小时回收期">立即删除</button></div><span class="toast-undo-progress" aria-hidden="true"><span data-undo-progress style="width:${(ratio*100).toFixed(2)}%"></span></span>`;
  root.append(node);
  scheduleUndoExpiry(entry);
 });
 persistPendingDeleteUndos();
 ensureUndoProgressTimer();
 stopUndoProgressTimerIfIdle();
}

function showUndoToast(entry){
 if(!entry)return;
 pendingDeleteUndos.push(entry);
 persistPendingDeleteUndos();
 scheduleUndoExpiry(entry);
 renderUndoToasts();
}
function restorePendingDeleteUndo(){
 try{
  const raw=sessionStorage.getItem(UNDO_STORAGE_KEY);
  if(raw){const candidate=JSON.parse(raw);if(!Array.isArray(candidate))return false;
   pendingDeleteUndos=candidate.filter(entry=>entry&&typeof entry.id==='string'&&entry.patch&&typeof entry.patch==='object'&&Number.isFinite(entry.expiresAt)&&entry.expiresAt>Date.now()).slice(-40).map(entry=>({
    id:entry.id,type:['record','resource','note'].includes(entry.type)?entry.type:'',label:String(entry.label||'已删除内容').slice(0,180),detail:String(entry.detail||'').slice(0,240),affectedCount:Math.max(1,Math.min(500,Number(entry.affectedCount)||1)),createdAt:Number(entry.createdAt)||Date.now(),expiresAt:Number(entry.expiresAt),patch:entry.patch,mediaCandidates:Array.isArray(entry.mediaCandidates)?entry.mediaCandidates.filter(ref=>/^zhixing-media:\/\/[a-z0-9-]{8,80}$/i.test(String(ref))||/^supabase-storage:\/\/knowledge-media\/[0-9a-f-]{36}\/[a-z0-9][a-z0-9._-]{0,159}$/i.test(String(ref))).slice(0,5000):[],...(entry.mediaRestore&&typeof entry.mediaRestore==='object'?{mediaRestore:entry.mediaRestore}:{})
   }));
   pendingDeleteUndos.forEach(scheduleUndoExpiry);return pendingDeleteUndos.length>0;
  }
  // Migrate a pending single-snapshot undo created by V6. The state currently on
  // disk is the post-delete version; derive a selective inverse patch from it.
  const legacyRaw=sessionStorage.getItem(LEGACY_UNDO_STORAGE_KEY);if(!legacyRaw)return false;
  const legacy=JSON.parse(legacyRaw);sessionStorage.removeItem(LEGACY_UNDO_STORAGE_KEY);
  if(!legacy||typeof legacy.snapshot!=='string'||!Number.isFinite(legacy.expiresAt)||legacy.expiresAt<=Date.now())return false;
  const before=normalizeWorkspaceState(JSON.parse(legacy.snapshot),true),patch=buildUndoPatch(before,state);
  if(!patch)return false;
  pendingDeleteUndos=[{id:uid('undo'),type:'',label:String(legacy.label||'已删除内容'),detail:'旧版本待撤销操作',affectedCount:1,createdAt:Date.now(),expiresAt:legacy.expiresAt,patch}];
  pendingDeleteUndos.forEach(scheduleUndoExpiry);persistPendingDeleteUndos();return true;
 }catch(_){pendingDeleteUndos=[];try{sessionStorage.removeItem(UNDO_STORAGE_KEY);sessionStorage.removeItem(LEGACY_UNDO_STORAGE_KEY);}catch(__){}return false;}
}
function undoLastDelete(id=null){
 if(ui.modal){showToast('请先关闭当前编辑窗口，再撤销删除；未保存的编辑内容不会被覆盖。');return;}
 const pending=id?pendingDeleteUndos.find(entry=>entry.id===id):pendingDeleteUndos[pendingDeleteUndos.length-1];
 if(!pending||pending.expiresAt<=Date.now()){if(pending)expireUndoEntry(pending.id);showToast('撤销时间已过，无法恢复这次删除。');return;}
 try{
  // Restore indexes are stored in the original logical order. Convert them to the
  // current physical array indexes based on other items that are still deleted.
  const restorePatch=JSON.parse(JSON.stringify(pending.patch));
  adjustUndoPatchForRemainingDeletes(restorePatch,pendingDeleteUndos.filter(entry=>entry.id!==pending.id));
  const previousState=state;
  const pendingIndex=pendingDeleteUndos.findIndex(entry=>entry.id===pending.id);
  const patched=applyUndoPatch(state,restorePatch);
  const restored=normalizeWorkspaceState(patched,true);
  const removedUndo=removePendingUndoEntry(pending.id);
  state=restored;
  preserveUndoOnNextSave=true;
  if(!save()){
   state=previousState;preserveUndoOnNextSave=false;
   if(removedUndo){pendingDeleteUndos.splice(Math.max(0,Math.min(pendingDeleteUndos.length,pendingIndex)),0,removedUndo);scheduleUndoExpiry(removedUndo);persistPendingDeleteUndos();}
   renderApp();renderUndoToasts();showToast('撤销操作未能可靠保存，已保留删除记录和原有数据，请释放本地存储空间后重试。');return;
  }
  persistPendingDeleteUndos();
  ui.modal=null;ui.recordId=null;ui.resourceMode='view';ui.noteMode='view';
  renderApp();renderUndoToasts();
  showToast(`已撤销${undoItemTypeName(pending)}「${pending.label}」${pending.affectedCount>1?`，恢复 ${pending.affectedCount} 项及其关联数据`:''}。`);
 }catch(_){showToast('撤销失败：恢复数据校验未通过，请使用备份文件恢复。');}
}
function showToast(message){
 const root=document.getElementById('toast-root');if(!root)return;
 const node=document.createElement('div');node.className='toast toast-message';node.setAttribute('role','status');node.textContent=String(message||'');root.append(node);
 setTimeout(()=>{
  if(!node.isConnected)return;
  node.classList.add('is-leaving');node.setAttribute('aria-hidden','true');
  setTimeout(()=>node.remove(),180);
 },2600);
}
function navigate(page){if(!['dashboard','records','resources','knowledge','settings','search'].includes(page))page='dashboard';const draftEditor=document.querySelector('#modal-root [data-rich-editor]');ui.page=page;ui.modal=null;renderApp();cleanupAbandonedRichDraftEditor(draftEditor).catch(error=>console.warn('[ZhixingWorkspace] Cancelled rich-media draft cleanup deferred.',error));window.scrollTo({top:0,behavior:'smooth'});}
function openRecord(id){if(!state.records.some(r=>r.id===id))return;ui.recordId=id;ui.recordModalMode='view';ui.modal='record';renderApp();}
function collectWorkspaceStorageMediaReferences(value,result=new Set()){
 if(typeof value==='string'){
  const pattern=/supabase-storage:\/\/knowledge-media\/[0-9a-f-]{36}\/[a-z0-9][a-z0-9._-]{0,159}/ig;
  let match;while((match=pattern.exec(value)))result.add(match[0]);
  collectWorkspaceLocalMediaReferences(value,result);
 }else if(Array.isArray(value))value.forEach(item=>collectWorkspaceStorageMediaReferences(item,result));
 else if(value&&typeof value==='object')Object.keys(value).forEach(key=>collectWorkspaceStorageMediaReferences(value[key],result));
 return result;
}
function removeItem(type,id){
 const key={record:'records',resource:'resources',note:'notes'}[type];if(!key)return;
 const target=(state[key]||[]).find(item=>item.id===id);if(!target)return;
 const before=JSON.parse(JSON.stringify(state));const label=target.title||({record:'日常记录',resource:'资源收藏',note:'知识卡片'}[type]);
 state[key]=state[key].filter(item=>item.id!==id);
 if(type==='note'&&ui.noteId===id){ui.modal=null;ui.noteId=null;}
 if(type==='resource'&&ui.resourceId===id){ui.modal=null;ui.resourceId=null;ui.resourceMode='view';}
 if(type==='record'&&ui.recordId===id){ui.modal=null;ui.recordId=null;}
 const mediaBefore=collectAllWorkspaceMediaReferences(before);const mediaAfter=collectAllWorkspaceMediaReferences(state);
 const mediaCandidates=Array.from(mediaBefore).filter(reference=>!mediaAfter.has(reference));preserveUndoOnNextSave=true;
 if(!save()){state=before;preserveUndoOnNextSave=false;renderApp();showToast('删除操作未能可靠保存，已恢复内容和附件引用。');return;}
 const after=JSON.parse(JSON.stringify(state));const patch=buildUndoPatch(before,after);
 if(patch){adjustUndoPatchArrayIndexes(patch,before,pendingDeleteUndos);showUndoToast({id:uid('undo'),type,label,createdAt:Date.now(),expiresAt:Date.now()+UNDO_DELETE_WINDOW_MS,patch,mediaCandidates,...(type==='note'?{mediaRestore:{version:1,mode:'carrier-deleted',carrierType:'note',carrierId:String(id),reason:'原始知识卡片已删除，不能将附件恢复到不存在的载体。',restoreGroupId:uid('deleted-note')}}:{})});}
 renderApp();renderUndoToasts();
}
function downloadBlob(blob,filename){const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download=filename;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);}
function downloadText(text,filename,mime='text/plain;charset=utf-8'){downloadBlob(new Blob([text],{type:mime}),filename);}
function collectNoteMediaReferences(workspace){return collectAllWorkspaceMediaReferences(workspace||{});}
function replaceWorkspaceMediaReferences(workspace,mapping){
 const result=JSON.parse(JSON.stringify(workspace));
 const referenceMap=mapping instanceof Map?mapping:new Map(Object.entries(mapping||{}));
 const attributePattern=/\b(src|href)(\s*=\s*)(["'])(.*?)\3/gi;
 for(const note of Array.isArray(result.notes)?result.notes:[]){
  if(typeof note.content!=='string')continue;
  note.content=note.content.replace(attributePattern,(whole,attribute,equals,quote,value)=>referenceMap.has(value)?attribute+equals+quote+referenceMap.get(value)+quote:whole);
 }
 return result;
}
function mediaExtension(name,mime){const match=String(name||'').toLowerCase().match(/\.([a-z0-9]{1,10})$/);if(match)return match[1];const map={'image/jpeg':'jpg','image/png':'png','image/gif':'gif','image/webp':'webp','image/avif':'avif','image/bmp':'bmp','application/pdf':'pdf','text/plain':'txt','text/csv':'csv','text/markdown':'md','application/json':'json','application/zip':'zip','application/gzip':'gz'};return map[String(mime||'').toLowerCase()]||'bin';}
function exportData(){if(workspaceRecovery.active){showToast('当前数据尚未恢复；请使用恢复页面中的“下载原始本地数据”。');return;}const payload={app:'zhixing-workspace',version:4,exportedAt:new Date().toISOString(),state:state};downloadText(JSON.stringify(payload,null,2),`zhixing-workspace-backup-${todayStr()}.json`,'application/json;charset=utf-8');showToast('JSON 备份已生成。该格式不包含附件二进制，请使用“完整 ZIP 备份”保存媒体文件。');}
async function exportFullBackup(){
 if(workspaceRecovery.active){showToast('当前数据尚未恢复，不能生成完整备份。');return;}
 const store=window.ZhixingMediaStore,archive=window.ZhixingBackupArchive;if(!store||!archive)throw new Error('本地媒体存储或 ZIP 备份模块未加载。');
 await migrateLegacyInlineMediaToIndexedDB();
 const snapshot=JSON.parse(JSON.stringify(state));const references=Array.from(collectNoteMediaReferences(snapshot));
 const files=[];const manifest={format:'zhixing-full-backup-v1',createdAt:new Date().toISOString(),workspaceVersion:4,files:[]};
 let index=0;
 for(const reference of references){
  let record=await store.getByReference(reference);let blob=record&&record.blob;let name=record&&record.name||'';let mime=record&&record.mime||'';
  if(!blob&&reference.startsWith('supabase-storage://')){
   const api=window.EmbeddedSync;if(!api||typeof api.downloadMediaBlob!=='function')throw new Error(`附件尚未缓存且无法连接云端：${reference}。请联网并登录 Supabase 后重新导出。`);
   blob=await api.downloadMediaBlob(reference);mime=blob.type||mime;name=reference.split('/').pop()||'附件';
  }
  if(!blob)throw new Error(`完整备份缺少附件内容：${reference}。原工作区未被修改。`);
  const path=`media/${String(++index).padStart(6,'0')}.${mediaExtension(name,mime)}`;
  files.push({name:path,blob});manifest.files.push({reference,path,name:name||path.split('/').pop(),mime:mime||blob.type||'application/octet-stream',size:blob.size});
 }
 files.push({name:'workspace.json',blob:new Blob([JSON.stringify({app:'zhixing-workspace',version:4,exportedAt:new Date().toISOString(),state:snapshot},null,2)],{type:'application/json'})});
 files.push({name:'manifest.json',blob:new Blob([JSON.stringify(manifest,null,2)],{type:'application/json'})});
 const zip=await archive.create(files);downloadBlob(zip,`zhixing-workspace-full-backup-${todayStr()}.zip`);
 showToast(`完整备份已生成，包含 ${references.length} 个附件对象。`);
}
async function importFullBackup(arrayBuffer){
 const archive=window.ZhixingBackupArchive,store=window.ZhixingMediaStore;if(!archive||!store)throw new Error('完整备份模块未加载。');
 if(workspaceRecovery.active&&typeof workspaceRecovery.raw==='string'&&!workspaceRecovery.originalExported)throw new Error('请先下载原始本地数据，再导入完整备份。');
 const entries=await archive.read(arrayBuffer);const workspaceBlob=entries.get('workspace.json'),manifestBlob=entries.get('manifest.json');
 if(!workspaceBlob||!manifestBlob)throw new Error('ZIP 缺少 workspace.json 或 manifest.json，不能作为知行台完整备份导入。');
 const payload=JSON.parse(await workspaceBlob.text()),manifest=JSON.parse(await manifestBlob.text());
 if(payload.app!=='zhixing-workspace'||manifest.format!=='zhixing-full-backup-v1'||!Array.isArray(manifest.files))throw new Error('完整备份版本或应用标识不匹配。');
 if(Number.isInteger(manifest.workspaceVersion)&&manifest.workspaceVersion>4)throw new Error(`完整备份工作区版本 v${manifest.workspaceVersion} 高于当前客户端 v4；请升级后再导入。`);
 if(manifest.files.length>10000)throw new Error('完整备份附件数量超过 10,000 个安全上限。');
 const incoming=window.EmbeddedWorkspaceSchema.unwrapBackup(payload);const normalized=preserveLocalRoadmapKnowledgeCard(normalizeWorkspaceState(incoming,true),state);
 const mapping=new Map(),createdIds=[],archivePaths=new Set();
 try{
  const references=new Set(collectNoteMediaReferences(normalized));
  const validReference=reference=>/^zhixing-media:\/\/[a-z0-9-]{8,80}$/i.test(reference)||/^supabase-storage:\/\/knowledge-media\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/[a-z0-9][a-z0-9._-]{0,159}$/i.test(reference);
  const allowedMimes=new Set(['image/png','image/jpeg','image/gif','image/webp','image/avif','image/bmp','application/pdf','text/plain','text/csv','text/markdown','application/json','application/zip','application/gzip','application/octet-stream','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.openxmlformats-officedocument.presentationml.presentation','application/msword','application/vnd.ms-excel','application/vnd.ms-powerpoint']);
  if(manifest.files.length!==references.size)throw new Error('完整备份媒体清单与工作区附件引用数量不一致。');
  for(const item of manifest.files){
   if(!item||typeof item.reference!=='string'||!validReference(item.reference)||!references.has(item.reference)||typeof item.path!=='string'||!/^media\/[a-z0-9][a-z0-9._-]{0,159}$/i.test(item.path))throw new Error('完整备份媒体清单格式错误或包含不受支持的引用。');
   if(mapping.has(item.reference)||archivePaths.has(item.path))throw new Error('完整备份包含重复的附件引用或文件路径。');
   const blob=entries.get(item.path);if(!blob)throw new Error('完整备份缺少媒体文件：'+item.path);
   if(!Number.isInteger(Number(item.size))||Number(item.size)!==blob.size)throw new Error('附件大小校验失败：'+item.path);
   const mime=String(item.mime||'application/octet-stream').toLowerCase().split(';')[0];if(!allowedMimes.has(mime))throw new Error('完整备份包含不支持的附件 MIME 类型：'+mime);
   const saved=await store.put(blob,{name:item.name||item.path.split('/').pop(),mime});
   mapping.set(item.reference,saved.reference);archivePaths.add(item.path);createdIds.push(saved.id);
  }
  for(const reference of references)if(!mapping.has(reference))throw new Error('完整备份没有包含工作区引用的附件：'+reference);
  const remapped=replaceWorkspaceMediaReferences(normalized,mapping);
  normalized.records=remapped.records;normalized.resources=remapped.resources;normalized.notes=remapped.notes;
  if(!confirm(`将导入 ${normalized.records.length} 条记录、${normalized.resources.length} 个资源、${normalized.notes.length} 张知识卡片及 ${mapping.size} 个附件，并替换当前工作区。是否继续？`)){
   for(const id of createdIds)await store.remove(id);return;
  }
  const previous=state;clearPendingDeleteUndo();state=normalized;
  if(workspaceRecovery.active){
   try{localStorage.setItem(STORAGE_KEY,JSON.stringify(normalized));}
   catch(error){state=previous;throw new Error('附件已写入本机，但浏览器无法保存工作区索引；原始工作区仍保留。'+String(error&&error.message||error));}
   workspaceRecovery={active:false,raw:null,reason:'',originalExported:false};clearPendingDeleteUndo();notifyEmbeddedSyncLocalSave();
  }else if(!save()){state=previous;throw new Error('浏览器无法保存导入工作区；当前原始工作区未被覆盖。');}
  cleanupReplacedWorkspaceMedia(previous,normalized).catch(error=>console.warn('[ZhixingWorkspace] Replaced workspace media cleanup deferred.',error));
  pruneLocalMediaStoreForWorkspace(normalized).catch(error=>console.warn('[ZhixingWorkspace] Local media pruning deferred.',error));
  ui={...ui,page:'dashboard',modal:null};renderApp();showToast(`完整备份导入成功，已恢复 ${mapping.size} 个附件。`);
 }catch(error){for(const id of createdIds){try{await store.remove(id);}catch(_){}}throw error;}
}
function importData(text){try{
 if(typeof text!=='string')throw new Error('备份文件格式不正确。');
 const parsed=JSON.parse(text);
 const incoming=window.EmbeddedWorkspaceSchema&&typeof window.EmbeddedWorkspaceSchema.unwrapBackup==='function'
  ?window.EmbeddedWorkspaceSchema.unwrapBackup(parsed)
  :(Object.prototype.hasOwnProperty.call(parsed||{},'state')?(isPlainObject(parsed.state)?parsed.state:(()=>{throw new Error('备份文件包含无效的 state 字段。');})()):parsed);
 if(!isPlainObject(incoming))throw new Error('文件结构不匹配');
 if(workspaceRecovery.active&&typeof workspaceRecovery.raw==='string'&&!workspaceRecovery.originalExported)throw new Error('请先下载原始本地数据，再导入备份。');
 const normalized=preserveLocalRoadmapKnowledgeCard(normalizeWorkspaceState(incoming,true),state);
 if(!confirm('导入备份会覆盖当前浏览器中的工作区数据，建议先导出当前数据。JSON 不包含附件二进制；有附件请使用完整 ZIP。是否继续？'))return;
 const previousWorkspace=state;
 const wasRecovery=workspaceRecovery.active;
 clearPendingDeleteUndo();
 if(wasRecovery){
  try{localStorage.setItem(STORAGE_KEY,JSON.stringify(normalized));}
  catch(storageError){throw new Error('备份已通过结构校验，但浏览器无法写入本地存储；原始数据仍保留。'+String(storageError&&storageError.message||storageError));}
  state=normalized;workspaceRecovery={active:false,raw:null,reason:'',originalExported:false};clearPendingDeleteUndo();
  notifyEmbeddedSyncLocalSave();
 }else{
  const previousState=state;state=normalized;
  if(!save()){state=previousState;return;}
 }
 cleanupReplacedWorkspaceMedia(previousWorkspace,normalized).catch(error=>console.warn('[ZhixingWorkspace] Replaced workspace media cleanup deferred.',error));
 pruneLocalMediaStoreForWorkspace(normalized).catch(error=>console.warn('[ZhixingWorkspace] Local media pruning deferred.',error));
 ui={...ui,page:'dashboard',modal:null};renderApp();showToast('数据导入成功');
 migrateLegacyInlineMediaToIndexedDB().then(result=>{if(result.migrated)showToast(`已将 ${result.migrated} 个历史附件迁移到本机附件仓库。`);}).catch(error=>showToast('历史附件迁移暂未完成，原始内容仍保留：'+String(error&&error.message||error)));
 }catch(e){showToast('导入失败：'+String(e&&e.message||'备份结构无效；当前原始数据未被覆盖。'));}}
function dataUrlToBlob(dataUrl){
 const match=/^data:([^;,]+);base64,([a-z0-9+/=]+)$/i.exec(String(dataUrl||''));if(!match)throw new Error('历史附件 Data URL 格式不受支持。');
 const binary=atob(match[2]);const bytes=new Uint8Array(binary.length);for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
 return new Blob([bytes],{type:match[1].toLowerCase()});
}
async function migrateLegacyInlineMediaToIndexedDB(){
 const store=window.ZhixingMediaStore;if(!store||!Array.isArray(state.notes))return {migrated:0};
 const candidates=state.notes.filter(note=>typeof note.content==='string'&&/(?:src|href)\s*=\s*["']data:[^"']+base64,/i.test(note.content));
 if(!candidates.length)return {migrated:0};
 await store.open();const previous=state.notes.map(note=>({id:note.id,content:note.content}));const cache=new Map();const createdIds=[];let migrated=0;
 try{
  for(const note of candidates){
   const doc=new DOMParser().parseFromString(String(note.content||''),'text/html');
   const nodes=Array.from(doc.body.querySelectorAll('img[src^="data:"],a.rich-attachment[href^="data:"]'));
   for(const node of nodes){
    const attr=node.tagName==='IMG'?'src':'href';const dataUrl=node.getAttribute(attr)||'';if(!dataUrl.startsWith('data:'))continue;
    let reference=cache.get(dataUrl);
    if(!reference){const blob=dataUrlToBlob(dataUrl);const saved=await store.put(blob,{name:node.getAttribute('download')||node.getAttribute('alt')||'历史附件',mime:blob.type||'application/octet-stream'});reference=saved.reference;createdIds.push(saved.id);cache.set(dataUrl,reference);}
    node.setAttribute(attr,reference);node.removeAttribute('data-storage-ref');node.removeAttribute('data-local-media-ref');migrated++;
   }
   note.content=sanitizeKnowledgeHtml(doc.body.innerHTML);
  }
  if(!save())throw new Error('本地工作区暂时无法写回媒体引用；原有附件正文已保留。');
  return {migrated};
 }catch(error){
  for(const old of previous){const note=state.notes.find(item=>item.id===old.id);if(note)note.content=old.content;}
  for(const id of createdIds){try{await store.remove(id);}catch(_){}}
  throw error;
 }
}
function ensureRoadmapKnowledgeCard(){
 if(workspaceRecovery.active)return;
 const existing=state.notes.find(note=>note.id===ROADMAP_NOTE_ID);if(existing){try{localStorage.setItem(ROADMAP_SEEDED_KEY,'1');}catch(_){}return;}
 try{if(localStorage.getItem(ROADMAP_SEEDED_KEY)==='1')return;}catch(_){}
 const now=new Date().toISOString();
 const content=`<h2>优化目标</h2><p>以数据安全、可靠存储和可维护性为优先，逐步将知行台建设为长期使用的工作、学习、生活一体化个人工作台。</p><h2>第一阶段：数据安全与可靠性（V21.0.5 完成，V21.0.6 上传增强）</h2><ol><li>增加未来 Schema 版本防降级：高于当前客户端的数据禁止导入和覆盖，旧版本只能执行明确迁移。</li><li>附件大小限制与正文校验统一；二进制附件转入 IndexedDB，工作区正文只保存稳定引用；云端附件使用 Supabase Storage。</li><li>改进 Storage 两阶段删除：先进入延迟回收队列，等待期后再次检查本机、云端、撤销记录和活动编辑器引用，再执行删除。</li><li>实现完整媒体备份恢复：JSON/工作区索引与图片、附件二进制一并打包，支持跨 Supabase 项目迁移。</li></ol><h2>第二阶段：底层架构升级</h2><ol><li>拆分 app.js，建立清晰的模块边界与依赖关系。</li><li>按功能拆分 CSS，统一主题变量、组件样式和响应式规则。</li><li>建立统一 Repository 数据访问层，隔离界面、业务逻辑与存储实现。</li><li>逐步优化多设备冲突处理与记录级同步。</li><li>增加部署版本、脚本版本和数据 Schema 的一致性校验。</li></ol><h2>第三阶段：核心功能升级</h2><ol><li>将总览升级为今日行动中心，突出重点事项、待办和下一步。</li><li>日常记录增加轻量任务管理能力，按工作、学习、生活提供按需扩展字段。</li><li>增强资源收藏与知识库的筛选、全文检索和关联能力。</li><li>增加项目、目标、进度与记录之间的关联关系。</li><li>继续改进移动端布局和高频操作体验。</li></ol><h2>第四阶段：长期体验提升</h2><ol><li>持续评估富文本编辑器底层方案，优先保证旧内容兼容、可恢复和数据可迁移。</li><li>增加跨模块关联检索与知识发现能力。</li><li>完善本地自动备份、恢复提醒和数据完整性检测。</li><li>增加个人复盘、趋势统计和长期成长分析。</li></ol><p><strong>实施原则：</strong>先保障数据完整性和可恢复性，再做架构升级，最后扩展产品能力；所有破坏性存储变更都必须有迁移、校验和回滚路径。</p>`;
 state.notes.unshift({id:ROADMAP_NOTE_ID,title:'知行台四阶段优化路线图',category:'工程规划',content,createdAt:now,updatedAt:now,custom:true});
 if(save()){try{localStorage.setItem(ROADMAP_SEEDED_KEY,'1');}catch(_){} }
 else state.notes.shift();
}
function preserveLocalRoadmapKnowledgeCard(targetWorkspace,sourceWorkspace=state){
 if(!targetWorkspace||!Array.isArray(targetWorkspace.notes))return targetWorkspace;
 const existing=Array.isArray(sourceWorkspace?.notes)?sourceWorkspace.notes.find(note=>note&&note.id===ROADMAP_NOTE_ID):null;
 if(existing&&!targetWorkspace.notes.some(note=>note&&note.id===ROADMAP_NOTE_ID))targetWorkspace.notes.unshift(JSON.parse(JSON.stringify(existing)));
 return targetWorkspace;
}
async function initializeWorkspace(){
 let restoredUndo=false;
 if(!workspaceRecovery.active){
  try{const result=await migrateLegacyInlineMediaToIndexedDB();if(result.migrated)console.info(`[ZhixingWorkspace] Migrated ${result.migrated} legacy inline media references to IndexedDB.`);}
  catch(error){console.warn('[ZhixingWorkspace] Legacy media migration was deferred; original content was retained.',error);}
  ensureRoadmapKnowledgeCard();
  // Restore valid undo snapshots before pruning IndexedDB, otherwise a media
  // object needed by the 10-second Undo window could be mistaken for an orphan.
  restoredUndo=restorePendingDeleteUndo();
  try{const pruned=await pruneLocalMediaStoreForWorkspace(state);if(pruned.deleted)console.info(`[ZhixingWorkspace] Pruned ${pruned.deleted} orphaned local media objects (${pruned.bytes} bytes).`);}catch(error){console.warn('[ZhixingWorkspace] Local media maintenance was deferred.',error);}
  await cleanupStaleRichDraftMediaOnStartup();
 }
 renderApp();if(restoredUndo)renderUndoToasts();
}

function resetWorkspaceFromRecovery(){
 if(!workspaceRecovery.active)return;
 if(typeof workspaceRecovery.raw==='string'&&!workspaceRecovery.originalExported){showToast('请先下载原始本地数据，再执行重置。');return;}
 if(!confirm('这会用全新的初始工作区覆盖当前损坏数据。请确认已经下载原始数据或拥有其他备份。确定继续吗？'))return;
 const clean=defaultState();
 try{localStorage.setItem(STORAGE_KEY,JSON.stringify(clean));}
 catch(e){showToast('初始化失败：浏览器无法写入本地存储，原始数据未被覆盖。');return;}
 state=clean;workspaceRecovery={active:false,raw:null,reason:'',originalExported:false};clearPendingDeleteUndo();
 notifyEmbeddedSyncLocalSave();
 ui={page:'dashboard',recordFilter:'全部',resourceFilter:'全部',knowledgeCategory:'',query:'',modal:null,recordId:null,recordModalMode:'view',recordDraftDomain:'学习',recordDraftDate:'',recordMonth:todayStr().slice(0,7),recordSelectedDate:todayStr()};
 renderApp();showToast('已创建全新的初始工作区。');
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
function updateRichEditorHidden(editor){const form=editor&&editor.closest('form');const hidden=form&&(form.querySelector('textarea[name="content"]'));if(hidden)hidden.value=sanitizeKnowledgeHtml(editor.innerHTML);}
function syncRichEditorSoon(editor){if(!editor)return;requestAnimationFrame(()=>syncRichEditorToolbar(editor));}
function richApplyBlockFormat(editor,requestedTag){
 const tag=String(requestedTag||'P').replace(/[<>]/g,'').toUpperCase();
 if(!editor||!['P','H1','H2','H3','H4','BLOCKQUOTE','PRE'].includes(tag))return false;
 const selection=window.getSelection();
 let range=selection&&selection.rangeCount&&editor.contains(selection.anchorNode)&&editor.contains(selection.focusNode)?selection.getRangeAt(0).cloneRange():null;
 if(!range){const saved=editor._richSavedRange||richEditorSavedRange;if(saved&&saved.commonAncestorContainer&&editor.contains(saved.commonAncestorContainer))range=saved.cloneRange();}
 if(!range)return false;
 const selector='p,h1,h2,h3,h4,h5,h6,blockquote,pre,div';
 let blocks=[];
 if(range.collapsed){let node=range.startContainer;node=node&&node.nodeType===1?node:node&&node.parentElement;const block=node&&node.closest?node.closest(selector):null;if(block&&block!==editor&&editor.contains(block))blocks=[block];}
 else{
  const candidates=Array.from(editor.querySelectorAll(selector)).filter(block=>{try{return range.intersectsNode(block);}catch(_){return false;}});
  blocks=candidates.filter(block=>!candidates.some(other=>other!==block&&block.contains(other)));
 }
 if(!blocks.length)return false;
 const replacements=new Map();let changed=false;
 for(const block of blocks){
  if(!block.isConnected)continue;
  if(tag==='BLOCKQUOTE'){
   if(block.tagName==='BLOCKQUOTE'||block.closest('blockquote'))continue;
   const quote=document.createElement('blockquote');
   if(block.hasAttribute('style'))quote.setAttribute('style',block.getAttribute('style'));
   block.replaceWith(quote);quote.appendChild(block);changed=true;
   continue;
  }
  if(block.tagName===tag)continue;
  const replacement=document.createElement(tag.toLowerCase());
  for(const attribute of Array.from(block.attributes))replacement.setAttribute(attribute.name,attribute.value);
  const parent=block.parentNode;if(!parent)continue;
  parent.replaceChild(replacement,block);
  while(block.firstChild)replacement.appendChild(block.firstChild);
  replacements.set(block,replacement);changed=true;
 }
 if(!changed)return true;
 // A collapsed caret may be anchored on an empty block element rather than a
 // text node. Remap that boundary to the replacement so focus/selection survive.
 const remap=(container,offset)=>{
  const replacement=replacements.get(container);
  return replacement?{container:replacement,offset:Math.min(offset,replacement.childNodes.length)}:{container,offset};
 };
 try{
  const start=remap(range.startContainer,range.startOffset),end=remap(range.endContainer,range.endOffset);
  range.setStart(start.container,start.offset);range.setEnd(end.container,end.offset);
  if(selection){selection.removeAllRanges();selection.addRange(range);}
  editor._richSavedRange=range.cloneRange();richEditorSavedRange=editor._richSavedRange;
 }catch(_){editor._richSavedRange=null;richEditorSavedRange=null;}
 return true;
}
async function resolveRichStorageReferences(rootNode=document){
 const api=window.EmbeddedSync,store=window.ZhixingMediaStore;if(!rootNode)return;
 const selector='img[src^="supabase-storage://"],a.rich-attachment[href^="supabase-storage://"],img[data-storage-ref],a.rich-attachment[data-storage-ref]';
 const nodes=[];if(rootNode.nodeType===1&&rootNode.matches&&rootNode.matches(selector))nodes.push(rootNode);
 if(rootNode.querySelectorAll)nodes.push(...rootNode.querySelectorAll(selector));
 for(const node of nodes){
  const isAttachment=node.tagName==='A';const attr=isAttachment?'href':'src';
  const reference=node.getAttribute('data-storage-ref')||node.getAttribute(attr)||'';
  if(!reference.startsWith('supabase-storage://')||node.getAttribute('data-storage-resolved')===reference)continue;
  try{
   let url='';
   // Retain a local binary cache even after the first cloud migration, so the
   // same device can still preview/download media while offline or signed out.
   if(store){const record=await store.getByReference(reference);if(record&&record.blob){if(!localMediaObjectUrls.has(reference))localMediaObjectUrls.set(reference,URL.createObjectURL(record.blob));url=localMediaObjectUrls.get(reference);}}
   if(!url&&api&&typeof api.resolveMediaUrl==='function')url=await api.resolveMediaUrl(reference,isAttachment,isAttachment?(node.getAttribute('download')||'download'):undefined);
   if(!url||!node.isConnected||((node.getAttribute('data-storage-ref')||node.getAttribute(attr))!==reference))continue;
   node.setAttribute('data-storage-ref',reference);node.setAttribute(attr,url);node.setAttribute('data-storage-resolved',reference);
  }catch(error){console.warn('[ZhixingWorkspace] Storage media could not be resolved.',error);}
 }
}
async function resolveLocalMediaReferences(rootNode=document){
 const store=window.ZhixingMediaStore;if(!store||!rootNode)return;
 const selector='img[src^="zhixing-media://"],a.rich-attachment[href^="zhixing-media://"],img[data-local-media-ref],a.rich-attachment[data-local-media-ref]';
 const nodes=[];if(rootNode.nodeType===1&&rootNode.matches&&rootNode.matches(selector))nodes.push(rootNode);
 if(rootNode.querySelectorAll)nodes.push(...rootNode.querySelectorAll(selector));
 for(const node of nodes){
  const isAttachment=node.tagName==='A';const attr=isAttachment?'href':'src';
  const reference=node.getAttribute('data-local-media-ref')||node.getAttribute(attr)||'';
  if(!reference.startsWith('zhixing-media://')||node.getAttribute('data-local-media-resolved')===reference)continue;
  try{
   const record=await store.getByReference(reference);
   if(!record||!record.blob)continue;
   if(!localMediaObjectUrls.has(reference))localMediaObjectUrls.set(reference,URL.createObjectURL(record.blob));
   if(!node.isConnected||((node.getAttribute('data-local-media-ref')||node.getAttribute(attr))!==reference))continue;
   node.setAttribute('data-local-media-ref',reference);node.setAttribute(attr,localMediaObjectUrls.get(reference));node.setAttribute('data-local-media-resolved',reference);
  }catch(error){console.warn('[ZhixingWorkspace] Local media could not be resolved.',error);}
 }
}
function revokeLocalMediaObjectUrl(reference){const url=localMediaObjectUrls.get(reference);if(url){URL.revokeObjectURL(url);localMediaObjectUrls.delete(reference);}}

function clearResolvedRichStorageReferences(){
 const lightbox=document.getElementById('rich-media-lightbox');if(lightbox)lightbox.remove();
 document.querySelectorAll('img[data-storage-ref],a.rich-attachment[data-storage-ref]').forEach(node=>{
  const reference=node.getAttribute('data-storage-ref');if(!reference||!reference.startsWith('supabase-storage://'))return;
  node.setAttribute(node.tagName==='A'?'href':'src',reference);node.removeAttribute('data-storage-resolved');
 });
}
if(typeof MutationObserver!=='undefined'){
 const richStorageObserver=new MutationObserver(records=>{for(const record of records)for(const node of record.addedNodes)if(node.nodeType===1){resolveRichStorageReferences(node);resolveLocalMediaReferences(node);}});
 richStorageObserver.observe(document.body||document.documentElement,{childList:true,subtree:true});
}
// Private signed URLs expire. Refresh attachment links at the moment of download,
// and retry a failed signed image URL once without persisting the temporary URL.
document.addEventListener('click',function(e){
 const link=e.target.closest('a.rich-attachment[data-storage-ref]');if(!link)return;
 const reference=link.getAttribute('data-storage-ref')||'';const api=window.EmbeddedSync;
 if(!reference.startsWith('supabase-storage://')||!api||typeof api.resolveMediaUrl!=='function')return;
 e.preventDefault();
 const popup=window.open('about:blank','_blank');if(popup)popup.opener=null;
 api.resolveMediaUrl(reference,true,link.getAttribute('download')||'download',true).then(url=>{
  if(popup&&!popup.closed)popup.location.href=url;else window.location.assign(url);
 }).catch(error=>{
  if(popup&&!popup.closed)popup.close();
  showToast('附件下载链接刷新失败：'+String(error&&error.message||error||'请检查网络与登录状态。'));
 });
},true);
document.addEventListener('error',function(e){
 const image=e.target;if(!image||image.tagName!=='IMG'||!image.hasAttribute('data-storage-ref'))return;
 const reference=image.getAttribute('data-storage-ref')||'';const source=image.getAttribute('src')||'';const api=window.EmbeddedSync;
 if(!reference.startsWith('supabase-storage://')||!/^https:\/\//i.test(source)||!source.includes('/storage/v1/object/sign/')||!api||typeof api.resolveMediaUrl!=='function')return;
 if(image.getAttribute('data-storage-refresh-attempted')===reference)return;
 image.setAttribute('data-storage-refresh-attempted',reference);
 api.resolveMediaUrl(reference,false,undefined,true).then(url=>{
  if(image.isConnected&&(image.getAttribute('data-storage-ref')||'')===reference){image.setAttribute('src',url);image.addEventListener('load',()=>image.removeAttribute('data-storage-refresh-attempted'),{once:true});}
 }).catch(error=>console.warn('[ZhixingWorkspace] Expired image URL could not be refreshed.',error));
},true);
document.addEventListener('selectionchange',rememberRichEditorSelection);
document.addEventListener('focusin',e=>{const editor=richEditorFromNode(e.target);if(editor)syncRichEditorSoon(editor);});
document.addEventListener('input',e=>{const editor=richEditorFromNode(e.target);if(editor){updateRichEditorHidden(editor);syncRichEditorSoon(editor);}});
document.addEventListener('keyup',e=>{const editor=richEditorFromNode(e.target);if(editor)syncRichEditorSoon(editor);});
document.addEventListener('mouseup',e=>{const editor=richEditorFromNode(e.target);if(editor)syncRichEditorSoon(editor);});
document.addEventListener('mousedown',function(e){if(e.target.closest('[data-rich-command],[data-rich-insert],[data-rich-action]'))e.preventDefault();});
document.addEventListener('click',function(e){const action=e.target.closest('[data-rich-action]');const btn=e.target.closest('[data-rich-command]');if(!action&&!btn)return;const target=action||btn;const wrap=target.closest('.rich-editor-shell');const editor=wrap&&wrap.querySelector('[data-rich-editor]');if(!editor)return;restoreRichEditorSelection(editor);editor.focus();if(action){if(action.dataset.richAction==='link'){const url=window.prompt('输入链接地址（https://…）');if(url&&/^https?:\/\//i.test(url.trim())){const label=window.prompt('链接显示文字（可留空使用选中文字）')||'';if(label){replaceSelectionWithHtml(editor,`<a href="${esc(url.trim())}">${esc(label)}</a>`);}else{restoreRichEditorSelection(editor);document.execCommand('createLink',false,url.trim());}}else if(url)showToast('链接必须以 http:// 或 https:// 开头。');}else if(action.dataset.richAction==='table'){const rows=Math.max(1,Math.min(12,Number(window.prompt('表格行数（1–12）','3'))||3));const cols=Math.max(1,Math.min(8,Number(window.prompt('表格列数（1–8）','3'))||3));let html='<table class="rich-content-table" style="width:100%;border-collapse:collapse;margin:12px 0"><tbody>';for(let r=0;r<rows;r++){html+='<tr>';for(let c=0;c<cols;c++)html+=`<${r===0?'th':'td'} style="border:1px solid #dbe5d9;padding:8px;min-width:50px">${r===0?'表头':'单元格'}</${r===0?'th':'td'}>`;html+='</tr>';}html+='</tbody></table><p><br></p>';replaceSelectionWithBlockHtml(editor,html);}}else{try{const markIndent=btn.dataset.richCommand==='indent';document.execCommand(btn.dataset.richCommand,false,btn.dataset.richValue||null);if(markIndent){editor.querySelectorAll('blockquote').forEach(block=>{const leftMargin=parseInt(block.style.marginLeft||'0',10);const nativeIndent=(block.style.borderStyle==='none'||block.style.border==='none')&&(!block.style.padding||block.style.padding==='0px')&&leftMargin>0;if(nativeIndent)block.classList.add('rich-plain-indent');});}}catch(_){}}updateRichEditorHidden(editor);rememberRichEditorSelection();syncRichEditorSoon(editor);});
document.addEventListener('change',function(e){
 const select=e.target.closest('[data-rich-select]');if(!select)return;
 const wrap=select.closest('.rich-editor-shell');const editor=wrap&&wrap.querySelector('[data-rich-editor]');if(!editor)return;
 const cmd=select.dataset.richSelect;const value=select.value;
 if(cmd==='formatBlock'&&!value)return;if(cmd==='hiliteColor'&&!value)return;
 restoreRichEditorSelection(editor);
 if(cmd==='hiliteColor'){
  try{
   document.execCommand('styleWithCSS',false,true);
   const applied=document.execCommand('hiliteColor',false,value);
   if(!applied)document.execCommand('backColor',false,value);
  }catch(_){}finally{
   // Do not leave styleWithCSS enabled: that changes later bold/italic/strike
   // commands into inline CSS spans, which older serializers may discard.
   try{document.execCommand('styleWithCSS',false,false);}catch(_){}
  }
 }else if(cmd==='formatBlock'){
  // Replace only the block wrapper; keep every inline run (including mixed
  // font sizes) byte-for-byte intact instead of letting execCommand rebuild it.
  if(!richApplyBlockFormat(editor,value)){try{document.execCommand(cmd,false,value);}catch(_){}}
 }else{
  try{document.execCommand(cmd,false,value);}catch(_){}
 }
 updateRichEditorHidden(editor);rememberRichEditorSelection();syncRichEditorSoon(editor);
});
document.addEventListener('input',function(e){const width=e.target.closest('[data-knowledge-width]');if(width){scheduleKnowledgeDetailWidth(width.value);return;}const editor=e.target.closest('[data-rich-editor]');if(editor)updateRichEditorHidden(editor);});
document.addEventListener('change',function(e){const width=e.target.closest('[data-knowledge-width]');if(width){setKnowledgeDetailWidth(width.value,true);}});
let richPointerResize=null;
document.addEventListener('pointerdown',function(e){const frame=e.target.closest('.rich-editor-surface .rich-image-frame');if(!frame)return;const rect=frame.getBoundingClientRect();if(e.clientX<rect.right-26||e.clientY<rect.bottom-26)return;richPointerResize={frame,startX:e.clientX,startY:e.clientY,startW:rect.width,startH:rect.height,pointerId:e.pointerId,moved:false};window.__richResizeRecentFrame=null;try{frame.setPointerCapture(e.pointerId);}catch(_){}document.documentElement.style.userSelect='none';e.preventDefault();e.stopPropagation();},true);
document.addEventListener('pointermove',function(e){const drag=richPointerResize;if(!drag||drag.pointerId!==e.pointerId)return;const editor=drag.frame.closest('[data-rich-editor]');const maxWidth=Math.max(100,Math.min(1800,(editor?.clientWidth||720)-20));const maxHeight=Math.max(80,Math.min(1400,(editor?.clientHeight||480)*2));const width=Math.max(90,Math.min(maxWidth,drag.startW+e.clientX-drag.startX));const height=Math.max(60,Math.min(maxHeight,drag.startH+e.clientY-drag.startY));drag.frame.style.width=Math.round(width)+'px';drag.frame.style.height=Math.round(height)+'px';if(Math.abs(e.clientX-drag.startX)+Math.abs(e.clientY-drag.startY)>4)drag.moved=true;e.preventDefault();},true);
function finishRichPointerResize(e){const drag=richPointerResize;if(!drag||e.pointerId!==drag.pointerId)return;richPointerResize=null;document.documentElement.style.userSelect='';if(drag.moved){window.__richResizeRecentFrame=drag.frame;window.__richResizeRecentAt=Date.now();const editor=drag.frame.closest('[data-rich-editor]');if(editor)updateRichEditorHidden(editor);}}
document.addEventListener('pointerup',finishRichPointerResize,true);document.addEventListener('pointercancel',finishRichPointerResize,true);
document.addEventListener('click',function(e){const resized=window.__richResizeRecentFrame;if(resized&&Date.now()-(window.__richResizeRecentAt||0)<500&&e.target.closest('.rich-image-frame')===resized){e.preventDefault();e.stopPropagation();window.__richResizeRecentFrame=null;return;}const button=e.target.closest('[data-rich-insert]');if(button){e.preventDefault();const wrap=button.closest('.rich-editor-shell'),editor=wrap?.querySelector('[data-rich-editor]');if(editor){rememberRichEditorSelection();const input=wrap.querySelector(`[data-rich-file-input="${button.dataset.richInsert}"]`);if(input)input.click();}return;}const image=e.target.closest('.rich-image-frame img,.knowledge-rich-content img,.knowledge-plain-content img');if(image){e.preventDefault();e.stopPropagation();openMediaLightbox(image.currentSrc||image.src,image.alt||image.title||'图片预览');}},true);
document.addEventListener('change',function(e){const input=e.target.closest('[data-rich-file-input]');if(input&&input.files&&input.files[0])insertRichMediaFile(input,input.files[0]);});
window.addEventListener('keydown',function(e){if(e.key==='Escape'){const lightbox=document.getElementById('rich-media-lightbox');if(lightbox){closeMediaLightbox(lightbox);e.preventDefault();e.stopImmediatePropagation();}}},true);


document.addEventListener('click',function(e){const undo=e.target.closest('[data-action="undo-delete"]');if(undo){e.preventDefault();e.stopPropagation();undoLastDelete(undo.dataset.undoId||null);return;}const finalize=e.target.closest('[data-action="finalize-delete"]');if(finalize){e.preventDefault();e.stopPropagation();finalizeDeleteImmediately(finalize.dataset.undoId||'');}},true);
document.addEventListener('click',function(e){if(e.target&&e.target.classList&&e.target.classList.contains('modal-backdrop')){e.preventDefault();e.stopPropagation();}},true);
document.addEventListener('click',function(e){
 if(workspaceRecovery.active){
  const actionEl=e.target.closest('[data-action]');if(!actionEl)return;
  if(actionEl.dataset.action==='recovery-export-original'){
   if(typeof workspaceRecovery.raw!=='string'){showToast('浏览器没有提供可导出的原始数据副本。');return;}
   downloadText(workspaceRecovery.raw,`zhixing-workspace-original-data-${todayStr()}.json`,'application/json;charset=utf-8');workspaceRecovery.originalExported=true;renderApp();showToast('原始本地数据已导出。请妥善保存后再尝试恢复或重置。');return;
  }
  if(actionEl.dataset.action==='recovery-reset')resetWorkspaceFromRecovery();return;
 }
 const mobile=e.target.closest('#mobile-menu');if(mobile){setMobileNav(!document.getElementById('sidebar').classList.contains('open'));return;}
 if(e.target.closest('#mobile-nav-backdrop')){setMobileNav(false);return;}
 const navItem=e.target.closest('.nav-item[data-action="navigate"]');if(navItem&&window.matchMedia('(max-width: 900px)').matches)setMobileNav(false,true);
 const resourceCard=e.target.closest('.resource-card[data-resource-id]');if(resourceCard&&!e.target.closest('button,a,input,select,textarea,[data-action]')){ui.resourceId=resourceCard.dataset.resourceId;ui.resourceMode='view';ui.modal='resource-detail';renderApp();return;}
 const el=e.target.closest('[data-action]');if(!el)return;const a=el.dataset.action;
 if(hasPendingRichUpload(document.querySelector('#modal-root')||document)&&['close-modal','view-note','navigate'].includes(a)){showToast('图片或附件仍在读取/上传，请等待插入完成后再离开编辑窗口。');return;}
 if(a==='reset-knowledge-width'){setKnowledgeDetailWidth(KNOWLEDGE_DETAIL_WIDTH_DEFAULT,true);return;}
 if(a==='refresh-usage'){refreshSupabaseUsage(false);return;}
 if(a==='scan-storage'){scanStorageForCleanup();return;}
 if(a==='cleanup-storage'){cleanupStorageNow();return;}
 if(a==='restore-queued-storage'){restoreQueuedStorage(el.dataset.path||'');return;}
 if(a==='restore-all-queued-storage'){restoreAllQueuedStorage();return;}
 if(a==='delete-queued-storage-now'){deleteQueuedStorageImmediately(el.dataset.path||'');return;}
 if(a==='delete-all-queued-storage-now'){deleteAllQueuedStorageImmediately();return;}
 if(a&&a.startsWith('sync-')){const api=window.EmbeddedSync;if(!api){showToast('云同步模块尚未加载，请刷新页面后重试。');return;}const calls={'sync-sign-out':()=>api.signOut(),'sync-upload-local':()=>api.uploadLocal(),'sync-restore-cloud':()=>api.restoreCloud(),'sync-force-upload':()=>api.forceUploadLocal(),'sync-conflict-remote':()=>api.resolveConflict('remote'),'sync-conflict-local':()=>api.resolveConflict('local'),'sync-now':()=>api.syncNow(),'sync-reconnect':()=>api.reinitialise(),'sync-reset-password':()=>api.resetPassword(document.getElementById('sync-email')?.value||'')};const call=calls[a];if(call)Promise.resolve().then(call).then(()=>{if(ui.page==='settings')renderApp();}).catch(err=>{if(ui.page==='settings')renderApp();showToast('云同步操作失败：'+(err.message||err));});return;}
 if(a==='close-modal'){const draftEditor=document.querySelector('#modal-root [data-rich-editor]');ui.modal=null;ui.recordId=null;ui.resourceMode='view';renderApp();cleanupAbandonedRichDraftEditor(draftEditor).catch(error=>console.warn('[ZhixingWorkspace] Cancelled rich-media draft cleanup deferred.',error));return;}
 if(a==='view-record'){const record=state.records.find(r=>r.id===el.dataset.id);if(record?.date){ui.recordSelectedDate=record.date;ui.recordMonth=record.date.slice(0,7);}openRecord(el.dataset.id);return;}
 if(a==='view-resource'){ui.resourceId=el.dataset.id;ui.resourceMode='view';ui.modal='resource-detail';renderApp();return;}
 if(a==='edit-resource'){ui.resourceId=el.dataset.id||ui.resourceId;ui.resourceMode='edit';ui.modal='resource-detail';renderApp();return;}
 if(a==='select-record-date'){const date=el.dataset.date;if(date){ui.recordSelectedDate=date;ui.recordMonth=date.slice(0,7);renderApp();}return;}
 if(a==='record-month-prev'||a==='record-month-next'){const current=ui.recordMonth||todayStr().slice(0,7);const parts=current.split('-').map(Number);const d=new Date(parts[0],parts[1]-1+(a==='record-month-next'?1:-1),1);ui.recordMonth=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;ui.recordSelectedDate=`${ui.recordMonth}-01`;renderApp();return;}
 if(a==='open-note'){const id=el.dataset.id||el.closest('[data-note-id]')?.dataset.noteId;if(id){ui.noteId=id;ui.noteMode='view';ui.modal='knowledge-detail';renderApp();}return;}
 if(a==='view-note'){const draftEditor=document.querySelector('#modal-root [data-rich-editor]');ui.noteMode='view';renderApp();cleanupAbandonedRichDraftEditor(draftEditor).catch(error=>console.warn('[ZhixingWorkspace] Cancelled rich-media draft cleanup deferred.',error));return;}
 if(a==='edit-note'){const id=el.dataset.id||ui.noteId;if(id){ui.noteId=id;ui.noteMode='edit';ui.modal='knowledge-detail';renderApp();}return;}
 if(a==='edit-record'){ui.recordModalMode='edit';renderApp();return;}
 if(a==='cancel-record-edit'){ui.recordModalMode='view';renderApp();return;}
 if(a==='navigate'){navigate(el.dataset.page);return;}
 if(a==='open-modal'){ui.modal=el.dataset.modal;if(ui.modal==='record-create'){ui.recordDraftDomain=['工作','学习','生活'].includes(el.dataset.domain)?el.dataset.domain:'学习';ui.recordDraftDate=el.dataset.date||ui.recordSelectedDate||todayStr();}renderApp();return;}
 if(a==='knowledge-filter'){ui.knowledgeCategory=el.dataset.category||'';renderApp();return;}
 if(a==='resource-filter'){ui.resourceFilter=el.dataset.filter;renderApp();return;}
 if(a==='delete-item'){removeItem(el.dataset.type,el.dataset.id);return;}
 if(a==='export-data'){exportData();return;}
 if(a==='export-full-backup'){exportFullBackup().catch(error=>showToast('完整备份失败：'+String(error&&error.message||error)));return;}
 if(a==='reset-data'){if(confirm('确定重置吗？当前工作区中的日常记录、知识卡片、资源收藏和个人偏好都会从此浏览器删除。请先导出备份。')){const previous=state;state=defaultState();if(!save()){state=previous;return;}cleanupReplacedWorkspaceMedia(previous,state).catch(error=>console.warn('[ZhixingWorkspace] Reset media cleanup deferred.',error));pruneLocalMediaStoreForWorkspace(state).catch(error=>console.warn('[ZhixingWorkspace] Local media pruning deferred.',error));ui={page:'dashboard',recordFilter:'全部',resourceFilter:'全部',knowledgeCategory:'',query:'',modal:null,recordId:null,recordModalMode:'view',recordDraftDomain:'学习',recordDraftDate:'',recordMonth:todayStr().slice(0,7),recordSelectedDate:todayStr()};renderApp();showToast('工作区已重置');}return;}
 if(a==='search-open'){const type=el.dataset.type,id=el.dataset.id;if(type==='note'){ui.noteId=id;ui.noteMode='view';ui.modal='knowledge-detail';renderApp();}else if(type==='resource'){ui.resourceId=id;ui.resourceMode='view';ui.modal='resource-detail';ui.resourceFilter='全部';renderApp();}else if(type==='record')openRecord(id);return;}
});
document.addEventListener('submit',function(e){
 const form=e.target;if(hasPendingRichUpload(form)){e.preventDefault();showToast('图片或附件仍在读取/上传，请等待完成后再保存。');return;}
 if(form.id==='global-search'||form.id==='search-page-form'){e.preventDefault();ui.query=String(new FormData(form).get('q')||'');ui.page='search';renderApp();return;}
 const type=form.dataset.form;if(!type)return;e.preventDefault();
 if(['note','note-edit'].includes(type)){const editor=form.querySelector('[data-rich-editor]'),hidden=form.querySelector('textarea[name="content"]');if(editor&&hidden){const plain=(editor.innerText||editor.textContent||'').replace(/\u200B/g,'').trim();if(!plain&&!editor.querySelector('img,.rich-attachment')){showToast('请填写正文，或至少插入一张图片/一个附件');editor.focus();return;}hidden.value=sanitizeKnowledgeHtml(editor.innerHTML);if(!hidden.value.trim()){showToast('正文格式无法保存，请重新输入后再试');editor.focus();return;}}}
 const fd=new FormData(form);const val=k=>String(fd.get(k)||'').trim();
 if(type==='cloud-config'){const api=window.EmbeddedSync;if(!api){showToast('云同步模块尚未加载，请刷新页面后重试。');return;}api.configure(val('url'),val('publishableKey')).then(()=>{renderApp();showToast('Supabase 连接配置已保存。');}).catch(err=>{renderApp();showToast('连接配置失败：'+(err.message||err));});return;}
 if(type==='cloud-auth'){const api=window.EmbeddedSync;if(!api){showToast('云同步模块尚未加载，请刷新页面后重试。');return;}const intent=e.submitter&&e.submitter.value==='signup'?'signup':'signin';api.signIn(val('email'),String(fd.get('password')||''),intent).then(()=>{renderApp();showToast(intent==='signup'?'注册流程已提交；如需邮箱验证请先查收邮件。':'登录请求已完成，正在检查云端数据。');}).catch(err=>{renderApp();showToast('账号操作失败：'+(err.message||err));});return;}
 if(type==='cloud-password-update'){const api=window.EmbeddedSync;if(!api){showToast('云同步模块尚未加载，请刷新页面后重试。');return;}const password=String(fd.get('password')||''),confirmPassword=String(fd.get('confirmPassword')||'');if(password!==confirmPassword){showToast('两次输入的新密码不一致。');return;}api.updatePassword(password).then(()=>{renderApp();showToast('密码已更新。');}).catch(err=>{renderApp();showToast('密码更新失败：'+(err.message||err));});return;}
 if(type==='settings'){const previous=state.profileName;state.profileName=val('profileName')||'朋友';if(!save()){state.profileName=previous;return;}renderApp();showToast('偏好已保存');return;}
 if(type==='record-edit'){
  const record=state.records.find(item=>item.id===form.dataset.id);if(!record){showToast('找不到这条记录，请刷新后重试');return;}const title=val('title');if(!title){showToast('请填写记录标题');return;}
  const previous={...record};Object.assign(record,{title,domain:['工作','学习','生活'].includes(val('domain'))?val('domain'):'学习',date:val('date')||todayStr(),minutes:Math.max(0,Math.min(1440,Number(val('minutes'))||0)),category:val('category'),content:val('content'),next:val('next'),updatedAt:new Date().toISOString()});
  if(!save()){Object.keys(record).forEach(k=>{if(!Object.prototype.hasOwnProperty.call(previous,k))delete record[k];});Object.assign(record,previous);return;}
  ui.recordModalMode='view';ui.recordFilter='全部';ui.recordSelectedDate=record.date;ui.recordMonth=record.date.slice(0,7);renderApp();showToast('记录已更新');return;
 }
 if(type==='record'){
  const record={id:uid('record'),title:val('title'),date:val('date')||todayStr(),minutes:Math.max(0,Math.min(1440,Number(val('minutes'))||0)),domain:['工作','学习','生活'].includes(val('domain'))?val('domain'):'学习',category:val('category'),content:val('content'),next:val('next'),createdAt:new Date().toISOString()};
  if(!record.title){showToast('请填写记录标题');return;}state.records.push(record);if(!save()){state.records.pop();return;}
  ui.recordFilter='全部';ui.recordSelectedDate=record.date;ui.recordMonth=record.date.slice(0,7);ui.modal=null;ui.page='records';renderApp();showToast('记录已保存');return;
 }
 if(type==='note-edit'){
  const note=state.notes.find(item=>item.id===form.dataset.id);if(!note){showToast('找不到这张知识卡片');return;}const title=val('title');if(!title){showToast('请填写知识卡片标题');return;}
  const editor=form.querySelector('[data-rich-editor]'),hidden=form.querySelector('textarea[name="content"]');const content=sanitizeKnowledgeHtml(editor?editor.innerHTML:(hidden?hidden.value:String(fd.get('content')||'')));if(!content.trim()){showToast('正文内容为空或格式无法识别，请检查编辑内容后重试。');editor?.focus();return;}
  const previous={title:note.title,category:note.category,content:note.content,updatedAt:note.updatedAt};Object.assign(note,{title,category:val('category')||'未分类',content,updatedAt:new Date().toISOString()});if(!save()){Object.assign(note,previous);return;}ui.noteMode='view';ui.modal='knowledge-detail';renderApp();cleanupAbandonedRichDraftEditor(editor).catch(error=>console.warn('[ZhixingWorkspace] Uncommitted note-editor media cleanup deferred.',error));Promise.resolve(cleanupRemovedKnowledgeMedia(previous.content,note.content,note.id,note.updatedAt)).catch(error=>{console.warn('[ZhixingWorkspace] Removed media recovery scheduling deferred.',error);showToast('知识卡片已更新，但附件跨设备恢复队列暂未完成：'+String(error&&error.message||error||'请稍后重试。'));});showToast('知识卡片已更新');return;
 }
 if(type==='resource-edit'){
  const resource=state.resources.find(item=>item.id===form.dataset.id);if(!resource){showToast('找不到这条资源');return;}const url=safeUrl(val('url'));if(url==='#'){showToast('请输入以 http:// 或 https:// 开头的有效链接');return;}if(state.resources.some(item=>item.id!==resource.id&&safeUrl(item.url)===url)){showToast('另一条收藏已使用这个链接，请合并或更换链接');return;}
  const title=val('title');if(!title){showToast('请填写资源名称');return;}const previous={...resource};Object.assign(resource,{title,url,category:val('category')||'自定义',tag:val('tag'),desc:val('desc'),updatedAt:new Date().toISOString()});if(!save()){Object.keys(resource).forEach(k=>{if(!Object.prototype.hasOwnProperty.call(previous,k))delete resource[k];});Object.assign(resource,previous);return;}ui.resourceId=resource.id;ui.resourceMode='view';ui.modal='resource-detail';renderApp();showToast('资源已更新');return;
 }
 if(type==='resource'){
  const url=safeUrl(val('url'));if(url==='#'){showToast('请输入以 http:// 或 https:// 开头的有效链接');return;}if(state.resources.some(item=>safeUrl(item.url)===url)){showToast('这个链接已经收藏，请编辑现有资源避免重复');return;}const title=val('title');if(!title){showToast('请填写资源名称');return;}
  const resource={id:uid('resource'),title,url,category:val('category')||'自定义',tag:val('tag')||'MY RESOURCE',desc:val('desc')||'个人收藏资源。',createdAt:new Date().toISOString(),custom:true};state.resources.push(resource);if(!save()){state.resources.pop();return;}ui.modal=null;ui.resourceFilter='全部';renderApp();showToast('资源已收藏');return;
 }
 if(type==='note'){
  const editor=form.querySelector('[data-rich-editor]');const title=val('title');if(!title){showToast('请填写知识卡片标题');return;}const content=sanitizeKnowledgeHtml(editor?editor.innerHTML:val('content'));if(!content.trim()){showToast('请填写知识卡片正文');return;}
  const note={id:uid('note'),title,category:val('category')||'未分类',content,createdAt:new Date().toISOString(),custom:true};state.notes.push(note);if(!save()){state.notes.pop();return;}ui.modal=null;renderApp();cleanupAbandonedRichDraftEditor(editor).catch(error=>console.warn('[ZhixingWorkspace] Uncommitted note-editor media cleanup deferred.',error));showToast('知识卡片已保存');return;
 }
});
document.addEventListener('change',function(e){if(e.target.id==='recovery-import-file'&&e.target.files&&e.target.files[0]){if(typeof workspaceRecovery.raw==='string'&&!workspaceRecovery.originalExported){showToast('请先下载原始本地数据，再导入备份。');e.target.value='';return;}const file=e.target.files[0];const task=/\.zip$/i.test(file.name)?file.arrayBuffer().then(importFullBackup):file.text().then(importData);task.catch(error=>showToast('无法导入备份：'+String(error&&error.message||error)));e.target.value='';return;}if(e.target.id==='record-date-jump'&&/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)){ui.recordSelectedDate=e.target.value;ui.recordMonth=e.target.value.slice(0,7);renderApp();return;}if(e.target.id==='record-filter'){ui.recordFilter=e.target.value;renderApp();return;}if(e.target.id==='import-file'&&e.target.files&&e.target.files[0]){const file=e.target.files[0];const task=/\.zip$/i.test(file.name)?file.arrayBuffer().then(importFullBackup):file.text().then(importData);task.catch(error=>showToast('导入失败：'+String(error&&error.message||error)));e.target.value='';}});
document.addEventListener('keydown',function(e){const editingTarget=e.target&&e.target.closest&&e.target.closest('input,textarea,select,[contenteditable="true"],[data-rich-editor]');if((e.ctrlKey||e.metaKey)&&String(e.key).toLowerCase()==='z'&&!e.shiftKey&&pendingDeleteUndos.length&&!editingTarget&&!ui.modal){e.preventDefault();undoLastDelete();return;}if(e.key==='Escape'&&ui.modal){if(hasPendingRichUpload(document.querySelector('#modal-root')||document)){e.preventDefault();showToast('图片或附件仍在读取/上传，请等待插入完成后再关闭编辑窗口。');return;}const draftEditor=document.querySelector('#modal-root [data-rich-editor]');ui.modal=null;ui.recordId=null;renderApp();cleanupAbandonedRichDraftEditor(draftEditor).catch(error=>console.warn('[ZhixingWorkspace] Cancelled rich-media draft cleanup deferred.',error));e.preventDefault();return;}if(e.key==='Escape'&&document.getElementById('sidebar')?.classList.contains('open')){setMobileNav(false);e.preventDefault();return;}if(e.key==='Tab'&&ui.modal){const dialog=document.querySelector('#modal-root [role="dialog"]');if(dialog){const items=Array.from(dialog.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')).filter(el=>el.offsetWidth||el.offsetHeight||el.getClientRects().length);if(!items.length){e.preventDefault();dialog.focus();return;}const first=items[0],last=items[items.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();return;}if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();return;}}}if(e.key==='Tab'&&!ui.modal&&document.getElementById('sidebar')?.classList.contains('open')&&window.matchMedia('(max-width: 900px)').matches){const sidebar=document.getElementById('sidebar');const items=Array.from(sidebar.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')).filter(el=>el.offsetWidth||el.offsetHeight||el.getClientRects().length);if(items.length){const first=items[0],last=items[items.length-1];if(e.shiftKey&&(document.activeElement===first||!sidebar.contains(document.activeElement))){e.preventDefault();last.focus();return;}if(!e.shiftKey&&(document.activeElement===last||!sidebar.contains(document.activeElement))){e.preventDefault();first.focus();return;}}}if(e.key!=='Enter'&&e.key!==' ')return;const el=e.target.closest('[role="button"][tabindex="0"][data-action]');if(el&&e.target===el&&!el.matches('button,a,input,textarea,select')){e.preventDefault();el.click();return;}const resourceCard=e.target.closest('.resource-card[data-resource-id]');if(resourceCard&&e.target===resourceCard){e.preventDefault();ui.resourceId=resourceCard.dataset.resourceId;ui.resourceMode='view';ui.modal='resource-detail';renderApp();}});
window.EmbeddedLearningApp={
 getState:()=>JSON.parse(JSON.stringify(state)),
 normalizeWorkspaceState:(incoming)=>normalizeWorkspaceState(incoming,true),
 getPendingUndoMediaReferences:()=>Array.from(new Set(pendingDeleteUndos.flatMap(entry=>Array.isArray(entry.mediaCandidates)?entry.mediaCandidates:[]))),
 getActiveEditorStorageMediaReferences:()=>{const refs=new Set();document.querySelectorAll('[data-rich-editor]').forEach(editor=>collectWorkspaceStorageMediaReferences(editor.innerHTML,refs));return Array.from(refs);},
 isRecoveryMode:()=>workspaceRecovery.active,
 applyRemoteState:(incoming)=>{if(workspaceRecovery.active)throw new Error('本机工作区处于恢复保护模式，已拒绝云端覆盖。请先恢复本地数据。');if(!isPlainObject(incoming))throw new Error('云端数据结构不符合预期，已拒绝覆盖本机数据。');const normalized=preserveLocalRoadmapKnowledgeCard(normalizeWorkspaceState(incoming,true),state);const preservedUi={...ui};const scrollX=window.scrollX,scrollY=window.scrollY;const active=document.activeElement;const editing=Boolean(document.querySelector('#modal-root form')||(active&&(active.closest('form')||active.matches('input,textarea,select,[contenteditable="true"]')||active.closest('[data-rich-editor]'))));const previousState=state;clearPendingDeleteUndo();localStorage.setItem(STORAGE_KEY,JSON.stringify(normalized));state=normalized;cleanupReplacedWorkspaceMedia(previousState,normalized).catch(error=>console.warn('[ZhixingWorkspace] Remote workspace media cleanup deferred.',error));pruneLocalMediaStoreForWorkspace(normalized).catch(error=>console.warn('[ZhixingWorkspace] Remote media cache pruning deferred.',error));ui=preservedUi;if(!editing){renderApp();requestAnimationFrame(()=>window.scrollTo({left:scrollX,top:scrollY,behavior:'auto'}));}return true;},
 notify:showToast,
 onSyncStatusChanged:(syncStatus)=>{if(!(syncStatus&&syncStatus.user))clearResolvedRichStorageReferences();resolveRichStorageReferences(document);resolveLocalMediaReferences(document);const line=document.querySelector('.cloud-sync-card .sync-status-panel strong');if(line)line.textContent=syncStatus.message||'同步状态已更新';const dot=document.querySelector('.cloud-sync-card .sync-status-dot');if(dot){dot.classList.toggle('is-online',syncStatus.mode==='linked');dot.classList.toggle('is-conflict',syncStatus.mode==='conflict');}const errorLine=document.querySelector('.cloud-sync-card .sync-status-panel .sync-error-text');if(errorLine&&syncStatus.error)errorLine.textContent=syncStatus.error;if(syncStatus.mode==='password-recovery'&&ui.page!=='settings'){ui.page='settings';renderApp();return;}const active=document.activeElement;const editing=active&&active.matches&&active.matches('input,textarea,select');if(ui.page==='settings'&&!editing)renderApp();}
};
// V20.11: rich-editor toolbars are compact from first render and remain in that mode.
// Keeping one stable layout avoids scroll-state toggles, reflow and toolbar flicker.
document.addEventListener('visibilitychange',function(){if(!document.hidden&&pendingDeleteUndos.length)updateUndoToastProgress();});
initializeWorkspace();
