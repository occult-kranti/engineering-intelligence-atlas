# Donna Office Kit — design and implementation handoff

December 15, 2026 · professional top-view office · source-inspected working increment

## 1. What this handoff delivers

Donna’s office should be a readable working environment: companies around the portfolio table, departments within offices, specialists at desks, and one persistent conversation with the correct Donna for the selected scope. The infinite canvas carries the workspace and its movable tools. A desk’s monitor communicates assignment availability and work evidence; selecting furniture never starts a job.

The current source implements an **Office Kit with five reusable element types, seven starting templates and six links to existing tools**, together with a flatter office finish, independent desk status, and guarded Pause desk / Resume desk actions. It reuses the existing company, employee, job, authority, resource and session records. The remaining screen concepts describe how to make those controls easier to find and how to expose existing command-line helpers. [S1–S5]

Use the following status language throughout design, implementation and review:

| Label | Meaning in this document |
|---|---|
| **Implemented in source** | The current renderer, planner or handler contains the described behavior. This does not establish installed-device or live service acceptance. |
| **Draft only** | A bounded proposal is added to the existing Donna composer. It has not been sent to a model, applied to records or converted into running work. |
| **Helper available; UI proposed** | The repository has a supporting CLI/API, but the described dashboard bridge or consolidated screen still needs implementation. |
| **Proposed** | A design contract or next increment, with no claim that the operation already exists. |

The concept image is a design reference, **not a product screenshot**. This handoff reports no push, deployment, visual acceptance, native acceptance, live chat pairing or GPU acceptance. Verification evidence belongs in the separate receipt. No infrastructure lifecycle action is part of this design work.

### Companion files

| Artifact | Purpose |
|---|---|
| [Flat office concept](design/office-kit/Donna_Flat_Office_Overview.png) | Generated design reference with sample data; not a product screenshot. |
| [Element catalog](design/office-kit/Donna_Office_Kit_Catalog.json) | Five element types, seven templates, six existing-tool targets and actual bounds, extracted from the module. |
| [Office Kit implementation guide](Donna-Office-Kit.md) | Creation, receipt validation, proposals, scope and uncertainty handling. |
| [Desk state and flow specification](design/office-kit/Desk_Status_and_Flow_Spec.md) | Detailed action and evidence semantics. |
| [Declared color-pair calculations](design/office-kit/Desk_Color_Contrast_2026-12-15.json) | Relative-luminance calculations for the new desk tokens; not a visual acceptance certificate. |

The authoritative source paths are in the Source map. The saved delivery bundle additionally includes reviewable patches, a verification receipt and selected source copies.

## 2. Visual direction and screen hierarchy

### Keep the earlier professional finish

Use an orthographic, top-down plan. Warm neutral surfaces, quiet borders, restrained accent colors and existing vector furniture create the office character. The updated continuous canvas begins with zero pitch and yaw; explicit user camera choices remain available. The source removes exaggerated office/table extrusion and material textures, preserves geometry and replaces heavy shadows with shallow separation. Company chairs, room boundaries and the portfolio table remain recognizable. [S3–S4]

Use typography to establish the order of attention: current company and scope, selected person or room, work/review state, then secondary metadata. Keep names legible at useful zoom levels. A desk is intentionally compact; its inspector carries full descriptions, counts and authority details. The canvas should not try to fit a job ledger into every monitor.

The design system should retain semantic tokens for canvas, surface, line, accent, focus and desk states. Keep color supplemental to text and icons. In the current stylesheet, Ready/Queued share one family, Working/Complete another, Review its own warning color, and Blocked/Failed another. The labels remain distinct. Unconfirmed recorded work is subdued and dotted-underlined. An off monitor keeps the required-review marker visible. [S4–S5]

### Three coordinated working views

| View | Primary information | Main controls | Boundary |
|---|---|---|---|
| **Portfolio and office overview** | Company chairs, organizational relationships, room names, selected scope, visible review signals | Find company / list navigation, scope controls, Office Kit, camera Fit and Top, existing tool launcher | Overview is navigation. Grouping or a parent relationship does not grant authority. |
| **Department and desk focus** | Team placement, selected employee, independent On/Off and work state, explicit review evidence | Ask this employee, Linked jobs, Assign job, Ownership, Manage employee, eligible Pause desk / Resume desk | A desk identifies a saved employee assignment. Its monitor is not an OS or GPU switch. |
| **Operations and continuity** | Jobs, sources, skills, receipts, versions, usage and saved handoff | Existing Jobs & schedules, Research library, Source review, Models & system and Settings surfaces | A consolidated control/handoff layout is a design target; existing panels remain the actual destinations. |

