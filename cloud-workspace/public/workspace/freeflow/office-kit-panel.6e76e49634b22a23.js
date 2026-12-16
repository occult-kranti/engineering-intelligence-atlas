import { OFFICE_KIT_CATALOG, OFFICE_KIT_SURFACES, OFFICE_KIT_TEMPLATES, OfficeKitError, buildOfficeKitPlan, captureOfficeKitInventory, confirmOfficeKitCreation, isOfficeKitId, officeKitChoices, officeKitContextKey, officeKitCopyName, officeKitLabel, } from './office-kit.b2bbe3e8692b57fb.js';
let mountNumber = 0;
/** Three stages: choose an element, configure its scope, then review the exact result. */
export function mountOfficeKit(host, options) {
    const doc = host.ownerDocument, prefix = `office-kit-${++mountNumber}`;
    let disposed = false, busy = false, generation = 0, refreshPending = false, uncertain = false;
    let contextKey = '', reviewedContext = '', step = 1, selected = 'department';
    let reviewed = null, reviewedRequest = null;
    let createdSelection = null;
    let completed = false, drafted = false, nameEdited = false;
    const make = (tag, content = '', className = '') => {
        const element = doc.createElement(tag);
        element.textContent = content;
        if (className)
            element.className = className;
        return element;
    };
    const root = make('section', '', 'office-kit');
    root.setAttribute('aria-label', 'Office Kit');
    const heading = make('header', '', 'office-kit-heading');
    heading.append(make('p', 'REUSABLE OFFICE ELEMENTS', 'eyebrow'), make('h2', 'Office Kit'), make('p', 'Build a company, shape a team, or prepare a structural copy for Donna.', 'canvas-surface-intro'));
    const stepper = make('ol', '', 'office-kit-stepper');
    stepper.setAttribute('aria-label', 'Office Kit progress');
    const stepLabels = ['Choose', 'Configure', 'Review'].map((label, i) => { const item = make('li', `${i + 1} · ${label}`); stepper.append(item); return item; });
    const status = make('p', '', 'status office-kit-status');
    status.dataset.kitStatus = 'true';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.setAttribute('aria-atomic', 'true');
    const chooser = make('section', '', 'office-kit-choose'), catalog = make('div', '', 'office-kit-catalog');
    const chooserTitle = make('h3', 'Choose an element');
    chooserTitle.tabIndex = -1;
    chooser.append(chooserTitle, catalog);
    const configure = make('form', '', 'office-kit-configure');
    configure.dataset.kitForm = 'configure';
    const configureTitle = make('h3', 'Configure your element');
    configureTitle.tabIndex = -1;
    configure.append(configureTitle);
    const field = (key, labelText, control) => {
        const wrap = make('label', '', 'field office-kit-field');
        control.id = `${prefix}-${key}`;
        control.dataset.kitField = key;
        const title = make('span', labelText);
        wrap.htmlFor = control.id;
        wrap.append(title, control);
        configure.append(wrap);
        return { wrap, control, title };
    };
    const select = () => make('select');
    const mode = field('mode', 'Action', select());
    for (const [value, label] of [['new', 'Create a new element'], ['duplicate', 'Duplicate structure for review']]) {
        const o = make('option', label);
        o.value = value;
        mode.control.append(o);
    }
    const template = field('template', 'Starting template', select());
    const templateSummary = make('p', '', 'form-help');
    configure.append(templateSummary);
    const source = field('source', 'Source structure', select());
    const company = field('company', 'Destination company', select());
    const office = field('office', 'Destination office', select());
    const department = field('department', 'Department', select());
    const nameInput = make('input');
    nameInput.type = 'text';
    nameInput.required = true;
    nameInput.maxLength = 200;
    nameInput.autocomplete = 'off';
    const name = field('name', 'Name', nameInput);
    const roleInput = make('input');
    roleInput.type = 'text';
    roleInput.maxLength = 200;
    roleInput.autocomplete = 'off';
    const role = field('role', 'Role', roleInput);
    const scopeHint = make('p', '', 'form-help office-kit-scope-hint');
    configure.append(scopeHint);
    const templateHelp = make('p', '', 'form-help office-kit-choice-limit');
    configure.append(templateHelp);
    const configActions = make('div', '', 'office-kit-actions');
    const button = (label, key, className = 'secondary') => { const b = make('button', label, className); b.type = 'button'; b.dataset.kitAction = key; return b; };
    const selectedShortcut = button('Duplicate selected structure', 'selected', 'secondary office-kit-selection-action');
    chooser.append(selectedShortcut);
    const chooseAgain = button('Choose another element', 'choose'), review = button('Review', 'review', 'primary');
    review.type = 'submit';
    configActions.append(chooseAgain, review);
    configure.append(configActions);
    const preview = make('section', '', 'office-kit-preview');
    preview.dataset.kitPreview = 'true';
    const previewTitle = make('h3'), previewScope = make('p', '', 'office-kit-preview-scope'), previewState = make('p', '', 'office-kit-preview-state');
    previewTitle.tabIndex = -1;
    const miniature = make('div', '', 'office-kit-miniature');
    miniature.setAttribute('aria-hidden', 'true');
    const outline = make('ol', '', 'office-kit-outline'), previewSteps = make('ol', '', 'office-kit-plan-steps'), notes = make('ul', '', 'office-kit-notes');
    const raw = make('details', '', 'office-kit-proposal-details');
    raw.append(make('summary', 'Review the complete Donna draft'));
    const draftText = make('pre');
    raw.append(draftText);
    const reviewActions = make('div', '', 'office-kit-actions');
    const edit = button('Edit', 'edit'), create = button('Create record', 'create', 'primary'), draft = button('Send proposal to Donna draft', 'draft', 'secondary');
    const next = button('Open Office blueprint', 'next'), startAnother = button('New element', 'new');
    reviewActions.append(edit, create, draft, next, startAnother);
    preview.append(previewTitle, previewScope, previewState, miniature, outline, previewSteps, notes, raw, reviewActions);
    const surfaces = make('section', '', 'office-kit-surfaces');
    surfaces.append(make('h3', 'Continue with existing tools'));
    const surfacesList = make('div', '', 'office-kit-surface-grid');
    surfaces.append(surfacesList);
    const surfaceButtons = [], elementButtons = [];
    for (const item of OFFICE_KIT_SURFACES) {
        const b = button(item.title, `open-${item.target}`, 'office-kit-surface');
        b.append(make('small', item.detail));
        b.onclick = () => void task(async () => { await options.onOpen(item.target); });
        surfacesList.append(b);
        surfaceButtons.push(b);
    }
    root.append(heading, stepper, chooser, configure, preview, surfaces, status);
    host.append(root);
    function currentContext() {
        try {
            return options.context();
        }
        catch {
            return { snapshot: null, writable: false, unavailableReason: 'The workspace is unavailable. Refresh its connection.' };
        }
    }
    function canWrite(context = currentContext()) { return !!context.snapshot && context.writable && context.snapshot.access?.mode !== 'member'; }
    function selectedInfo() {
        const context = currentContext(), selection = context.selection;
        if (!canWrite(context) || !selection || !isOfficeKitId(selection.id))
            return null;
        const inventory = selection.kind === 'company' ? context.snapshot?.companies : selection.kind === 'office' ? context.snapshot?.offices
            : selection.kind === 'department' ? context.snapshot?.departments : selection.kind === 'employee' ? context.snapshot?.employees : undefined;
        if (!Array.isArray(inventory))
            return null;
        const item = inventory.find(row => row && typeof row === 'object' && row.id === selection.id);
        if (!item)
            return null;
        const employee = selection.kind === 'employee' ? context.snapshot?.employees?.find(e => e && typeof e === 'object' && e.id === selection.id) : undefined;
        if (employee?.status === 'fired')
            return null;
        return { selection: { ...selection }, name: officeKitLabel(item.name), manage: employee?.kind === 'assistant',
            element: (selection.kind === 'employee' ? 'desk' : selection.kind) };
    }
    function setStatus(message) { if (!disposed)
        status.textContent = message; }
    function markInvalid() { reviewed = null; reviewedRequest = null; createdSelection = null; completed = false; drafted = false; }
    function syncControls() {
        const writable = canWrite();
        root.setAttribute('aria-busy', String(busy));
        const info = selectedInfo();
        selectedShortcut.disabled = busy || !info;
        selectedShortcut.textContent = info ? `${info.manage ? 'Manage assistant' : 'Duplicate structure'} · ${info.name}` : 'Select an office element to duplicate';
        for (const input of Array.from(configure.querySelectorAll('input,select')))
            input.disabled = busy || !writable;
        for (const b of elementButtons)
            b.disabled = busy;
        for (const b of surfaceButtons)
            b.disabled = busy;
        chooseAgain.disabled = busy;
        review.disabled = busy || !writable;
        edit.disabled = busy || completed;
        draft.disabled = busy || !writable || !reviewed || drafted || completed || uncertain;
        create.disabled = busy || !writable || !reviewed?.command || !options.onCreateCommand || uncertain || completed;
        create.hidden = !reviewed?.command || !options.onCreateCommand;
        next.hidden = !completed && !uncertain && reviewed?.readiness !== 'reuse-assistant';
        next.disabled = busy || !writable;
        if (uncertain)
            next.textContent = 'Inspect current records';
        startAnother.hidden = !completed;
        startAnother.disabled = busy;
        mode.control.disabled = busy || !writable || selected === 'sub-donna';
        if (!writable && !busy)
            setStatus(currentContext().unavailableReason ? officeKitLabel(currentContext().unavailableReason, 300) : 'Open the connected owner workspace to create or prepare office changes.');
    }
    function showStep(value, focusStage = false) {
        step = value;
        chooser.hidden = step !== 1;
        configure.hidden = step !== 2;
        preview.hidden = step !== 3;
        for (let i = 0; i < stepLabels.length; i++) {
            const label = stepLabels[i];
            label.classList.toggle('is-current', i + 1 === step);
            if (i + 1 === step)
                label.setAttribute('aria-current', 'step');
            else
                label.removeAttribute('aria-current');
        }
        syncControls();
        if (focusStage)
            (step === 1 ? chooserTitle : step === 2 ? configureTitle : previewTitle).focus({ preventScroll: true });
    }
    function scopeValue() {
        return { ...(company.control.value ? { companyId: company.control.value } : {}),
            ...(!office.wrap.hidden && office.control.value ? { officeId: office.control.value } : {}),
            ...(!department.wrap.hidden && department.control.value ? { departmentId: department.control.value } : {}) };
    }
    function sourceKind() { return selected === 'desk' || selected === 'sub-donna' ? 'employee' : selected; }
    function replaceOptions(control, values, placeholder, wanted) {
        control.replaceChildren();
        const empty = make('option', placeholder);
        empty.value = '';
        control.append(empty);
        for (const value of values) {
            const option = make('option', `${value.name} · ${value.id}`);
            option.value = value.id;
            control.append(option);
        }
        control.value = values.some(value => value.id === wanted) ? wanted : '';
    }
    function configureVisibility() {
        source.wrap.hidden = mode.control.value !== 'duplicate';
        office.wrap.hidden = selected === 'company' || selected === 'office';
        department.wrap.hidden = selected === 'company' || selected === 'office';
        role.wrap.hidden = selected !== 'desk' && selected !== 'sub-donna';
        role.control.required = !role.wrap.hidden;
        name.control.maxLength = selected === 'company' ? 200 : 150;
        company.title.textContent = selected === 'company' ? 'Optional parent company' : 'Destination company';
        department.title.textContent = selected === 'department' ? 'Optional parent department' : selected === 'sub-donna' ? 'Department assistant (optional)' : 'Department (optional)';
        office.title.textContent = selected === 'sub-donna' ? 'Office assistant (optional)' : 'Destination office';
        scopeHint.textContent = selected === 'company' ? 'Leave the parent blank for an independent company. Parent links require a reviewed Donna proposal.'
            : selected === 'department' ? 'A department parent stays within this office. Nested structures are reviewed as proposals.'
                : selected === 'sub-donna' ? 'Choose the deepest scope to configure. Its permanent assistant is reused; no second owner is hired.'
                    : selected === 'desk' ? 'Creating the employee and placing its desk are separate saved changes.' : 'The new office will receive its own permanent assistant.';
    }
    function updateChoices(wanted = scopeValue()) {
        const context = currentContext(), snapshot = context.snapshot;
        configureVisibility();
        try {
            const choice = snapshot ? officeKitChoices(snapshot, wanted, selected, context.selection) : { companies: [], offices: [], departments: [], sources: [], omitted: 0 };
            replaceOptions(company.control, choice.companies, selected === 'company' ? 'Portfolio · no parent company' : 'Choose company', wanted.companyId ?? '');
            replaceOptions(office.control, choice.offices, selected === 'sub-donna' ? 'Company assistant' : 'Choose office', wanted.officeId ?? '');
            replaceOptions(department.control, choice.departments, selected === 'department' ? 'Top-level department' : selected === 'sub-donna' ? 'Office assistant' : 'Office-wide specialist', wanted.departmentId ?? '');
            const selectedSource = source.control.value || (context.selection?.kind === sourceKind() ? context.selection.id : '');
            replaceOptions(source.control, choice.sources, 'Choose source structure', selectedSource);
            templateHelp.textContent = choice.omitted ? `${choice.omitted} additional choices are omitted. Focus the needed object on the canvas, then reopen Office Kit.` : '';
        }
        catch (error) {
            for (const control of [company.control, office.control, department.control, source.control])
                control.replaceChildren();
            setStatus(error instanceof OfficeKitError ? error.message : 'The workspace inventory could not be read.');
        }
        syncControls();
    }
    function defaultScope(context) {
        if (selected === 'company')
            return {};
        const focus = context.focus;
        if (focus && focus.kind !== 'portfolio')
            return {
                companyId: focus.companyId,
                ...(selected !== 'office' && focus.kind !== 'company' ? { officeId: focus.officeId } : {}),
                ...(selected !== 'office' && selected !== 'department' && focus.kind === 'department' ? { departmentId: focus.departmentId } : {}),
            };
        return context.snapshot?.activeCompanyId ? { companyId: context.snapshot.activeCompanyId } : {};
    }
    function applyTemplate() {
        const item = OFFICE_KIT_TEMPLATES.find(t => t.id === template.control.value && t.element === selected);
        if (!item)
            return;
        name.control.value = item.name;
        role.control.value = item.role;
        templateSummary.textContent = item.summary;
        nameEdited = false;
    }
    function copySourceName() {
        if (mode.control.value !== 'duplicate' || nameEdited || !source.control.value)
            return;
        const snapshot = currentContext().snapshot;
        const rows = selected === 'company' ? snapshot?.companies : selected === 'office' ? snapshot?.offices : selected === 'department' ? snapshot?.departments : snapshot?.employees;
        const item = rows?.find(row => row.id === source.control.value);
        if (!item)
            return;
        name.control.value = officeKitCopyName(item.name, selected);
        if (selected === 'desk')
            role.control.value = officeKitLabel(item.role ?? '', 200);
    }
    function begin(element = selected, requestedMode = 'new') {
        if (disposed || busy || !OFFICE_KIT_CATALOG.some(item => item.element === element))
            return;
        selected = element;
        markInvalid();
        nameEdited = false;
        contextKey = officeKitContextKey(currentContext());
        mode.control.value = selected === 'sub-donna' ? 'new' : requestedMode;
        template.control.replaceChildren();
        for (const item of OFFICE_KIT_TEMPLATES.filter(t => t.element === selected)) {
            const o = make('option', item.title);
            o.value = item.id;
            template.control.append(o);
        }
        applyTemplate();
        source.control.value = '';
        configureTitle.textContent = OFFICE_KIT_CATALOG.find(item => item.element === selected).label;
        updateChoices(defaultScope(currentContext()));
        copySourceName();
        setStatus(uncertain ? 'An earlier creation is unconfirmed. Check the workspace before creating another element.' : '');
        showStep(2, true);
        for (const b of elementButtons)
            b.classList.toggle('is-selected', b.dataset.kitElement === selected);
    }
    for (const item of OFFICE_KIT_CATALOG) {
        const b = button('', `choose-${item.element}`, 'office-kit-card');
        b.dataset.kitElement = item.element;
        b.append(make('span', item.mark, 'office-kit-card-mark'), make('strong', item.label), make('small', item.detail));
        b.onclick = () => begin(item.element);
        catalog.append(b);
        elementButtons.push(b);
    }
    selectedShortcut.onclick = () => {
        if (disposed || busy)
            return;
        const info = selectedInfo();
        if (!info)
            return;
        if (info.manage)
            void task(async () => { await options.onOpen('crew', info.selection); });
        else
            begin(info.element, 'duplicate');
    };
    function request() {
        return { element: selected, mode: mode.control.value, templateId: template.control.value,
            name: name.control.value, role: role.control.value, scope: scopeValue(),
            source: mode.control.value === 'duplicate' && source.control.value ? { kind: sourceKind(), id: source.control.value } : null };
    }
    function renderPlan(plan) {
        previewTitle.textContent = plan.title;
        previewScope.textContent = `Destination · ${plan.scopeLabel}`;
        previewState.textContent = plan.readiness === 'native-record' ? 'Ready to save a new definition' : plan.readiness === 'reuse-assistant' ? 'Existing assistant · configuration proposal' : 'Structural proposal · not applied';
        miniature.replaceChildren();
        miniature.dataset.element = plan.element;
        const cells = plan.element === 'company' ? ['Main office', 'Engineering', 'Research'] : plan.element === 'desk' ? ['Specialist', 'Placement next'] : plan.element === 'sub-donna' ? ['Existing Donna', 'Reviewed role'] : [plan.name, 'Scope assistant'];
        for (const label of cells)
            miniature.append(make('span', label, 'office-kit-preview-cell'));
        outline.replaceChildren();
        for (const item of plan.structure.slice(0, 8))
            outline.append(make('li', `${item.kind} · ${item.name}${item.reuseNativeSeed ? ' · reuse standard team member' : ''}`));
        if (plan.structure.length > 8)
            outline.append(make('li', `+ ${plan.structure.length - 8} more structural records in the complete draft`));
        previewSteps.replaceChildren();
        for (const instruction of plan.steps)
            previewSteps.append(make('li', instruction));
        notes.replaceChildren();
        for (const note of plan.notes)
            notes.append(make('li', note));
        draftText.textContent = plan.draft;
        create.textContent = plan.element === 'desk' ? 'Create specialist' : `Create ${plan.element}`;
        next.textContent = plan.element === 'sub-donna' ? 'Open Donna & sub-Donnas' : plan.element === 'company' ? 'Open company relationships' : 'Open Office blueprint';
        syncControls();
    }
    function reviewCurrent() {
        if (disposed || busy)
            return;
        try {
            const context = currentContext();
            if (officeKitContextKey(context) !== contextKey) {
                refresh();
                throw new OfficeKitError('SCOPE_CHANGED', 'The selected workspace changed. Review the new scope before continuing.');
            }
            const input = request(), plan = buildOfficeKitPlan(context, input);
            reviewed = plan;
            reviewedRequest = input;
            reviewedContext = contextKey;
            completed = false;
            drafted = false;
            renderPlan(plan);
            setStatus(uncertain ? 'An earlier creation is unconfirmed. Check the existing records; creation remains locked in this panel.' : 'Review the scope and structure before continuing.');
            showStep(3, true);
        }
        catch (error) {
            setStatus(error instanceof OfficeKitError ? error.message : 'Review the fields and connected workspace before continuing.');
        }
    }
    function freshPlan() {
        if (!reviewed || !reviewedRequest)
            throw new OfficeKitError('REVIEW_REQUIRED', 'Review the element before continuing.');
        const context = currentContext();
        if (officeKitContextKey(context) !== reviewedContext)
            throw new OfficeKitError('SCOPE_CHANGED', 'The selected workspace changed. Review the destination again.');
        const plan = buildOfficeKitPlan(context, reviewedRequest);
        if (plan.reviewKey !== reviewed.reviewKey)
            throw new OfficeKitError('SOURCE_CHANGED', 'The source or destination changed after review. Refresh and review the current structure.');
        return { context, plan };
    }
    async function task(operation) {
        if (disposed || busy)
            return;
        busy = true;
        const mine = ++generation;
        syncControls();
        try {
            await operation();
        }
        catch (error) {
            if (!disposed && mine === generation)
                setStatus(error instanceof OfficeKitError ? error.message : 'The action was not confirmed. Inspect the current workspace or Donna draft before trying again.');
        }
        finally {
            if (!disposed && mine === generation) {
                busy = false;
                if (refreshPending) {
                    refreshPending = false;
                    if (!completed)
                        refresh();
                    else
                        contextKey = officeKitContextKey(currentContext());
                }
                syncControls();
            }
        }
    }
    configure.onsubmit = event => { event.preventDefault(); reviewCurrent(); };
    chooseAgain.onclick = () => { if (!busy && !disposed) {
        markInvalid();
        showStep(1, true);
    } };
    edit.onclick = () => { if (!busy && !disposed && !completed) {
        markInvalid();
        showStep(2, true);
    } };
    create.onclick = () => void task(async () => {
        if (uncertain || completed || !options.onCreateCommand)
            return;
        const current = freshPlan();
        if (!current.plan.command)
            throw new OfficeKitError('PROPOSAL_ONLY', 'Send this proposal to Donna for review.');
        const before = captureOfficeKitInventory(current.context.snapshot);
        // The native commands allocate fresh identities but have no idempotency key.
        // Keep this latch after any rejected/queued/invalid response: never auto-retry.
        uncertain = true;
        try {
            const result = await options.onCreateCommand(current.plan.command);
            if (disposed)
                return;
            createdSelection = confirmOfficeKitCreation(current.plan, before, result);
            uncertain = false;
            completed = true;
            previewState.textContent = 'New definition confirmed';
            setStatus(`${current.plan.name} was saved with a fresh identity in ${current.plan.scopeLabel}. No work was requested by Office Kit.${current.plan.element === 'desk' ? ' Place its desk in Office blueprint.' : ''}`);
        }
        catch (error) {
            if (disposed)
                return;
            previewState.textContent = 'Creation unconfirmed · inspect existing records';
            throw error instanceof OfficeKitError ? error : new OfficeKitError('UNCONFIRMED', 'Creation was not confirmed. Inspect the current records before trying again; this panel will not resend it.');
        }
    });
    draft.onclick = () => void task(async () => {
        if (drafted || completed || uncertain)
            return;
        const current = freshPlan();
        await options.onDraft(current.plan.draft);
        if (disposed)
            return;
        drafted = true;
        setStatus('The structural proposal was added to your Donna draft. It has not been sent or applied.');
    });
    next.onclick = () => void task(async () => {
        if (!canWrite())
            return;
        const target = selected === 'sub-donna' ? 'crew' : selected === 'company' ? 'portfolio' : uncertain && selected === 'desk' ? 'office-people' : 'workspace-blueprint';
        const selection = completed ? createdSelection : selected === 'sub-donna' ? { kind: 'employee', id: freshPlan().plan.assistantId } : null;
        await options.onOpen(target, selection ?? undefined);
    });
    startAnother.onclick = () => begin(selected);
    const changed = () => { if (disposed || busy)
        return; markInvalid(); if (step === 3)
        showStep(2); };
    name.control.oninput = () => { nameEdited = true; changed(); };
    role.control.oninput = changed;
    template.control.onchange = () => { changed(); applyTemplate(); copySourceName(); };
    mode.control.onchange = () => { changed(); updateChoices(); copySourceName(); };
    source.control.onchange = () => { changed(); copySourceName(); };
    company.control.onchange = () => { changed(); updateChoices({ companyId: company.control.value }); };
    office.control.onchange = () => { changed(); updateChoices({ companyId: company.control.value, officeId: office.control.value }); };
    department.control.onchange = changed;
    function refresh() {
        if (disposed)
            return;
        if (busy) {
            refreshPending = true;
            return;
        }
        const context = currentContext(), nextKey = officeKitContextKey(context);
        if (contextKey && contextKey !== nextKey) {
            markInvalid();
            contextKey = nextKey;
            name.control.value = '';
            role.control.value = '';
            source.control.value = '';
            nameEdited = false;
            updateChoices(defaultScope(context));
            showStep(1);
            if (canWrite(context))
                setStatus('Workspace selection changed. Choose an element for this scope.');
        }
        else {
            contextKey = nextKey;
            if (step === 2)
                updateChoices();
            syncControls();
        }
    }
    contextKey = officeKitContextKey(currentContext());
    showStep(1);
    refresh();
    return { refresh, begin, destroy() {
            if (disposed)
                return;
            disposed = true;
            generation++;
            reviewed = null;
            reviewedRequest = null;
            createdSelection = null;
            for (const control of Array.from(root.querySelectorAll('button,input,select'))) {
                control.onclick = null;
                control.oninput = null;
                control.onchange = null;
            }
            configure.onsubmit = null;
            root.remove();
        } };
}
