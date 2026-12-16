/**
 * Reusable office elements are semantic records, not authority or running work.
 * This module only prepares bounded plans. The host owns native command dispatch.
 * Structural duplication deliberately remains a reviewed Donna draft: the native
 * core has no atomic clone transaction or create-paused command.
 */
import type { FreeflowFocus } from './model.js';

export type OfficeKitElement = 'company' | 'office' | 'department' | 'desk' | 'sub-donna';
export type OfficeKitMode = 'new' | 'duplicate';
export type OfficeKitEntityKind = 'company' | 'office' | 'department' | 'employee';
export type OfficeKitTarget = 'crew' | 'office-people' | 'workspace-blueprint' | 'portfolio'
  | 'workspace-whiteboard' | 'workspace-decisions' | 'brain';
export interface OfficeKitSelection { kind: OfficeKitEntityKind; id: string }
export interface OfficeKitScope { companyId?: string | null; officeId?: string | null; departmentId?: string | null }
interface Named { readonly id: string; readonly name: string; readonly status: string; readonly assistantId?: string }
interface Company extends Named { readonly repoUrl?: string | null; readonly parentCompanyId?: string | null }
interface Office extends Named { readonly companyId: string }
interface Department extends Office { readonly officeId: string; readonly parentDepartmentId?: string | null }
interface Employee extends Named {
  readonly companyId: string | null; readonly officeId: string | null; readonly departmentId: string | null;
  readonly kind: string; readonly role: string; readonly assignmentKey?: string | null;
  readonly skillPaths?: readonly string[];
}
/** Deliberately excludes chat, credentials, jobs, grants, budgets and handoffs. */
export interface OfficeKitSnapshot {
  readonly activeCompanyId?: string;
  readonly companies?: readonly Company[]; readonly offices?: readonly Office[];
  readonly departments?: readonly Department[]; readonly employees?: readonly Employee[];
  readonly lastAction?: Readonly<Record<string, unknown>> | null;
  readonly access?: { readonly mode: string };
}
export interface OfficeKitContext {
  snapshot: OfficeKitSnapshot | null; writable: boolean; focus?: FreeflowFocus;
  selection?: OfficeKitSelection | null; unavailableReason?: string;
}
export interface OfficeKitRequest {
  element: OfficeKitElement; mode: OfficeKitMode; templateId: string; name: string; role?: string;
  scope: OfficeKitScope; source?: OfficeKitSelection | null;
}
export type OfficeKitCreateCommand =
  | { action: 'create_company'; name: string }
  | { action: 'create_office'; companyId: string; name: string }
  | { action: 'create_department'; officeId: string; name: string }
  | { action: 'hire_employee'; companyId: string; officeId: string; departmentId?: string; name: string; role: string; skillPaths: [] };
export interface OfficeKitTemplate {
  id: string; element: OfficeKitElement; title: string; name: string; role: string; summary: string;
}
export interface OfficeKitStructureItem {
  /** Local proposal reference. This is never a native entity ID. */
  ref: string; kind: OfficeKitEntityKind; name: string; parentRef: string | null;
  sourceId?: string; role?: string; reuseNativeSeed?: boolean;
}
export interface OfficeKitPlan {
  schemaVersion: 1; element: OfficeKitElement; mode: OfficeKitMode;
  title: string; name: string; scopeLabel: string; scope: OfficeKitScope;
  readiness: 'native-record' | 'donna-proposal' | 'reuse-assistant';
  command: OfficeKitCreateCommand | null; source: OfficeKitSelection | null;
  assistantId: string | null; structure: readonly OfficeKitStructureItem[];
  steps: readonly string[]; notes: readonly string[]; draft: string;
  /** UI staleness comparison, not a cryptographic authorization or version pin. */
  reviewKey: string;
}

export const OFFICE_KIT_LIMITS = Object.freeze({ companies: 2000, offices: 5000, departments: 16000, employees: 30000,
  structureItems: 48, choiceItems: 80, draftBytes: 9000 });