Office Kit is a movable canvas panel, with **Choose → Configure → Review** stages. It opens near the current camera through the `Office Kit` toolbar button or the `office-kit` launcher entry. It should feel like a precise construction tool within the office. It must not obscure the destination or imply that a preview has already been saved. [S1–S3]

### Infinite canvas means navigable space, not unlimited mounted UI

Preserve pan/zoom, camera fit, Top view, explicit object opening, selection and a searchable list alternative. Rich scene objects remain bounded by the existing limit of 240, and visible relationship threads by 160. Large structures and distant objects require progressive detail. Office Kit’s choice lists show at most 80 options while retaining an explicit canvas selection; the panel tells the user when choices are omitted. Do not silently drop part of a company and call the result complete. [S1, S4]

Keep the existing movable Donna composer and canvas panels. Room navigation must not create competing conversations, private drafts in the wrong company, or duplicate record stores.

## 3. The reusable catalog

### Five elements and their exact saved effect

| Element / ID | Direct action available | Result and next step |
|---|---|---|
| **Company** / `company` | `create_company` with the reviewed name only, when no parent is requested | New native identity with Main office, Engineering, Research, four scoped assistants and six specialist definitions. No repository link is copied. Review people, skills and layout separately. A parent-company request is a proposal. |
| **Office** / `office` | `create_office` with `companyId` and name | New office in the selected company, with its automatic permanent assistant. Room placement remains separate. |
| **Department** / `department` | `create_department` with `officeId` and name, for a top-level department | New department and its permanent assistant. An optional parent-department relationship is prepared as a proposal. |
| **Specialist desk** / `desk` | `hire_employee` with explicit company/office, optional department, name, role and `skillPaths: []` | A new specialist definition. It has no copied skill assignments or saved desk position. Use People and Office blueprint next. |
| **Sub-Donna** / `sub-donna` | Reuse the existing company, office or department assistant | No second owner is hired. Prepare a role-configuration draft, or open the exact existing assistant in Donna & sub-Donnas. |

Direct native creation produces **default active definitions**. The kit does not call them paused, launch a model, queue a job, schedule work, grant authority, approve budget or connect an account. “Create specialist” saves the person definition; it does not mean “desk placed and worker running.” Creation and placement are separate persisted changes. [S1–S3]

### Seven starting templates

| Template ID | Visible title | Element | Template content |
|---|---|---|---|
| `standard-company` | Standard company | Company | Native company scaffold described above; default name “New company.” |
| `project-office` | Project office | Office | Fresh office and permanent assistant; layout is separate. |
| `engineering-team` | Engineering team | Department | Engineering department definition; skills reviewed through People. |
| `design-team` | Design team | Department | Design department definition for visual/product work. |
| `research-team` | Research team | Department | Research department definition for source review and research. |
| `specialist-desk` | Specialist desk | Specialist desk | Default role “Implementation specialist”; no assigned skills or work. |
| `scope-coordinator` | Scope coordinator | Sub-Donna | Requested role “Coordinate reviewed work within this scope”; reuses its assistant. |

These are starting names, roles and descriptions. They are not preinstalled model stacks, bundled permissions, cloned accounts or populated job queues. [S1]

### Six auxiliary links

| Visible catalog button | Stable target | Existing surface |
|---|---|---|
| Room & desk placement | `workspace-blueprint` | Office blueprint |
| Whiteboard | `workspace-whiteboard` | Workspace whiteboard |
| Decision table | `workspace-decisions` | Decision room |
| Knowledge note | `brain` | Donna Brain |
| People & skills | `office-people` | Employees & hiring |
| Donna & sub-Donnas | `crew` | Scoped assistant crew |

These are navigation links. Opening one does not save a whiteboard, grant a skill or create an employee. The links can remain useful in a read-only preview; the destination keeps its own permission checks. [S1–S3]

## 4. Duplication and creation boundaries

**Structural duplication is an unsent Donna draft only. It excludes saved room coordinates and skill assignments.** The native API has no atomic clone or create-paused transaction, so the kit does not silently execute a sequence of creates and describe it as one successful copy. [S1–S2]

The proposal may contain the selected company, office, department subtree or specialist; names; specialist role descriptions; in-scope parent relationships using local references such as `new-1`; and source IDs as review references. Native company seeds and permanent assistants are marked for reuse. Source IDs never become destination IDs.

It excludes child companies, saved room coordinates, skill assignments, jobs, schedules, credentials, repository/account links, authority grants, budget approvals, service contracts, private history and handoffs. The planner does not read those private operational fields. Copying structure is therefore not a backup, account clone or company recovery.

