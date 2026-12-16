# Donna skills and department workflow

For the concrete dashboard, ChatGPT/Claude connection, worktree and handoff
steps, use the [Donna operating runbook](Donna-Chat-Control-and-Operations.md).

Donna can prepare a coherent task, select the relevant repository skills, route
source leads through the existing catalog, and carry a scoped checkpoint between
ChatGPT, Claude, VS Code and the desktop office. Actual runtime control depends
on an available, authorized connection. A registry result or prepared connection
description does not prove live chat pairing, a provider call or GPU availability.

The workflow uses the existing company, department, job and runtime controls.
It does not introduce another employee pool or resource catalog.

## Where each record belongs

| Record | Purpose | Source |
|---|---|---|
| Department routing template | Which task areas, existing role keys and documents apply | [department-registry.json](../department-registry.json) |
| Skill instructions and references | Procedures to read for the selected task; actual bytes define the content revision | [skills](../skills/donna-session-orchestrator/SKILL.md) |
| Resource catalog | Existing books, papers, tools and source metadata with review limits | [resource-catalog.json](../company/role-library/resource-catalog.json) |
| Scoped control session | Actual company/department, repository version, capability set, budget, expiry and revision | [control-session.d.ts](../desktop-shell/src/shared/control-session.d.ts) |
| Job and native ledger | Current execution authority, queue/lease state, reservations, receipts and artifacts | [officeWorker.ts](../desktop-shell/src/main/officeWorker.ts) |
| Checkpoint or adaptation proposal | Reproducible evidence and a bounded next step; proposals remain unapproved | [session skill](../skills/donna-session-orchestrator/SKILL.md) |

Routing templates such as `coordination`, `research` and `quality-security` are
metadata categories. They are not native department IDs. Map a selected template
to an existing company department in the task/session; a selection creates no
department, employee, shared-service contract or job.

## Select skills and documents

The Node 24 CLI reads repository sources and reuses the exact resource module
loaded by [resource-router.mjs](../scripts/resource-router.mjs). It does not fetch
URLs, run skill scripts, install tools, call providers or change company state.

```sh
node scripts/skill-registry.mjs --check
node scripts/skill-registry.mjs --department coordination --role donna \
  --query 'Claude session handoff and backup evidence' --limit 3 --max-bytes 8192
node scripts/skill-registry.mjs --department research \
  --query 'genomics source evidence' --limit 2
```

`--list` returns the complete bounded derived inventory. It covers every skill
directory, including the new Donna session workflow; a missing profile or an
unexpected skill directory fails rather than being silently omitted.

The selector ranks explicit skill requests first, then department and role
matches, with task-term matches as additional evidence. Ties use stable names.
It returns at most six skills and respects the requested total JSON UTF-8 byte
limit. If the packet is too small, resource details are omitted first, then
lower-ranked skills; omitted counts and bounded-empty status remain explicit.
An empty request does not choose arbitrary skills.
Company-specific Olympus workflows additionally require their task term or an
explicit skill request. A generic archive/department match does not select them;
an explicit request still does not establish access to that company's data.

Each selection includes the instruction path, actual content revision, document
paths and hashes, task-match reasons, runtime constraints and required
capability labels. `--runtime` and repeated `--capability` arguments describe
what the caller says is available. They never create grants or establish that a
runtime is reachable; the packet marks their authority as unchecked.

The new session skill has a canonical route that reuses six existing director,
memory, release and local runtime references. It adds no duplicate book/tool
rows to the catalog.
Returned resource metadata retains its original source-reading, licensing and
verification limits. Read the winning skill body and the relevant references
before applying it. Hashing a file is not the same as understanding or approving
its instructions, and selecting a book does not mean its full text was read.

## Pin the task before dispatch

Prepare one bounded packet with the accepted outcome, company and native
department IDs, repository, stable task/job IDs, owners, dependencies, exact
input references, acceptance checks, selected skill content revisions and the
registry revision. Include authorized actions and the remaining token, time and
cost ceilings. Reuse existing roles and workers.

The registry content revision hashes all actual files in each skill bundle,
including the complete `SKILL.md`, references, scripts and assets. A changed
reference or script changes that revision even if the frontmatter is identical.
The broader registry revision also covers routing configuration, role index,
documents, canonical collaboration protocol and resource catalog identity.
Missing, oversized, symlinked, hidden or inconsistent source files fail closed.

These hashes identify the bytes selected for the task. They do not certify
malware absence, licensing, scientific accuracy or task quality. Keep old job
and session pins intact when source files change. Reconcile or start a newly
reviewed version for future work; do not silently upgrade an active execution.

## Connect a chat to an existing Donna runtime

