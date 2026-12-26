async function panelDispatch(env,user,s,cmd,id,hash){
 const ids=cmd.ids;
 if(!cmd.confirmed||cmd.confirmed!==true||!Array.isArray(ids)||ids.length<1||ids.length>4||new Set(ids).size!==ids.length)fail(400,'Confirm up to four distinct reserved tasks.');
 const packets=ids.map(taskId=>{
  const t=s.projection.tasks.find(t=>t.id===taskId);
  if(!t||t.status!=='reserved')fail(409,'Reserve ready work first.');
  const packet=panelPacket(t,s);
  if(JSON.stringify(packet).length>18000)fail(413,'This packet is too large. Summarize the dependencies first.');
  return packet;
 });
 const c=await getCredential(env,user,cmd.credentialId);
 if(!['openai','anthropic','custom'].includes(c.provider))fail(400,'Choose a model in Connections.');
 const limit=Math.min(1024,Number(c.extra.maxTokens)||1024);
 if(c.model!==cmd.model||limit!==cmd.limit)fail(409,'The model settings changed. Confirm the current limits.');
 const run={id,ids,at:now(),model:c.model};
 for(const taskId of ids)await s.engine({op:'start',taskId});
 s.board.runs.push(run);s.board.runs=s.board.runs.slice(-100);
 const saved=await commitPanel(env,user,s,id,hash);
 if(saved.replayed)return saved;
 // No provider call before the atomic claim. A retry observes the existing
 // receipt whether the downstream provider returned successfully or not.
 const results=await Promise.allSettled(packets.map(packet=>panelProvider(c,packet,limit)));
 for(let n=0;n<4;n++){
  const state=await readPanelState(env,user,s.workspace.id,true);
  const job=state.board.runs.find(r=>r.id===id);
  if(!job||job.finished)fail(409,'Check the recorded job before retrying.');
  job.usage={};job.success=0;job.failed=0;
  for(const [i,taskId] of ids.entries()){
   const t=state.projection.tasks.find(v=>v.id===taskId);
   const bound=s.board.tasks.find(o=>o.id===taskId)?.reservationId;
   const live=state.board.tasks.find(o=>o.id===taskId);
   if(!bound||live?.reservationId!==bound||live.status!=='running'){job.failed++;continue}
   if(!t||t.status!=='running'||!state.allowed.has(t.panelId)){
    job.failed++;
    Object.assign(live,{status:'failed',reservationId:null,reason:'Scope changed during dispatch. Review permissions and the provider receipt before retrying.'});
    state.board.audit.push({at:now(),actor:user.id,op:'fail',taskId,panelId:live.panelId,detail:'Scope changed. Receipt discarded and slot released.'});
    continue;
   }
   const row=results[i];
   try{
    if(row.status!=='fulfilled'||JSON.stringify(panelPacket(t,state))!==JSON.stringify(packets[i]))throw Error();
    const {artifact,usage}=row.value;
    await state.engine({op:'submit',taskId,artifact,evidence:'Response received from '+c.model+' · '+id+'. Verify this work independently.',summary:'Donna specialist draft · '+c.model});
    for(const [k,v] of Object.entries(usage))job.usage[k]=(job.usage[k]||0)+v;
    job.success++;
   }catch{
    job.failed++;
    await state.engine({op:'fail',taskId,reason:'Delivery unconfirmed or context changed. Inspect provider activity before retrying.'});
   }
  }
  job.finished=now();
  try{return {...await commitPanel(env,user,state,newid(),hash),runId:id,success:job.success,failed:job.failed}}
  catch(e){if(e.status!==409||n===3)throw e}
 }
}
async function panelEndpoint(env,user,req,url,b){
 if(req.method==='GET'&&url.searchParams.get('changes')==='1'){
  const w=url.searchParams.get('workspace');
  if(!isID(w))fail(400,'Choose a workspace.');
  const row=await env.DB.prepare(`SELECT w.revision AS floor, coalesce(b.revision,0) AS board,
   (SELECT run_id||'/'||revision FROM office_runs WHERE workspace_id=w.id ORDER BY created_at DESC LIMIT 1) AS receipt
   FROM workspaces w LEFT JOIN panel_boards b ON b.workspace_id=w.id
   WHERE w.id=? AND (w.owner_id=? OR EXISTS(SELECT 1 FROM memberships m WHERE m.workspace_id=w.id AND m.email=?))`).bind(w,user.id,user.email).first();
  if(!row)fail(403,'Workspace access changed.');
  return row;
 }
 if(req.method==='GET')return panelProjection(env,user,url.searchParams.get('workspace'));
 if(req.method!=='POST')fail(405,'Use GET or POST.');
 const {requestId,workspaceId,revision,workspaceRevision,command:cmd}=b||{};
 if(!isID(requestId)||!cmd||typeof cmd.op!=='string'||JSON.stringify(cmd).length>48000)fail(400,'Provide a command and a valid request ID.');
 const s=await readPanelState(env,user,workspaceId,true);
 const hash=await bridgeHash(JSON.stringify(cmd));
 const prior=await previousPanelWrite(env,workspaceId,requestId,user,hash);
 if(prior)return panelProjection(env,user,workspaceId,prior);
 if(revision!==s.revision||workspaceRevision!==s.workspace.revision)fail(409,'The board or office has changed. Reload before applying this change.');
 if(s.board.runs.some(r=>!r.finished&&Date.parse(r.at)>Date.now()-180000))fail(409,'Wait for the current Donna batch to return. View activity before retrying.');
 const {panels,allowed,board}=s;
 if(cmd.panelId&&!['reviewProject','editProject'].includes(cmd.op)&&!allowed.has(cmd.panelId))fail(403,'This panel is unavailable or needs review.');
 if(cmd.taskId&&!s.projection.tasks.some(t=>t.id===cmd.taskId&&allowed.has(t.panelId)))fail(403,'Task unavailable.');
 if(cmd.depends&&(!Array.isArray(cmd.depends)||cmd.depends.some(id=>!s.projection.tasks.some(t=>t.id===id&&allowed.has(t.panelId)))))fail(400,'Choose accessible dependencies.');
 if(cmd.op==='dispatch')return panelProjection(env,user,workspaceId,await panelDispatch(env,user,s,cmd,requestId,hash));
 let result={};
 if(['createProject','editProject','reviewProject'].includes(cmd.op)){
  if(cmd.op!=='createProject'&&!panels.some(p=>p.id===cmd.panelId&&p.kind==='project'))fail(403,'Project unavailable.');
  if(cmd.op==='reviewProject'&&!['Owner','Co-owner'].includes(s.workspace.role))fail(403,'A workspace owner must approve the new scope.');
  if(cmd.op==='editProject'&&board.tasks.some(t=>(t.panelId===cmd.panelId||t.offer?.targetPanelId===cmd.panelId)&&['reserved','running','offered'].includes(t.status)))fail(409,'Resolve handoffs and pause active work before changing scope.');
  result=await panelRoster(s.workspace.data,board,cmd,user.id);
 }else if(['postNote','closeNote'].includes(cmd.op))result=panelNoteCommand(s,cmd,user);
 else if(cmd.op==='plan')result=await donnaPlan(s,cmd,user);
 else if(cmd.op==='reuse'){
  const t=s.projection.tasks.find(v=>v.id===cmd.taskId);
  const src=s.projection.tasks.find(v=>v.id===cmd.sourceId&&v.status==='verified');
  const v=src?.versions.find(a=>a.version===src.version);
  if(!t||!src||!v||s.board.notes?.some(n=>n.panelId===t.panelId&&n.shareWithAgents)||src.id===t.id||t.panelId!==src.panelId||t.status!=='ready'||t.depends.length||src.depends.length||
    JSON.stringify(panelPacket(t,s))!==JSON.stringify(panelPacket(src,s))||cmd.version!==src.version||cmd.hash!==v.hash)fail(409,'Verified input, version or permissions changed. Refresh and inspect both tasks.');
  await s.engine({op:'start',taskId:t.id});
  result=await s.engine({op:'submit',taskId:t.id,summary:'Reused verified work from '+src.id,evidence:'Source v'+src.version+' · '+v.hash,artifact:v.artifact});
 }else{
  if(!['createTask','editTask','capacity','schedule','start','pause','resume','fail','reassign','submit','verify','offer','decline','accept','rollback'].includes(cmd.op))fail(400,'Unknown panel command.');
  result=await s.engine(cmd);
 }
 const receipt=await commitPanel(env,user,s,requestId,hash);
 return panelProjection(env,user,workspaceId,{...receipt,noteId:result.noteId,createdId:result.createdId,panelId:result.panelId,started:result.started,goalId:result.goalId});
}