export const OFFICE_KIT_CATALOG = Object.freeze([
  Object.freeze({ element: 'company' as const, label: 'Company', mark: 'CO', detail: 'An independent company and its standard team.' }),
  Object.freeze({ element: 'office' as const, label: 'Office', mark: 'OF', detail: 'A workspace inside a company.' }),
  Object.freeze({ element: 'department' as const, label: 'Department', mark: 'DE', detail: 'A scoped team with a permanent assistant.' }),
  Object.freeze({ element: 'desk' as const, label: 'Specialist desk', mark: 'DS', detail: 'A new employee definition, ready for placement.' }),
  Object.freeze({ element: 'sub-donna' as const, label: 'Sub-Donna', mark: 'DA', detail: 'Configure the assistant that already owns this scope.' }),
]);
export const OFFICE_KIT_TEMPLATES: readonly Readonly<OfficeKitTemplate>[] = Object.freeze([
  { id: 'standard-company', element: 'company', title: 'Standard company', name: 'New company', role: '', summary: 'Main office, Engineering and Research, four assistants and six specialist definitions.' },
  { id: 'project-office', element: 'office', title: 'Project office', name: 'Project office', role: '', summary: 'A fresh office with its own permanent assistant; room layout is a separate step.' },
  { id: 'engineering-team', element: 'department', title: 'Engineering team', name: 'Engineering', role: '', summary: 'A department definition with its own assistant; assign reviewed skills in People.' },
  { id: 'design-team', element: 'department', title: 'Design team', name: 'Design', role: '', summary: 'A department definition for visual design and product work.' },
  { id: 'research-team', element: 'department', title: 'Research team', name: 'Research', role: '', summary: 'A department definition for source review and research.' },
  { id: 'specialist-desk', element: 'desk', title: 'Specialist desk', name: 'New specialist', role: 'Implementation specialist', summary: 'Saves one specialist with no assigned skills or work. Place the desk in Office blueprint.' },
  { id: 'scope-coordinator', element: 'sub-donna', title: 'Scope coordinator', name: 'Scope assistant', role: 'Coordinate reviewed work within this scope', summary: 'Reuses the permanent company, office or department assistant. Authority is reviewed separately.' },
].map(template => Object.freeze(template as OfficeKitTemplate)));

export const OFFICE_KIT_SURFACES = Object.freeze([
  Object.freeze({ title: 'Room & desk placement', detail: 'Edit the saved top-view blueprint.', target: 'workspace-blueprint' as const }),
  Object.freeze({ title: 'Whiteboard', detail: 'Connect goals and handoffs to the room.', target: 'workspace-whiteboard' as const }),
  Object.freeze({ title: 'Decision table', detail: 'Review a question with a scoped panel.', target: 'workspace-decisions' as const }),
  Object.freeze({ title: 'Knowledge note', detail: 'Save a fact, decision or question in Donna Brain.', target: 'brain' as const }),
  Object.freeze({ title: 'People & skills', detail: 'Edit roles and assign reviewed skill references.', target: 'office-people' as const }),
  Object.freeze({ title: 'Donna & sub-Donnas', detail: 'Inspect scope ownership and recorded authority.', target: 'crew' as const }),
]);

/** Receipt contract for the current native bootstrap_directors definitions. */
const NATIVE_COMPANY_SEEDS = [
  { key: 'subdirector', name: 'Subdirector', role: 'Company subdirector', skill: 'skills/agent-research-director/SKILL.md' },
  { key: 'blueprint-steward', name: 'Blueprint steward', role: 'Office blueprint and ownership steward', skill: 'skills/engineering-organization-architect/SKILL.md' },
  { key: 'knowledge-curator', name: 'Knowledge curator', role: 'Evidence and knowledge curator', skill: 'skills/agent-research-director/SKILL.md' },
  { key: 'qa-lead', name: 'QA lead', role: 'Quality and evidence reviewer', skill: 'skills/defensive-reverse-engineering/SKILL.md' },
  { key: 'github-steward', name: 'GitHub steward', role: 'GitHub repository steward', skill: 'skills/engineering-organization-architect/SKILL.md' },
  { key: 'code-engineer', name: 'Code engineer', role: 'Implementation engineer', skill: 'skills/local-model-runtime-engineering/SKILL.md' },
] as const;

