
// Detail reads the same authoritative projection as the office queue.
// Every change goes back through panelCommand and its workspace revision.
function showPanelTask(taskId) {
  const data = panelUI.data;
  const task = data?.tasks.find(t => t.id === taskId);
  const byId = id => data.panels.find(p => p.id === id);
  const panel = task && byId(task.panelId);
  if (!panel) { toast('This deliverable is no longer available.'); panelHome(); return; }
  const edit = !!data.canEdit && !panel.review && !task.inFlight;
  const versions = task.versions || [];
  const version = task.version;
  const latest = versions.find(v => v.version === version);
  const officer = (id, team = panel) => team?.members.find(m => m.id === id);
  const person = (id, team) => !id ? 'Unassigned' : officer(id, team)?.name || 'Former member';
  const offer = task.offer;
  const target = offer && byId(offer.targetPanelId);
  const when = value => value && Number.isFinite(new Date(value).getTime())
    ? new Date(value).toLocaleString(undefined, {dateStyle:'medium', timeStyle:'short'}) : 'Unknown date';
  const states = {ready:'Ready', blocked:'Blocked', reserved:'Reserved', running:'In progress', paused:'Paused', failed:'Failed', review:'In review', verified:'Verified', offered:'Handoff pending'};
  const state = task.status;
  const is = (...list) => list.includes(state);
  const allowEdits = is('ready','blocked','paused','failed');
  const canRevise = is('running','review','verified','offered');
  const canUndo = is('review','verified','offered');
  const candidates = is('ready') && !task.depends.length && !data.notes?.some(n=>n.panelId===task.panelId&&n.shareWithAgents) ? data.tasks.filter(t =>
    t.status === 'verified' && t.panelId === panel.id && t.owner === task.owner &&
    t.title === task.title && t.inputs === task.inputs && t.checks === task.checks &&
    JSON.stringify(t.assets) === JSON.stringify(task.assets) && !t.depends.length &&
    (t.skill || t.specialty) === (task.skill || task.specialty) &&
    t.versions?.some(v => v.version === t.version && v.hash)
  ).sort((a,b) => String(b.verifiedAt || '').localeCompare(String(a.verifiedAt || ''))) : [];
  const reuseSource = candidates[0];
  const reusable = reuseSource?.versions.find(v => v.version === reuseSource.version);
  const actions = {
    reuse:'Reuse verified work',
    editTask:'Edit task', reassign:'Reassign', start:'Record start', pause:'Pause',
    resume:'Return to queue', fail:'Record issue', submit:'Record revision',
    verify:'Verify revision', offer:'Offer handoff', accept:'Accept handoff',
    decline:'Decline', rollback:'Restore for review'
  };
  const panelName = p => {
    if (!p) return 'Unavailable panel';
    const company = ws().companies.find(c => c.id === p.company)?.name;
    const label = p.kind === 'project' ? [company, p.name].filter(Boolean).join(' / ') : p.name;
    const duplicate = data.panels.some(other => other !== p && other.company === p.company && other.name === p.name);
    return duplicate ? label+' · '+p.id.slice(-7) : label;
  };
  const statusLabel = s => states[s] || s;
  const line = (key, value, changed = false) => value === undefined || value === null || value === '' ? '' :
    `<div class="pd-line${changed ? ' pd-changed' : ''}"><dt>${esc(key)}</dt><dd>${esc(value)}</dd></div>`;
  const button = (op, label, style = '', value = '') =>
    `<button class="btn ${style}" type="button" data-pd="${esc(op)}" data-value="${esc(value)}">${esc(label || actions[op])}</button>`;
  const note = (copy, warn = false) => `<p class="pd-note${warn ? ' pd-warn' : ''}">${esc(copy)}</p>`;
  const section = body => `<div class="pd-section">${body}</div>`;
  const stack = body => `<div class="pd-stack">${body}</div>`;
  const pair = (a,b) => `<div class="pd-row">${a}${b}</div>`;
  const option = (v, label, selected, disabled=false) =>
    `<option value="${esc(v)}"${selected === v ? ' selected' : ''}${disabled ? ' disabled' : ''}>${esc(label)}</option>`;
  const inputField = (label, name, value = '', max = 180, required = false, hint = '') =>
    `<label>${esc(label)}<input type="text" name="${name}" maxlength="${max}" value="${esc(value)}"${required ? ' required' : ''}>${hint ? `<small>${esc(hint)}</small>` : ''}</label>`;
  const area = (label, name, max, value = '', hint = '', required = true) =>
    `<label>${esc(label)}<textarea name="${name}" rows="3" maxlength="${max}"${required ? ' required' : ''}>${esc(value)}</textarea>${hint ? `<small>${esc(hint)}</small>` : ''}</label>`;
  const check = text => `<label class="pd-check"><input type="checkbox" required><span>${esc(text)}</span></label>`;
  const peopleOptions = (p, selected, availableOnly = false) => {
    const list = (p?.members || []).filter(m => !availableOnly || m.available);
    return option('', availableOnly ? 'Choose a member' : 'Unassigned', selected) + list.map(m =>
      option(m.id, m.name + ' · ' + m.role + (!m.available ? ' (busy or unavailable)' : ''), selected)).join('');
  };
  const picker = (label, key, options, required = false) =>
    `<label>${esc(label)}<select name="${key}"${required ? ' required' : ''}>${options}</select></label>`;
  const proof = (v, source = task) => v && section(`<h3>Revision ${esc(v.version)}</h3><dl>${line('Submitted by', person(v.author))}${line('Changes', v.summary)}${line('Artifact', v.artifact)}${line('Evidence', v.evidence)}${line('Branch',v.branch)}${line('Base commit',v.base)}${line('Commit',v.commit)}${line('Checks', v.checks || source.checks)}${line('Reviewer', source.verification?.version === v.version ? person(source.verification.reviewer) : '')}${line('Review proof',source.verification?.version === v.version ? source.verification.evidence : '')}</dl>`);
  const transfer = () => !offer ? '' : section(`<h3>Handoff · revision ${esc(offer.version)}</h3>
    <dl>${line('From', person(task.owner)+' · '+panelName(panel))}
      ${line('To', target && person(offer.recipient,target)+' · '+panelName(target) || 'Unavailable panel')}
      ${line('Reviewer', person(offer.targetReviewer,target))}
      ${line('Next action',offer.next)}${line('Risks', offer.risks || 'None recorded')}
      ${line('Expires',when(offer.expiresAt))}</dl>`);
  const eligible = data.panels.filter(p => p.id !== panel.id && !p.review && p.members.filter(m => m.available).length >= 2);
  const changes = () => {
    const rows = [];
    if (reusable) rows.push(button('reuse','','primary'));
    if (is('reserved')) rows.push(button('run','Run with Donna','primary'));
    if (is('ready','reserved')) rows.push(button('start', '', is('reserved') || reusable ? '' : 'primary'));
    if (is('running')) rows.push(button('submit', '', 'primary'));
    if (is('review')) rows.push(button('verify','','primary'));
    if (is('verified') && eligible.length) rows.push(button('offer','','primary'));
    if (is('offered') && offer) {
      if (target && !target.review) rows.push(button('accept','','primary'));
      rows.push(button('decline'));
    }
    if (is('paused','failed')) rows.push(button('resume','','primary'));
    if (is('review','verified','offered')) rows.push(button('submit','New revision'));
    if (is('ready','blocked','reserved','running')) rows.push(button('pause'));
    if (!is('verified','offered','running')) rows.push(button('reassign'));
    if (allowEdits) rows.push(button('editTask'));
    if (is('reserved','running','review')) rows.push(button('fail','','danger'));
    return `<div class="pd-buttons">${rows.join('')}</div>`;
  };
  const dependencyList = (heading, items) => !items.length ? '' : section(stack(
    `<h3>${esc(heading)} · ${items.length}</h3><div class="pd-deps">${items.map(id => {
      const row = data.tasks.find(t => t.id === id);
      return row ? `<div>${button('open', row.title, 'pd-anchor', id)}<small>${esc(statusLabel(row.status))}</small></div>`
        : '<div>Unavailable task</div>';
    }).join('')}</div>`));
  const summary = () => stack([
    task.inFlight && note('A model request is in flight. Refresh the board for its receipt before changing this task.'),
    task.reason && note(task.reason, is('blocked','failed')),
    panel.review && note('Review this panel’s access before making changes.', true),
    edit && changes(),
    edit && is('verified') && !eligible.length && note('To offer this revision, another approved panel needs an available owner and reviewer.'),
    is('reserved') && !task.inFlight && note('This slot is reserved. Run with Donna or record the start of work already in progress.'),
    task.handoff && section('<h3>Accepted handoff</h3><dl>'+line('Transferred',when(task.handoff.at))+line('Revision',task.handoff.version)+line('Next action',task.handoff.next)+line('Risks',task.handoff.risks)+'</dl>'),
    transfer(),
    reusable && edit && note('A verified version matches the assigned owner, brief, files and acceptance checks. Review it before choosing to reuse it.'),
    section('<h3>Team context</h3><div class="pd-buttons">'+pnBtn('notesFor','Shared notes',panel.id)+(edit?pnBtn('taskNote','Add task note',task.id):'')+'</div>'),
    proof(latest),
    section(`<h3>Work brief</h3><dl>${line('Inputs',task.inputs)}${line('Acceptance',task.checks)}${line('Files and assets',task.assets?.join('\n'))}${line('Estimate',task.estimate && task.estimate+' min')}${line('Skill',task.skill || task.specialty)}${line('Task ID',taskId)}</dl>`),
    dependencyList('Depends on', task.depends || []),
    dependencyList('Needed by', data.tasks.filter(t => t.depends?.includes(taskId)).map(t=>t.id))
  ].filter(Boolean).join(''));
  const feed = () => {
    const entries = (data.audit || []).filter(a => a.taskId === taskId).sort((a,b)=>Date.parse(b.at) - Date.parse(a.at));
    const receipts = (data.runs || []).filter(r => r.ids.includes(taskId)).slice().reverse().map(r =>
      section('<h3>Donna batch</h3><dl>'+line('Request ID',r.id)+line('Reserved',when(r.at))+
        line('Finished',r.finished ? when(r.finished) : 'No completion receipt yet')+
        line('Batch results',r.finished ? r.success+' returned, '+r.failed+' unconfirmed' : '')+
        line('Batch usage',Object.entries(r.usage || {}).map(([key,n])=>key.replaceAll('_',' ')+' · '+n).join('\n'))+'</dl>')
    ).join('');
    if (!entries.length && !receipts.length) return note('No activity is recorded for this task.');
    return `<div class="pd-activity">${receipts}${entries.map(a=>`<article><time>${esc(when(a.at))}</time><b>${esc(a.op === 'createTask' ? 'Task created' : actions[a.op] || a.op)} · ${esc(a.actor)}</b><p>${esc(a.detail)}</p></article>`).join('')}</div>`;
  };
  const versionFields = [['author','Author'],['at','Recorded'],['summary','Changes'],['artifact','Artifact'],['evidence','Evidence'],['branch','Branch'],['base','Base commit'],['commit','Commit'],['checks','Checks'],['hash','Hash'],['baseline','Baseline hash']];
  const revisionCard = (v, other) => section(`<h3>Revision ${esc(v.version)}${version === v.version ? ' · Current' : ''}</h3>
    <dl>${versionFields.map(([key,label]) => {
      const changed = other && other[key] !== v[key];
      const value = key === 'author' ? person(v[key]) : key === 'at' ? when(v[key]) : v[key];
      return line(label, value || (changed ? 'None' : ''), changed);
    }).join('')}${line('Review proof',task.reviews?.find(r=>r.version===v.version)?.evidence)}</dl>
    ${edit && canUndo && v.version < version ? button('rollback', 'Restore v'+v.version, '', v.version) : ''}`);
  const revisionView = () => {
    if (!latest) return note('When the owner records a revision you can compare evidence and review the work here.');
    const previous = versions.filter(v => v.version < version).slice().reverse();
    if (!previous.length) return revisionCard(latest);
    const selector = picker('Compare the current revision with', 'older', previous.map(v =>
      option(String(v.version), 'Revision '+v.version+' · '+when(v.at), '')).join(''));
    return stack(selector+'<div class="pd-compare" id="pd-compare"></div>');
  };
  const ledger = () => `<div class="pd-ledger">
    <div class="pd-state"><b data-tone="${is('blocked','failed') ? 'issue' : is('review','offered','paused') ? 'caution' : 'ok'}">${esc(statusLabel(state))}</b>
    <span>${esc(task.estimate)} min estimated</span></div>
    <dl><dt>Owner</dt><dd>${esc(person(task.owner))}</dd></dl>
    <dl><dt>Reviewer</dt><dd>${esc(person(task.reviewer))}</dd></dl>
    <dl><dt>Revision</dt><dd>${version ? 'v'+esc(version) : 'No version yet'}</dd></dl></div>`;
  const tabs = [['overview','Overview'],['versions','Versions'],['activity','Activity']];
  const tabList = current => `<div class="pd-tabs" role="group" aria-label="Task views">${tabs.map(([key,label])=>`<button type="button" data-pd="tab" data-value="${key}" aria-pressed="${current === key}">${label}</button>`).join('')}</div>`;
  let root, busy = false;
  const get = selector => $(selector,root);
  function renderTab(selected) {
    const body = selected === 'versions' ? revisionView() : selected === 'activity' ? feed() : summary();
    get('.modal-content').innerHTML = ledger()+tabList(selected)+body;
    const selector = selected === 'versions' && get('[name="older"]');
    if (selector) {
      selector.onchange = () => {
        const other = versions.find(v=>String(v.version)===selector.value);
        if (!other) return;
        get('#pd-compare').innerHTML = revisionCard(other,latest)+revisionCard(latest,other);
      };
      selector.onchange();
    }
    get('.modal-content').scrollTop = 0;
    get('.pd-tabs [aria-pressed="true"]').focus({preventScroll:true});
  }

  // Use separate confirmation forms for actions that change ownership, freeze
  // a revision or release capacity. Only the operator initiates these changes.
  function editor(op, oldVersion) {
    if (!edit || !Object.hasOwn(actions,op)) return;
    const assign = () => pair(
      picker('Owner','owner',peopleOptions(panel,task.owner),true),
      picker('Independent reviewer','reviewer',peopleOptions(panel,task.reviewer),true));
    let body = '';
    let submitLabel = actions[op];
    const titleText = actions[op];
    const ownerName = person(task.owner);
    const reviewerName = person(task.reviewer);
    switch (op) {
      case 'reuse':
        if (!reusable) return;
        body = note('This copies the latest matching verified artifact into a new review for this task. No model call will be made.') +
          section('<dl>'+line('Source task',reuseSource.id)+line('Verified',when(reuseSource.verifiedAt))+line('Hash',reusable.hash)+'</dl>') +
          proof(reusable,reuseSource) + check('I checked the source version and its inputs against this task.');
        submitLabel = 'Reuse for review';
        break;
      case 'start':
        body = note('This records work already started by '+ownerName+'. It does not contact a model or launch a job.') +
          check('I confirmed that work has started.');
        break;
      case 'resume':
        body = note('Donna will check the prerequisites and available capacity again. Returning this task to the queue does not start a job.');
        break;
      case 'pause':
      case 'fail':
        body = note(op === 'pause' ? 'Pausing releases a reserved slot. Pause any separate process at its source as well.' :
          'Dependent work will wait. You can correct the task and return it to the queue.', true) +
          area(op === 'pause' ? 'Reason for pausing (optional)' : 'Issue and recovery plan (optional)','reason',600,'','',false);
        break;
      case 'reassign':
        body = note(state === 'reserved' ? 'Changing the owner releases this reservation. Reserve a new slot once the assignment is ready.' :
          'Choose separate people for delivery and review. Unavailable members can be assigned but block scheduling.') + assign();
        submitLabel = 'Save assignment';
        break;
      case 'editTask': {
        const others = data.tasks.filter(t => t.id !== taskId && !byId(t.panelId)?.review);
        const unavailable = task.depends.filter(id => !others.some(t => t.id === id));
        const choices = others.map(t =>
          `<label class="pd-check"><input type="checkbox" name="depends" value="${esc(t.id)}"${task.depends.includes(t.id) ? ' checked' : ''}><span>${esc(t.title)}<small>${esc(panelName(byId(t.panelId)))} · ${esc(statusLabel(t.status))}</small></span></label>`).join('');
        const skills = [['','Any'],['yap','Brief translation'],['design','Design & art'],['code','Code & UI/UX'],['research','Research & evidence'],['qa','Operations & QA']];
        body = inputField('Task name','title',task.title,180,true) + assign() +
          pair(picker('Required skill','skill',skills.map(([id,label])=>option(id,label,task.skill || task.specialty)).join('')),
            `<label>Estimated minutes<input type="number" name="estimate" min="1" max="43200" step="1" required value="${esc(task.estimate)}"></label>`) +
          area('Inputs (optional)','inputs',1800,task.inputs,'Keep credentials and private chats out of shared fields.',false) +
          area('Acceptance checks','checks',1200,task.checks) +
          area('Files and assets (optional)','assets',7800,task.assets.join('\n'),'Use one path per line, up to 32. Overlapping writes will wait.',false) +
          (choices ? `<fieldset><legend>Prerequisites</legend><div class="pd-checks">${choices}</div></fieldset>` : '') +
          (unavailable.length ? note('Some prerequisites are no longer accessible. Check with the other panel before removing them.',true)+check('Remove inaccessible prerequisites.') : '');
        submitLabel = 'Save task';
        break;
      }
      case 'submit':
        if (!canRevise) return;
        body = (latest ? note('This replacement enters review. Any pending handoff expires and dependent work must be checked again. Pause running dependents first.',true) : '') +
          area('Changes','summary',1000,'','Describe what changed from the previous baseline.') +
          area('Artifact or reference','artifact',3500,'','Provide the content or an exact link and immutable revision ID. This is a shared record.') +
          area('Evidence','evidence',2200,'','Give the results of checks and any known limitations.') +
          `<fieldset><legend>Code version (optional)</legend>${stack('<small>For code, provide all three fields together.</small>' +
           inputField('Branch','branch',latest?.branch) +
           pair(inputField('Base commit','base',latest?.commit),inputField('Resulting commit','commit')))}</fieldset>` +
          check('I have checked that this shared record excludes secrets and private conversations.');
        submitLabel = 'Submit for review';
        break;
      case 'verify':
        body = proof(latest) + area('Independent review evidence','evidence',2200,'','Attach the reviewer’s findings for these checks.') +
          check(reviewerName+' independently checked revision '+version+' and approved the result.');
        submitLabel = 'Record verification';
        break;
      case 'rollback': {
        const restore = versions.find(v => v.version === Number(oldVersion) && v.version < version);
        if (!canUndo || !restore) return;
        body = note('This copies revision '+restore.version+' into a new review. Prior records stay in history. Any open handoff expires. This does not revert a Git branch or change remote files.',true) +
          proof(restore) + check('I reviewed downstream work and want to restore this record.');
        submitLabel = 'Restore revision '+restore.version;
        break;
      }
      case 'offer':
        if (!eligible.length) return;
        body = note(ownerName+' remains responsible until the receiving panel accepts this exact revision.') +
          picker('Receiving panel','targetPanelId',option('','Choose a panel','')+eligible.map(p=>option(p.id,panelName(p),'')).join(''),true) +
          pair(picker('New owner','recipient','',true),picker('Independent reviewer','targetReviewer','',true)) +
          area('Next action','next',1000) + area('Open risks (optional)','risks',1000,'','',false) +
          proof(latest) + check('I reviewed revision '+version+' and its evidence for sharing with the receiving team.');
        break;
      case 'accept':
      case 'decline':
        if (!offer) return;
        body = transfer() + proof(latest) + (op === 'accept' ?
          check('I confirm that '+person(offer.recipient,target)+' accepts responsibility for revision '+offer.version+'.') :
          note('Declining ends the offer. Ownership stays with '+ownerName+'.', true));
        submitLabel = op === 'accept' ? 'Confirm transfer' : 'Decline handoff';
        break;
      default: return;
    }
    modal(titleText,task.title,
      `<form id="pd-form" class="pd-stack">${body}<p class="pd-alert" role="alert"></p></form>`,
      button('back','Cancel')+`<button class="btn ${['decline','fail'].includes(op) ? 'danger' : 'primary'}" type="submit" form="pd-form">${esc(submitLabel)}</button>`,'wide pd-task');
    root = $('.modal.pd-task');
    bind();
    const form = get('#pd-form');
    const select = key => form.elements.namedItem(key);
    const alert = get('.pd-alert');
    if (op === 'offer') {
      const receivers = select('targetPanelId');
      const recipient = select('recipient'), reviewer = select('targetReviewer');
      function setTeam() {
        const receiving = eligible.find(p => p.id === receivers.value);
        recipient.innerHTML = reviewer.innerHTML = peopleOptions(receiving,'',true);
        recipient.disabled = reviewer.disabled = !receiving;
      }
      receivers.onchange = setTeam;
      setTeam();
    }
    if (op === 'offer' || op === 'reassign' || op === 'editTask') {
      const owner = select(op === 'offer' ? 'recipient' : 'owner');
      const reviewer = select(op === 'offer' ? 'targetReviewer' : 'reviewer');
      function syncReviewers() {
        const author = state === 'review' && op === 'reassign' ? latest?.author : null;
        for (const choice of reviewer.options) {
          choice.disabled = !!choice.value && (choice.value === owner.value || choice.value === author || (author && choice.value === latest?.originalAuthor));
          if (choice.selected && choice.disabled) reviewer.value = '';
        }
      }
      owner.onchange = syncReviewers;
      syncReviewers();
    }
    if (op === 'submit') {
      const refs = ['branch','base','commit'].map(select);
      const sync = () => {
        const needed = refs.some(input => input.value.trim());
        refs.forEach(input => input.required = needed);
      };
      refs.forEach(input => input.oninput = sync);
      sync();
    }
    form.onsubmit = async event => {
      event.preventDefault();
      event.stopPropagation();
      if (busy) return;
      if (data !== panelUI.data || ws().id !== workspaceId) {
        alert.textContent = 'The workspace changed. Reopen this task before continuing.';
        return;
      }
      const entry = new FormData(form);
      const cmd = {op,taskId};
      for (const [k,v] of entry) cmd[k] = v.trim();
      if (op === 'reuse') {
        cmd.sourceId = reuseSource.id;
        cmd.hash = reusable.hash; cmd.version = reusable.version;
      }
      if (op === 'editTask') {
        cmd.assets = cmd.assets.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
        cmd.depends = entry.getAll('depends');
        cmd.estimate = Number(cmd.estimate);
        cmd.panelId = panel.id;
      }
      if (['offer','verify','accept','decline'].includes(op)) cmd.version = version;
      if (op === 'rollback') cmd.version = Number(oldVersion);
      if (op === 'verify') cmd.reviewer = task.reviewer;
      if (op === 'accept' || op === 'decline') cmd.offerId = offer.id;
      const submit = get('[type="submit"]');
      alert.textContent = '';
      busy = true;
      submit.disabled = true;
      try {
        if (await panelCommand(cmd,taskId) === false) {
          alert.textContent = 'The change was not saved. Check the current task and try again.';
        }
      } catch (error) {
        alert.textContent = error?.message || 'Unable to save this change.';
      } finally {
        busy = false;
        submit.disabled = false;
      }
    };
  }
  function bind() {
    root.onclick = event => {
      const el = event.target.closest('button[data-pd]');
      if (!el || busy) return;
      event.preventDefault();
      event.stopPropagation();
      const op = el.dataset.pd;
      if (op === 'home') return panelHome();
      if (data !== panelUI.data || ws().id !== workspaceId) {
        toast('The workspace changed. Reopen this task to continue.');
        return panelHome();
      }
      switch (op) {
        case 'tab': return renderTab(el.dataset.value);
        case 'back': return showPanelTask(taskId);
        case 'draft': return panelDraft(taskId);
        case 'run': if (edit && is('reserved')) return panelRun([taskId]); break;
        case 'open': return showPanelTask(el.dataset.value);
        default: return editor(op,el.dataset.value);
      }
    };
  }
  const workspaceId = ws().id;
  modal(task.title,panelName(panel),'',
    button('home','Back to panels') + (data.canEdit ? button('draft','Draft for Donna') : ''), 'wide pd-task');
  root = $('.modal.pd-task');
  bind();
  renderTab('overview');
}
