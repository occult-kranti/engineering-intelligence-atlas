// @vitest-environment node
import { afterEach, describe, expect, it } from 'vitest';
import { deriveDeskStatus, deskStatusMetadata, readDeskStatus, type DeskJob, type DeskStatusInput } from '../src/renderer/freeflow/desk-status.js';
import { buildScene, type FreeflowSnapshot } from '../src/renderer/freeflow/model.js';
import { buildUniverse } from '../src/renderer/freeflow/universe.js';
import { actionsForNode, rowsForNode } from '../src/renderer/freeflow/inspector.js';
import { mountScene, describeNode } from '../src/renderer/freeflow/scene.js';
import { DEFAULT_CAMERA } from '../src/renderer/freeflow/camera.js';
import { installDom, type FreeflowDom } from './fixtures/freeflow-dom.js';

const observed = '2026-12-15T12:00:00.000Z';
const job = (status: string, id = 'j1'): DeskJob => ({ id, companyId: 'co', employeeId: 'e1', status });
const input = (extra: Partial<DeskStatusInput> = {}): DeskStatusInput => ({ companyId: 'co', employeeId: 'e1', assignment: 'active', jobs: [], ...extra });
const report = (state: string, jobId = 'j1', companyId = 'co') => ({ jobId, companyId, handoff: { state } });
const runtime = (now = observed, activeJobIds: string[] = ['j1'], enabled = true) => ({ receivedAt: observed, now, enabled, activeJobIds });

function snapshot(extra: Partial<FreeflowSnapshot> = {}): FreeflowSnapshot {
  return {
    companies: [{ id: 'co', name: 'Company', status: 'active' }],
    offices: [{ id: 'office', companyId: 'co', name: 'Office', status: 'active' }],
    departments: [{ id: 'dept', companyId: 'co', officeId: 'office', name: 'Engineering', status: 'active' }],
    employees: [{ id: 'e1', companyId: 'co', officeId: 'office', departmentId: 'dept', name: 'API engineer', role: 'Engineer', kind: 'specialist', status: 'paused' }],
    jobs: [job('needs-review')],
    blueprints: [{ id: 'bp', companyId: 'co', officeId: 'office', rooms: [{ id: 'room', name: 'Engineering', departmentId: 'dept', x: 0, y: 0, width: 1, height: 1 }], desks: [{ id: 'desk', roomId: 'room', employeeId: 'e1', x: .2, y: .2 }], whiteboards: [] }],
    ...extra,
  };
}
const focus = { kind: 'company', companyId: 'co' } as const;