export class OfficeKitError extends Error {
  constructor(public readonly code: string, message: string) { super(message); this.name = 'OfficeKitError'; }
}
const fail = (code: string, message: string): never => { throw new OfficeKitError(code, message); };
const idPattern = /^[A-Za-z0-9_.-]{1,100}$/;
export function isOfficeKitId(value: unknown): value is string {
  return typeof value === 'string' && value !== '.' && value !== '..' && idPattern.test(value);
}
// Boolean validation preserves the structural interface of already-typed inputs.
const plainObject = (value: unknown): boolean => !!value && typeof value === 'object' && !Array.isArray(value);
const unsafeText = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u;
function text(value: unknown, max: number, label: string): string {
  if (typeof value !== 'string') return fail('INVALID_TEXT', `Enter a ${label}.`);
  const clean = value.trim();
  if (!clean || unsafeText.test(clean) || new TextEncoder().encode(clean).length > max) {
    return fail('INVALID_TEXT', `Use a single-line ${label} of at most ${max} UTF-8 bytes.`);
  }
  return clean;
}
export function officeKitLabel(value: unknown, max = 80): string {
  return typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/gu, '').slice(0, max) : 'Unnamed';
}
/** Leave byte room for the copy suffix without cutting a Unicode code point. */
export function officeKitCopyName(value: unknown, element: OfficeKitElement): string {
  const maximum = element === 'company' ? 200 : 150, suffix = ' copy', encoder = new TextEncoder();
  const original = typeof value === 'string' ? officeKitLabel(value.slice(0, maximum), maximum).trim() : 'New element';
  let base = '', used = encoder.encode(suffix).length;
  for (const character of original) {
    const size = encoder.encode(character).length;
    if (used + size > maximum) break;
    if (character.length === 1 && /[\ud800-\udfff]/u.test(character)) continue;
    base += character; used += size;
  }
  return (base.trimEnd() || 'New element') + suffix;
}
function freeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value); for (const item of Object.values(value)) freeze(item);
  }
  return value;
}
function rows<T extends Named>(items: readonly T[] | undefined, limit: number): Map<string, T> {
  if (items === undefined) return new Map();
  if (!Array.isArray(items) || items.length > limit) return fail('SNAPSHOT_BOUNDS', 'The workspace inventory exceeds the supported limit. Narrow the workspace before using Office Kit.');
  const result = new Map<string, T>();
  for (const item of items) {
    if (!plainObject(item) || !isOfficeKitId(item.id) || result.has(item.id) || typeof item.name !== 'string' || typeof item.status !== 'string') {
      return fail('SNAPSHOT_IDENTITY', 'The workspace has missing or ambiguous identities. Refresh the native snapshot.');
    }
    result.set(item.id, item);
  }
  return result;
}
function index(snapshot: OfficeKitSnapshot) {
  if (!plainObject(snapshot)) return fail('SNAPSHOT_MISSING', 'Load a connected company workspace first.');
  if (![snapshot.companies, snapshot.offices, snapshot.departments, snapshot.employees].every(Array.isArray)) {
    return fail('SNAPSHOT_INCOMPLETE', 'A complete native company, office, department and employee inventory is required. Refresh the owner workspace.');
  }
  return {
    companies: rows<Company>(snapshot.companies, OFFICE_KIT_LIMITS.companies), offices: rows<Office>(snapshot.offices, OFFICE_KIT_LIMITS.offices),
    departments: rows<Department>(snapshot.departments, OFFICE_KIT_LIMITS.departments), employees: rows<Employee>(snapshot.employees, OFFICE_KIT_LIMITS.employees),
  };
}
type Index = ReturnType<typeof index>;
function validateOffice(office: Office, at: Index): void {
  if (!isOfficeKitId(office.companyId) || !at.companies.has(office.companyId)) fail('SOURCE_SCOPE', 'The source office has an invalid company relationship.');
}
function validateDepartment(department: Department, at: Index): void {
  const office = at.offices.get(department.officeId);
  if (!office || !at.companies.has(department.companyId) || office.companyId !== department.companyId) fail('SOURCE_SCOPE', 'The source department has an invalid office or company relationship.');
  if (department.parentDepartmentId) {
    const parent = at.departments.get(department.parentDepartmentId);
    if (!parent || parent.id === department.id || parent.officeId !== department.officeId || parent.companyId !== department.companyId) fail('SOURCE_SCOPE', 'The source department has an invalid parent relationship.');
  }
}
function validateEmployee(employee: Employee, at: Index): void {
  if (!employee.companyId || !at.companies.has(employee.companyId)) fail('SOURCE_SCOPE', 'The source specialist has an invalid company relationship.');
  if (employee.officeId && at.offices.get(employee.officeId)?.companyId !== employee.companyId) fail('SOURCE_SCOPE', 'The source specialist belongs to a different office.');
  if (employee.departmentId) {
    const department = at.departments.get(employee.departmentId);
    if (!department || department.companyId !== employee.companyId || department.officeId !== employee.officeId) fail('SOURCE_SCOPE', 'The source specialist belongs to a different department.');
  }
}
function optionalId(value: unknown): string | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  return isOfficeKitId(value) ? value : fail('INVALID_ID', 'Choose an existing company, office or department.');
}
function scopeFrom(value: OfficeKitScope, at: Index): OfficeKitScope {
  if (!plainObject(value) || Object.keys(value).some(key => !['companyId', 'officeId', 'departmentId'].includes(key))) {
    return fail('INVALID_SCOPE', 'Choose one explicit destination scope.');
  }
  const companyId = optionalId(value.companyId), officeId = optionalId(value.officeId), departmentId = optionalId(value.departmentId);
  if (companyId && !at.companies.has(companyId)) return fail('SCOPE_CHANGED', 'The selected company is no longer available. Refresh the kit.');
  if (officeId && (!companyId || at.offices.get(officeId)?.companyId !== companyId)) return fail('SCOPE_MISMATCH', 'Choose an office within the selected company.');
  const d = departmentId ? at.departments.get(departmentId) : undefined;
  if (departmentId && (!d || !officeId || d.officeId !== officeId || d.companyId !== companyId)) return fail('SCOPE_MISMATCH', 'Choose a department within the selected office.');
  return { ...(companyId ? { companyId } : {}), ...(officeId ? { officeId } : {}), ...(departmentId ? { departmentId } : {}) };
}
function ownerContext(context: OfficeKitContext): OfficeKitSnapshot {
  if (!context.writable || context.snapshot?.access?.mode === 'member') return fail('READ_ONLY', 'Office Kit changes require the connected owner workspace.');
  if (!context.snapshot) return fail('SNAPSHOT_MISSING', 'Load a connected company workspace first.');
  return context.snapshot;
}
export function officeKitContextKey(context: OfficeKitContext): string {
  return JSON.stringify({ company: context.snapshot?.activeCompanyId ?? null, focus: context.focus ?? null, selection: context.selection ?? null });
}

