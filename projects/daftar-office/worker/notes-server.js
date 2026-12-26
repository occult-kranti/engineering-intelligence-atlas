// Shared panel notes live inside the same compare-and-swap board as tasks.
// Their text never goes into activity, personal memories or private chat.
// Only a separately opted-in subset can enter the specialist's task packet.
function noteScope(s,p) {
  const offices=s.workspace.data.companies;
  const team=[p.company,...(p.contributors||[]).slice().sort()].map(id=>{
    const office=offices.find(o=>o.id===id);
    return [id,office?.parentCompanyId||''];
  });
  const source=s.board.projects?.find(row=>row.id===p.id);
  const links=(source?.links||[]).map(x=>[x.id,x.company,x.department,x.supervisor]).sort((a,b)=>a[0].localeCompare(b[0]));
  return JSON.stringify([s.workspace.id,p.id,p.name,p.department||'',team,links]);
}
function noteField(value,limit,required=false) {
  if(value===undefined&&!required)return '';
  if(typeof value!=='string'||value.length>limit||(required&&!value.trim())||/[\u0000-\u0008\u000b-\u001f\u007f]/.test(value.replace(/\r\n?/g,'\n')))
    fail(400,'Use plain text of up to '+limit+' characters.');
  const str=value.trim().replace(/\r\n?/g,'\n');
  // Defense in depth for accidentally pasted credentials. Never fetch vault
  // data or chat text to populate a note. Treat note text as untrusted data.
  const check=str.normalize('NFKC').replace(/[\u200b-\u200f\ufeff]/g,'');
  const credentialPatterns=[
    /\bbearer\s+[\w+.~\/=\-]{8,}/i,
    /\b(?:sk-[\w-]{12,}|gh[pousr]_[\w]{10,}|github_pat_\w{10,}|xox[baprs]-[\w-]{8,}|AKIA[A-Z0-9]{16})\b/i,
    /-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----/i,
    /\b(?:authorization|cookie|password|passwd|(?:api|private)[ _-]?key|(?:access[ _-]?|refresh[ _-]?|auth[ _-]?)?token|client[ _-]?secret)\s*['"]?\s*[:=]\s*\S+/i,
    /https?:\/\/[^\s\/]+:[^\s\/]+@/i,
    /\beyJ[\w-]+\.eyJ[\w-]+\.[\w-]+/
  ];
  if(credentialPatterns.some(re=>re.test(check)))
    fail(400,'Remove credentials and private access details before sharing.');
  return str;
}
function noteView(s) {
  const keys=new Map(),tasks=new Map(s.projection.tasks.map(t=>[t.id,t]));
  const rows=[],notes=s.board.notes||[];
  const owner=['Owner','Co-owner'].includes(s.workspace.role);
  for(let i=notes.length-1;i>=0;i--){
    const n=notes[i];
    if(!s.allowed.has(n.panelId))continue;
    if(!keys.has(n.panelId)){
      const p=s.panels.find(p=>p.id===n.panelId&&!p.review);
      keys.set(n.panelId,p?noteScope(s,p):null);
    }
    if(!n.scope||keys.get(n.panelId)!==n.scope)continue;
    const t=tasks.get(n.taskId);
    if(n.taskId&&(!t||t.panelId!==n.panelId||(t.handoff?.id||'')!==n.transfer))continue;
    const stale=!!t&&(t.version!==n.version||t.owner!==n.owner||t.reviewer!==n.reviewer);
    const canClose=!n.closedAt&&(owner||s.workspace.role==='Editor'&&s.actor===n.actor);
    const {id,panelId,taskId,version,kind,body,next,shareWithAgents,at,closedAt,actor}=n;
    rows.push({id,panelId,taskId,version,kind,body,next,shareWithAgents,at,closedAt,actor,stale,canClose});
  }
  return rows;
}
function panelNoteCommand(s,cmd,user) {
  const p=s.panels.find(row=>row.id===cmd.panelId);
  if(!user?.id||user.id!==s.actor||!['Owner','Co-owner','Editor'].includes(s.workspace.role)||
     !p||p.review||!s.allowed.has(p.id))fail(403,'This panel is unavailable for writing.');
  const at=now(),actor=user.id,panelId=p.id;
  let note;
  if(cmd.op==='postNote'){
    if(!['brief','decision','blocker','handoff','result'].includes(cmd.kind))fail(400,'Choose a note type.');
    if(cmd.shareWithAgents!==undefined&&typeof cmd.shareWithAgents!=='boolean')fail(400,'Confirm how this note can be shared.');
    const taskId=cmd.taskId??'';
    if(typeof taskId!=='string')fail(400,'Choose a task in this panel.');
    const t=taskId?s.projection.tasks.find(t=>t.id===taskId&&t.panelId===panelId):null;
    if(taskId&&!t)fail(403,'Choose a task in this panel.');
    if(t&&(!Number.isInteger(cmd.version)||cmd.version!==t.version))fail(409,'The task revision changed. Review it before posting.');
    const body=noteField(cmd.body,1200,true),next=noteField(cmd.next,400);
    const openNotes=noteView(s).filter(n=>n.panelId===panelId&&!n.closedAt);
    const same=openNotes.find(n=>!n.stale&&n.kind===cmd.kind&&n.body===body&&n.next===next&&n.taskId===taskId&&n.shareWithAgents===(cmd.shareWithAgents===true));
    if(same)fail(409,'An identical note is already active on this panel.');
    if(openNotes.length>=50)
      fail(409,'Archive an active note on this panel before adding another.');
    note={id:newid(),panelId,taskId,kind:cmd.kind,body,next,at,actor,closedAt:'',
      version:t?.version??null,owner:t?.owner||'',reviewer:t?.reviewer||'',transfer:t?.handoff?.id||'',
      scope:noteScope(s,p),shareWithAgents:cmd.shareWithAgents===true};
    (s.board.notes??=[]).push(note);
  }else if(cmd.op==='closeNote'){
    const visible=noteView(s).find(n=>n.id===cmd.noteId&&n.panelId===panelId);
    if(!visible)fail(403,'Note unavailable.');
    if(visible.closedAt)fail(409,'This note is already archived.');
    if(!visible.canClose)fail(403,'Only the author or a workspace owner can archive a note.');
    note=s.board.notes.find(n=>n.id===visible.id);
    note.closedAt=at;
    note.closedBy=actor;
  }else fail(400,'Unknown note operation.');
  s.board.audit.push({at,actor,panelId,op:cmd.op,taskId:note.taskId,noteId:note.id,
    detail:(cmd.op==='postNote'?'Shared a ':'Archived a ')+note.kind+' note.'});
  return {panelId,noteId:note.id};
}
function taskContext(t,s,visibleNotes) {
  if(!s.allowed.has(t.panelId))return [];
  const panel=s.panels.find(p=>p.id===t.panelId&&!p.review);
  const task=s.projection.tasks.find(row=>row.id===t.id&&row.panelId===t.panelId);
  if(!panel||!task||task.owner!==t.owner||task.version!==t.version||
    !panel.members.some(m=>m.id===t.owner&&m.available!==false))return [];
  const context=[];
  for(const n of visibleNotes??noteView(s)){
    if(n.panelId!==t.panelId||!n.shareWithAgents||n.stale||n.closedAt||n.taskId&&n.taskId!==t.id)continue;
    const {id,at,version,kind,body,next}=n;
    const entry={id,at,version,kind,body,next};
    if(JSON.stringify([...context,entry]).length>3600)continue;
    context.push(entry);
    if(context.length===6)break;
  }
  return context;
}