The review panel distinguishes three results:

| Review state | Available next action | What has happened |
|---|---|---|
| Ready to save a new definition | `Create company`, `Create office`, `Create department` or `Create specialist` | Only a reviewed plan exists until a native response confirms the new identity. |
| Structural proposal · not applied | `Send proposal to Donna draft` | A bounded proposal can be copied into the composer; it remains unsent and unapplied. |
| Existing assistant · configuration proposal | `Send proposal to Donna draft` or `Open Donna & sub-Donnas` | The scope owner remains the same assistant. No role update is claimed yet. |

For a direct creation, the panel rechecks the reviewed request, source/destination identity and scope. A successful receipt must identify a genuinely fresh record with the expected name, lifecycle and scope; a new scope must have its matching new assistant. It then offers a continuation tied to that confirmed identity. Switching from company A to B while a response is pending must not redirect the continuation to B. [S1–S3]

On a timeout, queued acknowledgement, failure or ambiguous response, the panel shows **Creation unconfirmed** and an inspection route. Creation and draft submission remain latched off for that panel; reopening the form does not reset that latch. No automatic retry, rollback, deletion or extra assistant is attempted. Native creation lacks an idempotency key, so presenting another “try again” as harmless would risk duplicate records.

Subsequent application of a duplication proposal requires review outside the kit: allocate fresh IDs, reuse native assistants/seeds, inspect each result, record partial outcomes and stop on uncertainty. Pause new duplicate scopes before handing them to a worker. Company creation belongs to the owner UI; scoped office/department/staff management requires its existing recorded authority. A sub-Donna’s position in the organization does not itself supply that authority. [S1, S8]

## 5. Feature, button and destination map

### Office Kit controls

| Displayed control | Stable action / target | Actual behavior |
|---|---|---|
| Office Kit | `#office-kit-open` → `office-kit` | Opens the canvas panel near the camera. |
| Company / Office / Department / Specialist desk / Sub-Donna | `choose-company`, `choose-office`, `choose-department`, `choose-desk`, `choose-sub-donna` | Selects an element and opens Configure. |
| Duplicate structure · selected name | `selected` | Starts a proposal for the exact selected eligible structure. A permanent assistant instead shows **Manage assistant** and opens `crew`. |
| Action / Starting template / Source structure | `mode`, `template`, `source` fields | Configures the request; changing them invalidates the reviewed plan. |
| Destination company / office / department; Name; Role | `company`, `office`, `department`, `name`, `role` fields | Makes scope and identity explicit. Child choices refresh when their parent changes. |
| Review | `review` | Builds and validates the plan; no mutation. |
| Review the complete Donna draft | Details disclosure | Shows the full bounded proposal as text, beyond the compact structural preview. |
| Edit / Choose another element | `edit` / `choose` | Returns to the appropriate stage and invalidates the prior review. |
| Create … | `create` | Dispatches the specific native command only when the plan supports direct creation and the owner context is writable. |
| Send proposal to Donna draft | `draft` | Calls `addToDonnaDraft`; does not send or apply the proposal. |
| Open Office blueprint | `next` → `workspace-blueprint` | Follows the confirmed office, department or specialist to its current scope. |
| Open company relationships | `next` → `portfolio` | Follows the confirmed company. |
| Open Donna & sub-Donnas | `next` → `crew` | Resolves and focuses the permanent assistant. |
| Inspect current records | `next` | After uncertainty, opens the appropriate management surface; it does not replay creation. |
| New element | `new` | Starts another configuration after confirmed creation. |

The six auxiliary buttons use `open-<target>` action keys and the targets in Section 3. [S1–S3]

### Selection and operational controls

