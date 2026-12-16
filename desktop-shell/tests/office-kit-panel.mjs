import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { createModuleLoader } from './renderer-module-loader.mjs';

const assistant = (id, companyId, officeId = null, departmentId = null) => ({ id, companyId, officeId, departmentId, name: 'Scope assistant', role: 'Coordinator', kind: 'assistant', status: 'active' });
function snapshot() {
  return {
    activeCompanyId: 'c1',
    companies: [{ id: 'c1', name: 'Yuga', status: 'active', assistantId: 'a-c1' }, { id: 'c2', name: 'Research', status: 'active', assistantId: 'a-c2' }],
    offices: [{ id: 'o1', companyId: 'c1', name: 'Main office', status: 'active', assistantId: 'a-o1' }, { id: 'o2', companyId: 'c2', name: 'Lab', status: 'active', assistantId: 'a-o2' }],
    departments: [{ id: 'd1', companyId: 'c1', officeId: 'o1', name: 'Engineering', status: 'active', assistantId: 'a-d1', parentDepartmentId: null }],
    employees: [assistant('a-c1', 'c1'), assistant('a-c2', 'c2'), assistant('a-o1', 'c1', 'o1'), assistant('a-o2', 'c2', 'o2'), assistant('a-d1', 'c1', 'o1', 'd1'),
      { id: 'e1', companyId: 'c1', officeId: 'o1', departmentId: 'd1', name: 'Reviewer', role: 'Review evidence', kind: 'specialist', status: 'active' }],
    lastAction: null,
  };
}
const flush = async () => { for (let i = 0; i < 4; i++) await new Promise(setImmediate); };
async function setup(t, overrides = {}) {
  const dom = new JSDOM('<!doctype html><html lang="en"><head><title>Office Kit test</title></head><body><main id="host"></main></body></html>', { url: 'http://127.0.0.1', runScripts: 'outside-only' });
  dom.window.TextEncoder = TextEncoder;
  const state = { context: { snapshot: snapshot(), writable: true, focus: { kind: 'office', companyId: 'c1', officeId: 'o1' }, selection: { kind: 'department', id: 'd1' } }, commands: [], drafts: [], opened: [], ...overrides.state };
  const { mountOfficeKit } = createModuleLoader(dom.window, path.resolve('dist/renderer')).run('freeflow/office-kit-panel.js');
  let panel;
  const options = {
    context: () => state.context,
    onDraft: async text => { state.drafts.push(text); if (overrides.draft) await overrides.draft(text, state); },
    onOpen: async (target, selection) => { state.opened.push({ target, selection }); if (overrides.open) await overrides.open(target, selection, state); },
    onCreateCommand: async command => {
      state.commands.push(command);
      if (overrides.create) return await overrides.create(command, state, panel);
      const next = structuredClone(state.context.snapshot);
      if (command.action === 'create_department') {
        const office = next.offices.find(o => o.id === command.officeId);
        next.departments.push({ id: 'new-department', name: command.name, companyId: office.companyId, officeId: office.id, status: 'active', assistantId: 'new-assistant', parentDepartmentId: null });
        next.employees.push(assistant('new-assistant', office.companyId, office.id, 'new-department')); next.lastAction = { departmentId: 'new-department' };
      } else if (command.action === 'create_company') {
        next.companies.push({ id: 'new-company', name: command.name, status: 'active', assistantId: 'new-assistant', parentCompanyId: null, repoUrl: null });
        next.offices.push({ id: 'new-office', companyId: 'new-company', name: 'Main office', status: 'active', assistantId: 'new-office-assistant' });
        next.employees.push(assistant('new-assistant', 'new-company'), assistant('new-office-assistant', 'new-company', 'new-office'));
        for (const [id, name] of [['new-eng', 'Engineering'], ['new-research', 'Research']]) {
          next.departments.push({ id, name, companyId: 'new-company', officeId: 'new-office', status: 'active', assistantId: id + '-assistant', parentDepartmentId: null });
          next.employees.push(assistant(id + '-assistant', 'new-company', 'new-office', id));
        }
        for (const [key, name, role, skill] of [
          ['subdirector', 'Subdirector', 'Company subdirector', 'skills/agent-research-director/SKILL.md'],
          ['blueprint-steward', 'Blueprint steward', 'Office blueprint and ownership steward', 'skills/engineering-organization-architect/SKILL.md'],
          ['knowledge-curator', 'Knowledge curator', 'Evidence and knowledge curator', 'skills/agent-research-director/SKILL.md'],
          ['qa-lead', 'QA lead', 'Quality and evidence reviewer', 'skills/defensive-reverse-engineering/SKILL.md'],
          ['github-steward', 'GitHub steward', 'GitHub repository steward', 'skills/engineering-organization-architect/SKILL.md'],
          ['code-engineer', 'Code engineer', 'Implementation engineer', 'skills/local-model-runtime-engineering/SKILL.md'],
        ]) next.employees.push({ id: 'new-' + key, companyId: 'new-company', officeId: 'new-office', departmentId: null, name, role, kind: 'specialist', status: 'active', assignmentKey: key, skillPaths: [skill] });
        next.lastAction = { companyId: 'new-company' }; next.activeCompanyId = 'new-company';
      } else if (command.action === 'hire_employee') {
        next.employees.push({ id: 'new-specialist', companyId: command.companyId, officeId: command.officeId, departmentId: command.departmentId ?? null, name: command.name, role: command.role, kind: 'specialist', status: 'active', skillPaths: [] }); next.lastAction = { employeeId: 'new-specialist' };
      } else if (command.action === 'create_office') {
        next.offices.push({ id: 'new-office', name: command.name, companyId: command.companyId, status: 'active', assistantId: 'new-assistant' }); next.employees.push(assistant('new-assistant', command.companyId, 'new-office')); next.lastAction = { officeId: 'new-office' };
      }
      state.context.snapshot = next;
      panel.refresh(); // Production workspaceCommand renders/refreshes before resolving.
      return next;
    },
  };
  if (overrides.noCreate) delete options.onCreateCommand;
  const host = dom.window.document.getElementById('host'); panel = mountOfficeKit(host, options);
  t.after(() => { panel.destroy(); dom.window.close(); });
  const field = key => host.querySelector(`[data-kit-field="${key}"]`), action = key => host.querySelector(`[data-kit-action="${key}"]`);
  const change = (key, value) => { const input = field(key); input.value = value; input.dispatchEvent(new dom.window.Event(input.tagName === 'INPUT' ? 'input' : 'change', { bubbles: true })); };
  const review = () => host.querySelector('[data-kit-form="configure"]').dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
  return { dom, host, state, panel, field, action, change, review, status: () => host.querySelector('[data-kit-status]').textContent };
}

