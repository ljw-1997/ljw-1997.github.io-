'use strict';
if(typeof window!=='undefined')window.ZHIXING_APP_VERSION='21.2.10';
const STORAGE_KEY = 'embedded-lab-workspace-v1';
const UNDO_STORAGE_KEY = 'embedded-lab-delete-undo-v2';
const LEGACY_UNDO_STORAGE_KEY = 'embedded-lab-delete-undo-v1';
const UNDO_DELETE_WINDOW_MS = 10000;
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
function defaultState(){return {version:5,profileName:'朋友',records:[],resources:[],notes:[],resourceFilter:'全部',ledgerPeople:[],ledgerCategories:[
 {id:'ledger-exp-food',name:'餐饮',type:'expense',color:'#d89b65',builtin:true},
 {id:'ledger-exp-transport',name:'交通',type:'expense',color:'#6e9bb5',builtin:true},
 {id:'ledger-exp-shopping',name:'购物',type:'expense',color:'#b78ab8',builtin:true},
 {id:'ledger-exp-housing',name:'居住',type:'expense',color:'#82a58a',builtin:true},
 {id:'ledger-exp-health',name:'医疗健康',type:'expense',color:'#d47f79',builtin:true},
 {id:'ledger-exp-entertainment',name:'休闲娱乐',type:'expense',color:'#8d91c7',builtin:true},
 {id:'ledger-exp-education',name:'学习成长',type:'expense',color:'#c6aa61',builtin:true},
 {id:'ledger-exp-other',name:'其他支出',type:'expense',color:'#9ba69f',builtin:true},
 {id:'ledger-inc-salary',name:'工资收入',type:'income',color:'#5b9b78',builtin:true},
 {id:'ledger-inc-bonus',name:'奖金',type:'income',color:'#78a9a0',builtin:true},
 {id:'ledger-inc-investment',name:'投资理财',type:'income',color:'#8c9ec7',builtin:true},
 {id:'ledger-inc-other',name:'其他收入',type:'income',color:'#b3a06b',builtin:true}
 ],ledgerItems:[],ledgerTransactions:[]};}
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
 const cleanLedgerPeople=Array.isArray(source.ledgerPeople)?source.ledgerPeople.filter(isPlainObject).map(person=>({id:String(person.id||uid('ledger-person')),name:String(person.name||'未命名记账人').slice(0,80),...(person.createdAt?{createdAt:String(person.createdAt)}:{})})):[];
 const cleanLedgerCategories=Array.isArray(source.ledgerCategories)?source.ledgerCategories.filter(isPlainObject).map(category=>({
  id:String(category.id||uid('ledger-category')),name:String(category.name||'未命名分类').slice(0,80),type:category.type==='income'?'income':'expense',
  color:/^#[0-9a-f]{6}$/i.test(String(category.color||''))?String(category.color):'#9ba69f',...(category.builtin?{builtin:true}:{})
 })):base.ledgerCategories;
 const cleanLedgerItems=Array.isArray(source.ledgerItems)?source.ledgerItems.filter(isPlainObject).map(item=>({
  id:String(item.id||uid('ledger-item')),name:String(item.name||'未命名事项').slice(0,100),type:item.type==='income'?'income':'expense',categoryId:String(item.categoryId||''),categoryName:String(item.categoryName||''),...(item.createdAt?{createdAt:String(item.createdAt)}:{})
 })):[];
 const cleanLedgerTransactions=Array.isArray(source.ledgerTransactions)?source.ledgerTransactions.filter(isPlainObject).map(item=>({
  id:String(item.id||uid('ledger-tx')),date:/^\d{4}-\d{2}-\d{2}$/.test(String(item.date||''))?String(item.date):todayStr(),type:item.type==='income'?'income':'expense',
  amountCents:Math.max(1,Math.min(1000000000000,Math.round(Number(item.amountCents)||1))),personId:String(item.personId||''),personName:String(item.personName||'未知记账人').slice(0,80),
  itemId:String(item.itemId||''),itemName:String(item.itemName||'未命名事项').slice(0,120),categoryId:String(item.categoryId||''),categoryName:String(item.categoryName||'未分类').slice(0,80),note:String(item.note||'').slice(0,2000),
  ...(item.createdAt?{createdAt:String(item.createdAt)}:{}),...(item.updatedAt?{updatedAt:String(item.updatedAt)}:{})
 })):[];
 return {version:5,profileName:typeof source.profileName==='string'?source.profileName.slice(0,60):base.profileName,
  records:cleanRecords,resources:cleanResources,notes:cleanNotes,
  resourceFilter:typeof source.resourceFilter==='string'?source.resourceFilter:'全部',ledgerPeople:cleanLedgerPeople,ledgerCategories:cleanLedgerCategories,ledgerItems:cleanLedgerItems,ledgerTransactions:cleanLedgerTransactions};
}
let workspaceRecovery={active:false,raw:null,reason:'',originalExported:false};
let workspaceLoadedFromStorage=false;
function loadState(){
 workspaceLoadedFromStorage=false;
 try{localStorage.removeItem('embedded-lab-last-reading-position-v1');}catch(_){}
 // Preserve unexpired undo entries across a same-tab reload. The undo queue is
 // transient and self-expires; clearing it here would destroy a valid undo window.
 let raw=null;
 try{raw=localStorage.getItem(STORAGE_KEY);}catch(e){workspaceRecovery={active:true,raw:null,reason:'浏览器拒绝访问 localStorage：'+String(e&&e.message||e),originalExported:false};return defaultState();}
 if(raw===null)return defaultState();
 try{
  const parsed=JSON.parse(raw);
  if(!isPlainObject(parsed))throw new Error('存储内容不是 JSON 对象。');
  const normalized=normalizeWorkspaceState(parsed,true);
  // Persist the compact schema so removed module data is physically purged locally.
  try{localStorage.setItem(STORAGE_KEY,JSON.stringify(normalized));}catch(_){}
  workspaceLoadedFromStorage=true;
  return normalized;
 }catch(e){
  workspaceRecovery={active:true,raw,reason:String(e&&e.message||e||'未知数据错误'),originalExported:false};
  return defaultState();
 }
}
let state=loadState();
let ui={page:'dashboard',recordFilter:'全部',resourceFilter:'全部',resourceTagFilter:'',knowledgeCategory:'',query:'',modal:null,recordId:null,recordModalMode:'view',recordDraftDomain:'学习',recordDraftDate:'',recordMonth:todayStr().slice(0,7),recordSelectedDate:todayStr(),ledgerRange:'month',ledgerTypeFilter:'all',ledgerPersonFilter:'all',ledgerTransactionId:null,ledgerPersonId:null,ledgerItemId:null,ledgerCategoryId:null};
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
const stagedLocalMediaReferences=new Set();
let localMediaGcPromise=null;
let localMediaGcTimer=null;
let localMediaGcTimerAt=0;
const LOCAL_MEDIA_REFERENCE_GRACE_MS=60*1000;
const MEDIA_LEASE_PREFIX='embedded-lab-media-lease-v1:';
const MEDIA_LEASE_OWNER=uid('media-tab');
const MEDIA_LEASE_TTL_MS=24*60*60*1000;
const MEDIA_LEASE_REFRESH_MS=2*60*1000;
let mediaLeaseRefreshTimer=null;
function collectCrossTabMediaLeaseReferences(){
 const references=new Set();const now=Date.now();let nextExpiry=0;
 try{
  for(let index=localStorage.length-1;index>=0;index--){
   const key=localStorage.key(index);if(!key||!key.startsWith(MEDIA_LEASE_PREFIX))continue;
   let lease=null;try{lease=JSON.parse(localStorage.getItem(key)||'null');}catch(_){}
   if(!lease||!Number.isFinite(Number(lease.expiresAt))||Number(lease.expiresAt)<=now){localStorage.removeItem(key);continue;}
   nextExpiry=!nextExpiry?Number(lease.expiresAt):Math.min(nextExpiry,Number(lease.expiresAt));
   (Array.isArray(lease.references)?lease.references:[]).forEach(reference=>{if(window.EmbeddedMediaStore?.isReference(reference))references.add(reference);});
  }
 }catch(_){}
 if(nextExpiry>now)scheduleLocalMediaGc(nextExpiry-now+500);
 return references;
}
function refreshCrossTabMediaLease(){
 const references=new Set(stagedLocalMediaReferences);
 pendingDeleteUndos.forEach(entry=>collectWorkspaceStorageMediaReferences(entry.patch,references));
 document.querySelectorAll('[data-rich-editor]').forEach(editor=>{
  collectWorkspaceStorageMediaReferences(editor.innerHTML,references);
  const session=editor.closest('.rich-editor-shell')?._richMediaSession;
  session?.uploadedRefs?.forEach(reference=>references.add(reference));
 });
 const store=window.EmbeddedMediaStore;
 const local=Array.from(references).filter(reference=>store?.isReference(reference));
 try{
  if(local.length)localStorage.setItem(MEDIA_LEASE_PREFIX+MEDIA_LEASE_OWNER,JSON.stringify({expiresAt:Date.now()+MEDIA_LEASE_TTL_MS,references:local}));
  else localStorage.removeItem(MEDIA_LEASE_PREFIX+MEDIA_LEASE_OWNER);
 }catch(_){}
 if(local.length&&!mediaLeaseRefreshTimer)mediaLeaseRefreshTimer=setInterval(refreshCrossTabMediaLease,MEDIA_LEASE_REFRESH_MS);
 if(!local.length&&mediaLeaseRefreshTimer){clearInterval(mediaLeaseRefreshTimer);mediaLeaseRefreshTimer=null;}
}
window.addEventListener('beforeunload',()=>{if(mediaLeaseRefreshTimer)clearInterval(mediaLeaseRefreshTimer);try{localStorage.removeItem(MEDIA_LEASE_PREFIX+MEDIA_LEASE_OWNER);}catch(_){}});
function clearPendingDeleteUndo(clearVisible=true){
 const cancelledEntries=pendingDeleteUndos.slice();
 // Detach undo roots before cleanup: otherwise the cleanup guard sees the very
 // entries being cancelled and permanently preserves their orphaned media.
 pendingDeleteUndos=[];
 refreshCrossTabMediaLease();
 cancelledEntries.forEach(cleanupExpiredStorageMedia);
 undoExpiryTimers.forEach(timer=>clearTimeout(timer));undoExpiryTimers.clear();
 if(undoProgressTimer){clearInterval(undoProgressTimer);undoProgressTimer=null;}
 try{sessionStorage.removeItem(UNDO_STORAGE_KEY);sessionStorage.removeItem(LEGACY_UNDO_STORAGE_KEY);}catch(_){}
 if(clearVisible){const root=document.getElementById('toast-root');root?.querySelectorAll('.toast-undo').forEach(node=>node.remove());}
}
function hasActiveWorkspaceDraft(){
 if(document.querySelector('#modal-root form[data-form]'))return true;
 const active=document.activeElement;
 const editable=Boolean(active&&(active.matches('input,textarea,select,[contenteditable="true"]')||active.closest('[data-rich-editor]')));
 return editable&&Boolean(active.closest('form[data-form]'));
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
 // Notify sync first: cloud-media cleanup triggered while cancelling Undo entries
 // must observe this new local revision and wait for it to reach Supabase.
 const keepUndo=preserveUndoOnNextSave;
 if(keepUndo)preserveUndoOnNextSave=false;
 notifyEmbeddedSyncLocalSave();
 if(!keepUndo)clearPendingDeleteUndo();
 return true;
}
function totalRecordedMinutes(){return state.records.reduce((n,r)=>n+(Number(r.minutes)||0),0)}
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
function pageMeta(){return ({dashboard:['总览','工作、学习与生活的近期进展和个人积累。'],records:['日常记录','按领域、日期回看进展、投入、收获与下一步。'],ledger:['记账','记录收入与支出，查看各类开支状况。'],resources:['资源收藏','集中管理常用文档、工具、文章与参考资料。'],knowledge:['知识库','沉淀个人理解、经验、方法与可复用内容。'],settings:['设置与数据','管理个人偏好、设备同步与工作区数据。'],search:['搜索结果','跨日常记录、知识卡片和资源收藏检索。']})[ui.page]||['总览',''];}