| Visible entry / button | Handler or destination | Source status and precise meaning |
|---|---|---|
| Company / office / room selection | `ffNavigate`, `ffTransitionScope`, Object inspector | Existing scoped navigation with selected identity and scope checks. Selection is a read action. |
| Ask this employee | `chat` → `ffChatTarget` → `donna` | Opens the existing scoped composer. A foreign employee does not silently become the local employee chat target. |
| Linked jobs / Jobs | `jobs` → `office-queue` | Opens Jobs & schedules in the confirmed scope. The current handler opens the queue/filter; it should not be described as a newly implemented dedicated per-employee job-detail screen. |
| Assign job / New job | `new-job` → queue composer | Prefills the eligible employee and contract context. **Add to queue** calls `enqueue_job` after the existing form checks. |
| Pause desk / Resume desk | `pause-desk` / `resume-desk` → `pause_employee` / `resume_employee` | Local eligible assignment availability, with pending, scope and native authority guards. No host power operation. |
| Ownership | `ownership` → portfolio authority editor | Shows selected employee authority; opening it does not grant access. Board ownership routes to the board editor. |
| Manage employee / office / department / company | `manage` → People or Company management | Existing identity/lifecycle/hierarchy controls. Organizational links remain separate from grants. |
| Add office / Add department / Hire | `new-office`, `new-department`, `hire` | Existing management forms remain available alongside Office Kit. |
| Open board / Roadmap / Service contracts | `whiteboard`, `roadmap`, `services` | Existing board, timeline and portfolio contract surfaces. |
| Job Pause / Resume / Cancel | `pause_job`, `resume_job`, `cancel_job` | Existing job lifecycle; resume eligibility remains native. A started attempt cannot become a safe retry merely by toggling a desk. |
| Approve job | `approve_job` | Pre-execution authorization for an eligible unstarted provider job, not acceptance of finished output. |
| Pause dispatch / Enable dispatch | Crew toggle → existing worker setting | Controls admission of new work. In-flight provider usage can remain. |
| Search / Category / Skill / Pinned only | `library` resource browser | Existing resource filters. **Pin**, **Unpin**, **Open source** and **Draft with Donna** remain available. |
| Refresh sessions / Create scoped session | Settings → `mountControlSessions` | Reads saved sessions or creates a scoped client session with declared company/department, version, expiry and budget. |
| Copy local chat connection | `copyControlSessionConnection` | Copies a configuration referencing a private token file. Copying is not proof of connection. |
| Save session handoff / Revoke chat access / Close after handoff | `checkpointControlSession`, `revokeControlSession` | Revisioned continuity and access lifecycle. Closing requires a saved checkpoint. |
| Assign installed model | `modelPoolSelect` | Assigns an available installed model to the selected employee. |
| Download or reuse / Cancel request | `modelPoolRequest` / `modelPoolCancel` | Explicit model-pool request lifecycle; separate from assignment. |
| VS Code pairing | Settings `editor-pair` → `copyEditorPairing` | Prepares the private desktop pairing link. The external VS Code connection step remains required. |
| GitHub branch refresh / comparison / publication | `githubOperation('branches' / 'compare' / 'publish_changes')` | Owner surface for branch evidence and a reviewed bounded text changeset with an expected head. Scoped chat does not gain publishing capability. |

Sources: [S3, S5–S8].

### Proposed surfaces over existing helpers

| Proposed control | Available supporting source | Remaining work |
|---|---|---|
| Job → Skills & references → Why selected | `scripts/skill-registry.mjs` | Connect a bounded selection packet to a job inspector and display exact revisions, reasons and omissions. |
| Skill → Propose improvement | `proposeSkillAdaptation` / registry `--proposal` | UI for failure evidence, candidate patch and review status. No automatic application. |
| Job → Source → Prepare worktree | `tools/donna-job-worktree.mjs` | Owner bridge and receipt presentation; preparation remains outside the renderer’s UI loop. |
| Runtime → Local / Vast inventory → Refresh inventory | `tools/runtime-inventory.mjs` | Read-only dashboard bridge, timestamped observation and explicit target identity. Runtime context labels alone do not attach hardware. |
| Handoff → Export to job checkout | `tools/donna-session.mjs export`, `tools/session-handoff.mjs` | Owner UI for immutable export, content review and path selection. Export does not publish. |
| Unified Review queue / Record output review | Existing job/source/decision/receipt evidence | Cross-source index and a revision-safe generic result-review record. Do not substitute `approve_job`. |
| Version and update overview | Existing version pins, Git evidence and release gates | Consolidated distinction between source selected, source published, package accepted and running version. No automatic updater is introduced. |

### Keep the full tool set reachable

The launcher must retain these existing destinations while the office adds shortcuts: `donna`, `crew`, `brain`, `goals`, `policy`; `scope`, `company-directory`, `workspace-blueprint`, `workspace-softboard`, `object-inspector`; `workspace-timeline`, `workspace-whiteboard`, `workspace-decisions`, `portfolio`; `office-overview`, `office-people`, `office-queue`, `office-memory`, `office-ledger`; `overview`, `projects`, `team`, `roadmap`, `usage`, `library`, `models`, `settings`; and `source-review`, `hardware-studio`, `game-studio`, plus `office-kit`. The `cloud-browser` transport additionally exposes `connections` (Website & device connections), `access` (People & access), `applications` (Applications & integrations), `visit` (Visiting employees) and `join` (Invitation review). These portals retain their own access checks and company selectors. A decorative floorplan must not remove operational reachability. [S3]

