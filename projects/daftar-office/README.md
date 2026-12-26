# Daftar · Donna Office

A zoomable 2.5D office and flat floorplan, private Sites app, and account-scoped Donna control center.

## Roadmap and agent communication

Open **Agent reports** for the latest Donna assignment check, specialist work and independent review. Open a row to see its timeline, findings, next owner and receipt hashes. A field report is scoped to one workspace and one panel. It is separate from a task in Work queue. Accepting the report confirms the submitted material within the reviewer's stated scope. It does not launch unrelated work.

Use **Roadmap** to switch between office links and the task map. Filter a goal and open an assignment to inspect its prerequisites, critical path and current version. A team with no queued goal still has an office map. Choose **Plan next step** on an accepted report to start a plan from the recommended action.

Use **Shared notes** to write a brief, decision, blocker, handoff or result. Select the panel and optionally the exact task. State the context, the next action and its owner. A written handoff communicates information. Only an accepted task offer transfers ownership. The author or an owner can archive notes. Changes to assignment or revision make a linked note stale. A move to a different scope hides it.

**Use as background** prepares an editable note from a reviewed delivery. Check its contents before posting. Model sharing is off by default. When enabled, a task may receive up to six recent applicable notes within 3,600 serialized characters. Inspect the attached notes before confirming the provider request. Changes during dispatch invalidate the draft. A panel that has used model context requires a fresh review instead of automatically reusing an earlier answer.

The visible dashboard checks revisions every 20 seconds. It preserves an open form, stops when hidden and releases the graph observer on navigation. The panel view can be opened directly with `?view=roadmap`, `?view=reports`, `?view=notes` or `?view=work`.

### Operations and evidence

Site operations live in a separate `office_runs` table. Only signed-in members can read their workspace's current reports in the dashboard. A deployment may also authorize a limited service run for a private site. The service is disabled by default. It requires private Sites service access plus an expiring, run-specific production secret with exact workspace and owner bindings and approved specialist labels. Never place secrets in the browser or repository. Remove the grant on completion and deploy the updated configuration. A service run can check roster and assignment metadata and record its own results. It cannot act as a signed-in editor, alter personal boards, start provider jobs or change floor permissions.

Donna relays authorized deliverables to a different reviewer. The service checks delivery hashes and roles on submission. The coordinating operator records the actual author's identity. These are content digests and operator-attributed receipts, not digital signatures by individual agents. Keep exports private.

Run `node scripts/check-release.mjs` after building to validate source integrity, syntax, assembled code, prompt markers and the migration schema. Run `node --expose-gc scripts/check-office-run.mjs --memory < board.json` on a real board export to recompute delivery and review digests and measure retained heap across repeated read-only passes. The measurement covers Node receipt processing only.


### Shared information and version control

The canonical public reference list is [shared/atlas.json](shared/atlas.json). Edit it on a branch, keep one record for each kind and name, run the release checks and review the Git diff before merging into main. Distinct tools can refer to the same guide. Revert a reviewed commit to restore an older catalog. The packaged list remains available during a network outage.

Open **Tools & references** to read main. **Sync from GitHub** checks the current revision again. The picker shows the revision and source, renders 30 rows at a time and adds provenance when you choose a reference for a draft. The server uses a fixed read-only public path. It validates the returned size, schema, allowed URLs and Git blob ID. A worker keeps one reference revision for five minutes, or the included fallback for 30 seconds. The reference status is available at `/reference-version.json`. Reading a reference confers no authority to run it.

Store changes to code, public prompts, shared guides and the non-sensitive catalog in Git. Keep private work, notes, agent context, approvals, history and credentials inside the authorized workspace. The public repository contains no live office snapshots. The workspace revision guard handles simultaneous edits and the message receipt prevents replay. Repeated active notes with the same scope and content are rejected. The system preserves prior drafts, revisions and historical records.


## Agent panels

The signed-in home page shows team panels. Use **Office floor** to return to the canvas. The workspace switcher shows coverage separately for each authorized workspace, even when names match.

