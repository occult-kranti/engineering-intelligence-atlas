// A written handoff carries context. Only the versioned task offer moves ownership.
const briefKinds={brief:'Brief',decision:'Decision',blocker:'Blocker',handoff:'Handoff',result:'Result'};
const fieldAgents={live_ops:'Operations review',brief_exchange:'Briefs & communication',roadmap_live:'Design & engineering'};
const briefDate=v=>new Date(v).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});
function visibleReceipts(d){
 return (d.officeRun?.jobs||[]).filter(j=>pnPane(j.panelId)&&(!panelUI.filter||panelUI.filter===j.panelId));
}
function briefRunLink(d){
 const jobs=visibleReceipts(d);
 if(!jobs.length)return '';
 const count=jobs.filter(j=>j.stage==='accepted').length;
 return `<div class="br-latest"><div><strong>Donna’s assignment review</strong>
 <span>${count} of ${jobs.length} accepted · ${esc(briefDate(d.officeRun.at))}</span></div>
 ${pnBtn('tab','View agent reports','reports','queue','pn-soft')}</div>`
}
function briefTimeline(j){
 const steps=[['Assignment check',j.issuedAt],['Delivery',j.delivery?.at],[j.stage==='changes'?'Changes requested':'Review',j.review?.at]];
 return `<ol class="br-track">${steps.map(([what,at],i)=>`<li class="${at?'br-done':''}"><i aria-hidden="true">${at?'✓':i+1}</i><span>${what}<small>${at?esc(new Date(at).toLocaleTimeString()):'Pending'}</small></span></li>`).join('')}</ol>`
}
function briefReceipts(d){
 const q=panelUI.search.trim().toLowerCase();
 const jobs=visibleReceipts(d).filter(j=>[j.report.headline,j.report.body,j.delivery?.body,j.review?.body,j.id].join(' ').toLowerCase().includes(q));
 const run=d.officeRun;
 if(!jobs.length)return `<div class="pn-empty">${run?'No reports match this view.':'No office review has been recorded in this workspace.'} ${run?pnBtn('clear','Clear filters'):''}</div>`;
 function content(x,role){
  if(!x)return '';
  return `<div class="br-entry"><b>${role} · ${esc(fieldAgents[x.agent]||x.agent)}</b><p>${esc(x.body)}</p><p><strong>Next step</strong> &nbsp;${esc(x.next)}</p></div>`
 }
 return `<div class="br-caption"><strong>Office review · ${esc(briefDate(run.at))}</strong><span>Floor v${run.floorRevision} · Board v${run.boardRevision} · Run ${esc(run.id.slice(-9))}</span></div>
 ${run.changed?'<p class="inline-note">Assignments may have changed since this check. Confirm the current roster before starting work.</p>':''}
 <div class="br-reports">${jobs.map((j,index)=>{
  const p=pnPane(j.panelId),accepted=j.stage==='accepted',c=j.report.counts;
  return `<details class="br-card" ${index===0?'open':''}><summary><span><strong>${esc(pnPanelName(p))}</strong><small>${c.available} of ${c.staff} eligible · ${c.tasks} board tasks · Receipt ${esc(j.id.slice(-8))}</small></span><span class="br-state ${accepted?'br-yes':''}">${accepted?'Accepted':j.stage==='changes'?'Changes requested':j.stage==='review'?'In review':'Assigned'}</span></summary>
  <div class="br-inset">${briefTimeline(j)}
   <div class="br-check"><strong>Donna</strong><p>${esc(j.report.body)}</p><p>${esc(j.report.next)}</p></div>
   ${content(j.delivery,'Delivery')}${content(j.review,'Independent review')}
   <details class="br-proof"><summary>Check receipt</summary><p>Assignment ${esc(j.id)}</p>
    ${j.delivery?`<p>Delivery SHA-256 <code>${esc(j.delivery.hash)}</code></p>`:''}
    ${j.review?`<p>Review SHA-256 <code>${esc(j.review.hash)}</code></p>
    <p>${j.delivery?.hash===j.review.input&&j.delivery.agent!==j.review.agent?'Reviewed input matches this delivery. The reviewer differs from the author.':'Recheck this receipt before relying on it.'}</p>`:''}</details>
   <div class="pn-btns">${d.canEdit&&accepted?pnBtn('attachResult','Use as background',j.id,'','primary')+pnBtn('planNext','Plan next step',j.id):''}
   ${pnBtn('notesFor','Shared notes',j.panelId)}</div></div></details>`
 }).join('')}</div>`
}
function briefNotes(d){
 const query=panelUI.search.trim().toLowerCase(),panels=new Map(d.panels.map(p=>[p.id,p]));
 const notes=(d.notes||[]).filter(n=>(!panelUI.filter||n.panelId===panelUI.filter)&&[panels.get(n.panelId)?.name,n.body,n.kind,n.next].join(' ').toLowerCase().includes(query));
 function card(n){
  const t=d.tasks.find(t=>t.id===n.taskId),p=panels.get(n.panelId);
  const state=n.closedAt?'Archived':n.stale?'Earlier assignment':n.shareWithAgents?'Agent context':'Panel only';
  return `<article class="br-card br-note"><header><span class="br-state" data-kind="${esc(n.kind)}">${briefKinds[n.kind]}</span><b>${esc(pnPanelName(p))}</b><span>${state}</span></header>
  <p>${esc(n.body)}</p>${n.next?`<p class="br-check"><strong>Next step</strong> &nbsp; ${esc(n.next)}</p>`:''}
  ${t?`<button class="br-ref" data-pn="detail" data-value="${esc(t.id)}">${esc(t.title)} · v${n.version}</button>`:''}
  <footer><small>${n.actor===cloud.user?.id?'You':'Workspace editor'} · ${esc(briefDate(n.at))}</small>
  <div class="pn-btns">${n.canClose?pnBtn('archiveNote','Archive',n.id):''}${d.canEdit&&!n.closedAt&&!n.stale?pnBtn('replyNote','Follow up',n.id):''}</div></footer></article>`
 }
 const active=notes.filter(n=>!n.closedAt),archived=notes.filter(n=>n.closedAt);
 return `<div class="br-caption"><div><strong>Shared notepad</strong><p>Choose a team, record what changed and name the next step. Sharing with a model is optional.</p></div>${d.canEdit?pnBtn('newNote','Write note','','add','primary'):''}</div>
 <div class="br-notes">${active.map(card).join('')||'<div class="pn-empty">No open notes in this view.</div>'}</div>
 ${archived.length?`<details class="br-archive"><summary>Archived notes (${archived.length})</summary><div class="br-notes">${archived.map(card).join('')}</div></details>`:''}`
}
function writeBrief({panelId,taskId,kind='brief',body='',next='',locked=false}={}){
 const d=panelUI.data,choose=pnChoosePanel(panelId);if(!choose)return;
 pnForm('Write a shared note','This goes to the chosen panel. Leave out private messages, passwords and keys.',
 choose+pnField('Message',pnSelect('Message','kind',Object.entries(briefKinds),kind))+
 pnField('Applies to','<select name="taskId" aria-label="Task"></select>')+
 pnField('Background or decision',`<textarea name="body" rows="6" required maxlength="1200">${esc(body)}</textarea>`)+
 pnField('Next action and owner',`<textarea name="next" rows="3" maxlength="400">${esc(next)}</textarea>`)+
 '<label class="pn-check"><input type="checkbox" name="shareWithAgents"> Include in matching model requests</label><p>Donna sends up to six recent eligible notes. Archived notes and outdated task revisions stay out. Writing a note never starts work or changes ownership.</p>',
 'Post note',async (a,f)=>{
  const t=d.tasks.find(t=>t.id===a.taskId);
  if(locked&&a.panelId!==panelId)return pnError('Keep the result with its own panel.');
  await panelCommand({op:'postNote',panelId:a.panelId,kind:a.kind,body:a.body,next:a.next,
   taskId:t?.id||'',version:t?.version,shareWithAgents:f.has('shareWithAgents')})
 },form=>{
  if(locked){form.panelId.disabled=true;const h=document.createElement('input');h.type='hidden';h.name='panelId';h.value=panelId;form.append(h)}
  const update=()=>{const pid=form.querySelector('select[name=panelId]').value;
   form.taskId.innerHTML=pnOptions([['','Entire panel'],...d.tasks.filter(t=>t.panelId===pid).map(t=>[t.id,t.title+' · v'+t.version])],taskId)};
  form.querySelector('select[name=panelId]').onchange=update;update()
 })
}
function briefJob(id){return panelUI.data.officeRun?.jobs.find(j=>j.id===id&&j.stage==='accepted')}
Object.assign(pnClick,{
 notesFor:id=>openPanels('notes',id),
 newNote:()=>writeBrief({panelId:panelUI.filter}),
 taskNote:id=>{const t=panelUI.data.tasks.find(t=>t.id===id);if(t)writeBrief({panelId:t.panelId,taskId:id,locked:true})},
 replyNote:id=>{const n=panelUI.data.notes.find(n=>n.id===id);
  if(n)writeBrief({panelId:n.panelId,taskId:n.taskId,kind:'result',body:'Follow-up to '+n.kind+' from '+briefDate(n.at)+'\n',locked:true})},
 archiveNote:id=>{const n=panelUI.data.notes.find(n=>n.id===id&&n.canClose);if(n)panelCommand({op:'closeNote',panelId:n.panelId,noteId:id})},
 attachResult:id=>{const j=briefJob(id);if(j)writeBrief({panelId:j.panelId,kind:'result',body:j.delivery.body,next:j.review.next,locked:true})},
 planNext:id=>{const j=briefJob(id);if(j){pnPlan(j.panelId);const field=$('#pn-form textarea[name=goal]');if(field)field.value=j.review.next.slice(0,300)}}
});

