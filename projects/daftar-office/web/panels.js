// Panel data stays separate from floor edits, chat and localStorage.
const panelUI={active:false,tab:'teams',data:null,filter:'',scope:'',busy:false,epoch:0,search:'',status:'',last:''};
const pnTabs={teams:'Team panels',roadmap:'Roadmap',reports:'Agent reports',notes:'Shared notes',work:'Work queue',graph:'Dependencies',audit:'History'};
const pnStatus={ready:'Ready',reserved:'Reserved',running:'Running',blocked:'Blocked',review:'In review',verified:'Verified',paused:'Paused',failed:'Failed',offered:'Handoff'};
const pnSkills={yap:'Brief',code:'Engineering',design:'Design',research:'Research',qa:'Quality'};
const pnTag=(v)=>`<span class="pn-status" data-state="${esc(v)}">${esc(pnStatus[v]||v)}</span>`;
const pnBtn=(op,title,id='',ic='',cls='',disabled=false)=>`<button class="btn ${cls}" data-pn="${op}" data-value="${esc(id)}" type="button" ${disabled?'disabled':''}>${ic?icon(ic,16):''}${esc(title)}</button>`;
const pnName=(p,id)=>p?.members.find(m=>m.id===id)?.name||'Unassigned';
const pnPane=id=>panelUI.data?.panels.find(p=>p.id===id);
const pnCompany=id=>ws().companies.find(c=>c.id===id);
const pnPanelName=p=>p.kind==='office'?p.name:(pnCompany(p.company)?.name||'Unlinked')+' / '+p.name;
const pnOptions=(entries,value)=>entries.map(([k,n])=>`<option value="${esc(k)}" ${value===k?'selected':''}>${esc(n)}</option>`).join('');
const pnSelect=(label,id,options,selected)=>`<select id="${id}" name="${id}" aria-label="${esc(label)}">${pnOptions(options,selected)}</select>`;
const pnField=(label,body)=>`<label class="pn-field"><span>${esc(label)}</span>${body}</label>`;
const pnOwner=()=>['Owner','Co-owner'].includes(ws()._role);
function pnError(msg){
 const el=$('#pn-error');if(el){el.hidden=false;el.textContent=msg}
 toast(msg);
}
function pnTasks(){
 const d=panelUI.data,q=panelUI.search.trim().toLowerCase();
 return d.tasks.filter(t=>{
  if(panelUI.filter&&t.panelId!==panelUI.filter&&t.offer?.targetPanelId!==panelUI.filter)return false;
  const group={occupied:['running','reserved'],attention:['review','offered'],stuck:['failed','blocked']}[panelUI.status]||[panelUI.status];
  if(panelUI.status&&!group.includes(t.status))return false;
  const p=pnPane(t.panelId);
  return !q||[t.title,p?.name,pnName(p,t.owner),t.inputs,t.checks].join(' ').toLowerCase().includes(q)
 }).sort((a,b)=>b.priority-a.priority||a.title.localeCompare(b.title))
}
function pnClear(){Object.assign(panelUI,{filter:'',search:'',status:'',scope:''})}
function pnFloor(){
 stopPanelFeed();releaseRoadmap();panelUI.data=null;panelUI.last="";
 panelUI.active=false;panelUI.epoch++;close();
 $('.main')?.classList.remove('pn-active');$('#panel-page')?.remove();
 $$('.sidebar .nav-item').forEach(b=>b.classList.toggle('active',b.dataset.action==='floor'));
 requestAnimationFrame(fit);
}
async function openPanels(tab='teams',filter=''){
 close();pnClear();Object.assign(panelUI,{tab,filter,active:true});await pnLoad()
}
async function pnLoad(){
 const token=++panelUI.epoch,id=ws().id;
 if(!cloud.ready||cloud.blocked){panelUI.data=null;pnMount('Sync this workspace before opening panels.');return}
 if(panelUI.data?.workspaceId!==id)panelUI.data=null;
 if(!panelUI.data)pnMount('Loading team assignments…');
 try{
  await flushCloud();
  if(cloud.dirty.has(id)||cloud.blocked||cloud.saving)throw Error('Wait for the floor to finish saving, then refresh.');
  const d=await apiCall('/api/panels?workspace='+encodeURIComponent(id));
  if(token!==panelUI.epoch||id!==ws().id)return;
  panelUI.data=d;
  if(!pnPane(panelUI.filter))panelUI.filter='';
  if(panelUI.active)pnMount();
 }catch(e){if(token===panelUI.epoch){panelUI.data=null;pnMount(e.message)}}
}
function panelHome(){
 close();panelUI.active=true;
 if(panelUI.data?.workspaceId!==ws().id)return pnLoad();
 pnMount()
}
async function panelCommand(command,taskId=''){
 const d=panelUI.data;
 if(panelUI.busy||!d?.canEdit||d.workspaceId!==ws().id)return false;
 const body={requestId:uid(),workspaceId:ws().id,workspaceRevision:d.workspaceRevision,revision:d.revision,command};
 const key=JSON.stringify([d.workspaceId,d.revision,command]);
 if(panelUI.last?.key===key)body.requestId=panelUI.last.id;
 panelUI.last={key,id:body.requestId};panelUI.busy=true;
 const epoch=++panelUI.epoch;
 const form=$('.modal');if(form)form.setAttribute('aria-busy','true');
 if(command.op==='dispatch')toast('Donna is waiting for the selected specialists. You can check History for the receipt.');
 try{
  const r=await apiCall('/api/panels',{method:'POST',body});
  if(ws().id!==d.workspaceId||epoch!==panelUI.epoch)return false;
  panelUI.data=r;panelUI.last='';
  if(['createProject','editProject','reviewProject'].includes(command.op)){
   pnClear();panelUI.tab='teams';panelUI.filter=r.receipt.panelId||command.panelId||'';
  }
  if(['plan','createTask','dispatch','schedule','reuse'].includes(command.op)){
   panelUI.tab='work';panelUI.status='';panelUI.search='';
   if(command.panelId)panelUI.filter=command.panelId
  }
  if(command.op==='postNote'){pnClear();panelUI.tab='notes';panelUI.filter=command.panelId}
  if(command.op==='accept'){panelUI.filter='';panelUI.status=''}
  if(!form||form.isConnected){panelHome();if(taskId&&r.tasks.some(t=>t.id===taskId))showPanelTask(taskId)}
  else if(panelUI.active)pnMount();
  const label=command.op==='postNote'?'Shared with this panel':command.op==='closeNote'?'Note archived':r.receipt.replayed?'Already recorded':command.op==='schedule'?r.receipt.started.length+' reserved. No model called.':command.op==='plan'?'Donna planned the dependencies. Review the ready work.':command.op==='dispatch'?r.receipt.success+' drafts returned · '+r.receipt.failed+' need attention':'Saved · v'+r.revision;
  toast(label);return true
 }catch(e){
  if(e.status===409&&ws().id===d.workspaceId){
   const fresh=await apiCall('/api/panels?workspace='+encodeURIComponent(d.workspaceId)).catch(()=>null);
   if(fresh&&(fresh.revision!==d.revision||fresh.workspaceRevision!==d.workspaceRevision)){
    const updates=fresh.audit.slice(-2).map(e=>e.detail).join(' · ');
    const warning=`<div class="inline-note warn pn-conflict" role="alert">${esc('Board v'+d.revision+' / office v'+d.workspaceRevision+' is now board v'+fresh.revision+' / office v'+fresh.workspaceRevision+'. '+updates)} ${pnBtn('reload','Reload board')}</div>`;
    const target=$('.modal-content')||$('#panel-page');target?.querySelector('.pn-conflict')?.remove();target?.insertAdjacentHTML('afterbegin',warning);
   }
  }
  pnError(e.message);return false
 }finally{form?.removeAttribute('aria-busy');panelUI.busy=false}
}
function pnMount(msg=''){
 releaseRoadmap();
 if(!panelUI.active)return;
 const main=$('.main');if(!main)return;
 startPanelFeed();
 main.classList.add('pn-active');
 const d=panelUI.data;
 $$('.sidebar .nav-item').forEach(b=>b.classList.toggle('active',b.dataset.action===(panelUI.tab==='work'?'panel-work':'panels')));
 let el=$('#panel-page');
 if(!el){el=document.createElement('section');el.id='panel-page';main.prepend(el)}
 if(!d||d.workspaceId!==ws().id){el.innerHTML=`<h1>Agent panels</h1><p>${esc(msg||'Loading…')}</p>${pnBtn('reload','Refresh')} ${pnBtn('floor','Office floor')}`;return}
 const edit=d.canEdit,n=(states)=>d.tasks.filter(t=>states.includes(t.status)).length,used=n(['running','reserved']),ready=n(['ready']),blocked=n(['blocked','failed']),review=n(['review','offered']);
 const projects=d.panels.filter(x=>x.kind==='project').length;
 const offices=d.panels.length-projects;
 const all=[['','All offices & projects'],...d.panels.map(p=>[p.id,pnPanelName(p)])];
 el.innerHTML=`<div class="pn-head"><div><h1>Agent panels</h1><p>${esc(ws().name)} · ${offices} offices · ${projects} project${projects===1?'':'s'} · ${d.restricted} restricted office${d.restricted===1?'':'s'}</p></div><div class="pn-btns">${pnBtn('floor','Office floor','','floor')}${edit?pnBtn('project','New project','','plus')+pnBtn('add','New task','','plus','primary'):''}</div></div>
 <section class="pn-console">
 <div class="pn-director"><span class="pn-stamp">d</span><div><strong>Donna</strong><small>Office director</small></div></div>
 <div class="pn-indicators">
 ${[['ready',ready,'Ready'],['occupied',used+' / '+d.capacity,'Slots in use'],['blocked',blocked,'Blocked'],['review',review,'For review']].map(([k,num,label])=>`<button data-pn="metric" data-value="${k}"><strong>${num}</strong>${label}</button>`).join('')}
 </div><div class="pn-btns">${edit?pnBtn('plan','Plan with Donna','','spark','pn-mint'):pnBtn('export','Export board','','download')}${pnBtn('sync','Refresh','','clock','pn-ghost')}</div></section>
 <div class="pn-tabs" role="navigation" aria-label="Panel views">${Object.entries(pnTabs).map(([id,label])=>`<button data-pn="tab" data-value="${id}" aria-pressed="${panelUI.tab===id}">${label}</button>`).join('')}</div>
 <div class="pn-tools">${pnSelect('Filter panels','pn-filter',all,panelUI.filter)}
 ${['work','graph','roadmap'].includes(panelUI.tab)?pnSelect('Task state','pn-state',[['','All states'],['occupied','Slots in use'],['attention','For review'],['stuck','Blocked or failed'],...Object.entries(pnStatus)],panelUI.status):''}
 ${panelUI.tab!=='audit'?`<label class="pn-search">${icon('search',17)}<input id="pn-find" type="search" aria-label="Search panels and work" placeholder="Search ${({teams:'teams',notes:'notes',reports:'reports'})[panelUI.tab]||'tasks'}" value="${esc(panelUI.search)}"></label>`:''}
 <span class="pn-spacer"></span><span role="status" id="pn-live" class="br-live"></span>${panelUI.tab==='work'?pnBtn('legacy','Notes & activity','','queue'):''}
 ${panelUI.tab==='audit'?pnBtn('export','Export board','','download'):''}
 ${edit&&panelUI.tab==='work'?pnBtn('capacity','Capacity','','settings'):''}</div>
 <div id="pn-content"></div>
 <div class="pn-foot">Workspace ${esc(d.workspaceId.slice(-7))} &nbsp; · &nbsp; Board v${d.revision} &nbsp; · &nbsp; Office v${d.workspaceRevision}${d.canEdit?'':' · Read only'}${d.hiddenProjects?' · '+d.hiddenProjects+' inaccessible projects':''}</div>`;
 $('#pn-filter').onchange=e=>{panelUI.filter=e.target.value;panelUI.search='';pnMount()};
 if($('#pn-state'))$('#pn-state').onchange=e=>{panelUI.status=e.target.value;pnContent()};
 if($('#pn-find'))$('#pn-find').oninput=e=>{panelUI.search=e.target.value;pnContent()};
 pnContent()
}
function pnChip(name,i=0){return `<span class="pn-chip pn-c${i%5}" title="${esc(name)}">${esc(name.split(/\s+/).filter(w=>w!=='&').slice(0,2).map(n=>n[0]).join('').toUpperCase())}</span>`}
function pnGroups(){
 const d=panelUI.data;
 const items=d.panels.filter(p=>(!panelUI.filter||p.id===panelUI.filter)&&[p.name,pnCompany(p.company)?.name,...p.members.map(m=>m.name+' '+m.role+' '+m.skills.join(' '))].join(' ').toLowerCase().includes(panelUI.search.trim().toLowerCase()));
 function card(p,i){
  const tasks=d.tasks.filter(t=>t.panelId===p.id),busy=tasks.filter(t=>['reserved','running'].includes(t.status)).length;
  const m=p.members.find(m=>m.id===p.lead);
  const team=(p.seats||[]).map(s=>p.members.find(m=>m.id===s.id)).filter(Boolean);
  const scope=p.kind==='project'?pnCompany(p.company)?.name||'No home office':pnCompany(p.company)?.parentCompanyId?'Linked office':'Office';
  const col=pnCompany(p.company)?.color||'#7cbba3';
  return `<article class="pn-card" style="--team:${/^#[0-9a-f]{6}$/i.test(col)?col:'#7cbba3'}">
  <header><div class="pn-icon">${icon(p.kind==='project'?'layers':'building',23)}</div><div><small>${esc(scope)}</small><h3>${esc(p.name)}</h3></div>
  <button class="pn-link" data-pn="roster" data-value="${esc(p.id)}" aria-label="Inspect ${esc(p.name)}">${icon('people',19)}</button></header>
  <div class="pn-info">${p.review?`<span>${esc(p.reviewReason)}</span>`:`<span>Led by <b>${esc(m?.name||'Unassigned')}</b></span>
  <span class="pn-stack">${team.slice(0,4).map((x,j)=>pnChip(x.name,j)).join('')}${team.length>4?`<span class="pn-chip">+${team.length-4}</span>`:''}</span>`}</div>
  <div class="pn-workline"><span>${busy} active · ${tasks.length} tasks</span><span>${p.review?'Review scope':p.gaps.length?p.gaps.length+' staffing gaps':team.length+' on panel'}</span></div>
  ${panelReportLink(d,p)}
  <footer>${pnBtn('roster',p.review?'Check access':'Roster',p.id)}${p.review?'':pnBtn('panelQueue','Queue',p.id)}${d.canEdit&&!p.review?pnBtn('plan','Plan',p.id,'spark','pn-soft'):''}</footer></article>`
 }
 return ['project','office'].map(kind=>{
  const list=items.filter(p=>p.kind===kind);
  if(!list.length)return '';
  return `<h2 class="pn-section">${kind==='project'?'Project teams':'Office teams'} <small>${list.length}</small></h2><div class="pn-grid">${list.map(card).join('')}</div>`
 }).join('')||'<div class="pn-empty">No teams match this view. Change the search or selected panel.</div>'
}