1. Open **Roster** to see the lead, recommended specialists, eligible alternates, selection reasons and staffing gaps. Donna uses assignment scope, availability, skills, workload and approved work. A seat reserves no worker time. Resolve missing roles through Office managers or employee assignments.
2. Open **New project** to choose one home office and any contributors. Existing manager project labels are discovered automatically. The board preserves IDs independently of names once saved. A rename, move or ambiguous assignment pauses access for owner or co-owner review. Restricted rooms and their projects are excluded. Use workspace permissions for confidential information.
3. Choose **Plan with Donna**, confirm the panel, enter a goal and select the parallel assignments. Local planning creates a brief, the selected specialist tasks and a final QA task. Open a task to refine its checks, estimate, dependencies and affected paths. **Dependencies** shows the order. A failed prerequisite blocks its descendants. Unrelated work can continue.
4. **Work queue → Reserve ready work** claims slots in critical-path order, breaking ties by downstream work. The scheduler prevents double-booking owners and overlapping asset paths within a workspace. Four slots are available by default, adjustable from 1 to 32. Include affected paths before scheduling. Reservations alone do not call models.
5. Record an external work product manually or select a reserved task and choose **Run with Donna**. Review the model, scope and limits before confirming. A batch sends up to four separate requests in parallel to the selected provider. Each request has a 90-second timeout, a packet limit of 18,000 serialized characters and an output cap of the lower of 1,024 tokens and the connection limit. Each packet includes the relevant task and approved inputs from the same panel. Cross-panel dependencies convey approval metadata. Use handoffs to transfer work. Keep sensitive data out of briefs, evidence and artifacts.
6. Model responses become drafts. An editor records review evidence for a different assigned reviewer. Roles represent work assignments. The system records the signed-in editor's identity and does not authenticate individual agent personas. QA waits for the approved revisions of every input. A new revision or rollback requires review again. A rollback appends a revision. Branch names and commit IDs are provenance supplied by the editor. Restoring an entry leaves external files and Git refs untouched.
7. Offer the verified revision with risks and a next action. The sender retains ownership until acceptance. An offer lasts 72 hours. Decline, expiry, changed access or a new revision prevents transfer. The recipient sees the accepted revision and subsequent work.
8. **History** shows recorded actions, reported token totals, waiting time, rework and completion time. A comparison appears once two completed goals have matching specialties on the same panel. Mixed-panel batches report whole-batch usage. Provider billing and monetary limits remain with the provider. **Export board** downloads the current authorized view separately from the floor backup. Protect it as workspace data.

### Storage and recovery

Apply the ordered migrations in `drizzle/`. The two new tables isolate panel state and request receipts from the existing floor and conversations. Sign-in and reads project the rosters without starting jobs or seeding workspaces. The first successful edit persists the board. Limits include 500 tasks and 1.7 MB of serialized board state per workspace. Use references for large artifacts. Export regularly. The activity and run lists are rolling histories.

Use `GET /api/panels?workspace=<id>` for the current view and `POST /api/panels` for commands. Send the workspace ID, both revisions, a stable request ID and a command, as in the integration tests. The server rechecks access and both revisions before committing. Reuse the same ID and identical command after an uncertain response. For a 409, refresh and reconcile before applying a new edit. Never replay an unconfirmed provider call with a new ID. Inspect History and the provider's own log first. After a failed or interrupted batch, recover only unresolved items. Already returned drafts remain available.

The tests use real SQLite statements and simulated identity and provider responses. They cover race conditions, permissions, linked projects, task graphs, version invalidation, capacity limits, simultaneous dispatch, partial failure and scope revocation.


## Donna and the office floor

Choose **2.5D** to see raised rooms, desks and status lights. Switch to **Floorplan** for precise layout work or **Heatmap** to inspect recorded activity. Pan the grid and use the zoom buttons, wheel or pinch. Fit returns to the occupied area. The 2.5D view projects the same saved coordinates as the flat plan. An inverse transform maps pointer movements back to floor coordinates, so changing perspective leaves the layout intact.

Use **Add → Company**, then **Add → Office** to attach an office to that company. Departments can contain sub-departments. **Team** shows Donna above her five managers. Phones use a vertical reporting chart. Select a person to open their conversation, or choose **+ Sub-manager** under a lead.

