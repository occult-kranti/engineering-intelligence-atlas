# Donna Office Kit

Office Kit gives the infinite office canvas one reusable entry point for companies, offices, departments, specialist desks and scoped Donna assistants. It preserves the top-view office metaphor while routing changes through the existing native controls.

The kit separates a saved definition from running work. Creating an employee does not start a model process. Creating a department does not authorize its assistant to spend money, use tools or publish changes. Live work continues to use the existing job, authority, budget and session controls.

## Elements and their actual behavior

| Element | What the owner can save directly | What happens next |
| --- | --- | --- |
| Company | `create_company` with a name only. The native core allocates a new ID and seeds Main office, Engineering, Research, four scoped assistants and six specialist definitions. | Review the team and layout. Link a repository separately, with the intended owner/account visible. |
| Office | `create_office` inside one selected company. It creates a fresh office and its permanent assistant. | Review rooms in Office blueprint. |
| Department | `create_department` inside one selected office. It creates a fresh department and its permanent assistant. | Assign reviewed skills and place the department's room. A parent-department relationship is prepared as a reviewed proposal. |
| Specialist desk | `hire_employee` with a fresh identity, name, role, explicit scope and an empty skill list. | Assign reviewed skills in People and place the desk in Office blueprint. The kit does not pretend an unplaced employee already has a saved desk position. |
| Sub-Donna | Reuse the permanent assistant of the selected company, office or department. | Prepare a role-configuration draft or open the exact assistant in Donna & sub-Donnas. No second scope owner is hired. |

Direct native creation currently produces **default active definitions**. The kit does not label them as paused. Its creation commands contain no job, schedule, provider, tool, grant, budget, repository or account fields. No work is requested by the kit.

The native company command can reuse an existing company when given the same canonical repository URL. To avoid presenting that behavior as a fresh copy, Office Kit never includes a `repoUrl` or an owner-supplied `id` in its direct company command. It also verifies that the returned identity did not exist in the complete pre-command inventory.

## Short workflows

These paths start with the relevant office or object already selected on the canvas. Custom field selections add interaction steps; the kit does not hide those choices or silently choose a different company.

| Intent | Primary controls |
| --- | --- |
| Add a department | **Office Kit → Department → edit name → Review → Create department**. The existing office selection supplies the destination. |
| Prepare a structural duplicate | **Office Kit → Duplicate structure · selected object → edit name → Review → Send proposal to Donna draft**. The selected object's source identity remains explicit. |
| Add a specialist definition | **Office Kit → Specialist desk → name and role → Review → Create specialist**. Placement remains a separate saved layout operation. |
| Configure a scoped Donna | **Office Kit → Sub-Donna → Review → Send proposal to Donna draft**, using the currently selected scope. **Open Donna & sub-Donnas** navigates to its existing assistant identity. |
| Continue a confirmed creation | **Open Office blueprint** or **Open company relationships** carries the confirmed new entity ID to the host, which resolves its current scope before navigating. |

The selected-object shortcut recognizes permanent assistants and routes them to management instead of offering to duplicate an owner. The panel has three visible stages—Choose, Configure and Review—and shows the exact destination, native scaffold and proposal status before dispatch.

## Structural duplication is a reviewed proposal

There is no native atomic clone transaction or create-paused transaction. Office Kit therefore creates a **Donna draft**, rather than issuing an optimistic sequence of mutations. The draft has not been sent to a model or applied to the workspace.

The structural template includes only:

- The selected company, office, department subtree or specialist.
- Names and specialist role descriptions.
- In-scope parent relationships expressed with local proposal references such as `new-1`.
- Source IDs as review references, never as destination IDs.
- A marker to reuse standard company director definitions when the native scaffold already creates them.

Automatic scope assistants are reused from the new native scaffold and are not cloned as extra staff. Child companies, skill assignments and saved room coordinates are not copied. Skills can be selected and adapted through the existing reviewed registry and People controls.

Jobs, schedules, credentials, repository and account links, authority grants, budget approvals, service contracts, private history and handoffs are excluded. The planner does not read these snapshot fields. It treats names, roles and source references as quoted data.

Donna's subsequent review must allocate fresh identities, reuse automatic assistants and native seeds, inspect each native result, and stop on an unconfirmed outcome. New duplicate scopes should be paused before a worker receives them. Company creation requires the owner UI; recorded `team.manage` authority can support scoped office, department and staff actions, but it does not grant `create_company` to a sub-Donna. Parent relationships do not themselves confer authority.

