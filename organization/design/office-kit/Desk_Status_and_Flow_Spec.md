# Donna office: desk states, actions and short workflows

Design handoff · December 15, 2026

Source inspected: `occult-kranti/engineering-intelligence-atlas`, commit `d75cfae4b53b6acd6f043747aaf8750f84d23ef2`, restored at `/workspace/scratch/f47bd9596519/daftar-security-lab-20261215`.

This document specifies the next interface increment. **Existing** means a corresponding source handler or helper was inspected; it does not mean the installed product or live connection was tested. **New interface** means a proposed visual control over an existing operation. **New integration** means additional implementation is required. The generated screen images are concepts with sample data.

## 1. Product model

The top-down office remains the primary workspace. A conference-table chair represents a company. A room represents a department or shared office space. A desk represents an employee assignment. A monitor is a readable status indicator and entry point into that assignment's work. Whiteboards retain their links to owners, goals, jobs and roadmap outcomes.

Show the current company, office and department in one persistent scope breadcrumb. Selecting a room or desk opens the inspector in one click. The inspector carries the selected identity and never starts work merely because an object was selected. Keep Donna's movable conversation and the existing canvas panels reachable from the same workspace.

Use a true top view, with pitch and yaw zero, as the proposed default. The existing `Top view` camera operation already provides this; portfolio fitting currently starts tilted and needs a bounded change. Retain saved positions, pan/zoom, fit, keyboard navigation and the searchable list alternative.

## 2. What turning a desk on or off means

The monitor's power action controls **assignment availability**. Label it `Pause desk` or `Resume desk`; explanatory text can say `Desk off` or `Desk on`. Do not call it `Shut down GPU`, `Power off computer` or `Stop Vast instance`.

| Control | Actual operation and effect | Interface treatment |
|---|---|---|
| Pause desk | Existing `pause_employee`. Sets the employee to `paused`; its queued, waiting-budget and running jobs become paused. Artifacts and already-sent usage remain accountable. | New monitor/inspector shortcut. Show affected jobs when pausing busy work. Keep review badges and history visible. |
| Resume desk | Existing `resume_employee`. Makes the assignment active. It does **not** automatically resume its already-paused jobs. | New shortcut; show `Desk available. Review paused jobs to continue.` |
| Pause job | Existing `pause_job`. Pauses that job's recorded dispatch state. | Keep separate from desk availability; do not promise that a provider request already sent was physically stopped. |
| Resume job | Existing `resume_job`, only for an eligible paused attempt that has not already started. | For a dispatched attempt, show the native review-required result and offer inspection; a deliberate new authorized job is a separate action. |
| Cancel job | Existing `cancel_job`. Preserves history and usage. | Distinct from pausing a desk and from revoking a chat session. |
| Dispatcher on/off | Existing `setOfficeWorker({enabled})`; the canvas crew toggle delegates to the same handler. Off stops new dispatch. | Global runtime control, explicitly labeled `Enable dispatch` / `Stop new dispatch`. It is not a per-desk power button. |
| End assignment | Existing `fire_employee`, with terminal-state and assistant restrictions. | Keep in management, away from the power icon. History remains available; do not imply Resume works after this action. |
| Host/GPU power | No per-desk OS power or Vast lifecycle operation is implemented in this source. The inventory helper is read-only. | No implicit lifecycle call. Host power, rental, restart, deletion or reconfiguration is outside this concept's power switch. |

Donna's existing people card keeps her permanently available and does not offer the ordinary pause/fire controls. Preserve that product behavior when adding shortcuts; do not assume every rendered person has identical actions. Contracted/shared employees retain their home identity and require the appropriate native authority.

## 3. Desk status contract

Do not collapse these independent facts into one boolean:

| Fact | Source | Meaning |
|---|---|---|
| Assignment | Employee `active`, `paused` or `fired` | Whether the saved assignment is available for eligible work. |
| Dispatcher | Current worker status | Whether the attached runtime may admit new work. |
| Connection and freshness | Successful response receipt and current adapter status | Whether this view can describe the runtime now. A saved snapshot alone is not live telemetry. |
| Job state | Scoped job records, leases and observed worker active-job IDs | Queued, working, paused, waiting-budget, failed, complete or unknown. |
| Review | `needs-review` jobs, source-review findings and pending/uncertain command receipts | Work that needs inspection. Pausing the desk must not erase this. |
| Resource context | Observed model inventory and separate local/Vast inventory | Which resources were reported, when and by which runtime; not permission to provision them. |