test('a direct department flow chooses, reviews and creates through a real callback', async t => {
  const f = await setup(t); f.action('choose-department').click();
  assert.equal(f.field('company').value, 'c1'); assert.equal(f.field('office').value, 'o1');
  f.change('name', 'Platform'); f.review();
  assert.equal(f.state.commands.length, 0); assert.match(f.host.textContent, /Ready to save a new definition/);
  f.action('create').click(); await flush();
  assert.equal(f.state.commands.length, 1); assert.deepEqual(JSON.parse(JSON.stringify(f.state.commands[0])), { action: 'create_department', officeId: 'o1', name: 'Platform' });
  assert.match(f.status(), /fresh identity/); assert.equal(f.action('create').disabled, true);
  f.action('next').click(); await flush();
  assert.deepEqual(JSON.parse(JSON.stringify(f.state.opened.at(-1))), { target: 'workspace-blueprint', selection: { kind: 'department', id: 'new-department' } });
});

test('duplicate mode produces a bounded Donna draft without a native create callback', async t => {
  const f = await setup(t); f.action('selected').click();
  assert.equal(f.field('source').value, 'd1'); assert.match(f.field('name').value, /copy/);
  f.review(); assert.equal(f.action('create').hidden, true); assert.match(f.host.textContent, /Structural proposal · not applied/);
  f.action('draft').click(); await flush();
  assert.equal(f.state.commands.length, 0); assert.equal(f.state.drafts.length, 1);
  assert.match(f.state.drafts[0], /paused-before-worker-handoff/); assert.match(f.status(), /not been sent or applied/);
  f.action('draft').click(); await flush(); assert.equal(f.state.drafts.length, 1);
});

test('Sub-Donna reuses the permanent assistant and opens that exact identity', async t => {
  const f = await setup(t); f.state.context.focus = { kind: 'department', companyId: 'c1', officeId: 'o1', departmentId: 'd1' };
  f.panel.begin('sub-donna'); f.review();
  assert.equal(f.field('mode').disabled, true); assert.equal(f.action('create').hidden, true);
  assert.match(f.host.textContent, /Existing assistant/); f.action('next').click(); await flush();
  assert.deepEqual(JSON.parse(JSON.stringify(f.state.opened.at(-1))), { target: 'crew', selection: { kind: 'employee', id: 'a-d1' } }); assert.equal(f.state.commands.length, 0);
});