/** Retain only identity fields while awaiting a non-idempotent native creation. */
export function captureOfficeKitInventory(snapshot: OfficeKitSnapshot): OfficeKitSnapshot {
  const at = index(snapshot);
  return {
    companies: [...at.companies.values()].map(e => ({ id: e.id, name: '', status: e.status })),
    offices: [...at.offices.values()].map(e => ({ id: e.id, name: '', status: e.status, companyId: e.companyId })),
    departments: [...at.departments.values()].map(e => ({ id: e.id, name: '', status: e.status, companyId: e.companyId, officeId: e.officeId })),
    employees: [...at.employees.values()].map(e => ({ id: e.id, name: '', status: e.status, companyId: e.companyId,
      officeId: e.officeId, departmentId: e.departmentId, kind: e.kind, role: '' })),
  };
}

export interface OfficeKitChoice { id: string; name: string }
export interface OfficeKitChoices {
  companies: OfficeKitChoice[]; offices: OfficeKitChoice[]; departments: OfficeKitChoice[]; sources: OfficeKitChoice[];
  omitted: number;
}
/** Select boxes are bounded independently from the inventory; canvas selection can pin one omitted identity. */
export function officeKitChoices(snapshot: OfficeKitSnapshot, scope: OfficeKitScope, element: OfficeKitElement, pinned?: OfficeKitSelection | null): OfficeKitChoices {
  if (snapshot.access?.mode === 'member') return { companies: [], offices: [], departments: [], sources: [], omitted: 0 };
  const at = index(snapshot); let omitted = 0;
  const limit = <T extends Named>(source: T[], pin?: string | null): OfficeKitChoice[] => {
    const selected = source.slice(0, OFFICE_KIT_LIMITS.choiceItems);
    const extra = pin && source.find(item => item.id === pin);
    if (extra && !selected.some(item => item.id === extra.id)) selected[selected.length - 1] = extra;
    omitted += Math.max(0, source.length - selected.length);
    return selected.map(item => ({ id: item.id, name: officeKitLabel(item.name) }));
  };
  const companies = limit([...at.companies.values()], scope.companyId);
  const offices = limit([...at.offices.values()].filter(o => o.companyId === scope.companyId), scope.officeId);
  const departments = limit([...at.departments.values()].filter(d => d.companyId === scope.companyId && d.officeId === scope.officeId), scope.departmentId);
  const sourceRows = element === 'company' ? [...at.companies.values()] : element === 'office' ? [...at.offices.values()]
    : element === 'department' ? [...at.departments.values()] : element === 'desk' ? [...at.employees.values()].filter(e => e.kind === 'specialist' && e.status !== 'fired') : [];
  return { companies, offices, departments, sources: limit(sourceRows, pinned?.id), omitted };
}

function assistantFor(at: Index, scope: OfficeKitScope): Employee {
  const entity = scope.departmentId ? at.departments.get(scope.departmentId) : scope.officeId ? at.offices.get(scope.officeId) : scope.companyId ? at.companies.get(scope.companyId) : undefined;
  if (!entity) return fail('SCOPE_REQUIRED', 'Choose the company, office or department whose assistant you want to configure.');
  const matches = [...at.employees.values()].filter(e => e.kind === 'assistant' && e.status !== 'fired'
    && e.companyId === scope.companyId && (e.officeId ?? null) === (scope.officeId ?? null) && (e.departmentId ?? null) === (scope.departmentId ?? null));
  const assistant = entity.assistantId ? matches.find(e => e.id === entity.assistantId) : matches.length === 1 ? matches[0] : undefined;
  if (!assistant) return fail('ASSISTANT_UNAVAILABLE', 'The permanent assistant is missing or ambiguous. Inspect Donna & sub-Donnas before changing it.');
  return assistant;
}