### Visual channels

1. **Monitor body and power glyph:** on/available versus off/paused; archived assignments remain subdued.
2. **Status chip below the desk name:** primary work state in text plus an icon.
3. **Persistent review badge on the monitor corner:** amber `!` and a count; remains visible with a dark/off monitor.
4. **Connection indicator in the inspector/header:** connected, stale, unavailable or unknown, with the last successful observation time.

Use these proposed states consistently across floorplan, list and inspector:

| State | Appearance | Evidence and action |
|---|---|---|
| Working | Restrained sage-green monitor edge; `Working` plus an activity icon | Requires a fresh worker report that identifies this desk's active job. A merely saved `running` record is labeled `Recorded running`. Open the job. |
| Ready | Quiet neutral/sage screen; `Ready` | Active assignment, usable current scope; does not claim a model is loaded or dispatch enabled. Assign work or inspect resources. |
| Queued | Muted blue-gray queue icon; `Queued` | Actual queued record. Explain whether dispatch, authorization, dependency or budget is holding it. |
| Off / paused | Dark monitor, visible power glyph; `Paused` | Confirmed paused assignment. Read history, review work or resume the assignment. |
| Needs review | Amber corner badge and `Needs review` chip | Keep visible until the underlying review/receipt is resolved through the appropriate existing or newly implemented review action. Opening the item is not resolution. |
| Blocked / waiting budget | Amber outline; exact reason in text | Preserve the job. Show the blocker and budget source; do not label reserved amounts as actual spend. |
| Failed | Restrained coral error icon and `Failed` | Actual failure. Inspect the artifact/error and prepare a deliberate retry if appropriate. |
| Complete | Small check badge; `Complete` | Completed record with its evidence. Completion does not mean reviewed, merged, published or deployed. |
| Stale / unavailable | Dashed or hatched neutral treatment | Do not infer off, idle, failure or zero utilization. Refresh/connection action remains visible. |
| Restricted | Muted silhouette and lock | Use only the permitted server projection; no private names, job counts, hover text or hidden DOM details. |

### Priority and mixed states

Access restrictions determine what may be shown first. An outstanding review/uncertain-delivery badge then stays visible regardless of power or connection. The primary chip prioritizes **Needs review → Failed → Blocked → Paused → confirmed Working → Queued → Complete → Ready**. Missing freshness changes a work claim to `Last recorded …`; it must not silently produce `Ready`.

Power appearance remains independent of that chip: a paused desk with an unreviewed artifact has a dark monitor **and** an amber review badge. A disconnected runtime with a previously running job shows `Connection unavailable · last recorded running`, not a reassuring idle state. A request in progress uses `Updating…` until acknowledged; no optimistic permanent on/off change. If a command result is uncertain, retain its original intent ID and show inspection before retry.

## 4. Primary action map

Proposed navigation names are labels, not claims that new endpoints exist. Reuse the listed handlers and exact native boundaries; do not add a second job, skill or permission database.

