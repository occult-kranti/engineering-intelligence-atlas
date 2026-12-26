// Donna's operational reviews are distinct from personal workspace edits and
// provider jobs. Access to the private site alone never enables the service.
async function officeRunView(env,s){
 const row=await env.DB.prepare('SELECT * FROM office_runs WHERE workspace_id=? ORDER BY created_at DESC LIMIT 1').bind(s.workspace.id).first();
 if(!row)return null;
 const run=JSON.parse(row.data);
 const valid=[];
 for(const job of run.jobs){
  const p=s.panels.find(p=>s.allowed.has(p.id)&&p.id===job.panelId);
  if(!p || job.scope!==await bridgeHash(noteScope(s,p)))continue;
  const {scope,...item}=job;
  valid.push(item);
 }
 return {id:row.run_id,revision:row.revision,at:row.created_at,
   floorRevision:row.floor_revision,boardRevision:row.board_revision,
   changed:row.floor_revision!==s.workspace.revision||row.board_revision!==s.revision,jobs:valid};
}

async function inspectAuthorizedPanels(s){
 const list=s.panels.filter(p=>s.allowed.has(p.id));
 const tasks=[];
 // Bound concurrency while preserving the panel list's deterministic order.
 for(let i=0;i<list.length;i+=4){
  tasks.push(...await Promise.all(list.slice(i,i+4).map(async p=>{
   const report=await inspectOffice(s,p);
   return {id:newid(),panelId:p.id,kind:p.kind,scope:await bridgeHash(noteScope(s,p)),
    issuedAt:now(),report,lead:p.members.find(m=>m.id===p.lead)?.skills[0]||'',
    seats:p.seats.map(m=>m.duty),gaps:p.gaps,stage:'assigned'};
  })));
 }
 return tasks;
}