| Office manager | Responsibility |
| --- | --- |
| Yap Convertor | Translate a rough brief and explain five useful terms |
| Design & Art | Own visual direction, materials, modeling and asset checks |
| Code & UI/UX | Plan implementation and review interactions and accessibility |
| Research & Evidence | Verify sources and tool support |
| Operations & QA | Coordinate dependencies and acceptance checks |

In **Office managers → Edit**, select a company or office, department, project label and responsibility. The first five roles are available in old workspaces immediately. Until assigned, each covers accessible offices. A company lead can cover its attached offices. A department lead is limited to that department and its descendants. A sub-manager cannot expand a supervisor's scope. A project label helps route work and separates conversations. It does not grant access. The server checks workspace permissions, company links, department ancestry, manager IDs, assignments and conversation scope. Restricted areas are a visual convention for workspace members. Use separate access-controlled workspaces to segregate confidential data.

The canvas pans freely. Each workspace currently holds up to 80 combined companies and offices, 500 agents, 500 notes and 100 direct reports across the five managers. Sub-managers report directly to a lead. The manager roles share the configured model connections and run only when asked.

### From a rough idea to a manager

1. Open **Yap Convertor** in Daftar. Try the rickshaw example or enter a rough brief. Check the quantities, exclusions, V1, V2 and bracketed suggestions.
2. Pick Donna or a lead. Review the draft in the destination conversation. This step uses the local dictionary. No model request or work order runs on import.
3. **Tools & references** searches 350 catalog summaries, 22 skill routes, 14 runtime tool entries and 12 project guides. Attach a reference to a draft to request verification. The catalog describes available sources. It does not establish which tools are installed on a particular machine.
4. To get a model reply, select a connection and send explicitly. In-memory drafts stay separate by workspace and manager while the page is open. Copy unsent work before leaving the page. Restore saved threads from History. Reassigning a manager may require starting a new conversation.
5. Review the manager's reply and prepare a handoff to Donna. Office edits still require review. An office chat never starts a VPS job on its own.

### Backend and verification

The existing D1 workspace JSON holds optional `officeManagers` and `subManagers` arrays and optional `parentCompanyId` on an office. No schema conversion is needed. Threads use a server-generated manager and scope prefix. Requests reuse their receipt on a retry. Manager prompts include an allowed subset of office data and exclude personal memories. Donna can coordinate across the workspace. The web UI and Worker both validate assignments.

Run `npm test` and `python3 -B tests/bridge_test.py`. The local tests simulate provider responses and exercise all 105 manager routes concurrently, the same requests retried, invalid parents and cycles, locked and reassigned offices, stale edits, separate histories, responsive SVG layout, projection math and 660 local translation combinations. These tests do not measure live service capacity or paid model performance.

## Implemented

- Pan/zoom office canvas, editable and duplicate workspaces and offices, departments and sub-departments, agent transfers and visiting employees.
- Agent popups and statuses, editable dashboards, manual/sample spend and output series, heatmap, movable chat, sticky notes and todos, JSON backup/import.
- Cloudflare Worker + D1 persistence, optimistic save revisions, account authentication from Sites identity headers, server-enforced workspace roles.
- Account-scoped AES-256-GCM credential vault. Encryption key is a Sites runtime secret, never committed. Tokens are never returned, exported, placed in localStorage, or supplied to models.
- OpenAI Responses, Claude Messages, and OpenAI-compatible custom model APIs. Model ID and output caps editable without re-entering keys.
- Saved account/workspace chat conversations and user-curated memory; bounded context; safe text rendering; explicit approval of proposed office edits.
- Vast.ai existing-instance listing and explicit start/stop; deduplicated job and provider requests. No instance creation or deletion.
- Workspace-bound Donna VPS pairing, host policy review, job submission and job status. The Python adapter supports the native Atlas headless runtime and existing custom runners.

## Provider setup

Open Connections, add the provider, paste a platform API key, set the exact model ID your account supports, and save. Test requests a model/instance listing or bridge health. Chat and execution use your provider's billing. Browser sign-in/session tokens and ChatGPT/Claude subscription cookies are not supported.

## Data and permissions