test('member projections and disconnected owners cannot mutate even through forged events', async t => {
  const f = await setup(t); f.panel.begin('department'); f.review();
  f.state.context.snapshot.access = { mode: 'member' }; f.panel.refresh();
  f.action('create').dispatchEvent(new f.dom.window.Event('click')); f.action('draft').dispatchEvent(new f.dom.window.Event('click')); await flush();
  assert.equal(f.state.commands.length, 0); assert.equal(f.state.drafts.length, 0); assert.match(f.status(), /owner workspace/);
  f.state.context.snapshot = null; f.panel.refresh(); assert.equal(f.action('create').disabled, true);
});

test('company changes after review invalidate the destination before dispatch', async t => {
  const f = await setup(t); f.panel.begin('department'); f.review();
  f.state.context.focus = { kind: 'office', companyId: 'c2', officeId: 'o2' }; f.state.context.snapshot.activeCompanyId = 'c2';
  f.action('create').click(); await flush(); assert.equal(f.state.commands.length, 0); assert.match(f.status(), /workspace changed/);
  f.panel.refresh(); assert.equal(f.field('name').value, '');
});

test('a renamed or deleted source is rejected before drafting its stale duplicate', async t => {
  const f = await setup(t); f.panel.begin('department', 'duplicate'); f.review();
  f.state.context.snapshot.departments[0].name = 'Changed after preview';
  f.action('draft').click(); await flush(); assert.equal(f.state.drafts.length, 0); assert.match(f.status(), /changed after review/);
  f.action('edit').click(); f.review(); f.state.context.snapshot.departments = [];
  f.action('draft').click(); await flush(); assert.equal(f.state.drafts.length, 0); assert.match(f.status(), /no longer available/);
});

test('host refresh during a pending creation preserves review, then confirms the exact result', async t => {
  let release;
  const f = await setup(t, { create: (command, state, panel) => new Promise(resolve => {
    release = () => {
      const next = structuredClone(state.context.snapshot);
      next.departments.push({ id: 'created-a', name: command.name, companyId: 'c1', officeId: 'o1', status: 'active', assistantId: 'created-a-assistant' }); next.employees.push(assistant('created-a-assistant', 'c1', 'o1', 'created-a')); next.lastAction = { departmentId: 'created-a' };
      state.context.snapshot = next; panel.refresh(); resolve(next);
    };
  }) });
  f.panel.begin('department'); f.change('name', 'Saved in A'); f.review(); f.action('create').click(); f.action('create').click();
  assert.equal(f.state.commands.length, 1); assert.equal(f.field('company').disabled, true);
  f.state.context.focus = { kind: 'office', companyId: 'c2', officeId: 'o2' }; f.state.context.snapshot.activeCompanyId = 'c2'; f.panel.refresh();
  release(); await flush(); assert.match(f.status(), /Saved in A/); assert.match(f.status(), /Main office/);
  f.action('next').click(); await flush(); assert.deepEqual(JSON.parse(JSON.stringify(f.state.opened.at(-1))), { target: 'workspace-blueprint', selection: { kind: 'department', id: 'created-a' } });
});

test('queued, failed or mismatched receipts latch native creation without automatic retries', async t => {
  for (const response of ['queued', 'failure', 'existing']) {
    const f = await setup(t, { create: async (_command, state) => {
      if (response === 'failure') throw new Error('Network response lost after submission');
      const next = structuredClone(state.context.snapshot); next.lastAction = response === 'queued' ? { queued: true, commandId: 'pending-1' } : { departmentId: 'd1' }; return next;
    } });
    f.panel.begin('department'); f.review(); f.action('create').click(); await flush();
    assert.equal(f.state.commands.length, 1); assert.equal(f.action('create').disabled, true); assert.equal(f.action('draft').disabled, true); assert.match(f.status(), /confirm|fresh record/i);
    f.panel.refresh(); f.action('create').dispatchEvent(new f.dom.window.Event('click')); await flush(); assert.equal(f.state.commands.length, 1);
    f.panel.begin('department'); f.review(); assert.equal(f.action('create').disabled, true, 'New form does not erase uncertainty');
    f.action('next').click(); await flush(); assert.equal(f.state.opened.at(-1).target, 'workspace-blueprint');
  }
});

test('late native completion is ignored after destroy and does not attach new DOM', async t => {
  let release;
  const f = await setup(t, { create: () => new Promise(resolve => { release = resolve; }) });
  f.panel.begin('company'); f.review(); f.action('create').click(); assert.equal(f.state.commands.length, 1);
  f.panel.destroy(); release(snapshot()); await flush(); assert.equal(f.host.childElementCount, 0); assert.equal(f.state.opened.length, 0);
});

