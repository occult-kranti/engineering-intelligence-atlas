import { describe, expect, it } from 'vitest';
import {
  OFFICE_KIT_CATALOG, OFFICE_KIT_LIMITS, OFFICE_KIT_TEMPLATES, buildOfficeKitPlan,
  captureOfficeKitInventory, confirmOfficeKitCreation, officeKitChoices, officeKitContextKey, officeKitCopyName,
  type OfficeKitContext, type OfficeKitRequest, type OfficeKitSnapshot,
} from '../src/renderer/freeflow/office-kit';

const company = (id: string) => ({ id, name: id === 'c1' ? 'Yuga' : 'Research', status: 'active', assistantId: `a-${id}`, repoUrl: ('https://github.com/example/' + id) as string | null, parentCompanyId: null as string | null });
const assistant = (id: string, companyId: string, officeId: string | null = null, departmentId: string | null = null) =>
  ({ id, companyId, officeId, departmentId, name: 'Scope assistant', role: 'Coordinator', kind: 'assistant', status: 'active', assignmentKey: null as string | null, skillPaths: ['skills/agent-research-director/SKILL.md'] });
const specialist = (id: string, departmentId: string | null = 'd1') => ({ id, companyId: 'c1', officeId: 'o1', departmentId, name: 'Reviewer', role: 'Review evidence', kind: 'specialist', status: 'active', assignmentKey: null as string | null, skillPaths: [] as string[] });
function fixture() {
  return {
    activeCompanyId: 'c1', companies: [company('c1'), company('c2')],
    offices: [ { id: 'o1', companyId: 'c1', name: 'Main office', status: 'active', assistantId: 'a-o1' }, { id: 'o2', companyId: 'c2', name: 'Second office', status: 'active', assistantId: 'a-o2' } ],
    departments: [
      { id: 'd1', companyId: 'c1', officeId: 'o1', name: 'Engineering', status: 'active', assistantId: 'a-d1', parentDepartmentId: null as string | null },
      { id: 'd2', companyId: 'c1', officeId: 'o1', name: 'QA', status: 'active', assistantId: 'a-d2', parentDepartmentId: 'd1' },
      { id: 'd3', companyId: 'c2', officeId: 'o2', name: 'Research', status: 'active', assistantId: 'a-d3', parentDepartmentId: null as string | null },
    ],
    employees: [assistant('a-c1', 'c1'), assistant('a-c2', 'c2'), assistant('a-o1', 'c1', 'o1'), assistant('a-o2', 'c2', 'o2'),
      assistant('a-d1', 'c1', 'o1', 'd1'), assistant('a-d2', 'c1', 'o1', 'd2'), assistant('a-d3', 'c2', 'o2', 'd3'), specialist('e1'), specialist('e2', 'd2')],
    lastAction: null as Record<string, unknown> | null,
  };
}
const context = (snapshot: OfficeKitSnapshot = fixture()): OfficeKitContext => ({ snapshot, writable: true, focus: { kind: 'office', companyId: 'c1', officeId: 'o1' } });
const departmentRequest = (): OfficeKitRequest => ({ element: 'department', mode: 'new', templateId: 'engineering-team', name: 'Platform', scope: { companyId: 'c1', officeId: 'o1' } });
const companyRequest = (): OfficeKitRequest => ({ element: 'company', mode: 'new', templateId: 'standard-company', name: 'New studio', scope: {} });
const duplicateRequest = (): OfficeKitRequest => ({ ...departmentRequest(), mode: 'duplicate', source: { kind: 'department', id: 'd1' } });