The Site starts owner-private. Adding a workspace collaborator does not invite them to the Site; also grant access using Sites sharing. Owners/co-owners manage workspace roles; editors can change the office; operators can chat and dispatch their own bridge jobs; viewers can read. API credentials, conversations, and memory remain private to the individual signed-in account. Restricted rooms are visual treatments, not a separate authorization boundary.

Workspace JSON backups exclude credential vault records and cloud chat/memory; chat history has a separate export. Initial spend, output and activity are clearly labeled samples. Provider token usage is recorded with chat messages. Planning budgets do not set provider billing limits. Vast instance results are live after connection; workstation status remains manual. Open Connections → Jobs → Check status to retrieve a native summary and usage. Receipts include a short title from the task, identifiers and last reported state. Output stays on the host until requested. Deleting a connection also removes its receipts from the Site. Host data and permissions are managed separately.

## Connect an existing Atlas VPS

1. Open Connections → Connect VPS in the desired workspace. Download 'donna-bridge.py' and transfer it to the trusted runtime host. The download is the same file that the integration suite exercises.
2. From the VPS terminal run the workspace-specific setup command shown in the app with Python 3.10 or later. The account must have access to the local native control token file, typically '/opt/daftar/deploy/secrets/control-token'. Keep its file permissions private. Setup queries loopback port 8788 for office inventory, model assignments and worker state.
3. Select the active company, office, employee and a configured provider. For Ollama, select an assigned local model. Cloud inference requires explicit opt-in on the host, a model, per-job limits and verified rates. Native provider credentials stay on that host. Inference jobs use no shell or desktop tools. To use an existing custom executable, see the environment settings in the adapter.
4. Setup creates '~/.config/donna-bridge/config.json' in private storage and prints a dedicated token for the Site. The second command starts the bridge on 127.0.0.1:8765 in the foreground. Use a service manager with the same account and configuration for unattended use. Route a trusted HTTPS hostname to that loopback address and forward Authorization and Idempotency-Key. Do not publish the native API or log authorization headers. Optional 'DAFTAR_RUNTIME_PORT' and 'DONNA_BRIDGE_PORT' override the loopback ports.
5. Paste the dedicated token and HTTPS address into the Site's VPS setup form. Verify & save checks the authenticated health response and workspace binding before encrypting the credential. It never changes worker state. Host workers must be enabled independently to execute queued jobs.
6. Review the host and limits before approving any real work. An unconfirmed receipt may already be running. Check the saved receipt and native job log before submitting again. The adapter recovers status from the native company and SHA-256 of the request UUID. It never repeats an uncertain dispatch. Use a separate configuration path and job directory for separate bindings.

## Development

Requires Node 24 for the local SQLite adapter and Python 3.10+ for integration testing. No third-party packages are needed.

```
node scripts/build.mjs
node scripts/validate-artifact.mjs
npm test
python3 -B tests/bridge_test.py
```

Managed preview runs via Sites preview and scripts/dev.mjs. It simulates identity and uses a separate ignored SQLite database. Credential storage is disabled in preview. Production always requires Sites identity; preview identity and SQLite code are excluded from the Worker bundle.

## Deployment

Set the project ID in `.openai/hosting.json` to your own private Sites project before deploying. The public checkout uses placeholder host names. For a standalone translator, replace `https://translator.example.com` in `web/app.js` with its exact origin and `https://daftar.example.com` in `web/yap.js` and [Translator.html](../yap-convertor/Translator.html) with the office origin. Use the embedded translator to work without a second host. Keep preview on a trusted local machine. It simulates identity.


The source manifest declares the project and D1 binding. Build emits a single ESM Worker containing local page assets plus schema-only D1 migrations. Publish with the native Sites workflow. Keep the VAULT_KEY runtime secret stable; changing it makes stored credentials unreadable. Back up/rotate credentials through the provider and vault deliberately.

## Validation

Focused backend tests cover account isolation, role enforcement, optimistic revisions, ciphertext storage, endpoint validation, memory scope, model requests and history, token exclusion, proposal validation, explicit Vast controls, request deduplication and provider-error redaction. Local UI QA covered department creation, visiting-agent transfers, duplication, handoffs, insights and persistent memory. Live provider calls require the owner's API keys and were not exercised during authoring.
