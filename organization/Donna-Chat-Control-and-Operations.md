# Donna: chat control, departments and session continuity

Reviewed on December 15, 2026. This document describes the implemented source
workflow and its remaining installation gates. The source change does not pair
a real ChatGPT/Claude account, start a worker, connect to a GPU, or clear an
installer for distribution. See the [security review](../reports/security/2026-12-15/README.md).

## Product responsibilities

Donna is the persistent coordinator for a company, its departments and jobs.
ChatGPT, Claude and VS Code are clients of that workspace. The runtime owns
credentials, authorization, job receipts and usage accounting; a chat carries
the user's intent and a scoped session. Changing chat clients must not create
a second job ledger or discard the previous client's unfinished work.

The existing office canvas remains the primary UI. Settings contains **Chat
control & session handoff**, with named department scope, expiry, budget,
version pins, command links, access revocation and saved next steps. Read access
and handoff writing are the default. Execution access is an explicit choice
with a declared budget and a clean reviewed checkout. A zero ceiling cannot
admit a job with a positive cost reservation.

```mermaid
flowchart TD
  C["ChatGPT or Claude"] --> M["Scoped MCP bridge"]
  V["VS Code and Donna UI"] --> G["Session and version checks"]
  M --> G
  G --> Q["Department job queue"]
  Q --> W["Authorized runtime worker"]
  W --> H["Receipts and session handoff"]
  H --> C
  H --> V
  O["Local owner"] --> G
  O --> R["Reviewed Git branch and release"]
  H --> R
```

The diagram represents responsibility boundaries. The MCP tools do not replace
native job authorization, grant arbitrary shell execution, enable workers or
publish code. Existing owner-managed integrations remain responsible for those
operations and their actual authorization.

## Start from the existing workspace

1. Open the intended versioned checkout in the existing Donna runtime. Select
   the company and a real department. Keep the existing runtime and GPU state.
2. In Settings, open **Chat control & session handoff** and refresh. Read the
   saved sessions before creating another one. An unavailable checkout still
   permits the local owner to inspect saved evidence and revoke access.
3. Create a session for the chosen client and department. Use the exact
   `owner/repository`; both effective Git fetch and push destinations must
   match it. A subsequent remote-account change blocks dispatch.
4. Keep the default read/handoff access for discovery. If the job is already
   authorized, explicitly select enqueue/cancel access and set the session
   ceiling. That choice does not itself enable native workers or approve jobs.
5. Copy the local connection configuration. It contains a private token **file
   path**, the local endpoint and `DAFTAR_CONTROL_MODE=scoped`; it never contains
   the token bytes. Keep that configuration on the trusted runtime/client host.
6. Connect the client through its supported private MCP path. Call
   `control_status` and verify the company, department, commit, budget, expiry
   and last handoff. Only a successful call establishes that the client is
   connected. Saving or copying a configuration is not connection evidence.

The UI shows pending/uncertain command receipts separately from applied
receipts, bounds displayed history, and keeps identifiers as text. It clears
an unsaved draft when the selected session changes, preventing a draft from
one company being submitted to another. Refresh is explicit; the panel creates
no polling timer or hidden execution job.

### Claude Desktop and local MCP clients

The copied object is a local stdio MCP entry. A client configuration can name it
under its `mcpServers` map. Use absolute, reviewed paths on the host that can
read the private session token file. Node 24 was used in the source tests.

```json
{
  "mcpServers": {
    "donna-engineering": {
      "command": "node",
      "args": ["/absolute/reviewed-checkout/tools/daftar-runtime-mcp.mjs"],
      "env": {
        "DAFTAR_RUNTIME_URL": "http://127.0.0.1:PORT_FROM_DONNA",
        "DAFTAR_CONTROL_TOKEN_FILE": "/absolute/private/session-token-file",
        "DAFTAR_CONTROL_MODE": "scoped"
      }
    }
  }
}
```

