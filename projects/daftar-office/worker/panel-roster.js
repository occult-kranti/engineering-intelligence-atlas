// Server-side projection. Never trust a panel, roster, score or actor supplied by a client.
// Manager labels are migration hints only. Persist their source IDs before accepting any work.
async function panelRoster(w, board, command, actor) {
  const offices = new Map(w.companies.filter(c => validManagerScope(w,{company:c.id})).map(c => [c.id,c]));
  const allManagers = managerRoster(w);
  const eligible = allManagers.filter(m => activeAssignment(w,m));
  const managerById = new Map(eligible.map(m => [m.id,m]));
  const normalize = s => s.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
  const nameKey = (home,name) => JSON.stringify([home, normalize(name)]);
  const hasHome = p => !p.company || offices.has(p.company);
  const missingScope = p => !hasHome(p) || p.contributors.some(id => !offices.has(id)) ||
    p.links.some(link => hiddenSources.has(link.id));
  const explicitYap = w.officeManagers?.some(m => m.id === 'om-yap');
  const hiddenSources = new Set(allManagers.filter(m => !managerById.has(m.id)).map(m => m.id));
  const sources = new Map();
  const ownerIds = new Set(allManagers.map(m=>m.id));
  // Only an uncustomized built-in profile can use the known HQ association.
  for (const m of eligible) {
    const name = m.project.trim();
    if (!name) continue;
    const implicitHQ = m.id === 'om-yap' && !explicitYap && w.companies.some(c=>c.id==='donna');
    if (implicitHQ && !offices.has('donna')) { hiddenSources.add(m.id); continue; }
    const company = implicitHQ ? 'donna' : m.company;
    sources.set(m.id,{id:m.id, name, company, department:m.department, supervisor:m.managerId||''});
  }

  const records = board.projects;
  const matched = new Set(), separated = new Set();
  const byName = new Map();
  function check(p,reason) { p.review=true; p.reviewReason=reason; }
  function track(p) {
    const key=nameKey(p.company,p.name);
    const prev=byName.get(key);
    if (prev && prev.id !== p.id) {
      check(prev,'Matching project names in this office. Choose distinct names.');
      check(p,'Matching project names in this office. Choose distinct names.');
    } else byName.set(key,p);
  }
  for (const p of records) {
    p.links ||= [];
    p.contributors ||= [];
    if (missingScope(p)) {
      for (const link of p.links) matched.add(link.id);
      continue;
    }
    // A manager can be moved, renamed or removed outside this board. Keep old
    // deliveries on the same ID and freeze access until an owner reviews the change.
    const next=p.links.map(link=>sources.get(link.id)).filter(Boolean);
    if (JSON.stringify(p.links)!==JSON.stringify(next)) {
      const keyOf=s=>nameKey(s.company,s.name);
      const movedTogether=next.length>0 && next.length===p.links.length &&
        next.every(link=>keyOf(link)===keyOf(next[0]));
      if (!p.custom && movedTogether) {
        p.company=next[0].company;
        p.name=next[0].name;
        p.contributors=p.contributors.filter(id=>id!==p.company);
      }
      // A single assignee leaving a shared label is a distinct project.
      // Never make the other assignees follow that person to another office.
      p.links=next.filter(link=>{
        const original=p.links.find(m=>m.id===link.id);
        if (keyOf(link)===keyOf(p) || (p.custom && keyOf(link)===keyOf(original))) return true;
        separated.add(link.id);
        return false;
      });
      check(p,'The original assignment changed. Review the home office and contributors.');
    }
    for (const link of p.links) matched.add(link.id);
    track(p);
  }

  // One group per normalized name and home. Keep the source key stable when
  // a second manager mentions the same project or a later edit changes its name.
  for (const source of [...sources.values()].sort((a,b)=>a.id.localeCompare(b.id))) {
    if (matched.has(source.id)) continue;
    const linked=byName.get(nameKey(source.company,source.name));
    if (linked) {
      linked.links.push(source);
      check(linked,'Several assignments share this label. Confirm it is the same project.');
      continue;
    }
    const p={id:'project-'+source.id,name:source.name,company:source.company,contributors:[],
      links:[source],review:false,reviewReason:''};
    if (records.some(other=>other.id===p.id)) {
      // Reappearance of a retired source must never claim its predecessor's history.
      let n=2;
      while (records.some(other=>other.id===p.id+'-'+n)) n++;
      p.id+='-'+n;
      check(p,'This assignment was previously retired. Verify its new project.');
    }
    if (separated.has(source.id)) check(p,'An assignment left its former project. Verify this new scope.');
    if (!p.company) check(p,'Choose a home office before starting work.');
    records.push(p);
    track(p);
  }

  let panelId='';
  if (command) {
    const {op}=command;
    if (!['createProject','editProject','reviewProject'].includes(op)) fail(400,'Unknown project action.');
    const creating=op==='createProject';
    const p=creating ? {id:'project-'+newid(),links:[],custom:true,review:false,reviewReason:''} :
      records.find(p=>p.id===command.panelId && !missingScope(p));
    if (!p) fail(404,'Project unavailable.');
    let detail;
    if (op==='reviewProject') {
      if (!p.review) fail(409,'This project has already been reviewed.');
      if (!p.company) fail(409,'Choose a home office before reviewing this project.');
      if (records.some(other=>other.id!==p.id && !missingScope(other) &&
          nameKey(other.company,other.name)===nameKey(p.company,p.name)))
        fail(409,'Resolve matching project names before review.');
      p.review=false;
      p.reviewReason='';
      detail='Confirmed project access and scope.';
    } else {
      const name=typeof command.name==='string'?command.name.trim():'';
      if (!name || name.length>100 || /[\u0000-\u001f\u007f]/.test(name))
        fail(400,'Use a project name of 1 to 100 characters.');
      const company=command.company;
      const contributors=command.contributors===undefined?[]:command.contributors;
      if (!offices.has(company)) fail(403,'Choose an accessible home office.');
      if (!Array.isArray(contributors) || contributors.length>=w.companies.length ||
          new Set(contributors).size!==contributors.length || contributors.includes(company))
        fail(400,'Use distinct contributor offices outside the home office.');
      if (contributors.some(id=>!offices.has(id))) fail(403,'Contributor office unavailable.');
      if (records.some(other=>other.id!==p.id && !missingScope(other) &&
          nameKey(other.company,other.name)===nameKey(company,name)))
        fail(409,'A project with this name already exists in this office.');
      const sorted=[...contributors].sort();
      if (!creating && p.company===company && p.name===name && JSON.stringify(sorted)===JSON.stringify(p.contributors))
        fail(409,'Project details are unchanged.');
      Object.assign(p,{name,company,contributors:sorted,custom:true});
      if (creating) {
        records.push(p);
        detail='Created a project panel.';
      } else {
        check(p,'Project details changed. Confirm the home office and contributors.');
        detail='Changed project details. Access review required.';
      }
    }
    panelId=p.id;
    board.audit.push({at:now(),actor,op,panelId,detail});
    if (board.audit.length>500) board.audit.splice(0,board.audit.length-500);
  }

  const officePanels=[...offices.values()].map(c=>({
    id:'office-'+c.id,kind:'office',name:c.name,company:c.id,contributors:[],review:false,reviewReason:''
  }));
  const visible=records.filter(p=>!missingScope(p));
  const activeIds=new Set([...officePanels,...visible].filter(p=>!p.review).map(p=>p.id));
  const workload=new Map(), evidence=new Map(), required=new Map();
  const skills=['yap','design','code','research','qa'];
  for (const t of board.tasks) {
    if (!activeIds.has(t.panelId)) continue;
    if (['reserved','running'].includes(t.status)) {
      workload.set(t.owner,(workload.get(t.owner)||0)+1);
    }
    if (t.status==='verified' || t.status==='offered') {
      // Credit the author, not a recipient who took over an approved delivery.
      const version=t.versions?.at(-1);
      const author=version?.originalAuthor || version?.author;
      if (author && t.verification && t.verification.version===t.version && version.version===t.version) {
        if (!evidence.has(author)) evidence.set(author,[]);
        evidence.get(author).push(t.skill||t.specialty);
      }
    } else if (skills.includes(t.skill||t.specialty)) {
      if (!required.has(t.panelId)) required.set(t.panelId,new Set());
      required.get(t.panelId).add(t.skill||t.specialty);
    }
  }

  const perRole = new Map([['om-yap','yap'],['om-art','design'],['om-code','code'],['om-research','research'],['om-ops','qa']]);
  const cues=[
    /\b(?:prompt\w*|yap|briefs?|translat\w*|copywrit\w*)\b/i,
    /\b(?:design\w*|ui|ux|art\w*|animat\w*|illustrat\w*|model\w*|visual\w*|motion|blender|creative|graphic\w*)\b/i,
    /\b(?:code\w*|coding|engineer\w*|develop\w*|software|program\w*|web|backend|frontend|game\w*|firmware|integration\w*|platform)\b/i,
    /\b(?:research\w*|analy\w*|intelligence|sources?|evidence|data|science|survey\w*|fact\w*)\b/i,
    /\b(?:qa|quality|test\w*|review\w*|audit\w*|operation\w*|ops|delivery|release\w*|validation|verif\w*)\b/i
  ];
  const infer = str => skills.filter((s,i)=>cues[i].test(str));
  const agentsByOffice=new Map();
  for (const a of w.agents) {
    const office=offices.get(a.company);
    if (!office || (a.visitor || a.home) && !offices.has(a.home) || ownerIds.has(a.id) ||
        a.id==='Donna' || a.name==='Donna' && a.role==='Director') continue;
    const dep=office.departments.find(d=>d.id===a.department);
    if (!dep) continue;
    const role=typeof a.role==='string'?a.role.slice(0,100):'Agent';
    const skills=infer(role);
    if (!agentsByOffice.has(a.company)) agentsByOffice.set(a.company,[]);
    agentsByOffice.get(a.company).push({id:a.id,name:a.name,company:a.company,department:a.department,role,skills,
      available:a.status==='idle',state:a.status,kind:'agent'});
  }

  function projectPanel(record) {
    const {id,name,company,contributors,review,reviewReason}=record;
    const kind=record.kind || 'project';
    const panel={id,kind,name,company,contributors,review,reviewReason,lead:'',members:[],gaps:[]};
    if (review || !company) return panel;
    const scope=[company,...contributors];
    const linkedIds=new Set(record.links?.map(m=>m.id));
    const office=offices.get(company);
    // If the legacy project unambiguously belongs to a department, respect
    // that subtree. A contributor office never inherits the narrow manager.
    const links=record.links||[], department=links[0]?.department;
    const narrow=department && !contributors.length &&
      links.every(link=>link.company===company && link.department===department);
    const allowedDepartments=narrow?managerDepartments(office,department):null;
    if (narrow) panel.department=department;
    const context=kind==='project'?name:[name,...office.departments.map(d=>d.name)].join(' ');
    const desired = new Set(infer(context));
    const focus=infer(name)[0]||infer(office.departments[0]?.name||'')[0];
    if (!desired.size && focus) desired.add(focus);
    for (const id of linkedIds) {
      const m=managerById.get(id);
      if (m) desired.add(perRole.get(m.managerId||m.id));
    }
    if (kind==='office') for (const a of agentsByOffice.get(company)||[]) {
      for (const skill of a.skills) desired.add(skill);
    }
    if (!desired.size) desired.add('qa');
    for (const skill of required.get(id)||[]) desired.add(skill);
    const candidates=scope.flatMap(id=>agentsByOffice.get(id)||[])
      .filter(a=>!allowedDepartments || allowedDepartments.has(a.department));
    for (const m of eligible) {
      // A scoped manager never gains authority because a project was linked.
      // Do not promote a department-only assignment to an office-wide role.
      if (m.company && !scope.every(id=>id===m.company||offices.get(id).parentCompanyId===m.company))
        continue;
      if (m.department && (!narrow || m.company!==company || !managerDepartments(office,m.department).has(department)))
        continue;
      const skill=perRole.get(m.managerId||m.id);
      if (!skill) continue;
      const role=m.managerId?'Sub-manager · '+managerById.get(m.managerId).name:'Office manager · '+m.name;
      candidates.push({id:m.id,name:m.name,company:m.company,role,
        skills:[skill],available:true,state:'available',kind:m.managerId?'submanager':'manager'});
    }
    const byScore=(a,b)=>b.score-a.score||a.name.localeCompare(b.name)||a.id.localeCompare(b.id);
    panel.members=candidates.map(candidate=>{
      const {id,available,skills,company:home,kind}=candidate;
      const load=workload.get(id)||0;
      const verified=(evidence.get(id)||[]).filter(skill=>desired.has(skill)).length;
      const relevant=skills.some(s=>desired.has(s));
      const reasons=[linkedIds.has(id)?'Project assignment':home===company?'Home office':home?'Contributor':'Workspace manager'];
      if (relevant) reasons.push('skill match');
      if (verified) reasons.push(verified+' verified');
      if (!available) reasons.push(candidate.state);
      if (load) reasons.push(load+' active');
      // Availability dominates fit. Prefer local specialists over a fallback
      // manager. Prior evidence is bounded so it cannot override a reservation.
      const score=(available?100:0)+(relevant?24:0)+(home===company?8:0)+(kind==='agent'?5:0)+
        (linkedIds.has(id)?14:0)+(skills.includes(focus)?4:0)+Math.min(12,verified*3)-Math.min(80,load*50);
      return {...candidate,load,verified,score,reason:reasons.join(' · ')};
    }).sort(byScore);
    const leads=panel.members.filter(m=>m.kind!=='agent');
    panel.lead=leads.find(m=>linkedIds.has(m.id))?.id || leads[0]?.id || '';
    if (!panel.lead) panel.gaps.push('No manager covers this panel');
    // Seats describe the standing team. The larger membership list includes
    // authorized alternates. Holding a seat consumes no execution capacity.
    panel.seats=[];
    const seats=new Set();
    const put=(who,duty)=>{
      if (!who || seats.has(who.id)) return;
      panel.seats.push({id:who.id,duty});
      seats.add(who.id);
    };
    put(panel.members.find(x=>x.id===panel.lead),'Lead');
    for(const skill of desired){
      const matching=panel.members.filter(x=>x.available&&x.skills.includes(skill));
      put(matching.find(x=>x.kind==='agent'||x.kind==='submanager')||matching[0],{design:'Design',code:'Engineering',qa:'Quality',research:'Research',yap:'Brief'}[skill]);
    }
    const free=panel.members.filter(m=>m.available&&!seats.has(m.id));
    put(free.find(m=>m.skills.includes('qa'))||free.find(m=>m.skills.includes('research'))||free[0],'Review');
    if (panel.seats.length<3) put(free.find(m=>!seats.has(m.id)&&m.skills.includes('yap'))||free.find(m=>!seats.has(m.id)),'Support');
    for (const s of desired) {
      if (!panel.members.some(m=>m.available && m.skills.includes(s))) panel.gaps.push('Missing '+s+' specialist');
    }
    if (panel.members.filter(m=>m.available).length<2) panel.gaps.push('Independent reviewer unavailable');
    return panel;
  }
  return {panels:[...officePanels,...visible].map(projectPanel),panelId,
    restricted:w.companies.length-offices.size,hiddenProjects:records.length-visible.length};
}
