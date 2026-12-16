# Session boundaries and handoffs

## Available local contract

The source contract is `desktop-shell/src/shared/control-session.d.ts`, with
implementation in `desktop-shell/src/main/controlSessions.ts`. The current
capability vocabulary is `read`, `jobs.enqueue`, `jobs.cancel`, `handoff.write`.
The runtime validates these permissions, company/department scope, expiry,
version and budget. Descriptive role capabilities elsewhere are not substitutes.

The owner console is `tools/donna-session.mjs`. Owner-side creation is a separate
operation from use of a scoped session. An already configured scoped MCP process
uses `DAFTAR_CONTROL_MODE=scoped` and a private token file. Its tools are
`control_status`, `control_command`, `control_checkpoint`, `control_release`;
it does not expose owner control with a scoped token. Do not paste credentials
or owner-console configuration into a public handoff.

The client identity can be ChatGPT, Claude, VS Code or Donna. Inspect the actual
available connection before claiming that a particular chat can control the
runtime. A prepared connection description, mock result or successful local
test is not evidence of live ChatGPT/Claude pairing or provider execution.

## Scope and version

Pin the repository, commit, branch, skill/tool hashes and session revision.
Record whether the checkout is dirty. A changed workspace or stale revision
requires a new reviewed version or reconciliation; do not silently rewrite the
version captured by an active session. Company and department identifiers in a
handoff must match the current runtime context.

The runtime labels `local`, `vastai` and `remote` identify the intended existing
execution context. They do not establish hardware availability, provider
credentials, model fit, infrastructure ownership or permission to change a
host. Treat hardware inventory and an actual inference receipt as separate
evidence. Preserve unavailable and untested categories.

## Durable handoff

Record the session ID and revision, scoped company/department, repository
version, selected skill content revisions, stable job IDs, acceptance checks,
artifact paths/hashes, completed work, observed usage, unresolved blockers and
the next bounded step. Do not include token-file contents, provider keys,
private reasoning transcripts or unrelated company data.

Use `handoff.write` only through its existing runtime path when granted. Reuse
idempotent intent IDs; do not resubmit an uncertain effect as a fresh request.
A departing chat can prepare a summary while a dispatched request settles;
preserve its eventual artifact and accounting. The receiving chat rechecks
status and scope before dispatching further work.
