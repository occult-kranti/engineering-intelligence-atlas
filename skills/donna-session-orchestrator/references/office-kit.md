# Reusable office elements and scoped Donna work

The implementation contract is `desktop-shell/src/renderer/freeflow/office-kit.ts`.
The connected owner UI is `office-kit-panel.ts`; the canvas host is `chrome.ts`.
Read `organization/Donna-Office-Kit.md` for the concrete controls and native
semantics. This workflow does not add an execution adapter or a new permission.

## Reuse the right element

| Element | Saved meaning | Native entry point |
| --- | --- | --- |
| Company chair | Company identity and its standard organization | Owner `create_company` |
| Office | An office within one company, with its permanent assistant | `create_office` |
| Department room | Department identity within an office | `create_department` |
| Specialist desk | Employee definition, then explicit room placement | `hire_employee`, `place_employee` |
| Sub-Donna | The permanent assistant already attached to the chosen scope | Inspect crew and review its existing authority |
| Whiteboard | Saved links to owners, goals and work | Existing whiteboard editor |
| Knowledge note | Company memory with provenance | Donna Brain |
| Decision table | A scoped decision panel | Existing decision room |

Company, office and department creation already supplies scope assistants.
Company creation also seeds the standard office, departments and director
definitions. Inspect the returned native records before proposing more staff.
Do not create a second assistant for the same scope merely to match an image.

Owner creation is distinct from delegation. The native employee-command wrapper
admits team management only with an applicable grant; it does not admit company
creation. A sub-Donna can prepare a company proposal for the owner. It cannot
promote that proposal into an owner command or expand its own grant.

## Prepare a structural copy

1. Bind the actual source identity and destination company, office and optional
   department. Reject ambiguous identities, invalid parent relationships and
   scope changes. Keep a reviewed source revision with the session handoff.
2. Build a bounded proposal using Office Kit's allowlist. Copy reviewed names,
   roles and structural parent relationships into new definitions. Allocate
   fresh native identities from confirmed results. Assistant identities are
   supplied by the new scope's native seed.
3. Keep credentials, authority grants, contracts, budgets, jobs, schedules,
   conversations, private history and handoffs with their original records.
   Review skill assignments separately; a title or copied role is not authority.
4. Review the proposal in Donna's draft. Sending a proposal into the draft has
   not sent a model request or saved a copy. The current module deliberately
   does not offer an atomic whole-company clone: no such native transaction
   exists. Apply only the owner's accepted bounded steps through existing tools.
5. Reconcile every step with the current inventory and native receipt. Preserve
   partial completion and uncertain outcomes for review. Never retry an
   unconfirmed create automatically; it can produce a second identity.

A company associated with an existing repository may be reused by the native
core. Office Kit's fresh-company command therefore omits a repository URL.
Review repository association separately after fresh identity is confirmed.
New native definitions use their existing default active state. A copy proposal
can request paused setup, but do not call the result paused until the relevant
pause commands have been acknowledged.

## Interpret desktop states

Availability, work, review and runtime evidence are independent fields. A desk
can be Off while a saved result still Needs review. An On desk may be Ready,
queued, blocked by a paused scope, or waiting for a runtime. Completed work is
not equivalent to approved output. A missing worker receipt is unknown
connectivity; it is not an Off power state.

Pausing an employee uses native pause semantics for its eligible jobs; a request
already sent to a provider may still finish and incur usage. Resuming the
employee does not automatically resume previously paused jobs. Inspect Jobs
for those records and apply the existing explicit job action when authorized.
No desk control starts, rents, restarts, stops or destroys a GPU or instance.

## Keep the interface coherent

Use the existing infinite canvas, company chairs, saved rooms and desks, one
contextual inspector and movable Donna panels. Reuse the current palette and
flat architectural components. Preserve all registered surfaces and keyboard
navigation. Keep node and relationship rendering bounded; do not create a
separate unbounded widget for each job event.

Aim for at most three to five navigation/confirmation actions for common tasks.
Do not add steps simply to reach that number: selecting a desk and pausing it
can take two actions. Name, role and scope entry are user input, not automatic
hidden choices. Advanced hierarchy copies need a reviewed proposal and can
require more input than a fresh record.

Every checkpoint identifies what was proposed, created, placed, delegated,
queued, running, reviewed or unavailable. Attach exact record IDs, source pins,
native receipts and remaining acceptance checks for the next session.
