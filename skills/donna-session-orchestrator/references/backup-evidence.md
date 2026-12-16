# Backup reuse evidence

Keep the candidate archive read-only. Identify the expected source and snapshot,
required nonempty scopes, separately captured source manifest, independently
recorded manifest hash and the provenance of that trusted record.

The local gate is `tools/backup_verify.py`; its exact new schema, supported
profiles and limits are in `tools/BACKUP_VERIFICATION.md`. Review those contracts
before using the tool. This implementation is new; do not describe it as recovery
of the unavailable historical patch or as a prior verification of this archive.

Require all of these conditions for its narrow content-equivalence result:

- Complete supported container integrity, including a validated gzip trailer
  and physical end, strict tar endings or complete ZIP member verification.
- Every decoded regular file has the exact expected path, byte size and SHA-256,
  and the archive contains the exact source regular-file set.
- Every explicitly required scope contains nonempty regular-file content.
- The manifest pin, source identity and snapshot identity match independently
  established evidence. An inventory generated from the archive is circular.

An archive's self-hash can match truncated bytes. A reused archive can retain the
same count while contents differ. An empty `all(...)` result can hide missing
media. These are explicit regression cases, not sufficient acceptance checks.

Unsupported container profiles, missing provenance, absent files and incomplete
coverage remain blocked or unverified. Preserve the original artifact and
report the exact reason and next evidence needed. Do not extract, restore,
replace, delete or contact infrastructure as part of this review workflow.
A matching content inventory does not establish malware absence, source
completeness, permission/ownership restoration or successful application recovery.