| Entry / proposed button | Existing source route or operation | Implementation status and boundary |
|---|---|---|
| Company chair → Open office | `ffNavigate` / `ffTransitionScope`; `scope` and `company-directory` panels | Existing. Preserve scope confirmation and latest-request protection. |
| Department room → Inspect | `freeflow/inspector.ts` and `ffAction` | Existing object inspector; new compact department layout. |
| Desk → Ask / Linked jobs / Assign job / Ownership / Manage | `actionsForNode` supplies `chat`, `jobs`, `new-job`, `ownership`, `manage`; `ffActionConfirmed` routes them | Existing. Make these the persistent primary desk actions. |
| Desk power → Pause / Resume | `renderOfficeEmployees` → `pause_employee` / `resume_employee` | Existing employee actions; new desk shortcut and affected-work presentation. |
| Desk → Assign job | `office-queue-form` → `officeQueueDraft` → `enqueue_job` | Existing scoped queue form. New condensed packet summary may wrap it. Model, prices, budget and authorization requirements remain. |
| Job → Pause / Resume / Cancel | `renderOfficeJobs` → corresponding native command | Existing eligibility rules remain authoritative. A dispatched attempt cannot be retried by toggling Resume. |
| Job → Approve job | `approve_job` for an unauthorized, unstarted provider job in the supported state | Existing **pre-execution authorization**, not a generic artifact-approval action. Do not relabel it `Accept result`. |
| Review badge → Review queue | Current evidence lives in Jobs, Source review, receipts and Decision room | New aggregated navigation/index. Preserve links to the original job, source report or receipt. |
| Review → Record result review | Decision panels have `record_panel_decision`; jobs have no generic result-review button in the inspected renderer | A generic artifact-review flow needs a new revision-safe record/action. Do not wire it to `approve_job` or invent a completed review. |
| Skills & documents | `library` → `mountResourceLibrary`; Search, Category, Skill, Pins, Open source, Draft with Donna | Existing reference browser. `Draft with Donna` adds context; it does not send or execute. |
| Task → Select skills / Why selected | `scripts/skill-registry.mjs`; bounded choices, content hashes, reasons, references | Helper exists. Department/desk inline selection inspector and bridge are new integration work. Registry capability labels are not grants. |
| Skill → Propose improvement | `proposeSkillAdaptation` / `--proposal` in the registry | Helper exists. New UI prepares a needs-review proposal; no automatic application to active jobs. |
| Job → Source / Prepare branch | `tools/donna-job-worktree.mjs` | Helper exists; UI bridge is new. Exact clean base, matching fetch/push repository, new destination and immutable job metadata remain required. |
| Repository → Branches / Compare / Publish | `initGitHubTools`, `githubOperation('branches'/'compare'/'publish_changes')` | Existing owner surface. Publishing validates expected branch head and reviewed bounded text changeset; scoped chat does not gain this operation. |
| Chat control | Settings → `mountControlSessions` | Existing. Client, company/department, repository, runtime context, expiry, capabilities and budget. A new toolbar shortcut can reveal this same section. |
| Copy connection / Refresh sessions | `copyControlSessionConnection`, `controlSessionSnapshot` | Existing. A copied configuration is prepared, not connected. Require actual client status evidence. |
| Chat command receipt | `control_status`, optional command ID | Existing scoped MCP operation; journal-only receipt lookup does not provide a fresh native state hash for a mutation. |
| Models & GPU | `models` → `system-view`; hardware, reviewed catalog, Ollama and `mountModelPool` | Existing. Distinguish loaded in memory, stored on disk, assignment and running work. |
| Runtime → Local/Vast inventory | `tools/runtime-inventory.mjs local` or `vastai` | Read-only helper exists. New dashboard bridge/target inventory view required. Runtime labels in a session are not selectors that connect/provision a machine. |
| Model → Assign installed model | `modelPoolSelect` | Existing. Separate from `modelPoolRequest` (`Download or reuse`) and `modelPoolCancel`. Do not hide a download behind an assignment button. |
| VS Code → Pair | Settings `editor-pair` → `copyEditorPairing` | Existing private-desktop operation. Owner editor pairing is distinct from scoped MCP credentials. |
| Session → Save handoff / Revoke / Close | `checkpointControlSession`, `revokeControlSession`; close requires a checkpoint | Existing. Owner can save a final handoff after revocation; a closed session is sealed. Revocation does not prove existing jobs stopped. |
| Handoff → Export to job checkout | `tools/donna-session.mjs export` → `tools/session-handoff.mjs` | Helper exists; UI export is new integration work. Immutable JSON/Markdown, review before Git publication; no automatic push. |
| Update status | Source pin, branch and current-checkout comparison; separate release gates | Existing evidence, proposed consolidated display. Show source prepared/pushed, tests, package acceptance and deployed version separately. |

## 5. Three-to-five-action working flows

Counts below are **in-product navigation/action activations**, from the stated starting point. Text entry and inspection take time; they are not magically completed by a click. A prepared runtime, existing credentials and valid permissions are prerequisites where stated. Initial account/tunnel setup and external VS Code steps have separate costs. Basic selection stays one click, and an uncomplicated two-action operation is not padded to reach three.