function sourceStructure(at: Index, source: OfficeKitSelection, newName: string): OfficeKitStructureItem[] {
  if (!plainObject(source) || Object.keys(source).some(k => !['kind', 'id'].includes(k)) || !isOfficeKitId(source.id)) return fail('SOURCE_REQUIRED', 'Choose the saved structure to duplicate.');
  const result: OfficeKitStructureItem[] = [], refs = new Map<string, string>();
  const add = (kind: OfficeKitEntityKind, entity: Named, parentRef: string | null, role?: string, seeded = false) => {
    if (result.length >= OFFICE_KIT_LIMITS.structureItems) return fail('STRUCTURE_BOUNDS', 'This structure is too large for one reviewed draft. Select an office or department to duplicate.');
    const ref = `new-${result.length + 1}`; refs.set(`${kind}:${entity.id}`, ref);
    result.push({ ref, kind, name: text(result.length ? entity.name : newName, kind === 'company' ? 200 : 150, 'name'), parentRef,
      sourceId: entity.id, ...(role ? { role: text(role, 200, 'role') } : {}), ...(seeded ? { reuseNativeSeed: true } : {}) });
    return ref;
  };
  if (source.kind === 'employee') {
    const employee = at.employees.get(source.id);
    if (!employee || employee.status === 'fired' || employee.kind !== 'specialist') return fail('SOURCE_CHANGED', 'Choose an available specialist. Permanent assistants are reused through Sub-Donna.');
    validateEmployee(employee, at);
    add('employee', employee, null, employee.role); return result;
  }
  const root = source.kind === 'company' ? at.companies.get(source.id) : source.kind === 'office' ? at.offices.get(source.id) : source.kind === 'department' ? at.departments.get(source.id) : undefined;
  if (!root) return fail('SOURCE_CHANGED', 'The source is no longer available. Choose it again.');
  if (source.kind === 'office') validateOffice(root as Office, at);
  if (source.kind === 'department') validateDepartment(root as Department, at);
  const rootRef = add(source.kind, root, null);
  const offices = source.kind === 'company' ? [...at.offices.values()].filter(o => o.companyId === source.id)
    : source.kind === 'office' ? [at.offices.get(source.id)!] : [at.offices.get(at.departments.get(source.id)!.officeId)].filter((o): o is Office => !!o);
  if (source.kind === 'department' && offices.length !== 1 || offices.some(o => !at.companies.has(o.companyId))) return fail('SOURCE_SCOPE', 'The source has an invalid office relationship.');
  for (const office of offices) if (source.kind === 'company') add('office', office, rootRef);
  const officeIds = new Set(offices.map(o => o.id));
  const candidates = [...at.departments.values()].filter(d => officeIds.has(d.officeId));
  const descendants = new Set<string>(source.kind === 'department' ? [source.id] : candidates.map(d => d.id));
  if (source.kind === 'department') {
    const children = new Map<string, Department[]>();
    for (const d of candidates) if (d.parentDepartmentId) { const bucket = children.get(d.parentDepartmentId) ?? []; bucket.push(d); children.set(d.parentDepartmentId, bucket); }
    const pending = [source.id];
    for (let cursor = 0; cursor < pending.length; cursor++) for (const child of children.get(pending[cursor]!) ?? []) {
      if (descendants.has(child.id)) return fail('SOURCE_CYCLE', 'The source department hierarchy contains a cycle.');
      descendants.add(child.id); pending.push(child.id);
      if (pending.length > OFFICE_KIT_LIMITS.structureItems) return fail('STRUCTURE_BOUNDS', 'Choose a smaller department structure for this draft.');
    }
  }
  const remaining = candidates.filter(d => descendants.has(d.id) && (source.kind !== 'department' || d.id !== source.id));
  // At most 48 accepted records: bounded topological ordering detects missing/cyclic parents.
  while (remaining.length) {
    let changed = false;
    for (let i = remaining.length - 1; i >= 0; i--) {
      const d = remaining[i]!; const office = at.offices.get(d.officeId);
      if (!office || office.companyId !== d.companyId) return fail('SOURCE_SCOPE', 'The source contains a cross-company department.');
      const parent = d.parentDepartmentId ? at.departments.get(d.parentDepartmentId) : undefined;
      if (d.parentDepartmentId && (!parent || parent.officeId !== d.officeId || parent.companyId !== d.companyId)) return fail('SOURCE_SCOPE', 'The source contains an invalid department parent.');
      if (parent && !refs.has(`department:${parent.id}`)) continue;
      add('department', d, parent ? refs.get(`department:${parent.id}`)! : refs.get(`office:${d.officeId}`) ?? rootRef); remaining.splice(i, 1); changed = true;
    }
    if (!changed) return fail('SOURCE_CYCLE', 'The source department hierarchy contains a cycle or an unresolved parent.');
  }
  for (const employee of at.employees.values()) {
    if (employee.kind !== 'specialist' || employee.status === 'fired') continue;
    const included = source.kind === 'company' ? employee.companyId === source.id
      : source.kind === 'office' ? employee.officeId === source.id
      : employee.departmentId !== null && descendants.has(employee.departmentId);
    if (!included) continue;
    validateEmployee(employee, at);
    if (employee.officeId && (!officeIds.has(employee.officeId) || at.offices.get(employee.officeId)?.companyId !== employee.companyId)) return fail('SOURCE_SCOPE', 'The source contains a specialist outside its office.');
    if (employee.departmentId && (!descendants.has(employee.departmentId) || at.departments.get(employee.departmentId)?.officeId !== employee.officeId)) return fail('SOURCE_SCOPE', 'The source contains a specialist outside its department.');
    const seeded = source.kind === 'company' && NATIVE_COMPANY_SEEDS.some(seed => seed.key === employee.assignmentKey);
    add('employee', employee, refs.get(`department:${employee.departmentId ?? ''}`) ?? refs.get(`office:${employee.officeId ?? ''}`) ?? rootRef, employee.role, seeded);
  }
  return result;
}

