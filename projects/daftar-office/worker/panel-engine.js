// In-process scheduling only. The caller checks workspace permissions, persists
// the entire board via compare-and-swap and deduplicates command receipts.
// Commands never call a provider. A reservation is not proof a job ran.
async function panelEngine(board, panels, command, actor) {
  const at = now();
  const ops = command?.op;
  if (command !== null && (!command || typeof ops !== 'string' || !ops))
    fail(400,'Choose a panel command.');
  const occupied = t => t.status === 'reserved' || t.status === 'running';
  const done = t => t.status === 'verified' || t.status === 'offered';
  const accessible = p => p && !p.review;
  const byPanel = new Map(panels.map(p => [p.id,p]));
  const person = (p,id) => p?.members?.find(a => a.id === id);
  const available = (p,id) => {
    const a = person(p,id);
    return !!a && a.available !== false;
  };
  const getPanel = id => {
    const p = byPanel.get(id);
    if (!accessible(p)) fail(403,'This panel needs an access review or is no longer available.');
    return p;
  };
  const tasks = (board.tasks || []).map(t => ({...t}));
  const index = new Map(tasks.map(t => [t.id,t]));
  let capacity = board.capacity ?? 4;
  let createdId;
  const started = [], events = [];
  function event(op,t,detail) {
    const targetPanelId = op === 'offer' || op === 'transfer' ? t.offer?.targetPanelId : undefined;
    events.push({at,actor,op,taskId:t?.id || '',panelId:t?.panelId || '',detail,targetPanelId});
  }
  function str(value,name,max,required=false) {
    if (value === undefined || value === null) value = '';
    if (typeof value !== 'string' || value.length > max || (required && !value.trim()))
      fail(400,name + (required ? ' is required and must be' : ' must be') + ' at most ' + max + ' characters.');
    return value.trim();
  }
  function list(value,name,max,n) {
    if (!Array.isArray(value) || value.length > max) fail(400,'Use an array of up to ' + max + ' ' + name + '.');
    return [...new Set(value.map(v => str(v,name,n,true)))];
  }
  function integer(value,name,max) {
    if (!Number.isInteger(value) || value < 1 || value > max) fail(400,name + ' must be a whole number from 1 to ' + max + '.');
    return value;
  }
  function checkState(t,...states) {
    if (!states.includes(t.status)) fail(409,'This task has changed. Refresh and check its status.');
  }
  function checkVersion(t) {
    if (!t.version || command.version !== t.version) fail(409,'Select the exact current revision.');
  }
  function checkPeople(p,owner,reviewer) {
    if (owner && reviewer && owner === reviewer) fail(400,'Choose a different reviewer from the owner.');
    if ((owner && !person(p,owner)) || (reviewer && !person(p,reviewer))) fail(403,'Choose members of this panel.');
  }
  function checkActive(t,p) {
    if (!available(p,t.owner) || !available(p,t.reviewer) || t.owner === t.reviewer)
      fail(409,'An available owner and an independent reviewer are required.');
  }
  function cleanPath(value) {
    const pieces = value.normalize('NFKC').toLowerCase().replace(/\\/g,'/').split('/').filter(s => s && s !== '.');
    if (!pieces.length || pieces.includes('..') || /[\u0000-\u001f]/.test(value)) fail(400,'Specify a canonical file or asset path without parent traversal.');
    return pieces.join('/');
  }
  function updateSpec(t,p) {
    const val = (key,initial) => command[key] === undefined ? (t[key] ?? initial) : command[key];
    const owner = str(val('owner',''),'Owner',160);
    const reviewer = str(val('reviewer',''),'Reviewer',160);
    checkPeople(p,owner,reviewer);
    const assets = list(val('assets',[]),'assets',32,240);
    assets.forEach(cleanPath);
    const depends = list(val('depends',[]),'dependencies',64,160);
    for (const id of depends) {
      const other = index.get(id);
      if (!other || !accessible(byPanel.get(other.panelId))) fail(400,'Choose an accessible prerequisite.');
    }
    const skill = str(val('skill',''),'Skill',32);
    if (skill && !['yap','design','code','research','qa'].includes(skill)) fail(400,'Choose a recognized skill.');
    Object.assign(t,{
      title:str(val('title',''),'Task title',180,true),
      inputs:str(val('inputs',''),'Inputs',1800),
      checks:str(val('checks',''),'Acceptance checks',1200,true),
      estimate:integer(val('estimate',30),'Estimated minutes',43200),
      assets,depends,owner,reviewer,skill
    });
  }
  // Compute remaining critical-path minutes and downstream reach once per
  // graph mutation. Topological sorting avoids recursion on deep chains.
  function graph() {
    const children = new Map(), entry = new Map(), ordered = [];
    for (const t of tasks) {
      children.set(t.id,[]);
      entry.set(t.id,t.depends.length);
      if (!t.depends.length) ordered.push(t);
    }
    for (const t of tasks) for (const id of t.depends) {
      if (!children.has(id)) fail(409,'A prerequisite is no longer present.');
      children.get(id).push(t);
    }
    for (const t of ordered) for (const child of children.get(t.id)) {
      entry.set(child.id,entry.get(child.id) - 1);
      if (!entry.get(child.id)) ordered.push(child);
    }
    if (ordered.length !== tasks.length) fail(400,'Circular dependencies are not allowed.');
    // Reachability bitsets avoid repeatedly expanding the same subgraph in
    // a wide or densely connected board. They are never persisted.
    const reach = new Map(), downstream = new Map(), priority = new Map();
    const bits = new Map(ordered.map((t,i) => [t.id,1n << BigInt(i)]));
    const popcount = [0,1,1,2,1,2,2,3,1,2,2,3,2,3,3,4];
    for (let i=ordered.length-1;i>=0;i--) {
      const t = ordered[i];
      let longest = 0, mask = 0n;
      for (const child of children.get(t.id)) {
        mask |= bits.get(child.id) | reach.get(child.id);
        longest = Math.max(longest,priority.get(child.id));
      }
      let count=0;
      for (const digit of mask.toString(16)) count += popcount[parseInt(digit,16)];
      reach.set(t.id,mask);
      downstream.set(t.id,count);
      priority.set(t.id,longest + (done(t) ? 0 : t.estimate));
    }
    return {ordered,bits,reach,priority,downstream};
  }
  function invalidate(t) {
    for (const d of tasks) {
      if (!(dag.bits.get(d.id) & dag.reach.get(t.id))) continue;
      if (d.status === 'running') fail(409,'Pause downstream work before replacing a required revision.');
      if (!['reserved','review','verified','offered'].includes(d.status)) continue;
      Object.assign(d,{status:'queued',offer:null,verification:null,reason:'',queuedAt:at,reservationId:null});
      event('invalidate',d,'A required revision changed. Repeat work against the new inputs.');
    }
  }
  function skillMissing(t,p) {
    return t.skill && !person(p,t.owner)?.skills?.includes(t.skill);
  }
  function rosterBlock(t,p) {
    if (!accessible(p)) return 'Panel access needs review.';
    if (!t.owner || !person(p,t.owner)) return 'Choose an accountable owner.';
    if (!t.reviewer || !person(p,t.reviewer) || t.reviewer === t.owner) return 'Choose an independent reviewer.';
    if (skillMissing(t,p)) return 'The owner needs the ' + t.skill + ' skill.';
    if (!available(p,t.owner)) return 'The owner is unavailable.';
    if (!available(p,t.reviewer)) return 'The reviewer is unavailable.';
    return '';
  }
  function eligibleInputs() {
    const ok = new Set();
    for (const t of dag.ordered) {
      if (accessible(byPanel.get(t.panelId)) && done(t) && t.verification?.version === t.version &&
          t.depends.every(id => ok.has(id))) ok.add(t.id);
    }
    return ok;
  }
  function inputIds(t) {
    return t.depends.map(id => ({taskId:id,version:index.get(id).version}));
  }
  function locks() {
    const count = new Set(), owners = new Set(), paths = new Set(), prefixes = new Set();
    function lock(t) {
      count.add(t.id);
      owners.add(t.owner);
      for (const value of t.assets) {
        const path = cleanPath(value);
        paths.add(path);
        for (let idx=path.indexOf('/');idx!==-1;idx=path.indexOf('/',idx+1))
          prefixes.add(path.slice(0,idx));
      }
    }
    function conflict(value) {
      const path = cleanPath(value);
      if (paths.has(path) || prefixes.has(path)) return true;
      for (let idx=path.indexOf('/');idx!==-1;idx=path.indexOf('/',idx+1))
        if (paths.has(path.slice(0,idx))) return true;
      return false;
    }
    for (const t of tasks) if (occupied(t)) lock(t);
    const eligible = eligibleInputs();
    function reason(t) {
      const issue = rosterBlock(t,byPanel.get(t.panelId));
      if (issue) return issue;
      if (t.depends.some(id => !eligible.has(id))) return 'Waiting for verified prerequisites.';
      if (owners.has(t.owner)) return 'The owner already has a reservation.';
      if (t.assets.some(conflict)) return 'Another task holds a shared file or asset.';
      if (count.size >= capacity) return 'All parallel slots are reserved.';
      return '';
    }
    return {lock,reason,used:count.size,conflict};
  }
  function reserve(t) {
    t.status = 'reserved';
    t.reservationId = newid();
    t.reservedAt = at;
    t.inputVersions = inputIds(t);
    t.waitMs = (t.waitMs || 0) + Math.max(0,Date.parse(at)-Date.parse(t.queuedAt || t.createdAt));
    started.push(t.id);
    event('reserve',t,'Reserved one worker slot. Execution is unconfirmed.');
  }
  function compare(a,b) {
    return dag.priority.get(b.id)-dag.priority.get(a.id) ||
      dag.downstream.get(b.id)-dag.downstream.get(a.id) ||
      a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);
  }
  const panelKey = p => JSON.stringify([p.id,p.company,p.name,p.department||'',p.contributors || [],
    (p.members||[]).map(m=>[m.id,m.company||'',m.department||'']).sort((a,b)=>a[0].localeCompare(b[0]))]);
  function offerAllowed(t) {
    const o = t.offer, src = byPanel.get(t.panelId), dst = byPanel.get(o?.targetPanelId);
    return o && o.version === t.version && o.sender === t.owner && o.expiresAt > at &&
      accessible(src) && accessible(dst) && o.sourceKey === panelKey(src) && o.targetKey === panelKey(dst) &&
      available(src,o.sender) && available(dst,o.recipient) && available(dst,o.targetReviewer) &&
      o.recipient !== o.targetReviewer;
  }
  let dag = graph();
  // Running jobs hold capacity until reconciled. Unstarted invalid
  // reservations are released before the next assignment.
  const validInputs = eligibleInputs();
  for (const t of tasks) {
    if (t.status !== 'reserved') continue;
    if (!rosterBlock(t,byPanel.get(t.panelId)) && t.depends.every(id=>validInputs.has(id))) continue;
    Object.assign(t,{status:'queued',reservationId:null,queuedAt:at,inputVersions:[]});
    if (command) event('release',t,'Released a reservation after assignment or dependency access changed.');
  }
  if (ops === 'createTask') {
    if (tasks.length >= 500) fail(409,'The board already contains 500 tasks.');
    const p = getPanel(command.panelId);
    const t = {id:newid(),panelId:p.id,createdAt:at,queuedAt:at,status:'queued',reason:'',versions:[],version:0,verification:null,offer:null};
    updateSpec(t,p);
    tasks.push(t);
    index.set(t.id,t);
    createdId = t.id;
    event(ops,t,'Added ' + t.title);
  } else if (ops === 'capacity') {
    capacity = integer(command.capacity,'Parallel slots',32);
    if (capacity < tasks.filter(occupied).length) fail(409,'Finish or pause active work before reducing available slots.');
    event(ops,null,'Parallel capacity set to ' + capacity);
  } else if (ops === 'schedule') {
    if (command.panelId) getPanel(command.panelId);
    const limit = integer(command.limit ?? capacity,'Batch size',32);
    const held = locks();
    for (const t of tasks.slice().sort(compare)) {
      if (started.length >= limit) break;
      if (t.status !== 'queued' || (command.panelId && command.panelId !== t.panelId) || held.reason(t)) continue;
      reserve(t);
      held.lock(t);
    }
  } else if (command) {
    const taskId = str(command.taskId,'Task ID',160,true);
    const t = index.get(taskId);
    if (!t) fail(404,'Task not found.');
    const p = getPanel(t.panelId);
    switch (ops) {
      case 'editTask': {
        checkState(t,'queued','paused','failed');
        if (command.panelId && command.panelId !== t.panelId) fail(400,'Use a handoff to move work between panels.');
        updateSpec(t,p);
        event(ops,t,'Updated task scope, dependencies or assignment.');
        break;
      }
      case 'reassign': {
        checkState(t,'queued','reserved','paused','failed','review');
        const owner = str(command.owner,'Owner',160,true);
        const reviewer = str(command.reviewer,'Reviewer',160,true);
        checkPeople(p,owner,reviewer);
        if (t.status === 'review' && [t.versions.at(-1)?.author,t.versions.at(-1)?.originalAuthor].includes(reviewer))
          fail(400,'The author cannot review their own revision.');
        if (t.status === 'reserved') Object.assign(t,{status:'queued',reservationId:null,queuedAt:at});
        event(ops,t,'Owner ' + (t.owner || 'unassigned') + ' to ' + owner + '. Reviewer ' + reviewer);
        Object.assign(t,{owner,reviewer});
        break;
      }
      case 'start': {
        checkState(t,'queued','reserved');
        const issue = t.status === 'queued' ? locks().reason(t) : rosterBlock(t,p);
        if (issue) fail(409,issue);
        const inputs = eligibleInputs();
        if (!t.depends.every(id => inputs.has(id))) fail(409,'A prerequisite is no longer available.');
        if (t.status === 'queued') reserve(t);
        else started.push(t.id);
        t.status = 'running';
        t.startedAt = at;
        event(ops,t,'Start confirmed by the editor.');
        break;
      }
      case 'pause':
      case 'fail': {
        if (ops === 'pause') checkState(t,'queued','reserved','running');
        else checkState(t,'reserved','running','review');
        t.status = ops === 'pause' ? 'paused' : 'failed';
        t.reason = str(command.reason,'Reason',600) || (ops === 'pause' ? 'Paused by editor.' : 'Work needs another attempt.');
        t.reservationId = null;
        event(ops,t,t.reason);
        break;
      }
      case 'resume':
        checkState(t,'failed','paused');
        Object.assign(t,{status:'queued',reason:'',queuedAt:at});
        event(ops,t,'Returned to the scheduling queue.');
        break;

      case 'rollback':
      case 'submit': {
        const rollback = ops === 'rollback';
        if (rollback) checkState(t,'review','verified','offered');
        else checkState(t,'running','review','verified','offered');
        if (t.version >= 100) fail(409,'Archive this task before creating more than 100 revisions.');
        checkActive(t,p);
        // A replacement submission or recorded rollback cannot override
        // another task's outstanding file reservation.
        if (t.status !== 'running' && t.assets.some(locks().conflict))
          fail(409,'A file or asset is currently reserved by other work.');
        const inputs = eligibleInputs();
        if (t.depends.some(id => !inputs.has(id))) fail(409,'Recheck the prerequisite revisions before submission.');
        const version = t.version+1;
        let content;
        if (rollback) {
          const previous = t.versions.find(v => v.version === command.version && v.version >= (t.visibleFrom || 1));
          if (!previous || previous.version === t.version) fail(400,'Select an earlier accessible revision.');
          content = {
            artifact:previous.artifact,branch:previous.branch,base:previous.base,commit:previous.commit,
            summary:'Restore revision ' + previous.version + ' for a new review.',
            evidence:previous.evidence,restoredFrom:previous.version,originalAuthor:previous.originalAuthor || previous.author
          };
        } else {
          const branch = str(command.branch,'Branch',180), base = str(command.base,'Base revision',180), commit = str(command.commit,'Resulting commit',180);
          if ((branch || base || commit) && !(branch && base && commit)) fail(400,'Record the branch, base and resulting commit together.');
          content = {
            artifact:str(command.artifact,'Artifact or reference',3500,true),
            summary:str(command.summary,'Change summary',1000,true),
            evidence:str(command.evidence,'Evidence',2200,true),branch,base,commit
          };
        }
        const revision = {
          ...content,version,author:t.owner,at,previous:t.version,
          hash:await bridgeHash(content.artifact),checks:t.checks,
          inputVersions:inputIds(t),baseline:t.version ? t.versions.at(-1).hash : ''
        };
        const offerId = t.offer?.id;
        invalidate(t);
        Object.assign(t,{status:'review',reason:'',version,versions:[...t.versions,revision],verification:null,offer:null,reservationId:null});
        if (offerId) event('superseded',t,'A newer revision closed the pending handoff.');
        event(ops,t,'Revision ' + version + ' · ' + content.summary.slice(0,120));
        break;
      }
      case 'verify': {
        checkState(t,'review');
        checkVersion(t);
        checkActive(t,p);
        const v = t.versions.at(-1);
        if (command.reviewer !== t.reviewer || v.author === t.reviewer || v.originalAuthor === t.reviewer)
          fail(403,'The assigned reviewer must be independent of the author.');
        const eligible = eligibleInputs();
        if (v.inputVersions.some(item => !eligible.has(item.taskId) || index.get(item.taskId)?.version !== item.version))
          fail(409,'Input revisions changed. Submit a new revision for review.');
        t.verification = {
          version:t.version,reviewer:t.reviewer,evidence:str(command.evidence,'Review evidence',2200,true),at,recordedBy:actor
        };
        t.reviews = [...(t.reviews || []),t.verification];
        t.status = 'verified';
        t.verifiedAt = at;
        event(ops,t,'Editor recorded the independent review of revision ' + t.version + ' by ' + t.reviewer);
        break;
      }
      case 'offer': {
        if (t.status === 'offered' && !offerAllowed(t)) { t.status='verified'; t.offer=null; }
        checkState(t,'verified');
        checkVersion(t);
        if (!eligibleInputs().has(t.id)) fail(409,'The source material is no longer available.');
        const dest = getPanel(command.targetPanelId);
        const recipient = str(command.recipient,'Recipient',160,true);
        if (dest.id === p.id) fail(400,'Choose another panel.');
        if (!available(p,t.owner) || !available(dest,recipient)) fail(403,'Validate both handoff assignments.');
        if (!command.targetReviewer && !dest.members.some(m => m.id !== recipient && m.available !== false))
          fail(409,'The destination needs an available reviewer.');
        const targetReviewer = str(command.targetReviewer,'Destination reviewer',160) ||
          dest.members.find(m => m.id !== recipient && m.available !== false)?.id;
        if (!available(dest,targetReviewer) || targetReviewer === recipient)
          fail(403,'Choose a separate, available destination reviewer.');
        t.offer = {
          id:newid(),version:t.version,at,sender:t.owner,recipient,targetReviewer,targetPanelId:dest.id,
          sourceKey:panelKey(p),targetKey:panelKey(dest),
          next:str(command.next,'Next action',1000,true),risks:str(command.risks,'Risks',1000),
          expiresAt:new Date(Date.parse(at)+72*3600*1000).toISOString()
        };
        t.status='offered';
        event(ops,t,'Offered revision ' + t.version + ' to ' + recipient + ' in ' + dest.id + '. Ownership has not changed.');
        break;
      }
      case 'accept':
      case 'decline': {
        checkState(t,'offered');
        checkVersion(t);
        const o = t.offer;
        if (!o || o.id !== command.offerId || o.version !== t.version) fail(409,'This handoff has been replaced.');
        if (ops === 'accept') {
          if (o.expiresAt <= at) fail(409,'This handoff has expired.');
          if (!offerAllowed(t) || !eligibleInputs().has(t.id)) fail(403,'The assignment or access scope changed. Request a new handoff.');
          const target = getPanel(o.targetPanelId);
          event('transfer',t,'Transferred revision ' + t.version + ' to ' + target.id + ' · ' + o.recipient);
          // Retain complete internal history for provenance. Only the accepted
          // revision and subsequent work are visible in the receiving panel.
          t.sourcePanelId = t.panelId;
          t.panelId = target.id;
          t.owner = o.recipient;
          t.reviewer = o.targetReviewer;
          t.visibleFrom = t.version;
          t.handoff = {id:o.id,sender:o.sender,recipient:o.recipient,version:o.version,next:o.next,risks:o.risks,at};
          t.inputs = o.next;
          t.assets = [];
          t.skill = '';
          event(ops,t,'Accepted revision ' + t.version + ' from ' + o.sender + '. New owner ' + t.owner);
        } else event(ops,t,'Declined revision ' + t.version + '. The sender keeps ownership.');
        t.offer=null;
        t.status='verified';
        break;
      }
      default: fail(400,'Unknown panel command.');
    }
  }
  if (['createTask','editTask','rollback','submit','verify'].includes(ops)) dag = graph();
  const held = locks();
  const eligible = eligibleInputs();
  const projected = [];
  for (const t of tasks) {
    const p = byPanel.get(t.panelId);
    if (!accessible(p)) continue;
    let {status,reason,offer} = t;
    if (status === 'queued') {
      reason = held.reason(t);
      status = reason ? 'blocked' : 'ready';
    } else if (status === 'offered' && !offerAllowed(t)) {
      status = 'verified';
      offer = null;
      reason = 'Handoff expired or scope changed. The sender keeps ownership.';
    }
    if (!accessible(p) || (done(t) && !eligible.has(t.id))) {
      reason = 'Panel or input access needs review.';
      status = 'blocked';
      offer = null;
    }
    if (offer) {
      const {sourceKey,targetKey,...visibleOffer} = offer;
      offer = visibleOffer;
    }
    const visible = id => accessible(byPanel.get(index.get(id)?.panelId));
    const view = {
      ...t,status,reason,offer,versions:t.versions.map(v=>({...v,inputVersions:(v.inputVersions||[]).filter(item=>visible(item.taskId))})),priority:dag.priority.get(t.id),
      downstream:dag.downstream.get(t.id),depends:t.depends.filter(visible),
      inputVersions:(t.inputVersions || []).filter(item => visible(item.taskId))
    };
    if (t.visibleFrom) {
      view.versions = t.versions.filter(v => v.version >= t.visibleFrom).map(v =>
        v.version === t.visibleFrom ? {...v,baseline:'',inputVersions:[],previous:0} : {...v,inputVersions:[]});
      view.reviews = (t.reviews || []).filter(v => v.version >= t.visibleFrom);
      view.depends = [];
      view.inputVersions = [];
    }
    projected.push(view);
  }
  if (command) {
    board.tasks=tasks;
    board.capacity=capacity;
    board.audit=[...(board.audit || []),...events].slice(-300);
  }
  return {tasks:projected,capacity,started,createdId,used:held.used};
}
