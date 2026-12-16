# Versioned skill routing and adaptation

`department-registry.json` describes department and task applicability.
`scripts/skill-registry.mjs` derives skill metadata and deterministic revisions
from actual repository skill files and referenced documents. It reuses
`scripts/resource-router.mjs` and the canonical
`company/role-library/resource-catalog.json`; it does not introduce a second
resource catalog.

Pin the returned registry and skill revisions in the task/handoff. Read the
selected body before following it. The revision identifies bytes, not safety,
correctness, licensing, model quality, source reading depth or an installation.
Runtime requirements in selection packets are descriptive constraints;
capability declarations supplied to the selector are not runtime grants.

Department definitions are routing metadata. They do not create or rename a
company's departments, employees, jobs or shared-service contracts. Map them to
existing runtime identities in the scoped task packet.

## Propose an improvement

1. Preserve the failing task, input scope, observed output, exact baseline
   revision and a meaningful regression or acceptance criterion.
2. Prepare a prospective patch artifact with its hash. State the intended change,
   evidence, affected scope and an independent review/forward-test plan. Keep
   secrets and unrelated private records out of the patch and evidence.
3. Build an immutable `needs-review` proposal against the current baseline using
   the registry API or its proposal mode. A stale expected baseline rejects.
   The proposal does not edit source files, approve itself or grant tools.
4. Review the patch and rerun a disjoint or held-out task. Check permissions,
   provenance and runtime compatibility as well as the targeted improvement.
5. Once the authorized change is accepted and saved, compute a new content
   revision. Keep historical proposals and old job/session pins intact. New
   work can deliberately adopt the new revision; in-flight work is not silently
   upgraded.

Use `round-based-skill-evolution` for a dedicated evaluation round and
`project-research-consolidation` for repository/artifact reconciliation. Report
failed, partial and skipped checks rather than upgrading a proposal to a
verified outcome.