// Only the operational view of explicitly pinned scopes is used. Exclude
// messages, notes, credentials, personal content, artifacts and task briefs.
async function officeRunState(env,grant,wid){
 if(!isID(wid)||!Object.hasOwn(grant.scopes,wid))fail(403,'Outside the run scope.');
 const w=await env.DB.prepare(`SELECT id,owner_id,revision,
   json_extract(data,'$.companies') AS companies, json_extract(data,'$.agents') AS agents,
   json_extract(data,'$.officeManagers') AS managers,json_extract(data,'$.subManagers') AS subs
   FROM workspaces WHERE id=?`).bind(wid).first();
 if(!w||grant.scopes[wid]!==w.owner_id)fail(403,'Workspace ownership changed.');
 const data={id:wid,companies:JSON.parse(w.companies),agents:JSON.parse(w.agents||'[]'),subManagers:JSON.parse(w.subs||'[]')};
 if(w.managers)data.officeManagers=JSON.parse(w.managers);
 const row=await env.DB.prepare(`SELECT revision,json_extract(data,'$.projects') AS projects,
  json_extract(data,'$.capacity') AS capacity FROM panel_boards WHERE workspace_id=?`).bind(wid).first();
 const board=emptyPanelBoard();
 if(row){
  board.projects=JSON.parse(row.projects||'[]');board.capacity=row.capacity;
  // Enumerate metadata only, without reading artifacts or task notes.
  const tasks=await env.DB.prepare(`SELECT json_object('id',t.value->>'id','panelId',t.value->>'panelId',
    'offer', json_remove(t.value->'offer','$.next','$.risks'),'visibleFrom',t.value->>'visibleFrom',
    'assets',json(t.value->'assets'),'status',t.value->>'status','owner',t.value->>'owner','reviewer',t.value->>'reviewer',
    'skill',t.value->>'skill','version',t.value->>'version','estimate',t.value->>'estimate',
    'createdAt',t.value->>'createdAt','depends',json(t.value->'depends'),
    'approval',t.value->>'$.verification.version','author',t.value->>'$.versions[#-1].author',
    'originalAuthor',t.value->>'$.versions[#-1].originalAuthor','inputs',json(t.value->'$.versions[#-1].inputVersions')) AS meta
    FROM panel_boards b,json_each(b.data,'$.tasks') t WHERE b.workspace_id=? AND b.revision=?`).bind(wid,row.revision).all();
  board.tasks=tasks.results.map(item=>{
   const {inputs,approval,author,originalAuthor,...t}=JSON.parse(item.meta);
   const versions=t.version?[{version:t.version,author,originalAuthor,inputVersions:inputs||[]}]:[];
   return {...t,assets:t.assets||[],versions,verification:approval?{version:approval}:null};
  });
 }
 const roster=await panelRoster(data,board,null,'donna-operations');
 const {panels}=roster,allowed=new Set(panels.filter(p=>!p.review).map(p=>p.id));
 return {workspace:{id:wid,revision:w.revision,data},board,revision:row?.revision||0,roster,panels,allowed,
  projection:await panelEngine(board,panels,null,'donna-operations')};
}
async function runOfficeService(req,env){
 if(!env.DONNA_OFFICE_RUN||req.method!=='POST'||req.headers.has('Origin')||req.headers.has('oai-authenticated-user-id'))fail(403,'Service unavailable.');
 const grant=JSON.parse(env.DONNA_OFFICE_RUN);
 const provided=req.headers.get('X-Office-Run');
 if(!provided||!Number.isFinite(grant.expires)||Date.now()>=grant.expires||
   !isID(grant.id)||!grant.key||await bridgeHash(provided)!==await bridgeHash(grant.key))fail(403,'Run unavailable.');
 const raw=await req.text();
 if(raw.length>60000)fail(413,'Split the batch.');
 let b;try{b=JSON.parse(raw)}catch{fail(400,'Use JSON.')}
 const {workspaceId:wid,op}=b;
 const s=await officeRunState(env,grant,wid);
 const {workspace,revision}=s;
 const existing=await env.DB.prepare('SELECT * FROM office_runs WHERE workspace_id=? AND run_id=?').bind(wid,grant.id).first();
 const guard=' FROM workspaces WHERE id=? AND revision=? AND COALESCE((SELECT revision FROM panel_boards WHERE workspace_id=?),0)=?';
 const pins=[wid,workspace.revision,wid,revision];
 if(!existing&&op==='start'){
  const jobs=await inspectAuthorizedPanels(s);
  const at=now();
  const data=JSON.stringify({jobs});
  const write=await env.DB.prepare('INSERT OR IGNORE INTO office_runs(workspace_id,run_id,floor_revision,board_revision,revision,data,created_at) SELECT ?,?,?,?,1,?,?'+guard)
    .bind(wid,grant.id,workspace.revision,revision,data,at,...pins).run();
  if(!write.meta.changes)fail(409,'Read the current run before retrying.');
 }else if(!existing)fail(404,'No assignment scan for this scope.');
 else if(op==='deliver'||op==='review'){
  if(existing.floor_revision!==workspace.revision||existing.board_revision!==revision)fail(409,'Scope changed. Refresh the assignment.');
  const run=JSON.parse(existing.data);
  if(!Array.isArray(b.entries)||!b.entries.length||b.entries.length>32)fail(400,'Choose one to 32 assignments.');
  let changed=false;
  for(const entry of b.entries){
   const job=run.jobs.find(j=>j.id===entry.id);
   if(!job||!s.allowed.has(job.panelId))fail(403,'Unknown assignment.');
   const panel=s.panels.find(p=>p.id===job.panelId);
   if(!panel||job.scope!==await bridgeHash(noteScope(s,panel)))fail(409,'Assignment changed.');
   if(!grant.agents.includes(entry.agent))fail(403,'Unknown specialist.');
   const message={agent:entry.agent,body:noteField(entry.body,1200,true),next:noteField(entry.next,400,true)};
   const field=op==='deliver'?'delivery':'review';
   if(op==='review'){
    if(!job.delivery||job.delivery.hash!==entry.hash||job.delivery.agent===entry.agent)fail(409,'Require an independent review of the exact delivered revision.');
    if(!['accepted','changes'].includes(entry.outcome))fail(400,'Record a review outcome.');
    Object.assign(message,{input:entry.hash,outcome:entry.outcome});
   }
   const hash=await bridgeHash(JSON.stringify([wid,grant.id,job.id,message]));
   if(job[field]?.hash===hash)continue;
   if(job[field]||existing.revision!==b.revision)fail(409,'Read the latest receipt before submitting a different result.');
   job[field]={...message,at:now(),hash};
   job.stage=op==='deliver'?'review':entry.outcome;
   changed=true;
  }
  if(changed){
   const write=await env.DB.prepare('UPDATE office_runs SET data=?,revision=revision+1 WHERE workspace_id=? AND run_id=? AND revision=? AND EXISTS(SELECT 1'+guard+')')
    .bind(JSON.stringify(run),wid,grant.id,b.revision,...pins).run();
   if(!write.meta.changes)fail(409,'A different writer completed first.');
  }
 }else if(!['read','start'].includes(op))fail(400,'Unknown operation.');
 const run=await officeRunView(env,s);
 // Only generated deliverables and team-level summaries return to the coordinator.
 return {run,restricted:s.roster.restricted,review:s.panels.filter(p=>p.review).length,hidden:s.roster.hiddenProjects};
}
