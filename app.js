import './workspace-schema.js?v=24.6.1-20261201.1';
import './workspace-migrations.js?v=24.6.1-20261201.1';
import './media-service.js?v=24.6.1-20261201.1';
import './backup-service.js?v=24.6.1-20261201.1';
import { createWorkspaceStore } from './core/workspace-store.mjs?v=24.6.1-20261201.1';
import { createViewRenderers } from './views/page-renderers.mjs?v=24.6.1-20261201.1';
import { createRichEditorController } from './editor/rich-editor-controller.mjs?v=24.6.1-20261201.1';

const STORAGE_KEY = 'embedded-lab-workspace-v1';
const UNDO_STORAGE_KEY = 'embedded-lab-delete-undo-v2';
const LEGACY_UNDO_STORAGE_KEY = 'embedded-lab-delete-undo-v1';
const UNDO_DELETE_WINDOW_MS = 10000;
const SVG = {
 'align-left':'<path d="M4 6h16M4 10h10M4 14h16M4 18h10"/>',
 'align-center':'<path d="M4 6h16M7 10h10M4 14h16M7 18h10"/>',
 'align-right':'<path d="M4 6h16M10 10h10M4 14h16M10 18h10"/>',
 'align-justify':'<path d="M4 6h16M4 10h16M4 14h16M4 18h16"/>',
 undo:'<path d="M9 14 4 9l5-5"/><path d="M4 9h9a7 7 0 0 1 0 14h-2"/>',
 redo:'<path d="m15 4 5 5-5 5"/><path d="M20 9h-9a7 7 0 0 0 0 14h2"/>',
 eraser:'<path d="m7 20 4.5-4.5"/><path d="m4.6 11.8 7.8-7.8a2 2 0 0 1 2.8 0l4.8 4.8a2 2 0 0 1 0 2.8l-6.8 6.8H7.5a2 2 0 0 1-1.4-.6l-1.5-1.5a3.2 3.2 0 0 1 0-4.5Z"/>',
 'outdent':'<path d="M4 6h16M11 10h9M11 14h9M4 18h16"/><path d="m7 10-3 2 3 2"/>',
 indent:'<path d="M4 6h16M4 10h9M4 14h9M4 18h16"/><path d="m7 10 3 2-3 2"/>',
 list:'<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6h.01M4 12h.01M4 18h.01" stroke-width="3"/>',
 listOrdered:'<path d="M10 6h10M10 12h10M10 18h10"/><path d="M4 5h2v3M4 12h2l-2 2h2M4 17h2v2H4"/>',
 table:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 4v16M15 4v16"/>',
 separator:'<path d="M4 12h16M7 8l5-5 5 5M7 16l5 5 5-5"/>',
 image:'<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
 paperclip:'<path d="m21.4 11.1-8.5 8.5a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5"/>',
 book:'<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21z"/><path d="M4 5.5v13A2.5 2.5 0 0 1 6.5 16H20M8 7h8M8 10h6"/>',
 calendar:'<rect x="3" y="4.5" width="18" height="17" rx="2"/><path d="M8 2.5v4M16 2.5v4M3 9h18M8 13h3M8 17h7"/>',
 note:'<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v19H6.5A2.5 2.5 0 0 0 4 23z"/><path d="M8 7h8M8 11h8M8 15h5"/>',
 link:'<path d="M10 13a5 5 0 0 0 7.1 0l2-2A5 5 0 0 0 12 3.9l-1.1 1.1"/><path d="M14 11a5 5 0 0 0-7.1 0l-2 2A5 5 0 0 0 12 20.1l1.1-1.1"/>',
 library:'<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21z"/><path d="M8 7h8M8 11h8M8 15h5"/><path d="M4 5.5v13"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 arrow:'<path d="M5 12h14M13 6l6 6-6 6"/>',
 chevron:'<path d="m9 18 6-6-6-6"/>',
 search:'<circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.5 4.5"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
 check:'<path d="m5 12 4 4L19 6"/>',
 checkcircle:'<circle cx="12" cy="12" r="9"/><path d="m8 12 2.5 2.5L16 9"/>',
 layers:'<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 12 9 5 9-5M3 16l9 5 9-5"/>',
 terminal:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m7 9 3 3-3 3M13 15h4"/>',
 radio:'<circle cx="12" cy="12" r="2"/><path d="M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.5 5.5a9 9 0 0 0 0 13M18.5 5.5a9 9 0 0 1 0 13"/>',
 file:'<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5M9 13h7M9 17h7"/>',
 external:'<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
 trash:'<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 10v6M14 10v6"/>',
 download:'<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
 upload:'<path d="M12 16V4M7 9l5-5 5 5M4 21h16"/>',
 close:'<path d="m6 6 12 12M18 6 6 18"/>',
 help:'<circle cx="12" cy="12" r="9"/><path d="M9.6 9a2.5 2.5 0 1 1 4.4 1.6c-.9 1-2 1.3-2 2.9M12 17h.01" stroke-width="2"/>',
 briefcase:'<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18M10 12v2h4v-2"/>',
 heart:'<path d="M20.8 8.8c0 5-8.8 11-8.8 11s-8.8-6-8.8-11A4.8 4.8 0 0 1 12 6.4a4.8 4.8 0 0 1 8.8 2.4Z"/>',
 compass:'<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2.1 5-4.9 2 2-4.9z"/>',
 package:'<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z"/><path d="m12 12 8-4.5M12 12v9M12 12 4 7.5M8 5.2l8 4.6"/>',
 tag:'<path d="M20 13 13 20l-9-9V4h7z"/><circle cx="8" cy="8" r="1"/>'
};
function icon(name, size=18){return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SVG[name]||SVG.help}</svg>`}
function esc(v=''){return String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function safeUrl(value){try{const u=new URL(value);return ['https:','http:'].includes(u.protocol)?u.href:'#'}catch{return '#'}}
function uid(prefix='item'){return prefix+'-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7)}
function dateOffset(offset){const d=new Date();d.setDate(d.getDate()+offset);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
function todayStr(){return dateOffset(0)}
function displayDate(value, opts={month:'short',day:'numeric'}){if(!value)return '未设置';const d=new Date(value+'T12:00:00');return isNaN(d)?value:new Intl.DateTimeFormat('zh-CN',opts).format(d)}
function stampDate(value){const d=new Date(value+'T12:00:00');return isNaN(d)?{day:'--',month:'--'}:{day:d.getDate(),month:`${d.getMonth()+1}月`}}
function defaultState(){return {version:5,mediaFormat:1,profileName:'自己',records:[],resources:[],notes:[],importedKnowledgeSets:[],resourceFilter:'全部'};}
function isPlainObject(value){return Boolean(value&&typeof value==='object'&&!Array.isArray(value));}
function normalizeWorkspaceState(candidate,strict=false){
 if(!isPlainObject(candidate))throw new Error('工作区数据必须是 JSON 对象。');
 const migrated=window.EmbeddedWorkspaceMigrations&&typeof window.EmbeddedWorkspaceMigrations.migrate==='function'
  ?window.EmbeddedWorkspaceMigrations.migrate(candidate).state:candidate;
 if(strict&&window.EmbeddedWorkspaceSchema&&typeof window.EmbeddedWorkspaceSchema.validate==='function'){
  const issues=window.EmbeddedWorkspaceSchema.validate(migrated);
  if(issues.length)throw new Error('工作区校验失败：'+issues.slice(0,5).join('；'));
 }
 const base=defaultState(),incoming=migrated;
 const arrayOfObjects=(key,fallback=[])=>{const value=incoming[key];if(value===undefined)return fallback;if(!Array.isArray(value)||value.some(item=>!isPlainObject(item))){if(strict)throw new Error(`${key} 数据格式不正确。`);return Array.isArray(value)?value.filter(isPlainObject):fallback;}return value;};
 const records=arrayOfObjects('records',[]).map(record=>({...record,domain:['work','study','life'].includes(record.domain)?record.domain:'study'}));
 const result={...base,...incoming,version:5,mediaFormat:1,
  profileName:typeof incoming.profileName==='string'?incoming.profileName.slice(0,60):base.profileName,
  records,resources:arrayOfObjects('resources',[]),notes:arrayOfObjects('notes',[]),
  importedKnowledgeSets:Array.isArray(incoming.importedKnowledgeSets)?incoming.importedKnowledgeSets.filter(item=>typeof item==='string'):[],
  resourceFilter:typeof incoming.resourceFilter==='string'?incoming.resourceFilter:'全部'};
  for(const key of ['completedLessons','customCourses','courseEdits','lessonEdits','stageEdits','addedLessons','deletedCourseIds','deletedLessonIds','courseFilter','courseSearch'])delete result[key];
  delete result.tasks;delete result.learningPathEdits;
  return result;
}
let workspaceRecovery={active:false,raw:null,reason:'',originalExported:false};
const workspaceStore=createWorkspaceStore({
 storageKey:STORAGE_KEY,
 broadcastName:'my-learning-hub-workspace-v1',
 isRecoveryMode:()=>workspaceRecovery.active,
 onStale:()=>showToast('检测到另一个标签页已保存工作区更新。本页已暂停覆盖写入；请先复制本页尚未保存的内容，再刷新以载入最新数据。'),
 onUpgradeWriteFailure:()=>setTimeout(()=>showToast('工作区已在内存中升级，但本地版本号暂未写回；请释放浏览器存储空间后重新保存。'),0)
});
function loadState(){
 const loaded=workspaceStore.load({defaultState,normalize:normalizeWorkspaceState});
 workspaceRecovery=loaded.recovery;
 return loaded.state;
}
function persistWorkspaceSerialized(serialized,options={}){
 return workspaceStore.persistSerialized(serialized,options);
}
let state=loadState();
try{localStorage.removeItem('embedded-lab-last-reading-position-v1');}catch(_){}
workspaceStore.initializeCrossTabCoordination();
let ui={page:'dashboard',recordFilter:'全部',resourceFilter:'全部',knowledgeCategory:'',query:'',modal:null,recordId:null,recordModalMode:'view'};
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
 // Remove cancelled undo snapshots before garbage collection. Otherwise their
 // own patches appear as live references and protect the very media being freed.
 pendingDeleteUndos=[];
 cancelledEntries.forEach(cleanupExpiredStorageMedia);
 undoExpiryTimers.forEach(timer=>clearTimeout(timer));undoExpiryTimers.clear();
 if(undoProgressTimer){clearInterval(undoProgressTimer);undoProgressTimer=null;}
 try{sessionStorage.removeItem(UNDO_STORAGE_KEY);sessionStorage.removeItem(LEGACY_UNDO_STORAGE_KEY);}catch(_){}
 if(clearVisible){const root=document.getElementById('toast-root');root?.querySelectorAll('.toast-undo').forEach(node=>node.remove());}
}
function notifyEmbeddedSyncLocalSave(){
 try{if(window.EmbeddedSync&&typeof window.EmbeddedSync.onLocalSave==='function')window.EmbeddedSync.onLocalSave(state);}
 catch(error){console.warn('[WorkLifeHub] Local data was saved, but the sync notification failed.',error);}
}
function save(){
 if(workspaceRecovery.active){showToast('本地工作区处于恢复保护模式，已阻止保存，避免覆盖原始数据。请先导入有效备份或明确重置。');return false;}
 let serialized;
 try{serialized=JSON.stringify(state);}
 catch(e){setTimeout(()=>showToast('当前工作区无法序列化；本次更改尚未可靠保存，请导出可用备份并检查数据结构。'),0);return false;}
 if(!persistWorkspaceSerialized(serialized)){
  const error=workspaceStore.getLastError();
  const quota=!!(error&&(error.name==='QuotaExceededError'||error.code===22||error.code===1014));
  const message=workspaceStore.isStale()
   ?'当前标签页的数据已过期，已阻止覆盖另一个标签页的新数据。请复制未保存内容后刷新。'
   :quota?'浏览器本地存储空间不足：本次更改尚未可靠保存。请立即导出当前数据备份。'
   :'浏览器未能写入本地存储；请立即导出当前数据备份，并检查浏览器站点存储权限。';
  setTimeout(()=>showToast(message),0);
  return false;
 }
 // A failed write must not discard pending delete-undo data or media.
 if(preserveUndoOnNextSave)preserveUndoOnNextSave=false;else clearPendingDeleteUndo();
 notifyEmbeddedSyncLocalSave();
 return true;
}
function totalActivityMinutes(domain=null){return state.records.reduce((sum,record)=>sum+((!domain||record.domain===domain)?(Number(record.minutes)||0):0),0);}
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
function collectProtectedLocalMediaIds(excludeUndoId=null){
 const protectedIds=collectLocalMediaIds(state);
 pendingDeleteUndos.forEach(entry=>{if(entry.id!==excludeUndoId)collectLocalMediaIds(entry.patch,protectedIds);});
 document.querySelectorAll('[data-rich-editor]').forEach(editor=>collectLocalMediaIds(editor.innerHTML,protectedIds));
 return protectedIds;
}
function cloudReferencesForLocalMediaIds(ids){
 const sync=window.EmbeddedSync;
 if(!sync||typeof sync.getCloudMediaReferenceForLocalId!=='function')return [];
 return Array.from(new Set((ids||[]).map(id=>sync.getCloudMediaReferenceForLocalId(id)).filter(Boolean)));
}
async function cleanupUnreferencedLocalMedia(candidates,excludeUndoId=null,options={}){
 const ids=Array.from(new Set((candidates||[]).map(String).filter(Boolean)));
 if(!ids.length||!window.MediaService||typeof window.MediaService.remove!=='function')return 0;
 const protectedIds=collectProtectedLocalMediaIds(excludeUndoId);
 const removable=ids.filter(id=>!protectedIds.has(id));
 if(!removable.length)return 0;
 const sync=window.EmbeddedSync;
 const cloudReferences=Array.from(new Set([
  ...cloudReferencesForLocalMediaIds(removable),
  ...(Array.isArray(options.extraCloudReferences)?options.extraCloudReferences:[])
 ].filter(Boolean)));
 await window.MediaService.remove(removable);
 // The local Blob is now permanently gone. Drop cached remote URIs for these
 // IDs so a later restore cannot reuse a cloud object that cleanup may remove.
 if(sync&&typeof sync.forgetCloudMediaReferenceForLocalId==='function'){
  removable.forEach(id=>sync.forgetCloudMediaReferenceForLocalId(id));
 }
 showToast(`已释放 ${removable.length} 个不再使用的本地附件对象。`);
 if(cloudReferences.length&&sync&&typeof sync.cleanupRemovedMedia==='function'){
  try{
   const result=await sync.cleanupRemovedMedia(cloudReferences);
   if(result&&result.deletedObjects)showToast(`已释放 ${result.deletedObjects} 个不再使用的云端附件对象。`);
  }catch(error){
   console.warn('[WorkLifeHub] Cloud media garbage collection deferred.',error);
   showToast('本机附件已回收；云端附件暂未回收，可在设置中的 Storage 清理中重新扫描。');
  }
 }
 if(ui.page==='settings')refreshSupabaseUsage(true);
 return removable.length;
}
function cleanupExpiredStorageMedia(entry){
 const references=Array.isArray(entry?.mediaCandidates)?entry.mediaCandidates:[];
 const localIds=Array.isArray(entry?.localMediaCandidates)?entry.localMediaCandidates:[];
 if(localIds.length){
  cleanupUnreferencedLocalMedia(localIds,null,{extraCloudReferences:references}).catch(error=>{console.warn('[WorkLifeHub] Local media garbage collection deferred.',error);showToast('附件已从工作区删除，但本机空间暂未回收；可重新打开应用后重试。');});
  return;
 }
 const api=window.EmbeddedSync;
 if(!references.length||!api||typeof api.cleanupRemovedMedia!=='function')return;
 Promise.resolve().then(()=>api.cleanupRemovedMedia(references)).then(result=>{
  if(result&&result.deletedObjects)showToast(`已释放 ${result.deletedObjects} 个不再使用的云端附件对象。`);
 }).catch(error=>console.warn('[WorkLifeHub] Storage orphan cleanup deferred; use Settings → Storage cleanup after sync.',error));
}
function expireUndoEntry(id){
 const entry=pendingDeleteUndos.find(item=>item.id===id);
 if(!entry)return;
 const remaining=entry.expiresAt-Date.now();
 if(remaining>0){scheduleUndoExpiry(entry);return;}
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
  node.innerHTML=`<span class="toast-undo-icon" aria-hidden="true">↶</span><span class="toast-undo-copy"><strong>${esc(title)}</strong><small>${esc(subtitle)} · <span data-undo-seconds>${Math.ceil(remaining/1000)}</span> 秒内可单独撤销</small></span><button type="button" class="toast-undo-action" data-action="undo-delete" data-undo-id="${esc(entry.id)}" aria-keyshortcuts="Control+Z Meta+Z" aria-label="撤销删除：${esc(label)}">撤销</button><span class="toast-undo-progress" aria-hidden="true"><span data-undo-progress style="width:${(ratio*100).toFixed(2)}%"></span></span>`;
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
   pendingDeleteUndos=candidate.filter(entry=>entry&&['record','resource','note'].includes(entry.type)&&typeof entry.id==='string'&&entry.patch&&typeof entry.patch==='object'&&Number.isFinite(entry.expiresAt)&&entry.expiresAt>Date.now()).slice(-40).map(entry=>({
    id:entry.id,type:['record','resource','note'].includes(entry.type)?entry.type:'',label:String(entry.label||'已删除内容').slice(0,180),detail:String(entry.detail||'').slice(0,240),affectedCount:Math.max(1,Math.min(500,Number(entry.affectedCount)||1)),createdAt:Number(entry.createdAt)||Date.now(),expiresAt:Number(entry.expiresAt),patch:entry.patch,mediaCandidates:Array.isArray(entry.mediaCandidates)?entry.mediaCandidates.filter(ref=>/^supabase-storage:\/\/knowledge-media\/[0-9a-f-]{36}\/[a-z0-9][a-z0-9._-]{0,159}$/i.test(String(ref))).slice(0,5000):[],localMediaCandidates:Array.isArray(entry.localMediaCandidates)?entry.localMediaCandidates.map(String).filter(id=>/^(?:[0-9a-f-]{16,64}|media-[a-z0-9-]{8,80})$/i.test(id)).slice(0,5000):[]
   }));
   pendingDeleteUndos.forEach(scheduleUndoExpiry);persistPendingDeleteUndos();return pendingDeleteUndos.length>0;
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
function navigate(page){ui.page=page;ui.modal=null;renderApp();window.scrollTo({top:0,behavior:'smooth'});}
function openRecord(id){if(!state.records.some(r=>r.id===id))return;ui.recordId=id;ui.recordModalMode='view';ui.modal='record';renderApp();}
function collectWorkspaceStorageMediaReferences(value,result=new Set()){
 if(typeof value==='string'){
  const pattern=/supabase-storage:\/\/knowledge-media\/[0-9a-f-]{36}\/[a-z0-9][a-z0-9._-]{0,159}/ig;
  let match;while((match=pattern.exec(value)))result.add(match[0]);
 }else if(Array.isArray(value))value.forEach(item=>collectWorkspaceStorageMediaReferences(item,result));
 else if(value&&typeof value==='object')Object.keys(value).forEach(key=>collectWorkspaceStorageMediaReferences(value[key],result));
 return result;
}
function removeItem(type,id){
 const key={record:'records',resource:'resources',note:'notes'}[type];
 if(!key)return;
 const target=(state[key]||[]).find(item=>item.id===id);if(!target)return;
 const now=Date.now(),undoBefore=JSON.parse(JSON.stringify(state));
 const undoLabel=target.title||({record:'日常记录',resource:'资源收藏',note:'知识卡片'}[type]);
 if(!['record','resource','note'].includes(type))return;
 state[key]=(state[key]||[]).filter(item=>item.id!==id);
 if(type==='note'&&ui.noteId===id){ui.modal=null;ui.noteId=null;}
 if(type==='resource'&&ui.resourceId===id){ui.modal=null;ui.resourceId=null;ui.resourceMode='view';}
 if(type==='record'&&ui.recordId===id){ui.modal=null;ui.recordId=null;}
 const mediaBefore=collectWorkspaceStorageMediaReferences(undoBefore);
 const mediaAfter=collectWorkspaceStorageMediaReferences(state);
 const localMediaBefore=collectLocalMediaIds(undoBefore);
 const localMediaAfter=collectLocalMediaIds(state);
 const localMediaCandidates=Array.from(localMediaBefore).filter(id=>!localMediaAfter.has(id));
 const mediaCandidates=Array.from(new Set([
  ...Array.from(mediaBefore).filter(reference=>!mediaAfter.has(reference)),
  ...cloudReferencesForLocalMediaIds(localMediaCandidates)
 ]));
 preserveUndoOnNextSave=true;
 if(!save()){
  state=undoBefore;preserveUndoOnNextSave=false;renderApp();
  showToast('删除操作未能可靠保存，已恢复原记录和附件引用。');return;
 }
 const undoAfter=JSON.parse(JSON.stringify(state));
 const patch=buildUndoPatch(undoBefore,undoAfter);
 if(patch){
  adjustUndoPatchArrayIndexes(patch,undoBefore,pendingDeleteUndos);
  const entry={id:uid('undo'),type,label:undoLabel,detail:'',affectedCount:1,createdAt:now,expiresAt:Date.now()+UNDO_DELETE_WINDOW_MS,patch,mediaCandidates,localMediaCandidates};
  showUndoToast(entry);
 }
 renderApp();renderUndoToasts();
}
function downloadBlob(blob,filename){const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download=filename;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);}
function downloadText(text,filename,mime='text/plain;charset=utf-8'){downloadBlob(new Blob([text],{type:mime}),filename);}
function exportData(){if(workspaceRecovery.active){showToast('当前数据尚未恢复；请使用恢复页面中的“下载原始本地数据”。');return;}const payload={app:'work-study-life-hub',version:5,exportedAt:new Date().toISOString(),state:state};downloadText(JSON.stringify(payload,null,2),`work-study-life-hub-quick-backup-${todayStr()}.json`,'application/json;charset=utf-8');showToast('快速 JSON 已生成；此文件不包含媒体文件本体，请使用完整 ZIP 进行跨设备迁移。');}
async function resolveBackupMedia(reference){
 const service=window.MediaService;
 if(!service||typeof service.getMedia!=='function')throw new Error('统一媒体服务不可用。');
 const media=await service.getMedia(reference);
 if(!media||!(media.blob instanceof Blob))throw new Error('完整备份无法读取媒体文件：'+reference);
 return {blob:media.blob,mime:media.mime||media.blob.type||'application/octet-stream',name:media.name||'media'};
}
async function exportFullBackup(){
 if(workspaceRecovery.active){showToast('当前数据尚未恢复，暂不能创建完整备份。请先导出原始数据或恢复有效备份。');return;}
 if(!window.EmbeddedBackup||!window.MediaService){showToast('完整备份或媒体服务尚未加载，请刷新页面后重试。');return;}
 try{
  showToast('正在收集工作区和媒体文件并计算校验值…');
  const result=await window.EmbeddedBackup.createFullBackup(state,resolveBackupMedia);
  downloadBlob(result.blob,`work-life-hub-full-backup-${todayStr()}.zip`);
  showToast(`完整 ZIP 已生成：${result.mediaCount} 个媒体文件，已写入 SHA-256 校验信息。`);
 }catch(error){showToast('完整备份失败：'+String(error&&error.message||error));}
}
function collectLocalMediaIds(value,result=new Set()){
 if(typeof value==='string'){
  const pattern=/indexeddb-media:\/\/([^\s"'<>]+)/ig;let match;
  while((match=pattern.exec(value))){const id=window.EmbeddedMedia.idFromReference(match[0]);if(id)result.add(id);}
 }else if(Array.isArray(value))value.forEach(item=>collectLocalMediaIds(item,result));
 else if(value&&typeof value==='object')Object.values(value).forEach(item=>collectLocalMediaIds(item,result));
 return result;
}
function assertSelfContainedBackupWorkspace(value){
 if(typeof value==='string'&&/(?:src|href)\s*=\s*["'](?:supabase-storage:\/\/|data:)/i.test(value))throw new Error('完整 ZIP 中仍存在云端或 Base64 媒体引用，不能保证自包含恢复。请重新导出完整备份。');
 if(Array.isArray(value))value.forEach(assertSelfContainedBackupWorkspace);
 else if(value&&typeof value==='object')Object.values(value).forEach(assertSelfContainedBackupWorkspace);
}
async function importFullBackupFile(file){
 if(!file||!window.EmbeddedBackup||!window.MediaService)throw new Error('完整备份或媒体服务尚未加载。');
 if(workspaceRecovery.active&&typeof workspaceRecovery.raw==='string'&&!workspaceRecovery.originalExported)throw new Error('请先下载原始本地数据，再导入备份。');
 showToast('正在校验 ZIP 结构、工作区与媒体 SHA-256…');
 const backup=await window.EmbeddedBackup.readFullBackup(file);
 const migrated=window.EmbeddedWorkspaceMigrations.migrate(backup.workspace).state;
 const normalized=normalizeWorkspaceState(migrated,true);
 assertSelfContainedBackupWorkspace(normalized);
 const mediaById=new Map(backup.media.map(item=>[item.id,item]));
 const referenced=collectLocalMediaIds(normalized);
 for(const id of referenced)if(!mediaById.has(id))throw new Error('工作区引用了备份中不存在的媒体文件：'+id);
 if(!confirm(`完整备份校验通过，包含 ${backup.media.length} 个媒体文件。恢复会覆盖当前工作区，是否继续？`))return;
 if(backup.media.length){
  const remap=new Map(backup.media.map(item=>[item.id,window.EmbeddedMedia.makeId()]));
  function remapRefs(value){
   if(typeof value==='string')return value.replace(/indexeddb-media:\/\/([^\s"'<>]+)/ig,(whole,encoded)=>{let oldId='';try{oldId=decodeURIComponent(encoded);}catch(_){return whole;}return remap.has(oldId)?window.EmbeddedMedia.referenceFor(remap.get(oldId)):whole;});
   if(Array.isArray(value))return value.map(remapRefs);
   if(value&&typeof value==='object'){const result={};for(const [key,item] of Object.entries(value))result[key]=remapRefs(item);return result;}
   return value;
  }
  const restoredState=remapRefs(normalized);
  const restoreItems=backup.media.map(item=>({...item,id:remap.get(item.id),source:'full-backup-restore'}));
  // IDB transaction commits first. If the following localStorage write fails,
  // these new IDs are merely unreferenced orphans; the old workspace stays intact.
  await window.MediaService.putMany(restoreItems);
  const finalState=normalizeWorkspaceState(restoredState,true);
  if(!persistWorkspaceSerialized(JSON.stringify(finalState)))throw new Error('当前标签页的数据版本已过期或本地存储不可写；完整备份媒体已保留为未引用对象，原工作区未被覆盖。');
  state=finalState;
 }else{
  if(!persistWorkspaceSerialized(JSON.stringify(normalized)))throw new Error('当前标签页的数据版本已过期或本地存储不可写，原工作区未被覆盖。');
  state=normalized;
 }
 workspaceRecovery={active:false,raw:null,reason:'',originalExported:false};
 clearPendingDeleteUndo();notifyEmbeddedSyncLocalSave();
 ui={...ui,page:'dashboard',modal:null};
 renderApp();resolveRichLocalMediaReferences(document);
 showToast(`完整备份恢复成功：${backup.media.length} 个媒体文件已写入本机 IndexedDB。`);
}
async function importData(text){try{
 if(typeof text!=='string')throw new Error('备份文件格式不正确。');
 const parsed=JSON.parse(text);
 const incoming=window.EmbeddedWorkspaceSchema&&typeof window.EmbeddedWorkspaceSchema.unwrapBackup==='function'
  ?window.EmbeddedWorkspaceSchema.unwrapBackup(parsed)
  :(Object.prototype.hasOwnProperty.call(parsed||{},'state')?(isPlainObject(parsed.state)?parsed.state:(()=>{throw new Error('备份文件包含无效的 state 字段。');})()):parsed);
 if(!isPlainObject(incoming))throw new Error('文件结构不匹配');
 if(workspaceRecovery.active&&typeof workspaceRecovery.raw==='string'&&!workspaceRecovery.originalExported)throw new Error('请先下载原始本地数据，再导入备份。');
 let normalized=normalizeWorkspaceState(incoming,true);
 if(!confirm('导入快速 JSON 会覆盖当前浏览器中的个人工作区数据，且不会带回 ZIP 中的媒体文件。建议优先使用完整 ZIP。是否继续？'))return;
 if(window.MediaService&&typeof window.MediaService.migrateInlineDataUrls==='function'){
  const mediaResult=await window.MediaService.migrateInlineDataUrls(normalized);
  normalized=normalizeWorkspaceState(mediaResult.state,true);
  for(const id of collectLocalMediaIds(normalized)){if(!await window.MediaService.getLocal(id))throw new Error('快速 JSON 引用了当前浏览器不存在的媒体文件：'+id+'。请改用包含媒体本体的完整 ZIP。');}
 }
 const wasRecovery=workspaceRecovery.active;
 if(wasRecovery){
  if(!persistWorkspaceSerialized(JSON.stringify(normalized),{allowRecovery:true}))throw new Error('备份已通过结构校验，但浏览器无法安全写入本地存储；原始数据仍保留。');
  state=normalized;workspaceRecovery={active:false,raw:null,reason:'',originalExported:false};clearPendingDeleteUndo();
  notifyEmbeddedSyncLocalSave();
 }else{
  const previousState=state;state=normalized;
  if(!save()){state=previousState;return;}
 }
 ui={...ui,page:'dashboard',modal:null};renderApp();resolveRichLocalMediaReferences(document);showToast('快速 JSON 导入成功；如原文件含 IndexedDB 媒体引用，请使用完整 ZIP 恢复媒体本体。');
 }catch(e){showToast('导入失败：'+String(e&&e.message||'备份结构无效；当前原始数据未被覆盖。'));}}
function resetWorkspaceFromRecovery(){
 if(!workspaceRecovery.active)return;
 if(typeof workspaceRecovery.raw==='string'&&!workspaceRecovery.originalExported){showToast('请先下载原始本地数据，再执行重置。');return;}
 if(!confirm('这会用全新的初始工作区覆盖当前损坏数据。请确认已经下载原始数据或拥有其他备份。确定继续吗？'))return;
 const clean=defaultState();
 if(!persistWorkspaceSerialized(JSON.stringify(clean),{allowRecovery:true})){showToast('初始化失败：浏览器无法安全写入本地存储，原始数据未被覆盖。');return;}
 state=clean;workspaceRecovery={active:false,raw:null,reason:'',originalExported:false};clearPendingDeleteUndo();
 notifyEmbeddedSyncLocalSave();
 ui={page:'dashboard',recordFilter:'全部',resourceFilter:'全部',query:'',modal:null,recordId:null,recordModalMode:'view'};
 renderApp();showToast('已创建全新的初始工作区。');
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
 }).catch(error=>console.warn('[WorkLifeHub] Expired image URL could not be refreshed.',error));
},true);
document.addEventListener('input',function(e){
 const width=e.target.closest('[data-knowledge-width]');if(width){scheduleKnowledgeDetailWidth(width.value);return;}
});
document.addEventListener('change',function(e){
 const width=e.target.closest('[data-knowledge-width]');if(width)setKnowledgeDetailWidth(width.value,true);
});


document.addEventListener('click',function(e){const undo=e.target.closest('[data-action="undo-delete"]');if(!undo)return;e.preventDefault();e.stopPropagation();undoLastDelete(undo.dataset.undoId||null);},true);
document.addEventListener('click',function(e){if(e.target&&e.target.classList&&e.target.classList.contains('modal-backdrop')){e.preventDefault();e.stopPropagation();}},true);
document.addEventListener('click',function(e){
 if(workspaceRecovery.active){
  const recoveryAction=e.target.closest('[data-action]');
  if(!recoveryAction)return;
  if(recoveryAction.dataset.action==='recovery-export-original'){
   if(typeof workspaceRecovery.raw!=='string'){showToast('浏览器没有提供可导出的原始数据副本。');return;}
   downloadText(workspaceRecovery.raw,`work-study-life-hub-original-data-${todayStr()}.json`,'application/json;charset=utf-8');
   workspaceRecovery.originalExported=true;renderApp();showToast('原始本地数据已导出。请妥善保存后再尝试恢复或重置。');return;
  }
  if(recoveryAction.dataset.action==='recovery-reset'){resetWorkspaceFromRecovery();return;}
  return;
 }
 const mobile=e.target.closest('#mobile-menu');if(mobile){setMobileNav(!document.getElementById('sidebar').classList.contains('open'));return;}if(e.target.closest('#mobile-nav-backdrop')){setMobileNav(false);return;}const navItem=e.target.closest('.nav-item[data-action="navigate"]');if(navItem&&window.matchMedia('(max-width: 900px)').matches)setMobileNav(false,true);const resourceCard=e.target.closest('.resource-card[data-resource-id]');if(resourceCard&&!e.target.closest('button,a,input,select,textarea,[data-action]')){ui.resourceId=resourceCard.dataset.resourceId;ui.resourceMode='view';ui.modal='resource-detail';renderApp();return;}const el=e.target.closest('[data-action]');if(!el)return;const a=el.dataset.action;if(hasPendingRichUpload(document.querySelector('#modal-root')||document)&&['close-modal','view-note'].includes(a)){showToast('图片或附件仍在读取/上传，请等待插入完成后再离开编辑窗口。');return;}if(a==='reset-knowledge-width'){setKnowledgeDetailWidth(KNOWLEDGE_DETAIL_WIDTH_DEFAULT,true);return;}if(a==='refresh-usage'){refreshSupabaseUsage(false);return;}if(a==='scan-storage'){scanStorageForCleanup();return;}if(a==='cleanup-storage'){cleanupStorageNow();return;}if(a&&a.startsWith('sync-')){const api=window.EmbeddedSync;if(!api){showToast('云同步模块尚未加载，请刷新页面后重试。');return;}const calls={'sync-sign-out':()=>api.signOut(),'sync-upload-local':()=>api.uploadLocal(),'sync-restore-cloud':()=>api.restoreCloud(),'sync-force-upload':()=>api.forceUploadLocal(),'sync-conflict-remote':()=>api.resolveConflict('remote'),'sync-conflict-local':()=>api.resolveConflict('local'),'sync-now':()=>api.syncNow(),'sync-retry-uploads':()=>api.retryPendingUploads(),'sync-reconnect':()=>api.reinitialise(),'sync-reset-password':()=>api.resetPassword(document.getElementById('sync-email')?.value||'')};const call=calls[a];if(call)Promise.resolve().then(call).then(()=>{if(ui.page==='settings')renderApp();}).catch(err=>{if(ui.page==='settings')renderApp();showToast('云同步操作失败：'+(err.message||err));});return;}if(a==='close-modal'){ui.modal=null;ui.recordId=null;ui.resourceMode='view';renderApp();return;}if(a==='view-record'){const targetRecord=state.records.find(r=>r.id===el.dataset.id);if(targetRecord&&targetRecord.date){ui.recordSelectedDate=targetRecord.date;ui.recordMonth=targetRecord.date.slice(0,7);}openRecord(el.dataset.id);return;}if(a==='view-resource'){ui.resourceId=el.dataset.id;ui.resourceMode='view';ui.modal='resource-detail';renderApp();return;}if(a==='edit-resource'){ui.resourceId=el.dataset.id||ui.resourceId;ui.resourceMode='edit';ui.modal='resource-detail';renderApp();return;}if(a==='select-record-date'){const date=el.dataset.date;if(date){ui.recordSelectedDate=date;ui.recordMonth=date.slice(0,7);renderApp();}return;}if(a==='record-month-prev'||a==='record-month-next'){const current=ui.recordMonth||todayStr().slice(0,7);const parts=current.split('-').map(Number);const d=new Date(parts[0],parts[1]-1+(a==='record-month-next'?1:-1),1);ui.recordMonth=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;ui.recordSelectedDate=`${ui.recordMonth}-01`;renderApp();return;}if(a==='open-note'){const nid=el.dataset.id||el.closest('[data-note-id]')?.dataset.noteId;if(nid){ui.noteId=nid;ui.noteMode='view';ui.modal='knowledge-detail';renderApp();}return;}if(a==='view-note'){ui.noteMode='view';renderApp();return;}if(a==='edit-note'){const nid=el.dataset.id||ui.noteId;if(nid){ui.noteId=nid;ui.noteMode='edit';ui.modal='knowledge-detail';renderApp();}return;}if(a==='edit-record'){ui.recordModalMode='edit';renderApp();return;}if(a==='cancel-record-edit'){ui.recordModalMode='view';renderApp();return;}if(a==='navigate'){navigate(el.dataset.page);return;}if(a==='open-modal'){ui.modal=el.dataset.modal;if(ui.modal==='record-create'){ui.page='records';ui.recordDraftDate=el.dataset.date||ui.recordSelectedDate||todayStr();ui.recordSelectedDate=ui.recordDraftDate;ui.recordMonth=ui.recordDraftDate.slice(0,7);ui.recordDraftTitle='';ui.recordDraftDomain=el.dataset.domain||'work';}renderApp();return;}if(a==='knowledge-filter'){ui.knowledgeCategory=el.dataset.category||'';renderApp();return;}if(a==='resource-filter'){ui.resourceFilter=el.dataset.filter;renderApp();return;}if(a==='delete-item'){const type=el.dataset.type,id=el.dataset.id;removeItem(type,id);return;}if(a==='export-data'){exportData();return;}if(a==='export-full-backup'){exportFullBackup();return;}if(a==='reset-data'){if(confirm('确定重置吗？当前浏览器中的记录、资源收藏和知识卡片都会删除。请先导出备份。')){const previousState=state;state=defaultState();if(!save()){state=previousState;return;}ui={page:'dashboard',recordFilter:'全部',resourceFilter:'全部',query:'',modal:null,recordId:null,recordModalMode:'view'};renderApp();showToast('已恢复初始状态');}return;}if(a==='search-open'){const t=el.dataset.type,id=el.dataset.id;if(t==='note'||t==='resource'){if(t==='resource')ui.resourceFilter='全部';navigate(t==='note'?'knowledge':'resources');const attr=t==='note'?'data-note-id':'data-resource-id';setTimeout(()=>{const target=Array.from(document.querySelectorAll('['+attr+']')).find(node=>node.getAttribute(attr)===id);if(target){target.classList.add('search-target-highlight');target.scrollIntoView({behavior:'smooth',block:'center'});setTimeout(()=>target.classList.remove('search-target-highlight'),1900);}},80);}else if(t==='record'){openRecord(id);}return;}});
document.addEventListener('submit',function(e){const form=e.target;const pendingRichUpload=hasPendingRichUpload(form);if(pendingRichUpload){e.preventDefault();showToast('图片或附件仍在读取/上传，请等待完成后再保存。');return;}if(form.id==='global-search'||form.id==='search-page-form'){e.preventDefault();const fd=new FormData(form);ui.query=String(fd.get('q')||'');ui.page='search';renderApp();return;}const type=form.dataset.form;if(!type)return;e.preventDefault();if(['note','note-edit'].includes(type)){const editor=form.querySelector('[data-rich-editor]'),hidden=form.querySelector('textarea[name="content"]');if(editor&&hidden){const plain=(editor.innerText||editor.textContent||'').replace(/\u200B/g,'').trim();if(!plain&&!editor.querySelector('img,.rich-attachment')){showToast('请填写正文，或至少插入一张图片/一个附件');editor.focus();return;}hidden.value=sanitizeKnowledgeHtml(editor.innerHTML);if(!hidden.value.trim()){showToast('正文格式无法保存，请重新输入后再试');editor.focus();return;}}}const fd=new FormData(form);const val=k=>String(fd.get(k)||'').trim();if(type==='cloud-config'){const api=window.EmbeddedSync;if(!api){showToast('云同步模块尚未加载，请刷新页面后重试。');return;}api.configure(val('url'),val('publishableKey')).then(()=>{renderApp();showToast('Supabase 连接配置已保存。');}).catch(err=>{renderApp();showToast('连接配置失败：'+(err.message||err));});return;}if(type==='cloud-auth'){const api=window.EmbeddedSync;if(!api){showToast('云同步模块尚未加载，请刷新页面后重试。');return;}const intent=e.submitter&&e.submitter.value==='signup'?'signup':'signin';api.signIn(val('email'),String(fd.get('password')||''),intent).then(()=>{renderApp();if(intent==='signup')showToast('注册流程已提交；如需邮箱验证请先查收邮件。');else showToast('登录请求已完成，正在检查云端数据。');}).catch(err=>{renderApp();showToast('账号操作失败：'+(err.message||err));});return;}if(type==='cloud-password-update'){const api=window.EmbeddedSync;if(!api){showToast('云同步模块尚未加载，请刷新页面后重试。');return;}const password=String(fd.get('password')||''),confirmPassword=String(fd.get('confirmPassword')||'');if(password!==confirmPassword){showToast('两次输入的新密码不一致。');return;}api.updatePassword(password).then(()=>{renderApp();showToast('密码已更新。');}).catch(err=>{renderApp();showToast('密码更新失败：'+(err.message||err));});return;}if(type==='note-edit'){const n=state.notes.find(x=>x.id===form.dataset.id);if(!n){showToast('找不到这张知识卡片');return;}const title=val('title');if(!title){showToast('请填写知识卡片标题');return;}const editor=form.querySelector('[data-rich-editor]');const hidden=form.querySelector('textarea[name="content"]');const rawContent=editor?editor.innerHTML:(hidden?hidden.value:String(fd.get('content')||''));const content=sanitizeKnowledgeHtml(rawContent);if(!content.trim()){showToast('正文内容为空或格式无法识别，请检查编辑内容后重试。');editor?.focus();return;}const previous={title:n.title,category:n.category,content:n.content,updatedAt:n.updatedAt};const previousLocalMediaIds=collectLocalMediaIds(previous.content);Object.assign(n,{title,category:val('category')||'MY NOTE',content,updatedAt:new Date().toISOString()});if(!save()){Object.assign(n,previous);return;}ui.noteMode='view';ui.modal='knowledge-detail';renderApp();const currentLocalMediaIds=collectLocalMediaIds(state);const removedLocalMediaIds=Array.from(previousLocalMediaIds).filter(id=>!currentLocalMediaIds.has(id));if(removedLocalMediaIds.length)cleanupUnreferencedLocalMedia(removedLocalMediaIds).catch(error=>{console.warn('[WorkLifeHub] Removed editor media cleanup deferred.',error);showToast('附件已从卡片移除，但本机空间暂未回收；可重新打开应用后重试。');});showToast('知识卡片已更新');return;}if(type==='record-edit'){const r=state.records.find(x=>x.id===form.dataset.id);if(!r){showToast('找不到这条日常记录，请刷新后重试');return;}const title=val('title');if(!title){showToast('请填写事项名称');return;}const previous={...r};Object.assign(r,{title,date:val('date')||todayStr(),domain:['work','study','life'].includes(val('domain'))?val('domain'):'work',minutes:Math.max(0,Math.min(1440,Number(val('minutes'))||0)),category:val('category'),content:val('content'),next:val('next'),updatedAt:new Date().toISOString()});if(!save()){for(const key of Object.keys(r))if(!Object.prototype.hasOwnProperty.call(previous,key))delete r[key];Object.assign(r,previous);return;}ui.recordModalMode='view';ui.recordFilter='全部';ui.recordSelectedDate=r.date;ui.recordMonth=r.date.slice(0,7);renderApp();showToast('日常记录已更新');return;}if(type==='record'){const r={id:uid('record'),title:val('title'),date:val('date')||todayStr(),domain:['work','study','life'].includes(val('domain'))?val('domain'):'work',minutes:Math.max(0,Math.min(1440,Number(val('minutes'))||0)),category:val('category'),content:val('content'),next:val('next'),createdAt:new Date().toISOString()};if(!r.title)return;state.records.push(r);if(!save()){state.records.pop();return;}ui.recordFilter='全部';ui.recordSelectedDate=r.date;ui.recordMonth=r.date.slice(0,7);ui.recordDraftTitle='';ui.recordDraftDate='';ui.recordDraftDomain='work';ui.modal=null;renderApp();showToast('日常记录已保存');return;}if(type==='resource-edit'){const r=state.resources.find(x=>x.id===form.dataset.id);if(!r){showToast('找不到这条资源');return;}const url=safeUrl(val('url'));if(url==='#'){showToast('请输入以 http:// 或 https:// 开头的有效链接');return;}if(state.resources.some(x=>x.id!==r.id&&safeUrl(x.url)===url)){showToast('另一条收藏已使用这个链接，请合并或更换链接');return;}const title=val('title');if(!title){showToast('请填写资源名称');return;}const previous={...r};Object.assign(r,{title,url,category:val('category')||'自定义',tag:val('tag')||'MY RESOURCE',desc:val('desc'),updatedAt:new Date().toISOString()});if(!save()){for(const key of Object.keys(r))if(!Object.prototype.hasOwnProperty.call(previous,key))delete r[key];Object.assign(r,previous);return;}ui.resourceId=r.id;ui.resourceMode='view';ui.modal='resource-detail';ui.resourceFilter='全部';renderApp();showToast('资源已更新');return;}if(type==='resource'){const url=safeUrl(val('url'));if(url==='#'){showToast('请输入以 http:// 或 https:// 开头的有效链接');return;}if(state.resources.some(r=>safeUrl(r.url)===url)){showToast('这个链接已经收藏，请编辑现有资源避免重复');return;}const title=val('title');if(!title){showToast('请填写资源名称');return;}const resource={id:uid('resource'),title:val('title'),url,category:val('category')||'自定义',tag:val('tag')||'MY RESOURCE',desc:val('desc')||'个人收藏资源。',custom:true};state.resources.push(resource);if(!save()){state.resources.pop();return;}ui.modal=null;ui.resourceFilter='全部';renderApp();showToast('资源已收藏');return;}if(type==='note'){const note={id:uid('note'),title:val('title'),category:val('category')||'MY NOTE',content:sanitizeKnowledgeHtml(val('content')),createdAt:new Date().toISOString(),custom:true};state.notes.push(note);if(!save()){state.notes.pop();return;}ui.modal=null;renderApp();showToast('知识卡片已保存');return;}if(type==='settings'){const previousProfileName=state.profileName;state.profileName=val('profileName')||'自己';if(!save()){state.profileName=previousProfileName;return;}renderApp();showToast('偏好已保存');return;}});
document.addEventListener('change',function(e){if((e.target.id==='recovery-import-file'||e.target.id==='import-file')&&e.target.files&&e.target.files[0]){if(e.target.id==='recovery-import-file'&&typeof workspaceRecovery.raw==='string'&&!workspaceRecovery.originalExported){showToast('请先下载原始本地数据，再导入备份。');e.target.value='';return;}const file=e.target.files[0];const isZip=/\.zip$/i.test(file.name)||file.type==='application/zip';(isZip?importFullBackupFile(file):file.text().then(importData)).catch(error=>showToast('无法导入该备份：'+String(error&&error.message||error)));e.target.value='';return;}if(e.target.id==='record-date-jump'&&/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)){ui.recordSelectedDate=e.target.value;ui.recordMonth=e.target.value.slice(0,7);renderApp();return;}if(e.target.id==='record-filter'){ui.recordFilter=e.target.value;renderApp();return;}});
document.addEventListener('keydown',function(e){const editingTarget=e.target&&e.target.closest&&e.target.closest('input,textarea,select,[contenteditable="true"],[data-rich-editor]');if((e.ctrlKey||e.metaKey)&&String(e.key).toLowerCase()==='z'&&!e.shiftKey&&pendingDeleteUndos.length&&!editingTarget&&!ui.modal){e.preventDefault();undoLastDelete();return;}if(e.key==='Escape'&&ui.modal){if(hasPendingRichUpload(document.querySelector('#modal-root')||document)){e.preventDefault();showToast('图片或附件仍在读取/上传，请等待插入完成后再关闭编辑窗口。');return;}ui.modal=null;ui.recordId=null;renderApp();e.preventDefault();return;}if(e.key==='Escape'&&document.getElementById('sidebar')?.classList.contains('open')){setMobileNav(false);e.preventDefault();return;}if(e.key==='Tab'&&ui.modal){const dialog=document.querySelector('#modal-root [role="dialog"]');if(dialog){const items=Array.from(dialog.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')).filter(el=>el.offsetWidth||el.offsetHeight||el.getClientRects().length);if(!items.length){e.preventDefault();dialog.focus();return;}const first=items[0],last=items[items.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();return;}if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();return;}}}if(e.key==='Tab'&&!ui.modal&&document.getElementById('sidebar')?.classList.contains('open')&&window.matchMedia('(max-width: 900px)').matches){const sidebar=document.getElementById('sidebar');const items=Array.from(sidebar.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')).filter(el=>el.offsetWidth||el.offsetHeight||el.getClientRects().length);if(items.length){const first=items[0],last=items[items.length-1];if(e.shiftKey&&(document.activeElement===first||!sidebar.contains(document.activeElement))){e.preventDefault();last.focus();return;}if(!e.shiftKey&&(document.activeElement===last||!sidebar.contains(document.activeElement))){e.preventDefault();first.focus();return;}}}if(e.key!=='Enter'&&e.key!==' ')return;const el=e.target.closest('[role="button"][tabindex="0"][data-action]');if(el&&e.target===el&&!el.matches('button,a,input,textarea,select')){e.preventDefault();el.click();return;}const resourceCard=e.target.closest('.resource-card[data-resource-id]');if(resourceCard&&e.target===resourceCard){e.preventDefault();ui.resourceId=resourceCard.dataset.resourceId;ui.resourceMode='view';ui.modal='resource-detail';renderApp();}});
window.EmbeddedLearningApp={
 getState:()=>JSON.parse(JSON.stringify(state)),
 getPendingUndoMediaReferences:()=>{const refs=new Set(pendingDeleteUndos.flatMap(entry=>Array.isArray(entry.mediaCandidates)?entry.mediaCandidates:[]));pendingDeleteUndos.forEach(entry=>cloudReferencesForLocalMediaIds(entry.localMediaCandidates||[]).forEach(reference=>refs.add(reference)));return Array.from(refs);},
 getActiveEditorStorageMediaReferences:()=>{const refs=new Set();const sync=window.EmbeddedSync;document.querySelectorAll('[data-rich-editor]').forEach(editor=>{collectWorkspaceStorageMediaReferences(editor.innerHTML,refs);if(sync&&typeof sync.getCloudMediaReferenceForLocalId==='function')collectLocalMediaIds(editor.innerHTML).forEach(id=>{const reference=sync.getCloudMediaReferenceForLocalId(id);if(reference)refs.add(reference);});});return Array.from(refs);},
 onStorageUsageChanged:()=>{if(ui.page==='settings')refreshSupabaseUsage(true);},
 isRecoveryMode:()=>workspaceRecovery.active,
 isWorkspaceStaleFromOtherTab:()=>workspaceStore.isStale(),
 applyRemoteState:(incoming)=>{if(workspaceRecovery.active)throw new Error('本机工作区处于恢复保护模式，已拒绝云端覆盖。请先恢复本地数据。');if(!isPlainObject(incoming))throw new Error('云端数据结构不符合预期，已拒绝覆盖本机数据。');const normalized=normalizeWorkspaceState(incoming,true);const preservedUi={...ui};const scrollX=window.scrollX,scrollY=window.scrollY;const active=document.activeElement;const editing=Boolean(document.querySelector('#modal-root form')||(active&&(active.closest('form')||active.matches('input,textarea,select,[contenteditable="true"]')||active.closest('[data-rich-editor]'))));if(!persistWorkspaceSerialized(JSON.stringify(normalized)))throw new Error('当前标签页工作区已被另一标签页更新；为避免覆盖，拒绝应用云端版本。请刷新后重新检查同步状态。');clearPendingDeleteUndo();state=normalized;ui=preservedUi;if(!editing){renderApp();requestAnimationFrame(()=>window.scrollTo({left:scrollX,top:scrollY,behavior:'auto'}));}return true;},
 notify:showToast,
 onSyncStatusChanged:(syncStatus)=>{if(syncStatus&&syncStatus.user)resolveRichStorageReferences(document);else clearResolvedRichStorageReferences();const line=document.querySelector('.cloud-sync-card .sync-status-panel strong');if(line)line.textContent=syncStatus.message||'同步状态已更新';const dot=document.querySelector('.cloud-sync-card .sync-status-dot');if(dot){dot.classList.toggle('is-online',syncStatus.mode==='linked');dot.classList.toggle('is-conflict',syncStatus.mode==='conflict');}const errorLine=document.querySelector('.cloud-sync-card .sync-status-panel .sync-error-text');if(errorLine&&syncStatus.error)errorLine.textContent=syncStatus.error;if(syncStatus.mode==='password-recovery'&&ui.page!=='settings'){ui.page='settings';renderApp();return;}const active=document.activeElement;const editing=active&&active.matches&&active.matches('input,textarea,select');if(ui.page==='settings'&&!editing)renderApp();}
};
document.addEventListener('visibilitychange',function(){if(!document.hidden&&pendingDeleteUndos.length)updateUndoToastProgress();});
let richEditorController = null;
const viewRenderers = createViewRenderers({
 getState:()=>state,
 getUi:()=>ui,
 getWorkspaceRecovery:()=>workspaceRecovery,
 getKnowledgeDetailWidth:()=>knowledgeDetailWidth,
 KNOWLEDGE_DETAIL_WIDTH_MAX,
 KNOWLEDGE_DETAIL_WIDTH_MIN,
 SVG,
 displayDate,
 esc,
 icon,
 navigate,
 rememberRichEditorSelection:(...args)=>richEditorController.rememberRichEditorSelection(...args),
 restoreRichEditorSelection:(...args)=>richEditorController.restoreRichEditorSelection(...args),
 safeUrl,
 save,
 showToast,
 stampDate,
 todayStr,
 updateRichEditorHidden:(...args)=>richEditorController.updateRichEditorHidden(...args)
});
richEditorController = createRichEditorController({
 sanitizeKnowledgeHtml:value=>viewRenderers.sanitizeKnowledgeHtml(value)
});
const {
 pageMeta,pageHead,progressLine,button,finishModalClose,setMobileNav,normalizeModalChrome,
 renderWorkspaceRecovery,renderApp,renderDashboard,recordCategoryClass,
 recordCalendarCell,renderRecordDayItem,renderRecords,isRichKnowledgeHtml,sanitizeKnowledgeHtml,
 knowledgeEditorHtml,richHtmlPlainText,replaceSelectionWithHtml,
 replaceSelectionWithBlockHtml,closeMediaLightbox,openMediaLightbox,richAttachmentMime,
 normalizeRichDataUrlMime,richAttachmentHtml,setRichUploadProgress,hasPendingRichUpload,
 finishRichUploadProgress,insertRichMediaFile,renderRichNoteEditor,renderKnowledgeBody,
 knowledgeExcerpt,knowledgeCategoryName,renderKnowledgeNoteCard,renderKnowledge,usageFormatBytes,
 usageMeter,renderUsageMonitor,renderStorageCleanupPanel,updateStorageCleanupDom,scanStorageForCleanup,
 cleanupStorageNow,updateUsageMonitorDom,refreshSupabaseUsage,startUsageMonitor,stopUsageMonitor,
 renderSettings,renderSearch,renderRecordModal,renderKnowledgeDetailModal,renderResourceDetailModal,renderModal
} = viewRenderers;
const {
 richEditorFromNode,richSelectionNode,richClosestNode,richComputed,richCommandState,
 richNormalizeColor,richReadCommandValue,richReadBlock,richFontSizeBasePixels,
 richFontSizeOptionFromPixels,richActiveSelectionRange,richReadFontSize,
 richFontFamilyOptionFromValue,richReadFontName,richReadColor,richSetSelectState,
 syncRichEditorToolbar,rememberRichEditorSelection,restoreRichEditorSelection,
 updateRichEditorHidden,syncRichEditorSoon,resolveRichLocalMediaReferences,
 resolveRichStorageReferences,clearResolvedRichStorageReferences
} = richEditorController;
richEditorController.bindRichEditorEvents({
 replaceSelectionWithHtml,
 replaceSelectionWithBlockHtml,
 escapeHtml:esc,
 showToast,
 openMediaLightbox,
 closeMediaLightbox,
 insertRichMediaFile
});

async function initializeLocalMediaMigration(){
 if(workspaceRecovery.active||!window.MediaService||typeof window.MediaService.migrateInlineDataUrls!=='function')return;
 try{
  const result=await window.MediaService.migrateInlineDataUrls(state);
  if(!result.changed)return;
  const migrated=normalizeWorkspaceState(result.state,true);
  const serialized=JSON.stringify(migrated);
  // IndexedDB commit completes before the workspace switches to stable references.
  // A localStorage failure leaves the old Base64 workspace untouched and usable.
  if(!persistWorkspaceSerialized(serialized))throw new Error('迁移期间检测到另一个标签页更新了工作区；原始 Base64 数据保持不变。');
  state=migrated;
  console.info('[WorkLifeHub] Migrated legacy inline media to IndexedDB.',{count:result.migratedCount,bytes:result.bytes});
  setTimeout(()=>showToast(`已将 ${result.migratedCount} 个旧媒体文件迁移到本机媒体库。`),0);
 }catch(error){
  console.error('[WorkLifeHub] Legacy media migration was deferred; original workspace data was preserved.',error);
  setTimeout(()=>showToast('旧版图片/附件尚未迁移；原始内容仍保留。请检查浏览器存储权限后重试，并先导出 JSON 备份。'),0);
 }
}
const localMediaStartup=document.getElementById('main');
if(localMediaStartup&&!workspaceRecovery.active)localMediaStartup.innerHTML='<section class="panel" style="padding:28px;text-align:center"><strong>正在检查本地媒体与工作区数据…</strong><p style="color:var(--muted);font-size:13px">不会删除原始数据，请保持页面打开。</p></section>';
const localMediaReady=initializeLocalMediaMigration();
// Cloud sync waits for this promise so legacy Base64 data is committed to IndexedDB
// before any remote upload or cloud restore can run.
window.EmbeddedLearningApp.whenReady=localMediaReady;
localMediaReady.then(()=>{
 renderApp();
 resolveRichLocalMediaReferences(document);
 if(!workspaceRecovery.active&&restorePendingDeleteUndo())renderUndoToasts();
});
