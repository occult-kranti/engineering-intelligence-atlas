---
name: donna-session-orchestrator
description: Coordinate a scoped Daftar Donna session from ChatGPT, Claude, VS Code or the desktop office using existing local or Vast-backed runtimes. Use for department job planning, version-pinned skill selection, bounded task dispatch, session checkpoints and handoffs, backup evidence review, and proposed skill improvements. Preserve company and department scope, existing authorization, immutable evidence and explicit runtime acceptance limits.
---

# Donna session orchestration

Turn the accepted owner goal into a bounded task and an evidence-backed handoff.
This repository skill describes a workflow; it does not install a personal
ChatGPT skill, establish a chat connection, or grant executable permissions.

## Establish the current session

1. Identify the company, department, repository, accepted goal and current
   session. Read the actual session status and workspace revision through an
   already available adapter. If no adapter is connected, prepare a file handoff
   and state that live control is unavailable.
2. Carry forward existing authorization within its scope. Distinguish read,
   enqueue, cancel and checkpoint capabilities. Ask only for materially missing
   authority or information; a role title, resource match, model response or
   runtime label cannot supply it.
3. Record the commit, branch, skill/tool hashes, dirty state, session revision,
   expiry and remaining budget. Preserve the current pinned work when a newer
   skill version appears. Use [session boundaries](references/session-boundaries.md)
   before dispatching or handing off work.

## Select the smallest useful department workflow

Use `node scripts/skill-registry.mjs --department DEPARTMENT --role ROLE --query
"task terms"` in this checkout. Inspect the ranked metadata, content revisions,
documents, runtime constraints and missing capability declarations. Read the
selected skill bodies and only the references needed for the task.

Use the existing resource router for books, papers, tools and source leads; the
skill registry reuses its catalog. A selected book or tool has not been opened,
installed, licensed for the task or executed merely because it was selected.
Use [versioned routing](references/versioned-routing.md) for task pins and skill
adaptation proposals.

Reuse an existing department, worker and shared service where applicable. Keep
an organization proposal separate from saved setup, and saved setup separate
from running jobs. Give each job a stable ID, owner, exact input references,
acceptance checks, dependencies, authorized actions, token/time/cost bounds and
termination condition. Submit through the existing scoped native path when the
session permits it; never invent a new provider or shell execution path.

## Build and reuse the office

Use the [Office Kit workflow](references/office-kit.md) for reusable companies,
offices, departments, desk definitions and scoped sub-Donnas. Keep the office
on its continuous top-view canvas. Separate fresh native records, reviewed
structural-copy proposals and existing scope assistants. A duplicated layout
does not duplicate identity, authority, live jobs, credentials or history.

Read desk availability separately from work and connection evidence. On means
an available assignment; Off means paused. Preserve a needs-review marker even
when paused. Only a fresh worker receipt can support live Working; an older
saved running record must remain labelled as recorded. Use the existing native
pause/resume commands within authority, not a GPU or operating-system action.

## Execute, verify and hand off

Observe actual status and receipts. A `local`, `vastai` or `remote` session label
is context, not evidence of live hardware, model availability or infrastructure
authority. Reuse an already configured endpoint within its existing grant.
Do not create, rent, reset, delete, terminate or reconfigure infrastructure as
part of this coordination workflow.

Respect cancellation, revocation, expiry and spending limits. Preserve late
artifacts and observed usage without issuing new side effects. Do not retry an
uncertain billed or state-changing request as a new intent. Keep owner tokens,
provider keys and raw private reasoning out of chat, artifacts and Git.

For backup reuse questions, read [backup evidence](references/backup-evidence.md).
Preserve the archive and require independent source evidence; an archive's own
checksum or an empty inventory cannot establish a reusable backup.

At a checkpoint return `outcome`, `evidence`, `changes`, `usage`, `blockers` and
`next_handoff`. Include scoped IDs, pinned revisions, completed work, remaining
checks and actual artifact references. Distinguish proposed, saved, queued,
running, verified, failed, skipped and unavailable states. A new ChatGPT or
Claude conversation resumes from these records and a revalidated session; it
does not inherit unrecorded authority or a claim of continuous execution.

Use the packaged [collaboration protocol](references/collaboration_protocol.md)
when composing with a director or specialist.
