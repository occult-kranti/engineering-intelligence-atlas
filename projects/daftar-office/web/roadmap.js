// Read the actual authorized board. Keep graph navigation independent of task state.
const roadmapView={workspace:'',goal:'',mode:'',resize:null};
function roadmapModel(all,rows){
 const byId=new Map(all.map(t=>[t.id,t])),visible=new Set(rows.map(t=>t.id));
 const next=new Map(),pending=new Map(),depth=new Map(),order=[];
 for(const t of all){next.set(t.id,[]);depth.set(t.id,1)}
 for(const t of all){
  const deps=t.depends.filter(id=>byId.has(id));
  pending.set(t.id,deps.length);
  if(!deps.length)order.push(t.id);
  for(const id of deps)next.get(id).push(t.id)
 }
 // Use all authorized inputs for stage numbers, even when filters hide a predecessor.
 for(const id of order)for(const child of next.get(id)){
  depth.set(child,Math.max(depth.get(child),depth.get(id)+1));
  pending.set(child,pending.get(child)-1);
  if(!pending.get(child))order.push(child)
 }
 if(order.length!==all.length)return null;
 const accepted=t=>t.status==='verified'||t.status==='offered';
 const cost=new Map(),path=new Map(),lanes=new Map();
 let first='',minutes=0;
 for(let i=order.length-1;i>=0;i--){
  const id=order[i];
  if(!visible.has(id))continue;
  const t=byId.get(id);
  let longest=0;
  for(const kid of next.get(id))if((cost.get(kid)||0)>longest){
   longest=cost.get(kid);path.set(id,kid)
  }
  const total=longest+(accepted(t)?0:t.estimate);
  cost.set(id,total);
  if(total>minutes){first=id;minutes=total}
 }
 for(const t of rows){
  const stage=depth.get(t.id);
  if(!lanes.has(stage))lanes.set(stage,[]);
  lanes.get(stage).push(t)
 }
 const critical=new Set();
 for(let id=first;id;id=path.get(id))critical.add(id);
 const edges=[];
 for(const t of rows)for(const id of t.depends)if(visible.has(id)){
  edges.push({from:id,to:t.id,hot:critical.has(id)&&path.get(id)===t.id})
 }
 const stages=Array.from(lanes.keys()).sort((a,b)=>a-b);
 return {edges,minutes,critical,visible,byId,lanes,stages,accepted};
}

// Show real home and contributor links even before a team creates its first goal.
function roadmapOffices(d,panels){
 const home=new Map(panels.filter(p=>p.kind==='office').map(p=>[p.company,p]));
 const projects=panels.filter(p=>p.kind==='project');
 const links=new Map();
 function link(key,p,role){
  if(!links.has(key))links.set(key,[]);
  links.get(key).push({p,role})
 }
 for(const p of projects){
  link(home.has(p.company)?p.company:'',p,'Home');
  for(const co of p.contributors||[])if(home.has(co)&&co!==p.company)link(co,p,'Contributor')
 }
 const q=panelUI.search.trim().toLowerCase(),filter=panelUI.filter;
 const match=p=>!q||[p.name,...p.members.map(m=>m.name)].join(' ').toLowerCase().includes(q);
 const related=new Map();
 for(const t of d.tasks){
  if(!related.has(t.panelId))related.set(t.panelId,[]);
  related.get(t.panelId).push(t)
 }
 function card(p,role){
  const tasks=related.get(p.id)||[];
  const lead=p.members.find(m=>m.id===p.lead)?.name||'No lead';
  const active=tasks.filter(t=>t.status==='running').length;
  return `<div class="rm-office"><div><span>${role}</span><h3>${esc(p.name)}</h3>
   <small>${p.review?'Access review needed':esc(lead)+' · '+tasks.length+(tasks.length===1?' task':' tasks')+(active?' · '+active+' running':'')}</small></div>
   <div class="pn-btns">${pnBtn('roster',p.review?'Check access':'Roster',p.id)}
   ${p.review?'':tasks.length?pnBtn('panelQueue','Queue',p.id):d.canEdit?pnBtn('plan','Plan',p.id,'','pn-soft'):''}</div></div>`
 }
 const cells=[];
 for(const [key,office] of [...home,['',null]]){
  const officeMatch=office&&(!filter||filter===office.id)&&match(office);
  const linksHere=(links.get(key)||[]).filter(({p})=>officeMatch||(!filter||filter===office?.id||filter===p.id)&&match(p));
  if(!officeMatch&&!linksHere.length)continue;
  cells.push(`<div class="rm-group">${office?card(office,'Office'):'<h3>Unlinked projects</h3>'}
  ${linksHere.length?`<ul>${linksHere.map(({p,role})=>`<li>${card(p,role)}</li>`).join('')}</ul>`:'<p>No linked projects</p>'}</div>`)
 }
 return cells.length?`<div class="rm-organigram">${cells.join('')}</div>`:`<div class="pn-empty">No matching links. ${pnBtn('clear','Clear filters')}</div>`
}

