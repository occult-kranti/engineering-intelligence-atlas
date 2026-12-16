/** Pure desk presentation. Assignment availability is never OS/GPU power.
 * Reads only scoped records; it creates no commands, timers, grants or jobs.
 */
export type DeskAvailability = 'on' | 'off' | 'ended' | 'unknown';
export type DeskWorkState = 'working' | 'ready' | 'review' | 'blocked' | 'failed' | 'paused' | 'queued' | 'complete' | 'unknown';
export type DeskReviewState = 'required' | 'clear' | 'unknown';

export interface DeskJob {
  readonly id: string;
  readonly companyId: string;
  readonly employeeId: string;
  readonly status: string;
}
export interface DeskSourceReview {
  readonly companyId?: string | null;
  readonly jobId: string;
  readonly handoff: { readonly state: string };
}
export interface DeskRuntimeObservation {
  /** Receipt of a successful worker-status response, not a job timestamp. */
  readonly receivedAt: string;
  readonly now: string;
  readonly enabled: boolean;
  readonly activeJobIds: readonly string[];
}
export interface DeskStatus {
  readonly availability: DeskAvailability;
  readonly availabilityLabel: string;
  readonly workState: DeskWorkState;
  readonly workLabel: string;
  readonly workDetail: string;
  readonly review: DeskReviewState;
  readonly reviewCount: number;
  readonly reviewLabel: string;
  readonly live: boolean;
  readonly connection: 'current' | 'stale' | 'unknown';
}
export interface DeskStatusInput {
  readonly companyId: string;
  readonly employeeId: string;
  readonly assignment: string;
  /** Only the exact execution company/office/department, never inferred ancestry. */
  readonly scopePaused?: boolean;
  readonly jobs?: readonly DeskJob[];
  readonly sourceReviews?: readonly DeskSourceReview[];
  readonly runtime?: DeskRuntimeObservation;
}

const JOB_STATES = new Set(['queued', 'waiting-budget', 'running', 'paused', 'cancelled', 'completed', 'failed', 'budget-exhausted', 'needs-review']);
const AVAILABILITY = new Set<DeskAvailability>(['on', 'off', 'ended', 'unknown']);
const WORK = new Set<DeskWorkState>(['working', 'ready', 'review', 'blocked', 'failed', 'paused', 'queued', 'complete', 'unknown']);
const REVIEW = new Set<DeskReviewState>(['required', 'clear', 'unknown']);
export const DESK_RUNTIME_FRESH_MS = 300_000;