## 6. Short, truthful working flows

Counts below are **primary navigation/action activations**, starting at the stated point. Filling fields, selecting a different scope/template, reading evidence, searching, authentication and external client setup remain real work and can add interactions. These are not total mouse-click or time estimates. Basic one- and two-action controls stay short.

| Goal and starting point | Primary sequence | Count | Result |
|---|---|---:|---|
| Create a department with its office scope already active | Office Kit → Department → Review → Create department → Open Office blueprint | 5 | Confirmed definition and navigation to placement; room coordinates still require a separate layout save. |
| Add a specialist with its office/department scope already active | Office Kit → Specialist desk → Review → Create specialist | 4 | Confirmed specialist definition after name/role entry; no skills, placed desk or job is implied. |
| Create an independent company | Office Kit → Company → Review → Create company → Open company relationships | 5 | Fresh native scaffold; account/repository association remains separate. |
| Prepare a duplicate of the selected eligible object | Office Kit → Duplicate structure · name → Review → Send proposal to Donna draft | 4 | Unsent, unapplied structural draft. No clone transaction has run. |
| Configure the selected scope’s Donna | Office Kit → Sub-Donna → Review → Send proposal to Donna draft | 4 | Unsent configuration proposal for the existing assistant. |
| Inspect the actual scope assistant | Office Kit → Sub-Donna → Review → Open Donna & sub-Donnas | 4 | Existing assistant identity opened; no second assistant or grant. |
| Assign an already prepared task from a visible desk | Select desk → Assign job → Add to queue | 3 | Job enqueue request through the existing form after fields, budget and authorization are reviewed. Queueing is not confirmed execution. |
| Read a reference and prepare a conversation | Research library → resource → Draft with Donna | 3 | Unsent context in the existing composer. Sending the reviewed draft is a separate fourth activation. |
| Prepare read/handoff chat access from Settings | Start a new chat session → Create scoped session → Copy local chat connection | 3 | Saved configuration after client/scope/expiry entry. A successful client `control_status` is still needed. Opening Settings from the office adds one. |
| Save and end an existing session from Settings | Saved session selection → Save session handoff → Close after handoff | 3 | Checkpoint saved and session sealed. Initial Settings navigation adds one; current jobs remain separately accountable. |
| Assign a model when the pool is already visible and configured | Select employee → choose installed model → Assign installed model | 3 | Model assignment only. Opening Models & system adds one; downloading uses its own control. |
| Proposed job-skill inspection | Desk → job → Skills & references → selected skill | 4 | Requires the proposed inspector integration; registry helper already exists. |
| Proposed job-worktree preparation | Job → Source → Prepare worktree → preparation receipt | 4 | Requires the proposed owner UI bridge; preparation does not commit, push or start execution. |
| Proposed local/Vast inventory inspection | Runtime control → target → Refresh inventory | 3 | Requires a read-only dashboard integration; no rental or power action. |

**Current desk availability is two actions:** select the desk, then Pause desk or Resume desk. The source does not add a third confirmation modal. An affected-work summary is a possible future improvement, not a shipped step. Selecting a room or inspecting an object should likewise remain one direct activation where already visible.

A flow that lacks credentials, reviewed source, an attached runtime or permission must name that setup state and preserve a return path. Do not hide those prerequisites to meet a five-action target. [S1–S3, S6–S8]

## 7. Desk state matrix and exact evidence rules

The desk carries independent **availability**, **work**, **review** and **worker observation**. The power glyph represents employee assignment: `active → on`, `paused → off`, `fired → ended`; an unrecognized assignment is unknown. Worker dispatch enablement and physical compute power are separate. [S5]