function pnContent(){
 const d=panelUI.data,area=$('#pn-content');if(!d||!area)return;
 const tasks=pnTasks(),edit=d.canEdit;
 const empty=`<div class="pn-empty">${icon('queue',24)}<h3>${d.tasks.length?'No tasks match these filters':'What should this team deliver?'}</h3><p>${d.tasks.length?'Use another team or clear your search.':'Give Donna a goal to create a brief, parallel assignments and an independent review.'}</p>${d.tasks.length?pnBtn('clear','Clear filters'):edit?pnBtn('plan','Plan with Donna','','spark','primary'):''}</div>`;
 const persons=t=>`<span>${esc(pnName(pnPane(t.panelId),t.owner))}</span><small>Review · ${esc(pnName(pnPane(t.panelId),t.reviewer))}</small>`;
 const title=t=>`<strong>${esc(t.title)}</strong> <small>${esc(pnPanelName(pnPane(t.panelId)))}${t.version?' · v'+t.version:''}</small>`;
 const ids=new Map(d.tasks.map(t=>[t.id,t]));
 if(panelUI.tab==='roadmap')return pnRoadmap(area,d,tasks);
 if(panelUI.tab==='reports'){area.innerHTML=briefReceipts(d);return}
 if(panelUI.tab==='notes'){area.innerHTML=briefNotes(d);return}
 if(panelUI.tab==='teams'){area.innerHTML=briefRunLink(d)+pnGroups();return}
 if(panelUI.tab==='audit'){
  const entries=d.audit.filter(e=>!panelUI.filter||panelUI.filter===e.panelId||panelUI.filter===e.targetPanelId).sort((a,b)=>b.at.localeCompare(a.at));
  const runs=d.runs.filter(r=>r.ids.some(id=>tasks.some(t=>t.id===id))).slice().reverse();
  const spent=runs.reduce((a,r)=>a+(r.usage?.total_tokens||((r.usage?.input_tokens||0)+(r.usage?.output_tokens||0))),0);
  const wait=tasks.filter(t=>t.waitMs!=null).map(t=>t.waitMs);
  const elapsed=panelTimes(d.goals,tasks);
  area.innerHTML=`<div class="pn-activity"><b>${spent.toLocaleString()}</b> reported tokens${panelUI.filter?' across matching batches':''} &nbsp; · &nbsp; <b>${tasks.reduce((a,t)=>a+Math.max(0,t.version-1),0)}</b> revisions after v1 &nbsp; · &nbsp; <b>${wait.length?pnElapsed(wait.reduce((a,t)=>a+t,0)/wait.length):'—'}</b> mean wait
  ${elapsed.last==null?'':'<br>Latest goal took <b>'+pnElapsed(elapsed.last)+'</b> from planning to verification.'+(elapsed.prior==null?'':' Previous goal on this panel with the same specialties took <b>'+pnElapsed(elapsed.prior)+'</b>.')}</div>
  ${runs.length?`<h2 class="pn-section">Donna runs</h2><div class="pn-list">${runs.map(r=>`<div class="pn-event"><span>${esc(new Date(r.at).toLocaleString())}</span><div><strong>${r.finished?r.success+' returned · '+r.failed+' unresolved':'Unconfirmed · check the provider before retrying'}</strong><small>${esc(r.id)}</small></div><span>${r.ids.length} tasks</span></div>`).join('')}</div>`:''}
  <h2 class="pn-section">Recent changes</h2><div class="pn-list">${entries.map(e=>`<div class="pn-event"><span>${esc(new Date(e.at).toLocaleString())}</span><div><strong>${esc(e.detail)}</strong><small>${esc(pnPane(e.panelId)?.name||'Workspace')} · ${esc(e.op)}</small></div><span>${e.actor===cloud.user?.id?'You':esc(e.actor?.slice(-9))}</span></div>`).join('')||'<p class="pn-empty">No changes recorded yet.</p>'}</div>`;return
 }
 if(panelUI.tab==='graph'){
  const levels=new Map();
  function level(t){if(!t)return -1;if(!levels.has(t.id)){levels.set(t.id,0);levels.set(t.id,1+Math.max(-1,...t.depends.map(id=>level(ids.get(id)))))}return levels.get(t.id)}
  const lanes=new Map();for(const t of tasks){const l=level(t);if(!lanes.has(l))lanes.set(l,[]);lanes.get(l).push(t)}
  area.innerHTML=tasks.length?`<div class="pn-activity">Each column groups tasks at the same dependency depth. Open a task to inspect its inputs and required revisions.</div><div class="pn-graph">${[...lanes].sort(([a],[b])=>a-b).map(([l,rows])=>`<div class="pn-lane"><h3>${l?'Stage '+(l+1):'First steps'} <small>${rows.length}</small></h3>${rows.map(t=>`<button class="pn-node" data-pn="detail" data-value="${esc(t.id)}">${pnTag(t.status)}${title(t)}<span>${esc(pnName(pnPane(t.panelId),t.owner))} · ${t.estimate} min</span>${t.depends.length?`<small>Needs ${t.depends.map(id=>esc(ids.get(id)?.title.split(' · ')[0]||'Prior input')).join(' + ')}</small>`:''}<small>${t.downstream} downstream · ${t.priority} min path</small></button>`).join('')}</div>`).join('')}</div>`:empty;return
 }
 const waiting=tasks.filter(t=>t.status==='reserved').slice(0,4);
 area.innerHTML=`<div class="pn-head pn-sub"><h2>${tasks.length} deliverable${tasks.length===1?'':'s'}</h2><div class="pn-btns">
 ${edit&&tasks.length?pnBtn('schedule','Reserve ready work','','clock','',!tasks.some(t=>t.status==='ready')):''}
 ${edit&&waiting.length?pnBtn('run','Run '+waiting.length+' with Donna','','spark','primary'):''}</div></div>
 ${tasks.length?`<div class="pn-list"><div class="pn-row pn-label"><span>Deliverable</span><span>Owner & reviewer</span><span>Progress</span><span>Priority</span></div>${tasks.map(t=>`<button class="pn-row" data-pn="detail" data-value="${esc(t.id)}">
 <span>${title(t)}</span><span>${persons(t)}</span><span>${pnTag(t.status)}<small>${esc(t.inFlight?'Awaiting provider':t.reason|| (t.offer?'To '+(pnPane(t.offer.targetPanelId)?.name||'Unavailable'):t.depends.length+' inputs'))}</small></span><span>${t.priority} min<small>${t.downstream} downstream</small></span></button>`).join('')}</div>`:empty}`
}
function pnForm(title,sub,body,submit,save,init){
 const d=panelUI.data;
 modal(title,sub,`<form id="pn-form" class="pn-form">${body}<div role="alert" id="pn-error" hidden></div></form>`,pnBtn('cancel','Cancel')+`<button type="submit" form="pn-form" class="btn primary">${esc(submit)}</button>`,'pn-dialog');
 const form=$('#pn-form');
 form.onsubmit=async e=>{
  e.preventDefault();e.stopPropagation();
  if(panelUI.data!==d||ws().id!==d.workspaceId)return pnError('Reopen this form after changing workspaces.');
  const button=$('[form="pn-form"]');button.disabled=true;
  const data=new FormData(form);
  try{await save(Object.fromEntries(data),data)}catch(e){pnError(e.message)}finally{button.disabled=false}
 };
 init?.(form)
}
function pnRoster(id){
 const p=pnPane(id);if(!p)return;
 const d=panelUI.data;
 const seats=new Map((p.seats||[]).map(x=>[x.id,x.duty]));
 const rows=[...p.members].sort((a,b)=>Number(seats.has(b.id))-Number(seats.has(a.id))).map((m,i)=>`<div class="pn-person">${pnChip(m.name,i)}<div><b>${esc(m.name)}${seats.has(m.id)?' · '+esc(seats.get(m.id)):' · Alternate'}</b><small>${esc(m.role)} · ${esc(m.skills.map(k=>pnSkills[k]||k).join(', ')||'General')}</small><small>${esc(m.reason)}</small></div>${pnTag(m.available?(m.load?'Booked':'Eligible'):m.state)}</div>`).join('');
 modal(p.name,(p.kind==='project'?'Project team':'Office team')+' · '+p.id.slice(-10),`<div class="pn-form">
 ${p.review?`<div class="inline-note warn">${esc(p.reviewReason)}</div>`:''}
 ${p.kind==='project'?`<p>Home office · <b>${esc(pnCompany(p.company)?.name||'Choose a home')}</b></p><p>Contributors · ${esc(p.contributors.map(id=>pnCompany(id)?.name).join(', ')||'None')}</p>`:''}
 ${p.gaps.length?`<div class="inline-note warn">${esc(p.gaps.join(' · '))}</div>`:''}
 ${p.review?'':`<p>Donna ranks authorized staff by skill, availability, past approvals and active workload. Eligible members can take assignments.</p>${rows}`}
 <div id="pn-error" role="alert" hidden></div></div>`,pnBtn('cancel','Close')+(p.kind==='project'&&d.canEdit?pnBtn('project','Edit project',id,'settings'):'')+(p.review?(pnOwner()&&p.company?pnBtn('approve','Approve scope',id,'check','primary'):''):pnBtn('panelQueue','Work queue',id,'queue','primary')),'pn-dialog')
}
function pnProject(id=''){
 const p=pnPane(id),offices=panelUI.data.panels.filter(t=>t.kind==='office'),co=p?.company||pnPane(panelUI.filter)?.company||offices[0]?.company;
 if(!offices.length)return toast('Add an accessible office first.');
 pnForm(p?'Edit project':'New project',p?'Changing the name or team pauses access until an owner reviews the scope.':'One project has a single home panel. Invite contributor offices as needed.',
  pnField('Project name',`<input name="name" required maxlength="100" placeholder="e.g. Monsoon launch" value="${esc(p?.name)}">`)+
  pnField('Home office',pnSelect('Home office','company',offices.map(o=>[o.company,o.name]),co))+
  `<fieldset><legend>Contributor offices</legend>${offices.map(o=>`<label class="pn-check"><input type="checkbox" name="contributors" value="${esc(o.company)}" ${p?.contributors.includes(o.company)?'checked':''}>${esc(o.name)}</label>`).join('')}</fieldset>`,p?'Save for review':'Create project',
  (a,f)=>panelCommand({op:p?'editProject':'createProject',name:a.name,company:a.company,contributors:f.getAll('contributors'),panelId:p?.id}),form=>{
   const update=()=>{for(const c of $$('input[type=checkbox]',form)){c.disabled=c.value===form.company.value;c.parentElement.hidden=c.disabled;if(c.disabled)c.checked=false}};
   form.company.onchange=update;update()
  })
}
function pnChoosePanel(id){
 const arr=panelUI.data.panels.filter(p=>!p.review);
 if(!arr.length){toast('Choose an accessible team first.');return ''}
 return pnField('Assigned panel',pnSelect('Assigned panel','panelId',arr.map(p=>[p.id,pnPanelName(p)]),id||panelUI.filter))
}
function pnPlan(id){
 const choose=pnChoosePanel(id);if(!choose)return;
 pnForm('Plan with Donna','Donna creates a task graph locally. You review it before anyone starts.',choose+
 pnField('What should the team deliver?',`<textarea name="goal" maxlength="300" rows="3" required placeholder="Build a responsive gallery for the seasonal collection."></textarea>`)+
 `<fieldset><legend>Parallel assignments</legend>${[['design','Design & Art'],['code','Code & UI/UX'],['research','Research & Evidence']].map(([k,label])=>`<label class="pn-check"><input type="checkbox" name="lanes" value="${k}" ${k!=='research'?'checked':''}>${label}</label>`).join('')}</fieldset>
 <div class="inline-note">Yap Convertor clarifies the brief first. After approval, the selected specialists can work together. Operations & QA reviews the combined output. Tasks start with a 30-minute estimate that you can edit.</div>`,
 'Create plan',(a,f)=>panelCommand({op:'plan',goal:a.goal,panelId:a.panelId,lanes:f.getAll('lanes')}),form=>{
   const recommend=()=>{
    const p=pnPane(form.panelId.value);
    const selected=new Set((p.seats||[]).filter(s=>!['Review','Support'].includes(s.duty)).flatMap(s=>p.members.find(m=>m.id===s.id)?.skills||[]));
    const checks=$$('input[name=lanes]',form);
    const hasMatch=checks.some(c=>selected.has(c.value));
    for(const box of checks)box.checked=hasMatch?selected.has(box.value):box.value!=='research'
   };
   form.panelId.onchange=recommend;recommend()
  })
}
function pnAdd(){
 const choose=pnChoosePanel();if(!choose)return;
 pnForm('New task','Assign a deliverable or leave the owner open to flag a staffing gap.',choose+
 pnField('Deliverable','<input name="title" maxlength="180" required placeholder="What should change?">')+
 pnField('Required skill',pnSelect('Required skill','skill',[['','Any skill'],...Object.entries(pnSkills)],''))+
 '<div id="pn-people" class="pn-two"></div>'+
 pnField('Inputs and context','<textarea name="inputs" maxlength="1800" rows="2"></textarea>')+
 pnField('Acceptance checks','<textarea name="checks" maxlength="1200" rows="2" required placeholder="Which test or evidence proves this is complete?"></textarea>')+
 pnField('Files or assets · one path per line','<textarea name="assets" rows="2" placeholder="src/gallery.js"></textarea>')+
 pnField('Estimated minutes','<input name="estimate" type="number" min="1" max="43200" value="30" required>')+
 (panelUI.data.tasks.length?`<fieldset><legend>Depends on</legend>${panelUI.data.tasks.map(t=>`<label class="pn-check"><input type="checkbox" name="depends" value="${esc(t.id)}">${esc(t.title)} · ${esc(pnPane(t.panelId)?.name)}</label>`).join('')}</fieldset>`:''),
 'Create task',(a,f)=>panelCommand({...a,op:'createTask',estimate:Number(a.estimate),assets:a.assets.split(/\r?\n/).map(v=>v.trim()).filter(Boolean),depends:f.getAll('depends')}),form=>{
  const update=()=>{
   const m=pnPane(form.panelId.value).members.filter(a=>a.available);
   const opts=[['','Unassigned'],...m.map(a=>[a.id,a.name+' · '+(a.load?'Booked':a.role)])];
   const owner=m.find(a=>!form.skill.value||a.skills.includes(form.skill.value))?.id;
   const reviewer=(m.find(a=>a.id!==owner&&a.skills.includes('qa'))||m.find(a=>a.id!==owner))?.id;
   $('#pn-people').innerHTML=pnField('Owner',pnSelect('Owner','owner',opts,owner))+pnField('Reviewer',pnSelect('Reviewer','reviewer',opts,reviewer))
  };
  form.panelId.onchange=update;form.skill.onchange=update;update()
 })
}