/** No job text, artifact paths, provider keys or unrelated-company records escape. */
export function deriveDeskStatus(input: DeskStatusInput): DeskStatus {
  const availability: DeskAvailability = input.assignment === 'active' ? 'on' : input.assignment === 'paused' ? 'off' : input.assignment === 'fired' ? 'ended' : 'unknown';
  const availabilityLabel = availability === 'on' ? 'On · assignment available' : availability === 'off' ? 'Off · assignment paused' : availability === 'ended' ? 'Assignment ended' : 'Assignment unavailable';
  // Host snapshots can be absent or malformed while being read. Only an array
  // establishes an inventory; null and non-arrays must never imply zero work.
  const jobs = Array.isArray(input.jobs) ? input.jobs : undefined;
  const own = (jobs ?? []).filter(job => job.companyId === input.companyId && job.employeeId === input.employeeId);
  const ids = new Set<string>(), states = new Set<string>(), reviewIds = new Set<string>();
  let invalid = jobs === undefined;
  for (const job of own) {
    if (!job.id || ids.has(job.id) || !JOB_STATES.has(job.status)) invalid = true;
    if (job.id) ids.add(job.id);
    states.add(job.status);
    if (job.status === 'needs-review' && job.id) reviewIds.add(job.id);
  }
  const sourceChecked = new Set<string>();
  for (const report of input.sourceReviews ?? []) {
    // An omitted company is accepted only for an existing, scoped job ID.
    if ((report.companyId && report.companyId !== input.companyId) || !ids.has(report.jobId)) continue;
    if (report.handoff?.state === 'needs-review') reviewIds.add(report.jobId);
    else if (report.handoff?.state === 'not-needed') sourceChecked.add(report.jobId);
  }
  const review: DeskReviewState = reviewIds.size ? 'required'
    : !invalid && ids.size > 0 && [...ids].every(id => sourceChecked.has(id)) ? 'clear' : 'unknown';
  const reviewLabel = review === 'required' ? `${reviewIds.size} job${reviewIds.size === 1 ? '' : 's'} need review; pausing the desk preserves this evidence.`
    : review === 'clear' ? 'Supplied source checks have no review flags. Output acceptance is separate.'
    : 'Review evidence is incomplete or unavailable. Completed work is not automatically approved.';

  const runtime = input.runtime;
  const received = runtime ? Date.parse(runtime.receivedAt) : NaN;
  const now = runtime ? Date.parse(runtime.now) : NaN;
  const age = now - received;
  const validRuntime = !!runtime && typeof runtime.enabled === 'boolean' && Array.isArray(runtime.activeJobIds)
    && runtime.activeJobIds.length <= 64 && runtime.activeJobIds.every(id => typeof id === 'string' && id.length > 0 && id.length <= 100);
  const fresh = validRuntime && Number.isFinite(age) && age >= 0 && age <= DESK_RUNTIME_FRESH_MS;
  const connection: DeskStatus['connection'] = fresh ? 'current' : validRuntime && Number.isFinite(age) ? 'stale' : 'unknown';
  const activeIds = new Set(fresh ? runtime!.activeJobIds : []);
  const live = !invalid && availability === 'on' && own.some(job => job.status === 'running' && activeIds.has(job.id));
  let workState: DeskWorkState, workLabel: string, workDetail: string;
  if (review === 'required') {
    workState = 'review'; workLabel = 'Needs review'; workDetail = reviewLabel;
  } else if (states.has('failed')) {
    workState = 'failed'; workLabel = 'Failed'; workDetail = 'A failed job is recorded. Inspect its evidence before a deliberate new attempt.';
  } else if (states.has('waiting-budget') || states.has('budget-exhausted')) {
    workState = 'blocked'; workLabel = 'Budget hold'; workDetail = states.has('budget-exhausted') ? 'A recorded job exhausted its budget; inspect usage before authorizing more work.' : 'A job is waiting for budget admission; the saved work is retained.';
  } else if (availability === 'off' || availability === 'ended') {
    workState = 'paused'; workLabel = availability === 'ended' ? 'Ended' : 'Paused'; workDetail = 'This assignment does not admit new work. Already-dispatched usage and review evidence remain accountable.';
  } else if (input.scopePaused === true) {
    workState = 'blocked'; workLabel = 'Scope paused'; workDetail = 'The company, office or exact department is paused. The assignment remains on; new dispatch requires its scope to be resumed.';
  } else if (invalid || availability === 'unknown') {
    workState = 'unknown'; workLabel = 'Unknown'; workDetail = 'A complete, unambiguous scoped job and assignment snapshot is unavailable.';
  } else if (states.has('running')) {
    workState = 'working'; workLabel = live ? 'Working' : 'Recorded work'; workDetail = live ? 'A fresh worker-status response identifies this assignment’s active job. This does not measure GPU utilization.' : 'A job is recorded as running. Current worker execution is not confirmed.';
  } else if (states.has('queued')) {
    workState = 'queued'; workLabel = 'Queued'; workDetail = fresh && runtime!.enabled === false ? 'Work is queued and the observed dispatcher is off.' : 'Work is queued. Authorization, resources, dependencies and dispatch remain separate checks.';
  } else if (states.has('paused')) {
    workState = 'paused'; workLabel = 'Paused work'; workDetail = 'A paused job is retained. Resuming the desk does not resume that job automatically.';
  } else if (states.has('completed')) {
    workState = 'complete'; workLabel = 'Complete'; workDetail = 'Completed work is recorded. Review, publication and deployment are separate outcomes.';
  } else {
    workState = 'ready'; workLabel = 'Ready'; workDetail = 'The assignment is available with no unfinished job in the supplied records. Model readiness and dispatch are separate.';
  }
  return Object.freeze({ availability, availabilityLabel, workState, workLabel, workDetail, review, reviewCount: reviewIds.size, reviewLabel, live, connection });
}

/** Flat metadata survives the existing scene cloning and level-of-detail paths. */
export function deskStatusMetadata(status: DeskStatus): Record<string, string | number | boolean> {
  return { deskStateVersion: 1, deskAvailability: status.availability, deskAvailabilityLabel: status.availabilityLabel,
    deskWorkState: status.workState, deskWorkLabel: status.workLabel, deskWorkDetail: status.workDetail,
    deskReview: status.review, deskReviewCount: status.reviewCount, deskReviewLabel: status.reviewLabel,
    deskLive: status.live, deskConnection: status.connection };
}

/** Unknown or incomplete projection never turns into an optimistic ready state. */
export function readDeskStatus(metadata: Record<string, unknown>): DeskStatus | null {
  if (metadata['deskStateVersion'] !== 1 || !AVAILABILITY.has(metadata['deskAvailability'] as DeskAvailability)
    || !WORK.has(metadata['deskWorkState'] as DeskWorkState) || !REVIEW.has(metadata['deskReview'] as DeskReviewState)
    || !['current', 'stale', 'unknown'].includes(String(metadata['deskConnection']))
    || typeof metadata['deskLive'] !== 'boolean' || !Number.isSafeInteger(metadata['deskReviewCount']) || Number(metadata['deskReviewCount']) < 0) return null;
  for (const key of ['deskAvailabilityLabel', 'deskWorkLabel', 'deskWorkDetail', 'deskReviewLabel']) {
    if (typeof metadata[key] !== 'string' || (metadata[key] as string).length > 500) return null;
  }
  return { availability: metadata['deskAvailability'] as DeskAvailability, availabilityLabel: metadata['deskAvailabilityLabel'] as string,
    workState: metadata['deskWorkState'] as DeskWorkState, workLabel: metadata['deskWorkLabel'] as string, workDetail: metadata['deskWorkDetail'] as string,
    review: metadata['deskReview'] as DeskReviewState, reviewCount: metadata['deskReviewCount'] as number, reviewLabel: metadata['deskReviewLabel'] as string,
    live: metadata['deskLive'] as boolean, connection: metadata['deskConnection'] as DeskStatus['connection'] };
}
