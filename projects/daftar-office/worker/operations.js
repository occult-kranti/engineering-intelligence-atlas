// Read the authorized projection only. This is a point-in-time coordination
// check, independent of dispatch, verification and any previous audit.
async function inspectOffice(s,p) {
  const team = s.panels.find(row=>row.id===p?.id && !row.review && s.allowed.has(row.id));
  if (!team) fail(403,'Review the panel scope before inspecting assignments.');
  const office = s.workspace.data.companies.find(c=>c.id===team.company);
  if (!office || !validManagerScope(s.workspace.data,team) ||
      team.contributors.some(company=>!validManagerScope(s.workspace.data,{company})))
    fail(403,'Review the home office and contributor access.');
  // Never copy a brief, path, chat, task title or personal note to the report.
  const label = (str,fallback) => typeof str==='string' &&
    /^[\p{L}\p{M}\p{N} ,.&'’()\/-]{1,50}$/u.test(str) && str.trim() &&
    !/\b(?:password|bearer|secret|token|api key|sk-|ghp-|https?\/)|[a-z0-9]{19}/i.test(str)
      ? str.trim() : fallback;
  const roles = {design:'design',code:'engineering',research:'research',qa:'QA',yap:'brief'};
  const members = new Map(team.members.map(m=>[m.id,m]));
  const member = id=>label(members.get(id)?.name,'the assigned specialist');
  const visible = s.projection.tasks.filter(t=>s.allowed.has(t.panelId));
  const byId = new Map(visible.map(t=>[t.id,t]));
  const occupied = t=>t.status==='reserved'||t.status==='running';
  const approved = t=>!!t && (t.status==='verified'||t.status==='offered') &&
    !!t.version && t.verification?.version===t.version;
  const busy = new Map();
  for (const t of visible) if (occupied(t) && t.owner)
    busy.set(t.owner,(busy.get(t.owner)||0)+1);
  const tasks = visible.filter(t=>t.panelId===team.id)
    .sort((a,b)=>b.priority-a.priority || b.downstream-a.downstream ||
          a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  const available = team.members.filter(m=>m.available && !busy.has(m.id));
  const counts = {tasks:tasks.length,ready:0,reserved:0,running:0,review:0,reviewReady:0,
    verified:0,offered:0,failed:0,blocked:0,paused:0,missingOwners:0,missingReviewers:0,
    missingSpecialties:0,doubleBooked:0,waitingForInputs:0,crossPanelInputs:0,
    gaps:team.gaps.length,capacity:s.projection.capacity,staff:members.size,available:available.length};
  const duplicate = new Set();
  const missing = new Set(team.gaps.map(g=>/^Missing (design|code|yap|research|qa) specialist$/.exec(g)?.[1]).filter(Boolean));
  const lead = members.has(team.lead)?member(team.lead):'Donna';
  let priority=Infinity, next='';
  function suggest(rank,action) {
    if (rank<priority) {priority=rank; next=action;}
  }
  if (!members.has(team.lead)) suggest(3,'Donna should appoint a lead with access to the entire panel.');
  for (const t of tasks) {
    counts[t.status]++;
    const role = roles[t.skill] || 'delivery';
    const key = role+' task '+t.id.slice(-8);
    if (approved(t)) {
      if (t.status==='offered') suggest(7,'Confirm acceptance or decline of '+key+' v'+t.version+' before transferring ownership.');
      continue;
    }
    const author=members.get(t.owner), reviewer=members.get(t.reviewer);
    const version=t.versions.at(-1);
    const ownerOK=!!author?.available && (!t.skill || author.skills.includes(t.skill));
    const reviewerOK=!!reviewer?.available && reviewer.id!==t.owner &&
      (t.status!=='review'||(version?.author!==reviewer.id&&version?.originalAuthor!==reviewer.id));
    if (!ownerOK) counts.missingOwners++;
    if (!reviewerOK) counts.missingReviewers++;
    if (t.skill && !team.members.some(m=>m.available && m.skills.includes(t.skill))) missing.add(t.skill);
    if (occupied(t) && busy.get(t.owner)>1) {
      duplicate.add(t.owner);
      suggest(0,'Check the active receipts and pause the overlapping reservation for '+key+' before dispatch.');
    }
    if (!ownerOK||!reviewerOK) {
      const replacement=available.find(m=>!ownerOK ? m.id!==t.reviewer && (!t.skill||m.skills.includes(t.skill)) :
        m.id!==t.owner && m.id!==version?.author && m.id!==version?.originalAuthor);
      suggest(2,(t.status==='running'?'Inspect the running job and pause it first. ':'')+
        'Choose '+(!ownerOK?'a qualified owner':'an independent reviewer')+' for '+key+'. '+
        (replacement?'Consider '+member(replacement.id)+'.':'Ask Donna for coverage.'));
    }
    const waiting=t.depends.some(id=>!approved(byId.get(id))) ||
      (t.status==='blocked'&&['Waiting for verified prerequisites.','Panel or input access needs review.'].includes(t.reason));
    if (waiting) counts.waitingForInputs++;
    counts.crossPanelInputs+=t.depends.filter(id=>byId.has(id)&&byId.get(id).panelId!==team.id).length;
    if (t.status==='failed') suggest(1,'Check the receipt and failure for '+key+' before retrying. Keep completed work intact.');
    else if (t.status==='review'&&ownerOK&&reviewerOK&&!waiting) {
      const current=version?.version===t.version && version.inputVersions.every(v=>
        approved(byId.get(v.taskId))&&byId.get(v.taskId).version===v.version);
      if (current) {
        counts.reviewReady++;
        suggest(4,member(t.reviewer)+' should compare '+key+' v'+t.version+' with the acceptance checks and record review evidence.');
      } else suggest(2,'Recheck access and exact input revisions for '+key+' before approval.');
    } else if (t.status==='reserved'&&!waiting&&ownerOK&&reviewerOK)
      suggest(5,'Check the reservation for '+key+' with '+member(t.owner)+' and confirm the delivery limits before starting.');
    else if (t.status==='ready') suggest(6,'Reserve '+key+' for '+member(t.owner)+' and confirm review with '+member(t.reviewer)+'.');
    else if (waiting) suggest(9,'Resolve the outstanding prerequisite approvals or access review for '+key+' before starting dependent work.');
    else if (t.status==='blocked') suggest(10,'Check current worker and file reservations before releasing '+key+' to the queue.');
    else if (t.status==='paused') suggest(11,'Check the reason for pausing '+key+' before returning it to the queue.');
    else if (t.status==='running') suggest(12,'Check the receipt for '+key+' with '+member(t.owner)+' before starting any replacement work.');
  }
  counts.doubleBooked=duplicate.size;
  counts.missingSpecialties=missing.size;
  const departments=office.departments.filter(d=>!team.department||d.id===team.department);
  const focus=departments.slice(0,3).map((d,i)=>label(d.name,'department '+(i+1))).join(', ');
  const topic=team.kind==='project'?label(team.name,'this project'):focus||'this office';
  if (missing.size) suggest(3,lead+' should arrange coverage for '+[...missing].map(k=>roles[k]).join(', ')+'.');
  if (team.members.filter(m=>m.available).length<2)
    suggest(3,'Add an available specialist and a separate reviewer before planning work.');
  if (!tasks.length) suggest(14,lead+' should agree on the first deliverable for '+topic+' and name an independent reviewer before reserving work.');
  if (!next) next=lead+' should confirm the next milestone and attach the latest approved revisions.';
  const desc=[
    'Lead '+(members.has(team.lead)?lead:'unassigned')+'. '+counts.available+' of '+counts.staff+' staff available without a reservation.',
    counts.ready+' ready, '+counts.reserved+' reserved, '+counts.running+' running, '+counts.blocked+' blocked, '+counts.failed+' failed, '+counts.paused+' paused.',
    counts.reviewReady+' of '+counts.review+' ready for review, '+counts.verified+' verified, '+counts.offered+' awaiting handoff.',
    counts.missingOwners+' owner gaps, '+counts.missingReviewers+' review gaps, '+counts.doubleBooked+' double bookings.',
    counts.waitingForInputs+' waiting on inputs, '+counts.crossPanelInputs+' dependencies across panels. Workspace limit of '+counts.capacity+' slots.',
    missing.size?'Missing specialties include '+[...missing].map(k=>roles[k]).join(', ')+'.':'',
    team.contributors.length?team.contributors.length+' contributing offices. Share only approved handoffs.':'',
    focus?'Department focus includes '+focus+'.':''
  ];
  const headline=(team.kind==='office'?'Office':'Project')+' · '+label(team.name,'Team')+' · '+counts.tasks+' task'+(counts.tasks===1?'':'s');
  return {headline,body:desc.filter(Boolean).join(' ').slice(0,850),next:next.slice(0,240),counts};
}