function panelRun(ids){
 const models=cloud.credentials.filter(c=>['openai','custom','anthropic'].includes(c.provider));
 if(!models.length){toast('Add a model connection to run specialists.');openCloudConnections();return}
 const tasks=ids.map(id=>panelUI.data.tasks.find(t=>t.id===id));if(!tasks.every(t=>t?.status==='reserved'))return toast('Reserve ready tasks before dispatch.');
 const cap=c=>Math.min(1024,Number(c.extra.maxTokens)||1024);
 pnForm('Run with Donna','Review the assignments and model limits. This sends the selected tasks to your provider for drafting.',
  tasks.map(t=>`<div class="pn-review"><strong>${esc(t.title)}</strong><small>${esc(pnName(pnPane(t.panelId),t.owner))} · ${t.depends.length} approved inputs</small>${briefPacketPreview(t)}</div>`).join('')+
  pnField('Model',pnSelect('Model','credentialId',models.map(c=>[c.id,c.label+' · '+c.model+' · '+cap(c)+' output tokens each']),selectedCredential))+
  `<p>Each request includes the brief, acceptance checks, paths, approved inputs and up to six eligible notes from the same panel. Open Shared notes before confirming to check model context. Responses become drafts for human review. No files are executed.</p><label class="pn-check"><input required type="checkbox" name="confirmed">I approve ${ids.length} model call${ids.length===1?'':'s'} at my provider’s rates, including input tokens.</label>`,
  'Run selected tasks',a=>{const c=models.find(c=>c.id===a.credentialId);return panelCommand({op:'dispatch',credentialId:c.id,model:c.model,limit:cap(c),ids,confirmed:a.confirmed==='on'})})
}
function panelDraft(id){
 const t=panelUI.data.tasks.find(t=>t.id===id);if(!t)return;
 const p=pnPane(t.panelId),assigned=p.members.find(a=>a.id===t.owner);
 const value=['Donna, review this task and identify the next action.',pnPanelName(p),t.title,'Owner · '+(assigned?.name||'Unassigned'),'Reviewer · '+pnName(p,t.reviewer),t.inputs,'Acceptance checks · '+t.checks,'Current state · '+t.status+' v'+t.version,t.reason].filter(Boolean).join('\n\n');
 if(session('Donna').pending||session('Donna').draft&&!confirm('Replace Donna’s unsent draft?'))return;
 session('Donna').draft=value;managerChat('Donna')
}
const pnClick={
 'floor':pnFloor,'add':pnAdd,'legacy':()=>openQueue(),'cancel':()=>close(),
 'reload':async()=>{close();if(!cloud.ready)await refreshCloud();await pnLoad()},'sync':()=>pnLoad(),
 'project':pnProject,'roster':pnRoster,'plan':pnPlan,'detail':showPanelTask,
 'approve':id=>panelCommand({op:'reviewProject',panelId:id}),
 'office':id=>openPanels('teams','office-'+id),'panelQueue':id=>openPanels('work',id),
 'clear':()=>{pnClear();pnMount()},
 'metric':id=>{pnClear();panelUI.tab='work';panelUI.status=({blocked:'stuck',review:'attention'})[id]||id;pnMount()},
 'tab':id=>{panelUI.tab=id;panelUI.status='';panelUI.search='';pnMount()},
 'capacity':()=>pnForm('Parallel capacity','Reserved work and work in progress share this limit. A model batch is capped at four simultaneous calls.',pnField('Available slots',`<input type="number" min="1" max="32" value="${panelUI.data.capacity}" required name="capacity">`),'Save limit',a=>panelCommand({op:'capacity',capacity:Number(a.capacity)})),
 'schedule':()=>{
   if(panelUI.search||panelUI.status&&panelUI.status!=='ready')return toast('Clear the search and task status before reserving a batch.');
   panelCommand({op:'schedule',panelId:panelUI.filter||undefined})
 },
 'run':()=>panelRun(pnTasks().filter(t=>t.status==='reserved').slice(0,4).map(t=>t.id)),
 'export':()=>{
  const link=document.createElement('a');
  link.download='Daftar-board-v'+panelUI.data.revision+'.json';link.href=URL.createObjectURL(new Blob([JSON.stringify(panelUI.data,null,2)],{type:'application/json'}));
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1500)
 }
};
document.addEventListener('click',e=>{
 const b=e.target.closest('button[data-pn]');if(!b||b.disabled)return;
 const cb=pnClick[b.dataset.pn];if(typeof cb==='function')cb(b.dataset.value||'')
});
Object.assign(actions,{panels:()=>openPanels(),'panel-work':()=>openPanels('work'),floor:pnFloor});
const pnRender=render;
render=function(){
 pnRender();
 if(panelUI.active){
  if(panelUI.data&&panelUI.data.workspaceId!==ws().id){panelUI.data=null;pnClear();panelUI.tab='teams'}
  if(!panelUI.data||panelUI.data.workspaceRevision!==ws()._revision){pnMount();if(cloud.ready&&!cloud.saving&&!panelUI.busy)pnLoad()}
  else pnMount()
 }
};


