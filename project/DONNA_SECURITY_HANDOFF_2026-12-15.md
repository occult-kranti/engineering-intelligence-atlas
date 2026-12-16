# Session handoff: Donna control and security remediation

Date: December 15, 2026 (America/New_York).

## Goal and preserved boundaries

Continue the December 13 backup review into a reusable fail-closed verifier,
defensive software fixes and an operational workflow for ChatGPT/Claude to
control Donna across departments and jobs. Preserve archives and infrastructure.
The user authorized the source push to `occult-kranti/engineering-intelligence-atlas`.

The base source commit is `239331a481a727ad48ffb35499a7f6bff12e448a`.
Implementation is on `feat/donna-security-control-20261215`; the containing Git
commit supplies this handoff's source identity. It is a new implementation, not
a recovery of the unavailable historical `64842c7` patch.

The original audit checkout's 2,824 tracked files were rehashed without a
content change. No actual historical GPU archive was supplied to this session.
No infrastructure was restarted, destroyed, rented or reconfigured. No live
provider job or Vast inventory request was made.

## Completed source work

- Complete supported archive validation plus independent source inventory,
  identities, trusted manifest pin, exact file reconciliation and nonempty scope.
- Session journal, four scoped MCP tools, repository/account identity checks,
  source version pins, durable command IDs, conservative budget reservations,
  bounded responses, timeouts, revocation and owner recovery handoffs.
- Settings popup with scope, expiry, budget, source version, command receipts,
  saved handoffs and clear uncertain/changed-state feedback.
- Job branch/worktree preparation with clean-base checks, effective Git URL
  rewrite validation and immutable receipts. No automatic merge/push/cleanup.
- Immutable Git handoff export and bounded read-only local/Vast inventory.
- Content-derived routing for all 22 canonical skills and six department
  templates, with evidence-backed adaptation proposals. Donna's machine brief
  and fresh default second skill are wired into the real worker load path.
- Reproduced desktop download/filesystem/credential/IPC defects, VS Code
  lifecycle/context defects, Donna memory/retrieval/budget defects, and
  skill/Atech asset validation defects fixed with regression evidence.
- Reviewed dependency updates, real offline design-file roundtrip, synchronized
  skills, and rebuilt static/cloud UI assets. Packaging has an explicit open
  release gate.

## Verification and evidence

Read the [security report](../reports/security/2026-12-15/README.md) and
[structured results](../reports/security/2026-12-15/results.json) for separate
counts, baseline comparisons, lock hashes and coverage limits. Do not sum
overlapping suites. The [CI workflow](../.github/workflows/donna-security.yml)
has no deployment, provider credentials, infrastructure action or Git write
permission. Publication/CI receipts are recorded after this source integration.

Final local desktop integration: 689 passed and 10 native-dependent failures.
The combined headless/MCP/helper run recorded 230 passed, 8 missing-native
failures and 14 skips; the later effective-account fix passed its complete
29-case worktree suite. Missing native tests remain unresolved locally.

## Next bounded actions

1. Inspect GitHub CI for the exact pushed source commit, especially native Rust
   build and desktop/headless integration. Preserve any failure evidence and
   fix concrete failures before claiming native acceptance.
2. Resolve `glob@7.2.3` in the legacy packaging chain with a compatible tested
   change. Preserve the current lock hashes until that review is complete.
3. Resolve the six mixed installer/package reputation reports and obtain full
   antivirus coverage. Partial daily/bytecode signature results do not clear
   them; do not execute the flagged vendor helpers to make tests pass.
4. Establish installed VS Code, packaged Electron/keychain, actual viewport,
   matching build-artifact and live private MCP acceptance. The packaged layout
   currently lacks the reviewed checkout/helper location assumed by source mode.
5. Select an already authorized runtime and verify a real `control_status`
   response. Choose its existing company/department and read the last handoff
   before enabling any permitted job work. No runtime is paired by this handoff.
6. Verify the actual historical backup only when both the preserved archive and
   an independently trusted source manifest are available.

## Operating documents

- [Chat control, Git, runtime and session continuity](../organization/Donna-Chat-Control-and-Operations.md)
- [Department skills, documents and adaptation](../organization/Donna-Skills-and-Department-Workflow.md)
- [Backup verifier contract and strict formats](../tools/BACKUP_VERIFICATION.md)
- [Release gates](../security/release-gates.json)

Private credentials, session token files, private runtime state and customer
documents are not included in this handoff. Live status, authority and usage
must come from the selected runtime rather than this source-work summary.