function pageHead(title,desc,action=''){return `<div class="page-head"><div><div class="eyebrow">ZHIXING WORKSPACE / ${esc(ui.page.toUpperCase())}</div><h1>${title}</h1><p>${desc}</p></div>${action?`<div class="head-actions">${action}</div>`:''}</div>`}
function progressLine(pct){return `<div class="progress-line"><span style="width:${Math.max(0,Math.min(100,pct))}%"></span></div>`}
function button(label,action,kind='secondary',extra=''){return `<button class="btn ${kind==='primary'?'primary':kind==='soft'?'soft':kind==='danger'?'danger':''}" data-action="${action}" ${extra}>${label}</button>`}function getGreeting(){const h=new Date().getHours();return h<11?'早上好':h<14?'中午好':h<18?'下午好':'晚上好'}
let mobileNavReturnFocus=null;
let modalReturnFocus=null;
let modalCloseTimer=null;
let modalClosing=false;
const pendingRichEditorDetachCallbacks=[];
let lastRenderedPage=null;
let pageEnterTimer=null;
function finishModalClose(root=document.getElementById('modal-root')){
 if(modalCloseTimer){clearTimeout(modalCloseTimer);modalCloseTimer=null;}
 modalClosing=false;
 if(root){root.innerHTML='';root.classList.remove('is-closing');}
 refreshCrossTabMediaLease();
 const detachCallbacks=pendingRichEditorDetachCallbacks.splice(0);
 detachCallbacks.forEach(callback=>{try{callback();}catch(error){console.warn('Deferred rich-editor media cleanup failed:',error);}});
 cleanupOrphanedLocalMedia().catch(error=>console.warn('[ZhixingWorkspace] Local media reconciliation after editor close was deferred.',error));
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
 return `<section class="workspace-recovery" role="alert" aria-labelledby="workspace-recovery-title"><div class="workspace-recovery-mark">DATA RECOVERY MODE</div><h1 id="workspace-recovery-title">本地工作区无法安全读取</h1><p>检测到当前浏览器中的工作区数据无法通过完整性校验。为避免把临时空白数据写回并覆盖原始内容，应用已进入只读恢复模式，普通编辑和云同步均已暂停。</p><div class="workspace-recovery-reason"><strong>检测信息</strong><span>${esc(workspaceRecovery.reason||'无法读取本地工作区。')}</span></div><div class="workspace-recovery-actions"><button class="btn primary" type="button" data-action="recovery-export-original" ${hasRaw?'':'disabled'}>${icon('download',15)} 下载原始本地数据</button><label class="btn recovery-import-label" for="recovery-import-file">${icon('upload',15)} 导入 ZIP / JSON 备份<input id="recovery-import-file" type="file" accept="application/zip,.zip,application/json,.json" /></label><button class="btn danger" type="button" data-action="recovery-reset" ${resetDisabled?'disabled':''}>放弃损坏数据并初始化空工作区</button></div><p class="workspace-recovery-help">建议先下载原始数据文件，再尝试导入最近一次备份。重置会用初始工作区覆盖当前浏览器中的损坏数据；如果没有可用备份，请先保留下载的原始文件。</p></section>`;
}
function renderApp(options={}){
 const renderMain=options.renderMain!==false;
 const previousRichEditorSessions=captureRichEditorMediaSessions();
 if(workspaceRecovery.active){
  const main=document.getElementById('main');if(main)main.innerHTML=renderWorkspaceRecovery();
  const title=document.getElementById('breadcrumb-title');if(title)title.textContent='数据恢复';
  const date=document.getElementById('top-date');if(date)date.textContent='本地数据保护';
  const avatar=document.getElementById('avatar-initial');if(avatar)avatar.textContent='!';
  const modalRoot=document.getElementById('modal-root');if(modalCloseTimer){clearTimeout(modalCloseTimer);modalCloseTimer=null;}
  modalClosing=false;modalReturnFocus=null;if(modalRoot){modalRoot.innerHTML='';modalRoot.classList.remove('is-closing');}
  document.body.classList.remove('modal-open');stopUsageMonitor();refreshCrossTabMediaLease();finalizeRichEditorMediaSessions(previousRichEditorSessions);return;
 }
 if(renderMain){
  const main=document.getElementById('main');const pageChanged=lastRenderedPage!==ui.page;lastRenderedPage=ui.page;
  if(pageEnterTimer){clearTimeout(pageEnterTimer);pageEnterTimer=null;}
  if(main){main.classList.remove('is-page-entering');if(pageChanged)main.classList.add('is-page-entering');}
  const [title]=pageMeta();const breadcrumb=document.getElementById('breadcrumb-title');if(breadcrumb)breadcrumb.textContent=title;
  const topDate=document.getElementById('top-date');if(topDate)topDate.textContent=new Intl.DateTimeFormat('zh-CN',{month:'long',day:'numeric',weekday:'short'}).format(new Date());
  const avatar=document.getElementById('avatar-initial');if(avatar)avatar.textContent=(state.profileName||'我').trim().slice(0,1);
  document.querySelectorAll('.nav-item[data-page]').forEach(b=>b.classList.toggle('active',b.dataset.page===ui.page));
  if(main){main.dataset.page=ui.page;main.innerHTML=({dashboard:renderDashboard,records:renderRecords,ledger:renderLedger,resources:renderResources,knowledge:renderKnowledge,settings:renderSettings,search:renderSearch})[ui.page]?.()||renderDashboard();}
  if(pageChanged)pageEnterTimer=setTimeout(()=>{if(main&&main.classList.contains('is-page-entering'))main.classList.remove('is-page-entering');pageEnterTimer=null;},430);
  if(ui.page==='settings')startUsageMonitor();else stopUsageMonitor();
 }
 const modalRoot=document.getElementById('modal-root');const hadModal=Boolean(modalRoot.querySelector('[role="dialog"]'));
 if(ui.modal){if(modalCloseTimer){clearTimeout(modalCloseTimer);modalCloseTimer=null;}modalClosing=false;modalRoot.classList.remove('is-closing');if(!hadModal)modalReturnFocus=document.activeElement;modalRoot.innerHTML=renderModal();normalizeModalChrome(modalRoot);const dialog=modalRoot.querySelector('[role="dialog"]');if(dialog){document.body.classList.add('modal-open');dialog.setAttribute('tabindex','-1');const target=dialog.querySelector('input:not([type="hidden"]):not([data-avoid-modal-autofocus]),textarea,select,[contenteditable="true"]')||dialog.querySelector('button:not([disabled])')||dialog;requestAnimationFrame(()=>{if(dialog.isConnected&&!modalClosing)target.focus({preventScroll:true});});}else document.body.classList.remove('modal-open');}
 else if(hadModal){if(!modalClosing){modalClosing=true;modalRoot.classList.add('is-closing');const backdrop=modalRoot.querySelector('.modal-backdrop'),dialog=modalRoot.querySelector('[role="dialog"]');backdrop?.classList.add('is-closing');if(dialog){dialog.classList.add('is-closing');dialog.setAttribute('aria-hidden','true');if('inert' in dialog)dialog.inert=true;}const reducedMotion=Boolean(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches);const closeDelay=reducedMotion?0:190;if(closeDelay===0)finishModalClose(modalRoot);else modalCloseTimer=setTimeout(()=>finishModalClose(modalRoot),closeDelay);}}
 else{if(modalCloseTimer){clearTimeout(modalCloseTimer);modalCloseTimer=null;}modalClosing=false;modalRoot.classList.remove('is-closing');modalRoot.innerHTML='';document.body.classList.remove('modal-open');}
 setMobileNav(false,false);
 refreshCrossTabMediaLease();
 finalizeRichEditorMediaSessions(previousRichEditorSessions);
}
// Modal-only transitions deliberately keep the current page DOM intact. They
// still pass through renderApp's media-session capture/restore lifecycle.
function renderModalApp(){renderApp({renderMain:false});}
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
 <section class="panel section-spacer"><div class="panel-head"><div><div class="panel-title">最近沉淀</div><div class="panel-sub">把经验整理为以后能复用的内容</div></div><button class="text-link" data-action="navigate" data-page="knowledge">打开知识库 ${icon('arrow',13)}</button></div>${recentNotes.map(n=>`<button class="recent-note-row" data-action="open-note" data-id="${esc(n.id)}"><span class="recent-note-icon">${icon('library',17)}</span><span><strong>${esc(n.title)}</strong><small>${esc(knowledgeNoteExcerpt(n,72))}</small></span>${icon('chevron',15)}</button>`).join('')||`<div class="empty"><strong>让知识库从一张卡片开始</strong>整理项目复盘、学习心得、生活经验或实用方法。${button('新建知识卡片','open-modal','soft','data-modal="note"')}</div>`}</section></div>
 <div><section class="panel"><div class="panel-head"><div><div class="panel-title">常用资源</div><div class="panel-sub">集中放置经常查阅的外部资料</div></div><button class="text-link" data-action="navigate" data-page="resources">全部资源 ${icon('arrow',13)}</button></div>${recentResources.map(r=>`<div class="task-row"><span class="activity-mark">${icon('link',17)}</span><div class="task-copy"><strong>${esc(r.title)}</strong><div class="sub">${esc(r.category||'自定义')}</div></div><button class="icon-btn" data-action="view-resource" data-id="${esc(r.id)}" aria-label="查看资源">${icon('chevron',14)}</button></div>`).join('')||'<div class="empty">还没有收藏资源。</div>'}</section>
 <section class="panel section-spacer overview-prompt"><span class="eyebrow">WORK · LEARN · LIVE</span><h3>重要的事情，都值得被看见。</h3><p>不必写得完整。记录一个进展、一点收获，或一个生活中的小发现。</p>${button('写下一条记录','open-modal','soft','data-modal="record-create"')}</section></div></div>`;
}
function recordDomainClass(domain){return ({'工作':'cat-work','学习':'cat-study','生活':'cat-life'})[domain]||'cat-study';}
function groupRecordsByDate(records){
 const grouped=new Map();
 (Array.isArray(records)?records:[]).forEach(record=>{
  const key=record.date||'';
  if(!grouped.has(key))grouped.set(key,[]);
  grouped.get(key).push(record);
 });
 return grouped;
}
function recordCalendarCell(dateKey,day,recordsByDate,selectedDate){
 const dayRecords=recordsByDate.get(dateKey)||[];
 const blocks=dayRecords.slice(0,3).map(r=>`<button type="button" class="calendar-event ${recordDomainClass(r.domain)}" data-action="view-record" data-id="${esc(r.id)}" title="查看：${esc(r.title)}" aria-label="查看记录：${esc(r.title)}"><span class="calendar-event-dot"></span><span class="calendar-event-label">${esc(r.title)}</span></button>`).join('');
 const more=dayRecords.length>3?`<button class="calendar-more" data-action="select-record-date" data-date="${esc(dateKey)}">+${dayRecords.length-3} 条</button>`:'';
 return `<div class="calendar-cell ${dateKey===selectedDate?'selected':''} ${dayRecords.length?'has-records':''}"><button class="calendar-day-button" data-action="select-record-date" data-date="${esc(dateKey)}" aria-label="查看 ${esc(dateKey)} 的记录"><span class="calendar-day-number">${day}</span>${dayRecords.length?`<span class="calendar-day-count">${dayRecords.length} 条</span>`:''}</button><div class="calendar-events">${blocks}${more}</div></div>`;
}
function renderRecordDayItem(r){return `<article class="record-day-item"><button type="button" class="record-day-open" data-action="view-record" data-id="${esc(r.id)}"><span class="record-day-color ${recordDomainClass(r.domain)}"></span><span class="record-day-copy"><strong>${esc(r.title||'未命名记录')}</strong><small>${esc(r.domain||'学习')}${r.category?` · ${esc(r.category)}`:''}${Number(r.minutes)>0?` · ${Number(r.minutes)} 分钟`:''}</small>${r.content?`<span>${esc(knowledgeExcerpt(r.content,120))}</span>`:''}</span><span class="record-day-arrow">${icon('arrow',14)}</span></button><button class="icon-btn" data-action="delete-item" data-type="record" data-id="${esc(r.id)}" aria-label="删除记录：${esc(r.title)}">${icon('trash',14)}</button></article>`;}
function renderRecords(){
 const records=[...state.records].sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.createdAt||'').localeCompare(a.createdAt||''));
 const selected=ui.recordFilter==='全部'?records:records.filter(r=>(r.domain||'学习')===ui.recordFilter);
 const recordsByDate=groupRecordsByDate(selected);
 const total=selected.reduce((n,r)=>n+Number(r.minutes||0),0);
 const monthKey=/^\d{4}-\d{2}$/.test(ui.recordMonth||'')?ui.recordMonth:todayStr().slice(0,7);
 const selectedDate=/^\d{4}-\d{2}-\d{2}$/.test(ui.recordSelectedDate||'')?ui.recordSelectedDate:todayStr();
 const [year,month]=monthKey.split('-').map(Number);const firstOffset=(new Date(year,month-1,1).getDay()+6)%7;const dayCount=new Date(year,month,0).getDate();const rows=Math.ceil((firstOffset+dayCount)/7);let cells='';
 for(let i=0;i<rows*7;i++){const day=i-firstOffset+1;if(day<1||day>dayCount){cells+='<div class="calendar-cell blank" aria-hidden="true"></div>';continue;}const dateKey=`${monthKey}-${String(day).padStart(2,'0')}`;cells+=recordCalendarCell(dateKey,day,recordsByDate,selectedDate);}
 const selectedDateRecords=[...(recordsByDate.get(selectedDate)||[])].sort((a,b)=>(b.createdAt||'').localeCompare(a.createdAt||''));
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
function ledgerMoney(cents){
 const value=(Number(cents)||0)/100;
 return '¥'+new Intl.NumberFormat('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2}).format(value);
}
function ledgerRangeStart(range){
 const now=new Date();const first=new Date(now.getFullYear(),now.getMonth(),1);
 if(range==='all')return '0000-01-01';
 if(range==='quarter'){first.setMonth(first.getMonth()-2);return `${first.getFullYear()}-${String(first.getMonth()+1).padStart(2,'0')}-01`;}
 return `${first.getFullYear()}-${String(first.getMonth()+1).padStart(2,'0')}-01`;
}
function ledgerFilteredTransactions(){
 const range=ui.ledgerRange||'month',start=ledgerRangeStart(range);
 const type=ui.ledgerTypeFilter==='income'||ui.ledgerTypeFilter==='expense'?ui.ledgerTypeFilter:'all';
 const personId=String(ui.ledgerPersonFilter||'all');
 if(personId!=='all'&&!state.ledgerPeople.some(person=>person.id===personId))ui.ledgerPersonFilter='all';
 const activePerson=String(ui.ledgerPersonFilter||'all');
 return state.ledgerTransactions.filter(tx=>(tx.date||'')>=start&&(type==='all'||tx.type===type)&&(activePerson==='all'||tx.personId===activePerson)).sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.createdAt||'').localeCompare(a.createdAt||''));
}
function buildLedgerOverviewIndexes(transactions,analysisType,personFilter,monthKeys){
 const peopleCounts=new Map();
 const monthTotals=new Map((monthKeys||[]).map(key=>[key,0]));
 (Array.isArray(transactions)?transactions:[]).forEach(tx=>{
  peopleCounts.set(tx.personId,(peopleCounts.get(tx.personId)||0)+1);
  if(tx.type!==analysisType||(personFilter!=='all'&&tx.personId!==personFilter))return;
  const monthKey=String(tx.date||'').slice(0,7);
  if(monthTotals.has(monthKey))monthTotals.set(monthKey,monthTotals.get(monthKey)+tx.amountCents);
 });
 return {peopleCounts,monthTotals};
}
function ledgerCategoryColor(category,index=0){
 const palette=['#d89b65','#6e9bb5','#b78ab8','#82a58a','#d47f79','#8d91c7','#c6aa61','#9ba69f','#5b9b78','#78a9a0'];
 return /^#[0-9a-f]{6}$/i.test(String(category?.color||''))?category.color:palette[index%palette.length];
}
function renderLedger(){
 const typeFilter=ui.ledgerTypeFilter==='income'||ui.ledgerTypeFilter==='expense'?ui.ledgerTypeFilter:'all';
 const rows=ledgerFilteredTransactions();
 const manageOpen=Boolean(ui.ledgerManageOpen);
 const expenses=rows.filter(tx=>tx.type==='expense');const incomes=rows.filter(tx=>tx.type==='income');
 const expenseCents=expenses.reduce((sum,tx)=>sum+tx.amountCents,0);const incomeCents=incomes.reduce((sum,tx)=>sum+tx.amountCents,0);
 const rangeLabel=({month:'本月',quarter:'近三个月',all:'全部时间'})[ui.ledgerRange||'month'];
 const typeChips=[['all','全部'],['expense','支出'],['income','收入']];
 const personFilter=String(ui.ledgerPersonFilter||'all');
 const selectedPerson=personFilter==='all'?null:state.ledgerPeople.find(person=>person.id===personFilter)||null;
 const personFilterLabel=selectedPerson?selectedPerson.name:'全部记账人';
 const personFilterChips=`<div class="ledger-person-filter-row"><span class="ledger-filter-caption">记账人</span><div class="filter-row"><button class="filter-chip ${personFilter==='all'?'active':''}" data-action="ledger-person-filter" data-person-id="all">全部记账人</button>${state.ledgerPeople.map(person=>`<button class="filter-chip ${personFilter===person.id?'active':''}" data-action="ledger-person-filter" data-person-id="${esc(person.id)}">${esc(person.name)}</button>`).join('')}</div></div>`;
 const analysisType=typeFilter==='income'?'income':'expense';
 const analysisTypeLabel=analysisType==='income'?'收入':'支出';
 // In the combined view, expense analytics remain the default; a type filter switches
 // every analytics panel to that type rather than leaving unrelated figures visible.
 const analysisRows=rows.filter(tx=>tx.type===analysisType);
 const categoryMap=new Map();analysisRows.forEach(tx=>{const key=tx.categoryId||tx.categoryName;const current=categoryMap.get(key)||{id:tx.categoryId,name:tx.categoryName,total:0,count:0};current.total+=tx.amountCents;current.count++;categoryMap.set(key,current);});
 const categories=Array.from(categoryMap.values()).sort((a,b)=>b.total-a.total);
 const analysisCents=analysisRows.reduce((sum,tx)=>sum+tx.amountCents,0);
 const colors=categories.map((entry,index)=>ledgerCategoryColor(state.ledgerCategories.find(c=>c.id===entry.id),index));
 let running=0;const gradientStops=categories.map((entry,index)=>{const start=running/Math.max(1,analysisCents)*100;running+=entry.total;const end=running/Math.max(1,analysisCents)*100;return `${colors[index]} ${start.toFixed(2)}% ${end.toFixed(2)}%`;});
 const donutStyle=gradientStops.length?`background:conic-gradient(${gradientStops.join(',')})`:'';
 const categoryRows=categories.map((entry,index)=>`<div class="ledger-bar-row"><div class="ledger-bar-label"><span class="ledger-dot" style="background:${colors[index]}"></span><span>${esc(entry.name)}</span><strong>${ledgerMoney(entry.total)}</strong></div><div class="ledger-bar-track"><span style="width:${(entry.total/Math.max(1,analysisCents)*100).toFixed(2)}%;background:${colors[index]}"></span></div><small>${(entry.total/Math.max(1,analysisCents)*100).toFixed(1)}% · ${entry.count} 笔</small></div>`).join('');
 const peopleTotals=new Map();analysisRows.forEach(tx=>{const key=tx.personId||tx.personName;const current=peopleTotals.get(key)||{id:tx.personId||'',name:tx.personName,total:0,count:0};current.total+=tx.amountCents;current.count++;peopleTotals.set(key,current);});
 const peopleRows=Array.from(peopleTotals.values()).sort((a,b)=>b.total-a.total);
 const maxPerson=Math.max(1,...peopleRows.map(person=>person.total));
 const now=new Date();const monthSlots=[];for(let offset=5;offset>=0;offset--){const d=new Date(now.getFullYear(),now.getMonth()-offset,1);monthSlots.push({key:`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`,label:`${d.getMonth()+1}月`});}
 const overviewIndexes=buildLedgerOverviewIndexes(state.ledgerTransactions,analysisType,personFilter,monthSlots.map(slot=>slot.key));
 const peopleHtml=peopleRows.map(person=>{const content=`<span class="ledger-person-stat-copy"><strong>${esc(person.name)}</strong><span>${person.count} 笔</span><b>${ledgerMoney(person.total)}</b></span><span class="ledger-bar-track"><span style="width:${(person.total/maxPerson*100).toFixed(2)}%"></span></span>`;return person.id?`<button type="button" class="ledger-person-stat ${personFilter===person.id?'active':''}" data-action="ledger-person-filter" data-person-id="${esc(person.id)}" aria-label="只查看${esc(person.name)}的记账">${content}</button>`:`<div class="ledger-person-stat">${content}</div>`;}).join('')||`<div class="ledger-muted-empty">当前筛选下暂无${analysisTypeLabel}记录。</div>`;
 const monthSeries=monthSlots.map(slot=>({key:slot.key,label:slot.label,total:overviewIndexes.monthTotals.get(slot.key)||0}));
 const maxMonth=Math.max(1,...monthSeries.map(m=>m.total));
 const hasMonthlyExpense=monthSeries.some(month=>month.total>0);
 const monthlyHtml=hasMonthlyExpense?monthSeries.map(month=>`<div class="ledger-month-col"><strong>${month.total?ledgerMoney(month.total):'—'}</strong><div class="ledger-month-bar-wrap"><span style="height:${month.total?Math.max(4,month.total/maxMonth*100):0}%"></span></div><small>${month.label}</small></div>`).join(''):`<div class="ledger-month-empty">近六个月暂无${analysisTypeLabel}记录</div>`;
 const peopleOptions=state.ledgerPeople.map(person=>`<option value="${esc(person.id)}">${esc(person.name)}</option>`).join('');
 const itemList=state.ledgerItems.map(item=>`<div class="ledger-manage-row"><div><strong>${esc(item.name)}</strong><small>${item.type==='income'?'收入':'支出'} · ${esc(item.categoryName||state.ledgerCategories.find(c=>c.id===item.categoryId)?.name||'未分类')}</small></div><button class="icon-btn" data-action="edit-ledger-item" data-id="${esc(item.id)}" aria-label="编辑事项">${icon('note',13)}</button><button class="icon-btn" data-action="delete-ledger-item" data-id="${esc(item.id)}" aria-label="删除事项">${icon('trash',13)}</button></div>`).join('');
 const peopleList=state.ledgerPeople.map(person=>`<div class="ledger-manage-row"><div><strong>${esc(person.name)}</strong><small>${overviewIndexes.peopleCounts.get(person.id)||0} 笔记账</small></div><button class="icon-btn" data-action="edit-ledger-person" data-id="${esc(person.id)}" aria-label="编辑记账人">${icon('note',13)}</button><button class="icon-btn" data-action="delete-ledger-person" data-id="${esc(person.id)}" aria-label="删除记账人">${icon('trash',13)}</button></div>`).join('');
 const categoryList=state.ledgerCategories.map(category=>`<div class="ledger-manage-row"><div><strong><span class="ledger-dot" style="background:${ledgerCategoryColor(category)}"></span>${esc(category.name)}</strong><small>${category.type==='income'?'收入分类':'支出分类'}${category.builtin?' · 默认':''}</small></div>${category.builtin?'<span class="ledger-default-tag">默认</span>':`<button class="icon-btn" data-action="edit-ledger-category" data-id="${esc(category.id)}" aria-label="编辑分类">${icon('note',13)}</button><button class="icon-btn" data-action="delete-ledger-category" data-id="${esc(category.id)}" aria-label="删除分类">${icon('trash',13)}</button>`}</div>`).join('');
 const statCards=typeFilter==='all'
  ?`<article class="stat-card ledger-stat-expense"><div class="stat-head">${rangeLabel}支出<span class="stat-icon">${icon('chart',16)}</span></div><div class="stat-value">${ledgerMoney(expenseCents)}</div><div class="stat-foot">${expenses.length} 笔支出</div></article><article class="stat-card ledger-stat-income"><div class="stat-head">${rangeLabel}收入<span class="stat-icon">${icon('signal',16)}</span></div><div class="stat-value">${ledgerMoney(incomeCents)}</div><div class="stat-foot">${incomes.length} 笔收入</div></article><article class="stat-card ledger-stat-balance"><div class="stat-head">收支结余<span class="stat-icon">${icon('layers',16)}</span></div><div class="stat-value ${incomeCents-expenseCents<0?'ledger-negative':''}">${ledgerMoney(incomeCents-expenseCents)}</div><div class="stat-foot">收入减去支出</div></article><article class="stat-card ledger-stat-count"><div class="stat-head">记账笔数<span class="stat-icon">${icon('note',16)}</span></div><div class="stat-value">${rows.length}</div><div class="stat-foot">${esc(personFilterLabel)} · ${state.ledgerItems.length} 个自定义事项</div></article>`
  :`<article class="stat-card ledger-stat-${typeFilter}"><div class="stat-head">${rangeLabel}${analysisTypeLabel}<span class="stat-icon">${icon(typeFilter==='income'?'signal':'chart',16)}</span></div><div class="stat-value">${ledgerMoney(analysisCents)}</div><div class="stat-foot">${analysisRows.length} 笔${analysisTypeLabel}</div></article><article class="stat-card ledger-stat-count"><div class="stat-head">筛选结果<span class="stat-icon">${icon('note',16)}</span></div><div class="stat-value">${rows.length}</div><div class="stat-foot">${esc(personFilterLabel)} · ${rangeLabel}</div></article>`;
 const typeContextLabel=typeFilter==='all'?'全部收支':`${analysisTypeLabel}记录`;
 const emptyRowLabel=typeFilter==='income'?'收入':typeFilter==='expense'?'支出':'记账';
 return `${pageHead('记账','记录每一笔收入与支出，按记账人、事项和类别查看资金流向。',`<button class="btn" data-action="new-ledger-income">＋ 记收入</button><button class="btn primary" data-action="new-ledger-expense">${icon('plus',14)} 记支出</button>`)}
 <div class="ledger-toolbar"><div class="ledger-filter-group"><div class="filter-row">${[['month','本月'],['quarter','近三个月'],['all','全部时间']].map(([value,label])=>`<button class="filter-chip ${(ui.ledgerRange||'month')===value?'active':''}" data-action="ledger-range" data-range="${value}">${label}</button>`).join('')}</div><div class="filter-row">${typeChips.map(([value,label])=>`<button class="filter-chip ${(typeFilter)===value?'active':''}" data-action="ledger-type-filter" data-type="${value}">${label}</button>`).join('')}</div></div>${personFilterChips}</div>
 <section class="grid stats ledger-stats ${typeFilter==='all'?'':'is-filtered'}">${statCards}</section>
 <div class="ledger-chart-grid ledger-dashboard-grid">
  <div class="ledger-column ledger-column-main">
   <section class="panel ledger-category-panel"><div class="panel-head"><div><div class="panel-title">${analysisTypeLabel}类别分布</div><div class="panel-sub">${rangeLabel} · ${personFilterLabel}的${analysisTypeLabel}占比</div></div></div>${categories.length?`<div class="ledger-donut-layout"><div class="ledger-donut" style="${donutStyle}" role="img" aria-label="${analysisTypeLabel}类别分布"><div><strong>${ledgerMoney(analysisCents)}</strong><small>总${analysisTypeLabel}</small></div></div><div class="ledger-legend">${categories.map((entry,index)=>`<div><span><i style="background:${colors[index]}"></i>${esc(entry.name)}</span><strong>${(entry.total/Math.max(1,analysisCents)*100).toFixed(1)}%</strong></div>`).join('')}</div></div><div class="ledger-category-bars">${categoryRows}</div>`:`<div class="ledger-empty-chart"><strong>还没有${analysisTypeLabel}数据</strong><p>记录第一笔${analysisTypeLabel}后，这里会自动生成类别分布。</p></div>`}</section>
   <section class="panel ledger-transactions-panel"><div class="panel-head"><div><div class="panel-title">记账明细</div><div class="panel-sub">${rangeLabel} · ${personFilterLabel} · ${typeContextLabel} · ${rows.length} 条记录</div></div></div><div class="ledger-table-wrap">${rows.length?`<table class="ledger-table"><thead><tr><th>日期 / 事项</th><th>记账人</th><th>类别</th><th>金额</th><th>操作</th></tr></thead><tbody>${rows.slice(0,150).map(tx=>`<tr><td><strong>${esc(tx.itemName)}</strong><small>${esc(tx.date)}${tx.note?` · ${esc(tx.note)}`:''}</small></td><td>${esc(tx.personName)}</td><td><span class="ledger-category-pill">${esc(tx.categoryName)}</span></td><td class="ledger-amount ${tx.type==='income'?'income':'expense'}">${tx.type==='income'?'+':'−'}${ledgerMoney(tx.amountCents)}</td><td><div class="ledger-row-actions"><button class="icon-btn" data-action="edit-ledger-entry" data-id="${esc(tx.id)}" aria-label="编辑记账">${icon('note',13)}</button><button class="icon-btn" data-action="delete-ledger-entry" data-id="${esc(tx.id)}" aria-label="删除记账">${icon('trash',13)}</button></div></td></tr>`).join('')}</tbody></table>`:`<div class="ledger-empty-chart ledger-empty-rows"><strong>暂无${emptyRowLabel}明细</strong><p>当前记账人、时间和收支筛选范围内没有匹配记录。</p></div>`}</div></section>
  </div>
  <div class="ledger-column ledger-column-side">
   <section class="panel ledger-insights-panel"><div class="panel-head"><div><div class="panel-title">记账人${analysisTypeLabel}</div><div class="panel-sub">${rangeLabel} · ${personFilterLabel}</div></div><button class="text-link" data-action="new-ledger-person">＋ 添加</button></div><div class="ledger-people-stats">${peopleHtml}</div><div class="ledger-divider"></div><div class="panel-head ledger-trend-head"><div><div class="panel-title">近六个月${analysisTypeLabel}趋势</div><div class="panel-sub">按${personFilterLabel}汇总，不受当前时间范围筛选影响</div></div></div><div class="ledger-month-chart ${hasMonthlyExpense?'':'is-empty'} ${analysisType==='income'?'is-income':''}">${monthlyHtml}</div></section>
   <details class="panel ledger-manage-accordion" ${manageOpen?'open':''}><summary><span><strong>自定义管理</strong><small>记账人、事项与收支类别</small></span><span class="ledger-manage-count">${state.ledgerPeople.length} 人 · ${state.ledgerItems.length} 事项 · ${state.ledgerCategories.length} 类</span></summary><div class="ledger-manage-content"><div class="ledger-manage-section"><div class="ledger-manage-head"><strong>记账人</strong><button class="text-link" data-action="new-ledger-person">添加</button></div>${peopleList||'<p class="ledger-manage-empty">尚未添加记账人。</p>'}</div><div class="ledger-manage-section"><div class="ledger-manage-head"><strong>记账事项</strong><button class="text-link" data-action="new-ledger-item">添加</button></div>${itemList||'<p class="ledger-manage-empty">例如：早餐、地铁、房租、工资。</p>'}</div><div class="ledger-manage-section"><div class="ledger-manage-head"><strong>收支类别</strong><button class="text-link" data-action="new-ledger-category">添加</button></div>${categoryList||'<p class="ledger-manage-empty">暂无分类。</p>'}</div></div></details>
  </div>
 </div>`;
}
function renderResources(){
 const baseCategories=['官方文档','工作工具','资料与教程','自定义'];
 // Categories and tags are derived from live resources, so deleting the last
 // resource carrying a tag also removes that tag from the filter index.
 const categories=[...new Set([...baseCategories,...state.resources.map(r=>String(r.category||'自定义').trim()).filter(Boolean)])];
 const cats=['全部',...categories];
 const selectedCategory=cats.includes(ui.resourceFilter)?ui.resourceFilter:'全部';
 if(selectedCategory!==ui.resourceFilter)ui.resourceFilter=selectedCategory;
 const tagOptions=[...new Set(state.resources.map(resource=>String(resource.tag||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh-CN'));
 let selectedTag=String(ui.resourceTagFilter||'').trim();
 if(selectedTag&&!tagOptions.includes(selectedTag)){selectedTag='';ui.resourceTagFilter='';}
 const resources=state.resources.filter(resource=>(selectedCategory==='全部'||(resource.category||'自定义')===selectedCategory)&&(!selectedTag||String(resource.tag||'').trim()===selectedTag));
 const tagFilters=tagOptions.length?`<div class="resource-tag-filter-row"><span class="resource-tag-filter-caption">标签</span><div class="filter-row"><button class="filter-chip ${selectedTag===''?'active':''}" data-action="resource-tag-filter" data-tag="">全部标签</button>${tagOptions.map(tag=>`<button class="filter-chip ${selectedTag===tag?'active':''}" data-action="resource-tag-filter" data-tag="${esc(tag)}">${esc(tag)}</button>`).join('')}</div></div>`:'';
 return `${pageHead('资源收藏','收藏并整理工作工具、参考资料、文章与生活服务链接，形成随时可查的个人资源库。',button('＋ 添加资源','open-modal','primary','data-modal="resource"'))}<div class="resource-filter-stack"><div class="filter-row">${cats.map(c=>`<button class="filter-chip ${selectedCategory===c?'active':''}" data-action="resource-filter" data-filter="${esc(c)}">${esc(c)}</button>`).join('')}</div>${tagFilters}</div><div class="resource-grid">${resources.map(r=>`<article class="resource-card resource-card-interactive" data-resource-id="${esc(r.id)}" tabindex="0" aria-label="查看资源：${esc(r.title)}"><div class="resource-type"><div class="resource-icon">${icon(r.category==='工作工具'?'terminal':r.category==='资料与教程'?'book':'file',19)}</div><span class="pill">${esc(r.category||'自定义')}</span></div><h3>${esc(r.title)}</h3><p>${esc(r.desc||'个人收藏资源。')}</p><div class="resource-foot"><span>${esc(r.tag||'MY RESOURCE')}</span><div class="resource-card-actions"><button class="btn small" data-action="view-resource" data-id="${esc(r.id)}">查看详情 ${icon('arrow',12)}</button><button class="icon-btn" data-action="edit-resource" data-id="${esc(r.id)}" aria-label="编辑资源：${esc(r.title)}">${icon('note',13)}</button><a href="${esc(safeUrl(r.url))}" target="_blank" rel="noopener noreferrer" aria-label="在新窗口打开 ${esc(r.title)}">${icon('external',13)}</a></div></div></article>`).join('')||`<div class="empty" style="grid-column:1/-1"><strong>这里还没有匹配的资源</strong>${selectedTag?`标签“${esc(selectedTag)}”下已没有资源。`:'添加文档链接、教程或你常用的工具。'}</div>`}</div><div class="notice"><strong>使用建议：</strong>按使用场景整理资源，并通过分类与标签快速找到常用链接。</div>`;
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
  if(/^indexeddb-media:\/\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value))return value;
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
  const size=style.fontSize||'';if(/^\d{1,2}(?:\.\d{1,3})?(?:px|pt|em|rem)$/.test(size)&&parseFloat(size)>=8&&parseFloat(size)<=48)result.push('font-size:'+size);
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
    const stableRef=child.getAttribute('data-media-ref')||child.getAttribute('data-storage-ref')||child.getAttribute('src');
    const src=safeMediaUrl(stableRef,'image');if(!src){child.replaceWith(...Array.from(child.childNodes));continue;}attrs.src=src;
    if(src.startsWith('supabase-storage://'))attrs['data-storage-ref']=src;
    if(src.startsWith('indexeddb-media://'))attrs['data-media-ref']=src;
    attrs.alt=String(child.getAttribute('alt')||'插入的图片').slice(0,240);const title=child.getAttribute('title');if(title)attrs.title=String(title).slice(0,240);
   }else if(tag==='A'){
    const rawHref=child.getAttribute('data-media-ref')||child.getAttribute('data-storage-ref')||child.getAttribute('href')||'';
    const isAttachment=child.classList.contains('rich-attachment')&&child.hasAttribute('download');
    const href=isAttachment?safeMediaUrl(rawHref,'attachment'):safeMediaUrl(rawHref,'link');
    if(!href){child.replaceWith(...Array.from(child.childNodes));continue;}attrs.href=href;
    if(isAttachment&&href.startsWith('supabase-storage://'))attrs['data-storage-ref']=href;
    if(isAttachment&&href.startsWith('indexeddb-media://'))attrs['data-media-ref']=href;
    if(isAttachment){const dl=child.getAttribute('download');attrs.download=String(dl||'download').replace(/[\\/:*?"<>|]/g,'_').slice(0,180)||'download';}
    const title=child.getAttribute('title');if(title)attrs.title=String(title).slice(0,240);
   }
   if(tag==='TABLE')attrs.class='rich-content-table';
   if(tag==='TH'||tag==='TD'){
    for(const key of ['colspan','rowspan']){const n=Number(child.getAttribute(key));if(Number.isInteger(n)&&n>=1&&n<=20)attrs[key]=String(n);}
    if(tag==='TH'){const scope=(child.getAttribute('scope')||'').toLowerCase();if(['row','col','rowgroup','colgroup'].includes(scope))attrs.scope=scope;}
   }
   if(tag==='SPAN'&&!child.classList.contains('rich-font-size-fixed')){
    // One-time compatibility repair for V20.19 and earlier stored spans. Their
    // sanitizer converted FONT sizes with the wrong px table, so the saved text
    // was already one visual size smaller. Mark converted spans to prevent a
    // second pass from upgrading them again.
    const legacyFontSizes={'12px':'13px','14px':'16px','16px':'18px','18px':'24px','24px':'32px','32px':'48px'};
    const oldSize=child.style.fontSize||'';
    if(legacyFontSizes[oldSize]){child.style.fontSize=legacyFontSizes[oldSize];child.classList.add('rich-font-size-fixed');}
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
 // and extension-recognized ZIP files so the stored attachment MIME remains allowlisted.
 const zipMimes=new Set(['application/zip','application/x-zip-compressed','application/x-zip','multipart/x-zip']);
 if(extension==='zip'||zipMimes.has(rawMime))return 'application/zip';
 return rawMime||'application/octet-stream';
}
function normalizeRichDataUrlMime(dataUrl,mime){
 return String(dataUrl||'').replace(/^data:[^;,]+;base64,/i,`data:${mime};base64,`);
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
function getRichEditorMediaSession(wrap){
 if(!wrap)return null;
 if(!wrap._richMediaSession)wrap._richMediaSession={closed:false,detached:false,uploadedRefs:new Set(),cleanedRefs:new Set(),cleanupInFlight:false,cleanupFailed:false,cleanupScheduled:false};
 return wrap._richMediaSession;
}
function cleanupRichEditorMediaSession(session){
 if(!session||!session.closed||!session.detached||session.cleanupInFlight||session.cleanupFailed)return;
 const references=Array.from(session.uploadedRefs).filter(reference=>!session.cleanedRefs.has(reference));
 if(!references.length)return;
 references.forEach(reference=>session.cleanedRefs.add(reference));
 session.cleanupInFlight=true;
 const localReferences=references.filter(reference=>window.EmbeddedMediaStore?.isReference(reference));
 const storageReferences=references.filter(reference=>!window.EmbeddedMediaStore?.isReference(reference));
 const tasks=[];
 if(localReferences.length)tasks.push({references:localReferences,promise:cleanupRemovedLocalMedia(localReferences,{forceIfUnreferenced:true})});
 const syncApi=window.EmbeddedSync;
 if(storageReferences.length){
  if(syncApi&&typeof syncApi.cleanupRemovedMedia==='function')tasks.push({references:storageReferences,promise:syncApi.cleanupRemovedMedia(storageReferences)});
  else tasks.push({references:storageReferences,promise:Promise.reject(new Error('Storage cleanup API unavailable'))});
 }
 Promise.allSettled(tasks.map(task=>task.promise)).then(results=>{
  let deleted=0;let failed=0;
  results.forEach((result,index)=>{
   if(result.status==='fulfilled')deleted+=Math.max(0,Number(result.value&&result.value.deletedObjects)||Number(result.value)||0);
   else{failed++;tasks[index].references.forEach(reference=>session.cleanedRefs.delete(reference));console.warn('Rich-editor media cleanup was deferred:',result.reason);}
  });
  if(deleted)showToast(`已清理 ${deleted} 个未保存的附件对象。`);
  if(failed)session.cleanupFailed=true;
 }).finally(()=>{
  session.cleanupInFlight=false;
  if(!session.cleanupFailed)cleanupRichEditorMediaSession(session);
 });
}
function captureRichEditorMediaSessions(){
 const sessions=[];
 document.querySelectorAll('#modal-root [data-rich-editor]').forEach(editor=>{
  const wrap=editor.closest('.rich-editor-shell');const session=wrap&&wrap._richMediaSession;
  if(session){session.closed=true;sessions.push({editor,session});}
 });
 return sessions;
}
function finalizeRichEditorMediaSessions(sessions){
 (sessions||[]).forEach(({editor,session})=>{
  if(!session)return;
  session.closed=true;
  // If a rerender detached this editor while an earlier modal-close callback
  // was queued, do not wait for a future modal close to reclaim its draft media.
  if(!editor.isConnected){session.cleanupScheduled=false;session.detached=true;cleanupRichEditorMediaSession(session);return;}
  if(session.cleanupScheduled)return;
  const cleanupAfterDetach=()=>{
   session.cleanupScheduled=false;
   if(!editor.isConnected){session.detached=true;cleanupRichEditorMediaSession(session);}
  };
  // Modal close keeps the editor DOM alive for its exit animation. Defer GC
  // until finishModalClose removes that DOM, so cleanup never mistakes a live
  // draft reference for an orphan.
  session.cleanupScheduled=true;
  pendingRichEditorDetachCallbacks.push(cleanupAfterDetach);
 });
}
function registerRichEditorUploadedMedia(wrap,reference){
 const session=getRichEditorMediaSession(wrap);
 if(!session||typeof reference!=='string'||!reference)return false;
 session.uploadedRefs.add(reference);
 refreshCrossTabMediaLease();
 if(session.closed)cleanupRichEditorMediaSession(session);
 return !session.closed;
}
const OFFLINE_ATTACHMENT_MAX_BYTES=50*1024*1024;
const NOTE_CONTENT_MAX_CHARS=1000000;
function getOfflineAttachmentSafetyError({fileSize,fileName,currentHtmlLength}){
 const size=Math.max(0,Number(fileSize)||0);
 if(size>OFFLINE_ATTACHMENT_MAX_BYTES){
  return `附件“${String(fileName||'附件')}”超过单文件限制 50 MiB。请压缩或拆分后重试。`;
 }
 const projectedNoteLength=Math.max(0,Number(currentHtmlLength)||0)+1800;
 if(projectedNoteLength>NOTE_CONTENT_MAX_CHARS){
  return `插入后知识卡片正文预计超过 ${NOTE_CONTENT_MAX_CHARS.toLocaleString('zh-CN')} 个字符的安全上限。请缩短正文后重试。`;
 }
 return '';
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
 const maxUploadBytes=Number(window.ZHIXING_STORAGE_LIMITS&&window.ZHIXING_STORAGE_LIMITS.maxFileBytes)||50*1024*1024;
 const maxUploadLabel=String(window.ZHIXING_STORAGE_LIMITS&&window.ZHIXING_STORAGE_LIMITS.maxFileLabel||'50 MB');
 if(Number(file.size)>maxUploadBytes){
  const actualBytes=Number(file.size)||0;
  const actualLabel=actualBytes>=1024*1024?(actualBytes/(1024*1024)).toFixed(1)+' MB':Math.ceil(actualBytes/1024)+' KB';
  const message=`文件“${file.name||'未命名文件'}”为 ${actualLabel}，超过单文件上传上限 ${maxUploadLabel}（${maxUploadBytes.toLocaleString('zh-CN')} 字节）。请压缩或拆分后重试。`;
  finishRichUploadProgress(wrap,'error',file.name||'未命名文件','文件超过单文件大小限制');
  showToast(message);
  return;
 }
 setRichUploadProgress(wrap,'uploading',0,file.name||'未命名文件','准备上传');
 const insertReference=(mediaRef,previewUrl,releasePreview)=>{
  if(kind!=='image'){replaceSelectionWithHtml(editor,richAttachmentHtml(mediaRef,file));rememberRichEditorSelection();finishRichUploadProgress(wrap,'success',file.name||'附件','已插入正文');showToast(mediaRef.startsWith('supabase-storage://')?'附件已上传 Supabase Storage；数据库仅保存对象引用。':'附件已保存在本机 IndexedDB；工作区仅保存稳定引用。');return;}
  const preview=new Image();
  preview.onerror=()=>{if(releasePreview)URL.revokeObjectURL(previewUrl);replaceSelectionWithHtml(editor,richAttachmentHtml(mediaRef,file));rememberRichEditorSelection();finishRichUploadProgress(wrap,'success',file.name||'图片','图片已上传，已作为附件插入');showToast('当前浏览器无法直接预览该图片格式，已将 Storage 文件作为附件插入，可下载后用本地应用打开。');};
  preview.onload=()=>{const naturalW=preview.naturalWidth||480,naturalH=preview.naturalHeight||320;const width=Math.max(100,Math.min(640,naturalW));const height=Math.max(70,Math.round(width*naturalH/naturalW));const safeName=esc(file.name||'插入图片');const html=`<span class="rich-image-frame" contenteditable="false" style="display:inline-block;width:${width}px;height:${height}px;max-width:100%;resize:both;overflow:hidden;vertical-align:middle;box-sizing:border-box"><img src="${esc(mediaRef)}" alt="${safeName}" title="${safeName}" style="width:100%;height:100%;object-fit:contain;display:block;max-width:100%"></span>`;replaceSelectionWithHtml(editor,html);rememberRichEditorSelection();if(releasePreview)URL.revokeObjectURL(previewUrl);finishRichUploadProgress(wrap,'success',file.name||'图片','图片已上传并插入正文');showToast(mediaRef.startsWith('supabase-storage://')?'图片已上传 Supabase Storage 并插入；可拖动右下角手柄调整尺寸，点击图片放大。':'图片已插入；可拖动右下角手柄调整尺寸，点击图片放大。');};
  preview.src=previewUrl;
 };
 const syncApi=window.EmbeddedSync;const syncStatus=syncApi&&typeof syncApi.getStatus==='function'?syncApi.getStatus():null;
 // Both local IndexedDB and Supabase Storage use the same per-file limit.
 if(!(syncStatus&&syncStatus.user&&syncApi&&typeof syncApi.uploadMediaFile==='function')){
  const safetyError=getOfflineAttachmentSafetyError({fileSize:file.size,fileName:file.name,currentHtmlLength:editor.innerHTML.length});
  if(safetyError){finishRichUploadProgress(wrap,'error',file.name||'附件','附件安全检查未通过');showToast(safetyError);return;}
  if(!window.EmbeddedMediaStore||typeof window.EmbeddedMediaStore.put!=='function'){
   finishRichUploadProgress(wrap,'error',file.name||'附件','本地附件存储不可用');showToast('IndexedDB 附件存储未加载或不可用，请刷新页面后重试。');return;
  }
 }
 // When signed in, upload the binary directly to the private Storage bucket. Never
 // fall back to a Base64 workspace write on a Storage failure.
 if(syncStatus&&syncStatus.user&&syncApi&&typeof syncApi.uploadMediaFile==='function'){
  getRichEditorMediaSession(wrap);
  input.disabled=true;
  syncApi.uploadMediaFile(file,mime,{onProgress:progress=>setRichUploadProgress(wrap,'uploading',progress,file.name||'附件','正在上传到云端')}).then(storageRef=>{
   if(!registerRichEditorUploadedMedia(wrap,storageRef))return;
   setRichUploadProgress(wrap,'uploading',100,file.name||'附件','上传完成，正在插入正文');
   if(kind==='image'){const previewUrl=URL.createObjectURL(file);insertReference(storageRef,previewUrl,true);}
   else insertReference(storageRef,'',false);
  }).catch(error=>{finishRichUploadProgress(wrap,'error',file.name||'附件','上传失败，请检查网络或稍后重试');showToast('Supabase Storage 上传失败，附件未插入：'+String(error&&error.message||error||'请检查 Storage Bucket 与 RLS 策略。'));}).finally(()=>{input.disabled=false;});
  return;
 }
 // Offline/local-first mode writes the binary to IndexedDB and keeps only a
 // stable opaque reference in the workspace JSON. No Base64 is added to localStorage.
 getRichEditorMediaSession(wrap);
 input.disabled=true;
 window.EmbeddedMediaStore.put(file,{name:file.name||'附件',mime}).then(localRef=>{
  if(!registerRichEditorUploadedMedia(wrap,localRef))return;
  setRichUploadProgress(wrap,'uploading',100,file.name||'附件','已保存到本机附件库，正在插入正文');
  if(kind==='image')insertReference(localRef,URL.createObjectURL(file),true);
  else{replaceSelectionWithHtml(editor,richAttachmentHtml(localRef,file));rememberRichEditorSelection();finishRichUploadProgress(wrap,'success',file.name||'附件','已保存到本机附件库');showToast('附件已保存到本机 IndexedDB；登录云同步后会自动迁移到 Supabase Storage。');}
 }).catch(error=>{finishRichUploadProgress(wrap,'error',file.name||'附件','保存到本机失败');showToast('本机附件保存失败：'+String(error&&error.message||error||'请检查浏览器站点存储空间。'));}).finally(()=>{input.disabled=false;});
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
  <div class="rich-editor-hint"><span><strong>编辑提示：</strong>先定位光标再插入图片或附件；拖动图片右下角可调整尺寸，查看正文时点击图片可放大。</span><span>单张图片或单个附件最大 50 MB（Supabase Free 单文件上限）；未登录时也执行相同限制，避免后续迁移失败。</span></div>
 </div>`;
}
function renderKnowledgeBody(content){const source=String(content||'');if(isRichKnowledgeHtml(source))return `<div class="knowledge-rich-content">${sanitizeKnowledgeHtml(source)||'<p>暂无内容。</p>'}</div>`;return renderPlainKnowledgeText(source||'暂无内容');}
function knowledgeExcerpt(text,max=180){const raw=String(text||'');let plain=raw;if(isRichKnowledgeHtml(raw)){if(typeof DOMParser!=='undefined'){const d=new DOMParser().parseFromString(sanitizeKnowledgeHtml(raw),'text/html');plain=d.body.textContent||'';}else plain=raw.replace(/<[^>]+>/g,' ');}else plain=raw.replace(/```[\s\S]*?```/g,' [代码片段] ').replace(/^#{1,4}\s+/gm,'').replace(/^\s*[-*•]\s+/gm,'').replace(/^\s*\d+[.)、]\s+/gm,'').replace(/^>\s?/gm,'');return plain.replace(/\s+/g,' ').trim().slice(0,max);}
function knowledgeCategoryName(note){return String(note&&note.category||'').trim()||'未分类';}
// Cache plain-text extraction per note object. Content equality invalidates the
// cache when a note is edited in place; WeakMap lets removed notes be collected.
const knowledgeNoteExcerptCache=new WeakMap();
function knowledgeNoteExcerpt(note,max=180){
 if(!note||typeof note!=='object')return knowledgeExcerpt(note&&note.content,max);
 const raw=String(note.content||''),requestedMax=Math.max(0,Number(max)||180);let cached=knowledgeNoteExcerptCache.get(note);
 if(!cached||cached.raw!==raw||cached.max<requestedMax){
  const cacheMax=Math.max(210,requestedMax,cached&&cached.max||0);
  cached={raw,max:cacheMax,text:knowledgeExcerpt(raw,cacheMax)};knowledgeNoteExcerptCache.set(note,cached);
 }
 return cached.text.slice(0,max);
}
function renderKnowledgeNoteCard(n){return `<article class="note-card" data-note-id="${esc(n.id)}" data-action="open-note" tabindex="0" role="button" aria-label="放大查看 ${esc(n.title)}"><div class="note-label">${esc(knowledgeCategoryName(n))}</div><h3>${esc(n.title)}</h3><p>${esc(knowledgeNoteExcerpt(n,210))}</p><div class="note-footer"><span>${displayDate((n.createdAt||'').slice(0,10))}</span><span class="note-card-actions"><button class="btn small" data-action="edit-note" data-id="${esc(n.id)}">${icon('note',12)} 编辑</button><button class="btn small soft" data-action="open-note" data-id="${esc(n.id)}">${icon('external',12)} 放大</button><button class="icon-btn" data-action="delete-item" data-type="note" data-id="${esc(n.id)}" aria-label="删除笔记">${icon('trash',13)}</button></span></div></article>`}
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
 const content=notes.length?groupMarkup:`<div class="knowledge-empty empty knowledge-empty-action"><div><strong>知识库还没有内容</strong><span>把项目复盘、方法经验或有用的代码片段沉淀在这里。</span></div><button class="btn primary" data-action="open-modal" data-modal="note">${icon('plus',14)} 写第一张卡片</button></div>`;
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
 ${notes.length?`<button class="knowledge-add-card" data-action="open-modal" data-modal="note"><span class="knowledge-add-icon">${icon('plus',20)}</span><span><strong>追加你自己的内容</strong><small>加入项目复盘、面试题、代码片段或日后想继续研究的问题。</small></span><span class="knowledge-add-action">新建知识卡片 ${icon('arrow',13)}</span></button>`:''}`;
}
let usageMonitorTimer = null;
let usageMonitorBusy = false;
let usageMonitorRefreshQueued = false;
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
 const summary=report?`<div class="setting-row"><div><strong>Storage 文件对象</strong><span>${report.totalObjects} 个 · ${usageFormatBytes(report.totalBytes)}</span></div><span class="pill">全部</span></div><div class="setting-row"><div><strong>仍被引用</strong><span>${report.referencedObjects} 个 · ${usageFormatBytes(report.referencedBytes)}</span></div><span class="pill green">保留</span></div><div class="setting-row"><div><strong>未被引用（可清理）</strong><span>${report.orphanObjects} 个 · ${usageFormatBytes(report.orphanBytes)}</span></div><span class="pill ${report.orphanObjects?'amber':'green'}">${report.orphanObjects?'待清理':'已干净'}</span></div>`:'';
 return `<section class="setting-card storage-cleanup-panel" id="storage-cleanup-panel"><div class="cloud-sync-head"><div><div class="cloud-sync-eyebrow">STORAGE MAINTENANCE</div><h3>Supabase Storage 清理</h3><p>扫描当前账号目录，识别本机与云端工作区都不再引用的孤儿文件。仍被知识卡片、当前编辑内容或撤销队列引用的附件会被保留。</p></div></div>${!user?'<div class="usage-monitor-empty">请先登录 Supabase 账号。</div>':!ready?'<div class="usage-monitor-empty">请先完成云端同步并解决冲突，确保状态为“云端已连接”后再清理。</div>':''}${summary}<div class="sync-auth-actions"><button class="btn ${storageCleanupBusy?'soft':'primary'}" data-action="scan-storage" ${!ready||storageCleanupBusy?'disabled':''}>${storageCleanupBusy?'扫描中…':'扫描未引用文件'}</button>${report&&report.orphanObjects?`<button class="btn danger" data-action="cleanup-storage" ${!ready||storageCleanupBusy?'disabled':''}>清理 ${report.orphanObjects} 个孤儿文件（${usageFormatBytes(report.orphanBytes)}）</button>`:''}</div>${storageCleanupError?`<p class="usage-monitor-error">${esc(storageCleanupError)}</p>`:''}<p class="usage-monitor-note">删除对象不可撤销。实际删除前会再次检查云端与本机引用，并且只操作当前账号 UUID 目录；模块删除后的自动回收会等待 10 秒撤销期结束。</p>${report?`<p class="usage-monitor-foot">最近扫描：${esc(new Date(report.scannedAt).toLocaleString('zh-CN'))}</p>`:''}</section>`;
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
 if(!confirm(`将永久删除当前扫描发现的 ${previous.orphanObjects} 个未被引用的 Storage 文件（约 ${usageFormatBytes(previous.orphanBytes)}）。系统会再次检查云端和本机引用。此操作不能撤销，确定继续吗？`))return;
 storageCleanupBusy=true;storageCleanupError='';updateStorageCleanupDom();
 try{
  storageCleanupReport=await api.cleanupOrphanedStorage();
  showToast(`Storage 清理完成：已删除 ${storageCleanupReport.deletedObjects||0} 个文件，释放约 ${usageFormatBytes(storageCleanupReport.deletedBytes||0)}。`);
  refreshSupabaseUsage(true);
 }catch(error){storageCleanupError=String(error&&error.message||error||'Storage 清理失败。');}
 finally{storageCleanupBusy=false;updateStorageCleanupDom();}
}

function updateUsageMonitorDom() {
 const panel=document.getElementById('supabase-usage-panel');
 if(!panel||ui.page!=='settings')return;
 const ss=window.EmbeddedSync?window.EmbeddedSync.getStatus():{};
 panel.outerHTML=renderUsageMonitor(ss);
}
async function refreshSupabaseUsage(silent=false) {
 if(usageMonitorBusy){usageMonitorRefreshQueued=true;return;}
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
  if(usageMonitorRefreshQueued){
   usageMonitorRefreshQueued=false;
   setTimeout(()=>refreshSupabaseUsage(true),0);
  }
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
 return `${pageHead('设置与数据','管理个人偏好、跨设备云同步与工作区数据。')}<div class="settings-grid"><section class="setting-card"><h3>个人偏好</h3><p>自定义显示称呼，让工作、学习与生活空间更贴合你的使用习惯。</p><form id="settings-form" data-form="settings"><div class="field"><label for="profile-name">显示称呼</label><input id="profile-name" name="profileName" maxlength="30" value="${esc(state.profileName||'朋友')}" placeholder="例如：小林" /></div><button class="btn primary" type="submit">保存偏好</button></form><div class="setting-row"><div><strong>当前本机数据</strong><span>日常记录、记账、知识卡片与资源收藏</span></div><span class="pill">${state.records.length+state.notes.length+state.resources.length+state.ledgerTransactions.length} 项</span></div><div class="setting-row"><div><strong>领域记录</strong><span>工作、学习与生活统一记录</span></div><span class="pill">3 个领域</span></div></section>
 <section class="setting-card"><h3>数据备份与迁移</h3><p>完整 ZIP 备份包含工作区数据及知识卡片附件二进制；JSON 仅包含文本数据与附件引用。</p><div class="setting-actions"><button class="btn primary" data-action="export-package">${icon('download',15)} 导出完整备份 ZIP</button><button class="btn" data-action="export-data">导出 JSON（不含附件）</button><label class="btn" for="import-file" style="cursor:pointer">${icon('upload',15)} 导入 ZIP / JSON</label><input id="import-file" type="file" accept="application/zip,.zip,application/json,.json" style="display:none" /></div><div class="notice"><strong>完整备份：</strong>会收集本机 IndexedDB 附件，以及当前账号可访问的 Supabase Storage 附件。若云端附件无法访问，完整备份会停止并提示，不会生成不完整的 ZIP。导入会替换当前本机工作区。</div><div class="setting-row" style="margin-top:12px"><div><strong>恢复初始数据</strong><span>清除此浏览器的记录、知识卡片与资源收藏</span></div><button class="btn danger small" data-action="reset-data">重置</button></div></section></div>
 <section class="setting-card cloud-sync-card"><div class="cloud-sync-head"><div><div class="cloud-sync-eyebrow">CLOUD WORKSPACE</div><h3>跨设备云同步</h3><p>在电脑、手机和平板登录同一账号，自动同步日常记录、记账数据、知识卡片、资源收藏和个人偏好。</p></div><span class="pill ${stateTone}">${esc(labels[ss.mode]||'同步状态')}</span></div><div class="sync-status-panel"><span class="sync-status-dot ${ss.mode==='linked'?'is-online':ss.mode==='conflict'?'is-conflict':''}"></span><div><strong>${esc(ss.message||'等待同步状态')}</strong>${ss.updatedAt?`<small>云端最近更新：${esc(new Date(ss.updatedAt).toLocaleString('zh-CN'))} · 版本 ${Number(ss.revision)||1}</small>`:''}${ss.error?`<small class="sync-error-text">${esc(ss.error)}</small>`:''}</div></div>${cloudActions}<details class="settings-advanced"><summary><span>容量监控与附件维护</span><small>项目用量 · 孤儿文件清理</small></summary><div class="settings-advanced-body">${renderUsageMonitor(ss)}${renderStorageCleanupPanel(ss)}</div></details><details class="sync-config-details" ${ss.configured?'':'open'}><summary>Supabase 连接配置</summary><form data-form="cloud-config" class="sync-config-form"><div class="field"><label for="sync-project-url">Project URL</label><input id="sync-project-url" name="url" type="url" required value="${esc(cfg.url||'')}" placeholder="https://your-project.supabase.co" autocomplete="url" /></div><div class="field"><label for="sync-publishable-key">Publishable key / anon key</label><input id="sync-publishable-key" name="publishableKey" type="text" required value="${esc(cfg.publishableKey||'')}" placeholder="sb_publishable_… 或旧版 eyJ… anon key" autocomplete="off" /></div><p class="sync-help">只能使用公开的 publishable/anon key。不要填写 secret 或 service_role 密钥。</p><div class="sync-auth-actions"><button class="btn primary" type="submit">${icon('check',14)} 保存并连接</button><button class="btn" type="button" data-action="sync-reconnect">重新初始化连接</button></div></form></details></section>
 <details class="setting-card release-notes-details" style="margin-top:14px"><summary><span><strong>发布说明 · V21.2.10</strong><small>当前版本：渲染分层与备份后台校验优化</small></span></summary><div class="release-notes-body"><p>V21.2.10 在保留原有页面内容、交互与工作区数据结构的前提下，将弹窗专属切换与页面主体渲染分离，减少打开/关闭弹窗时对背景页面的重复 DOM 构建；将 ZIP32 CRC32 计算迁移到独立 Web Worker，并保留 Worker 不可用时的兼容回退。工作区 Schema 与备份 ZIP 格式保持不变。</p><p>V21.2.10 同时修复完整备份导入时的 IndexedDB 无效查询键问题：媒体数据库升级至 V5，并将旧版布尔迁移标记规范化为合法字符串键；原有附件指纹补齐、字节级去重和备份完整性校验保持不变。</p><p>知行台是无构建步骤的 HTML/CSS/JavaScript 页面，云同步采用 Supabase 认证、数据库和安全策略。</p><div class="task-list"><div class="task-row"><div class="step-index">01</div><div class="task-copy"><strong>上传网站文件</strong><div class="sub">上传 index.html、styles.css、workspace-schema.js、media-store.js、media-hash-worker.js、backup-archive.js、backup-crc-worker.js、app.js、sync-client.js、sync-config.js 和 .nojekyll；新 Supabase 项目需运行 supabase/sql/workspace-schema.sql 和 supabase/sql/storage-media.sql，并将 Storage Global file size limit 设为 50 MB。</div></div></div><div class="task-row"><div class="step-index">02</div><div class="task-copy"><strong>配置 Supabase 认证</strong><div class="sub">允许 GitHub Pages 的实际站点地址，按需配置邮箱验证与回调地址。</div></div></div><div class="task-row"><div class="step-index">03</div><div class="task-copy"><strong>首次迁移并测试多设备</strong><div class="sub">首次登录明确迁移本机数据；其他设备可恢复云端工作区。</div></div></div></div><p style="margin-top:12px"><a href="https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site" target="_blank" rel="noopener noreferrer" style="font-size:11px;color:var(--green);font-weight:700">查看 GitHub Pages 官方指南 ${icon('external',12)}</a></p></div></details>`;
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
function renderLedgerModal(type){
 const tx=type==='ledger-entry'&&ui.ledgerTransactionId?state.ledgerTransactions.find(item=>item.id===ui.ledgerTransactionId):null;
 const person=type==='ledger-person'&&ui.ledgerPersonId?state.ledgerPeople.find(item=>item.id===ui.ledgerPersonId):null;
 const item=type==='ledger-item'&&ui.ledgerItemId?state.ledgerItems.find(entry=>entry.id===ui.ledgerItemId):null;
 const category=type==='ledger-category'&&ui.ledgerCategoryId?state.ledgerCategories.find(entry=>entry.id===ui.ledgerCategoryId):null;
 const inputType=tx?.type||ui.ledgerType||'expense';
 const categoryOptions=(selectedId='',kind=inputType)=>state.ledgerCategories.filter(entry=>entry.type===kind).map(entry=>`<option value="${esc(entry.id)}" ${entry.id===selectedId?'selected':''}>${esc(entry.name)}</option>`).join('');
 const peopleOptions=state.ledgerPeople.map(entry=>`<option value="${esc(entry.id)}" ${entry.id===(tx?.personId||'')?'selected':''}>${esc(entry.name)}</option>`).join('');
 if(type==='ledger-entry'){
  const canSave=state.ledgerPeople.length>0;
  return `<div class="modal-backdrop"><section class="modal ledger-modal" role="dialog" aria-modal="true" aria-label="${tx?'编辑记账':'新增记账'}"><div class="modal-head"><div><span class="eyebrow">PERSONAL FINANCE</span><h2>${tx?'编辑记账':inputType==='income'?'记录收入':'记录支出'}</h2><p>金额按人民币记账，保存后会参与类别和记账人统计。</p></div><button class="modal-close" data-action="close-modal" aria-label="关闭">${icon('close',16)}</button></div>
  ${canSave?`<form data-form="ledger-entry" data-id="${esc(tx?.id||'')}"><div class="field-row"><div class="field"><label>收支类型 *</label><select name="type" data-ledger-entry-type><option value="expense" ${inputType==='expense'?'selected':''}>支出</option><option value="income" ${inputType==='income'?'selected':''}>收入</option></select></div><div class="field"><label>记账日期 *</label><input type="date" name="date" required value="${esc(tx?.date||todayStr())}" /></div></div><div class="field-row"><div class="field"><label>记账人 *</label><select name="personId" required><option value="">请选择记账人</option>${peopleOptions}</select></div><div class="field"><label>金额（人民币） *</label><input name="amount" type="number" min="0.01" max="10000000000" step="0.01" required value="${tx?(tx.amountCents/100).toFixed(2):''}" placeholder="0.00" /></div></div><div class="field"><label>记账事项 *</label><input name="itemName" data-ledger-item-name list="ledger-item-suggestions" maxlength="120" required value="${esc(tx?.itemName||'')}" placeholder="例如：早餐、地铁、房租、工资" /><datalist id="ledger-item-suggestions">${state.ledgerItems.filter(entry=>entry.type===inputType).map(entry=>`<option value="${esc(entry.name)}"></option>`).join('')}</datalist></div><div class="field"><label>所属类别 *</label><select name="categoryId" data-ledger-category-select required>${categoryOptions(tx?.categoryId||'',inputType)}</select></div><div class="field"><label>备注</label><textarea name="note" maxlength="2000" placeholder="可填写商户、用途或其他说明">${esc(tx?.note||'')}</textarea></div><div class="modal-actions"><button type="button" class="btn" data-action="close-modal">取消</button><button class="btn primary" type="submit">${icon('check',15)} ${tx?'保存修改':'保存记账'}</button></div></form>`:`<div class="ledger-empty-chart"><strong>请先创建一位记账人</strong><p>记账记录必须关联到记账人，方便后续按人统计。</p><button class="btn primary" data-action="new-ledger-person">＋ 创建记账人</button></div>`}</section></div>`;
 }
 if(type==='ledger-person')return `<div class="modal-backdrop"><section class="modal ledger-modal" role="dialog" aria-modal="true" aria-label="${person?'编辑':'新增'}记账人"><div class="modal-head"><div><h2>${person?'编辑记账人':'新增记账人'}</h2><p>例如：我、配偶、孩子或家庭成员。</p></div><button class="modal-close" data-action="close-modal" aria-label="关闭">${icon('close',16)}</button></div><form data-form="ledger-person" data-id="${esc(person?.id||'')}"><div class="field"><label>记账人名称 *</label><input name="name" required maxlength="80" value="${esc(person?.name||'')}" placeholder="输入名称" /></div><div class="modal-actions"><button type="button" class="btn" data-action="close-modal">取消</button><button class="btn primary" type="submit">保存</button></div></form></section></div>`;
 if(type==='ledger-item'){
  const kind=item?.type||ui.ledgerType||'expense';
  return `<div class="modal-backdrop"><section class="modal ledger-modal" role="dialog" aria-modal="true" aria-label="${item?'编辑':'新增'}记账事项"><div class="modal-head"><div><h2>${item?'编辑记账事项':'新增记账事项'}</h2><p>将常用事项保存为选项，录入时可快速选择。</p></div><button class="modal-close" data-action="close-modal" aria-label="关闭">${icon('close',16)}</button></div><form data-form="ledger-item" data-id="${esc(item?.id||'')}"><div class="field"><label>事项名称 *</label><input name="name" required maxlength="100" value="${esc(item?.name||'')}" placeholder="例如：早餐、公交、房租、工资" /></div><div class="field-row"><div class="field"><label>收支类型 *</label><select name="type" data-ledger-item-type><option value="expense" ${kind==='expense'?'selected':''}>支出</option><option value="income" ${kind==='income'?'selected':''}>收入</option></select></div><div class="field"><label>默认分类 *</label><select name="categoryId" data-ledger-category-select required>${categoryOptions(item?.categoryId||'',kind)}</select></div></div><div class="modal-actions"><button type="button" class="btn" data-action="close-modal">取消</button><button class="btn primary" type="submit">保存事项</button></div></form></section></div>`;
 }
 if(type==='ledger-category'){
  const kind=category?.type||ui.ledgerType||'expense';
  return `<div class="modal-backdrop"><section class="modal ledger-modal" role="dialog" aria-modal="true" aria-label="${category?'编辑':'新增'}收支类别"><div class="modal-head"><div><h2>${category?'编辑收支类别':'新增收支类别'}</h2><p>类别用于统计图表和每笔记账的归类。</p></div><button class="modal-close" data-action="close-modal" aria-label="关闭">${icon('close',16)}</button></div><form data-form="ledger-category" data-id="${esc(category?.id||'')}"><div class="field"><label>类别名称 *</label><input name="name" required maxlength="80" value="${esc(category?.name||'')}" placeholder="例如：宠物、旅行、保险" /></div><div class="field-row"><div class="field"><label>收支类型 *</label><select name="type"><option value="expense" ${kind==='expense'?'selected':''}>支出</option><option value="income" ${kind==='income'?'selected':''}>收入</option></select></div><div class="field"><label>图表颜色</label><input name="color" type="color" value="${esc(category?.color||'#82a58a')}" /></div></div><div class="modal-actions"><button type="button" class="btn" data-action="close-modal">取消</button><button class="btn primary" type="submit">保存分类</button></div></form></section></div>`;
 }
 return '';
}
function renderModal(){
 const type=ui.modal;if(type==='record')return renderRecordModal();if(type==='resource-detail')return renderResourceDetailModal();if(type==='knowledge-detail')return renderKnowledgeDetailModal();if(['ledger-entry','ledger-person','ledger-item','ledger-category'].includes(type))return renderLedgerModal(type);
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
 refreshCrossTabMediaLease();
 const timer=undoExpiryTimers.get(id);if(timer)clearTimeout(timer);undoExpiryTimers.delete(id);
 return entry;
}
function cleanupExpiredStorageMedia(entry){
 const references=Array.isArray(entry?.mediaCandidates)?entry.mediaCandidates:[];
 if(!references.length)return;
 const local=references.filter(reference=>window.EmbeddedMediaStore?.isReference(reference));
 const storage=references.filter(reference=>!window.EmbeddedMediaStore?.isReference(reference));
 const tasks=[];let unavailable=false;
 if(local.length)tasks.push({kind:'local',promise:cleanupRemovedLocalMedia(local,{forceIfUnreferenced:true})});
 const api=window.EmbeddedSync;
 if(storage.length&&api&&typeof api.cleanupRemovedMedia==='function')tasks.push({kind:'cloud',promise:api.cleanupRemovedMedia(storage)});
 else if(storage.length)unavailable=true;
 Promise.allSettled(tasks.map(task=>task.promise)).then(results=>{
  let deleted=0;let failed=unavailable?1:0;
  results.forEach((result,index)=>{
   if(result.status==='fulfilled')deleted+=Math.max(0,Number(result.value&&result.value.deletedObjects)||Number(result.value)||0);
   else{failed++;console.warn('[ZhixingWorkspace] Attachment cleanup deferred.',tasks[index].kind,result.reason);}
  });
  if(deleted)showToast(`已释放 ${deleted} 个不再使用的附件对象。${failed?'部分附件暂未清理，可稍后在 Storage 清理中重试。':''}`);
  else if(failed)showToast('部分附件暂未清理，可稍后在“设置与数据 → Storage 清理”中重试。');
 });
}
function cleanupRemovedKnowledgeMedia(previousContent,nextContent){
 const previousReferences=collectWorkspaceStorageMediaReferences(previousContent);
 const nextReferences=collectWorkspaceStorageMediaReferences(nextContent);
 const removedReferences=Array.from(previousReferences).filter(reference=>!nextReferences.has(reference));
 if(!removedReferences.length)return Promise.resolve({deletedObjects:0,skippedReferenced:0});
 const localReferences=removedReferences.filter(reference=>window.EmbeddedMediaStore?.isReference(reference));
 const storageReferences=removedReferences.filter(reference=>!window.EmbeddedMediaStore?.isReference(reference));
 const tasks=[];let cleanupUnavailable=false;
 if(localReferences.length)tasks.push({kind:'local',promise:cleanupRemovedLocalMedia(localReferences,{forceIfUnreferenced:true})});
 const api=window.EmbeddedSync;
 if(storageReferences.length&&api&&typeof api.cleanupRemovedMedia==='function')tasks.push({kind:'cloud',promise:api.cleanupRemovedMedia(storageReferences)});
 if(storageReferences.length&&(!api||typeof api.cleanupRemovedMedia!=='function')){
  cleanupUnavailable=true;
  console.warn('[ZhixingWorkspace] Removed Storage references were saved, but cloud cleanup is unavailable.');
 }
 return Promise.allSettled(tasks.map(task=>task.promise)).then(results=>{
  let deleted=0;let failures=cleanupUnavailable?1:0;
  results.forEach((result,index)=>{
   if(result.status==='fulfilled')deleted+=Math.max(0,Number(result.value&&result.value.deletedObjects)||Number(result.value)||0);
   else{failures++;console.warn('[ZhixingWorkspace] Removed attachment cleanup deferred.',tasks[index].kind,result.reason);}
  });
  if(deleted)showToast(`已释放 ${deleted} 个不再使用的附件对象。${failures?'部分附件暂未清理，可稍后在 Storage 清理中重试。':''}`);
  else if(failures)showToast('知识卡片已保存，但部分附件暂未清理。云端附件可在“设置与数据 → Storage 清理”中重试。');
  return {deletedObjects:deleted,skippedReferenced:Math.max(0,removedReferences.length-deleted),cleanupFailures:failures};
 });
}

function expireUndoEntry(id,force=false){
 const entry=pendingDeleteUndos.find(item=>item.id===id);
 if(!entry)return;
 const remaining=entry.expiresAt-Date.now();
 if(!force&&remaining>0){scheduleUndoExpiry(entry);return;}
 removePendingUndoEntry(id);persistPendingDeleteUndos();cleanupExpiredStorageMedia(entry);
 const root=document.getElementById('toast-root');root?.querySelectorAll('.toast-undo').forEach(node=>{if(node.dataset.undoId===id){node.classList.add('is-leaving');setTimeout(()=>node.remove(),170);}});
 stopUndoProgressTimerIfIdle();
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
  node.innerHTML=`<span class="toast-undo-icon" aria-hidden="true">↶</span><span class="toast-undo-copy"><strong>${esc(title)}</strong><small>${esc(subtitle)} · <span data-undo-seconds>${Math.ceil(remaining/1000)}</span> 秒内可单独撤销</small></span><button type="button" class="toast-undo-action" data-action="undo-delete" data-undo-id="${esc(entry.id)}" aria-keyshortcuts="Control+Z Meta+Z" aria-label="撤销删除：${esc(label)}">撤销</button><button type="button" class="toast-undo-delete-action" data-action="delete-now" data-undo-id="${esc(entry.id)}" aria-label="立即永久删除：${esc(label)}">立即删除</button><span class="toast-undo-progress" aria-hidden="true"><span data-undo-progress style="width:${(ratio*100).toFixed(2)}%"></span></span>`;
  root.append(node);
  scheduleUndoExpiry(entry);
 });
 persistPendingDeleteUndos();
 ensureUndoProgressTimer();
 stopUndoProgressTimerIfIdle();
 refreshCrossTabMediaLease();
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
  const validMediaReference=ref=>/^supabase-storage:\/\/knowledge-media\/[0-9a-f-]{36}\/[a-z0-9][a-z0-9._-]{0,159}$/i.test(String(ref))||/^indexeddb-media:\/\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(ref));
  const normalizeEntry=entry=>{
   const patch=entry.patch;
   const stored=Array.isArray(entry.mediaCandidates)?entry.mediaCandidates.filter(validMediaReference):[];
   const derived=stored.length?stored:Array.from(collectUndoPatchMediaReferences(patch)).filter(validMediaReference);
   return {id:entry.id,type:['record','resource','note'].includes(entry.type)?entry.type:'',label:String(entry.label||'已删除内容').slice(0,180),detail:String(entry.detail||'').slice(0,240),affectedCount:Math.max(1,Math.min(500,Number(entry.affectedCount)||1)),createdAt:Number(entry.createdAt)||Date.now(),expiresAt:Number(entry.expiresAt),patch,mediaCandidates:derived.slice(0,5000)};
  };
  const raw=sessionStorage.getItem(UNDO_STORAGE_KEY);
  if(raw){
   const candidate=JSON.parse(raw);if(!Array.isArray(candidate))return false;
   const valid=candidate.filter(entry=>entry&&typeof entry.id==='string'&&entry.patch&&typeof entry.patch==='object'&&Number.isFinite(entry.expiresAt)).slice(-40).map(normalizeEntry);
   const now=Date.now();const expired=valid.filter(entry=>entry.expiresAt<=now);pendingDeleteUndos=valid.filter(entry=>entry.expiresAt>now);
   // A tab may be closed or suspended while the Undo countdown is running.
   // Expired entries must be finalized on startup, not silently discarded.
   persistPendingDeleteUndos();refreshCrossTabMediaLease();
   expired.forEach(cleanupExpiredStorageMedia);
   pendingDeleteUndos.forEach(scheduleUndoExpiry);return pendingDeleteUndos.length>0;
  }
  // Migrate a pending single-snapshot undo created by V6. The state currently on
  // disk is the post-delete version; derive a selective inverse patch from it.
  const legacyRaw=sessionStorage.getItem(LEGACY_UNDO_STORAGE_KEY);if(!legacyRaw)return false;
  const legacy=JSON.parse(legacyRaw);sessionStorage.removeItem(LEGACY_UNDO_STORAGE_KEY);
  if(!legacy||typeof legacy.snapshot!=='string'||!Number.isFinite(legacy.expiresAt))return false;
  const before=normalizeWorkspaceState(JSON.parse(legacy.snapshot),true),patch=buildUndoPatch(before,state);
  if(!patch)return false;
  const entry={id:uid('undo'),type:'',label:String(legacy.label||'已删除内容'),detail:'旧版本待撤销操作',affectedCount:1,createdAt:Date.now(),expiresAt:legacy.expiresAt,patch,mediaCandidates:Array.from(collectUndoPatchMediaReferences(patch)).filter(validMediaReference)};
  if(entry.expiresAt<=Date.now()){
   pendingDeleteUndos=[];persistPendingDeleteUndos();refreshCrossTabMediaLease();cleanupExpiredStorageMedia(entry);return false;
  }
  pendingDeleteUndos=[entry];pendingDeleteUndos.forEach(scheduleUndoExpiry);persistPendingDeleteUndos();return true;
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
function navigate(page){if(!['dashboard','records','ledger','resources','knowledge','settings','search'].includes(page))page='dashboard';ui.page=page;ui.modal=null;renderApp();window.scrollTo({top:0,behavior:'smooth'});}
function openRecord(id){if(!state.records.some(r=>r.id===id))return;ui.recordId=id;ui.recordModalMode='view';ui.modal='record';if(ui.page==='records')renderApp();else renderModalApp();}
const workspaceNoteMediaReferenceCache=new WeakMap();
let persistedLocalMediaSnapshotRaw;
let persistedLocalMediaSnapshotReferences=new Set();
const STABLE_MEDIA_REFERENCE_PATTERN=/^(?:supabase-storage:\/\/knowledge-media\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/[a-z0-9][a-z0-9._-]{0,159}|indexeddb-media:\/\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i;
const INLINE_MEDIA_DATA_URL_PATTERN=/^data:[a-z0-9.+-]+\/[a-z0-9.+-]+;base64,[a-z0-9+/=]+$/i;
function addRichContentMediaReference(reference,kind,result,includeInline){
 const value=String(reference||'').trim();if(!value)return;
 if(STABLE_MEDIA_REFERENCE_PATTERN.test(value)){result.add(value);return;}
 if(includeInline&&INLINE_MEDIA_DATA_URL_PATTERN.test(value)&&(kind==='image'||kind==='attachment'))result.add(value);
}
function parseFallbackHtmlAttributes(tag){
 const attributes={};const body=String(tag||'').replace(/^<[^\s>]+|\/?\s*>$/g,'');
 const pattern=/([^\s=<>\/]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g;let match;
 while((match=pattern.exec(body)))attributes[match[1].toLowerCase()]=match[2]??match[3]??match[4]??'';
 return attributes;
}
function collectRichContentMediaReferences(content,result=new Set(),includeInline=false){
 if(typeof content!=='string'||!content.trim()||!isRichKnowledgeHtml(content))return result;
 let html=content;
 if(typeof DOMParser!=='undefined'){
  try{html=sanitizeKnowledgeHtml(content);}catch(error){console.warn('[ZhixingWorkspace] Rich media reference parsing was deferred.',error);return result;}
  if(!html)return result;
  const parsed=new DOMParser().parseFromString(html,'text/html');
  parsed.querySelectorAll('img[src]').forEach(node=>addRichContentMediaReference(node.getAttribute('data-media-ref')||node.getAttribute('data-storage-ref')||node.getAttribute('src'),'image',result,includeInline));
  parsed.querySelectorAll('a.rich-attachment[download][href]').forEach(node=>addRichContentMediaReference(node.getAttribute('data-media-ref')||node.getAttribute('data-storage-ref')||node.getAttribute('href'),'attachment',result,includeInline));
  return result;
 }
 // Legacy browsers without DOMParser use a deliberately narrow tag parser. Only
 // actual IMG elements and explicit downloadable rich-attachment anchors count;
 // arbitrary URL text and ordinary links are never treated as media references.
 const tags=String(content).match(/<(?:img|a)\b[^>]*>/ig)||[];
 tags.forEach(tag=>{
  const isImage=/^<img\b/i.test(tag),attrs=parseFallbackHtmlAttributes(tag);
  if(isImage)addRichContentMediaReference(attrs['data-media-ref']||attrs['data-storage-ref']||attrs.src,'image',result,includeInline);
  else if(String(attrs.class||'').split(/\s+/).includes('rich-attachment')&&Object.prototype.hasOwnProperty.call(attrs,'download'))addRichContentMediaReference(attrs['data-media-ref']||attrs['data-storage-ref']||attrs.href,'attachment',result,includeInline);
 });
 return result;
}
function collectUndoPatchMediaReferences(patch,result=new Set(),inNotes=false){
 if(!patch||typeof patch!=='object')return result;
 if(patch.kind==='value'){
  if(inNotes){collectRichContentMediaReferences(patch.before,result,false);collectRichContentMediaReferences(patch.after,result,false);}
  return result;
 }
 if(patch.kind==='object'){
  (Array.isArray(patch.changes)?patch.changes:[]).forEach(change=>{
   const notesPath=inNotes||change.key==='notes';
   if(change.key==='content'&&inNotes){
    if(change.op==='restore')collectRichContentMediaReferences(change.value,result,false);
    else if(change.op==='update')collectUndoPatchMediaReferences(change.patch,result,true);
   }else if(change.key==='notes'&&change.op==='restore'){
    if(Array.isArray(change.value))change.value.forEach(note=>collectRichContentMediaReferences(note?.content,result,false));
    else if(change.value&&typeof change.value.content==='string')collectRichContentMediaReferences(change.value.content,result,false);
   }else if(change.op==='update')collectUndoPatchMediaReferences(change.patch,result,notesPath);
   else if(notesPath&&change.op==='restore'&&change.value&&typeof change.value.content==='string')collectRichContentMediaReferences(change.value.content,result,false);
  });
 }else if(patch.kind==='array'){
  const notesPath=inNotes||(Array.isArray(patch.path)&&patch.path.includes('notes'));
  (Array.isArray(patch.changes)?patch.changes:[]).forEach(change=>{
   if(notesPath&&change.op==='restore'&&change.value&&typeof change.value.content==='string')collectRichContentMediaReferences(change.value.content,result,false);
   else if(change.op==='update')collectUndoPatchMediaReferences(change.patch,result,notesPath);
  });
 }
 return result;
}
function collectKnowledgeNoteMediaReferences(note,result){
 if(!note||typeof note!=='object')return result;
 const content=typeof note.content==='string'?note.content:'';
 let cached=workspaceNoteMediaReferenceCache.get(note);
 if(!cached||cached.content!==content){
  const references=collectRichContentMediaReferences(content,new Set(),false);
  cached={content,references:Array.from(references)};
  workspaceNoteMediaReferenceCache.set(note,cached);
 }
 cached.references.forEach(reference=>result.add(reference));
 return result;
}
function collectWorkspaceStorageMediaReferences(value,result=new Set()){
 if(typeof value==='string')return collectRichContentMediaReferences(value,result,false);
 if(!value||typeof value!=='object')return result;
 if(Array.isArray(value.notes))value.notes.forEach(note=>collectKnowledgeNoteMediaReferences(note,result));
 else if(value.kind==='object'||value.kind==='array'||value.kind==='value')collectUndoPatchMediaReferences(value,result,false);
 return result;
}
function collectLiveLocalMediaReferences(){
 const store=window.EmbeddedMediaStore;
 const live=collectWorkspaceStorageMediaReferences(state);
 // localStorage is shared across tabs. Read its current value on every guard
 // check, but parse and scan it only when the exact persisted payload changes.
 try{
  const persisted=localStorage.getItem(STORAGE_KEY);
  if(persisted!==persistedLocalMediaSnapshotRaw){
   persistedLocalMediaSnapshotRaw=persisted;
   persistedLocalMediaSnapshotReferences=new Set();
   if(persisted)collectWorkspaceStorageMediaReferences(JSON.parse(persisted),persistedLocalMediaSnapshotReferences);
  }
  persistedLocalMediaSnapshotReferences.forEach(reference=>live.add(reference));
 }catch(_){}
 pendingDeleteUndos.forEach(entry=>collectWorkspaceStorageMediaReferences(entry.patch,live));
 collectCrossTabMediaLeaseReferences().forEach(reference=>live.add(reference));
 stagedLocalMediaReferences.forEach(reference=>live.add(reference));
 document.querySelectorAll('[data-rich-editor]').forEach(editor=>{
  collectWorkspaceStorageMediaReferences(editor.innerHTML,live);
  const session=editor.closest('.rich-editor-shell')?._richMediaSession;
  session?.uploadedRefs?.forEach(reference=>live.add(reference));
 });
 return new Set(Array.from(live).filter(reference=>store?.isReference(reference)));
}
function scheduleLocalMediaGc(delay=LOCAL_MEDIA_REFERENCE_GRACE_MS+250){
 const dueAt=Date.now()+Math.max(0,Number(delay)||0);
 // Keep the earliest pending sweep; a later lease refresh must not postpone an
 // already scheduled cleanup for a recently adopted or newly orphaned record.
 if(localMediaGcTimer&&localMediaGcTimerAt<=dueAt)return;
 if(localMediaGcTimer)clearTimeout(localMediaGcTimer);
 localMediaGcTimerAt=dueAt;
 localMediaGcTimer=setTimeout(()=>{
  localMediaGcTimer=null;localMediaGcTimerAt=0;
  cleanupOrphanedLocalMedia().catch(error=>console.warn('[ZhixingWorkspace] Delayed local media reconciliation was deferred.',error));
 },Math.max(0,dueAt-Date.now()));
}
function isRecentlyReferencedLocalMedia(record){
 const stamp=Number(record&&record.lastReferencedAt)||0;
 return stamp>0&&Date.now()-stamp<LOCAL_MEDIA_REFERENCE_GRACE_MS;
}
function cleanupRemovedLocalMedia(references,options={}){
 const store=window.EmbeddedMediaStore;if(!store||typeof store.deleteMany!=='function')return Promise.resolve(0);
 const local=Array.from(new Set((references||[]).filter(reference=>store.isReference(reference))));if(!local.length)return Promise.resolve(0);
 // Explicitly removed references can be reclaimed immediately after durable save
 // or Undo expiry. Cross-tab leases, persisted workspace, Undo and editor roots
 // remain authoritative guards; the grace period is only for background sweeps.
 const forceIfUnreferenced=options.forceIfUnreferenced===true;
 const guard=(reference,record)=>(forceIfUnreferenced||!isRecentlyReferencedLocalMedia(record))&&!collectLiveLocalMediaReferences().has(reference);
 const task=typeof store.deleteManyIf==='function'
  ?store.deleteManyIf(local,guard)
  :Promise.resolve().then(async()=>{
    const entries=await store.list();const byRef=new Map(entries.map(entry=>[entry.reference,entry]));
    const safe=local.filter(reference=>(forceIfUnreferenced||!isRecentlyReferencedLocalMedia(byRef.get(reference)))&&!collectLiveLocalMediaReferences().has(reference));
    return safe.length?store.deleteMany(safe):0;
   });
 return Promise.resolve(task).finally(scheduleLocalMediaGc);
}
async function cleanupOrphanedLocalMedia(){
 const store=window.EmbeddedMediaStore;if(!store||typeof store.list!=='function'||typeof store.deleteMany!=='function')return 0;
 if(localMediaGcPromise)return localMediaGcPromise;
 const task=(async()=>{
  const entries=await store.list();
  const live=collectLiveLocalMediaReferences();
  const recentOrphans=entries.some(entry=>store.isReference(entry.reference)&&isRecentlyReferencedLocalMedia(entry)&&!live.has(entry.reference));
  if(recentOrphans)scheduleLocalMediaGc();
  const candidates=entries.filter(entry=>store.isReference(entry.reference)&&!isRecentlyReferencedLocalMedia(entry)&&!live.has(entry.reference)).map(entry=>entry.reference);
  if(!candidates.length)return 0;
  if(typeof store.deleteManyIf==='function')return store.deleteManyIf(candidates,(reference,record)=>!isRecentlyReferencedLocalMedia(record)&&!collectLiveLocalMediaReferences().has(reference));
  const safe=candidates.filter(reference=>!collectLiveLocalMediaReferences().has(reference));
  return safe.length?store.deleteMany(safe):0;
 })();
 localMediaGcPromise=task;
 try{return await task;}finally{if(localMediaGcPromise===task)localMediaGcPromise=null;}
}
async function cleanupImportedPreviousMedia(references){
 const list=Array.from(new Set(references||[]));
 const local=list.filter(reference=>window.EmbeddedMediaStore?.isReference(reference));
 const cloud=list.filter(reference=>/^supabase-storage:\/\/knowledge-media\//i.test(String(reference)));
 const tasks=[];let cleanupFailures=0;
 if(local.length)tasks.push({kind:'local',promise:cleanupRemovedLocalMedia(local,{forceIfUnreferenced:true})});
 const api=window.EmbeddedSync;
 if(cloud.length&&api&&typeof api.cleanupRemovedMedia==='function')tasks.push({kind:'cloud',promise:api.cleanupRemovedMedia(cloud)});
 else if(cloud.length){cleanupFailures++;console.warn('[ZhixingWorkspace] Cloud media references were replaced, but the Storage cleanup API is unavailable; cleanup can be retried in Storage settings.');}
 const results=await Promise.allSettled(tasks.map(task=>task.promise));
 let released=0;
 results.forEach((result,index)=>{
  if(result.status==='fulfilled')released+=Math.max(0,Number(result.value&&result.value.deletedObjects)||Number(result.value)||0);
  else{cleanupFailures++;console.warn('[ZhixingWorkspace] Imported media cleanup task failed and can be retried independently.',result.reason,tasks[index].kind);}
 });
 // Run local GC even if cloud Storage cleanup fails; one backend must not block
 // reconciliation of the other. Both paths report only confirmed deletions.
 try{released+=await cleanupOrphanedLocalMedia();}
 catch(error){cleanupFailures++;console.warn('[ZhixingWorkspace] Local orphan reconciliation after import was deferred.',error);}
 if(cleanupFailures)showToast('备份已恢复，但部分旧附件暂未清理；可稍后在“设置与数据 → Storage 清理”重试。');
 return {deletedObjects:released,cleanupFailures};
}
function removeItem(type,id){
 const key={record:'records',resource:'resources',note:'notes'}[type];if(!key)return;
 const target=(state[key]||[]).find(item=>item.id===id);if(!target)return;
 const before=JSON.parse(JSON.stringify(state));const beforeResourceTagFilter=ui.resourceTagFilter;const label=target.title||({record:'日常记录',resource:'资源收藏',note:'知识卡片'}[type]);
 state[key]=state[key].filter(item=>item.id!==id);
 if(type==='resource'&&ui.resourceTagFilter&&!state.resources.some(resource=>String(resource.tag||'').trim()===String(ui.resourceTagFilter).trim()))ui.resourceTagFilter='';
 if(type==='note'&&ui.noteId===id){ui.modal=null;ui.noteId=null;}
 if(type==='resource'&&ui.resourceId===id){ui.modal=null;ui.resourceId=null;ui.resourceMode='view';}
 if(type==='record'&&ui.recordId===id){ui.modal=null;ui.recordId=null;}
 const mediaBefore=collectWorkspaceStorageMediaReferences(before);const mediaAfter=collectWorkspaceStorageMediaReferences(state);
 const mediaCandidates=Array.from(mediaBefore).filter(reference=>!mediaAfter.has(reference));preserveUndoOnNextSave=true;
 if(!save()){state=before;ui.resourceTagFilter=beforeResourceTagFilter;preserveUndoOnNextSave=false;renderApp();showToast('删除操作未能可靠保存，已恢复内容和附件引用。');return;}
 const after=JSON.parse(JSON.stringify(state));const patch=buildUndoPatch(before,after);
 if(patch){adjustUndoPatchArrayIndexes(patch,before,pendingDeleteUndos);showUndoToast({id:uid('undo'),type,label,createdAt:Date.now(),expiresAt:Date.now()+UNDO_DELETE_WINDOW_MS,patch,mediaCandidates});}
 renderApp();renderUndoToasts();
}
function downloadBlob(blob,filename){
 const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download=filename;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
}
function downloadText(text,filename,mime='text/plain;charset=utf-8'){downloadBlob(new Blob([text],{type:mime}),filename);}
function collectBackupMediaReferences(value,result=new Set()){
 // Only knowledge-card rich content can own binary media in the workspace
 // schema. Records, resource URLs/descriptions and ledger notes are plain text;
 // scanning every string would mistakenly package pasted/stale media URLs.
 if(!value||typeof value!=='object'||!Array.isArray(value.notes))return result;
 value.notes.forEach(note=>collectRichContentMediaReferences(note?.content,result,true));
 return result;
}
function replaceRichContentMediaReferences(content,referenceMap){
 if(typeof content!=='string'||!content||!referenceMap||!referenceMap.size)return content;
 const applyReference=(node,attribute)=>{
  const current=node.getAttribute('data-media-ref')||node.getAttribute('data-storage-ref')||node.getAttribute(attribute)||'';
  if(!referenceMap.has(current))return;
  const next=String(referenceMap.get(current));node.setAttribute(attribute,next);
  node.removeAttribute('data-media-resolved');node.removeAttribute('data-storage-resolved');
  if(next.startsWith('indexeddb-media://')){node.setAttribute('data-media-ref',next);node.removeAttribute('data-storage-ref');}
  else if(next.startsWith('supabase-storage://')){node.setAttribute('data-storage-ref',next);node.removeAttribute('data-media-ref');}
  else{node.removeAttribute('data-media-ref');node.removeAttribute('data-storage-ref');}
 };
 if(typeof DOMParser!=='undefined'){
  const html=sanitizeKnowledgeHtml(content);if(!html)return html;
  const parsed=new DOMParser().parseFromString(html,'text/html');
  parsed.querySelectorAll('img[src]').forEach(node=>applyReference(node,'src'));
  parsed.querySelectorAll('a.rich-attachment[download][href]').forEach(node=>applyReference(node,'href'));
  return parsed.body.innerHTML;
 }
 return String(content).replace(/<(?:img|a)\b[^>]*>/ig,tag=>{
  const attrs=parseFallbackHtmlAttributes(tag),isImage=/^<img\b/i.test(tag);
  const isAttachment=!isImage&&String(attrs.class||'').split(/\s+/).includes('rich-attachment')&&Object.prototype.hasOwnProperty.call(attrs,'download');
  if(!isImage&&!isAttachment)return tag;
  const current=attrs['data-media-ref']||attrs['data-storage-ref']||(isImage?attrs.src:attrs.href)||'';
  if(!referenceMap.has(current))return tag;
  const next=String(referenceMap.get(current));
  return tag.replace(/(\b(?:src|href|data-media-ref|data-storage-ref)\s*=\s*)(["'])(.*?)\2/ig,(full,prefix,quote,value)=>value===current?`${prefix}${quote}${next}${quote}`:full)
   .replace(/\sdata-(?:media|storage)-resolved(?:=(?:"[^"]*"|'[^']*'))?/ig,'');
 });
}
function replaceBackupMediaReferences(value,referenceMap){
 if(!value||typeof value!=='object'||!Array.isArray(value.notes))return value;
 const output=JSON.parse(JSON.stringify(value));
 output.notes=output.notes.map(note=>isPlainObject(note)?{...note,content:replaceRichContentMediaReferences(String(note.content||''),referenceMap)}:note);
 return output;
}

let legacyMediaMigrationPromise=null;
async function migrateLegacyInlineMediaToIndexedDb(){
 if(legacyMediaMigrationPromise)return legacyMediaMigrationPromise;
 const task=(async()=>{
 const store=window.EmbeddedMediaStore;if(!store||typeof store.putManyDeduplicated!=='function')return {changed:false,skipped:true};
 const original=state;const originalJson=JSON.stringify(original);const matches=new Set();
 (Array.isArray(original.notes)?original.notes:[]).forEach(note=>collectRichContentMediaReferences(note?.content,matches,true));
 const sources=Array.from(matches).filter(reference=>reference.startsWith('data:'));
 if(!sources.length)return {changed:false};
 const items=[];
 for(const dataUrl of sources){
  const parsed=/^data:([a-z0-9.+-]+\/[a-z0-9.+-]+);base64,([a-z0-9+/=]+)$/i.exec(dataUrl);
  if(!parsed)throw new Error('旧版附件格式无法识别；没有修改原工作区。');
  const response=await fetch(dataUrl);if(!response.ok)throw new Error('读取旧版内嵌附件失败；没有修改原工作区。');
  const blob=await response.blob();let mime=parsed[1].toLowerCase();
  if(['application/x-zip-compressed','application/x-zip','multipart/x-zip'].includes(mime))mime='application/zip';
  items.push({blob,mime,name:'legacy.'+String(mime.split('/')[1]||'bin').replace(/[^a-z0-9]/g,'')});
 }
 const staged=await store.putManyDeduplicated(items);const references=staged.references||[];const createdReferences=staged.createdReferences||[];references.forEach(reference=>stagedLocalMediaReferences.add(reference));refreshCrossTabMediaLease();const map=new Map(sources.map((source,index)=>[source,references[index]]));
 let committed=false;
 try{
  if(JSON.stringify(state)!==originalJson)throw new Error('迁移期间工作区发生变化，已取消旧附件迁移。');
  const migrated=replaceBackupMediaReferences(original,map);
  localStorage.setItem(STORAGE_KEY,JSON.stringify(migrated));state=migrated;committed=true;
 }catch(error){if(!committed&&createdReferences.length)await store.deleteMany(createdReferences).catch(()=>{});throw error;}
 finally{references.forEach(reference=>stagedLocalMediaReferences.delete(reference));refreshCrossTabMediaLease();}
 // Once the new workspace references are durable, never roll back the Blobs
 // because a best-effort UI refresh or sync notification happens to fail.
 notifyEmbeddedSyncLocalSave();
 try{resolveRichStorageReferences(document);}catch(error){console.warn('[ZhixingWorkspace] Migrated media was saved, but a preview refresh was deferred.',error);}
 return {changed:true,count:references.length};
 })();
 legacyMediaMigrationPromise=task;
 try{return await task;}finally{if(legacyMediaMigrationPromise===task)legacyMediaMigrationPromise=null;}
}
async function exportWorkspacePackage(){
 if(workspaceRecovery.active)throw new Error('当前处于数据恢复保护模式，请先恢复有效工作区。');
 if(hasActiveWorkspaceDraft())throw new Error('检测到尚未保存的编辑草稿。请先保存或取消当前编辑，再导出完整备份。');
 if(!window.EmbeddedBackupArchive||!window.EmbeddedMediaStore)throw new Error('完整备份组件未加载，请刷新页面后重试。');
 await migrateLegacyInlineMediaToIndexedDb();
 if(hasActiveWorkspaceDraft())throw new Error('检测到尚未保存的编辑草稿。请先保存或取消当前编辑，再导出完整备份。');
 // Capture one point-in-time workspace snapshot. Media downloads are asynchronous;
 // using the live state again when writing the manifest can pair old media bytes
 // with a newer workspace if a save or cloud update occurs during export.
 const backupState=JSON.parse(JSON.stringify(state));
 const references=Array.from(collectBackupMediaReferences(backupState));
 if(references.length>9999)throw new Error('附件数量超过完整备份安全上限。');
 const files=[];const mediaManifest=[];let totalBytes=0;
 const localRefs=references.filter(reference=>window.EmbeddedMediaStore.isReference(reference));
 const storageRefs=references.filter(reference=>reference.startsWith('supabase-storage://'));
 const inlineRefs=references.filter(reference=>reference.startsWith('data:'));
 const localEntries=localRefs.length?await window.EmbeddedMediaStore.getMany(localRefs):[];
 const localMap=new Map(localEntries.map(entry=>[entry.reference,entry]));
 const api=window.EmbeddedSync;
 for(const reference of references){
  let blob,name,type;
  if(localMap.has(reference)){
   const entry=localMap.get(reference);blob=entry.blob;name=entry.name;type=entry.type;
  }else if(reference.startsWith('supabase-storage://')){
   if(!api||typeof api.downloadMediaBlob!=='function')throw new Error('完整备份发现 Supabase Storage 附件，但云端下载能力不可用。请登录对应账号后重试。');
   const downloaded=await api.downloadMediaBlob(reference);blob=downloaded.blob;name=downloaded.name||reference.split('/').pop();type=downloaded.type||blob.type||'application/octet-stream';
  }else if(reference.startsWith('data:')){
   const response=await fetch(reference);if(!response.ok)throw new Error('读取旧版内嵌附件失败。');blob=await response.blob();type=blob.type||'application/octet-stream';name='legacy-embedded.'+(type.split('/')[1]||'bin');
  }else throw new Error('发现未知附件引用，已停止生成不完整备份。');
  if(!(blob instanceof Blob))throw new Error('无法读取附件二进制：'+name);
  totalBytes+=blob.size;if(totalBytes>window.EmbeddedBackupArchive.MAX_ARCHIVE_BYTES)throw new Error('附件总量超过 512 MiB 完整备份上限。');
  const safeName=String(name||'attachment.bin').replace(/[\/:*?"<>|]/g,'_').slice(0,180)||'attachment.bin';
  const ext=(safeName.match(/\.([a-z0-9]{1,10})$/i)||[])[1]||'bin';
  const archivePath='media/'+String(mediaManifest.length+1).padStart(6,'0')+'.'+ext.toLowerCase();
  files.push({name:archivePath,data:blob});
  mediaManifest.push({reference,archivePath,name:safeName,type:String(type||'application/octet-stream'),size:blob.size});
 }
 const manifestReferences=new Set(mediaManifest.map(entry=>entry.reference));
 if(mediaManifest.length!==references.length||manifestReferences.size!==references.length||files.length!==references.length)throw new Error('备份附件清单与实际打包文件数量不一致，已取消导出。请检查知识卡片附件后重试。');
 const manifest={app:'zhixing-workspace',format:'zhixing-workspace-full-backup',formatVersion:1,workspaceVersion:5,exporterVersion:'21.2.10',createdAt:new Date().toISOString(),state:backupState,media:mediaManifest};
 files.unshift({name:'manifest.json',data:JSON.stringify(manifest,null,2)});
 const archive=await window.EmbeddedBackupArchive.createZip(files);
 downloadBlob(archive,`zhixing-workspace-full-backup-${todayStr()}.zip`);
 showToast(`完整备份已生成，包含 ${manifest.media.length} 个附件对象，共 ${(totalBytes/1024/1024).toFixed(1)} MiB。`);
}
async function exportData(){if(workspaceRecovery.active){showToast('当前数据尚未恢复；请使用恢复页面中的“下载原始本地数据”。');return;}if(hasActiveWorkspaceDraft()){showToast('检测到尚未保存的编辑草稿。请先保存或取消当前编辑，再导出 JSON 备份。');return;}await migrateLegacyInlineMediaToIndexedDb();if(hasActiveWorkspaceDraft())throw new Error('检测到尚未保存的编辑草稿。请先保存或取消当前编辑，再导出 JSON 备份。');if(Array.from(collectBackupMediaReferences(state)).some(reference=>reference.startsWith('data:')))throw new Error('旧版内嵌附件尚未完成迁移；为避免把附件二进制混入 JSON，请先检查 IndexedDB 后重试。');const payload={app:'zhixing-workspace',version:5,exportedAt:new Date().toISOString(),state:state};downloadText(JSON.stringify(payload,null,2),`zhixing-workspace-backup-${todayStr()}.json`,'application/json;charset=utf-8');showToast('JSON 备份已生成；该格式不包含附件二进制，请用完整 ZIP 保存全部附件。');}
function applyImportedWorkspace(normalized,addedMediaReferences=[]){
 const wasRecovery=workspaceRecovery.active;
 if(wasRecovery){
  try{localStorage.setItem(STORAGE_KEY,JSON.stringify(normalized));}
  catch(storageError){throw new Error('备份已通过结构校验，但浏览器无法写入本地存储；原始数据仍保留。'+String(storageError&&storageError.message||storageError));}
  state=normalized;workspaceRecovery={active:false,raw:null,reason:'',originalExported:false};notifyEmbeddedSyncLocalSave();clearPendingDeleteUndo();
 }else{
  const previousState=state;state=normalized;
  if(!save()){state=previousState;throw new Error('浏览器无法保存导入后的工作区；原数据仍保留。');}
 }
 ui={...ui,page:'dashboard',modal:null};
 try{renderApp();showToast('数据导入成功');}
 catch(error){console.error('[ZhixingWorkspace] Imported data was saved, but the view could not be refreshed.',error);showToast('数据已成功写入；界面刷新未完成，请刷新页面查看。');}
}
async function syncImportedWorkspaceToCloud(){
 const api=window.EmbeddedSync;if(!api||typeof api.syncImportedWorkspace!=='function')return;
 const syncStatus=typeof api.getStatus==='function'?api.getStatus():null;
 if(!syncStatus||!syncStatus.user){
  if(syncStatus&&syncStatus.mode==='signed-out')showToast('备份已导入本机；登录 Supabase 后可继续上传云端附件。');
  return;
 }
 try{
  let result=await api.syncImportedWorkspace();
  if(result&&result.requiresOverwrite){
   const accepted=confirm('备份已导入本机，但 Supabase 已存在另一份工作区。是否同时用刚导入的本机备份覆盖云端工作区？其他设备尚未同步的云端内容可能被替换。');
   if(!accepted){showToast('本机备份已导入；云端版本未覆盖，请在“设置与数据 → 云端同步”中处理。');return;}
   result=await api.syncImportedWorkspace({overwriteCloud:true});
  }
  if(result&&result.synced){
   const stats=result.mediaStats||{};const uploaded=Math.max(0,Number(stats.uploadedObjects)||0),reused=Math.max(0,Number(stats.reusedObjects)||0),localObjects=Math.max(0,Number(stats.localObjects)||0);
   const uploadedBytes=usageFormatBytes(stats.uploadedBytes||0),reusedBytes=usageFormatBytes(stats.reusedBytes||0);
   let detail='工作区已同步，当前没有需要迁移的本地附件。';
   if(uploaded)detail=`新增上传 ${uploaded} 个附件（${uploadedBytes}），复用 ${reused} 个已有云端对象（${reusedBytes}）。`;
   else if(reused)detail=`附件已存在于 Supabase Storage，复用 ${reused} 个对象（${reusedBytes}），因此容量不会重复增长。`;
   else if(localObjects)detail=`检测到 ${localObjects} 个本地附件，但没有获得可确认的云端迁移统计；请查看同步状态并重试。`;
   else if(Number(stats.referencedObjects)>0)detail='备份引用的附件已经是云端对象，无需重新占用 Storage 空间。';
   showToast(`备份已同步并获 Supabase 确认。${detail}`);
   // Capacity numbers are a separate server-side query; refresh them after import
   // rather than leaving the Settings panel showing its pre-import snapshot.
   refreshSupabaseUsage(true);
  }
  else if(result&&result.pending)showToast('备份已导入本机；云端暂不可用，网络恢复并重新登录后可继续同步。');
 }catch(error){
  console.warn('[ZhixingWorkspace] Imported backup is saved locally, but Supabase media sync is pending.',error);
  showToast('备份已安全导入本机，但 Supabase 同步未完成；请检查云同步状态后重试。');
 }
}
async function importData(text){
 if(hasActiveWorkspaceDraft())throw new Error('检测到尚未保存的编辑草稿。请先保存或取消当前编辑，再导入备份。');
 if(!workspaceRecovery.active)await migrateLegacyInlineMediaToIndexedDb();
 if(typeof text!=='string')throw new Error('备份文件格式不正确。');
 const parsed=JSON.parse(text);
 const incoming=window.EmbeddedWorkspaceSchema&&typeof window.EmbeddedWorkspaceSchema.unwrapBackup==='function'
  ?window.EmbeddedWorkspaceSchema.unwrapBackup(parsed)
  :(Object.prototype.hasOwnProperty.call(parsed||{},'state')?(isPlainObject(parsed.state)?parsed.state:(()=>{throw new Error('备份文件包含无效的 state 字段。');})()):parsed);
 if(!isPlainObject(incoming))throw new Error('文件结构不匹配');
 if(workspaceRecovery.active&&typeof workspaceRecovery.raw==='string'&&!workspaceRecovery.originalExported)throw new Error('请先下载原始本地数据，再导入备份。');
 const normalized=normalizeWorkspaceState(incoming,true);
 const restoreBaseline=JSON.stringify(state);
 const refs=Array.from(collectWorkspaceStorageMediaReferences(normalized)).filter(reference=>/^indexeddb-media:\/\//i.test(reference));
 if(refs.length&&!window.EmbeddedMediaStore)throw new Error('当前浏览器不支持 IndexedDB 附件库，请使用支持 IndexedDB 的现代浏览器导入。');
 for(const reference of refs){try{await window.EmbeddedMediaStore.getBlob(reference);}catch(_){throw new Error('此 JSON 引用了当前设备不存在的 IndexedDB 附件；请使用包含附件二进制的完整 ZIP 备份。');}}
 if(JSON.stringify(state)!==restoreBaseline)throw new Error('检查 JSON 附件期间工作区发生了变化，已取消导入。请重新选择备份文件。');
 if(hasActiveWorkspaceDraft())throw new Error('检查 JSON 附件期间出现了未保存的编辑草稿，已取消导入。请先保存或取消草稿后重试。');
 if(!confirm('导入备份会覆盖当前浏览器中的工作区数据。JSON 不包含附件二进制，云端附件仍需原 Supabase 账号访问。是否继续？'))return;
 const previousMediaRefs=Array.from(collectBackupMediaReferences(state));
 applyImportedWorkspace(normalized);
 await cleanupImportedPreviousMedia(previousMediaRefs).catch(error=>console.warn('[ZhixingWorkspace] Previous media cleanup after JSON import was deferred.',error));
 if(collectBackupMediaReferences(state).size)await migrateLegacyInlineMediaToIndexedDb();
 await syncImportedWorkspaceToCloud();
}
async function importBackupPackage(file){
 if(hasActiveWorkspaceDraft())throw new Error('检测到尚未保存的编辑草稿。请先保存或取消当前编辑，再导入完整备份。');
 if(workspaceRecovery.active&&typeof workspaceRecovery.raw==='string'&&!workspaceRecovery.originalExported)throw new Error('请先下载原始本地数据，再导入备份。');
 if(!window.EmbeddedBackupArchive||!window.EmbeddedMediaStore)throw new Error('完整备份组件未加载，请刷新页面后重试。');
 if(!workspaceRecovery.active)await migrateLegacyInlineMediaToIndexedDb();
 const files=await window.EmbeddedBackupArchive.readZip(file);
 const manifestBytes=files.get('manifest.json');if(!manifestBytes)throw new Error('完整备份缺少 manifest.json。');
 let manifest;try{manifest=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await manifestBytes.arrayBuffer()));}catch(_){throw new Error('完整备份清单损坏。');}
 if(!manifest||manifest.app!=='zhixing-workspace'||manifest.format!=='zhixing-workspace-full-backup'||manifest.formatVersion!==1||!isPlainObject(manifest.state)||!Array.isArray(manifest.media))throw new Error('不支持的知行台完整备份格式。');
 if(manifest.media.length>9999)throw new Error('备份附件数量超过安全上限。');
 if(files.size!==manifest.media.length+1)throw new Error('备份包包含清单之外的额外文件，已拒绝导入。');
 const workspaceRefs=collectBackupMediaReferences(manifest.state);
 const strictMediaManifest=typeof manifest.exporterVersion==='string'&&manifest.exporterVersion.trim().length>0;
 const seen=new Set();const archivePaths=new Set(['manifest.json']);const items=[];const oldReferences=[];let total=0;let skippedUnreferencedCount=0;
 for(const entry of manifest.media){
  if(!entry||typeof entry.reference!=='string'||typeof entry.archivePath!=='string'||seen.has(entry.reference))throw new Error('备份清单中的附件记录无效或重复。');
  seen.add(entry.reference);
  const archivePath=window.EmbeddedBackupArchive.safePath(entry.archivePath);
  if(archivePaths.has(archivePath))throw new Error('备份清单包含重复或保留的文件路径。');
  archivePaths.add(archivePath);
  const bytes=files.get(archivePath);if(!bytes)throw new Error('备份缺少附件文件：'+entry.archivePath);
  if(Number(entry.size)!==bytes.size)throw new Error('附件大小与清单不一致：'+entry.name);
  // V21.2.2 and earlier scanned every workspace string, so their ZIP manifests
  // may contain media referenced only as ordinary text. Validate the entry but
  // do not restore it. New V21.2.3 and later archives must have a closed semantic set.
  if(!workspaceRefs.has(entry.reference)){
   skippedUnreferencedCount++;
   if(strictMediaManifest)throw new Error('新版备份清单包含未被真实附件节点引用的媒体对象，已拒绝导入。');
   continue;
  }
  total+=bytes.size;if(total>window.EmbeddedBackupArchive.MAX_ARCHIVE_BYTES)throw new Error('附件总量超过 512 MiB 安全上限。');
  items.push({blob:bytes,name:String(entry.name||'附件'),mime:String(entry.type||'application/octet-stream')});
  oldReferences.push(entry.reference);
 }
 for(const reference of workspaceRefs){
  if(!seen.has(reference))throw new Error('备份清单未包含工作区引用的附件：'+reference.slice(0,120));
 }
 if(archivePaths.size!==files.size)throw new Error('备份包包含清单之外的额外文件，已拒绝导入。');
 // Capture the overwrite target before confirmation and asynchronous media staging.
 // Content fingerprints make a repeated import reuse the same IndexedDB records.
 const restoreBaseline=JSON.stringify(state);
 const previousMediaRefs=Array.from(collectBackupMediaReferences(state));
 if(!confirm(`将导入完整备份并替换当前工作区，包含 ${items.length} 个有效附件对象（${(total/1024/1024).toFixed(1)} MiB）。是否继续？`))return;
 const staged=items.length
  ?await window.EmbeddedMediaStore.putManyDeduplicated(items)
  :{references:[],createdReferences:[],reusedCount:0};
 const newReferences=staged.references||[];
 const createdReferences=staged.createdReferences||[];
 newReferences.forEach(reference=>stagedLocalMediaReferences.add(reference));
 refreshCrossTabMediaLease();
 let committed=false;
 try{
  if(JSON.stringify(state)!==restoreBaseline)throw new Error('恢复准备期间工作区发生了变化，已取消导入并保留当前数据。请重新选择备份文件。');
  if(hasActiveWorkspaceDraft())throw new Error('恢复准备期间出现了未保存的编辑草稿，已取消导入。请先保存或取消草稿后重试。');
  const referenceMap=new Map(oldReferences.map((reference,index)=>[reference,newReferences[index]]));
  const rewritten=replaceBackupMediaReferences(manifest.state,referenceMap);
  const normalized=normalizeWorkspaceState(rewritten,true);
  applyImportedWorkspace(normalized,newReferences);
  committed=true;
 }catch(error){
  if(!committed&&createdReferences.length)await window.EmbeddedMediaStore.deleteMany(createdReferences).catch(()=>{});
  throw error;
 }finally{
  newReferences.forEach(reference=>stagedLocalMediaReferences.delete(reference));
  refreshCrossTabMediaLease();
 }
 try{resolveRichStorageReferences(document);}catch(error){console.warn('[ZhixingWorkspace] Restored media was committed, but preview refresh was deferred.',error);}
 await cleanupImportedPreviousMedia(previousMediaRefs).catch(error=>console.warn('[ZhixingWorkspace] Previous media cleanup after ZIP import was deferred.',error));
 if(skippedUnreferencedCount)showToast(`已忽略旧版备份中 ${skippedUnreferencedCount} 个仅出现在普通文本中的误计附件项。`);
 if(staged.reusedCount)showToast(`已复用 ${staged.reusedCount} 个已有附件，避免重复占用存储空间。`);
 await syncImportedWorkspaceToCloud();
}
async function importBackupFile(file){
 if(!file)throw new Error('没有选择备份文件。');
 const name=String(file.name||'').toLowerCase();
 if(name.endsWith('.zip')||file.type==='application/zip')return importBackupPackage(file);
 return importData(await file.text());
}

function resetWorkspaceFromRecovery(){
 if(!workspaceRecovery.active)return;
 if(typeof workspaceRecovery.raw==='string'&&!workspaceRecovery.originalExported){showToast('请先下载原始本地数据，再执行重置。');return;}
 if(!confirm('这会用全新的初始工作区覆盖当前损坏数据。请确认已经下载原始数据或拥有其他备份。确定继续吗？'))return;
 const clean=defaultState();
 try{localStorage.setItem(STORAGE_KEY,JSON.stringify(clean));}
 catch(e){showToast('初始化失败：浏览器无法写入本地存储，原始数据未被覆盖。');return;}
 state=clean;workspaceRecovery={active:false,raw:null,reason:'',originalExported:false};notifyEmbeddedSyncLocalSave();clearPendingDeleteUndo();
 ui={page:'dashboard',recordFilter:'全部',resourceFilter:'全部',resourceTagFilter:'',knowledgeCategory:'',query:'',modal:null,recordId:null,recordModalMode:'view',recordDraftDomain:'学习',recordDraftDate:'',recordMonth:todayStr().slice(0,7),recordSelectedDate:todayStr(),ledgerRange:'month',ledgerTypeFilter:'all',ledgerPersonFilter:'all'};
 renderApp();showToast('已创建全新的初始工作区。');cleanupOrphanedLocalMedia().catch(error=>console.warn('[ZhixingWorkspace] Local media cleanup after recovery reset was deferred.',error));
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
function executeRichFormatBlockPreservingFontSizes(editor,value){
 if(!editor)return false;
 const walker=document.createTreeWalker(editor,NodeFilter.SHOW_TEXT);
 let textNode;
 while((textNode=walker.nextNode())){
  if(!String(textNode.nodeValue||'').trim())continue;
  const parent=textNode.parentElement;
  if(!parent||parent.closest('[contenteditable="false"]'))continue;
  const fontSize=Number.parseFloat(richComputed(textNode)?.fontSize||'');
  if(!Number.isFinite(fontSize))continue;
  // An attribute marker survives Chromium's formatBlock cloning/re-parenting.
  // Holding the original DOM node alone is unsafe: execCommand can replace it.
  const marker=document.createElement('span');
  marker.dataset.richFontSizeSnapshot=String(Number(fontSize.toFixed(3)));
  textNode.parentNode.insertBefore(marker,textNode);
  marker.appendChild(textNode);
 }
 let applied=false;
 try{applied=document.execCommand('formatBlock',false,value);}catch(_){}
 // A run that relies on the editor's default size inherits the new H1/H2 block
 // size. Pin only markers whose computed size changed; unwrap every other marker.
 Array.from(editor.querySelectorAll('span[data-rich-font-size-snapshot]')).forEach(marker=>{
  if(!marker.isConnected||!marker.parentNode)return;
  const fontSize=Number(marker.dataset.richFontSizeSnapshot);
  const nextSize=Number.parseFloat(richComputed(marker)?.fontSize||'');
  if(!Number.isFinite(fontSize)||!Number.isFinite(nextSize)||Math.abs(nextSize-fontSize)<0.05){
   while(marker.firstChild)marker.parentNode.insertBefore(marker.firstChild,marker);
   marker.remove();
   return;
  }
  marker.removeAttribute('data-rich-font-size-snapshot');
  marker.classList.add('rich-font-size-fixed');
  let ancestor=marker.parentElement;
  while(ancestor&&ancestor!==editor&&!['SUP','SUB'].includes(ancestor.tagName))ancestor=ancestor.parentElement;
  if(ancestor&&ancestor!==editor)marker.classList.add('rich-script-size-fixed');
  marker.style.fontSize=`${Number(fontSize.toFixed(3))}px`;
 });
 return applied;
}
function updateRichEditorHidden(editor){const form=editor&&editor.closest('form');const hidden=form&&(form.querySelector('textarea[name="content"]'));if(hidden)hidden.value=sanitizeKnowledgeHtml(editor.innerHTML);}
function syncRichEditorSoon(editor){if(!editor)return;requestAnimationFrame(()=>syncRichEditorToolbar(editor));}
function resolveRichStorageReferences(rootNode=document){
 if(!rootNode)return;
 const selector='img[src^="supabase-storage://"],a.rich-attachment[href^="supabase-storage://"],img[src^="indexeddb-media://"],a.rich-attachment[href^="indexeddb-media://"],img[data-storage-ref],a.rich-attachment[data-storage-ref],img[data-media-ref],a.rich-attachment[data-media-ref]';
 const nodes=[];if(rootNode.nodeType===1&&rootNode.matches&&rootNode.matches(selector))nodes.push(rootNode);
 if(rootNode.querySelectorAll)nodes.push(...rootNode.querySelectorAll(selector));
 for(const node of nodes){
  const isAttachment=node.tagName==='A';const attr=isAttachment?'href':'src';
  const reference=node.getAttribute('data-media-ref')||node.getAttribute('data-storage-ref')||node.getAttribute(attr)||'';
  if(reference.startsWith('indexeddb-media://')){
   if(node.getAttribute('data-media-resolved')===reference)continue;
   const store=window.EmbeddedMediaStore;if(!store||typeof store.getObjectUrl!=='function')continue;
   store.getObjectUrl(reference).then(url=>{
    if(!url||!node.isConnected||((node.getAttribute('data-media-ref')||node.getAttribute(attr))!==reference))return;
    node.setAttribute('data-media-ref',reference);node.setAttribute(attr,url);node.setAttribute('data-media-resolved',reference);
   }).catch(error=>console.warn('[ZhixingWorkspace] IndexedDB media could not be resolved.',error));
   continue;
  }
  if(!reference.startsWith('supabase-storage://'))continue;
  const api=window.EmbeddedSync;if(!api||typeof api.resolveMediaUrl!=='function'||node.getAttribute('data-storage-resolved')===reference)continue;
  api.resolveMediaUrl(reference,isAttachment,isAttachment?(node.getAttribute('download')||'download'):undefined).then(url=>{
   if(!url||!node.isConnected||((node.getAttribute('data-storage-ref')||node.getAttribute(attr))!==reference))return;
   node.setAttribute('data-storage-ref',reference);node.setAttribute(attr,url);node.setAttribute('data-storage-resolved',reference);
  }).catch(error=>console.warn('[ZhixingWorkspace] Storage media could not be resolved.',error));
 }
}
function clearResolvedRichStorageReferences(){
 const lightbox=document.getElementById('rich-media-lightbox');if(lightbox)lightbox.remove();
 document.querySelectorAll('img[data-storage-ref],a.rich-attachment[data-storage-ref],img[data-media-ref],a.rich-attachment[data-media-ref]').forEach(node=>{
  const reference=node.getAttribute('data-media-ref')||node.getAttribute('data-storage-ref');if(!reference)return;
  if(reference.startsWith('supabase-storage://')){
   node.setAttribute(node.tagName==='A'?'href':'src',reference);node.removeAttribute('data-storage-resolved');
  }
 });
}
if(typeof MutationObserver!=='undefined'){
 const richStorageObserver=new MutationObserver(records=>{for(const record of records)for(const node of record.addedNodes)if(node.nodeType===1)resolveRichStorageReferences(node);});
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
document.addEventListener('input',e=>{const width=e.target.closest('[data-knowledge-width]');if(width){scheduleKnowledgeDetailWidth(width.value);return;}const editor=richEditorFromNode(e.target);if(editor){updateRichEditorHidden(editor);syncRichEditorSoon(editor);}});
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
  executeRichFormatBlockPreservingFontSizes(editor,value);
 }else{
  try{document.execCommand(cmd,false,value);}catch(_){}
 }
 updateRichEditorHidden(editor);rememberRichEditorSelection();syncRichEditorSoon(editor);
});

document.addEventListener('change',function(e){const width=e.target.closest('[data-knowledge-width]');if(width){setKnowledgeDetailWidth(width.value,true);}});
let richPointerResize=null;
document.addEventListener('pointerdown',function(e){const frame=e.target.closest('.rich-editor-surface .rich-image-frame');if(!frame)return;const rect=frame.getBoundingClientRect();if(e.clientX<rect.right-26||e.clientY<rect.bottom-26)return;richPointerResize={frame,startX:e.clientX,startY:e.clientY,startW:rect.width,startH:rect.height,pointerId:e.pointerId,moved:false};window.__richResizeRecentFrame=null;try{frame.setPointerCapture(e.pointerId);}catch(_){}document.documentElement.style.userSelect='none';e.preventDefault();e.stopPropagation();},true);
document.addEventListener('pointermove',function(e){const drag=richPointerResize;if(!drag||drag.pointerId!==e.pointerId)return;const editor=drag.frame.closest('[data-rich-editor]');const maxWidth=Math.max(100,Math.min(1800,(editor?.clientWidth||720)-20));const maxHeight=Math.max(80,Math.min(1400,(editor?.clientHeight||480)*2));const width=Math.max(90,Math.min(maxWidth,drag.startW+e.clientX-drag.startX));const height=Math.max(60,Math.min(maxHeight,drag.startH+e.clientY-drag.startY));drag.frame.style.width=Math.round(width)+'px';drag.frame.style.height=Math.round(height)+'px';if(Math.abs(e.clientX-drag.startX)+Math.abs(e.clientY-drag.startY)>4)drag.moved=true;e.preventDefault();},true);
function finishRichPointerResize(e){const drag=richPointerResize;if(!drag||e.pointerId!==drag.pointerId)return;richPointerResize=null;document.documentElement.style.userSelect='';if(drag.moved){window.__richResizeRecentFrame=drag.frame;window.__richResizeRecentAt=Date.now();const editor=drag.frame.closest('[data-rich-editor]');if(editor)updateRichEditorHidden(editor);}}
document.addEventListener('pointerup',finishRichPointerResize,true);document.addEventListener('pointercancel',finishRichPointerResize,true);
document.addEventListener('click',function(e){const resized=window.__richResizeRecentFrame;if(resized&&Date.now()-(window.__richResizeRecentAt||0)<500&&e.target.closest('.rich-image-frame')===resized){e.preventDefault();e.stopPropagation();window.__richResizeRecentFrame=null;return;}const button=e.target.closest('[data-rich-insert]');if(button){e.preventDefault();const wrap=button.closest('.rich-editor-shell'),editor=wrap?.querySelector('[data-rich-editor]');if(editor){rememberRichEditorSelection();const input=wrap.querySelector(`[data-rich-file-input="${button.dataset.richInsert}"]`);if(input)input.click();}return;}const image=e.target.closest('.rich-image-frame img,.knowledge-rich-content img,.knowledge-plain-content img');if(image){e.preventDefault();e.stopPropagation();openMediaLightbox(image.currentSrc||image.src,image.alt||image.title||'图片预览');}},true);
document.addEventListener('change',function(e){const input=e.target.closest('[data-rich-file-input]');if(input&&input.files&&input.files[0])insertRichMediaFile(input,input.files[0]);});
window.addEventListener('keydown',function(e){if(e.key==='Escape'){const lightbox=document.getElementById('rich-media-lightbox');if(lightbox){closeMediaLightbox(lightbox);e.preventDefault();e.stopImmediatePropagation();}}},true);


document.addEventListener('click',function(e){
 const finalize=e.target.closest('[data-action="delete-now"]');
 if(finalize){e.preventDefault();e.stopPropagation();expireUndoEntry(finalize.dataset.undoId||null,true);showToast('已立即确认删除，无法撤销。');return;}
 const undo=e.target.closest('[data-action="undo-delete"]');if(!undo)return;e.preventDefault();e.stopPropagation();undoLastDelete(undo.dataset.undoId||null);
},true);
document.addEventListener('click',function(e){if(e.target&&e.target.classList&&e.target.classList.contains('modal-backdrop')){e.preventDefault();e.stopPropagation();}},true);
document.addEventListener('toggle',function(e){if(e.target&&e.target.matches&&e.target.matches('.ledger-manage-accordion'))ui.ledgerManageOpen=Boolean(e.target.open);},true);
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
 const resourceCard=e.target.closest('.resource-card[data-resource-id]');if(resourceCard&&!e.target.closest('button,a,input,select,textarea,[data-action]')){ui.resourceId=resourceCard.dataset.resourceId;ui.resourceMode='view';ui.modal='resource-detail';renderModalApp();return;}
 const el=e.target.closest('[data-action]');if(!el)return;const a=el.dataset.action;
 if(hasPendingRichUpload(document.querySelector('#modal-root')||document)&&['close-modal','view-note'].includes(a)){showToast('图片或附件仍在读取/上传，请等待插入完成后再离开编辑窗口。');return;}
 if(a==='reset-knowledge-width'){setKnowledgeDetailWidth(KNOWLEDGE_DETAIL_WIDTH_DEFAULT,true);return;}
 if(a==='refresh-usage'){refreshSupabaseUsage(false);return;}
 if(a==='scan-storage'){scanStorageForCleanup();return;}
 if(a==='cleanup-storage'){cleanupStorageNow();return;}
 if(a&&a.startsWith('sync-')){const api=window.EmbeddedSync;if(!api){showToast('云同步模块尚未加载，请刷新页面后重试。');return;}const calls={'sync-sign-out':()=>api.signOut(),'sync-upload-local':()=>api.uploadLocal(),'sync-restore-cloud':()=>api.restoreCloud(),'sync-force-upload':()=>api.forceUploadLocal(),'sync-conflict-remote':()=>api.resolveConflict('remote'),'sync-conflict-local':()=>api.resolveConflict('local'),'sync-now':()=>api.syncNow(),'sync-reconnect':()=>api.reinitialise(),'sync-reset-password':()=>api.resetPassword(document.getElementById('sync-email')?.value||'')};const call=calls[a];if(call)Promise.resolve().then(call).then(()=>{if(ui.page==='settings')renderApp();}).catch(err=>{if(ui.page==='settings')renderApp();showToast('云同步操作失败：'+(err.message||err));});return;}
 if(a==='close-modal'){ui.modal=null;ui.recordId=null;ui.resourceMode='view';ui.ledgerTransactionId=null;ui.ledgerPersonId=null;ui.ledgerItemId=null;ui.ledgerCategoryId=null;renderModalApp();return;}
 if(a==='new-ledger-expense'||a==='new-ledger-income'){ui.ledgerType=a==='new-ledger-income'?'income':'expense';ui.ledgerTransactionId=null;ui.modal='ledger-entry';renderModalApp();return;}
 if(a==='edit-ledger-entry'){ui.ledgerTransactionId=el.dataset.id;ui.ledgerType='expense';ui.modal='ledger-entry';renderModalApp();return;}
 if(a==='new-ledger-person'){ui.ledgerPersonId=null;ui.modal='ledger-person';renderModalApp();return;}
 if(a==='edit-ledger-person'){ui.ledgerPersonId=el.dataset.id;ui.modal='ledger-person';renderModalApp();return;}
 if(a==='new-ledger-item'){ui.ledgerItemId=null;ui.ledgerType='expense';ui.modal='ledger-item';renderModalApp();return;}
 if(a==='edit-ledger-item'){ui.ledgerItemId=el.dataset.id;ui.modal='ledger-item';renderModalApp();return;}
 if(a==='new-ledger-category'){ui.ledgerCategoryId=null;ui.ledgerType='expense';ui.modal='ledger-category';renderModalApp();return;}
 if(a==='edit-ledger-category'){ui.ledgerCategoryId=el.dataset.id;ui.modal='ledger-category';renderModalApp();return;}
 if(a==='ledger-range'){ui.ledgerRange=el.dataset.range||'month';renderApp();return;}
 if(a==='ledger-type-filter'){ui.ledgerTypeFilter=el.dataset.type||'all';renderApp();return;}
 if(a==='ledger-person-filter'){ui.ledgerPersonFilter=el.dataset.personId||'all';renderApp();return;}
 if(a==='delete-ledger-entry'){const tx=state.ledgerTransactions.find(item=>item.id===el.dataset.id);if(!tx)return;if(!confirm(`确定删除“${tx.itemName}”这笔${tx.type==='income'?'收入':'支出'}吗？`))return;const before=state.ledgerTransactions;state.ledgerTransactions=before.filter(item=>item.id!==tx.id);if(!save()){state.ledgerTransactions=before;return;}renderApp();showToast('记账记录已删除');return;}
 if(a==='delete-ledger-person'){const person=state.ledgerPeople.find(item=>item.id===el.dataset.id);if(!person)return;if(state.ledgerTransactions.some(tx=>tx.personId===person.id)){showToast('该记账人已有历史记录，不能删除；可编辑名称或保留其历史归属。');return;}if(!confirm(`确定删除记账人“${person.name}”吗？`))return;const before=state.ledgerPeople;const previousPersonFilter=ui.ledgerPersonFilter;state.ledgerPeople=before.filter(item=>item.id!==person.id);if(!save()){state.ledgerPeople=before;ui.ledgerPersonFilter=previousPersonFilter;return;}if(ui.ledgerPersonFilter===person.id)ui.ledgerPersonFilter='all';renderApp();showToast('记账人已删除');return;}
 if(a==='delete-ledger-item'){const item=state.ledgerItems.find(entry=>entry.id===el.dataset.id);if(!item)return;if(!confirm(`确定删除事项模板“${item.name}”吗？已保存的历史记账不会受影响。`))return;const before=state.ledgerItems;state.ledgerItems=before.filter(entry=>entry.id!==item.id);if(!save()){state.ledgerItems=before;return;}renderApp();showToast('记账事项已删除');return;}
 if(a==='delete-ledger-category'){const category=state.ledgerCategories.find(entry=>entry.id===el.dataset.id);if(!category)return;if(category.builtin){showToast('默认类别不能删除。');return;}if(state.ledgerTransactions.some(tx=>tx.categoryId===category.id)||state.ledgerItems.some(item=>item.categoryId===category.id)){showToast('该类别仍被记账记录或事项模板使用，不能删除。');return;}if(!confirm(`确定删除类别“${category.name}”吗？`))return;const before=state.ledgerCategories;state.ledgerCategories=before.filter(entry=>entry.id!==category.id);if(!save()){state.ledgerCategories=before;return;}renderApp();showToast('类别已删除');return;}
 if(a==='view-record'){const record=state.records.find(r=>r.id===el.dataset.id);if(record?.date){ui.recordSelectedDate=record.date;ui.recordMonth=record.date.slice(0,7);}openRecord(el.dataset.id);return;}
 if(a==='view-resource'){ui.resourceId=el.dataset.id;ui.resourceMode='view';ui.modal='resource-detail';renderModalApp();return;}
 if(a==='edit-resource'){ui.resourceId=el.dataset.id||ui.resourceId;ui.resourceMode='edit';ui.modal='resource-detail';renderModalApp();return;}
 if(a==='select-record-date'){const date=el.dataset.date;if(date){ui.recordSelectedDate=date;ui.recordMonth=date.slice(0,7);renderApp();}return;}
 if(a==='record-month-prev'||a==='record-month-next'){const current=ui.recordMonth||todayStr().slice(0,7);const parts=current.split('-').map(Number);const d=new Date(parts[0],parts[1]-1+(a==='record-month-next'?1:-1),1);ui.recordMonth=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;ui.recordSelectedDate=`${ui.recordMonth}-01`;renderApp();return;}
 if(a==='open-note'){const id=el.dataset.id||el.closest('[data-note-id]')?.dataset.noteId;if(id){ui.noteId=id;ui.noteMode='view';ui.modal='knowledge-detail';renderModalApp();}return;}
 if(a==='view-note'){ui.noteMode='view';renderModalApp();return;}
 if(a==='edit-note'){const id=el.dataset.id||ui.noteId;if(id){ui.noteId=id;ui.noteMode='edit';ui.modal='knowledge-detail';renderModalApp();}return;}
 if(a==='edit-record'){ui.recordModalMode='edit';renderModalApp();return;}
 if(a==='cancel-record-edit'){ui.recordModalMode='view';renderModalApp();return;}
 if(a==='navigate'){navigate(el.dataset.page);return;}
 if(a==='open-modal'){ui.modal=el.dataset.modal;if(ui.modal==='record-create'){ui.recordDraftDomain=['工作','学习','生活'].includes(el.dataset.domain)?el.dataset.domain:'学习';ui.recordDraftDate=el.dataset.date||ui.recordSelectedDate||todayStr();}renderModalApp();return;}
 if(a==='knowledge-filter'){ui.knowledgeCategory=el.dataset.category||'';renderApp();return;}
 if(a==='resource-filter'){ui.resourceFilter=el.dataset.filter;renderApp();return;}
 if(a==='resource-tag-filter'){ui.resourceTagFilter=el.dataset.tag||'';renderApp();return;}
 if(a==='delete-item'){removeItem(el.dataset.type,el.dataset.id);return;}
 if(a==='export-data'){exportData().catch(error=>showToast('JSON 备份失败：'+String(error&&error.message||error)));return;}
 if(a==='export-package'){exportWorkspacePackage().catch(error=>showToast('完整备份失败：'+String(error&&error.message||error)));return;}
 if(a==='reset-data'){if(confirm('确定重置吗？当前工作区中的日常记录、记账数据、知识卡片、资源收藏和个人偏好都会从此浏览器删除。请先导出备份。')){const previous=state;const previousMediaReferences=Array.from(collectBackupMediaReferences(previous));state=defaultState();if(!save()){state=previous;return;}ui={page:'dashboard',recordFilter:'全部',resourceFilter:'全部',resourceTagFilter:'',knowledgeCategory:'',query:'',modal:null,recordId:null,recordModalMode:'view',recordDraftDomain:'学习',recordDraftDate:'',recordMonth:todayStr().slice(0,7),recordSelectedDate:todayStr(),ledgerRange:'month',ledgerTypeFilter:'all',ledgerPersonFilter:'all'};renderApp();showToast('工作区已重置');cleanupImportedPreviousMedia(previousMediaReferences).catch(error=>console.warn('[ZhixingWorkspace] Media cleanup after workspace reset was deferred.',error));}return;}
 if(a==='search-open'){const type=el.dataset.type,id=el.dataset.id;if(type==='note'){ui.noteId=id;ui.noteMode='view';ui.modal='knowledge-detail';renderModalApp();}else if(type==='resource'){ui.resourceId=id;ui.resourceMode='view';ui.modal='resource-detail';ui.resourceFilter='全部';renderModalApp();}else if(type==='record')openRecord(id);return;}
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
 if(type==='ledger-entry'){
  const kind=val('type'),date=val('date'),person=state.ledgerPeople.find(entry=>entry.id===val('personId')),category=state.ledgerCategories.find(entry=>entry.id===val('categoryId'));
  const itemName=val('itemName'),amount=Number(val('amount')),amountCents=Math.round(amount*100);
  if(!['expense','income'].includes(kind)){showToast('请选择有效的收支类型。');return;}
  if(!person){showToast('请先创建并选择记账人。');return;}
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)){showToast('请选择有效的记账日期。');return;}
  if(!itemName){showToast('请填写记账事项。');return;}
  if(!Number.isFinite(amount)||amount<=0||amountCents<1||amountCents>1000000000000){showToast('金额必须大于 0，且不能超过 100 亿元。');return;}
  if(!category||category.type!==kind){showToast('请选择与收支类型相符的类别。');return;}
  let catalogItem=state.ledgerItems.find(entry=>entry.type===kind&&entry.categoryId===category.id&&entry.name.trim().toLocaleLowerCase()===itemName.toLocaleLowerCase());
  const previousItems=state.ledgerItems.map(entry=>({...entry}));
  if(!catalogItem){catalogItem={id:uid('ledger-item'),name:itemName,type:kind,categoryId:category.id,categoryName:category.name,createdAt:new Date().toISOString()};state.ledgerItems.push(catalogItem);}
  const id=form.dataset.id||'';const existing=id?state.ledgerTransactions.find(entry=>entry.id===id):null;
  const now=new Date().toISOString();const next={id:existing?.id||uid('ledger-tx'),date,type:kind,amountCents,personId:person.id,personName:person.name,itemId:catalogItem.id,itemName,categoryId:category.id,categoryName:category.name,note:val('note'),...(existing?.createdAt?{createdAt:existing.createdAt}:{createdAt:now}),updatedAt:now};
  if(existing){const previous={...existing};Object.assign(existing,next);if(!save()){Object.assign(existing,previous);state.ledgerItems=previousItems;return;}}
  else{state.ledgerTransactions.push(next);if(!save()){state.ledgerTransactions.pop();state.ledgerItems=previousItems;return;}}
  ui.modal=null;ui.ledgerTransactionId=null;ui.page='ledger';ui.ledgerTypeFilter='all';ui.ledgerPersonFilter='all';renderApp();showToast(existing?'记账记录已更新':'记账记录已保存');return;
 }
 if(type==='ledger-person'){
  const name=val('name');if(!name){showToast('请填写记账人名称。');return;}
  const id=form.dataset.id||'';if(state.ledgerPeople.some(person=>person.id!==id&&person.name.trim().toLocaleLowerCase()===name.toLocaleLowerCase())){showToast('该记账人已存在。');return;}
  const existing=id?state.ledgerPeople.find(person=>person.id===id):null;const before=state.ledgerPeople.map(person=>({...person}));const next=existing?{...existing,name}:{id:uid('ledger-person'),name,createdAt:new Date().toISOString()};
  if(existing)Object.assign(existing,next);else state.ledgerPeople.push(next);
  if(!save()){state.ledgerPeople=before;return;}ui.modal=null;renderApp();showToast(existing?'记账人已更新':'记账人已创建');return;
 }
 if(type==='ledger-item'){
  const name=val('name'),kind=val('type'),category=state.ledgerCategories.find(entry=>entry.id===val('categoryId'));
  if(!name){showToast('请填写事项名称。');return;}if(!category||category.type!==kind){showToast('请选择与收支类型相符的默认类别。');return;}
  const id=form.dataset.id||'';if(state.ledgerItems.some(entry=>entry.id!==id&&entry.type===kind&&entry.name.trim().toLocaleLowerCase()===name.toLocaleLowerCase())){showToast('相同收支类型下已存在同名事项。');return;}
  const existing=id?state.ledgerItems.find(entry=>entry.id===id):null;const before=state.ledgerItems.map(entry=>({...entry}));const next=existing?{...existing,name,type:kind,categoryId:category.id,categoryName:category.name}:{id:uid('ledger-item'),name,type:kind,categoryId:category.id,categoryName:category.name,createdAt:new Date().toISOString()};
  if(existing)Object.assign(existing,next);else state.ledgerItems.push(next);
  if(!save()){state.ledgerItems=before;return;}ui.modal=null;renderApp();showToast(existing?'记账事项已更新':'记账事项已添加');return;
 }
 if(type==='ledger-category'){
  const name=val('name'),kind=val('type'),color=val('color')||'#82a58a';if(!name){showToast('请填写类别名称。');return;}
  const id=form.dataset.id||'';if(state.ledgerCategories.some(entry=>entry.id!==id&&entry.type===kind&&entry.name.trim().toLocaleLowerCase()===name.toLocaleLowerCase())){showToast('该收支类别已存在。');return;}
  const existing=id?state.ledgerCategories.find(entry=>entry.id===id):null;
  if(existing&&existing.type!==kind&&(state.ledgerTransactions.some(tx=>tx.categoryId===id)||state.ledgerItems.some(entry=>entry.categoryId===id))){showToast('该类别已有事项或历史记账，不能更改收支类型。');return;}
  const before=state.ledgerCategories.map(entry=>({...entry}));const next=existing?{...existing,name,type:kind,color}:{id:uid('ledger-category'),name,type:kind,color};
  if(existing)Object.assign(existing,next);else state.ledgerCategories.push(next);
  if(!save()){state.ledgerCategories=before;return;}ui.modal=null;renderApp();showToast(existing?'收支类别已更新':'收支类别已添加');return;
 }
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
  const previous={title:note.title,category:note.category,content:note.content,updatedAt:note.updatedAt};Object.assign(note,{title,category:val('category')||'未分类',content,updatedAt:new Date().toISOString()});if(!save()){Object.assign(note,previous);return;}ui.noteMode='view';ui.modal='knowledge-detail';renderApp();cleanupRemovedKnowledgeMedia(previous.content,note.content);showToast('知识卡片已更新');return;
 }
 if(type==='resource-edit'){
  const resource=state.resources.find(item=>item.id===form.dataset.id);if(!resource){showToast('找不到这条资源');return;}const url=safeUrl(val('url'));if(url==='#'){showToast('请输入以 http:// 或 https:// 开头的有效链接');return;}if(state.resources.some(item=>item.id!==resource.id&&safeUrl(item.url)===url)){showToast('另一条收藏已使用这个链接，请合并或更换链接');return;}
  const title=val('title');if(!title){showToast('请填写资源名称');return;}const previous={...resource};Object.assign(resource,{title,url,category:val('category')||'自定义',tag:val('tag'),desc:val('desc'),updatedAt:new Date().toISOString()});if(!save()){Object.keys(resource).forEach(k=>{if(!Object.prototype.hasOwnProperty.call(previous,k))delete resource[k];});Object.assign(resource,previous);return;}ui.resourceId=resource.id;ui.resourceMode='view';ui.modal='resource-detail';renderApp();showToast('资源已更新');return;
 }
 if(type==='resource'){
  const url=safeUrl(val('url'));if(url==='#'){showToast('请输入以 http:// 或 https:// 开头的有效链接');return;}if(state.resources.some(item=>safeUrl(item.url)===url)){showToast('这个链接已经收藏，请编辑现有资源避免重复');return;}const title=val('title');if(!title){showToast('请填写资源名称');return;}
  const resource={id:uid('resource'),title,url,category:val('category')||'自定义',tag:val('tag')||'MY RESOURCE',desc:val('desc')||'个人收藏资源。',createdAt:new Date().toISOString(),custom:true};state.resources.push(resource);if(!save()){state.resources.pop();return;}ui.modal=null;ui.resourceFilter='全部';ui.resourceTagFilter='';renderApp();showToast('资源已收藏');return;
 }
 if(type==='note'){
  const title=val('title');if(!title){showToast('请填写知识卡片标题');return;}const content=sanitizeKnowledgeHtml(val('content'));if(!content.trim()){showToast('请填写知识卡片正文');return;}
  const note={id:uid('note'),title,category:val('category')||'未分类',content,createdAt:new Date().toISOString(),custom:true};state.notes.push(note);if(!save()){state.notes.pop();return;}ui.modal=null;renderApp();showToast('知识卡片已保存');return;
 }
});
document.addEventListener('change',function(e){
 const itemNameControl=e.target.closest('[data-ledger-item-name]');
 if(itemNameControl){
  const form=itemNameControl.closest('form');const kind=form?.querySelector('[data-ledger-entry-type]')?.value||'expense';
  const catalogItem=state.ledgerItems.find(item=>item.type===kind&&item.name.trim().toLocaleLowerCase()===itemNameControl.value.trim().toLocaleLowerCase());
  const categorySelect=form?.querySelector('[data-ledger-category-select]');
  if(catalogItem&&categorySelect&&state.ledgerCategories.some(category=>category.id===catalogItem.categoryId&&category.type===kind))categorySelect.value=catalogItem.categoryId;
  return;
 }
 const typeControl=e.target.closest('[data-ledger-entry-type],[data-ledger-item-type]');
 if(!typeControl)return;
 const form=typeControl.closest('form');const select=form?.querySelector('[data-ledger-category-select]');if(!select)return;
 const kind=typeControl.value;const selected=state.ledgerCategories.find(category=>category.id===select.value&&category.type===kind);
 const itemName=form.querySelector('[data-ledger-item-name]')?.value.trim()||'';
 const catalogItem=itemName?state.ledgerItems.find(item=>item.type===kind&&item.name.trim().toLocaleLowerCase()===itemName.toLocaleLowerCase()):null;
 select.innerHTML=state.ledgerCategories.filter(category=>category.type===kind).map(category=>`<option value="${esc(category.id)}">${esc(category.name)}</option>`).join('');
 const preferredId=catalogItem?.categoryId||selected?.id||'';
 if(preferredId&&Array.from(select.options).some(option=>option.value===preferredId))select.value=preferredId;
});
document.addEventListener('change',function(e){if(e.target.id==='recovery-import-file'&&e.target.files&&e.target.files[0]){if(typeof workspaceRecovery.raw==='string'&&!workspaceRecovery.originalExported){showToast('请先下载原始本地数据，再导入备份。');e.target.value='';return;}const file=e.target.files[0];importBackupFile(file).catch(error=>showToast('无法读取备份：'+String(error&&error.message||error)));e.target.value='';return;}if(e.target.id==='record-date-jump'&&/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)){ui.recordSelectedDate=e.target.value;ui.recordMonth=e.target.value.slice(0,7);renderApp();return;}if(e.target.id==='record-filter'){ui.recordFilter=e.target.value;renderApp();return;}if(e.target.id==='import-file'&&e.target.files&&e.target.files[0]){const file=e.target.files[0];importBackupFile(file).catch(error=>showToast('导入失败：'+String(error&&error.message||error)));e.target.value='';}});
document.addEventListener('keydown',function(e){const editingTarget=e.target&&e.target.closest&&e.target.closest('input,textarea,select,[contenteditable="true"],[data-rich-editor]');if((e.ctrlKey||e.metaKey)&&String(e.key).toLowerCase()==='z'&&!e.shiftKey&&pendingDeleteUndos.length&&!editingTarget&&!ui.modal){e.preventDefault();undoLastDelete();return;}if(e.key==='Escape'&&ui.modal){if(hasPendingRichUpload(document.querySelector('#modal-root')||document)){e.preventDefault();showToast('图片或附件仍在读取/上传，请等待插入完成后再关闭编辑窗口。');return;}ui.modal=null;ui.recordId=null;renderModalApp();e.preventDefault();return;}if(e.key==='Escape'&&document.getElementById('sidebar')?.classList.contains('open')){setMobileNav(false);e.preventDefault();return;}if(e.key==='Tab'&&ui.modal){const dialog=document.querySelector('#modal-root [role="dialog"]');if(dialog){const items=Array.from(dialog.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')).filter(el=>el.offsetWidth||el.offsetHeight||el.getClientRects().length);if(!items.length){e.preventDefault();dialog.focus();return;}const first=items[0],last=items[items.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();return;}if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();return;}}}if(e.key==='Tab'&&!ui.modal&&document.getElementById('sidebar')?.classList.contains('open')&&window.matchMedia('(max-width: 900px)').matches){const sidebar=document.getElementById('sidebar');const items=Array.from(sidebar.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')).filter(el=>el.offsetWidth||el.offsetHeight||el.getClientRects().length);if(items.length){const first=items[0],last=items[items.length-1];if(e.shiftKey&&(document.activeElement===first||!sidebar.contains(document.activeElement))){e.preventDefault();last.focus();return;}if(!e.shiftKey&&(document.activeElement===last||!sidebar.contains(document.activeElement))){e.preventDefault();first.focus();return;}}}if(e.key!=='Enter'&&e.key!==' ')return;const el=e.target.closest('[role="button"][tabindex="0"][data-action]');if(el&&e.target===el&&!el.matches('button,a,input,textarea,select')){e.preventDefault();el.click();return;}const resourceCard=e.target.closest('.resource-card[data-resource-id]');if(resourceCard&&e.target===resourceCard){e.preventDefault();ui.resourceId=resourceCard.dataset.resourceId;ui.resourceMode='view';ui.modal='resource-detail';renderModalApp();}});
window.EmbeddedLearningApp={
 getState:()=>JSON.parse(JSON.stringify(state)),
 normalizeWorkspaceState:(incoming)=>normalizeWorkspaceState(incoming,true),
 getPendingUndoMediaReferences:()=>Array.from(new Set(pendingDeleteUndos.flatMap(entry=>Array.isArray(entry.mediaCandidates)?entry.mediaCandidates:[]))),
 getActiveEditorStorageMediaReferences:()=>{const refs=new Set();document.querySelectorAll('[data-rich-editor]').forEach(editor=>{collectWorkspaceStorageMediaReferences(editor.innerHTML,refs);const session=editor.closest('.rich-editor-shell')?._richMediaSession;session?.uploadedRefs?.forEach(reference=>refs.add(reference));});return Array.from(refs);},
 getWorkspaceStorageMediaReferences:value=>Array.from(collectWorkspaceStorageMediaReferences(value)),
 getWorkspaceBackupMediaReferences:value=>Array.from(collectBackupMediaReferences(value)),
 replaceWorkspaceMediaReferences:(value,referenceMap)=>replaceBackupMediaReferences(value,referenceMap),
 cleanupLocalMediaReferences:references=>cleanupRemovedLocalMedia(references,{forceIfUnreferenced:true}),
 isRecoveryMode:()=>workspaceRecovery.active,
 hasActiveDraft:()=>hasActiveWorkspaceDraft(),
 applyRemoteState:(incoming,options={})=>{
  if(workspaceRecovery.active)throw new Error('本机工作区处于恢复保护模式，已拒绝云端覆盖。请先恢复本地数据。');
  if(!isPlainObject(incoming))throw new Error('云端数据结构不符合预期，已拒绝覆盖本机数据。');
  if(hasActiveWorkspaceDraft()&&options.discardDraft!==true)throw new Error('当前弹窗存在尚未保存的编辑草稿，已阻止自动应用云端数据。请先保存草稿或明确选择采用云端版本。');
  const normalized=normalizeWorkspaceState(incoming,true);
  const previousReferences=collectBackupMediaReferences(state);
  const nextReferences=collectBackupMediaReferences(normalized);
  const removedReferences=Array.from(previousReferences).filter(reference=>!nextReferences.has(reference));
  const preservedUi={...ui};const scrollX=window.scrollX,scrollY=window.scrollY;
  if(options.preserveUndo!==true)clearPendingDeleteUndo();
  localStorage.setItem(STORAGE_KEY,JSON.stringify(normalized));state=normalized;ui=preservedUi;renderApp();
  requestAnimationFrame(()=>window.scrollTo({left:scrollX,top:scrollY,behavior:'auto'}));
  // Let sync-client update its linked revision/state before cloud cleanup reads
  // the remote workspace reference set. Cleanup is best-effort and independent.
  if(removedReferences.length)setTimeout(()=>cleanupImportedPreviousMedia(removedReferences).catch(error=>console.warn('[ZhixingWorkspace] Media reconciliation after remote workspace replacement was deferred.',error)),0);
  return true;
 },
 notify:showToast,
 onSyncStatusChanged:(syncStatus)=>{if(syncStatus&&syncStatus.user)resolveRichStorageReferences(document);else clearResolvedRichStorageReferences();const line=document.querySelector('.cloud-sync-card .sync-status-panel strong');if(line)line.textContent=syncStatus.message||'同步状态已更新';const dot=document.querySelector('.cloud-sync-card .sync-status-dot');if(dot){dot.classList.toggle('is-online',syncStatus.mode==='linked');dot.classList.toggle('is-conflict',syncStatus.mode==='conflict');}const errorLine=document.querySelector('.cloud-sync-card .sync-status-panel .sync-error-text');if(errorLine&&syncStatus.error)errorLine.textContent=syncStatus.error;if(syncStatus.mode==='password-recovery'&&ui.page!=='settings'){ui.page='settings';renderApp();return;}const active=document.activeElement;const editing=active&&active.matches&&active.matches('input,textarea,select');if(ui.page==='settings'&&!editing)renderApp();}
};
// V20.11: rich-editor toolbars are compact from first render and remain in that mode.
// Keeping one stable layout avoids scroll-state toggles, reflow and toolbar flicker.
document.addEventListener('visibilitychange',function(){if(!document.hidden){refreshCrossTabMediaLease();if(pendingDeleteUndos.length)updateUndoToastProgress();}});
renderApp();
if(!workspaceRecovery.active&&workspaceLoadedFromStorage&&restorePendingDeleteUndo())renderUndoToasts();
if(!workspaceRecovery.active)migrateLegacyInlineMediaToIndexedDb().then(()=>cleanupOrphanedLocalMedia()).catch(error=>{console.warn('[ZhixingWorkspace] Legacy Data URL migration or local media reconciliation was deferred; original workspace data remains intact.',error);showToast('旧版附件迁移或本地附件清理暂未完成，原始工作区数据已保留。请检查浏览器存储后重试。');});