describe('desk availability, work and review are independent', () => {
  it('keeps a native review requirement when a desk is switched off or back on', () => {
    for (const assignment of ['active', 'paused']) {
      const result = deriveDeskStatus(input({ assignment, jobs: [job('needs-review')] }));
      expect(result.availability).toBe(assignment === 'active' ? 'on' : 'off');
      expect(result.workState).toBe('review'); expect(result.reviewCount).toBe(1);
      expect(result.reviewLabel).toContain('pausing the desk preserves');
    }
  });

  it('retains source-review evidence on completed and paused work without double counting', () => {
    const result = deriveDeskStatus(input({ assignment: 'paused', jobs: [job('needs-review'), job('completed', 'j2')],
      sourceReviews: [report('needs-review'), report('needs-review'), report('needs-review', 'j2')] }));
    expect(result.availability).toBe('off'); expect(result.reviewCount).toBe(2); expect(result.workState).toBe('review');
  });

  it('does not turn completion or an empty source-report list into approved work', () => {
    const result = deriveDeskStatus(input({ jobs: [job('completed')], sourceReviews: [] }));
    expect(result.workState).toBe('complete'); expect(result.review).toBe('unknown');
    expect(result.reviewLabel).toContain('not automatically approved');
    expect(result.workDetail).toContain('publication and deployment are separate');
    const sourceClear = deriveDeskStatus(input({ jobs: [job('completed')], sourceReviews: [report('not-needed')] }));
    expect(sourceClear.review).toBe('clear'); expect(sourceClear.reviewLabel).toContain('Output acceptance is separate');
  });

  it('requires source evidence for every supplied job before saying source checks have no flags', () => {
    const result = deriveDeskStatus(input({ jobs: [job('completed'), job('completed', 'j2')], sourceReviews: [report('not-needed')] }));
    expect(result.review).toBe('unknown');
    expect(deriveDeskStatus(input({ sourceReviews: [] })).review).toBe('unknown');
  });

  it('ignores foreign-company, foreign-employee and unrelated report records', () => {
    const result = deriveDeskStatus(input({ jobs: [job('completed'), { ...job('needs-review', 'secret'), companyId: 'other' }, { ...job('needs-review', 'other-person'), employeeId: 'other' }],
      sourceReviews: [report('needs-review', 'j1', 'other'), report('needs-review', 'secret'), report('needs-review', 'other-person'), report('not-needed')] }));
    expect(result.reviewCount).toBe(0); expect(result.review).toBe('clear'); expect(JSON.stringify(result)).not.toContain('secret');
  });

  it('keeps missing job data unknown instead of inventing ready or zero work', () => {
    expect(deriveDeskStatus(input({ jobs: undefined })).workState).toBe('unknown');
    expect(deriveDeskStatus(input({ assignment: 'unrecognized' })).availability).toBe('unknown');
    expect(deriveDeskStatus(input({ jobs: [job('made-up-status')] })).workState).toBe('unknown');
    expect(deriveDeskStatus(input({ jobs: [job('queued'), job('queued')] })).workState).toBe('unknown');
  });

  it.each([['null', null], ['object', {}], ['string', 'partial snapshot']])('keeps a malformed %s job inventory unknown without throwing', (_kind, jobs) => {
    const result = deriveDeskStatus(input({ jobs: jobs as never, runtime: runtime() }));
    expect(result.workState).toBe('unknown'); expect(result.review).toBe('unknown'); expect(result.live).toBe(false);
  });

  it.each([
    ['queued', 'queued'], ['waiting-budget', 'blocked'], ['budget-exhausted', 'blocked'],
    ['paused', 'paused'], ['failed', 'failed'], ['completed', 'complete'], ['cancelled', 'ready'],
  ])('maps recorded %s work to %s without changing assignment', (status, expected) => {
    const result = deriveDeskStatus(input({ jobs: [job(status)] }));
    expect(result.availability).toBe('on'); expect(result.workState).toBe(expected); expect(result.live).toBe(false);
  });

  it('resuming an assignment does not mark paused work running', () => {
    const result = deriveDeskStatus(input({ assignment: 'active', jobs: [job('paused')] }));
    expect(result.workState).toBe('paused'); expect(result.workDetail).toContain('does not resume that job');
  });

  it('keeps assignment on but shows an explicitly paused execution scope as blocked', () => {
    const result = deriveDeskStatus(input({ scopePaused: true }));
    expect(result.availability).toBe('on'); expect(result.workState).toBe('blocked'); expect(result.workLabel).toBe('Scope paused');
    expect(deriveDeskStatus(input({ scopePaused: true, jobs: [job('needs-review')] })).workState).toBe('review');
  });

  it('only claims observed working for a fresh matching active job, including an in-flight job with new dispatch off', () => {
    const current = deriveDeskStatus(input({ jobs: [job('running')], runtime: runtime(observed, ['j1'], false) }));
    expect(current.workLabel).toBe('Working'); expect(current.live).toBe(true); expect(current.connection).toBe('current');
    for (const observation of [undefined, runtime('2026-12-15T12:06:00.000Z'), runtime(observed, ['unrelated']), runtime('2026-12-15T11:59:00.000Z')]) {
      const result = deriveDeskStatus(input({ jobs: [job('running')], runtime: observation }));
      expect(result.workState).toBe('working'); expect(result.workLabel).toBe('Recorded work'); expect(result.live).toBe(false);
    }
  });

  it('never re-lights a paused assignment from an active-job observation', () => {
    const result = deriveDeskStatus(input({ assignment: 'paused', jobs: [job('running')], runtime: runtime() }));
    expect(result.availability).toBe('off'); expect(result.live).toBe(false); expect(result.workState).toBe('paused');
  });

  it('rejects malformed metadata instead of giving it a ready display', () => {
    const state = deriveDeskStatus(input()); const metadata = deskStatusMetadata(state);
    expect(readDeskStatus(metadata)).toEqual(state);
    expect(readDeskStatus({ ...metadata, deskWorkState: 'approved' })).toBeNull();
    expect(readDeskStatus({ ...metadata, deskReviewCount: -1 })).toBeNull();
    expect(readDeskStatus({ ...metadata, deskReviewLabel: 'x'.repeat(501) })).toBeNull();
  });
});