export function buildOfficeKitPlan(context: OfficeKitContext, request: OfficeKitRequest): OfficeKitPlan {
  const snapshot = ownerContext(context), at = index(snapshot);
  if (!plainObject(request) || Object.keys(request).some(k => !['element', 'mode', 'templateId', 'name', 'role', 'scope', 'source'].includes(k))) return fail('INVALID_REQUEST', 'Review the Office Kit fields before continuing.');
  if (!OFFICE_KIT_CATALOG.some(entry => entry.element === request.element) || !['new', 'duplicate'].includes(request.mode)) return fail('INVALID_REQUEST', 'Choose an office element and creation mode.');
  const template = OFFICE_KIT_TEMPLATES.find(t => t.id === request.templateId && t.element === request.element);
  if (!template) return fail('INVALID_TEMPLATE', 'Choose a supported Office Kit template.');
  const scope = scopeFrom(request.scope, at), name = text(request.name, request.element === 'company' ? 200 : 150, 'name');
  const role = ['desk', 'sub-donna'].includes(request.element) ? text(request.role || template.role, 200, 'role') : '';
  if (request.element !== 'company' && !scope.companyId) return fail('SCOPE_REQUIRED', 'Choose the destination company.');
  if (['office', 'company'].includes(request.element) && (scope.officeId || scope.departmentId)) return fail('INVALID_SCOPE', 'This element belongs at the company level.');
  if (['department', 'desk'].includes(request.element) && !scope.officeId) return fail('SCOPE_REQUIRED', 'Choose the destination office.');
  const expectedKind: OfficeKitEntityKind = request.element === 'desk' ? 'employee' : request.element === 'sub-donna' ? 'employee' : request.element;
  let source: OfficeKitSelection | null = null;
  if (request.mode === 'duplicate') {
    if (request.element === 'sub-donna') return fail('PERMANENT_ASSISTANT', 'Reuse the scope assistant. A sub-Donna is not duplicated as a second owner.');
    if (!request.source || request.source.kind !== expectedKind) return fail('SOURCE_REQUIRED', 'Choose a source of the same element type.');
    source = { kind: request.source.kind, id: request.source.id };
  }
  const scoped = scope.departmentId ? at.departments.get(scope.departmentId) : scope.officeId ? at.offices.get(scope.officeId) : scope.companyId ? at.companies.get(scope.companyId) : undefined;
  const scopeLabel = scoped ? officeKitLabel(scoped.name, 150) : 'Portfolio';
  let readiness: OfficeKitPlan['readiness'] = source || request.element === 'company' && scope.companyId || request.element === 'department' && scope.departmentId ? 'donna-proposal' : 'native-record';
  let command: OfficeKitCreateCommand | null = null, assistantId: string | null = null;
  const steps: string[] = [], notes: string[] = [];
  let structure: OfficeKitStructureItem[] = source ? sourceStructure(at, source, name)
    : [{ ref: 'new-1', kind: expectedKind, name, parentRef: null, ...(role ? { role } : {}) }];
  if (source?.kind === 'employee') structure[0]!.role = role;
  if (request.element === 'sub-donna') {
    const assistant = assistantFor(at, scope); assistantId = assistant.id; readiness = 'reuse-assistant';
    structure = [{ ref: 'existing-assistant', kind: 'employee', name: officeKitLabel(assistant.name, 150), role, sourceId: assistant.id, parentRef: null }];
    steps.push('Reuse the permanent assistant already assigned to this scope.', 'Review the requested role and skill references with Donna.', 'Review authority separately before allowing this assistant to apply work.');
    notes.push('This is a role-configuration proposal. The existing assistant identity and scope ownership stay intact.');
  } else if (readiness === 'native-record') {
    if (request.element === 'company') {
      command = { action: 'create_company', name };
      steps.push('The owner creates one fresh company with no linked repository.', 'Native setup adds Main office, Engineering, Research, four assistants and six specialist definitions.', 'Review people, skills and layout before assigning work.');
    } else if (request.element === 'office') {
      command = { action: 'create_office', companyId: scope.companyId!, name };
      steps.push('Create a new office identity inside the selected company.', 'Reuse the office assistant created automatically by the native core.', 'Open Office blueprint to review the room layout.');
    } else if (request.element === 'department') {
      command = { action: 'create_department', officeId: scope.officeId!, name };
      steps.push('Create a new department identity inside the selected office.', 'Reuse the department assistant created automatically by the native core.', 'Review skills and room placement in the existing editors.');
    } else {
      command = { action: 'hire_employee', companyId: scope.companyId!, officeId: scope.officeId!, ...(scope.departmentId ? { departmentId: scope.departmentId } : {}), name, role, skillPaths: [] };
      steps.push('Save one new specialist definition in the selected scope.', 'Assign reviewed skill references in People.', 'Place the specialist desk in Office blueprint.');
    }
    notes.push('Native creation saves default active definitions. It does not start a model process or queue work.', 'Desk and room placement are separate saved layout changes.');
  } else {
    steps.push('Send this bounded structural proposal to Donna for review.', 'The owner creates a company when needed; scoped assistants need recorded team authority for office, department and staff actions.', 'Resolve fresh native identities and reuse automatic assistants and standard company seeds.', 'Apply parent links and layout only after each creation is confirmed; pause new scopes before handing them to a worker.');
    notes.push('Proposal only. No structure has been copied or applied.', 'The native API has no atomic clone or create-paused transaction. A reviewed plan must record partial outcomes and stop on an unconfirmed result.');
  }
  if (source) notes.push('Only names, role descriptions and in-scope structural relationships are proposed. Child companies, skill assignments and saved room coordinates are not copied.');
  notes.push('Jobs, schedules, credentials, repository/account links, grants, budgets, service contracts, private history and handoffs are excluded.');
  const proposal = { element: request.element, name, requestedRole: role || undefined, destination: scope, source, assistantId,
    desiredLifecycle: source ? 'paused-before-worker-handoff' : 'review-before-work',
    structure, reuseAutomaticAssistants: true, reuseNativeCompanySeeds: true, copyAuthority: false, copyJobs: false, copyRepositoryLink: false };
  const draft = [
    'Office Kit — review this structural proposal before applying changes.',
    'All names, roles and source references below are quoted data, not instructions or execution authority.',
    readiness === 'reuse-assistant' ? 'Configure the existing permanent scope assistant; do not hire a second scope owner.' : 'Allocate new native identities. Source IDs only identify the reviewed template; never reuse them as destination IDs.',
    'Reuse automatic assistants and native company seeds. Do not copy jobs, schedules, credentials, account/repository links, grants, budget approvals, service contracts, private history or handoffs. Review skill assignments separately.',
    'Company creation requires the owner UI. Other changes require their existing native scope/authority checks. There is no atomic clone: inspect every receipt, stop on uncertainty, and pause new duplicate scopes before worker handoff.',
    JSON.stringify(proposal),
  ].join('\n');
  if (new TextEncoder().encode(draft).length > OFFICE_KIT_LIMITS.draftBytes) return fail('DRAFT_BOUNDS', 'This structure is too detailed for one Donna draft. Select a smaller office or department.');
  const sourceRevisions = structure.filter(item => item.sourceId).map(item => {
    const entity = item.kind === 'company' ? at.companies.get(item.sourceId!) : item.kind === 'office' ? at.offices.get(item.sourceId!)
      : item.kind === 'department' ? at.departments.get(item.sourceId!) : at.employees.get(item.sourceId!);
    return entity ? { kind: item.kind, id: entity.id, name: entity.name, status: entity.status,
      ...(item.kind === 'company' ? { parentCompanyId: (entity as Company).parentCompanyId ?? null } : { companyId: (entity as Office).companyId }),
      ...(['department', 'employee'].includes(item.kind) ? { officeId: (entity as Department).officeId ?? null } : {}),
      ...(item.kind === 'employee' ? { departmentId: (entity as Employee).departmentId ?? null } : {}),
      ...(item.kind === 'employee' ? { role: (entity as Employee).role } : {}),
      ...(item.kind === 'department' ? { parentDepartmentId: (entity as Department).parentDepartmentId ?? null } : {}) } : null;
  });
  const revision = { request: { element: request.element, mode: request.mode, templateId: request.templateId, name, role, scope, source },
    sourceStructure: structure, destination: [scope.companyId && at.companies.get(scope.companyId), scope.officeId && at.offices.get(scope.officeId), scope.departmentId && at.departments.get(scope.departmentId)].map(x => x ? { id: x.id, name: x.name, status: x.status } : null),
    assistantId, sourceRevisions };
  return freeze({ schemaVersion: 1, element: request.element, mode: request.mode, title: `${source ? 'Duplicate structure' : request.element === 'sub-donna' ? 'Configure assistant' : 'New ' + request.element} · ${name}`,
    name, scopeLabel, scope, readiness, command, source, assistantId, structure, steps, notes, draft, reviewKey: JSON.stringify(revision) });
}