Use an owner-created scoped session through the available adapter. The
[owner console](../tools/donna-session.mjs) prepares session connection metadata;
private token contents stay in private files. Never paste owner/provider tokens
into prompts, logs, public artifacts or Git handoffs.

The current scoped capabilities are `read`, `jobs.enqueue`, `jobs.cancel` and
`handoff.write`. With `DAFTAR_CONTROL_MODE=scoped`, the runtime MCP surface is
limited to `control_status`, `control_command`, `control_checkpoint` and
`control_release`. The scoped session does not expose owner operations. Native
job authorization, autonomous policy, resource availability and an enabled
worker remain separate execution gates after a job proposal or enqueue request.

Use actual status and receipts to distinguish prepared, connected, queued,
running and completed work. If the current ChatGPT or Claude environment has no
connected adapter, prepare a file handoff and name that limitation. Do not
describe local synthetic tests as live chat/provider acceptance.

The runtime context may be `local`, `vastai` or `remote`. These are labels for an
existing intended endpoint; they are not hardware discovery or infrastructure
grants. A separate read-only inventory can identify observed hardware. Preserve
the original host and archive, and keep creation, rental, deletion, termination,
reset and reconfiguration outside this coordination workflow.

## Continue work across sessions

A useful checkpoint contains the scoped session ID/revision, repository version,
skill/tool hashes, job IDs and their observed status, completed steps, artifacts
and checksums, observed usage, remaining acceptance checks, blockers and the next
bounded action. Include a concise decision summary, never private reasoning or
credentials. Keep unrelated company data out of the checkpoint.

The receiving chat revalidates current state, expiry, capability scope, workspace
version and budget before dispatching further work. Reuse intent IDs and
reconcile uncertain requests; an absent receipt is not permission to duplicate
a possibly billed or applied operation. A cancellation or expired grant stops
new effects while preserving already returned evidence and accounting.

## Improve a skill through an immutable proposal

An observed failure can justify a proposed revision. Preserve the exact baseline,
failing task/input, output or trace, candidate patch hash, evidence references
and meaningful acceptance checks. Keep company-specific data within its scope.

The registry's `proposeSkillAdaptation(registry, input)` API and
`--proposal FILE` mode produce a deterministic, deeply frozen `needs-review`
record. They reject a stale expected skill revision or a changed repository
input. The builder checks reference syntax and hashes, but it does not read or
approve the proposed patch/evidence, edit source files, apply a grant or change
an active session. Saving a proposal artifact is a separate explicit file step.

The input fields are:

```json
{
  "skill": "donna-session-orchestrator",
  "expectedRevision": "CURRENT_SKILL_CONTENT_SHA256",
  "companyId": "example-company",
  "departmentId": "existing-native-department",
  "observation": "A reproduced task omitted a required checkpoint field.",
  "candidatePatch": {"path": "reports/skill-proposals/candidate.patch", "sha256": "PATCH_SHA256"},
  "evidence": [{"path": "reports/skill-proposals/regression.json", "sha256": "EVIDENCE_SHA256"}],
  "acceptanceChecks": ["A held-out handoff preserves scope and the required field."]
}
```

Replace the hash placeholders with exact lowercase 64-character SHA-256 values.
Review the actual patch and evidence, test the changed behavior and an unrelated
case, and record independent evaluation before acceptance. Use
[round-based-skill-evolution](../skills/round-based-skill-evolution/SKILL.md) for
that evaluation. Once the authorized source change is saved, new work may
deliberately adopt the new revision; historical proposals and active pins remain.

## Review backup evidence

Use [BACKUP_VERIFICATION.md](../tools/BACKUP_VERIFICATION.md) for the new read-only
verifier contract. Require an independently captured source manifest and trusted
manifest pin, expected source/snapshot identities, exact per-file path/size/hash
reconciliation and explicit nonempty required scopes. Complete supported
gzip/tar/ZIP integrity is also required. Self-hashes, equal counts and empty
universal assertions are insufficient.

No backup is restored, replaced or deleted by selection or verification.
Unsupported formats and missing source provenance remain unverified. The
verifier establishes supported container/file-content equivalence, not source
completeness, malware absence, permission preservation or application recovery.

## Verification and packaging

Run the offline metadata/regression checks with:

```sh
node --test scripts/skill-registry.test.mjs
node --test scripts/resource-router.test.mjs
python3 -B -m unittest scripts/test_backup_verify.py
```

The repository's existing `scripts/sync-skills.py` owns packaged skill archives,
native brief bundles and public mirrors. Synchronize those through the reviewed
release workflow after source changes; the registry does not write them. A
repository skill is not an installation into the user's personal ChatGPT skill
directory. Keep real native/runtime/provider acceptance separate from offline
and mocked test results.