No draft is presented as a backup, account clone or full company recovery. Existing backup verification and session handoff procedures continue to govern those operations.

## Reusable visual tools

The kit's auxiliary catalog routes to existing host surfaces; it does not draw decorative controls that appear to save records.

| Catalog item | Existing surface |
| --- | --- |
| Room & desk placement | Office blueprint |
| Whiteboard | Workspace whiteboard |
| Decision table | Decision room |
| Knowledge note | Donna Brain |
| People & skills | Employees & hiring |
| Donna & sub-Donnas | Scoped assistant crew |

These navigation links remain usable in a read-only preview. Creation and proposal callbacks require a connected writable owner context and reject member projections even if a host accidentally marks them writable. The destination surfaces retain their own access checks.

## Host integration

The pure catalog, planner and receipt verifier live in `desktop-shell/src/renderer/freeflow/office-kit.ts`. The lifecycle-aware DOM panel lives in `desktop-shell/src/renderer/freeflow/office-kit-panel.ts`.

```ts
mountOfficeKit(host, {
  context: () => ({ snapshot, focus, selection, writable }),
  onDraft: text => addToDonnaDraft(text),
  onCreateCommand: command => workspaceCommand(command),
  onOpen: async (target, confirmedSelection) => {
    // If supplied, resolve the entity in the fresh native snapshot and navigate
    // its actual company/office/department before opening the existing surface.
  },
});
```

The controller exposes `refresh()`, `begin(element?, mode?)` and `destroy()`. The host refreshes the panel when scope changes or new native state arrives. A refresh during a pending creation is deferred until its result is handled, because the host can render a returned snapshot before its command promise resolves.

The host must throw for queued or failed mutations. A returned snapshot is accepted as creation evidence only when its `lastAction` identifies a fresh record, its name and scope match the reviewed command, and the automatic assistant belongs to that new scope. A company receipt must include the fresh Main office, top-level Engineering and Research departments, all four scoped assistants and the six actual native specialist seeds, including their default roles and skill references. Missing children, reused identities, unexpected parent links or a partial team cannot be presented as a confirmed standard company. A directly hired specialist must confirm the requested empty skill list.

The panel retains the confirmed identity for continuation. A user moving from company A to B while awaiting a result cannot silently redirect the next action to B.

## Bounds and failure behavior

The planner requires complete company, office, department and employee inventories. Missing arrays are unknown coverage, not empty inventories. Empty arrays are valid for a fresh workspace. Input limits follow native registry bounds; interactive lists show at most 80 options while preserving an explicit canvas selection.

A structural proposal has at most 48 records and 9,000 UTF-8 bytes. Larger structures must be narrowed to an office or department; they are never silently truncated and described as complete. Names and roles have native-sized UTF-8 limits, and control/bidi characters are rejected. Duplicate default names leave byte room for the “copy” suffix without splitting a Unicode code point, so an already-valid source name remains a valid default. Labels and draft previews are rendered as text, not HTML.

The review key covers the requested fields, source names and roles, source scope IDs and lifecycle states, and destination identity/status. It detects source deletion, retirement, movement or renaming after review. This key is a local UI staleness check; it is not cryptographic attestation and does not replace native authorization.

Native creation commands are not idempotent by request ID. The panel permits one action at a time and latches any started-but-unconfirmed creation. It does not resend after a timeout, queued acknowledgement, rejected response or mismatched identity. Creation and draft submission stay disabled for that panel after uncertainty; an explicit inspection link remains available. Reopening a form does not erase the latch. No automatic rollback, deletion, retry or extra assistant creation is attempted.

Disposal removes handlers and ignores late promise completion. The panel owns no timers, network polling or document-wide event listeners.

## Verification

`desktop-shell/tests/office-kit.test.ts` exercises native command allowlists, complete inventories, member gating, byte limits, source relationship validation, hierarchy cycles, bounded proposals, cross-kind identities, stale source movement and confirmed creation receipts.

`desktop-shell/tests/office-kit-panel.mjs` exercises the DOM flows, exact native and draft callbacks, pending refresh, concurrent scope changes, double submission, queued/timeout uncertainty, source changes, disposal and accessible form names. It uses the actual compiled renderer modules in JSDOM. These checks prove behavior and structure; they do not certify visual layout, contrast or installed Electron/VS Code behavior.

```sh
cd desktop-shell
./node_modules/.bin/tsc -p tsconfig.renderer.json
./node_modules/.bin/vitest run tests/office-kit.test.ts
node --test tests/office-kit-panel.mjs
```