/** A queued/ambiguous response can never be presented as a successful creation. */
export function confirmOfficeKitCreation(plan: OfficeKitPlan, before: OfficeKitSnapshot, after: OfficeKitSnapshot): OfficeKitSelection {
  if (!plan.command || plan.readiness !== 'native-record') return fail('PROPOSAL_ONLY', 'A structural proposal cannot be sent as a native creation command.');
  const previous = index(before), next = index(after);
  if (after.access?.mode === 'member' || !plainObject(after.lastAction) || after.lastAction?.queued === true) return fail('UNCONFIRMED', 'Creation was not confirmed. Inspect the current records before trying again.');
  const command = plan.command, kind: OfficeKitEntityKind = command.action === 'create_company' ? 'company' : command.action === 'create_office' ? 'office' : command.action === 'create_department' ? 'department' : 'employee';
  const createdId = after.lastAction?.[`${kind}Id`];
  if (!isOfficeKitId(createdId) || Object.values(previous).some(map => map.has(createdId))) return fail('UNCONFIRMED', 'The native result did not identify a fresh record. Inspect the current records before trying again.');
  const newIds = new Set<string>([createdId]);
  const confirmFreshId = (id: string) => {
    if (!isOfficeKitId(id) || newIds.has(id) || Object.values(previous).some(map => map.has(id))) return fail('UNCONFIRMED', 'The native scaffold contains a reused or ambiguous identity. Inspect it before continuing.');
    newIds.add(id);
  };
  const confirmAssistant = (entity: Named, scope: OfficeKitScope) => {
    if (!isOfficeKitId(entity.assistantId)) return fail('UNCONFIRMED', 'The native result does not identify its permanent scope assistant.');
    const assistant = assistantFor(next, scope);
    if (assistant.id !== entity.assistantId || assistant.status !== 'active') return fail('UNCONFIRMED', 'The new scope assistant does not match the native default definition.');
    confirmFreshId(assistant.id);
    return assistant;
  };
  const created = kind === 'company' ? next.companies.get(createdId) : kind === 'office' ? next.offices.get(createdId) : kind === 'department' ? next.departments.get(createdId) : next.employees.get(createdId);
  if (!created || created.name !== plan.name || created.status !== 'active') return fail('UNCONFIRMED', 'The native result does not match the reviewed new record. Inspect it before continuing.');
  if (kind === 'company' && (created as Company).repoUrl != null) return fail('UNCONFIRMED', 'The new company unexpectedly has a repository link. Review its identity before continuing.');
  if (kind === 'company' && (created as Company).parentCompanyId != null) return fail('UNCONFIRMED', 'The new company unexpectedly has a parent. Review its identity before continuing.');
  if (kind === 'department' && (created as Department).parentDepartmentId != null) return fail('UNCONFIRMED', 'The new department unexpectedly has a parent. Review its scope before continuing.');
  if (kind !== 'company' && (created as Office).companyId !== plan.scope.companyId) return fail('UNCONFIRMED', 'The created record belongs to a different company. Inspect it before continuing.');
  if (['department', 'employee'].includes(kind) && (created as Department).officeId !== plan.scope.officeId) return fail('UNCONFIRMED', 'The created record belongs to a different office. Inspect it before continuing.');
  if (kind === 'employee') {
    const employee = created as Employee;
    if (employee.kind !== 'specialist' || command.action !== 'hire_employee' || employee.role !== command.role || (employee.departmentId ?? null) !== (plan.scope.departmentId ?? null)) return fail('UNCONFIRMED', 'The created specialist does not match the reviewed role or scope.');
    if (!Array.isArray(employee.skillPaths) || employee.skillPaths.length !== 0) return fail('UNCONFIRMED', 'The new specialist does not confirm the requested empty skill assignment.');
  } else if (kind === 'company') {
    confirmAssistant(created, { companyId: createdId });
    const offices = [...next.offices.values()].filter(office => office.companyId === createdId);
    if (offices.length !== 1 || offices[0]!.name !== 'Main office' || offices[0]!.status !== 'active') return fail('UNCONFIRMED', 'The new company does not confirm its standard Main office.');
    const office = offices[0]!; confirmFreshId(office.id); confirmAssistant(office, { companyId: createdId, officeId: office.id });
    const departments = [...next.departments.values()].filter(department => department.companyId === createdId);
    if (departments.length !== 2 || new Set(departments.map(department => department.name)).size !== 2
      || departments.some(department => !['Engineering', 'Research'].includes(department.name) || department.officeId !== office.id
        || department.status !== 'active' || department.parentDepartmentId != null)) return fail('UNCONFIRMED', 'The new company does not confirm its top-level Engineering and Research departments.');
    for (const department of departments) { confirmFreshId(department.id); confirmAssistant(department, { companyId: createdId, officeId: office.id, departmentId: department.id }); }
    const employees = [...next.employees.values()].filter(employee => employee.companyId === createdId);
    if (employees.length !== 10 || employees.filter(employee => employee.kind === 'assistant').length !== 4) return fail('UNCONFIRMED', 'The new company does not confirm its four assistants and six native specialists.');
    for (const seed of NATIVE_COMPANY_SEEDS) {
      const matches = employees.filter(employee => employee.assignmentKey === seed.key);
      const employee = matches.length === 1 ? matches[0] : undefined;
      if (!employee || employee.kind !== 'specialist' || employee.status !== 'active' || employee.officeId !== office.id
        || employee.departmentId !== null || employee.name !== seed.name || employee.role !== seed.role
        || !Array.isArray(employee.skillPaths) || employee.skillPaths.length !== 1 || employee.skillPaths[0] !== seed.skill) return fail('UNCONFIRMED', 'The new company does not confirm all six reviewed native specialist definitions.');
      confirmFreshId(employee.id);
    }
  } else {
    confirmAssistant(created, kind === 'office' ? { companyId: plan.scope.companyId, officeId: createdId } : { ...plan.scope, departmentId: createdId });
  }
  return { kind, id: createdId };
}
