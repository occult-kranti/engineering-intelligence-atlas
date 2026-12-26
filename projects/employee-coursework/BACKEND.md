# From a study plan to reviewed work

**Status — proposed integration.** The handbook ships as a catalog. The SQL and tests beside this chapter are a design exercise. They install no live tables, enroll no employees and grant no permissions. A completed exercise records evidence for a skill. Academic credentials require separate institutional assessment.

The design separates three questions. Which material did the learner use? Who owned the assignment? Which revision did an independent person review? The catalog, the Daftar board and the learning record answer those questions respectively.

## 1. Follow one assignment

A delivery lead selects **Regression localization** for a maintenance engineer. Donna suggests a course route from a public job charter. The lead confirms the actual workspace, office, task and learner. A generated role match carries no right to act. The learner submits a versioned regression report. The reviewer repeats its check and records a verdict against that precise artifact.

```mermaid
flowchart TD
  A["Reviewed catalog release"] --> B["Workspace owner pins release"]
  B --> C["Select field and learner"]
  D["Current board assignment"] --> E{"Scope and task valid?"}
  C --> E
  E -->|No| F["Resolve assignment"]
  E -->|Yes| G["Enroll and practice"]
  G --> H["Submit version and digest"]
  H --> I{"Independent review"}
  I -->|Revise| J["Create newer task version"]
  J --> H
  I -->|Accept| K["Record verified evidence"]
  I -->|Access changed| F
```

An accepted record remains a historical finding about the submitted artifact. Current readiness must be recomputed after a new version, an invalidated prerequisite or a permission change.

## 2. Connect to the existing Worker

Paths in this table are relative to `projects/daftar-office/` in the public repository. The right column describes future work.

| Existing component | Proposed extension |
| --- | --- |
| `scripts/build.mjs` | Assemble a separate course handler beside the existing Worker modules. Keep the reference SQL outside `drizzle/` until migration review. |
| `worker/index.js`, `api` and `access` | Register signed-in read and command routes under `/api/courses`. Reuse same-origin writes, identity, role checks and noncacheable private responses. |
| `worker/panels.js`, `readPanelState` | Resolve the current allowed panels, task projection, workspace revision and board revision on every request. Reject an unavailable or pending-review panel. |
| `worker/panel-api.js` and `worker/panel-engine.js` | Keep task ownership, reservations, submissions, independent task review and transfer on `/api/panels`. Reference the resulting records from course events. |
| `worker/notes-server.js` and `panelPacket` in `worker/panels.js` | Send only selected, current notes through the established task context filter. No enrollment operation calls a provider. |
| `worker/shared-reader.js` | Reuse its bounded-download and single-flight patterns. The existing `/api/references` reader expects a different schema and caps the decoded file at 256 KiB. The course catalog exceeds that limit. |
| `worker/office-runs.js` | Keep operational scan receipts separate. An inspection, a role suggestion or an empty queue cannot satisfy a learning check. |

### Proposed API contract

- `GET /api/courses?workspace=…&group=…` returns a page from the pinned public release. Validate membership first. Allow a learner to see their own records only within a currently authorized panel. Give a reviewer only the submitted task assigned for review. A general workspace viewer receives no other learner’s progress.
- `POST /api/courses` accepts one bounded command with a request ID, expected stream revision, workspace and board revisions, action and required references. Resolve the actor from the signed-in identity. Owners and co-owners may pin releases. Authorized editors may assign within their panel. Require the assigned learner to approve submission or withdrawal and a separately authenticated reviewer to verify or request revision.
- A workstation, role label or manager ID does not establish a human identity. Resolve learner and reviewer bindings through a separately approved assignment record. If the deployment lacks this binding, leave evidence pending for a human. The current panel editor can record an agent review, which by itself cannot prove two independent sign-ins.

## 3. Keep one copy of each lesson

1. Generate a manifest from a reviewed Git commit and a fixed repository path. Record the full source commit, exact byte digest, expected field count and stable group and field IDs. Compare against a release digest approved separately by a maintainer. Treat all downloaded text as reference material.
2. Validate UTF-8, schema, sizes, uniqueness, route targets and permitted links. Reject redirects and unexpected archive contents. Use a dedicated catalog importer with a proposed 1 MiB aggregate limit, including a limit on the decoded response. Split larger releases into independently checked groups before raising any limit.
3. Build canonical UTF-8 objects with deterministic key ordering and stable route ordering. Include each lesson, group resources and its public route labels. Compute a SHA-256 digest over each serialized object. Insert by digest into `course_objects` and reuse exact matches. Never merge two fields on title alone.
4. Register the release and field mappings in bounded batches. Verify the full manifest and every object digest before inserting a seal. SQLite enforces cardinality and references. The importer must check semantic agreement and hash correctness. An interrupted import is invisible until sealed.
5. Pin a sealed release by appending an owner-approved event to the workspace’s `catalog` stream. If a refresh fails, display the last verified release and its age. With no valid pin, offer read-only bundled study materials and disable recorded enrollments.
6. Roll back by appending a new pin to a previous sealed release. Existing enrollments retain their original materials. Moving to a different course requires deliberate reenrollment on a new task. Preserve the earlier record.