test('labels and source names render inertly and every editable control is named', async t => {
  const f = await setup(t); f.panel.begin('department'); f.change('name', '<img src=x onerror=alert(1)>'); f.review();
  assert.equal(f.host.querySelector('img'), null); assert.match(f.host.textContent, /<img src=x/);
  for (const control of f.host.querySelectorAll('input,select')) assert.ok(control.labels.length, control.id);
  for (const control of f.host.querySelectorAll('button')) assert.ok(control.textContent.trim());
  const ids = [...f.host.querySelectorAll('[id]')].map(n => n.id); assert.equal(ids.length, new Set(ids).size);
  assert.equal(f.host.querySelector('[data-kit-status]').getAttribute('aria-live'), 'polite');
});

test('malformed or overlong fields fail before either host callback', async t => {
  const f = await setup(t); f.panel.begin('department');
  // HTML text inputs strip newlines themselves; bidi controls and UTF-8 overflow
  // reach the planner and exercise its own validation independently.
  for (const value of ['Name\u202Esecond line', '界'.repeat(51)]) { f.field('name').value = value; f.review(); assert.match(f.status(), /single-line|UTF-8/); }
  assert.equal(f.state.commands.length, 0); assert.equal(f.state.drafts.length, 0);
});

test('all auxiliary catalog buttons route to real host surfaces', async t => {
  const f = await setup(t);
  for (const target of ['workspace-blueprint', 'workspace-whiteboard', 'workspace-decisions', 'brain', 'office-people', 'crew']) { f.action(`open-${target}`).click(); await flush(); }
  assert.deepEqual(f.state.opened.map(x => x.target), ['workspace-blueprint', 'workspace-whiteboard', 'workspace-decisions', 'brain', 'office-people', 'crew']);
});

test('an absent native creation callback offers an honest Donna proposal instead', async t => {
  const f = await setup(t, { noCreate: true }); f.panel.begin('company'); f.review();
  assert.equal(f.action('create').hidden, true); assert.equal(f.action('draft').disabled, false);
  f.action('draft').click(); await flush(); assert.equal(f.state.drafts.length, 1); assert.equal(f.state.commands.length, 0);
});

test('explicit stage changes move keyboard focus while background refresh stays passive', async t => {
  const f = await setup(t); f.action('choose-department').click();
  assert.equal(f.dom.window.document.activeElement, f.host.querySelector('.office-kit-configure h3'));
  f.field('name').focus(); f.panel.refresh(); assert.equal(f.dom.window.document.activeElement, f.field('name'));
  f.review(); assert.equal(f.dom.window.document.activeElement, f.host.querySelector('.office-kit-preview h3'));
  f.action('edit').click(); assert.equal(f.dom.window.document.activeElement, f.host.querySelector('.office-kit-configure h3'));
  f.action('choose').click(); assert.equal(f.dom.window.document.activeElement, f.host.querySelector('.office-kit-choose h3'));
});

test('a new company is confirmed only with the complete native scaffold', async t => {
  const f = await setup(t); f.panel.begin('company'); f.review(); f.action('create').click(); await flush();
  assert.match(f.status(), /fresh identity/); assert.equal(f.state.commands.length, 1);
  assert.equal(f.state.context.snapshot.employees.filter(e => e.companyId === 'new-company').length, 10);
  f.action('next').click(); await flush();
  assert.deepEqual(JSON.parse(JSON.stringify(f.state.opened.at(-1))), { target: 'portfolio', selection: { kind: 'company', id: 'new-company' } });
});

test('a partial company acknowledgement stays unconfirmed instead of claiming the promised team', async t => {
  const f = await setup(t, { create: async (command, state) => {
    const next = structuredClone(state.context.snapshot);
    next.companies.push({ id: 'partial-company', name: command.name, status: 'active', assistantId: 'partial-assistant', parentCompanyId: null, repoUrl: null });
    next.employees.push(assistant('partial-assistant', 'partial-company')); next.lastAction = { companyId: 'partial-company' };
    return next;
  } });
  f.panel.begin('company'); f.review(); f.action('create').click(); await flush();
  assert.match(f.status(), /does not confirm its standard Main office/); assert.equal(f.action('create').disabled, true);
  assert.match(f.host.querySelector('.office-kit-preview-state').textContent, /Creation unconfirmed/);
});

test('a valid multibyte source name receives a valid duplicate default', async t => {
  const f = await setup(t); f.state.context.snapshot.departments[0].name = '界'.repeat(50);
  f.action('selected').click();
  assert.ok(new TextEncoder().encode(f.field('name').value).length <= 150);
  assert.match(f.field('name').value, / copy$/); f.review();
  assert.match(f.status(), /Review the scope and structure/); assert.equal(f.action('draft').disabled, false);
});
