'use strict';
const vscode=acquireVsCodeApi();
const $=id=>document.getElementById(id);
let current=null,companyId='',kind=null,busy=false,scopeKey='',connectionUrl='',sizeNotice='';
const stored=vscode.getState?.();
const drafts=Object.create(null);
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const records=value=>Array.isArray(value)?value.filter(record):[];
function messageBytes(value){let bytes=0;for(let i=0;i<value.length;i++){const n=value.charCodeAt(i);if(n<128)bytes++;else if(n<2048)bytes+=2;else if(n>=0xd800&&n<=0xdbff&&i+1<value.length&&value.charCodeAt(i+1)>=0xdc00&&value.charCodeAt(i+1)<=0xdfff){bytes+=4;i++;}else bytes+=3;}return bytes;}
function briefWithinLimit(value){if(messageBytes(value)<=12000)return true;notice('This brief exceeds 12 KB. Shorten it before sending; your draft is preserved.',true);$('brief').focus();return false;}
function validSnapshot(value){return record(value)&&Array.isArray(value.companies)&&value.companies.every(row=>record(row)&&typeof row.id==='string')&&['employees','offices','departments','jobs'].every(key=>value[key]===undefined||Array.isArray(value[key]));}
if(stored?.drafts && typeof stored.drafts==='object')for(const [key,value] of Object.entries(stored.drafts).slice(-50))if(typeof key==='string' && key.length<2400 && typeof value==='string' && value.length<=12000)drafts[key]=value;
function saveDraft(){if(!scopeKey)return;drafts[scopeKey]=$('brief').value.slice(0,12000);while(Object.keys(drafts).length>50)delete drafts[Object.keys(drafts)[0]];vscode.setState?.({drafts});}
function selectDraft(next){if(next===scopeKey)return;saveDraft();scopeKey=next;$('brief').value=drafts[next]||'';}
const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);if(cls)n.className=cls;return n;};
const money=value=>typeof value==='number'?new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:3}).format(value):'—';
function send(message){vscode.postMessage({...message,...(companyId?{companyId}:{})});}
function notice(text,error=false){$('notice').textContent=text;$('notice').classList.toggle('error',error);}
function setBusy(value){busy=value;for(const b of document.querySelectorAll('form button,#panel,#manage-team,#creative-tools,.minor'))b.disabled=value;$('company').disabled=value;$('send').textContent=value?'Working…':kind==='cloud'?'Ask Donna via API':kind==='runtime'?'Save runtime brief':'Save desktop brief';}
function actionButton(label,type,id,operation){const b=node('button',label,'minor');b.disabled=busy;b.onclick=()=>{if(busy)return;setBusy(true);send({type,id,operation});};return b;}
function row(title,meta){const card=node('article',undefined,'card');card.append(node('h3',title),node('p',meta,'muted'));return card;}
function fill(id,items,empty){$(id).replaceChildren(...(items.length?items:[node('p',empty,'muted')]));}
function render(){
  if(!current)return;
  if(sizeNotice&&$('notice').textContent===sizeNotice)notice('');sizeNotice='';
  const limited=[];
  const bound=(values,maximum,label)=>{if(values.length>maximum)limited.push(label+' '+maximum+' of '+values.length);return values.slice(0,maximum);};
  const companies=records(current.companies),allEmployees=records(current.employees);
  const company=companies.find(c=>c.id===companyId);
  $('studio-links').hidden=kind!=='cloud';
  const companyChoices=bound(companies,200,'companies');if(company&&!companyChoices.includes(company))companyChoices[companyChoices.length-1]=company;
  $('company').replaceChildren(...companyChoices.map(c=>{const o=node('option',c.name);o.value=c.id;o.selected=c.id===companyId;return o;}));
  const budget=current.budget;
  $('budget').textContent=budget?`${money(budget.committedUsd)} committed · ${money(budget.remainingUsd)} remaining${budget.warning?' · Budget warning':''}`:'Budget appears after desktop sync.';
  $('chat-mode').textContent=kind==='cloud'?'Server-backed Claude chat uses the shared cloud allocation. Office controls wait for desktop sync.':kind==='runtime'?'Briefs save in the connected runtime. Saving a brief does not start provider work. Team commands apply in this runtime.':'Briefs save to your desktop. Create and authorize provider goals in the desktop Donna view.';
  const threads=records(current.chatThreads).filter(t=>t.scope?.kind==='company'&&t.scope.id===companyId);
  if(kind==='desktop'||kind==='runtime')renderMessages(threads.flatMap(t=>records(t.messages)).slice(-30));
  const staff=bound(allEmployees.filter(e=>e.companyId===companyId),500,'people');
  const offices=bound(records(current.offices).filter(o=>o.companyId===companyId),100,'offices');
  const allDepartments=bound(records(current.departments).filter(d=>d.companyId===companyId),200,'departments');
  const teams=[];
  for(const office of offices){const room=node('section',undefined,'room');room.append(node('h3',office.name));
    const departments=allDepartments.filter(d=>d.officeId===office.id);
    for(const dept of [...departments,{id:null,name:'Office staff'}]){
      const people=staff.filter(e=>e.officeId===office.id&&(e.departmentId||null)===dept.id);if(!people.length&&dept.id===null)continue;
      const section=node('section',undefined,'department');section.append(node('h4',dept.name));
      for(const e of people){const r=row(e.name,`${e.role} · ${e.status}`);if(e.status==='active'||e.status==='paused')r.append(actionButton(e.status==='active'?'Pause':'Resume','employee',e.id,e.status==='active'?'pause':'resume'));section.append(r);}if(!people.length)section.append(node('p','No employees assigned.','muted'));room.append(section);
    }teams.push(room);
  }fill('team',teams,'No office is registered for this company.');
  const jobs=records(current.jobs).filter(j=>j.companyId===companyId).slice(-20).reverse();
  fill('jobs',jobs.map(j=>{const r=row(j.goal,`${j.status} · ${money(j.usage?.costUsd)} ${j.costStatus||''}`);if(['queued','running','waiting-budget'].includes(j.status))r.append(actionButton('Pause','job',j.id,'pause'));else if(j.status==='paused')r.append(actionButton('Resume','job',j.id,'resume'));return r;}),'No queued work.');
  const groups=records(current.portfolio?.groups);
  const roadmap=bound(records(current.portfolio?.roadmap).filter(r=>r.scope?.kind==='global'||r.scope?.kind==='company'&&r.scope.id===companyId||r.scope?.kind==='group'&&groups.some(g=>g.id===r.scope.id&&Array.isArray(g.companyIds)&&g.companyIds.includes(companyId))),200,'roadmap items');
  fill('roadmap',roadmap.map(r=>{const owner=allEmployees.find(e=>e.id===r.ownerEmployeeId);const c=row(r.title,`${r.status} · ${owner?.name||'Owner unassigned'}`);if(r.description)c.append(node('p',r.description));if(r.evidence)c.append(node('p',r.evidence,'evidence'));return c;}),'No roadmap items for this scope.');
  fill('goals',bound(records(current.goals).filter(g=>g.companyId===companyId),200,'goals').map(g=>row(g.title,`${g.status} · ${g.steps?.length||0} steps · round ${g.iteration||0}`)),'No goals yet.');
  fill('panels',records(current.decisionPanels).filter(p=>p.companyId===companyId).slice(-8).reverse().map(p=>row(p.title,`${p.status} · ${Array.isArray(p.members)?p.members.length:0} experts · round ${p.round}/${p.maxRounds}`)),'No decision panels yet.');
  if(!company)notice('Selected company is unavailable.',true);
  else if(limited.length){sizeNotice='Large workspace: showing '+limited.join(', ')+'. Use Find company or Manage team for other records, or open the connected website.';notice(sizeNotice);}
}
function renderMessages(messages){fill('messages',records(messages).slice(-30).map(m=>{const el=node('article',undefined,`message ${m.role==='user'?'user':'assistant'}`);el.append(node('strong',m.role==='user'?'You':'Donna'),node('p',m.content||m.message||''));return el;}),'Your company conversation starts here.');}
for(const [id,type] of [['refresh','refresh'],['connect-desktop','connectDesktop'],['connect-cloud','connectCloud'],['connect-runtime','connectRuntime'],['disconnect','disconnect'],['open-website','openWebsite']])$(id).onclick=()=>send({type});
for(const button of document.querySelectorAll('[data-studio]'))button.onclick=()=>send({type:'openStudio',view:button.dataset.studio});
$('company').onchange=()=>{saveDraft();companyId=$('company').value;selectDraft(`${kind}|${connectionUrl}|${companyId}`);$('messages').replaceChildren();$('creative-state').textContent=kind==='runtime'?'Discovering tools for the selected company…':'Connect a headless runtime to discover tools and approved projects.';send({type:'company',id:companyId});};
for(const button of document.querySelectorAll('[data-tab]'))button.onclick=()=>{for(const b of document.querySelectorAll('[data-tab]'))b.setAttribute('aria-pressed',String(b===button));for(const id of ['chat','team','roadmap'])$(`tab-${id}`).hidden=id!==button.dataset.tab;};
$('chat-form').onsubmit=event=>{event.preventDefault();const content=$('brief').value.trim();if(!content||busy||!briefWithinLimit(content))return;setBusy(true);notice('Sending to the selected company…');send({type:'chat',content});};
$('brief').oninput=saveDraft;
$('manage-team').onclick=()=>{if(busy)return;setBusy(true);send({type:'manageTeam'});};
$('creative-tools').onclick=()=>{if(busy)return;setBusy(true);send({type:'creativeTools'});};
$('review-ownership').onclick=()=>send({type:'reviewOwnership'});
$('find-company').onclick=()=>{if(!busy)send({type:'chooseCompany'});};
$('brief').onkeydown=event=>{if(event.key==='Enter'&&(event.ctrlKey||event.metaKey)){event.preventDefault();$('chat-form').requestSubmit();}};
$('panel').onclick=()=>{if(busy)return;const task=$('brief').value.trim();if(!task){notice('Write the panel question in the brief first.',true);$('brief').focus();return;}if(!briefWithinLimit(task))return;setBusy(true);send({type:'panel',task,focus:$('panel-focus').value});};
window.addEventListener('message',event=>{const m=event.data;
  if(!record(m)||typeof m.type!=='string')return;
  if(m.type==='state'){
    if(typeof m.connected!=='boolean'||m.connected&&(!validSnapshot(m.snapshot)||!record(m.connection)||!['cloud','runtime','desktop'].includes(m.connection.kind)||typeof m.connection.url!=='string'||typeof m.selectedCompany!=='string')){notice('The workspace sent invalid display data. Showing the last loaded state; refresh before acting.',true);return;}
    $('connect').hidden=m.connected;$('workspace').hidden=!m.connected;kind=m.connection?.kind||null;connectionUrl=m.connection?.url||'';$('connection').textContent=m.connected?`${kind==='cloud'?'Cloud · explicit desktop sync':kind==='runtime'?'Headless runtime · live state':'Local desktop · live state'}${m.updatedAt?' · '+new Date(m.updatedAt).toLocaleString():''}`:'Not connected';$('creative-state').textContent=kind==='runtime'?'Discovering configured creative tools…':'Connect a headless runtime to discover tools and approved projects.';if(m.connected){current=m.snapshot;companyId=m.selectedCompany;selectDraft(`${kind}|${m.connection.url}|${companyId}`);if($('notice').classList.contains('error'))notice('');render();fill('ownership',records(m.ownership).filter(row=>row.kind==='global'||row.kind==='company').slice(0,2).map(row=>{const card=rowCard(row);return card;}),'Ownership is unavailable.');}else{selectDraft('');current=null;companyId='';}setBusy(busy);}
  if(m.type==='creativeState'&&m.companyId===companyId&&kind==='runtime'){
    if(m.error)$('creative-state').textContent=`Creative discovery unavailable: ${m.error}`;
    else {const inventory=m.inventory;const labels={blender:'Blender',unreal:'Unreal Engine',inkscape:'Inkscape',ffmpeg:'FFmpeg / ffprobe','adobe-photoshop':'Adobe Photoshop'};const tools=records(inventory?.tools).slice(0,16).map(tool=>`${labels[tool.id]||tool.id}: ${!tool.configured?'not configured':!tool.available?'unavailable':tool.id==='adobe-photoshop'?tool.remoteAuthVerified?'authentication verified':'configured — authentication unverified':'detected'}`);const active=records(inventory?.jobs).filter(job=>['queued','running'].includes(job.status)).length;$('creative-state').textContent=`${tools.join(' · ')||'No tools configured.'} · ${records(inventory?.projects).length} approved project(s) · ${active} queued or running task(s)`;}
  }
  if(m.type==='chatHistory'&&m.companyId===companyId)renderMessages(m.messages);
  if(m.type==='notice')notice(m.message);
  if(m.type==='error'){notice(m.message,true);if(current)$('connection').textContent='Connection or request failed · showing last loaded state';}
  if(m.type==='busy')setBusy(m.value===true);
  if(m.type==='chatSent'&&m.companyId===companyId){if($('brief').value.trim()===m.content){$('brief').value='';saveDraft();}notice(m.saved?kind==='runtime'?'Brief saved in runtime.':'Brief saved in desktop.':'Donna replied. Usage is recorded in the cloud ledger.');if(m.reply)renderMessages([{role:'user',content:m.content},{role:'assistant',content:m.reply}]);}
});
function rowCard(record){const card=row(`${record.assistantName} · ${record.kind==='global'?'global coordinator':'company assistant'}`,`${record.status} · ownership ${record.validOwner?'consistent':'needs repair'}`);card.append(node('p','Permanent ownership is separate from current execution and delegated grants.','muted'));return card;}
send({type:'ready'});