describe('Office Kit semantic plans', () => {
  it('offers a frozen bounded catalog of the five semantic elements', () => {
    expect(OFFICE_KIT_CATALOG.map(x => x.element)).toEqual(['company', 'office', 'department', 'desk', 'sub-donna']);
    expect(Object.isFrozen(OFFICE_KIT_CATALOG)).toBe(true);
    expect(OFFICE_KIT_TEMPLATES.every(Object.isFrozen)).toBe(true);
    expect(OFFICE_KIT_TEMPLATES.every(t => OFFICE_KIT_CATALOG.some(c => c.element === t.element))).toBe(true);
  });

  it('uses native identities and omits repository, account and execution fields for new companies', () => {
    const plan = buildOfficeKitPlan(context(), companyRequest());
    expect(plan.command).toEqual({ action: 'create_company', name: 'New studio' });
    expect(plan.steps.join(' ')).toMatch(/four assistants and six specialist/);
    expect(plan.notes.join(' ')).toMatch(/default active definitions/);
    expect(plan.notes.join(' ')).toMatch(/does not start a model process/);
    expect(Object.isFrozen(plan)).toBe(true); expect(Object.isFrozen(plan.command)).toBe(true);
  });

  it('limits direct creation to one fresh native record command per chosen element', () => {
    expect(buildOfficeKitPlan(context(), departmentRequest()).command).toEqual({ action: 'create_department', officeId: 'o1', name: 'Platform' });
    expect(buildOfficeKitPlan(context(), { element: 'office', mode: 'new', templateId: 'project-office', name: 'Studio', scope: { companyId: 'c1' } }).command)
      .toEqual({ action: 'create_office', companyId: 'c1', name: 'Studio' });
    expect(buildOfficeKitPlan(context(), { element: 'desk', mode: 'new', templateId: 'specialist-desk', name: 'Reviewer', role: 'Review evidence', scope: { companyId: 'c1', officeId: 'o1', departmentId: 'd1' } }).command)
      .toEqual({ action: 'hire_employee', companyId: 'c1', officeId: 'o1', departmentId: 'd1', name: 'Reviewer', role: 'Review evidence', skillPaths: [] });
  });

  it('turns parent relationships into explicit reviewed proposals, not optimistic creation chains', () => {
    for (const request of [{ ...companyRequest(), scope: { companyId: 'c1' } }, { ...departmentRequest(), scope: { companyId: 'c1', officeId: 'o1', departmentId: 'd1' } }]) {
      const plan = buildOfficeKitPlan(context(), request);
      expect(plan.command).toBeNull(); expect(plan.readiness).toBe('donna-proposal');
      expect(plan.notes.join(' ')).toMatch(/no atomic clone or create-paused/);
    }
  });

  it('reuses each permanent sub-Donna and never produces a second assistant hire', () => {
    const plan = buildOfficeKitPlan(context(), { element: 'sub-donna', mode: 'new', templateId: 'scope-coordinator', name: 'Engineering coordinator', role: 'Coordinate reviewed implementation', scope: { companyId: 'c1', officeId: 'o1', departmentId: 'd1' } });
    expect(plan.assistantId).toBe('a-d1'); expect(plan.command).toBeNull(); expect(plan.readiness).toBe('reuse-assistant');
    expect(plan.draft).toMatch(/do not hire a second scope owner/);
    expect(() => buildOfficeKitPlan(context(), { element: 'sub-donna', mode: 'duplicate', templateId: 'scope-coordinator', name: 'Copy', scope: { companyId: 'c1' }, source: { kind: 'employee', id: 'a-c1' } })).toThrow(/Reuse the scope assistant/);
  });

  it('rejects a missing or wrong-scope permanent assistant', () => {
    const snap = fixture(); snap.departments[0]!.assistantId = 'a-o2';
    expect(() => buildOfficeKitPlan(context(snap), { element: 'sub-donna', mode: 'new', templateId: 'scope-coordinator', name: 'Engineering coordinator', scope: { companyId: 'c1', officeId: 'o1', departmentId: 'd1' } })).toThrow(/missing or ambiguous/);
  });

  it('duplicates only bounded structural names, roles and local parent references', () => {
    const snap = fixture();
    for (const key of ['jobs', 'schedules', 'credentials', 'authority', 'budget', 'chatThreads', 'handoffs']) Object.defineProperty(snap, key, { get() { throw new Error('Private field read: ' + key); } });
    const plan = buildOfficeKitPlan(context(snap), duplicateRequest());
    expect(plan.command).toBeNull(); expect(plan.readiness).toBe('donna-proposal');
    expect(plan.structure.map(x => x.sourceId)).toEqual(['d1', 'd2', 'e1', 'e2']);
    expect(plan.structure[1]!.parentRef).toBe(plan.structure[0]!.ref);
    expect(plan.structure.filter(x => x.kind === 'employee')).toHaveLength(2);
    expect(plan.structure.every(x => x.ref !== x.sourceId)).toBe(true);
    expect(plan.draft).toMatch(/paused-before-worker-handoff/);
    expect(plan.draft).toMatch(/Company creation requires the owner UI/);
  });

  it('does not clone company child companies or automatic assistants', () => {
    const snap = fixture(); Object.assign(snap.companies[1]!, { parentCompanyId: 'c1' });
    const plan = buildOfficeKitPlan(context(snap), { ...companyRequest(), mode: 'duplicate', source: { kind: 'company', id: 'c1' } });
    expect(plan.structure.filter(x => x.kind === 'company')).toHaveLength(1);
    expect(plan.structure.some(x => x.sourceId?.startsWith('a-'))).toBe(false);
    expect(plan.draft).not.toContain('https://github.com/example');
  });

  it('marks existing standard director definitions for native seed reuse', () => {
    const snap = fixture(); Object.assign(snap.employees.at(-1)!, { assignmentKey: 'code-engineer' });
    const plan = buildOfficeKitPlan(context(snap), { ...companyRequest(), mode: 'duplicate', source: { kind: 'company', id: 'c1' } });
    expect(plan.structure.find(x => x.sourceId === 'e2')!.reuseNativeSeed).toBe(true);
  });

  it('allows a reviewed cross-company destination without moving or reusing source identities', () => {
    const before = fixture(), clone = structuredClone(before);
    const plan = buildOfficeKitPlan(context(before), { ...duplicateRequest(), scope: { companyId: 'c2', officeId: 'o2' } });
    expect(plan.scope).toEqual({ companyId: 'c2', officeId: 'o2' }); expect(plan.source!.id).toBe('d1'); expect(before).toEqual(clone);
  });

  it('rejects cross-company destinations, ambiguous identities and incomplete inventories', () => {
    expect(() => buildOfficeKitPlan(context(), { ...departmentRequest(), scope: { companyId: 'c2', officeId: 'o1' } })).toThrow(/within the selected company/);
    const snap = fixture(); snap.companies.push({ ...snap.companies[0]! });
    expect(() => buildOfficeKitPlan(context(snap), companyRequest())).toThrow(/ambiguous identities/);
    expect(() => buildOfficeKitPlan(context({}), companyRequest())).toThrow(/complete native/);
    const completeEmpty = { companies: [], offices: [], departments: [], employees: [] };
    expect(buildOfficeKitPlan(context(completeEmpty), companyRequest()).command?.action).toBe('create_company');
  });

  it('blocks member projections even when a host mistakenly declares them writable', () => {
    expect(() => buildOfficeKitPlan({ ...context(), writable: false }, companyRequest())).toThrow(/owner workspace/);
    expect(() => buildOfficeKitPlan(context({ ...fixture(), access: { mode: 'member' } }), companyRequest())).toThrow(/owner workspace/);
    expect(officeKitChoices({ ...fixture(), access: { mode: 'member' } }, {}, 'company').companies).toEqual([]);
  });

  it('validates copied root department and specialist relationships before returning a draft', () => {
    const department = fixture(); department.departments[0]!.companyId = 'c2';
    expect(() => buildOfficeKitPlan(context(department), duplicateRequest())).toThrow(/invalid office or company/);
    const employee = fixture(); employee.employees.find(e => e.id === 'e1')!.companyId = 'c2';
    expect(() => buildOfficeKitPlan(context(employee), { element: 'desk', mode: 'duplicate', templateId: 'specialist-desk', name: 'Copy', scope: { companyId: 'c1', officeId: 'o1' }, source: { kind: 'employee', id: 'e1' } })).toThrow(/different office/);
  });

  it('keeps cross-kind IDs distinct when mapping copied parent relationships', () => {
    const snap = fixture(); snap.companies[0]!.id = 'd1';
    for (const o of snap.offices) if (o.companyId === 'c1') o.companyId = 'd1';
    for (const d of snap.departments) if (d.companyId === 'c1') d.companyId = 'd1';
    for (const e of snap.employees) if (e.companyId === 'c1') e.companyId = 'd1';
    const plan = buildOfficeKitPlan(context(snap), { ...companyRequest(), mode: 'duplicate', source: { kind: 'company', id: 'd1' } });
    const parent = plan.structure.find(x => x.kind === 'department' && x.sourceId === 'd1')!;
    const child = plan.structure.find(x => x.kind === 'department' && x.sourceId === 'd2')!;
    expect(child.parentRef).toBe(parent.ref); expect(parent.ref).not.toBe(plan.structure[0]!.ref);
  });

  it('rejects cycles and oversized structure instead of silently producing a partial clone', () => {
    const cycle = fixture(); cycle.departments[0]!.parentDepartmentId = 'd2';
    expect(() => buildOfficeKitPlan(context(cycle), duplicateRequest())).toThrow(/cycle/);
    const large = fixture(); for (let i = 0; i < 50; i++) large.employees.push(specialist('more-' + i));
    expect(() => buildOfficeKitPlan(context(large), duplicateRequest())).toThrow(/too large/);
    const overflow = { ...fixture(), companies: Array.from({ length: OFFICE_KIT_LIMITS.companies + 1 }, (_, i) => company('c-' + i)) };
    expect(() => buildOfficeKitPlan(context(overflow), companyRequest())).toThrow(/supported limit/);
  });

  it('bounds UTF-8 text, rejects control characters and rejects extra command-like fields', () => {
    for (const name of [' ', 'Line\nBreak', 'Name\u202Ehidden', '界'.repeat(51)]) expect(() => buildOfficeKitPlan(context(), { ...departmentRequest(), name })).toThrow(/name/);
    expect(() => buildOfficeKitPlan(context(), { ...companyRequest(), action: 'grant_authority' } as OfficeKitRequest)).toThrow(/fields/);
    expect(() => buildOfficeKitPlan(context(), { ...departmentRequest(), scope: { companyId: '../c1', officeId: 'o1' } })).toThrow(/existing/);
  });

  it('makes valid duplicate defaults for source names at the native UTF-8 limit', () => {
    for (const [original, element, maximum] of [['界'.repeat(50), 'department', 150], ['🎛'.repeat(50), 'company', 200]] as const) {
      const copy = officeKitCopyName(original, element);
      expect(new TextEncoder().encode(copy).length).toBeLessThanOrEqual(maximum);
      expect(copy.endsWith(' copy')).toBe(true); expect(copy.includes('\ufffd')).toBe(false);
      const input = element === 'company' ? companyRequest() : departmentRequest();
      expect(buildOfficeKitPlan(context(), { ...input, name: copy }).name).toBe(copy);
    }
  });

  it('review keys notice source renames, retirement, role and destination lifecycle changes', () => {
    const initial = fixture(), plan = buildOfficeKitPlan(context(initial), duplicateRequest());
    for (const mutate of [(s: ReturnType<typeof fixture>) => { s.departments[0]!.name = 'Renamed'; }, (s: ReturnType<typeof fixture>) => { s.employees.at(-1)!.status = 'fired'; }, (s: ReturnType<typeof fixture>) => { s.employees.at(-1)!.role = 'Different review'; }, (s: ReturnType<typeof fixture>) => { s.offices[0]!.status = 'paused'; }]) {
      const changed = fixture(); mutate(changed); expect(buildOfficeKitPlan(context(changed), duplicateRequest()).reviewKey).not.toBe(plan.reviewKey);
    }
    expect(officeKitContextKey(context())).not.toBe(officeKitContextKey({ ...context(), selection: { kind: 'company', id: 'c2' } }));
  });

  it('choice lists remain bounded while preserving an explicit canvas selection', () => {
    const snap = { ...fixture(), companies: Array.from({ length: 130 }, (_, i) => company('c-' + i)) };
    const choices = officeKitChoices(snap, { companyId: 'c-129' }, 'company', { kind: 'company', id: 'c-128' });
    expect(choices.companies).toHaveLength(80); expect(choices.sources).toHaveLength(80);
    expect(choices.companies.some(c => c.id === 'c-129')).toBe(true); expect(choices.sources.some(c => c.id === 'c-128')).toBe(true); expect(choices.omitted).toBe(100);
  });

  it('review keys detect a specialist moved between otherwise valid source scopes', () => {
    const input: OfficeKitRequest = { element: 'desk', mode: 'duplicate', templateId: 'specialist-desk', name: 'Copy', scope: { companyId: 'c1', officeId: 'o1' }, source: { kind: 'employee', id: 'e1' } };
    const original = buildOfficeKitPlan(context(), input), moved = fixture();
    Object.assign(moved.employees.find(e => e.id === 'e1')!, { companyId: 'c2', officeId: 'o2', departmentId: null });
    expect(buildOfficeKitPlan(context(moved), input).reviewKey).not.toBe(original.reviewKey);
  });
});