describe('desk model and action boundaries', () => {
  it('projects paused review desks without changing the source and survives the universe compositor', () => {
    const source = snapshot(); const before = JSON.stringify(source);
    const scene = buildScene(source, focus); const desk = scene.nodes.find(n => n.kind === 'employee')!;
    expect(readDeskStatus(desk.metadata)?.availability).toBe('off');
    expect(readDeskStatus(desk.metadata)?.reviewCount).toBe(1);
    expect(rowsForNode(desk).find(([k]) => k === 'Review evidence')?.[1]).toContain('need review');
    expect(describeNode(desk)).toContain('Off · assignment paused');
    expect(describeNode(desk)).toContain('need review');
    const universe = buildUniverse(source, focus);
    expect(universe.nodes.some(n => n.kind === 'employee' && n.metadata.deskReview === 'required')).toBe(true);
    expect(JSON.stringify(source)).toBe(before);
  });

  it('keeps absent jobs unknown for placed and unplaced employee nodes', () => {
    for (const blueprints of [snapshot().blueprints, []]) {
      const source = snapshot({ jobs: undefined, blueprints, employees: [{ ...snapshot().employees![0]!, status: 'active' }] });
      const node = buildScene(source, focus).nodes.find(n => n.kind === 'employee')!;
      expect(readDeskStatus(node.metadata)?.workState).toBe('unknown');
    }
  });

  it.each([['null', null], ['object', {}], ['string', 'partial snapshot']])('safely projects a malformed %s inventory through placed, unplaced and universe scenes', (_kind, jobs) => {
    for (const blueprints of [snapshot().blueprints, []]) {
      const source = snapshot({ jobs: jobs as never, blueprints, employees: [{ ...snapshot().employees![0]!, status: 'active' }] });
      const node = buildScene(source, focus).nodes.find(n => n.kind === 'employee')!;
      expect(readDeskStatus(node.metadata)?.workState).toBe('unknown');
      const universe = buildUniverse(source, focus);
      const desk = universe.nodes.find(n => n.kind === 'employee')!;
      expect(readDeskStatus(desk.metadata)?.workState).toBe('unknown');
      expect(source.jobs).toBe(jobs);
    }
  });

  it('allows only local, eligible non-Donna desk affordances and hides them on member projections', () => {
    for (const status of ['active', 'paused']) {
      const node = buildScene(snapshot({ employees: [{ ...snapshot().employees![0]!, status }] }), focus).nodes.find(n => n.kind === 'employee')!;
      const power = actionsForNode(node).filter(a => a.action.endsWith('-desk'));
      expect(power.map(a => a.action)).toEqual([status === 'active' ? 'pause-desk' : 'resume-desk']);
      expect(power[0]!.context.employeeId).toBe('e1');
      expect(actionsForNode({ ...node, metadata: { ...node.metadata, homeCompanyId: 'foreign' } }).some(a => a.action.endsWith('-desk'))).toBe(false);
      expect(actionsForNode({ ...node, employeeId: 'donna' }).some(a => a.action.endsWith('-desk'))).toBe(false);
    }
    const member = buildScene(snapshot({ access: { mode: 'member', role: 'viewer', restricted: true } }), focus);
    expect(actionsForNode(member.nodes.find(n => n.kind === 'employee')!).some(a => a.action.endsWith('-desk'))).toBe(false);
    const restricted = member.nodes.find(n => n.kind === 'restricted')!;
    expect(actionsForNode(restricted)).toEqual([]); expect(readDeskStatus(restricted.metadata)).toBeNull();
  });

  it('keeps source-review evidence and runtime observation on the actual scoped employee', () => {
    const source = snapshot({ employees: [{ ...snapshot().employees![0]!, status: 'active' }], jobs: [job('running')],
      sourceReviews: [report('needs-review')], deskRuntime: runtime() });
    const node = buildScene(source, focus).nodes.find(n => n.kind === 'employee')!;
    const state = readDeskStatus(node.metadata)!;
    expect(state.review).toBe('required'); expect(state.live).toBe(true); expect(state.workState).toBe('review');
    expect(describeNode(node)).toContain('also reports an active job');
  });

  it('projects exact scope pauses without inventing a parent-department pause cascade', () => {
    const source = snapshot({ employees: [{ ...snapshot().employees![0]!, status: 'active' }], jobs: [], departments: [
      { ...snapshot().departments![0]!, parentDepartmentId: 'parent' },
      { id: 'parent', companyId: 'co', officeId: 'office', name: 'Parent', status: 'paused' },
    ] });
    const state = (s: FreeflowSnapshot) => readDeskStatus(buildScene(s, focus).nodes.find(n => n.kind === 'employee')!.metadata)!;
    expect(state(source).workState).toBe('ready');
    expect(state({ ...source, departments: source.departments!.map(d => d.id === 'dept' ? { ...d, status: 'paused' } : d) }).workLabel).toBe('Scope paused');
    expect(state({ ...source, companies: [{ ...source.companies![0]!, status: 'paused' }] }).availability).toBe('on');
    expect(state({ ...source, companies: [{ ...source.companies![0]!, status: 'paused' }] }).workState).toBe('blocked');
  });

  it('does not turn visual placement in a paused office into a company-wide employee assignment', () => {
    const source = snapshot({
      employees: [{ ...snapshot().employees![0]!, officeId: null, departmentId: null, kind: 'assistant', status: 'active' }],
      offices: [{ ...snapshot().offices![0]!, status: 'paused' }, { id: 'other-office', companyId: 'co', name: 'Other office', status: 'active' }],
      departments: [{ ...snapshot().departments![0]!, status: 'paused' }],
      jobs: [{ ...job('running'), officeId: 'other-office' }], deskRuntime: runtime(),
    });
    for (const scene of [buildScene(source, focus), buildUniverse(source, focus)]) {
      const node = scene.nodes.find(n => n.kind === 'employee' && n.employeeId === 'e1')!;
      expect(node.officeId).toBe('office'); // Placement remains a visible navigation location.
      expect(readDeskStatus(node.metadata)?.workLabel).toBe('Working');
      expect(readDeskStatus(node.metadata)?.availability).toBe('on');
    }
    const pausedCompany = { ...source, companies: [{ ...source.companies![0]!, status: 'paused' }] };
    const node = buildScene(pausedCompany, focus).nodes.find(n => n.kind === 'employee')!;
    expect(readDeskStatus(node.metadata)?.workLabel).toBe('Scope paused');
  });

  it('keeps a contracted desk pause bound to its recipient scope instead of its home assignment', () => {
    const source = snapshot({
      companies: [...snapshot().companies!, { id: 'provider', name: 'Provider', status: 'active' }],
      offices: [{ ...snapshot().offices![0]!, status: 'paused' }, { id: 'provider-office', companyId: 'provider', name: 'Provider office', status: 'active' }],
      departments: [...snapshot().departments!, { id: 'provider-dept', companyId: 'provider', officeId: 'provider-office', name: 'Provider department', status: 'active' }],
      employees: [{ ...snapshot().employees![0]!, companyId: 'provider', officeId: 'provider-office', departmentId: 'provider-dept', status: 'active' }],
      jobs: [{ ...job('queued'), serviceContractId: 'contract' }],
      portfolio: {
        services: [{ id: 'service', key: 'specialist', name: 'Specialist service', companyId: 'provider', officeId: 'provider-office', departmentId: 'provider-dept', employeeIds: ['e1'], status: 'active' }],
        contracts: [{ id: 'contract', serviceId: 'service', recipientCompanyId: 'co', recipientOfficeId: 'office', recipientDepartmentId: 'dept', employeeIds: ['e1'], allowedTools: [], status: 'active' }],
      },
    });
    const node = buildScene(source, focus).nodes.find(n => n.kind === 'reference' && n.contractId === 'contract')!;
    expect(readDeskStatus(node.metadata)?.availability).toBe('on');
    expect(readDeskStatus(node.metadata)?.workLabel).toBe('Scope paused');
    expect(actionsForNode(node).some(a => a.action.endsWith('-desk'))).toBe(false);
  });
});