function pnCoverage(w){
 const current=panelUI.data?.workspaceId===w.id?panelUI.data:null;
 const meta=cloud.directory?.find(c=>c.workspaceId===w.id);
 if(!meta&&!current)return w.companies.length+' offices · '+w.agents.length+' agents';
 const offices=current?current.panels.filter(p=>p.kind==='office').length:meta.offices;
 const projects=current?current.panels.length-offices:meta.projects;
 return offices+' office panels · '+projects+' project'+(projects===1?'':'s')+' · '+w.agents.length+' agents'
}

// Use only complete goals in the current view. A hidden input, withdrawn
// approval or active revision invalidates a comparison.
function panelTimes(goals,tasks){
 const byId=new Map(tasks.map(t=>[t.id,t])),completed=[];
 for(const g of goals){
  const rows=g.ids.map(id=>byId.get(id));
  if(!rows.length||rows.some(t=>!t||!['verified','offered'].includes(t.status)||!t.verifiedAt||t.version!==t.verification?.version))continue;
  const end=Math.max(...rows.map(t=>Date.parse(t.verifiedAt)));
  const ms=end-Date.parse(g.at);
  if(!Number.isFinite(ms)||ms<0)continue;
  completed.push({ms,end,panel:g.panelId,work:rows.map(t=>t.specialty).sort().join(',')});
 }
 completed.sort((a,b)=>b.end-a.end);
 const last=completed[0],prior=completed.slice(1).find(x=>x.panel===last.panel&&x.work===last.work);
 return {last:last?.ms,prior:prior?.ms};
}
function pnElapsed(ms){
 if(ms==null)return '—';
 if(ms<60000)return Math.round(ms/1000)+'s';
 if(ms<3600000)return Math.round(ms/6000)/10+' min';
 return Math.round(ms/360000)/10+' h';
}