Replace placeholders with the values copied from the owner UI. Do not put a
provider API key, owner control credential or token content into this example.
Client configuration support and reload steps are client-specific; follow the
[official local MCP guide](https://modelcontextprotocol.io/docs/develop/connect-local-servers).
The guide establishes the client configuration pattern, not acceptance of this
particular Donna installation.

### ChatGPT on the web or another remote chat client

The implemented Donna bridge is stdio. Its loopback REST control endpoint is
not itself a remote MCP server URL. OpenAI documents a **Secure MCP Tunnel**
that can forward a private stdio or HTTP MCP server without public inbound
access. Run a reviewed tunnel client inside the same trust boundary as the
copied Donna configuration, with the appropriate Platform organization and
ChatGPT workspace association. Keep tunnel credentials outside chat and Git.

In ChatGPT's custom MCP setup, choose the matching private tunnel and verify
that discovery exposes exactly the four scoped Donna tools below. Check
`control_status` before granting execution. Tunnel/account permissions and
client protocol compatibility require live acceptance; this branch has not
created a tunnel, changed an account, installed a plugin or established a live
chat connection. An alternative remote MCP adapter needs its own transport,
authentication and isolation review before use.

Sources: [OpenAI custom MCP setup](https://developers.openai.com/api/docs/guides/custom-mcp-server),
[Secure MCP Tunnel](https://developers.openai.com/api/docs/guides/secure-mcp-tunnels).
The bridge's declared MCP protocol revisions are tested compatibility pins,
not a claim to implement every current MCP extension.

## What the chat can do

| Scoped tool | Implemented operation | Required evidence |
|---|---|---|
| `control_status` | Read scope, pinned version, budget, latest handoff and bounded department job/employee metadata | Active session token; a specific `commandId` can read its journal receipt without waiting for native status |
| `control_command` | Enqueue or cancel a job within the session's company and department | Capability, exact workspace version, current native state hash, stable request ID, valid allowed fields and budget |
| `control_checkpoint` | Save bounded completed/next/blocker/evidence lists | Session ID, current revision, unique handoff ID and `handoff.write` |
| `control_release` | Revoke access or close after a saved handoff | Current revision; closing requires a checkpoint |

The shared MCP implementation retains its separate owner mode for existing
local administration. Scoped mode advertises only the four tools and rejects
owner tool calls before transport. A scoped token also cannot use owner HTTP
endpoints, even if a caller changes the client-side mode.

Enqueued jobs preserve native permission checks. Extra tool, service-contract,
cross-company dependency or authorization fields are rejected rather than
passed through. Session budgets reserve the declared maximum before dispatch;
uncertain delivery retains its reservation. A timeout, cancellation request or
expired chat does not prove that a provider performed no billed work.

Command IDs are durable intent IDs. Retry the same ID only after inspecting
the saved result, and retain the identical body. `control_status` with
`commandId` retrieves an older receipt even if the native adapter is hung. That
lookup explicitly returns no fresh native state hash; obtain normal status
before preparing a new mutation. Never replace an uncertain ID merely to make
a timeout disappear.

## Local GPU and Vast.ai

The session's `local`, `vastai` and `remote` values describe the context of an
already attached runtime. They do not provision hardware or prove a connection.
The same job/session protocol can be used by a runtime on a local machine or an
existing remote host. Provider credentials remain private to that runtime.

The optional inventory helper has two read-only modes:

```sh
node tools/runtime-inventory.mjs local
VAST_API_KEY_FILE=/absolute/private/read-only-key-file \
  node tools/runtime-inventory.mjs vastai
```

The local mode reads fixed `nvidia-smi` fields from its expected system path.
The Vast mode only calls the official instances-list GET endpoint, follows
bounded cursor pagination and reconciles totals. Its output includes observed
instance ID/status, GPU description/count/RAM and hourly price. SSH endpoints,
startup commands, tokens and arbitrary provider response fields are omitted.
Choose a provider-side read-only key; file validation cannot prove the key's
actual provider permissions. Errors do not trigger a retry or partial-success
claim. No live inventory request was made during this change.

Sources: [Vast instance listing](https://docs.vast.ai/api-reference/instances/show-instances.md),
[Vast API-key permissions](https://docs.vast.ai/guides/reference/api-keys.md).
Rental, power state, installation and host reconfiguration remain outside these
helpers. GPU availability, model fit and price must be observed on the selected
runtime before promising that an accepted job can run there.

## Version control between departments and jobs

Each job needs a bounded task packet: accepted outcome, company/department,
input and artifact references, owners, dependencies, acceptance checks, budget
and selected skill revisions. Native department IDs and role-library routing
templates are distinct; the registry never invents a live employee or grant.

Use one reviewed branch/worktree per independently changing job. The new
`tools/donna-job-worktree.mjs` takes exactly this request shape:

```json
{
  "companyId": "existing-company",
  "departmentId": "existing-department",
  "jobId": "job-unique-id",
  "baseCommit": "FULL_REVIEWED_GIT_COMMIT",
  "repository": "occult-kranti/engineering-intelligence-atlas",
  "destination": "/absolute/new/job-checkout"
}
```

```sh
node tools/donna-job-worktree.mjs --repo-root /absolute/reviewed-checkout \
  --request /absolute/job-request.json
```

The helper requires a clean exact base and matching effective fetch/push
repository, creates `jobs/<departmentId>/<jobId>`, and materializes verified
Git blobs without checkout hooks, filters or network fetching. It preserves
incomplete work on failure. A successful preparation creates
`.donna/jobs/<jobId>.json`; review and commit that metadata before granting
execution. Existing paths or branch names are never overwritten.

A worktree separates working files and branch history; it shares Git object
storage and configuration with the source repository. It is not an OS sandbox.
Use VS Code Workspace Trust and the existing execution boundaries for later
commands. Run the preparation helper in a CLI/worker, not Electron's UI loop.

Session version capture compares HEAD, index and raw tracked file bytes,
including staged, hidden-index and untracked changes. It pins commit, branch,
skill and tool content hashes. Git hooks, filters and fsmonitor do not run
during that capture. A version mismatch blocks further dispatch until a newly
reviewed session is created. It does not silently update old job evidence.

These are source-checkout pins. They do not attest ignored compiled JavaScript,
native executables or code already loaded by a process. An update must build
and validate matching artifacts from the selected source revision before the
updated runtime is accepted; changing Git HEAD alone does not update a running
application. The installed-runtime release gate includes this check.

Changes from different departments return through reviewable commits and an
integration branch. Resolve conflicts against the selected base, run relevant
acceptance checks, and keep artifact/job references with the resulting commit.
Do not let two departments mutate one shared worktree concurrently. Review
repository identity again before pushing; never substitute another GitHub
account because it happens to have working credentials.

The helper does not automatically merge, commit, push or update account
settings. A task's existing explicit push authorization can be used by the
owner publishing workflow after its concrete diff and evidence are ready.
Push a review branch while release gates remain open; release/deployment is a
separate operation.

## Skills, documentation and adaptation

The [department workflow](Donna-Skills-and-Department-Workflow.md) is the full
contract. `department-registry.json` maps six routing templates to existing
roles, all 22 canonical skills and relevant documents. The selector derives
actual content revisions and returns reasons, constraints and omitted counts.
Its capability labels describe requirements; they are never authority grants.

```sh
node scripts/skill-registry.mjs --check
node scripts/skill-registry.mjs --department coordination --role donna \
  --query 'Claude session handoff and backup evidence' --limit 3 --max-bytes 8192
```

Read the selected instructions and relevant references before using a tool.
Changing a referenced script or document changes its revision. Keep successful
old job pins intact. Proposed adaptations bind the observed failure, baseline
revision, candidate patch hash, evidence and acceptance checks; they remain
`needs-review` until actual review and regression evaluation. No proposal
automatically edits an active skill or grants new capabilities.

Use the existing skill synchronization scripts to produce `.skill` archives,
native brief bundles and public mirrors from canonical sources. Personal
ChatGPT skill installation is separate from a repository update. Keep authored
operating guides in `organization/`; `docs/` is generated static output and is
replaced by the website build.

For open-source or reconstructed tools, record the upstream URL, license,
exact revision/package integrity, modifications and test evidence. Prefer the
documented API or format. Label unsupported compatibility and reverse-engineered
behavior explicitly. A useful feature, a valid hash or an upstream name is not
malware clearance. Native executables need platform and reputation review;
untrusted asset parsing needs isolation. The design-tool offline font policy
and the Atech/mesh admission gates are concrete examples in this branch.

## Handoff after every session

Save a checkpoint when stopping, changing chat client, completing a milestone
or encountering uncertain delivery. Include a concise decision summary,
verified work, next actions, blockers, artifact hashes and commit/job links.
Do not store credentials or private reasoning. A saved checkpoint has a revision
and cannot be overwritten by replaying its ID with different content.

The local owner can record a final handoff after chat access expires or is
revoked. A closed session is sealed. Closing requires a saved handoff; revoking
is immediately available. Revocation prevents future chat requests but is not
an assertion that a running provider job was cancelled. Inspect its native job
receipt and accounting separately.

The private journal lives under the runtime's `control-sessions` directory,
outside public artifacts. To prepare a Git handoff, use the owner console with
the same directory and an input file containing only the saved session ID:

```sh
DAFTAR_SESSION_DIR=/absolute/private/runtime/control-sessions \
  node tools/donna-session.mjs export /absolute/session-id.json
```

This creates immutable JSON/Markdown under
`.donna/handoffs/<session>/<checkpoint>-r<revision>/`. It projects the approved
fields, redacts recognized credentials, retains version and command/job links,
and reports content hashes. Publication still requires reviewing the actual
text: automatic redaction cannot certify that prose contains no sensitive
company information. The exporter never stages, commits or pushes the result.

The next client reads the handoff, then reconciles live status and exact version
pins. Remaining budget and actual job outcomes come from the ledger, not a
remembered chat message. If live control is unavailable, continue with a clearly
identified file handoff; do not label it a successful runtime connection.

## Backup, update and recovery behavior

Before relying on a backup, run the [read-only verifier](../tools/BACKUP_VERIFICATION.md)
with an independently captured source manifest, its separately trusted pin,
source/snapshot identities and explicit nonempty required scopes. Full supported
archive integrity and exact path/size/hash reconciliation are both mandatory.
A self-hash, equal counts or an empty media list cannot clear that gate.

This is file-content equivalence, not semantic restore acceptance. Preserve
original archives and incomplete recovery artifacts. Unsupported formats and
missing independent inventories remain unverified. The new module never
extracts, restores, deletes or contacts infrastructure.

Review updates in an isolated checkout, run the necessary gates, then select a
new version for future sessions. Keep active session pins and old handoffs.
Rollback means selecting a previously reviewed code/runtime version with its
compatible state migration and evidence; it does not mean overwriting a journal
or reusing a stale receipt. This branch adds no automatic application updater.

## Remaining installation acceptance

The source-checkout workflow is implemented and tested with synthetic adapters.
Packaged Donna currently does not supply a reviewed Git checkout and MCP helper
at the development checkout path. New execution grants therefore fail closed
in that layout. A future packaged workflow needs an explicitly selected,
verified checkout and installed-host acceptance before advertising pairing.

Real ChatGPT/Claude pairing, the installed VS Code extension host, native
Electron keychains, real GPU drivers/providers and visual viewport behavior
remain acceptance gates for the selected release. DOM and mocked tests establish
specific behavior; they do not substitute for those checks. No production
infrastructure was restarted or destroyed by this work.