let dom: FreeflowDom | undefined;
let cleanup: (() => void) | undefined;
afterEach(() => { cleanup?.(); cleanup = undefined; dom?.restore(); dom = undefined; });

it('renders power, review and accessible evidence at rich and simple LOD without a new executable control', () => {
  dom = installDom(); const host = document.createElement('div'); document.body.append(host);
  const renderer = mountScene(host); cleanup = () => renderer.destroy();
  dom.setGeometry(renderer.elements.root, { width: 1200, height: 800, left: 0, top: 0 }); dom.fireResize();
  const scene = buildScene(snapshot(), focus); renderer.update(scene);
  const target = scene.nodes.find(n => n.kind === 'employee')!;
  for (const zoom of [1, .08]) {
    renderer.setCamera({ ...DEFAULT_CAMERA, x: target.rect.x + target.rect.width / 2, y: target.rect.y + target.rect.height / 2, zoom });
    const desk = host.querySelector('[data-node-id="employee:co:e1"]') as HTMLElement;
    expect(desk).toBeTruthy(); expect(desk.dataset.deskAvailability).toBe('off'); expect(desk.dataset.deskReview).toBe('required');
    expect(desk.querySelector('.ff-desk-power')?.textContent).toBe('Off');
    expect(desk.querySelector('.ff-desk-review-badge')?.textContent).toBe('! 1');
    expect(desk.getAttribute('aria-label')).toContain('need review');
    expect(desk.querySelectorAll('button,input')).toHaveLength(0);
    if (zoom === 1) expect(desk.querySelector('.ff-desk-monitor-svg')).toBeTruthy();
    else expect(desk.dataset.lod).toBe('simple');
  }
});