| Goal / starting point | Target action sequence | Count | Readiness |
|---|---|---:|---|
| Select a company and department from overview | Company chair → department room → desk | 3 | Existing navigation; desk selection should show inspector, not execute. Selecting only a room is two. |
| Pause a busy desk | Desk → Pause desk → Apply after viewing affected jobs | 3 | Existing native operation; new shortcut/impact summary. Idle resume may remain Desk → Resume, two actions. |
| Assign a prepared job from visible department | Desk → Assign job → Review task packet → Queue job | 4 | Existing queue action; new inline review layout. Queueing is not dispatch confirmation. |
| Review an output from overview | Review badge → job → evidence → Record review | 4 | New aggregate entry and generic review record required. Existing source-review and decision-panel operations keep their own meaning. |
| Read a document and use it in a prompt | Reference room → resource → Draft with Donna → Send reviewed draft | 4 | Existing. Search/filter entry may add one activation. Opening a source directly is three. |
| Inspect why skills were chosen | Desk → job → Skills & references → selected skill | 4 | Proposed inspector over the existing registry helper. Reading a skill does not execute its scripts. |
| Prepare a job branch | Job → Source → Prepare worktree → Review preparation receipt | 4 | Helper exists; new owner bridge/UI. Review and commit metadata before an execution grant; this flow does not publish. |
| Start a read/handoff chat session | Chat control → Start session → Create scoped session → Copy connection | 4 | Existing form with a proposed direct entry shortcut. Client setup and a successful `control_status` are separate connection steps. |
| Start an execution-capable chat session | Chat control → Start session → Enable enqueue/cancel → Create scoped session → Copy connection | 5 | Existing controls; valid clean pins and positive budget remain required. Does not enable workers, approve jobs or provision compute. |
| Inspect a configured local/Vast target | Runtime control → target → Refresh inventory | 3 | New inventory UI over read-only helper. Never powers the target on or off. |
| Assign an already-installed model | Desk → Models → installed model → Assign | 4 | Existing selection operation with proposed desk shortcut; active employee and enabled pool required. Download is a separate visible action. |
| Save and end a session | Chat control → session → Save handoff → Close after handoff | 4 | Existing. Fill the bounded summary/evidence fields before saving. Existing in-flight jobs need separate inspection. |
| Resume in another chat | Chat control → previous session → handoff → Start newly reviewed session → Copy connection | 5 | Revalidate current version, remaining budget and uncertain receipts; external client pairing/status verification is additional. |
| Compare and publish a prepared text changeset | Repository → current branch → Compare → Review changeset → Publish | 5 | Existing owner operations, proposed grouped layout. Native permissions, review policy and expected-head checks remain. This is not a universal arbitrary-file Git push UI. |

Where a task exceeds five actions because setup is missing, show a named setup state and a short return path. Do not conceal provider pricing, changed source, missing permission or external authentication to satisfy a click count.

## 6. Keep every existing feature reachable

The new floorplan is a navigation and presentation layer. Retain the existing canvas launcher and panel IDs as stable destinations. Add shortcuts rather than removing operations:

| Existing panel family | Features retained |
|---|---|
| `donna`, `crew`, `brain`, `goals`, `policy` | Conversation and drafts; assistants and scoped actions; graph/company memory; goals/history; budget and autonomy. |
| `scope`, `company-directory`, `workspace-blueprint`, `workspace-softboard`, `object-inspector` | Company/department selection, searchable directory, room placement, employees, ownership, accessible inspection. |
| `workspace-timeline`, `workspace-whiteboard`, `workspace-decisions`, `portfolio` | Roadmaps, boards, panels/decisions, CEO organization, contracts and authority. |
| `office-overview`, `office-people`, `office-queue`, `office-memory`, `office-ledger` | Company management; hiring/lifecycle; jobs/schedules/dispatch; knowledge/transfers/cache; event history and observer. |
| `overview`, `projects`, `team`, `roadmap`, `usage`, `library`, `models`, `settings` | Existing general surfaces, local projects, team, usage, references, models/hardware/venvs/downloads, keys/connections/GitHub/VS Code/control sessions. |
| `source-review`, `hardware-studio`, `game-studio` | Source evidence review and the existing hardware/game workbenches. |
| Website-only `connections`, `access`, `applications`, `visit`, `join` | Device connections, people/access, app integrations, visitors and invitation review. These are conditional website portals, not capabilities to fabricate in a desktop-only build. |

For implementation, maintain an action registry mapping every displayed control to: stable action ID, source panel, exact selected identity, read/mutate classification, existing handler or explicitly pending integration, required permission, disabled reason, pending/success/error wording and return-focus target. A control is not complete merely because it appears in a generated image.

## 7. Accessibility, isolation and acceptance