| Evidence combination | Availability / visible work text | Review treatment | Interpretation and next action |
|---|---|---|---|
| Active assignment; complete empty scoped jobs array | On / Ready | Unknown unless actual review evidence exists | No unfinished work in supplied records. Does not claim model readiness, authorization or dispatch enablement. |
| Active; running job; matching fresh worker active-job ID | On / Working | Independent | Current worker report identifies that job. This does not measure GPU utilization. |
| Active; saved running record; absent, stale or unrelated worker evidence | On / Recorded work | Independent | Saved execution state only. Inspect job and refresh runtime evidence. |
| Active; queued job | On / Queued | Independent | Queue admission is separate from actual execution. A fresh disabled dispatcher can be shown as the hold context. |
| Active; paused job after assignment resume | On / Paused work | Preserved | Making the assignment available does not automatically resume its jobs. |
| Paused assignment; no higher-priority finding | Off / Paused | Preserved | Saved work remains. Already dispatched provider activity may finish. |
| Fired assignment; no higher-priority finding | Ended / Ended | Preserved | Assignment ended; history remains. No Resume desk affordance. |
| Any eligible assignment; native `needs-review` job or matching source handoff `needs-review` | On, Off or Ended / Needs review | Persistent `! N` badge | Review is based on explicit job evidence. Opening the card does not resolve it. |
| Failed job without a review flag | Availability unchanged / Failed | Independent | Inspect failure evidence before a deliberate new attempt. |
| Waiting-budget or budget-exhausted job | Availability unchanged / Budget hold | Independent | Preserve work and inspect budget/usage. Reservations are not necessarily final spend. |
| Active assignment; its actual company, office or department scope paused | On / Scope paused | Review/failure/budget findings retain priority | Assignment scope prevents new dispatch. No inferred ancestor-department pause cascade. |
| Completed job | On / Complete, unless a higher-priority state applies | Never automatically approved | Completion is distinct from source review, output acceptance, merge, publication and deployment. |
| Active assignment; missing/non-array jobs inventory, duplicate own job ID or unrecognized job state | On / Unknown unless an explicit higher-priority finding applies | Incomplete evidence stays unknown | Do not convert an unread inventory into an empty Ready desk. |
| Restricted object | Only the permitted restricted projection | No hidden private detail | No names, job counts, hover contents or power actions from inaccessible records. |

The exact primary-state precedence in the helper is: explicit review → failure → budget hold → off/ended assignment → exact paused scope → invalid/unknown data → running → queued → paused job → completed → ready. This ordering does not change assignment availability. A paused desk with a failure still communicates Off plus Failed; a paused desk with review retains Off plus Needs review. [S5]

Visual placement does not redefine assignment scope. A company-wide employee can have a desk in a particular office while remaining available to work across that company. Pausing the display office must not make that employee appear scope-blocked. Locally owned desks use the actual employee assignment for scope pause; contracted reference desks use their explicit recipient scope. The visual room remains a navigation location. [S5]

Worker observation is `current`, `stale` or `unknown`. A current observation requires a valid successful-response receipt, a nonnegative age no greater than five minutes, and bounded active job IDs. A future timestamp does not establish current execution. New dispatch can be off while an already running job still appears in a fresh active-job report. The host supplies the actual worker-response receipt, not a job timestamp, and updates freshness without requiring a new job. [S3, S5]

Source review is job-scoped and deduplicated. Only reports for existing jobs in the selected employee/company scope contribute. `not-needed` for all supplied unique jobs can mean **supplied source checks have no review flags**; it does not mean output acceptance. Missing or partial source reports remain unknown. Pausing an assignment never clears those review findings.

### Rendering and accessible meaning

The renderer exposes `data-desk-availability`, `data-desk-work-state`, `data-desk-review`, `data-desk-live` and `data-desk-connection`. It uses a vector monitor, visible On/Off text, a work label and a separate review badge. Both rich and simple detail modes retain review evidence. Full identity/status descriptions remain available through accessible names and the inspector. The compact card has no embedded executable power button; Pause/Resume is an explicit inspector action. [S4–S5]

## 8. Sub-Donna ownership, skills and departmental change

### One scope, one permanent coordinator

Use the existing company, office or department assistant as that scope’s Donna. The Office Kit resolves its exact identity and fails when it is missing or ambiguous. A specialist template does not replace a scope owner. Organizational parents and cross-company service relationships remain visible without becoming implicit permission inheritance. [S1, S3, S8]

The owner controls company creation, accounts, repository association, publishing, runtime configuration and explicit authority. Recorded `team.manage` authority can support permitted scoped organizational work through the existing native path. ChatGPT/Claude scoped sessions expose their narrow session capabilities, not the owner management surface. Creating a sub-Donna proposal does not grant either kind of authority.

### Skills and documents as one discoverable, versioned reference system

Existing source provides `department-registry.json`, canonical skill bundles, the role/resource catalog and `scripts/skill-registry.mjs`. Department routing templates are task categories, not native department IDs. A task must still name the actual company and department. The selector ranks explicit requests first, then role/department fit and task terms; results include reasons, content revisions, references, constraints and explicit omissions. [S8–S9]

The proposed department/job “Skills & references” view should expose the following packet using the existing registry, rather than another skill database:

| Field | User-facing purpose |
|---|---|
| Requested outcome and actual company/department | Why this selection belongs to this work. |
| Selected skill and exact content revision | Which instructions this job will use. |
| Why selected / required references | Reviewable explanation and direct route to the instructions. |
| Runtime constraints / required capabilities | Prerequisites; these labels do not grant access. |
| Omitted count or unavailable coverage | Makes bounded selection explicit. |
| Prior revision and proposed revision | Helps reviewers assess an intentional change. |

Read winning skill instructions and relevant documents before executing them. Bundle revisions cover actual instructions, scripts, references and assets; changing those bytes changes the revision. A hash identifies selected content but does not certify malware absence, licensing or task quality.

Skill adaptation remains a reviewed change: record the observed failure, baseline skill revision, candidate patch hash, evidence and meaningful acceptance checks; prepare a `needs-review` proposal; evaluate the actual patch; accept an authorized source change; then deliberately select the new revision for future work. Historical jobs and active sessions keep their pins. The helper does not edit live skills, inspect the truth of supplied prose, grant authority or apply its own proposal. [S8–S9]

## 9. Jobs, GitHub, chat clients and session handoff

### Source and jobs

Each independent job should have an accepted outcome, exact company/department, stable job identity, owners, dependencies, inputs, artifact references, acceptance checks, selected skill revisions and budgets. The existing worktree helper can prepare `jobs/<departmentId>/<jobId>` from a clean exact base with matching effective Git fetch and push repository identities. It creates immutable job metadata for review and commit before execution access. It does not automatically commit, merge, push or alter account settings. [S8]

Departments should return reviewable changes through an integration branch rather than writing concurrently into the same worktree. The worktree separates working files and branch history; it shares Git storage/configuration and is not an OS sandbox. Source pins describe the reviewed checkout. They do not attest an ignored build product or update code already loaded in a running process.

The future version display should show four separate facts: selected source revision, reviewed/published branch revision, accepted package revision, and running runtime revision. A GitHub push receipt belongs to the publishing record, while installed-runtime acceptance belongs to the release record. Account selection must retain the intended owner/repository throughout. [S8]

### ChatGPT, Claude, VS Code and compute

Donna remains the persistent coordinator and ledger owner. ChatGPT, Claude and VS Code are clients. The existing Settings panel supports `chatgpt`, `claude`, `vscode` and `donna` client labels; company/department scope; `local`, `vastai` or `remote` runtime context; expiry; version pins; default read/handoff access; and an explicit enqueue/cancel option with a budget. [S6–S8]

The scoped MCP surface is `control_status`, `control_command`, `control_checkpoint` and `control_release`. It does not expose owner tools, arbitrary shell access, worker enablement, repository publication or infrastructure provisioning. Actual supported transport/account setup and a successful status request are required before the UI can say a client is connected.

Local/Vast/remote session values are context labels for an already attached runtime. The read-only inventory helper is separate: local GPU observation or Vast instance-list retrieval. A dashboard may later expose those observations with target identity and timestamp. The desk power action must never rent, start, stop, restart, delete or reconfigure a host. Model selection, model download, assignment availability, dispatcher admission and physical hardware state remain separate controls. [S7–S8]

### Handoff is the continuity record

At a milestone, stop, client change or uncertain result, save a bounded checkpoint with verified work, next steps, blockers, evidence/artifact references, version pins, job/command links and a concise decision summary. Keep private credentials and unrelated company information out of it. Saved checkpoint IDs and revisions are immutable in meaning; do not overwrite an old handoff with a different result. [S6, S8–S9]

The local owner can save a final handoff after chat access expires or is revoked. Closing requires a checkpoint and seals the session. Revocation blocks future chat requests but does not prove an in-flight provider job stopped. For uncertain delivery, inspect the original durable command ID and preserve its body/reservation before any retry.

The existing export helper prepares immutable JSON/Markdown under `.donna/handoffs/<session>/<checkpoint>-r<revision>/`, with version and job links and content hashes. Review the actual exported text before Git publication; automatic credential redaction cannot prove that all prose is safe to share. Export does not stage, commit or push. The next client reads the handoff and then reconciles current status, source, expiry and budget. If live control is unavailable, label the file handoff accurately. [S8]

## 10. Accessibility, reliability and next acceptance work

The implemented Office Kit uses labeled form fields, stage headings, visible focus styling, a polite status region and `aria-busy`. Native controls and selection must remain keyboard-operable. The list alternative is required for dense or distant furniture; color, zoom and tiny monitor text cannot be the only way to understand a desk. Long names and identifiers must remain readable in the inspector even when the canvas truncates them. [S2, S4]