function releaseRoadmap(){
 roadmapView.resize?.disconnect();
 roadmapView.resize=null
}
function pnRoadmap(area,d,tasks){
 const view=roadmapView;
 releaseRoadmap();
 if(view.workspace!==d.workspaceId)Object.assign(view,{workspace:d.workspaceId,goal:'',mode:''});
 const showOffices=view.mode==='offices'||(!view.mode&&!d.tasks.length);
 // Match the outer controls to the data actually being filtered.
 const stateSelect=document.getElementById('pn-state'),search=document.getElementById('pn-find');
 if(stateSelect)stateSelect.hidden=showOffices;
 if(search){
  search.placeholder=showOffices?'Search offices, projects or people':'Search tasks';
  search.setAttribute('aria-label',search.placeholder)
 }
 const picker=`<div class="rm-mode" role="group" aria-label="Roadmap view">
  <button type="button" data-rm="work" aria-pressed="${!showOffices}">Task map</button>
  <button type="button" data-rm="offices" aria-pressed="${showOffices}">Office links</button></div>`;
 const frame=(heading,body)=>{
  area.innerHTML=`<div class="rm-shell"><div class="rm-title"><h2>${heading}</h2>${picker}</div>${body}</div>`;
  area.querySelector('.rm-mode').onclick=e=>{
   const mode=e.target.dataset.rm;
   if(!mode)return;
   view.mode=mode;view.goal='';
   if(panelUI.search||panelUI.status){panelUI.search='';panelUI.status='';pnMount()}
   else pnRoadmap(area,d,tasks);
   document.querySelector('.rm-mode [aria-pressed=true]')?.focus({preventScroll:true})
  }
 };
 const p=pnPane(panelUI.filter);
 const add=d.canEdit&&(!p||!p.review)&&d.panels.some(x=>!x.review)?pnBtn('plan','Plan with Donna',p?.id||'','spark','primary'):'';
 const empty=d.tasks.length?
  `<div class="pn-empty"><h3>No matching tasks</h3>${pnBtn('clear','Clear filters')} ${add}</div>`:
  `<div class="rm-start"><div><h3>No tasks yet</h3><p>Choose a team and give Donna a goal to map assignments and reviews.</p></div><div class="pn-btns">${pnBtn('tab','Team panels','teams')}${add}</div></div>`;
 if(showOffices){
  frame('Office and project assignments',(d.officeRun?briefRunLink(d):!d.tasks.length?empty:'')+roadmapOffices(d,d.panels));
  return
 }
 if(!tasks.length){frame('Delivery roadmap',empty);return}
 const goalIds=new Set(tasks.map(t=>t.goalId));
 const goals=d.goals.filter(g=>goalIds.has(g.id));
 if(!goals.some(g=>g.id===view.goal))view.goal='';
 const active=goals.find(g=>g.id===view.goal);
 const rows=active?tasks.filter(t=>t.goalId===active.id):tasks;
 const map=roadmapModel(d.tasks,rows);
 if(!map){frame('Delivery roadmap',`<div class="pn-empty">Review task dependencies before continuing. ${pnBtn('sync','Refresh')}</div>`);return}
 const {stages,lanes,accepted,visible,critical,minutes,edges,byId}=map;
 const verified=rows.filter(accepted).length;
 const blocked=rows.filter(t=>t.status==='blocked'||t.status==='failed').length;
 const duration=minutes>=60?Math.floor(minutes/60)+' h'+(minutes%60?' '+minutes%60+' min':''):minutes+' min';
 const labels=goals.map(g=>[g.id,(pnPane(g.panelId)?.name||'Team')+' / '+g.goal+' · '+g.id.slice(-5)]);
 const goalPicker=goals.length?pnSelect('Choose a goal','rm-goal',[['','All goals and standalone tasks'],...labels],view.goal):'';
 const stagePicker=stages.length>1?pnSelect('Go to stage','rm-jump',[['','Go to stage'],...stages.map(n=>[String(n),'Stage '+n+' · '+lanes.get(n).length])],''):'';
 const dense=edges.length>600;
 function card(t){
  const pr=pnPane(t.panelId),external=t.depends.filter(id=>!visible.has(id)).length;
  const title=active&&t.title.endsWith(' · '+active.goal.slice(0,125))?t.title.slice(0,-3-active.goal.slice(0,125).length):t.title;
  const needs=t.depends.map(id=>byId.get(id)).find(x=>x&&!accepted(x));
  const issue=t.reason||(t.status==='blocked'&&needs?'Waiting for '+needs.title:'');
  return `<button class="rm-task${critical.has(t.id)?' rm-critical':''}" type="button" data-pn="detail" data-value="${esc(t.id)}">
   <span class="rm-access">${critical.has(t.id)?'On the longest remaining path. ':''}${t.depends.length} prerequisites. </span>
   <span class="rm-line">${pnTag(t.status)}<small>${t.version?'v'+esc(t.version)+' · ':''}${esc(t.estimate)} min</small></span>
   <strong>${esc(title)}</strong><small>${esc(pr?pnPanelName(pr):'Panel unavailable')}</small>
   <span class="rm-owner">${esc(pnName(pr,t.owner))}<small>Review · ${esc(pnName(pr,t.reviewer))}</small></span>
   ${issue?`<span class="rm-issue">${esc(issue)}</span>`:''}
   ${external||dense?`<small>${t.depends.length} inputs${external?' · '+external+' outside view':''}</small>`:''}
   </button>`
 }
 const cols=stages.map(n=>{
  const items=lanes.get(n),count=items.filter(accepted).length;
  return `<section class="rm-lane" id="rm-step-${n}"><h3 tabindex="-1">Stage ${n} <small>${count} of ${items.length} verified</small></h3>
   <div class="rm-stack">${items.map(card).join('')}</div></section>`
 }).join('');
 const flat=stages.length===1;
 frame('Delivery roadmap',`<div class="rm-controls">${goalPicker}${stagePicker}</div>
  ${active?`<p class="rm-goal-title">${esc(active.goal)}</p>`:''}
  <div class="rm-bar"><div><progress aria-label="Verified tasks in view" value="${verified}" max="${rows.length}"></progress>
   <b>${verified} of ${rows.length} verified</b></div><span>${blocked} blocked or failed</span>
   ${minutes?`<span class="rm-key">Longest remaining path in view · ${duration} est.</span>`:''}</div>
   ${dense?'<p>Showing the longest path. Open a task to inspect every dependency.</p>':''}
   <div class="rm-window" tabindex="0" role="region" aria-label="Work stages and task dependencies">
   <div class="rm-map${flat?' rm-flat':''}${stages.length===2?' rm-duo':''}${Math.max(...stages.map(n=>lanes.get(n).length))>6?' rm-wide':''}">
   <svg class="rm-wires" aria-hidden="true"></svg>${cols}</div></div>`);
 const choice=area.querySelector('#rm-goal');
 if(choice)choice.onchange=()=>{
  view.goal=choice.value;pnRoadmap(area,d,tasks);
  area.querySelector('#rm-goal')?.focus({preventScroll:true})
 };
 const jump=area.querySelector('#rm-jump');
 if(jump)jump.onchange=()=>{
  if(!jump.value)return;
  const h=area.querySelector('#rm-step-'+Number(jump.value)+' h3');
  jump.value='';
  h?.focus({preventScroll:true});h?.scrollIntoView({block:'nearest',inline:'center'})
 };
 if(!flat&&edges.length)roadmapWires(area,dense?edges.filter(e=>e.hot):edges);
}

