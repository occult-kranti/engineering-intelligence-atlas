const make = (tag, text) => {
    const node = document.createElement(tag);
    if (text !== undefined)
        node.textContent = text;
    return node;
};
/** One popup section inside the existing canvas workspace. No polling or hidden jobs. */
export function mountControlSessions(host, bridge, getScope) {
    let disposed = false, busy = false, generation = 0, displayedId = '', sessions = [];
    let currentVersion;
    const panel = make('section');
    panel.className = 'panel control-sessions';
    panel.setAttribute('aria-labelledby', 'control-sessions-title');
    const title = make('h2', 'Chat control & session handoff');
    title.id = 'control-sessions-title';
    const description = make('p', 'Connect ChatGPT or Claude to a named department. Each session keeps its permissions, budget, version pins and next steps together.');
    description.className = 'muted';
    const status = make('p');
    status.id = 'control-session-status';
    status.className = 'status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    const refresh = make('button', 'Refresh sessions');
    refresh.type = 'button';
    refresh.className = 'secondary';
    refresh.id = 'control-session-refresh';
    const selected = make('select');
    selected.id = 'control-session-select';
    const detail = make('dl');
    detail.className = 'control-session-details';
    detail.id = 'control-session-details';
    const field = (label, input) => { const node = make('label', label); node.className = 'field'; node.append(input); return node; };
    const select = (values, id) => { const node = make('select'); node.id = id; for (const value of values) {
        const option = make('option', value);
        option.value = value;
        node.append(option);
    } return node; };
    const client = select(['chatgpt', 'claude', 'vscode', 'donna'], 'control-session-client');
    const runtime = select(['local', 'vastai', 'remote'], 'control-session-runtime');
    const department = make('select');
    department.id = 'control-session-department';
    department.required = true;
    const repository = make('input');
    repository.id = 'control-session-repository';
    repository.required = true;
    repository.value = 'occult-kranti/engineering-intelligence-atlas';
    repository.maxLength = 201;
    repository.pattern = '[A-Za-z0-9_.\\-]{1,100}/[A-Za-z0-9_.\\-]{1,100}';
    const ttl = select(['30', '60', '120'], 'control-session-ttl');
    const execution = make('input');
    execution.type = 'checkbox';
    execution.id = 'control-session-execution';
    const budget = make('input');
    budget.id = 'control-session-budget';
    budget.type = 'number';
    budget.min = '0';
    budget.max = '10000';
    budget.step = '0.01';
    budget.value = '0';
    budget.disabled = true;
    const form = make('form');
    form.id = 'control-session-form';
    form.className = 'stack';
    const submit = make('button', 'Create scoped session');
    submit.type = 'submit';
    submit.id = 'control-session-create';
    const runtimeHelp = make('p', 'Choose the context of the runtime you have already attached. Its hardware connection and provider credentials stay in the private runtime.');
    runtimeHelp.className = 'form-help';
    form.append(field('Chat client', client), field('Department in the active company', department), field('Repository', repository), field('Runtime context', runtime), runtimeHelp, field('Expires after (minutes)', ttl), field('Allow job enqueue and cancellation within native authority', execution), field('Total job budget for this session (USD)', budget), submit);
    const createDetails = make('details');
    const createSummary = make('summary', 'Start a new chat session');
    createDetails.append(createSummary, form);
    const copy = make('button', 'Copy local chat connection');
    copy.type = 'button';
    copy.id = 'control-session-copy';
    const revoke = make('button', 'Revoke chat access');
    revoke.type = 'button';
    revoke.id = 'control-session-revoke';
    revoke.className = 'secondary';
    const close = make('button', 'Close after handoff');
    close.type = 'button';
    close.id = 'control-session-close';
    close.className = 'secondary';
    const actionRow = make('div');
    actionRow.className = 'row wrap';
    actionRow.append(copy, revoke, close);
    const note = make('p', 'Revoking a session blocks future chat requests. Inspect active jobs separately to confirm cancellation and any usage already sent.');
    note.className = 'form-help';
    const summary = make('textarea');
    summary.id = 'control-session-summary';
    summary.maxLength = 4000;
    summary.required = true;
    summary.rows = 3;
    const completed = make('textarea');
    completed.id = 'control-session-completed';
    completed.maxLength = 24000;
    completed.rows = 2;
    const next = make('textarea');
    next.id = 'control-session-next';
    next.maxLength = 24000;
    next.rows = 3;
    const blockers = make('textarea');
    blockers.id = 'control-session-blockers';
    blockers.maxLength = 24000;
    blockers.rows = 2;
    const evidence = make('textarea');
    evidence.id = 'control-session-evidence';
    evidence.maxLength = 24000;
    evidence.rows = 2;
    const handoff = make('form');
    handoff.id = 'control-handoff-form';
    handoff.className = 'stack';
    const save = make('button', 'Save session handoff');
    save.type = 'submit';
    save.id = 'control-session-save';
    handoff.append(field('Session summary', summary), field('Completed and verified — one per line', completed), field('Next steps — one per line', next), field('Blockers or unverified work — one per line', blockers), field('Evidence and commit links — one per line', evidence), save);
    const previous = make('pre');
    previous.id = 'control-session-handoff';
    previous.className = 'control-session-handoff';
    previous.setAttribute('aria-label', 'Latest saved handoff');
    const receipts = make('div');
    receipts.id = 'control-session-receipts';
    receipts.className = 'control-session-receipts';
    panel.append(title, description, refresh, status, field('Saved session', selected), detail, receipts, actionRow, note, createDetails, handoff, previous);
    host.append(panel);
    const current = () => sessions.find(s => s.id === selected.value);
    const controls = Array.from(panel.querySelectorAll('button'));
    const setBusy = (value) => { busy = value; panel.setAttribute('aria-busy', String(value)); for (const button of controls)
        button.disabled = value; selected.disabled = value; if (!value)
        renderDetail(); };
    const renderDetail = () => {
        detail.replaceChildren();
        receipts.replaceChildren();
        const session = current();
        if ((session?.id || '') !== displayedId) {
            for (const input of [summary, completed, next, blockers, evidence])
                input.value = '';
            displayedId = session?.id || '';
        }
        for (const button of [copy, revoke, close, save])
            button.disabled = busy || !session || session.state !== 'active';
        if (!session) {
            previous.textContent = '';
            return;
        }
        // This panel is the local owner's surface: revoking chat must not strand a
        // final handoff. The scoped HTTP token remains denied after expiry/revocation.
        save.disabled = busy || session.state === 'closed';
        close.disabled = busy || session.state === 'closed' || !session.checkpoints.length;
        const pairs = [['Access', session.state], ['Department', `${session.companyId} / ${session.departmentId}`], ['Client / runtime', `${session.client} / ${session.runtime}`], ['Expiry', new Date(session.expiresAt).toLocaleString()], ['Last used', session.lastUsedAt ? new Date(session.lastUsedAt).toLocaleString() : 'Waiting for chat connection'], ['Version', `${session.version.branch} · ${session.version.commit.slice(0, 12)}${session.version.dirty ? ' · uncommitted changes' : ''}`], ['Budget reserved', `$${session.reservedUsd.toFixed(2)} / $${session.maxTotalUsd.toFixed(2)}`], ['Capabilities', session.capabilities.join(', ')], ['Skill version', session.version.skillsSha256], ['Tool version', session.version.toolsSha256]];
        for (const [label, value] of pairs)
            detail.append(make('dt', label), make('dd', value));
        if (currentVersion !== undefined) {
            const same = currentVersion && ['commit', 'branch', 'skillsSha256', 'toolsSha256', 'dirty'].every(key => currentVersion[key] === session.version[key]);
            detail.append(make('dt', 'Current checkout'), make('dd', currentVersion === null ? 'Unavailable; owner handoff and revocation remain accessible.' : same ? 'Matches the saved version pins.' : 'Changed. Open a newly reviewed session before dispatching more work.'));
        }
        const commands = session.commands || [];
        receipts.append(make('h3', `Command receipts (${session.receiptCount})`));
        if (!commands.length)
            receipts.append(make('p', 'No command receipts recorded in this session.'));
        else {
            const list = make('ul');
            for (const command of commands.slice(-20))
                list.append(make('li', `${command.id} · ${command.state}${command.jobId ? ' · job ' + command.jobId : ''}`));
            receipts.append(list);
            if (session.receiptCount > 20)
                receipts.append(make('p', 'Showing the latest 20 command links. Inspect a specific command ID through control_status or the owner journal.'));
            if (commands.some(command => command.state !== 'applied'))
                receipts.append(make('p', 'Pending or uncertain delivery: inspect the existing command ID before retrying. A timeout does not prove that the job was rejected.'));
        }
        const checkpoint = session.checkpoints.at(-1);
        previous.textContent = checkpoint ? [checkpoint.summary, ...checkpoint.completed.map(x => 'Done: ' + x), ...checkpoint.nextSteps.map(x => 'Next: ' + x), ...checkpoint.blockers.map(x => 'Blocked: ' + x), ...checkpoint.evidence.map(x => 'Evidence: ' + x)].join('\n') : 'No handoff saved yet.';
    };
    const update = (result) => {
        if (!result.ok)
            throw new Error(result.error || 'Session operation was not confirmed. Refresh before retrying.');
        if (result.version !== undefined) {
            currentVersion = result.version;
            execution.disabled = currentVersion === null || currentVersion.dirty;
            if (execution.disabled) {
                execution.checked = false;
                budget.disabled = true;
                budget.required = false;
                budget.value = '0';
            }
        }
        if (result.sessions)
            sessions = result.sessions;
        if (result.session)
            sessions = [...sessions.filter(s => s.id !== result.session.id), result.session];
        const id = result.session?.id || selected.value;
        selected.replaceChildren();
        for (const session of sessions) {
            const option = make('option', `${session.client} · ${session.departmentId} · ${session.state} · ${session.id.slice(-12)}`);
            option.value = session.id;
            selected.append(option);
        }
        if (sessions.some(s => s.id === id))
            selected.value = id;
        renderDetail();
    };
    const task = async (operation) => {
        if (disposed || busy)
            return;
        const mine = ++generation;
        setBusy(true);
        try {
            await operation();
        }
        catch (error) {
            if (!disposed && mine === generation)
                status.textContent = error instanceof Error ? error.message : 'Session operation needs review.';
        }
        finally {
            if (!disposed && mine === generation)
                setBusy(false);
        }
    };
    const refreshScope = () => {
        const scope = getScope(), lastDepartment = department.value;
        department.replaceChildren();
        for (const d of scope.departments || [])
            if (d.companyId === scope.activeCompanyId) {
                const o = make('option', d.name);
                o.value = d.id;
                department.append(o);
            }
        if (Array.from(department.options).some(o => o.value === lastDepartment))
            department.value = lastDepartment;
    };
    createDetails.ontoggle = () => { if (!disposed && createDetails.open && !busy)
        refreshScope(); };
    department.onfocus = () => { if (!disposed && !busy)
        refreshScope(); };
    const load = async () => {
        refreshScope();
        if (!bridge?.controlSessionSnapshot) {
            status.textContent = 'Open the private Donna desktop or its paired local dashboard to manage chat sessions.';
            form.hidden = true;
            handoff.hidden = true;
            actionRow.hidden = true;
            return;
        }
        const result = await bridge.controlSessionSnapshot();
        if (disposed)
            return;
        update(result);
        if (result.versionError) {
            status.textContent = 'Workspace version is unavailable. Existing session evidence and revocation remain accessible. Repair the checkout before creating new execution access.';
            return;
        }
        if (currentVersion?.dirty) {
            status.textContent = 'The checkout has uncommitted changes. Reading and handoffs remain available. Commit reviewed changes before creating job execution access.';
            return;
        }
        status.textContent = sessions.length ? `${sessions.filter(s => s.state === 'active').length} active chat sessions. Refresh to inspect expiry or a new handoff.` : 'No chat session has control. Create a scoped session when you are ready.';
    };
    refresh.onclick = () => void task(load);
    selected.onchange = renderDetail;
    execution.onchange = () => { budget.disabled = !execution.checked; budget.required = execution.checked; if (!execution.checked)
        budget.value = '0'; };
    form.onsubmit = event => {
        event.preventDefault();
        void task(async () => {
            if (!bridge?.openControlSession || !form.reportValidity())
                return;
            if (execution.checked && execution.disabled)
                throw new Error('A clean reviewed checkout is required before creating job execution access.');
            const scope = getScope();
            if (!scope.activeCompanyId || !(scope.departments || []).some(d => d.id === department.value && d.companyId === scope.activeCompanyId))
                throw new Error('Refresh sessions after selecting a company and department.');
            const result = await bridge.openControlSession({ id: 'session-' + crypto.randomUUID(), client: client.value, runtime: runtime.value, companyId: scope.activeCompanyId, departmentId: department.value, repository: repository.value.trim(), ttlMinutes: Number(ttl.value), maxTotalUsd: execution.checked ? Number(budget.value) : 0, capabilities: execution.checked ? ['read', 'handoff.write', 'jobs.enqueue', 'jobs.cancel'] : ['read', 'handoff.write'] });
            if (disposed)
                return;
            update(result);
            status.textContent = 'Session saved. Copy its local connection configuration into your approved chat bridge. No job has been started.';
        });
    };
    copy.onclick = () => void task(async () => { const session = current(); if (!session || !bridge?.copyControlSessionConnection)
        return; const result = await bridge.copyControlSessionConnection(session.id); if (!result.ok)
        throw new Error(result.error || 'Connection was not copied.'); if (!disposed)
        status.textContent = 'Local connection configuration copied. It references a private token file; keep it on this computer. Use an approved private MCP tunnel for a remote chat client.'; });
    const release = (closed) => void task(async () => { const s = current(); if (!s || !bridge?.revokeControlSession)
        return; const result = await bridge.revokeControlSession({ id: s.id, expectedRevision: s.revision, close: closed }); if (disposed)
        return; update(result); status.textContent = closed ? 'Session closed with its saved handoff.' : 'Chat access revoked. Check existing jobs for their final outcomes.'; });
    revoke.onclick = () => release(false);
    close.onclick = () => release(true);
    handoff.onsubmit = event => { event.preventDefault(); void task(async () => { const s = current(); if (!s || !bridge?.checkpointControlSession || !handoff.reportValidity())
        return; const lines = (value) => { const rows = value.split('\n').map(x => x.trim()).filter(Boolean); if (rows.length > 24 || rows.some(x => new TextEncoder().encode(x).length > 1000))
        throw new Error('Use up to 24 lines per handoff field, each at most 1,000 UTF-8 bytes.'); return rows; }; const result = await bridge.checkpointControlSession({ id: 'handoff-' + crypto.randomUUID(), sessionId: s.id, expectedRevision: s.revision, summary: summary.value, completed: lines(completed.value), nextSteps: lines(next.value), blockers: lines(blockers.value), evidence: lines(evidence.value) }); if (disposed)
        return; update(result); status.textContent = 'Handoff saved with the session version and revision.'; }); };
    void task(load);
    return { refresh: () => task(load), destroy() { disposed = true; generation++; panel.remove(); for (const button of controls)
            button.onclick = null; form.onsubmit = null; handoff.onsubmit = null; selected.onchange = null; execution.onchange = null; createDetails.ontoggle = null; department.onfocus = null; } };
}