The next visual acceptance pass should cover the actual installed workspace at small and ordinary desktop viewports, zoom levels, keyboard-only navigation and reduced-motion preferences. Specifically inspect a paused desk with review, a busy desk with an uncertain command, long multilingual labels, clipped compact labels, Office Kit review scrolling, reachable error status, focus restoration and contrast in supported themes. Those are acceptance tasks, not claims of checks completed by this document.

Maintain the existing bounded rendering and lifecycle discipline. Office Kit owns no timer, network poll or document-wide event listener. Its disposal removes handlers and ignores late promises. The host owns current context and command dispatch. Missing inventories fail closed; stale review keys block changes; uncertain creates remain inspectable; source changes require fresh review. No component should accumulate one timer or listener per desk. [S1–S5]

### Recommended next increments

1. **Validate the current flat finish in the installed product.** Use the concept as a visual target and the actual state matrix as the interaction contract. Record any measured layout/accessibility defects separately.
2. **Add a truthful job detail inspector.** Carry exact job identity from Linked jobs into evidence, ownership, usage and review without losing native scope or contract context.
3. **Expose skill selection reasons and pins.** Bind the existing registry packet to that job inspector and keep adaptation proposals visibly pending review.
4. **Add read-only runtime inventory presentation.** Show freshness, target and observations without adding infrastructure lifecycle controls.
5. **Add owner worktree/export bridges.** Run existing bounded helpers outside the UI loop, show their receipts and preserve review before execution or publication.
6. **Design a unified review index.** Link original jobs, source reports, decisions and uncertain command receipts; introduce a generic result-acceptance record only with explicit revision and authority semantics.
7. **Complete installed client and release acceptance.** Validate actual ChatGPT/Claude transport, VS Code extension host, private runtime integration and matching built artifacts before labeling those connections or updates accepted.

Backup verification remains governed by its existing read-only integrity and independent-manifest contract. Preserve original archives and incomplete recovery evidence. This office design adds no restore, deletion, restart, account migration or infrastructure provisioning path. [S8–S9]

## Source map

These are repository-relative source anchors inspected for this handoff. The repository paths below identify their authoritative locations. The saved delivery bundle includes selected source copies and patches for recovery.

| Reference | Authoritative source |
|---|---|
| **S1** | `desktop-shell/src/renderer/freeflow/office-kit.ts`: `OFFICE_KIT_CATALOG`, `OFFICE_KIT_TEMPLATES`, `OFFICE_KIT_SURFACES`, plan building, bounds, assistant resolution and creation confirmation. |
| **S2** | `desktop-shell/src/renderer/freeflow/office-kit-panel.ts`: three stages, exact field/action labels, review invalidation, uncertainty latch, draft semantics, identity continuation and disposal. |
| **S3** | `desktop-shell/src/renderer/chrome.ts`: `ffReadOnlyCaps`, `ffRefresh`, `ffActionConfirmed`, `initEndlessWorkspace`, Office Kit host integration, panel registry, native routing and GitHub/VS Code controls. |
| **S4** | `desktop-shell/src/renderer/freeflow/studio.ts`, `controls.ts`, `scene.ts`, `a11y-list.ts`; `desktop-shell/src/renderer/freeflow.css`: orthographic initial framing, bounded scene, semantic desk DOM, flat finish and panel styling. |
| **S5** | `desktop-shell/src/renderer/freeflow/desk-status.ts`, `model.ts`, `inspector.ts`: independent availability/work/review/connection projection, exact state precedence, scoped evidence and inspector affordances; `native-core/src/portfolio.rs` → `validate_layout_assignment` establishes that a company-wide employee can be placed in a company office. |
| **S6** | `desktop-shell/src/renderer/control-sessions/panel.ts`: session fields, connection copy, evidence display, checkpoint/revoke/close controls and changed-version behavior. |
| **S7** | `desktop-shell/src/renderer/resource-library/panel.ts`, `desktop-shell/src/renderer/model-pool.ts`, `desktop-shell/src/renderer/chrome.html`: resource actions, model assignment/request separation and actual queue form labels. |
| **S8** | `organization/Donna-Chat-Control-and-Operations.md`: chat/runtime responsibilities, repository/worktree contract, client installation gates, source pins, handoff and backup/update boundaries; corresponding helper paths are identified in that guide. |
| **S9** | `organization/Donna-Skills-and-Department-Workflow.md`: canonical registry/reference system, task packet, immutable adaptation, runtime scope and backup verification contract. |
| **S10** | `organization/Donna-Office-Kit.md` and `organization/design/office-kit/Desk_Status_and_Flow_Spec.md`: product and implementation rationale, reusable catalog and earlier flow inventory. |