describe('Office Kit creation receipts', () => {
  function newDepartment() {
    const before = fixture(), after = fixture(), request = departmentRequest(), plan = buildOfficeKitPlan(context(before), request);
    after.departments.push({ id: 'd-new', companyId: 'c1', officeId: 'o1', name: request.name, status: 'active', assistantId: 'a-new', parentDepartmentId: null });
    after.employees.push(assistant('a-new', 'c1', 'o1', 'd-new')); after.lastAction = { departmentId: 'd-new' };
    return { before, after, plan };
  }
  function newCompany() {
    const before = fixture(), after = fixture(), plan = buildOfficeKitPlan(context(before), companyRequest());
    after.companies.push({ ...company('new-c'), name: plan.name, repoUrl: null });
    after.offices.push({ id: 'new-o', companyId: 'new-c', name: 'Main office', status: 'active', assistantId: 'a-new-o' });
    after.employees.push(assistant('a-new-c', 'new-c'), assistant('a-new-o', 'new-c', 'new-o'));
    for (const [id, name] of [['new-eng', 'Engineering'], ['new-research', 'Research']]) {
      after.departments.push({ id: id!, name: name!, companyId: 'new-c', officeId: 'new-o', status: 'active', assistantId: 'a-' + id, parentDepartmentId: null });
      after.employees.push(assistant('a-' + id, 'new-c', 'new-o', id!));
    }
    // Independent fixture of native-core/src/governance.rs bootstrap_directors.
    const nativeRoles = [
      ['subdirector', 'Subdirector', 'Company subdirector', 'skills/agent-research-director/SKILL.md'],
      ['blueprint-steward', 'Blueprint steward', 'Office blueprint and ownership steward', 'skills/engineering-organization-architect/SKILL.md'],
      ['knowledge-curator', 'Knowledge curator', 'Evidence and knowledge curator', 'skills/agent-research-director/SKILL.md'],
      ['qa-lead', 'QA lead', 'Quality and evidence reviewer', 'skills/defensive-reverse-engineering/SKILL.md'],
      ['github-steward', 'GitHub steward', 'GitHub repository steward', 'skills/engineering-organization-architect/SKILL.md'],
      ['code-engineer', 'Code engineer', 'Implementation engineer', 'skills/local-model-runtime-engineering/SKILL.md'],
    ];
    for (const [key, name, role, skill] of nativeRoles) after.employees.push({ ...specialist('new-' + key, null), companyId: 'new-c', officeId: 'new-o', name: name!, role: role!, assignmentKey: key!, skillPaths: [skill!] });
    after.lastAction = { companyId: 'new-c' }; return { before, after, plan };
  }
  function newSpecialist() {
    const before = fixture(), after = fixture();
    const plan = buildOfficeKitPlan(context(before), { element: 'desk', mode: 'new', templateId: 'specialist-desk', name: 'Reviewer', role: 'Review evidence', scope: { companyId: 'c1', officeId: 'o1', departmentId: 'd1' } });
    after.employees.push(specialist('new-specialist')); after.lastAction = { employeeId: 'new-specialist' };
    return { before, after, plan };
  }
  it('accepts only a fresh matching native record and its fresh permanent assistant', () => {
    const f = newDepartment(); expect(confirmOfficeKitCreation(f.plan, f.before, f.after)).toEqual({ kind: 'department', id: 'd-new' });
  });
  it('rejects reused IDs, queued acknowledgements, wrong scope and reused assistants', () => {
    for (const mutate of [
      (f: ReturnType<typeof newDepartment>) => { f.after.lastAction = { departmentId: 'd1' }; },
      (f: ReturnType<typeof newDepartment>) => { f.after.lastAction = { departmentId: 'd-new', queued: true }; },
      (f: ReturnType<typeof newDepartment>) => { f.after.departments.at(-1)!.companyId = 'c2'; },
      (f: ReturnType<typeof newDepartment>) => { f.after.departments.at(-1)!.assistantId = 'a-d1'; },
    ]) { const f = newDepartment(); mutate(f); expect(() => confirmOfficeKitCreation(f.plan, f.before, f.after)).toThrow(); }
  });
  it('does not prove freshness against an absent inventory or execute proposal plans', () => {
    const f = newDepartment(); expect(() => confirmOfficeKitCreation(f.plan, {}, f.after)).toThrow(/complete native/);
    expect(() => confirmOfficeKitCreation(buildOfficeKitPlan(context(), duplicateRequest()), f.before, f.after)).toThrow(/cannot be sent/);
  });
  it('retains only identity fields while the host may replace or mutate its snapshot', () => {
    const f = newDepartment(), before = captureOfficeKitInventory(f.before);
    f.before.departments.push(f.after.departments.at(-1)!);
    expect(confirmOfficeKitCreation(f.plan, before, f.after).id).toBe('d-new');
    expect(before.departments!.every(d => d.name === '')).toBe(true);
    expect(Object.keys(before)).toEqual(['companies', 'offices', 'departments', 'employees']);
  });
  it('confirms the complete actual native company scaffold and each fresh identity', () => {
    const f = newCompany(); expect(confirmOfficeKitCreation(f.plan, f.before, f.after)).toEqual({ kind: 'company', id: 'new-c' });
    expect(f.after.employees.filter(e => e.companyId === 'new-c')).toHaveLength(10);
  });
  it('rejects partial company scaffolds despite a new company and assistant acknowledgement', () => {
    for (const mutate of [
      (f: ReturnType<typeof newCompany>) => { f.after.offices = f.after.offices.filter(o => o.companyId !== 'new-c'); },
      (f: ReturnType<typeof newCompany>) => { f.after.departments = f.after.departments.filter(d => d.id !== 'new-research'); },
      (f: ReturnType<typeof newCompany>) => { f.after.employees = f.after.employees.filter(e => e.id !== 'a-new-o'); },
      (f: ReturnType<typeof newCompany>) => { f.after.employees = f.after.employees.filter(e => e.id !== 'new-code-engineer'); },
      (f: ReturnType<typeof newCompany>) => { f.after.employees.find(e => e.id === 'a-new-eng')!.status = 'paused'; },
    ]) { const f = newCompany(); mutate(f); expect(() => confirmOfficeKitCreation(f.plan, f.before, f.after)).toThrow(); }
  });
  it('rejects unreviewed company parents, department parents, seed roles, skills and scopes', () => {
    for (const mutate of [
      (f: ReturnType<typeof newCompany>) => { f.after.companies.at(-1)!.parentCompanyId = 'c1'; },
      (f: ReturnType<typeof newCompany>) => { f.after.departments.find(d => d.id === 'new-eng')!.parentDepartmentId = 'new-research'; },
      (f: ReturnType<typeof newCompany>) => { f.after.employees.find(e => e.id === 'new-code-engineer')!.role = 'Unreviewed role'; },
      (f: ReturnType<typeof newCompany>) => { f.after.employees.find(e => e.id === 'new-code-engineer')!.skillPaths = ['skills/unreviewed/SKILL.md']; },
      (f: ReturnType<typeof newCompany>) => { f.after.employees.find(e => e.id === 'new-code-engineer')!.departmentId = 'new-eng'; },
      (f: ReturnType<typeof newCompany>) => { f.after.employees.find(e => e.id === 'new-code-engineer')!.assignmentKey = 'qa-lead'; },
    ]) { const f = newCompany(); mutate(f); expect(() => confirmOfficeKitCreation(f.plan, f.before, f.after)).toThrow(); }
  });
  it('rejects a reused native scaffold identity even when its new fields look correct', () => {
    const f = newCompany(); f.after.offices = f.after.offices.filter(o => o.id !== 'o1');
    f.after.offices.find(o => o.id === 'new-o')!.id = 'o1';
    for (const d of f.after.departments) if (d.companyId === 'new-c') d.officeId = 'o1';
    for (const e of f.after.employees) if (e.officeId === 'new-o') e.officeId = 'o1';
    expect(() => confirmOfficeKitCreation(f.plan, f.before, f.after)).toThrow(/reused or ambiguous/);
  });
  it('direct department creation rejects an unexpected parent relationship', () => {
    const f = newDepartment(); f.after.departments.at(-1)!.parentDepartmentId = 'd1';
    expect(() => confirmOfficeKitCreation(f.plan, f.before, f.after)).toThrow(/unexpectedly has a parent/);
  });
  it('new specialist receipts must confirm exactly the requested empty skill assignments', () => {
    const good = newSpecialist(); expect(confirmOfficeKitCreation(good.plan, good.before, good.after).id).toBe('new-specialist');
    const populated = newSpecialist(); populated.after.employees.at(-1)!.skillPaths = ['skills/example/SKILL.md'];
    expect(() => confirmOfficeKitCreation(populated.plan, populated.before, populated.after)).toThrow(/empty skill assignment/);
    const missing = newSpecialist(); delete (missing.after.employees.at(-1)! as { skillPaths?: string[] }).skillPaths;
    expect(() => confirmOfficeKitCreation(missing.plan, missing.before, missing.after)).toThrow(/empty skill assignment/);
  });
});
