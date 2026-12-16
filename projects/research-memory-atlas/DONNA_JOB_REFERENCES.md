# Donna job reference documents

This enables reference grounding in the native provider worker, not hosted chat. The native desktop queue has a read-only Preview job references action for existing jobs; it displays current reference metadata only, not the full prompt or dispatched context. On a successful run the existing job artifact has a metadata-only receipt, not a copy of the documents. Company-wide Brain, generic legacy knowledge, hosted Brain, and explicitly transferred knowledge do not surface these job-only records.

## Configure an office deliberately

Use the existing authorized `add_knowledge` native command. Prepare approved company and department docs before opting in; adding the first marked row opts the company in. The worker uses the company from the admitted job, not the employee’s home entity. A company job needs its company doc. A department job needs that doc and its own active department’s doc. The department record is not inherited by siblings, parent departments, employees sitting in another office, or company-wide chat. No reference source is opened by the selector.

For each approved, credential-free Markdown brief, calculate SHA-256 of the exact UTF-8 body, then encode the following as the record’s `summary`; the complete JSON must fit 3,900 UTF-8 bytes. The outer command has `action: "add_knowledge"`, the authorized `companyId`, a descriptive `title`, and `artifactUri: "daftar-job-reference:v1:company"` or `"daftar-job-reference:v1:department:<departmentId>"`.

```json
{
  "kind": "daftar-job-reference",
  "schemaVersion": 1,
  "companyId": "<companyId>",
  "departmentId": null,
  "version": "v1",
  "source": "Owner-approved release brief; provenance identifier",
  "expiresAt": "2099-01-01T00:00:00.000Z",
  "sha256": "<sha256 of exact body>",
  "body": "Replace this with approved project facts and source anchors."
}
```

For a department summary, replace `null` with the exact department ID. Use a real review deadline, not the example date. Write facts, decisions, constraints, source anchors, and unresolved questions; do not put secrets, new tool permissions, or unrelated material in a brief. Use the server-assigned creation time; latest effective row wins, exact timestamp ties block, and a bad newer row never falls back to old content. Append a new version rather than overwriting or removing old evidence.

The document identities are pinned in the attempt’s context and rechecked before cache reuse, provider dispatch, and managed effects. The receipt names scope, record ID, version, source, timestamps, and SHA-256; it confirms bytes supplied, not factual accuracy. Missing, invalid, expired, ambiguous, or wrong-scope refs block configured jobs. An unconfigured legacy company retains legacy behavior and is explicitly labelled. There is no persistent separate rollout switch: removing all markers by out-of-band restore would revert to legacy, so retain them and replace expired versions. No existing company records were migrated by this branch.

See [the design investigation](DONNA_JOB_GROUNDING_RESEARCH.md). Later work includes an authenticated authoring screen, explicit rollout state at native admission, a per-claim citation checker, and a source-backed evaluation of grounding versus baseline.