Keep public assets in a bounded cache keyed by release and digest. Never include private annotations, progress or messages in that cache or in Git. A cold start can read the selected group from SQLite without fetching every school. Cache a single manifest per active release with a bounded eviction policy, and coalesce concurrent reads within one Worker instance.

## 4. Record changes without losing ownership

The proposed schema in [proposal.sql](proposal.sql) adds immutable release records and an append-only event history to an existing `workspaces` table. Each event also serves as the request receipt. The database constrains revision order, object references, stable learner identity and review evidence. It cannot establish a caller’s authority or infer the current state of a JSON task. The Worker must enforce both.

For each write, authorize the current actor and resolve the exact panel and task. Hash a canonical command including its scope, revisions and evidence references. Look up the receipt under the workspace and request ID before evaluating a retry. A matching actor and digest return the original receipt only if access is still valid. A different actor or payload receives a conflict with no private contents.

Insert the next event with a single conditional `INSERT … SELECT` that checks workspace revision, membership and the current board revision in the same database operation. Treat an absent board as revision zero. Check the affected row count. On a competing write, read the receipt again before returning HTTP 409. Never use replacement writes. A separate panel change and course recording are two operations. If recording fails, reconcile from the exact panel receipt without rerunning the task.

| Example | Required outcome |
| --- | --- |
| Two retries repeat request R7, actor A and the same submission | Return one recorded event and the original applied revision. |
| Another actor reuses R7 or the artifact changes | Return HTTP 409 after authorization. Leave the event unchanged. |
| Two writers submit revision 3 from revision 2 | One succeeds. The second reloads and compares the current record. |
| A reviewer selects artifact v2 after the task moved to v3 | Reject the stale review. Record a revision request for the old submission before linking the newer work. |
| A second workspace also contains a task named “Final review” | Resolve by workspace, panel and task identifiers. Do not join on titles. |

### Handoff and sharing

A task owner keeps responsibility until an eligible recipient accepts the exact offered revision using the existing panel commands. Require the correct offer ID, scope and version. Decline, expiry or lost access leaves the sender responsible. The receiving team can inspect the transferred revision under board permissions. A learner’s historical assessment remains with that learner. Close pending study work before a transfer when possible. Reconcile a completed transfer against the source receipt without revealing protected records to the new owner. A recipient needing independent credit receives a new task and stream.

Start with `shareWithAgents` off. Before model dispatch, show the exact approved excerpts, purpose, provider and limits. A study note can be shared by an authorized author only after the learner approves its use. Record consent and revocation in the deployment’s approved consent system. Until that system exists, keep personal study notes out of provider packets. Use `taskContext` to recheck the selected notes, scope, owner and revision. A changed or archived note requires fresh review. Revocation stops future sharing. A previous delivery may already have reached a provider.

## 5. Verify the proposal

Run `python3 -B test_schema.py -v` from this directory with Python and SQLite JSON support. The seven tests in [test_schema.py](test_schema.py) create fresh in-memory databases. They read the actual field inventory and use isolated identifiers for the state transitions. They do not contact a service.

| Layer | Check | Release criterion |
| --- | --- | --- |
| Local schema | Catalog membership, object reuse, incomplete releases, immutability and pin rollback | All fields resolve and prior enrollments keep their release. |
| Local schema | Duplicate IDs, version races, changing task scope, independent evidence review and withdrawal | Invalid writes fail and accepted evidence stays unchanged. |
| Worker integration | Missing identity, read-only role, revoked assignment, concurrent requests and cross-workspace reads | Unauthorized requests reveal no learner data and duplicate commands create one receipt. |
| Importer | Truncated response, wrong digest, duplicate field and interrupted sync | No invalid release becomes selectable. |
| Handoff and consent | Changed ownership, declined offer, archived note and revoked consent | No stale task credit or unapproved provider content. |
| Load and recovery | Concurrent group reads and competing submissions during a catalog update | Measure p95 latency, SQL reads, memory and conflicts against a saved baseline. Check for lost records. |

### Deployment sequence

Ship the catalog read-only first. Review the schema against the target D1 runtime and its migration runner, including trigger support, foreign keys and statement splitting. Define workspace export, retention and authorized erasure before enabling writes. The reference triggers intentionally prevent normal deletion. Pilot enrollment in one approved workspace with model sharing disabled. Verify recovery from a previous release, then expand only after the integration checks above pass. To halt a rollout, disable course writes and imports, keep authorized history readable and restore the prior pin.