// Measure after flex layout so task lengths, zoom and mobile reflow preserve anchors.
function roadmapWires(area,edges){
 const canvas=area.querySelector('.rm-map'),svg=canvas.querySelector('.rm-wires');
 function draw(){
  if(!canvas.isConnected)return;
  const box=canvas.getBoundingClientRect();
  const vertical=getComputedStyle(canvas).flexDirection==='column';
  const point=new Map();
  for(const el of canvas.querySelectorAll('.rm-task')){
   const r=el.getBoundingClientRect();
   point.set(el.dataset.value,{left:r.left-box.left,right:r.right-box.left,y:(r.top+r.bottom)/2-box.top})
  }
  const ordinary=[],longest=[];
  for(const {from,to,hot} of edges){
   const a=point.get(from),b=point.get(to);
   if(!a||!b)continue;
   const x=a.right,y=a.y,end=b.left,z=b.y;
   let line;
   if(vertical){
    // Reserve separate outside tracks to keep lines away from text.
    const left=a.left-(hot?17:27);
    line=`M${a.left},${y} H${left+7} Q${left},${y} ${left},${y+7} V${z-7} Q${left},${z} ${left+7},${z} H${end-1}`
   }else if(end-x>95){
    // Skip-level inputs travel above the headers, never through another card.
    const rail=hot?7:13;
    line=`M${x},${y} H${x+17} V${rail} H${end-17} V${z} H${end-1}`
   }else{
    const mid=(x+end)/2;
    line=`M${x},${y} C${mid},${y} ${mid},${z} ${end-1},${z}`
   }
   (hot?longest:ordinary).push(`<path d="${line}" marker-end="url(#rm-${hot?'main':'sub'})"/>`)
  }
  const marker=(name,color)=>`<marker id="rm-${name}" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="10" refX="7" refY="5" orient="0"><path fill="${color}" d="M0 1L7 5L0 9Z"/></marker>`;
  svg.innerHTML=`<defs>${marker('sub','#7f9d98')}${marker('main','#14775f')}</defs><g fill="none" stroke-linejoin="round" stroke="#8ba9a3" stroke-width="1.6">${ordinary.join('')}</g><g fill="none" stroke-linejoin="round" stroke="#14775f" stroke-width="2.5">${longest.join('')}</g>`
 }
 draw();
 if(typeof ResizeObserver!=='undefined'){
  const obs=new ResizeObserver(()=>{
   if(canvas.isConnected)draw();
   else {obs.disconnect();if(roadmapView.resize===obs)roadmapView.resize=null}
  });
  obs.observe(canvas);
  roadmapView.resize=obs
 }
}
