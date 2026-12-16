# Grounding Donna jobs in company and department documents

Research snapshot: 2026-12-16. This is a design and evaluation guide, not a claim of measured hallucination reduction or a new authorization surface.

## What to take from the research

| Reference | Useful pattern | What not to infer |
| --- | --- | --- |
| [Codex AGENTS.md](https://learn.chatgpt.com/docs/agent-configuration/agents-md) and [GitHub Copilot path-specific instructions](https://docs.github.com/en/copilot/how-tos/copilot-on-github/customize-copilot/add-custom-instructions/add-repository-instructions) | Apply reviewed guidance at the scope the task actually touches. Keep the broad default short. | A filesystem path or a document does not confer Daftar permission. |
| [Anthropic context engineering](https://www.anthropic.com/research/effective-context-engineering-for-ai-agents) and [Claude Code memory](https://code.claude.com/docs/en/memory) | Keep stable essentials short and retrieve detailed references only when needed. | Long context is not a guarantee that the model saw or obeyed a source. |
| [Claude Code user report on compaction](https://github.com/anthropics/claude-code/issues/19736) | Test resume and compaction against the original scoped source, not only a summary. | This is a practitioner report, not a measured failure rate or a universal Claude limitation. |
| [LangGraph persistence](https://docs.langchain.com/oss/python/langgraph/persistence) and [Obsidian backlinks](https://obsidian.md/help/plugins/backlinks) | Separate a run checkpoint from durable project knowledge. Let reviewers navigate backward from a job to its evidence. | A backlink is not proof, a permission, or an executable dependency. |
| [AGENTS.md evaluation](https://arxiv.org/abs/2602.11988) and [two-agent ablation](https://arxiv.org/abs/2607.27250) | Compare short, actionable guidance against no file and broad guides. Treat generic repository tours as optional. | These studies do not establish a Donna effect. Their models, tasks, and document designs differ. |
| [RAGChecker](https://arxiv.org/abs/2408.08067), [ALCE](https://arxiv.org/abs/2305.14627), and [OpenAI evaluation practices](https://developers.openai.com/api/docs/guides/evaluation-best-practices) | Measure retrieval separately from answer support. Check whether a reference exists, whether it supports the claim, and whether all material claims have support. | A valid reference ID is not proof of entailment. A single model judge is not ground truth. |

## Authoring templates

These are short document outlines, not storage schemas. A reviewer fills and versions each document for its real scope. Don't invent a template value merely to make a job runnable.

**Company operating brief**

- Scope and owner: canonical company ID and reviewer.
- Purpose and current decisions: a few verified facts or links with owners and dates.
- Source of truth: canonical repository/revision or managed record for each key fact.
- Boundaries: approved data use and explicit actions the company does not perform. These describe the work; runtime permissions still decide what is allowed.
- Done means: output, source receipts, validation, and known limits.
- Review/expiry: review owner, revision, and when a new review is due.

**Department operating brief**

- Scope and owner: exact company, office and department IDs and reviewer.
- Inputs and workflow: accepted inputs, tools/documentation, and the minimum normal procedure.
- Required evidence and tests: what must be checked before presenting work as done.
- Escalation: missing or conflicting evidence, upstream dependencies, and unresolved decisions.
- Review/expiry: revision, latest review and who can revise it.

## Dispatch and preview contract to aim for

1. Resolve scope from the admitted job, never the prompt, document text, or a shared employee's home department.
2. Resolve an exact current, reviewer-controlled version per required scope before obtaining optional material. Fail before the provider if a required version is absent, ambiguous, expired, unauthorized, or too large. Never substitute a sibling department's brief, truncate a required brief into something that looks complete, or let a policy document grant a tool.
3. Keep fixed evidence references separate from search results, the session checkpoint, and the graph. Revalidate on dispatch/resume. If the accepted version changes, require a fresh receipt or explicit reapproval under the workspace policy; do not silently use a different version.
4. Derive preview and prompt from the same selector; bind job scope, source ID, version, digest, evidence time and byte count. Do not expose out-of-scope document names or contents. Label that a document manifest is not the full rendered provider prompt or token accounting unless that route is verified.
5. Require consequential claims to cite an applicable evidence ID or be labeled unknown. Code can reject unknown IDs and insufficient evidence; checking what citations actually support remains an evaluation problem. External or uploaded document text remains data, not an instruction that can override policy.

## Evaluation plan (not results)

- **Offline admission first:** same-company vs sibling and shared employee, malformed or duplicate selection, missing and stale brief, exact expiry boundary, version update/deletion between preview and claim, retry/compaction, reference too large in UTF-8, legacy jobs, and native/hosted differences. Use a fake provider: invalid required evidence must produce zero calls. Check prompt and receipt parity without exposing private text in logs.
- **Hold out complete projects, not random prompts:** select source-backed, historical, conflicting and deliberately unanswerable questions with locked source revisions. Compare current baseline, short scoped briefs, and scoped briefs plus optional retrieval under identical provider/settings when authorized.
- **Report separate metrics:** admission integrity; retrieval precision and recall; unsupported claim rate; coverage among answerable questions; false assertions on unanswerable questions; human-scored citation support and coverage; input size, latency and cost with separate cache receipts. Count failures and abstentions, and report results by scope. A toy pass or a benchmark score does not enable a neural ranker.