function panelReportLink(d,p){
 const job=d.officeRun?.jobs.find(j=>j.panelId===p.id);
 if(!job)return '';
 const label={assigned:'Assigned',review:'Review pending',accepted:'Accepted',changes:'Changes requested'}[job.stage];
 return '<button type="button" class="br-link" data-pn="panelReport" data-value="'+esc(p.id)+'"><span>Agent report</span><span>'+esc(label)+'</span></button>'
}
pnClick.panelReport=id=>{pnClear();panelUI.filter=id;panelUI.tab='reports';pnMount()};

function briefPacketPreview(t){
 const selected=(t.contextIds||[]).map(id=>panelUI.data.notes.find(n=>n.id===id)).filter(Boolean);
 if(!selected.length)return '<small>No notes attached</small>';
 return `<details class="br-proof"><summary>${selected.length} shared note(s) included</summary>${selected.map(n=>`<p><b>${briefKinds[n.kind]}</b> ${esc(n.body)}</p><p>${esc(n.next)}</p>`).join('')}</details>`
}

// A single visibility-bound poll checks revisions only. Keep an open form
// and its base revision intact so another person's update never wins silently.
let feedTimer=null,feedPending=false,feedGeneration=0;
function stopPanelFeed(){
 clearTimeout(feedTimer);feedTimer=null;feedGeneration++
}
function startPanelFeed(){
 if(feedTimer!==null||feedPending||document.hidden||!panelUI.active||!panelUI.data)return;
 const g=feedGeneration;
 feedTimer=setTimeout(async()=>{
  feedTimer=null;feedPending=true;
  const d=panelUI.data;
  const valid=()=>g===feedGeneration&&panelUI.active&&panelUI.data===d&&d?.workspaceId===ws().id;
  const inform=msg=>{const label=$('#pn-live');if(label)label.textContent=msg};
  try{
   if(!valid()||panelUI.busy||cloud.saving||cloud.blocked||!cloud.ready||document.hidden)return;
   const signal=AbortSignal.timeout(12000);
   const res=await fetch('/api/panels?changes=1&workspace='+encodeURIComponent(d.workspaceId),{credentials:'same-origin',cache:'no-store',signal});
   if(!valid())return;
   if(res.status===401||res.status===403){
    stopPanelFeed();close();panelUI.data=null;panelUI.last='';pnMount('Workspace access changed. Refresh to sign in.');return
   }
   if(!res.ok)throw Error();
   const stamp=await res.json();
   if(!valid()||panelUI.busy)return;
   if(stamp.floor!==d.workspaceRevision){inform('Office changed · refresh workspace');return}
   if(stamp.board===d.revision&&stamp.receipt===(d.officeRun?d.officeRun.id+'/'+d.officeRun.revision:null)){
    inform('Up to date');return
   }
   if(activeModal||document.activeElement?.closest('#panel-page')||cloud.dirty.size){
    inform('New activity · refresh');return
   }
   const recent=await apiCall('/api/panels?workspace='+encodeURIComponent(d.workspaceId));
   if(valid()&&!panelUI.busy&&!activeModal&&!document.activeElement?.closest('#panel-page')){
    panelUI.data=recent;pnMount();inform('Updated just now')
   }
  }catch{if(valid())inform('Refresh to reconnect')}
  finally{feedPending=false;startPanelFeed()}
 },20000);
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopPanelFeed();else startPanelFeed()});
window.addEventListener('pagehide',stopPanelFeed);
window.addEventListener('pageshow',startPanelFeed);
