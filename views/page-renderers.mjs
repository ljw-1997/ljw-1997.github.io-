/*
 * Page and modal rendering boundary for WorkLife Hub.
 * Templates stay synchronous; mutable workspace/UI state is supplied through live accessors.
 */
export function createViewRenderers(context) {
  if (!context || typeof context.getState !== 'function' || typeof context.getUi !== 'function') {
    throw new TypeError('createViewRenderers requires getState() and getUi() accessors.');
  }
  const liveProxy = getter => new Proxy(Object.create(null), {
    get(_target, key) { const value = getter(); return Reflect.get(value, key, value); },
    set(_target, key, next) { const value = getter(); return Reflect.set(value, key, next, value); },
    has(_target, key) { return Reflect.has(getter(), key); },
    ownKeys() { return Reflect.ownKeys(getter()); },
    getOwnPropertyDescriptor(_target, key) {
      const descriptor = Object.getOwnPropertyDescriptor(getter(), key);
      return descriptor ? { ...descriptor, configurable: true } : undefined;
    },
    defineProperty(_target, key, descriptor) { return Reflect.defineProperty(getter(), key, descriptor); },
    deleteProperty(_target, key) { return Reflect.deleteProperty(getter(), key); }
  });
  const state = liveProxy(context.getState);
  const ui = liveProxy(context.getUi);
  const workspaceRecovery = liveProxy(context.getWorkspaceRecovery);
  const getKnowledgeDetailWidth = context.getKnowledgeDetailWidth;
  if (typeof getKnowledgeDetailWidth !== 'function') throw new TypeError('getKnowledgeDetailWidth() is required.');
  const { KNOWLEDGE_DETAIL_WIDTH_MAX, KNOWLEDGE_DETAIL_WIDTH_MIN, SVG, displayDate, esc, icon, navigate, rememberRichEditorSelection, restoreRichEditorSelection, safeUrl, save, showToast, stampDate, todayStr, updateRichEditorHidden } = context;
function pageMeta(){return ({dashboard:['个人总览','统筹工作、学习与生活，明确重点，记录投入，持续积累。'],records:['日常记录','把工作进展、学习积累和生活事项放在同一条时间线上。'],resources:['资源收藏','集中管理工作、学习与生活中常用的链接、文档和工具。'],knowledge:['我的知识库','沉淀经验、想法、方法、复盘和可复用内容。'],settings:['偏好与数据','管理个人工作台、备份恢复和可选的跨设备同步。'],search:['搜索结果','查找日常记录、知识卡片和收藏资源。']})[ui.page]||['个人总览',''];}
function pageHead(title,desc,action=''){return `<div class="page-head"><div><div class="eyebrow">PERSONAL WORKSPACE / ${esc(ui.page.toUpperCase())}</div><h1>${title}</h1><p>${desc}</p></div>${action?`<div class="head-actions">${action}</div>`:''}</div>`}
function progressLine(pct){return `<div class="progress-line"><span style="width:${Math.max(0,Math.min(100,pct))}%"></span></div>`}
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
 return `<section class="workspace-recovery" role="alert" aria-labelledby="workspace-recovery-title"><div class="workspace-recovery-mark">DATA RECOVERY MODE</div><h1 id="workspace-recovery-title">本地工作区无法安全读取</h1><p>检测到当前浏览器中的工作区数据无法通过完整性校验。为避免把临时空白数据写回并覆盖原始内容，应用已进入只读恢复模式，普通编辑和云同步均已暂停。</p><div class="workspace-recovery-reason"><strong>检测信息</strong><span>${esc(workspaceRecovery.reason||'无法读取本地工作区。')}</span></div><div class="workspace-recovery-actions"><button class="btn primary" type="button" data-action="recovery-export-original" ${hasRaw?'':'disabled'}>${icon('download',15)} 下载原始本地数据</button><label class="btn recovery-import-label" for="recovery-import-file">${icon('upload',15)} 导入 JSON 或完整 ZIP 备份<input id="recovery-import-file" type="file" accept="application/json,.json,application/zip,.zip" /></label><button class="btn danger" type="button" data-action="recovery-reset" ${resetDisabled?'disabled':''}>放弃损坏数据并初始化空工作区</button></div><p class="workspace-recovery-help">建议先下载原始数据文件，再尝试导入最近一次备份。重置会用初始工作区覆盖当前浏览器中的损坏数据；如果没有可用备份，请先保留下载的原始文件。</p></section>`;
}
function renderApp(){
 if(workspaceRecovery.active){
  const main=document.getElementById('main');
  if(main)main.innerHTML=renderWorkspaceRecovery();
  const title=document.getElementById('breadcrumb-title');if(title)title.textContent='数据恢复';
  const date=document.getElementById('top-date');if(date)date.textContent='本地数据保护';
  const avatar=document.getElementById('avatar-initial');if(avatar)avatar.textContent='!';
  const modalRoot=document.getElementById('modal-root');
  if(modalCloseTimer){clearTimeout(modalCloseTimer);modalCloseTimer=null;}
  modalClosing=false;modalReturnFocus=null;
  if(modalRoot){modalRoot.innerHTML='';modalRoot.classList.remove('is-closing');}
  document.body.classList.remove('modal-open');
  stopUsageMonitor();
  return;
 }
 if(ui.page==='plans')ui.page='dashboard';
 const main=document.getElementById('main');
 const pageChanged=lastRenderedPage!==ui.page;
 lastRenderedPage=ui.page;
 if(pageEnterTimer){clearTimeout(pageEnterTimer);pageEnterTimer=null;}
 if(main){
  main.classList.remove('is-page-entering');
  if(pageChanged)main.classList.add('is-page-entering');
 }
 const [title]=pageMeta();document.getElementById('breadcrumb-title').textContent=title;document.getElementById('top-date').textContent=new Intl.DateTimeFormat('zh-CN',{month:'long',day:'numeric',weekday:'short'}).format(new Date());document.getElementById('avatar-initial').textContent=(state.profileName||'我').trim().slice(0,1);const recordCount=document.getElementById('record-count');if(recordCount)recordCount.textContent=state.records.length;const navPage=ui.page==='search'?'':ui.page;document.querySelectorAll('.nav-item[data-page]').forEach(b=>b.classList.toggle('active',b.dataset.page===navPage));const renderer=({dashboard:renderDashboard,records:renderRecords,resources:renderResources,knowledge:renderKnowledge,settings:renderSettings,search:renderSearch})[ui.page]||renderDashboard;main.innerHTML=renderer();
 if(pageChanged){
  pageEnterTimer=setTimeout(()=>{
   if(main&&main.classList.contains('is-page-entering'))main.classList.remove('is-page-entering');
   pageEnterTimer=null;
  },430);
 }
 if(ui.page==='settings')startUsageMonitor();else stopUsageMonitor();
 const modalRoot=document.getElementById('modal-root');
 const hadModal=Boolean(modalRoot.querySelector('[role="dialog"]'));
 if(ui.modal){
  if(modalCloseTimer){clearTimeout(modalCloseTimer);modalCloseTimer=null;}
  modalClosing=false;modalRoot.classList.remove('is-closing');
  if(!hadModal)modalReturnFocus=document.activeElement;
  modalRoot.innerHTML=renderModal();normalizeModalChrome(modalRoot);
  const dialog=modalRoot.querySelector('[role="dialog"]');
  if(dialog){document.body.classList.add('modal-open');dialog.setAttribute('tabindex','-1');const target=dialog.querySelector('input:not([type="hidden"]):not([data-avoid-modal-autofocus]),textarea,select,[contenteditable="true"]')||dialog.querySelector('button:not([disabled])')||dialog;requestAnimationFrame(()=>{if(dialog.isConnected&&!modalClosing)target.focus({preventScroll:true});});}
  else{document.body.classList.remove('modal-open');}
 }else if(hadModal){
  if(!modalClosing){
   modalClosing=true;modalRoot.classList.add('is-closing');
   const backdrop=modalRoot.querySelector('.modal-backdrop'),dialog=modalRoot.querySelector('[role="dialog"]');
   backdrop?.classList.add('is-closing');
   if(dialog){dialog.classList.add('is-closing');dialog.setAttribute('aria-hidden','true');if('inert' in dialog)dialog.inert=true;}
   const reducedMotion=Boolean(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches);
   const closeDelay=reducedMotion?0:190;
   if(closeDelay===0)finishModalClose(modalRoot);else modalCloseTimer=setTimeout(()=>finishModalClose(modalRoot),closeDelay);
  }
  document.body.classList.add('modal-open');
 }else{
  if(modalCloseTimer){clearTimeout(modalCloseTimer);modalCloseTimer=null;}
  modalClosing=false;modalRoot.classList.remove('is-closing');modalRoot.innerHTML='';document.body.classList.remove('modal-open');
 }
 setMobileNav(false,false);
}
function renderDashboard(){
 const records=[...state.records].sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.createdAt||'').localeCompare(a.createdAt||''));
 const todayRecords=records.filter(r=>r.date===todayStr());
 const now=new Date();const monday=new Date(now);monday.setHours(0,0,0,0);monday.setDate(monday.getDate()-(monday.getDay()+6)%7);
 const weekKey=`${monday.getFullYear()}-${String(monday.getMonth()+1).padStart(2,'0')}-${String(monday.getDate()).padStart(2,'0')}`;
 const weekMinutes=records.filter(r=>(r.date||'')>=weekKey).reduce((sum,r)=>sum+(Number(r.minutes)||0),0);
 const totalMinutes=records.reduce((sum,r)=>sum+(Number(r.minutes)||0),0);
 const hours=totalMinutes/60;const weekHours=weekMinutes/60;
 const domains=[['work','工作','briefcase','把项目、任务与协作向前推进。'],['study','学习','book','积累知识、练习技能与复盘总结。'],['life','生活','heart','照顾日常、兴趣、家庭与个人事务。']];
 const domainCards=domains.map(([key,label,ico,desc])=>{
  const items=records.filter(r=>r.domain===key);const minutes=items.reduce((sum,r)=>sum+(Number(r.minutes)||0),0);const latest=items[0];
  return `<article class="domain-card domain-${key}"><div class="domain-card-head"><span class="domain-icon">${icon(ico,19)}</span><span class="domain-count">${items.length} 条记录</span></div><h3>${label}</h3><p>${desc}</p><div class="domain-card-foot"><span>${(minutes/60).toFixed(minutes%60===0?0:1)} 小时投入</span><span>${latest?`最近：${esc(latest.title)}`:'还没有记录'}</span></div><button class="btn small soft" data-action="open-modal" data-modal="record-create" data-domain="${key}">＋ 记录${label}</button></article>`;
 }).join('');
 const recent=records.slice(0,4);const notes=[...state.notes].sort((a,b)=>(b.updatedAt||b.createdAt||'').localeCompare(a.updatedAt||a.createdAt||'')).slice(0,3);const resources=[...state.resources].sort((a,b)=>(b.updatedAt||b.createdAt||'').localeCompare(a.updatedAt||a.createdAt||'')).slice(0,3);
 const todayLabel=displayDate(todayStr(),{month:'long',day:'numeric',weekday:'long'});
 const recentRecords=recent.length?recent.map(r=>{
  const domain=['work','study','life'].includes(r.domain)?r.domain:'study';
  const domainLabel=({work:'工作',study:'学习',life:'生活'})[domain];
  const date=stampDate(r.date);
  const excerpt=knowledgeExcerpt(r.content||r.next||'点击查看这条记录的详情。',76);
  return `<button class="dashboard-record-card domain-${domain}" type="button" data-action="view-record" data-id="${esc(r.id)}" aria-label="查看日常记录：${esc(r.title||'未命名记录')}">
   <span class="dashboard-record-head"><span class="dashboard-record-domain"><i></i>${domainLabel}</span><span class="dashboard-record-date">${esc(displayDate(r.date,{month:'short',day:'numeric'}))}</span></span>
   <strong class="dashboard-record-title">${esc(r.title||'未命名记录')}</strong>
   <span class="dashboard-record-excerpt">${esc(excerpt)}</span>
   <span class="dashboard-record-foot"><span class="dashboard-record-calendar">${esc(date.month)}<b>${esc(date.day)}</b></span><span class="dashboard-record-duration">${icon('clock',13)} ${Number(r.minutes)||0} 分钟投入</span><span class="dashboard-record-arrow">${icon('arrow',14)}</span></span>
  </button>`;
 }).join(''):`<div class="empty dashboard-record-empty"><strong>从一条日常记录开始</strong>记录今天推进了什么、学到了什么，或完成了什么生活事项。<div style="margin-top:12px">${button('新增记录','open-modal','soft','data-modal="record-create"')}</div></div>`;
 const knowledgeItems=notes.length?notes.map(n=>`<button class="recent-note-row" data-action="open-note" data-id="${esc(n.id)}"><span class="recent-note-icon">${icon('library',17)}</span><span><strong>${esc(n.title)}</strong><small>${esc(knowledgeExcerpt(n.content,76))}</small></span>${icon('chevron',15)}</button>`).join(''):`<div class="empty"><strong>把重要经验留在这里</strong>创建知识卡片，保存经验、复盘、方法或灵感。<div style="margin-top:12px">${button('新建知识卡片','open-modal','soft','data-modal="note"')}</div></div>`;
 const resourceItems=resources.length?resources.map(r=>`<button class="recent-note-row" data-action="view-resource" data-id="${esc(r.id)}"><span class="recent-note-icon">${icon('link',17)}</span><span><strong>${esc(r.title)}</strong><small>${esc(r.category||'未分类')} · ${esc(r.desc||r.url||'')}</small></span>${icon('chevron',15)}</button>`).join(''):`<div class="empty">收藏常用文档、网站和工具，减少重复查找。<div style="margin-top:12px">${button('添加资源','open-modal','soft','data-modal="resource"')}</div></div>`;
 return `${pageHead(`${getGreeting()}，${esc(state.profileName||'自己')}。`,'工作要推进，学习要积累，生活也要留有空间。把每天的投入与成果沉淀下来。',button('记下一件事','open-modal','primary','data-modal="record-create"'))}
 <section class="personal-hero"><div class="personal-hero-copy"><span class="eyebrow">WORK · LEARN · LIVE</span><h2>把重要的事，安排到生活里。</h2><p>把工作、学习与生活放在同一个工作台：整理目标、追踪投入、积累经验，也为生活留出位置。</p><div class="personal-hero-actions">${button('记录今天','open-modal','primary','data-modal="record-create"')}${button('整理一张知识卡片','open-modal','soft','data-modal="note"')}</div></div><div class="personal-hero-mark">${icon('compass',46)}</div></section>
 <div class="grid stats personal-stats"><div class="stat-card"><div class="stat-head"><span>累计投入</span><span class="stat-icon">${icon('clock')}</span></div><div class="stat-value">${hours.toFixed(hours%1===0?0:1)}<span style="font-size:13px;font-weight:600"> 小时</span></div><div class="stat-foot">按日常记录的投入时长统计</div></div><div class="stat-card"><div class="stat-head"><span>本周投入</span><span class="stat-icon">${icon('calendar')}</span></div><div class="stat-value">${weekHours.toFixed(weekHours%1===0?0:1)}<span style="font-size:13px;font-weight:600"> 小时</span></div><div class="stat-foot">从 ${displayDate(weekKey)} 起</div></div><div class="stat-card"><div class="stat-head"><span>今日记录</span><span class="stat-icon">${icon('note')}</span></div><div class="stat-value">${todayRecords.length}</div><div class="stat-foot">${todayLabel}</div></div><div class="stat-card"><div class="stat-head"><span>知识与资源</span><span class="stat-icon">${icon('library')}</span></div><div class="stat-value">${state.notes.length+state.resources.length}</div><div class="stat-foot">${state.notes.length} 张卡片 · ${state.resources.length} 项收藏</div></div></div>
 <section class="domain-section"><div class="section-heading"><div><h2>三个生活领域</h2><p>每条记录都可以归入工作、学习或生活，统计彼此分开，时间线保持统一。</p></div><span class="pill">${records.length} 条总记录</span></div><div class="domain-grid">${domainCards}</div></section>
 <div class="grid dashboard-grid"><div><section class="panel"><div class="panel-head"><div><div class="panel-title">最近的日常记录</div><div class="panel-sub">看到近期的投入、行动与变化</div></div><button class="text-link" data-action="navigate" data-page="records">查看全部 ${icon('arrow',13)}</button></div><div class="activity-list">${recentRecords}</div></section><section class="panel section-spacer"><div class="panel-head"><div><div class="panel-title">最近收藏的资源</div><div class="panel-sub">把值得重复使用的信息放在手边</div></div><button class="text-link" data-action="navigate" data-page="resources">全部资源 ${icon('arrow',13)}</button></div>${resourceItems}</section></div><div><section class="panel"><div class="panel-head"><div><div class="panel-title">最近整理的知识</div><div class="panel-sub">经验、方法、思考与复盘</div></div><button class="text-link" data-action="navigate" data-page="knowledge">我的知识库 ${icon('arrow',13)}</button></div>${knowledgeItems}</section><section class="panel section-spacer today-prompt"><div class="panel-title">今天，给自己留一点空间</div><p>${todayLabel}。不必把每件事都做完，写下一件值得推进或值得记住的事即可。</p>${button('写下一条日常记录','open-modal','soft','data-modal="record-create"')}</section></div></div>`;
}
function recordCategoryClass(record){return `cat-${['work','study','life'].includes(record?.domain)?record.domain:'study'}`;}
function recordCalendarCell(dateKey,day,records,selectedDate){const dayRecords=records.filter(r=>(r.date||'')===dateKey);const blocks=dayRecords.slice(0,3).map(r=>`<button type="button" class="calendar-event ${recordCategoryClass(r)}" data-action="view-record" data-id="${esc(r.id)}" title="查看：${esc(r.title)}" aria-label="查看记录：${esc(r.title)}"><span class="calendar-event-dot"></span><span class="calendar-event-label">${esc(r.title)}</span></button>`).join('');const more=dayRecords.length>3?`<button class="calendar-more" data-action="select-record-date" data-date="${esc(dateKey)}">+${dayRecords.length-3} 条</button>`:'';return `<div class="calendar-cell ${dateKey===selectedDate?'selected':''} ${dayRecords.length?'has-records':''}"><button class="calendar-day-button" data-action="select-record-date" data-date="${esc(dateKey)}" aria-label="查看 ${esc(dateKey)} 的记录"><span class="calendar-day-number">${day}</span>${dayRecords.length?`<span class="calendar-day-count">${dayRecords.length} 条</span>`:''}</button><div class="calendar-events">${blocks}${more}</div></div>`;}
function renderRecordDayItem(r){const domainLabel=({work:'工作',study:'学习',life:'生活'})[r.domain]||'学习';return `<article class="record-day-item"><button type="button" class="record-day-open" data-action="view-record" data-id="${esc(r.id)}"><span class="record-day-color ${recordCategoryClass(r)}"></span><span class="record-day-copy"><strong>${esc(r.title||'未命名记录')}</strong><small>${domainLabel}${r.category?` · ${esc(r.category)}`:''} · ${Number(r.minutes)||0} 分钟</small>${r.content?`<span>${esc(knowledgeExcerpt(r.content,120))}</span>`:''}</span><span class="record-day-arrow">${icon('arrow',14)}</span></button><button class="icon-btn" data-action="delete-item" data-type="record" data-id="${esc(r.id)}" aria-label="删除记录：${esc(r.title)}">${icon('trash',14)}</button></article>`;}
function renderRecords(){
 const records=[...state.records].sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.createdAt||'').localeCompare(a.createdAt||''));
 const domainLabels={work:'工作',study:'学习',life:'生活'};
 const selected=ui.recordFilter==='全部'?records:records.filter(r=>r.domain===({工作:'work',学习:'study',生活:'life'})[ui.recordFilter]);
 const total=selected.reduce((n,r)=>n+Number(r.minutes||0),0);
 const monthKey=/^\d{4}-\d{2}$/.test(ui.recordMonth||'')?ui.recordMonth:todayStr().slice(0,7);
 const selectedDate=/^\d{4}-\d{2}-\d{2}$/.test(ui.recordSelectedDate||'')?ui.recordSelectedDate:todayStr();
 const [year,month]=monthKey.split('-').map(Number);const firstOffset=(new Date(year,month-1,1).getDay()+6)%7;const dayCount=new Date(year,month,0).getDate();const rows=Math.ceil((firstOffset+dayCount)/7);let cells='';
 for(let i=0;i<rows*7;i++){const day=i-firstOffset+1;if(day<1||day>dayCount){cells+='<div class="calendar-cell blank" aria-hidden="true"></div>';continue;}const dateKey=`${monthKey}-${String(day).padStart(2,'0')}`;cells+=recordCalendarCell(dateKey,day,selected,selectedDate);}
 const selectedDateRecords=selected.filter(r=>(r.date||'')===selectedDate).sort((a,b)=>(b.createdAt||'').localeCompare(a.createdAt||''));
 const dayTotal=selectedDateRecords.reduce((n,r)=>n+Number(r.minutes||0),0);const monthRecords=selected.filter(r=>(r.date||'').slice(0,7)===monthKey);const monthMinutes=monthRecords.reduce((n,r)=>n+Number(r.minutes||0),0);
 const monthDisplay=new Intl.DateTimeFormat('zh-CN',{year:'numeric',month:'long'}).format(new Date(year,month-1,1));const dateDisplay=displayDate(selectedDate,{year:'numeric',month:'long',day:'numeric',weekday:'long'});
 const filters=['全部','工作','学习','生活'];
 const totalHours=(total/60).toFixed(total%60===0?0:1),monthHours=(monthMinutes/60).toFixed(monthMinutes%60===0?0:1);
 return `${pageHead('日常记录','记录工作推进、学习积累与生活事项。按领域筛选，也可以用月历回看每天的投入。',button('＋ 新增记录','open-modal','primary','data-modal="record-create"'))}
 <div class="record-overview-stats"><div class="record-overview-stat"><span>累计记录</span><strong>${records.length}</strong><small>工作、学习与生活</small></div><div class="record-overview-stat"><span>当前筛选投入</span><strong>${totalHours}<em>h</em></strong><small>匹配记录时长合计</small></div><div class="record-overview-stat"><span>${monthDisplay}</span><strong>${monthRecords.length}</strong><small>本月投入 · ${monthHours} 小时</small></div></div>
 <section class="record-calendar-panel panel"><div class="record-calendar-head"><div><span class="eyebrow">DAILY LOG</span><h3>日常日历</h3><p>用时间回看三个生活领域的行动和投入。</p></div><div class="calendar-month-control"><button class="icon-btn calendar-nav" data-action="record-month-prev" aria-label="上一个月">‹</button><strong>${monthDisplay}</strong><button class="icon-btn calendar-nav" data-action="record-month-next" aria-label="下一个月">›</button></div></div>
 <div class="record-calendar-toolbar"><div class="calendar-legend"><span><i class="cat-work"></i>工作</span><span><i class="cat-study"></i>学习</span><span><i class="cat-life"></i>生活</span></div><label class="calendar-filter-label">选择日期 <input type="date" id="record-date-jump" aria-label="选择年月日" value="${esc(selectedDate)}" /></label><label class="calendar-filter-label">领域筛选 <select id="record-filter" aria-label="筛选记录领域">${filters.map(c=>`<option ${ui.recordFilter===c?'selected':''}>${c}</option>`).join('')}</select></label></div>
 <div class="record-calendar-grid"><div class="calendar-weekday">一</div><div class="calendar-weekday">二</div><div class="calendar-weekday">三</div><div class="calendar-weekday">四</div><div class="calendar-weekday">五</div><div class="calendar-weekday weekend">六</div><div class="calendar-weekday weekend">日</div>${cells}</div><div class="calendar-hint">点击日期查看当日记录；每个色块代表一件已记录的事，最多显示 3 条。</div></section>
 <section class="record-day-panel panel"><div class="record-day-heading"><div><span class="eyebrow">SELECTED DAY</span><h3>${esc(dateDisplay)}</h3><p>${selectedDateRecords.length?`共 ${selectedDateRecords.length} 条记录 · ${(dayTotal/60).toFixed(dayTotal%60===0?0:1)} 小时投入`:'这一天还没有匹配的记录'}</p></div><button class="btn" data-action="open-modal" data-modal="record-create" data-date="${esc(selectedDate)}">${icon('plus',14)} 记下一件事</button></div><div class="record-day-list">${selectedDateRecords.map(renderRecordDayItem).join('')||`<div class="record-day-empty"><div class="empty-calendar-mark">${icon('calendar',22)}</div><strong>${records.length?'这一天还没有记录':'从一件小事开始'}</strong><p>${records.length?'选择日历中有标记的日期，或为这一天新增记录。':'记录推进过的工作、学到的内容，或完成的生活事项。'}</p><button class="btn soft" data-action="open-modal" data-modal="record-create" data-date="${esc(selectedDate)}">＋ 新增记录</button></div>`}</div></section>`;
}
function renderResources(){const cats=['全部',...new Set([...state.resources.map(r=>r.category).filter(Boolean),'工作','学习','生活','工具与调试','自定义'])];const resources=ui.resourceFilter==='全部'?state.resources:state.resources.filter(r=>r.category===ui.resourceFilter);return `${pageHead('资源收藏','收藏并整理工作、学习与生活中常用的文档、网站和工具。每条资源都可以查看、编辑并持续维护。',button('＋ 添加资源','open-modal','primary','data-modal="resource"'))}<div class="filter-row">${cats.map(c=>`<button class="filter-chip ${ui.resourceFilter===c?'active':''}" data-action="resource-filter" data-filter="${c}">${c}</button>`).join('')}</div><div class="resource-grid">${resources.map(r=>`<article class="resource-card resource-card-interactive" data-resource-id="${esc(r.id)}" tabindex="0" aria-label="查看资源：${esc(r.title)}"><div class="resource-type"><div class="resource-icon">${icon(r.category==='工具与调试'?'terminal':r.category==='学习'?'book':'file',19)}</div><span class="pill">${esc(r.category)}</span></div><h3>${esc(r.title)}</h3><p>${esc(r.desc||'个人收藏资源。')}</p><div class="resource-foot"><span>${esc(r.tag||'MY RESOURCE')}</span><div class="resource-card-actions"><button class="btn small" data-action="view-resource" data-id="${esc(r.id)}">查看详情 ${icon('arrow',12)}</button><button class="icon-btn" data-action="edit-resource" data-id="${esc(r.id)}" aria-label="编辑资源：${esc(r.title)}">${icon('note',13)}</button><a href="${esc(safeUrl(r.url))}" target="_blank" rel="noopener noreferrer" aria-label="在新窗口打开 ${esc(r.title)}">${icon('external',13)}</a></div></div></article>`).join('')||`<div class="empty" style="grid-column:1/-1"><strong>这里还没有资源</strong>添加文档链接、教程或你常用的工具。</div>`}</div><div class="notice"><strong>使用建议：</strong>把可信的官方资料作为事实依据；将经验文章、工具和个人清单按场景整理，方便反复使用。</div>`}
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
  if(/^indexeddb-media:\/\/(?:[0-9a-f-]{36}|media-[a-z0-9-]+)$/i.test(value))return value;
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
    const stableRef=child.getAttribute('data-storage-ref')||child.getAttribute('data-local-media-ref')||child.getAttribute('src');
    const src=safeMediaUrl(stableRef,'image');if(!src){child.replaceWith(...Array.from(child.childNodes));continue;}attrs.src=src;
    if(src.startsWith('supabase-storage://'))attrs['data-storage-ref']=src;
    if(src.startsWith('indexeddb-media://'))attrs['data-local-media-ref']=src;
    attrs.alt=String(child.getAttribute('alt')||'插入的图片').slice(0,240);const title=child.getAttribute('title');if(title)attrs.title=String(title).slice(0,240);
   }else if(tag==='A'){
    const rawHref=child.getAttribute('data-storage-ref')||child.getAttribute('data-local-media-ref')||child.getAttribute('href')||'';
    const isAttachment=child.classList.contains('rich-attachment')&&child.hasAttribute('download');
    const href=isAttachment?safeMediaUrl(rawHref,'attachment'):safeMediaUrl(rawHref,'link');
    if(!href){child.replaceWith(...Array.from(child.childNodes));continue;}attrs.href=href;
    if(isAttachment&&href.startsWith('supabase-storage://'))attrs['data-storage-ref']=href;
    if(isAttachment&&href.startsWith('indexeddb-media://'))attrs['data-local-media-ref']=href;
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
function renderKnowledgePlainTextContent(source){
 const lines=String(source||'').replace(/\r/g,'').split('\n');let html='',paragraph=[],listType='';
 const flushParagraph=()=>{if(paragraph.length){html+=`<p>${paragraph.map(line=>esc(line).replace(/`([^`]+)`/g,'<code>$1</code>')).join('<br>')}</p>`;paragraph=[];}};
 const closeList=()=>{if(listType){html+=`</${listType}>`;listType='';}};
 for(let i=0;i<lines.length;i++){const line=lines[i];if(/^```/.test(line)){flushParagraph();closeList();const code=[];i++;while(i<lines.length&&!/^```/.test(lines[i]))code.push(lines[i++]);html+=`<pre><code>${esc(code.join('\n'))}</code></pre>`;continue;}
  const heading=line.match(/^(#{1,4})\s+(.+)$/);if(heading){flushParagraph();closeList();const level=Math.min(4,heading[1].length);html+=`<h${level}>${esc(heading[2])}</h${level}>`;continue;}
  const bullet=line.match(/^\s*[-*•]\s+(.+)$/);const numbered=line.match(/^\s*\d+[.)、]\s+(.+)$/);
  if(bullet||numbered){flushParagraph();const type=bullet?'ul':'ol';if(listType!==type){closeList();html+=`<${type}>`;listType=type;}html+=`<li>${esc((bullet||numbered)[1])}</li>`;continue;}
  const quote=line.match(/^>\s?(.*)$/);if(quote){flushParagraph();closeList();html+=`<blockquote><p>${esc(quote[1])}</p></blockquote>`;continue;}
  if(!line.trim()){flushParagraph();closeList();continue;}closeList();paragraph.push(line);
 }
 flushParagraph();closeList();return `<div class="knowledge-plain-body">${html}</div>`;
}
function knowledgeEditorHtml(content){const source=String(content||'');if(!source.trim())return '';if(isRichKnowledgeHtml(source))return sanitizeKnowledgeHtml(source);const rendered=renderKnowledgePlainTextContent(source);return rendered.replace(/^<div class="knowledge-plain-body">/,'').replace(/<\/div>$/,'');}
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
function normalizeRichDataUrlMime(dataUrl,mime){
 return String(dataUrl||'').replace(/^data:[^;,]+;base64,/i,`data:${mime};base64,`);
}
function richAttachmentHtml(dataUrl,file){const mime=String(file?.type||'application/octet-stream').replace(/[^a-zA-Z0-9!#$&^_.+\/-]/g,'')||'application/octet-stream';const safeName=String(file?.name||'附件').replace(/[\\/:*?"<>|]/g,'_').slice(0,180)||'附件';return `<a class="rich-attachment" href="${esc(dataUrl)}" download="${esc(safeName)}" title="下载附件：${esc(safeName)}" contenteditable="false">${icon('paperclip',13)} <strong>${esc(safeName)}</strong><span>下载</span></a>`;}
function setRichUploadProgress(wrap,phase,percent,fileName,detail){
 const panel=wrap?.querySelector('[data-rich-upload-status]');if(!panel)return;
 if(wrap._richUploadHideTimer){clearTimeout(wrap._richUploadHideTimer);wrap._richUploadHideTimer=null;}
 panel.hidden=false;panel.dataset.state=phase;
 const message=panel.querySelector('[data-rich-upload-message]');const file=panel.querySelector('[data-rich-upload-file]');const value=panel.querySelector('[data-rich-upload-percent]');const track=panel.querySelector('[role="progressbar"]');const bar=panel.querySelector('[data-rich-upload-bar]');
 if(message)message.textContent=detail||({uploading:'正在保存到本机媒体库',success:'已完成',error:'保存失败'}[phase]||'处理中');
 if(file)file.textContent=fileName||'';
 const known=Number.isFinite(percent);const shown=known?Math.max(0,Math.min(100,Math.round(percent))):null;
 if(value)value.textContent=known?shown+'%':'…';
 if(bar)bar.style.width=known?shown+'%':'32%';
 if(track){track.setAttribute('aria-valuenow',known?String(shown):'0');track.setAttribute('aria-valuetext',known?shown+'%':(detail||'正在保存到本机媒体库'));}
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
 setRichUploadProgress(wrap,'uploading',null,file.name||'未命名文件','正在保存到本机媒体库');
 const insertReference=(mediaRef,previewUrl,releasePreview)=>{
  const preview=new Image();
  preview.onerror=()=>{if(releasePreview)URL.revokeObjectURL(previewUrl);replaceSelectionWithHtml(editor,richAttachmentHtml(mediaRef,file));rememberRichEditorSelection();finishRichUploadProgress(wrap,'success',file.name||'图片','图片已保存，已作为附件插入');showToast('当前浏览器无法直接预览该图片格式，已将本机媒体库中的文件作为附件插入，可下载后用本地应用打开。');};
  preview.onload=()=>{const naturalW=preview.naturalWidth||480,naturalH=preview.naturalHeight||320;const width=Math.max(100,Math.min(640,naturalW));const height=Math.max(70,Math.round(width*naturalH/naturalW));const safeName=esc(file.name||'插入图片');const html=`<span class="rich-image-frame" contenteditable="false" style="display:inline-block;width:${width}px;height:${height}px;max-width:100%;resize:both;overflow:hidden;vertical-align:middle;box-sizing:border-box"><img src="${esc(mediaRef)}" alt="${safeName}" title="${safeName}" style="width:100%;height:100%;object-fit:contain;display:block;max-width:100%"></span>`;replaceSelectionWithHtml(editor,html);rememberRichEditorSelection();if(releasePreview)URL.revokeObjectURL(previewUrl);finishRichUploadProgress(wrap,'success',file.name||'图片','已保存到本机媒体库并插入正文');showToast('图片已保存到本机 IndexedDB 并插入；可拖动右下角手柄调整尺寸，点击图片放大。');};
  preview.src=previewUrl;
 };
 // All uploads first land in IndexedDB, even when the user is signed in.
 // The sync adapter uploads this stable local reference to Supabase after the
 // workspace save; a cloud failure therefore never loses the local attachment.
 // Local-first mode stores the binary Blob in IndexedDB. The workspace keeps
 // only a stable URI; Supabase sync migrates this reference to private Storage.
 if(!window.MediaService||typeof window.MediaService.put!=='function'){
  finishRichUploadProgress(wrap,'error',file.name||'文件','本地媒体服务未加载');
  showToast('本地媒体服务未加载，附件未插入；请刷新页面后重试。');return;
 }
 window.MediaService.put(file,{mime,name:file.name||'media',source:'editor-upload'}).then(record=>{
  const mediaRef=record.reference;
  if(kind==='image'){
   const previewUrl=URL.createObjectURL(file);
   insertReference(mediaRef,previewUrl,true);
  }else{
   replaceSelectionWithHtml(editor,richAttachmentHtml(mediaRef,file));rememberRichEditorSelection();
   finishRichUploadProgress(wrap,'success',file.name||'附件','已保存到本机媒体库');
   showToast('附件已保存到本机 IndexedDB；登录云同步后会迁移到 Supabase Storage。');
  }
 }).catch(error=>{
  finishRichUploadProgress(wrap,'error',file.name||'文件','本地保存失败，请重试');
  showToast('本地媒体保存失败，附件未插入：'+String(error&&error.message||error||'请检查浏览器存储权限。'));
 });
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
   <div class="rich-upload-progress-head"><span class="rich-upload-status-mark" aria-hidden="true"></span><div class="rich-upload-progress-copy"><strong data-rich-upload-message>准备保存</strong><small data-rich-upload-file></small></div><span class="rich-upload-progress-value" data-rich-upload-percent>0%</span></div>
   <div class="rich-upload-progress-track" role="progressbar" aria-label="媒体保存状态" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span data-rich-upload-bar></span></div>
  </div>
  <input class="rich-file-input" data-rich-file-input="image" type="file" accept="image/*" tabindex="-1" aria-hidden="true">
  <input class="rich-file-input" data-rich-file-input="file" type="file" accept="*/*" tabindex="-1" aria-hidden="true">
  <div class="rich-editor-surface" data-rich-editor contenteditable="true" role="textbox" aria-multiline="true" aria-label="${esc(label)}" data-placeholder="${esc(placeholder)}">${html}</div>
  <textarea class="rich-editor-content-hidden" name="${esc(fieldName)}" tabindex="-1" aria-hidden="true"></textarea>
  <div class="rich-editor-hint"><span><strong>编辑提示：</strong>先定位光标再插入图片或附件；拖动图片右下角可调整尺寸，查看正文时点击图片可放大。</span><span>图片和附件先保存到本机 IndexedDB；登录云同步后会复制到 Supabase Storage，本机仍保留离线副本。</span></div>
 </div>`;
}
function renderKnowledgeBody(content){const source=String(content||'');if(isRichKnowledgeHtml(source))return `<div class="knowledge-rich-content">${sanitizeKnowledgeHtml(source)||'<p>暂无内容。</p>'}</div>`;return renderKnowledgePlainTextContent(source||'暂无内容');}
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
let usageMonitorRefreshPending = false;
let usageMonitorData = null;
let usageMonitorError = '';
let usageMonitorUpdatedAt = null;
let usageMonitorForUserId = '';
let localMediaUsage = null;
let localMediaUsageBusy = false;
let localMediaUsageError = '';
let localMediaUsageUpdatedAt = null;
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
 const db=user?usageMonitorData:null;
 const local=localMediaUsage;
 const localUpdated=localMediaUsageUpdatedAt?new Date(localMediaUsageUpdatedAt).toLocaleString('zh-CN'):'尚未查询';
 const cloudUpdated=usageMonitorUpdatedAt?new Date(usageMonitorUpdatedAt).toLocaleString('zh-CN'):'尚未查询';
 const localBody=local?`${local.quota>0?`<div class="usage-metrics-grid">${usageMeter('浏览器站点存储（估算）',local.usage,local.quota,'浏览器为当前网站分配的整体存储，包含 IndexedDB、工作区和其他站点数据。')}</div>`:''}<div class="usage-workspace-row"><span>本机 IndexedDB 附件库</span><strong>${usageFormatBytes(local.mediaBytes)} · ${Number(local.mediaCount)||0} 个文件</strong></div>`:`<div class="usage-monitor-empty">${localMediaUsageBusy?'正在统计本机附件库…':localMediaUsageError?esc(localMediaUsageError):'本机附件空间数据暂不可用。'}</div>`;
 const cloudBody=!user?'<div class="usage-monitor-empty">登录 Supabase 账号后，可查看云端数据库与 Storage 用量；本机附件统计不受登录状态影响。</div>':db?`<div class="usage-metrics-grid">${usageMeter('PostgreSQL 数据库',db.database_bytes,USAGE_DATABASE_QUOTA_BYTES,'整个项目的 PostgreSQL 数据库大小（含表、索引等）。')}${usageMeter('Supabase Storage',db.storage_bytes,USAGE_STORAGE_QUOTA_BYTES,`${Number(db.storage_file_count)||0} 个文件对象的大小合计。`)}</div><div class="usage-workspace-row"><span>学习工作区表（embedded_learning_workspaces）</span><strong>${usageFormatBytes(db.workspace_table_bytes||0)}</strong></div>`:`<div class="usage-monitor-empty">${usageMonitorBusy?'正在读取 Supabase 容量数据…':usageMonitorError?esc(usageMonitorError):'点击“刷新用量”读取云端容量。'}</div>`;
 const busy=usageMonitorBusy||localMediaUsageBusy;
 return `<section class="usage-monitor" id="supabase-usage-panel"><div class="usage-monitor-head"><div><h4>存储空间监控</h4><p>本机附件、浏览器站点存储与 Supabase 云端分别统计 · 设置页打开时每 60 秒自动刷新</p></div><button class="btn small ${busy?'soft':'primary'}" data-action="refresh-usage" ${busy?'disabled':''}>${busy?'查询中…':'↻ 刷新用量'}</button></div><div class="usage-monitor-section"><div class="cloud-sync-eyebrow">LOCAL STORAGE</div><h4>本机存储</h4>${localBody}<div class="usage-monitor-foot"><span>最近统计：${esc(localUpdated)}</span><span>附件大小按 IndexedDB 元数据汇总</span></div>${localMediaUsageError?`<p class="usage-monitor-error">本机统计失败：${esc(localMediaUsageError)}</p>`:''}</div><div class="usage-monitor-section"><div class="cloud-sync-eyebrow">SUPABASE PROJECT</div><h4>云端存储</h4>${cloudBody}<div class="usage-monitor-foot"><span>最近查询：${esc(cloudUpdated)}</span><span>参考上限：数据库 500 MB · 文件存储 1 GB</span></div>${usageMonitorError?`<p class="usage-monitor-error">云端刷新失败：${esc(usageMonitorError)}；保留上次成功查询的数据。</p>`:''}</div><p class="usage-monitor-note">本机附件库统计 IndexedDB 中实际保存的附件文件大小；浏览器站点存储是浏览器提供的整体估算。Supabase Storage 仅统计已经上传到云端的对象，本机刚保存但尚未完成云同步的文件不会计入云端容量。以上均为磁盘/存储容量，不是服务器 RAM 或运行时内存。</p></section>`;
}
async function refreshLocalMediaUsage(silent=false){
 if(localMediaUsageBusy)return;
 const api=window.MediaService;
 if(!api||typeof api.getStorageUsage!=='function'){
  localMediaUsageError='本地媒体统计模块尚未加载，请刷新页面后重试。';
  if(!silent)updateUsageMonitorDom();
  return;
 }
 localMediaUsageBusy=true;localMediaUsageError='';updateUsageMonitorDom();
 try{
  localMediaUsage=await api.getStorageUsage();
  localMediaUsageUpdatedAt=localMediaUsage.measuredAt||new Date().toISOString();
 }catch(error){
  localMediaUsageError=String(error&&error.message||error||'本机附件统计失败。');
 }finally{
  localMediaUsageBusy=false;
  updateUsageMonitorDom();
 }
}
function renderStorageCleanupPanel(ss){
 const user=ss&&ss.user;
 const report=storageCleanupReport&&user&&storageCleanupReport.userId===user.id?storageCleanupReport:null;
 const ready=Boolean(user&&ss.mode==='linked');
 const summary=report?`<div class="setting-row"><div><strong>Storage 文件对象</strong><span>${report.totalObjects} 个 · ${usageFormatBytes(report.totalBytes)}</span></div><span class="pill">全部</span></div><div class="setting-row"><div><strong>仍被引用</strong><span>${report.referencedObjects} 个 · ${usageFormatBytes(report.referencedBytes)}</span></div><span class="pill green">保留</span></div><div class="setting-row"><div><strong>未被引用（可清理）</strong><span>${report.orphanObjects} 个 · ${usageFormatBytes(report.orphanBytes)}</span></div><span class="pill ${report.orphanObjects?'amber':'green'}">${report.orphanObjects?'待清理':'已干净'}</span></div>`:'';
 return `<section class="setting-card storage-cleanup-panel" id="storage-cleanup-panel"><div class="cloud-sync-head"><div><div class="cloud-sync-eyebrow">STORAGE MAINTENANCE</div><h3>Supabase Storage 清理</h3><p>扫描当前账号目录，识别本机与云端工作区都不再引用的孤儿文件。仍被其他模块、日常记录或知识卡片引用的附件会被保留。</p></div></div>${!user?'<div class="usage-monitor-empty">请先登录 Supabase 账号。</div>':!ready?'<div class="usage-monitor-empty">请先完成云端同步并解决冲突，确保状态为“云端已连接”后再清理。</div>':''}${summary}<div class="sync-auth-actions"><button class="btn ${storageCleanupBusy?'soft':'primary'}" data-action="scan-storage" ${!ready||storageCleanupBusy?'disabled':''}>${storageCleanupBusy?'扫描中…':'扫描未引用文件'}</button>${report&&report.orphanObjects?`<button class="btn danger" data-action="cleanup-storage" ${!ready||storageCleanupBusy?'disabled':''}>清理 ${report.orphanObjects} 个孤儿文件（${usageFormatBytes(report.orphanBytes)}）</button>`:''}</div>${storageCleanupError?`<p class="usage-monitor-error">${esc(storageCleanupError)}</p>`:''}<p class="usage-monitor-note">删除对象不可撤销。实际删除前会再次检查云端与本机引用，并且只操作当前账号 UUID 目录；模块删除后的自动回收会等待 10 秒撤销期结束。</p>${report?`<p class="usage-monitor-foot">最近扫描：${esc(new Date(report.scannedAt).toLocaleString('zh-CN'))}</p>`:''}</section>`;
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
 const localTask=refreshLocalMediaUsage(true);
 if(usageMonitorBusy){usageMonitorRefreshPending=true;await localTask;return;}
 const api=window.EmbeddedSync;
 const current=api&&typeof api.getStatus==='function'?api.getStatus():{};
 if(!current.user){
  usageMonitorError='';
  usageMonitorData=null;
  await localTask;
  updateUsageMonitorDom();
  return;
 }
 if(!api||typeof api.getProjectUsage!=='function'){
  usageMonitorError='云同步模块尚未准备好，请刷新页面后重试。';
  await localTask;
  if(!silent)updateUsageMonitorDom();
  return;
 }
 usageMonitorBusy=true;usageMonitorError='';updateUsageMonitorDom();
 try{
  usageMonitorData=await api.getProjectUsage();
  usageMonitorUpdatedAt=usageMonitorData.measured_at||new Date().toISOString();
 }catch(err){
  usageMonitorError=String(err&&err.message||err||'容量查询失败。');
 }finally{
  usageMonitorBusy=false;
  await localTask;
  updateUsageMonitorDom();
  if(usageMonitorRefreshPending){
   usageMonitorRefreshPending=false;
   if(ui.page==='settings')setTimeout(()=>refreshSupabaseUsage(true),0);
  }
 }
}
function startUsageMonitor() {
 const userId=window.EmbeddedSync?.getStatus()?.user?.id||'';
 if(usageMonitorTimer&&userId===usageMonitorForUserId){refreshSupabaseUsage(true);return;}
 if(usageMonitorTimer)clearInterval(usageMonitorTimer);
 usageMonitorTimer=null;
 if(userId!==usageMonitorForUserId){usageMonitorData=null;usageMonitorError='';usageMonitorUpdatedAt=null;}
 usageMonitorForUserId=userId;
 // Local media usage is useful even when the visitor is not signed in to Supabase.
 refreshSupabaseUsage(true);
 usageMonitorTimer=setInterval(()=>{
  if(ui.page==='settings')refreshSupabaseUsage(true);
 },USAGE_MONITOR_REFRESH_MS);
}
function stopUsageMonitor() {
 if(usageMonitorTimer){clearInterval(usageMonitorTimer);usageMonitorTimer=null;}
 usageMonitorForUserId='';
}

function renderSettings(){
 const sync=window.EmbeddedSync;
 const ss=sync?sync.getStatus():{configured:false,sdkReady:false,user:null,mode:'unconfigured',message:'同步模块正在加载…',error:''};
 const cfg=sync?sync.getConfig():(window.EMBEDDED_LEARNING_SUPABASE_CONFIG||{url:'',publishableKey:''});
 const labels={unconfigured:'未配置','signed-out':'未登录',loading:'检查中',syncing:'同步中',linked:'云端已连接','needs-upload':'等待首次迁移','needs-restore':'等待恢复',conflict:'需要处理冲突',offline:'暂时离线',error:'连接异常','password-recovery':'设置新密码'};
 const stateTone=ss.mode==='linked'?'green':(['conflict','error','offline'].includes(ss.mode)?'rose':'amber');
 let cloudActions='';
 if(!ss.sdkReady)cloudActions=`<div class="sync-action-block"><p>Supabase 客户端脚本未成功加载。本地工作台仍可正常使用；请检查网络或 CDN 访问后刷新页面。</p></div>`;
 else if(ss.mode==='password-recovery')cloudActions=`<form data-form="cloud-password-update" class="sync-auth-form"><p class="sync-help">请设置新密码，完成后即可继续使用云同步。</p><div class="field-row"><div class="field"><label for="sync-new-password">新密码（至少 8 位）</label><input id="sync-new-password" name="password" type="password" autocomplete="new-password" minlength="8" required placeholder="输入新密码" /></div><div class="field"><label for="sync-confirm-password">确认新密码</label><input id="sync-confirm-password" name="confirmPassword" type="password" autocomplete="new-password" minlength="8" required placeholder="再次输入新密码" /></div></div><div class="sync-auth-actions"><button class="btn primary" type="submit">${icon('check',14)} 更新密码</button></div></form>`;
 else if(ss.user){
  if(ss.mode==='needs-upload')cloudActions=`<div class="sync-action-block"><p>云端尚无该账号的数据。首次迁移需要明确确认，不会自动覆盖云端内容。</p><button class="btn primary" data-action="sync-upload-local">${icon('upload',15)} 将此设备的数据迁移到云端</button><button class="btn" data-action="export-full-backup">先导出完整 ZIP（含媒体）</button></div>`;
  else if(ss.mode==='needs-restore')cloudActions=`<div class="sync-action-block"><p>检测到该账号已有云端工作区。新设备建议优先恢复云端数据；只有明确希望替换云端内容时才选择覆盖。</p><button class="btn primary" data-action="sync-restore-cloud">${icon('download',15)} 从云端恢复到此设备</button><button class="btn danger" data-action="sync-force-upload">${icon('upload',15)} 用此设备数据覆盖云端</button></div>`;
  else if(ss.mode==='conflict')cloudActions=`<div class="sync-action-block conflict-block"><strong>检测到并发修改</strong><p>自动上传已暂停。请先导出备份，再选择要保留的版本。</p><button class="btn primary" data-action="sync-conflict-remote">${icon('download',15)} 采用云端版本（覆盖本机）</button><button class="btn danger" data-action="sync-conflict-local">${icon('upload',15)} 采用本机版本（覆盖云端）</button></div>`;
  else cloudActions=`<div class="sync-action-block"><button class="btn primary" data-action="sync-now">${icon('radio',15)} 立即检查 / 同步</button>${ss.mode==='error'||ss.mode==='offline'?'<button class="btn" data-action="sync-reconnect">重新连接</button>':''}</div>`;
  const queue=ss.uploadQueue||{pending:0,uploading:0,failed:0,total:0};
  if(queue.total)cloudActions+=`<div class="sync-action-block"><p>附件队列：${Number(queue.uploading)||0} 个上传中，${Number(queue.pending)||0} 个待处理，${Number(queue.failed)||0} 个失败。失败文件仍保留在本机。</p>${queue.failed||queue.pending?'<button class="btn" data-action="sync-retry-uploads">重试待上传附件</button>':''}</div>`;
  cloudActions+=`<div class="sync-account-row"><div><span class="sync-account-label">当前账号</span><strong>${esc(ss.user.email||'已登录账号')}</strong><small>用户 ID：${esc(ss.user.id)}</small></div><button class="btn" data-action="sync-sign-out">退出登录</button></div>`;
 }else if(ss.configured)cloudActions=`<form class="sync-auth-form" data-form="cloud-auth"><div class="field-row"><div class="field"><label for="sync-email">邮箱地址</label><input id="sync-email" name="email" type="email" autocomplete="username" required placeholder="you@example.com" /></div><div class="field"><label for="sync-password">密码（至少 8 位）</label><input id="sync-password" name="password" type="password" autocomplete="current-password" minlength="8" required placeholder="输入账号密码" /></div></div><div class="sync-auth-actions"><button class="btn primary" type="submit" name="intent" value="signin">${icon('check',14)} 登录并同步</button><button class="btn" type="submit" name="intent" value="signup">创建账号</button><button class="btn soft" type="button" data-action="sync-reset-password">忘记密码</button></div></form><p class="sync-help">若新账号启用了邮箱验证，请先完成邮件验证，再返回这里登录。</p>`;
 else cloudActions=`<div class="sync-action-block"><p>填写 Supabase 项目的 Project URL 和 publishable key（旧版 anon key 也可），然后注册或登录。新项目需先配置工作区数据表、RLS 策略和 Storage。</p><ol class="sync-steps"><li>复制 Project URL 与 publishable key。</li><li>配置 Authentication 登录方式和回调地址。</li><li>保存连接配置后创建账号或登录。</li></ol></div>`;
 return `${pageHead('偏好与数据','管理个人工作台设置、本地数据备份以及可选的跨设备云同步。')}
 <div class="settings-grid settings-layout"><div class="settings-column settings-column-primary"><section class="setting-card"><h3>个人工作台</h3><p>设置显示称呼；记录按工作、学习、生活三个领域归类。</p><form id="settings-form" data-form="settings"><div class="field"><label for="profile-name">显示称呼</label><input id="profile-name" name="profileName" maxlength="30" value="${esc(state.profileName||'自己')}" placeholder="例如：小林" /></div><button class="btn primary" type="submit">保存偏好</button></form><div class="setting-row"><div><strong>当前工作区</strong><span>日常记录、知识卡片、资源收藏</span></div><span class="pill">${state.records.length+state.notes.length+state.resources.length} 项</span></div></section>
 <section class="setting-card cloud-sync-card"><div class="cloud-sync-head"><div><div class="cloud-sync-eyebrow">CLOUD WORKSPACE</div><h3>跨设备云同步</h3><p>在电脑、手机和平板登录同一账号，同步日常记录、知识卡片、资源收藏和媒体附件。</p></div><span class="pill ${stateTone}">${esc(labels[ss.mode]||'同步状态')}</span></div><div class="sync-status-panel"><span class="sync-status-dot ${ss.mode==='linked'?'is-online':ss.mode==='conflict'?'is-conflict':''}"></span><div><strong>${esc(ss.message||'等待同步状态')}</strong>${ss.updatedAt?`<small>云端最近更新：${esc(new Date(ss.updatedAt).toLocaleString('zh-CN'))} · 版本 ${Number(ss.revision)||1}</small>`:''}${ss.error?`<small class="sync-error-text">${esc(ss.error)}</small>`:''}</div></div>${cloudActions}${renderUsageMonitor(ss)}${renderStorageCleanupPanel(ss)}<details class="sync-config-details" ${ss.configured?'':'open'}><summary>Supabase 连接配置</summary><form data-form="cloud-config" class="sync-config-form"><div class="field"><label for="sync-project-url">Project URL</label><input id="sync-project-url" name="url" type="url" required value="${esc(cfg.url||'')}" placeholder="https://your-project.supabase.co" autocomplete="url" /></div><div class="field"><label for="sync-publishable-key">Publishable key / anon key</label><input id="sync-publishable-key" name="publishableKey" type="text" required value="${esc(cfg.publishableKey||'')}" placeholder="sb_publishable_… 或旧版 eyJ… anon key" autocomplete="off" /></div><p class="sync-help">这里只能使用公开的 publishable/anon key。不要填写 secret 或 service_role 密钥。连接配置只保存在当前浏览器；如需统一预填，可修改 sync-config.js。</p><div class="sync-auth-actions"><button class="btn primary" type="submit">${icon('check',14)} 保存并连接</button><button class="btn" type="button" data-action="sync-reconnect">重新初始化连接</button></div></form></details></section>
 </div><div class="settings-column settings-column-secondary"><section class="setting-card"><h3>数据备份与迁移</h3><p>快速 JSON 保存工作区结构；完整 ZIP 还会打包本地及云端媒体文件，并执行完整性校验。</p><div class="setting-actions"><button class="btn" data-action="export-data">${icon('download',15)} 导出快速 JSON</button><button class="btn primary" data-action="export-full-backup">${icon('package',15)} 导出完整 ZIP（含媒体）</button><label class="btn" for="import-file" style="cursor:pointer">${icon('upload',15)} 导入 JSON / ZIP</label><input id="import-file" type="file" accept="application/json,.json,application/zip,.zip" style="display:none" /></div><div class="notice"><strong>数据保护：</strong>首次迁移或恢复云端前，建议先导出完整备份。旧版本地图数据会在 V4→V5 迁移中删除；原有每日记录会保留并归类到“学习”。</div><div class="setting-row" style="margin-top:12px"><div><strong>恢复初始数据</strong><span>清除此浏览器中的记录、知识卡片与资源收藏</span></div><button class="btn danger small" data-action="reset-data">重置</button></div></section><section class="setting-card"><h3>发布到 GitHub Pages</h3><p>项目不需要构建步骤，可作为静态站点发布；云同步使用 Supabase 认证、数据库和 Storage。</p><div class="task-list"><div class="task-row"><div class="step-index">01</div><div class="task-copy"><strong>上传完整工程文件</strong><div class="sub">包含 index.html、styles.css、file-runtime.js、app.js、sync-client.js、各模块源码及 Supabase 配置文件。</div></div></div><div class="task-row"><div class="step-index">02</div><div class="task-copy"><strong>配置 Supabase 认证</strong><div class="sub">加入 GitHub Pages 实际站点地址和邮件回调地址；启用需要的登录方式。</div></div></div><div class="task-row"><div class="step-index">03</div><div class="task-copy"><strong>首次迁移并验证另一台设备</strong><div class="sub">明确选择上传或恢复；新建一条测试记录，确认另一台设备可见，并验证冲突保护。</div></div></div></div><p style="margin-top:15px"><a href="https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site" target="_blank" rel="noopener noreferrer" style="font-size:11px;color:var(--green);font-weight:700">查看 GitHub Pages 官方指南 ${icon('external',12)}</a></p></section></div></div><div class="app-build-stamp">当前运行版本：<strong>V24.6.1</strong><span>发布校验标识 20261201-01</span></div>`;
}
function renderSearch(){const q=ui.query.trim().toLowerCase();const found=[];if(q){state.notes.forEach(n=>{if((n.title+n.content+n.category).toLowerCase().includes(q))found.push({type:'note',id:n.id,title:n.title,desc:`知识卡片 · ${richHtmlPlainText(n.content)||'没有补充内容'}`});});state.resources.forEach(r=>{if((r.title+r.desc+r.category+r.url+r.tag).toLowerCase().includes(q))found.push({type:'resource',id:r.id,title:r.title,desc:`${r.category||'资源'} · ${r.desc||r.url}`});});state.records.forEach(r=>{if((r.title+r.content+r.next+r.category+r.domain).toLowerCase().includes(q))found.push({type:'record',id:r.id,title:r.title,desc:`${({work:'工作',study:'学习',life:'生活'})[r.domain]||'学习'} · ${r.content||'没有补充内容'}`});});}return `${pageHead('搜索结果',q?`关键词：“${esc(ui.query)}” · 找到 ${found.length} 项相关内容。`:'输入关键词，查找日常记录、知识卡片和收藏资源。')}<form id="search-page-form" class="inline-search" style="width:min(520px,100%);margin-bottom:19px">${icon('search',16)}<input name="q" value="${esc(ui.query)}" placeholder="例如：项目复盘、读书笔记、家庭计划…" /><button class="btn small" type="submit">搜索</button></form><div class="search-results">${found.slice(0,80).map(f=>`<button class="search-result" data-action="search-open" data-type="${esc(f.type)}" data-id="${esc(f.id)}"><span class="sr-icon">${icon(f.type==='note'?'library':f.type==='resource'?'link':'note',19)}</span><span style="min-width:0"><strong>${esc(f.title)}</strong><small>${esc(f.desc).slice(0,180)}</small></span><span style="margin-left:auto;color:#9ba69d">${icon('chevron',16)}</span></button>`).join('')||`<div class="empty"><strong>${q?'没有找到匹配内容':'开始搜索你的工作与生活记录'}</strong>${q?'试试更短的关键词。':'搜索会覆盖日常记录、知识卡片和资源收藏。'}</div>`}</div>`}
function renderRecordModal(){const r=state.records.find(x=>x.id===ui.recordId);if(!r){ui.modal=null;return '';}const domains={work:'工作',study:'学习',life:'生活'};const domain=r.domain||'study';if(ui.recordModalMode==='edit')return `<div class="modal-backdrop"><section class="modal record-modal" role="dialog" aria-modal="true" aria-label="编辑日常记录"><div class="modal-head"><div><h2>编辑日常记录</h2><p>修改后会同步更新到日历、领域统计和最近记录。</p></div><button class="modal-close" data-action="close-modal" aria-label="关闭">${icon('close',16)}</button></div><form class="record-edit-form" data-form="record-edit" data-id="${esc(r.id)}"><div class="field"><label>事项 *</label><input name="title" required maxlength="100" value="${esc(r.title||'')}" /></div><div class="field-row"><div class="field"><label>领域</label><select name="domain">${Object.entries(domains).map(([key,label])=>`<option value="${key}" ${domain===key?'selected':''}>${label}</option>`).join('')}</select></div><div class="field"><label>日期</label><input type="date" name="date" value="${esc(r.date||todayStr())}" required /></div><div class="field"><label>投入时长（分钟）</label><input type="number" name="minutes" min="0" max="1440" value="${Math.max(0,Math.min(1440,Number(r.minutes)||0))}" required /></div></div><div class="field"><label>主题 / 标签</label><input name="category" maxlength="80" value="${esc(r.category||'')}" placeholder="例如：项目管理、读书、运动" /></div><div class="field"><label>经过、收获或备注</label><textarea name="content">${esc(r.content||'')}</textarea></div><div class="field"><label>后续行动</label><textarea name="next">${esc(r.next||'')}</textarea></div><div class="modal-actions"><button type="button" class="btn" data-action="cancel-record-edit">取消修改</button><button class="btn primary" type="submit">${icon('check',15)} 保存修改</button></div></form></section></div>`;const d=stampDate(r.date);return `<div class="modal-backdrop"><section class="modal record-modal" role="dialog" aria-modal="true" aria-label="日常记录详情"><div class="modal-head"><div><h2>日常记录详情</h2><p>查看这件事的投入、经过与后续行动。</p></div><button class="modal-close" data-action="close-modal" aria-label="关闭">${icon('close',16)}</button></div><div class="record-detail-top"><div class="record-detail-date"><strong>${d.day}</strong><span>${d.month}</span></div><div class="record-detail-heading"><h3>${esc(r.title||'未命名记录')}</h3><p>${esc(r.date||'未填写日期')}</p></div></div><div class="record-detail-meta"><span>${icon('layers',14)} ${domains[domain]||'学习'}</span>${r.category?`<span>${icon('tag',14)} ${esc(r.category)}</span>`:''}<span>${icon('clock',14)} ${Number(r.minutes)||0} 分钟</span><span>${icon('calendar',14)} ${esc(displayDate(r.date,{year:'numeric',month:'long',day:'numeric',weekday:'long'}))}</span>${r.updatedAt?`<span>${icon('checkcircle',14)} 已编辑</span>`:''}</div><section class="record-detail-section"><h3>经过、收获或备注</h3><div class="record-detail-text ${r.content?'':'record-detail-empty'}">${esc(r.content||'尚未填写备注。')}</div></section><section class="record-detail-section"><h3>后续行动</h3><div class="record-detail-text ${r.next?'':'record-detail-empty'}">${esc(r.next||'尚未设置后续行动。')}</div></section><div class="record-detail-actions"><div class="record-detail-actions-left"><button class="btn danger" data-action="delete-item" data-type="record" data-id="${esc(r.id)}">${icon('trash',14)} 删除记录</button></div><div class="record-detail-actions-right"><button class="btn" data-action="close-modal">关闭</button><button class="btn primary" data-action="edit-record">${icon('note',15)} 编辑记录</button></div></div></section></div>`}
function renderKnowledgeDetailModal(){const n=state.notes.find(x=>x.id===ui.noteId);if(!n){ui.modal=null;return '';}if(ui.noteMode==='edit')return `<div class="modal-backdrop"><section class="modal knowledge-detail-modal knowledge-editor-modal" role="dialog" aria-modal="true" aria-label="编辑知识卡片"><div class="modal-head"><div><h2>编辑知识卡片</h2><p>可调整字体、字号、标题等级和段落对齐；保存后格式会随卡片一起保留。</p></div><button class="modal-close" data-action="close-modal" aria-label="关闭">${icon('close',16)}</button></div><form data-form="note-edit" data-id="${esc(n.id)}"><div class="field"><label>标题 *</label><input name="title" required maxlength="160" value="${esc(n.title||'')}" /></div><div class="field"><label>分类 / 标签</label><input name="category" maxlength="80" value="${esc(n.category||'')}" placeholder="例如：排错经验、代码模式、项目复盘" /></div><div class="field"><label>正文与格式</label>${renderRichNoteEditor(n.content||'')}</div><div class="modal-actions"><button type="button" class="btn" data-action="view-note">返回阅读</button><button class="btn primary" type="submit">${icon('check',15)} 保存修改</button></div></form></section></div>`;const width=getKnowledgeDetailWidth();return `<div class="modal-backdrop"><section class="modal knowledge-detail-modal" style="--knowledge-detail-width:${width}px" role="dialog" aria-modal="true" aria-label="知识卡片详情"><div class="modal-head knowledge-detail-modal-head"><div class="knowledge-detail-heading"><span class="note-label">${esc(n.category||'MY NOTE')}</span><h2 title="${esc(n.title||'未命名知识卡片')}">${esc(n.title||'未命名知识卡片')}</h2><p>创建于 ${displayDate((n.createdAt||'').slice(0,10),{year:'numeric',month:'long',day:'numeric'})}</p></div><button class="modal-close knowledge-detail-close" data-action="close-modal" aria-label="关闭">${icon('close',16)}</button></div><div class="knowledge-detail-body">${renderKnowledgeBody(n.content||'暂无内容')}</div><div class="modal-actions knowledge-detail-modal-footer"><div class="knowledge-detail-footer-delete"><button class="btn danger" data-action="delete-item" data-type="note" data-id="${esc(n.id)}">${icon('trash',14)} 删除卡片</button></div><div class="knowledge-width-footer-control" aria-label="知识卡片阅读宽度控制"><label for="knowledge-width-range">阅读宽度</label><input id="knowledge-width-range" type="range" min="${KNOWLEDGE_DETAIL_WIDTH_MIN}" max="${KNOWLEDGE_DETAIL_WIDTH_MAX}" step="1" value="${width}" style="--knowledge-width-progress:${((width-KNOWLEDGE_DETAIL_WIDTH_MIN)/(KNOWLEDGE_DETAIL_WIDTH_MAX-KNOWLEDGE_DETAIL_WIDTH_MIN))*100}%" data-knowledge-width data-avoid-modal-autofocus aria-label="调整知识卡片阅读宽度" aria-valuetext="${width} 像素" /><output id="knowledge-width-value">${width} px</output><button class="knowledge-width-reset-link" type="button" data-action="reset-knowledge-width" aria-label="恢复默认宽度" title="恢复默认宽度">默认</button></div><div class="knowledge-detail-footer-actions"><button class="btn" data-action="close-modal">关闭</button><button class="btn primary" data-action="edit-note" data-id="${esc(n.id)}">${icon('note',14)} 编辑内容</button></div></div></section></div>`;}
function renderResourceDetailModal(){const r=state.resources.find(x=>x.id===ui.resourceId);if(!r){ui.modal=null;return '';}if(ui.resourceMode==='edit')return `<div class="modal-backdrop"><section class="modal resource-detail-modal" role="dialog" aria-modal="true" aria-label="编辑收藏资源"><div class="modal-head"><div><span class="eyebrow">RESOURCE LIBRARY</span><h2>编辑资源</h2><p>修改名称、链接、分类、标签和使用说明。</p></div><button class="modal-close" data-action="close-modal" aria-label="关闭">${icon('close',16)}</button></div><form data-form="resource-edit" data-id="${esc(r.id)}"><div class="field"><label>资源名称 *</label><input name="title" required maxlength="140" value="${esc(r.title||'')}" /></div><div class="field"><label>链接 URL *</label><input name="url" type="url" required value="${esc(r.url||'')}" placeholder="https://…" /></div><div class="field-row"><div class="field"><label>分类</label><select name="category">${[...new Set(['工作','学习','生活','工具与调试','官方文档','学习教程','自定义',r.category||'自定义'])].map(c=>`<option ${((r.category||'自定义')===c)?'selected':''}>${c}</option>`).join('')}</select></div><div class="field"><label>标签</label><input name="tag" maxlength="50" value="${esc(r.tag||'')}" placeholder="例如：I2C / DEBUG" /></div></div><div class="field"><label>资源说明</label><textarea name="desc" style="min-height:145px" placeholder="这份资源适用于什么场景？有哪些需要留意的内容？">${esc(r.desc||'')}</textarea></div><div class="modal-actions"><button type="button" class="btn danger" data-action="delete-item" data-type="resource" data-id="${esc(r.id)}">${icon('trash',14)} 删除资源</button><span style="flex:1"></span><button type="button" class="btn" data-action="view-resource" data-id="${esc(r.id)}">取消修改</button><button class="btn primary" type="submit">${icon('check',15)} 保存修改</button></div></form></section></div>`;return `<div class="modal-backdrop"><section class="modal resource-detail-modal" role="dialog" aria-modal="true" aria-label="资源详情"><div class="modal-head"><div><span class="eyebrow">RESOURCE LIBRARY</span><h2>${esc(r.title||'未命名资源')}</h2><p>查看收藏信息、链接和使用说明。</p></div><button class="modal-close" data-action="close-modal" aria-label="关闭">${icon('close',16)}</button></div><div class="resource-detail-meta"><span class="pill">${esc(r.category||'自定义')}</span><span class="resource-detail-tag">${esc(r.tag||'MY RESOURCE')}</span></div><section class="resource-detail-section"><h3>资源说明</h3><div class="resource-detail-description">${esc(r.desc||'尚未添加说明。可以编辑资源，补充使用场景、重点章节或注意事项。')}</div></section><section class="resource-detail-section"><h3>资源链接</h3><a class="resource-detail-url" href="${esc(safeUrl(r.url))}" target="_blank" rel="noopener noreferrer">${esc(r.url||'无链接')}${icon('external',14)}</a></section><div class="modal-actions resource-detail-actions"><button class="btn danger" data-action="delete-item" data-type="resource" data-id="${esc(r.id)}">${icon('trash',14)} 删除资源</button><div><button class="btn" data-action="close-modal">关闭</button><button class="btn primary" data-action="edit-resource" data-id="${esc(r.id)}">${icon('note',14)} 编辑资源</button></div></div></section></div>`;}
function renderModal(){const type=ui.modal;if(type==='record')return renderRecordModal();if(type==='resource-detail')return renderResourceDetailModal();if(type==='knowledge-detail')return renderKnowledgeDetailModal();const modalHead=({resource:['添加资源收藏','保存工作、学习与生活中常用的网站、文档、工具和链接。'],note:['新建知识卡片','记录经验、思考、方法、灵感或复盘内容。'],'record-create':['记录一件事','记录工作进展、学习积累或生活事项。']})[type];if(!modalHead)return '';let form='';if(type==='record-create'){const initialDomain=['work','study','life'].includes(ui.recordDraftDomain)?ui.recordDraftDomain:'work';form=`<form data-form="record"><div class="field"><label>事项 *</label><input id="rec-title" name="title" required maxlength="100" value="${esc(ui.recordDraftTitle||'')}" placeholder="例如：完成项目周计划 / 阅读 20 页 / 晚间散步" /></div><div class="field-row"><div class="field"><label>所属领域</label><select id="rec-domain" name="domain">${[['work','工作'],['study','学习'],['life','生活']].map(([value,label])=>`<option value="${value}" ${initialDomain===value?'selected':''}>${label}</option>`).join('')}</select></div><div class="field"><label>日期</label><input id="rec-date" type="date" name="date" value="${esc(ui.recordDraftDate||ui.recordSelectedDate||todayStr())}" required /></div><div class="field"><label>投入时长（分钟）</label><input id="rec-minutes" type="number" name="minutes" min="0" max="1440" value="30" required /></div></div><div class="field"><label>主题 / 标签</label><input id="rec-category" name="category" maxlength="80" placeholder="例如：项目管理、编程、读书、运动" /></div><div class="field"><label>经过、收获或备注</label><textarea id="rec-content" name="content" placeholder="记下过程、结果、想法或需要复盘的地方。"></textarea></div><div class="field"><label>后续行动</label><textarea id="rec-next" name="next" style="min-height:78px" placeholder="下一步准备做什么？"></textarea></div><div class="modal-actions"><button type="button" class="btn" data-action="close-modal">取消</button><button class="btn primary" type="submit">${icon('check',15)} 保存记录</button></div></form>`;}if(type==='resource')form=`<form data-form="resource"><div class="field"><label>资源名称 *</label><input name="title" required maxlength="100" placeholder="例如：项目管理模板 / 官方文档 / 常用工具" /></div><div class="field"><label>链接 URL *</label><input name="url" required type="url" placeholder="https://…" /></div><div class="field-row"><div class="field"><label>领域 / 类型</label><select name="category"><option>工作</option><option>学习</option><option>生活</option><option>工具与调试</option><option>自定义</option></select></div><div class="field"><label>标签</label><input name="tag" maxlength="30" placeholder="例如：计划 / 阅读 / 健康" /></div></div><div class="field"><label>说明</label><textarea name="desc" style="min-height:65px" placeholder="这项资源适合什么场景？"></textarea></div><div class="modal-actions"><button type="button" class="btn" data-action="close-modal">取消</button><button class="btn primary" type="submit">保存资源</button></div></form>`;if(type==='note')form=`<form data-form="note"><div class="field"><label>标题 *</label><input name="title" required maxlength="100" placeholder="例如：本周复盘 / 工作方法 / 读书摘记" /></div><div class="field"><label>分类 / 标签</label><input name="category" maxlength="40" placeholder="例如：复盘、方法、灵感、经验" /></div><div class="field"><label>正文与格式</label>${renderRichNoteEditor('')}</div><div class="modal-actions"><button type="button" class="btn" data-action="close-modal">取消</button><button class="btn primary" type="submit">保存到知识库</button></div></form>`;return `<div class="modal-backdrop"><section class="modal ${type==='note'?'knowledge-editor-modal':''}" role="dialog" aria-modal="true" aria-label="${esc(modalHead[0])}"><div class="modal-head"><div><h2>${modalHead[0]}</h2><p>${modalHead[1]}</p></div><button class="modal-close" data-action="close-modal" aria-label="关闭">${icon('close',16)}</button></div>${form}</section></div>`}

  return { pageMeta, pageHead, progressLine, button, finishModalClose, setMobileNav, normalizeModalChrome, renderWorkspaceRecovery, renderApp, renderDashboard, recordCategoryClass, recordCalendarCell, renderRecordDayItem, renderRecords, isRichKnowledgeHtml, sanitizeKnowledgeHtml, knowledgeEditorHtml, richHtmlPlainText, replaceSelectionWithHtml, replaceSelectionWithBlockHtml, closeMediaLightbox, openMediaLightbox, richAttachmentMime, normalizeRichDataUrlMime, richAttachmentHtml, setRichUploadProgress, hasPendingRichUpload, finishRichUploadProgress, insertRichMediaFile, renderRichNoteEditor, renderKnowledgePlainTextContent, renderKnowledgeBody, knowledgeExcerpt, knowledgeCategoryName, renderKnowledgeNoteCard, renderKnowledge, usageFormatBytes, usageMeter, renderUsageMonitor, renderStorageCleanupPanel, updateStorageCleanupDom, scanStorageForCleanup, cleanupStorageNow, updateUsageMonitorDom, refreshSupabaseUsage, startUsageMonitor, stopUsageMonitor, renderSettings, renderSearch, renderRecordModal, renderKnowledgeDetailModal, renderResourceDetailModal, renderModal };
}