Every desk must be reachable through the list navigator and keyboard. Use visible focus, Enter/Space for selection, and a labeled explicit button for pausing/resuming. A power glyph must have an accessible name such as `Pause desk: API engineer`; a screen reader description should include assignment, recorded work, review count and freshness. Color and light intensity are supplementary.

Keep restricted rooms out of unauthorized detail projections, not merely behind a CSS blur. Visitors can inspect permitted information and see a plain disabled reason for unavailable actions. Company selection cannot transfer private drafts or authority to another company. Contracted staff need explicit contract context; a shared visual chair is not a grant.

Keep the shared conversation/composer rather than duplicating it in each room. Preserve existing draft protections, session-switch draft clearing, safe text rendering, busy deduplication and stale-response rejection. Restore focus after closing a popup. Avoid flashing/pulsing desks; any subtle activity animation stops with reduced motion, hidden pages and inactive surfaces.

Before calling the redesigned flow implemented, exercise these specific cases: paused desk plus unresolved review; active desk with dispatcher off; stale snapshot showing a formerly running job; changed Git source during an active session; expired/revoked session with owner handoff access; contract staff in another company; pending/uncertain command retry; inaccessible room without leaked metadata; native command rejection after a visual power click; 1280×720 and 1440×900 keyboard/list operation. Preserve the current bounded scene/list rendering and disposal behavior. This document itself does not execute those checks.

## Source anchors inspected

- `desktop-shell/src/renderer/chrome.ts`: `ffTransitionScope`, `ffAction`, `ffActionConfirmed`, `renderOfficeEmployees`, `renderOfficeJobs`, `officeQueueDraft`, `renderWorker`, `initGitHubTools`, `initEndlessWorkspace`, `initReferenceRoom`.
- `desktop-shell/src/renderer/freeflow/inspector.ts`: `actionsForNode`, `overviewActions`, restricted-node rendering.
- `desktop-shell/src/renderer/freeflow/studio.ts`, `controls.ts`, `scene.ts`, `a11y-list.ts`: camera, spatial selection, bounded presentation and list navigation.
- `desktop-shell/src/renderer/control-sessions/panel.ts`: actual session controls, private connection copy, receipts, handoff and lifecycle states.
- `desktop-shell/src/renderer/resource-library/panel.ts`, `model-pool.ts`, `office-signals.ts`, `studio-tokens.css`: reference actions, model controls, signal semantics and current theme.
- `native-core/src/office.rs`: employee/job lifecycle, usage preservation and resume restrictions.
- `tools/runtime-inventory.mjs`, `donna-job-worktree.mjs`, `donna-session.mjs`, `session-handoff.mjs`; `scripts/skill-registry.mjs`: existing helpers and their limits.
- `organization/Donna-Chat-Control-and-Operations.md`, `organization/Donna-Skills-and-Department-Workflow.md`: scoped-client, target, source and handoff contracts.

## Follow-up implementation in this session

The working source now includes `freeflow/desk-status.ts` and its scene/model/inspector integration. Assignment availability, work state and source-review evidence are independent; Off does not erase a required-review badge. Actual worker response time qualifies a `Working` claim, while an unconfirmed saved running record says `Recorded work`. Exact company/office/department pauses produce `Scope paused` without changing an active assignment to Off or inventing an ancestor-department pause cascade. Local employees use their actual assignment scope: placing a company-wide employee's desk in a paused office does not narrow that assignment. Contract reference desks retain their explicit recipient scope.

The renderer supplies compact text, a vector monitor, stable semantic data attributes and complete accessible/inspector descriptions. Both rich and simple detail modes retain the review marker. Locally owned, eligible employees receive `pause-desk` / `resume-desk` inspector actions; member projections, references and the permanent Donna identity do not acquire those controls. The host/native authority checks still govern every operation.

The 32 focused desk regressions pass, including absent and malformed inventories (null, object and string), foreign scope, source-review deduplication, stale observations, paused work, exact assignment/recipient scope pause, member restrictions and simple-detail rendering. Malformed inventories remain unknown through placed desks, unplaced desks and the universe compositor. Company-wide employees retain their assignment scope despite visual placement in a paused office. The existing model/member/universe/tabletop checks and 13 mounted studio cases also passed during integration. These source checks are not installed-device, visual-browser or live GPU acceptance. The remaining new integrations in the action map remain design work unless separately documented as completed.
