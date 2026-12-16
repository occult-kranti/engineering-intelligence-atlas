# Research Director Desktop Shell

## Reviewed source status — December 15, 2026

The [Donna chat-control runbook](../organization/Donna-Chat-Control-and-Operations.md)
describes scoped ChatGPT/Claude sessions, per-department jobs, version pins and
session handoffs. The existing Settings popup now includes **Chat control &
session handoff**. A live chat connection and an authorized worker are separate
from saving connection metadata.

This branch is source remediation, with [recorded verification and remaining
release gates](../reports/security/2026-12-15/README.md). The packaging commands
check `security/release-gates.json` and currently stop on unresolved vendor
binary reputation, one packaging dependency advisory and installed/native
acceptance gaps. They do not offer an override flag. Building source or pushing
a review branch does not clear those gates.

## Current company workspace (v0.3)

The desktop now includes a company and office workspace backed by the Rust `native-core/` executable. It provides a verified public GitHub registration flow, repository inventory, specialist assignments, roadmap state, persistent companies/offices/departments, Donna and shared assistants, an employee lifecycle, a bounded job queue, schedules, cache metadata, knowledge handoffs and an event ledger. The Electron renderer remains in place; a full Tauri migration is a later evaluation.

Build the native executable before launching or running the complete test suite:

```bash
npm ci --ignore-scripts
npm run build:native
npm run build
npm test
npm start
```

`build:native` requires Rust 1.89+ and uses the committed Cargo lockfile. Packaging includes the matching host binary and company seed files. Company and office state is written under Electron `userData/company/`; no repository files are changed by workspace controls. The GitHub employee checks public repository metadata and its compact branch reference before marking registration complete. Account import creates dedicated companies from actual public GitHub metadata.

The local worker runs one provider job at a time only while the owner enables it or explicitly runs the queue. Cloud jobs require a saved key, an explicit model, positive user-supplied pricing and authorized budget limits. Provider-call reservations survive cancellation and expired leases; estimates remain labeled until reconciled. A persisted employee or schedule is not a claim that a model runs while the desktop is closed. See [the native core protocol](../native-core/README.md) and [the Office contract](src/shared/office.ts).

Independent Electron desktop shell for the Research Director product. It packages
the app's static atlas for fully offline browsing, connects to the hosted,
authenticated Director runtime for full cloud-backed projects, and adds
local-only system/model capabilities (hardware inspection, Python venvs,
reviewed Hugging Face model downloads).

This project is intentionally separate from `../site-source` (the web
app + backend). It only **reads** the app's build output via the sync script.

## Architecture

```
src/
  shared/contract.ts     IPC contract: channel names + DTO types (authoritative)
  main/                  Electron main process (Node, CJS)
    index.ts             bootstrap + session hardening
    windows.ts           shell window + WebContentsView content isolation
    ipc.ts               desktopBridge IPC handlers (main-side validation)
    urlValidation.ts     runtime/external URL policy
    paths.ts             containment + repo-path safety
    systemInfo.ts        CPU/RAM/OS/disk/GPU (nvidia-smi, honest unknowns)
    catalog.ts           reviewed catalog validation + requirement gates
    downloads.ts         pinned HF downloads, resume, size/SHA-256 verify
    venv.ts              python3 -m venv under userData only
    jobs.ts              bounded job history + rotating JSONL event segments
    settings.ts          persists ONLY the non-secret runtime URL
    vault.ts             safeStorage credential vault (encrypted blobs only, fail-closed)
    providers.ts         OpenAI/Anthropic adapters via pinned AI SDK (ai@6), maxRetries: 0
    ollama.ts            optional Ollama loopback detection + generation (127.0.0.1 only)
    projects.ts          local squad projects: store, run engine, budgets, artifacts
    senderGuard.ts       strict IPC sender validation (shell window + file:// only)
  preload/index.ts       contextBridge bridge (v2); file:// pages only
  renderer/              local chrome/launcher page (no Node, sandboxed)
models.catalog.json      reviewed models (from research/reviewed_models.json)
models.catalog.schema.json
SECURITY.md              credential threat model + user responsibilities
scripts/sync-atlas.mjs   copies ../site-source/dist/public (or --src) into resources/atlas/
tests/                   vitest unit tests (fake executors/providers; no real venvs/downloads/API calls)
```

### Process and bridge model

- The **chrome window** loads `dist/renderer/chrome.html` over `file://` with a
  preload that exposes the versioned `desktopBridge` (v3). The preload
  additionally refuses to expose anything on non-`file:` pages.
- **Remote runtime and offline atlas** run in a `WebContentsView` with **no
  preload**, so remote pages cannot reach any desktop IPC. A local toolbar
  above the content view provides **Back to launcher** and **Open in browser**.
- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`
  everywhere; no remote module; no TLS certificate bypass; no `shell: true`;
  the only child processes are fixed-argument `execFile` calls
  (`python3 --version`, `python -m venv`, `pip install huggingface_hub==<pin>`,
  `nvidia-smi --query-gpu=...`). Static tests enforce all of this.

### Destinations

1. **Offline atlas** — packaged static SPA from `resources/atlas/`
   (populate with `npm run sync-atlas`). No network use by this shell.
2. **Online runtime** — validated URL (HTTPS, or HTTP for loopback dev hosts
   only), normalized, opened in the isolated content view. Only the non-secret
   URL is persisted (`userData/settings.json`); credentials never touch the
   shell. TLS failures fail closed.
3. **System & Models** — local panel: hardware report, venv creation
   (explicit confirmation, containment-checked under `userData/venvs`, never
   activated, never used to run repo/model code), and reviewed model downloads.
4. **Local Projects** — text-only specialist squads (Director / Research /
   Build / Review, or your own nodes) executed from a goal, using your own
   OpenAI/Anthropic key or a local Ollama. Hard per-run and per-node budgets
   (max tokens / max minutes / max USD with your price rates), pause/resume/
   cancel, and artifacts with provenance persisted under `userData/projects/`.

### API keys (credential vault)

- Keys are entered into password fields, sent once over local IPC, encrypted
  with the OS keychain via Electron `safeStorage`, and stored only as
  encrypted blobs under `userData/vault/`. If OS encryption is unavailable the
  shell fails closed and refuses to store keys.
- No API ever returns key material (not even a last4); status is booleans +
  timestamps only. Revoke deletes the blob. Provider errors are sanitized so
  keys cannot leak through messages, logs, job events, or artifacts.
- Read **SECURITY.md** for the rooted-device / unlocked-keychain threat model
  and your responsibilities.

### Providers and models

- OpenAI and Anthropic generation goes through the pinned Vercel AI SDK
  (`ai@6.0.333`, `@ai-sdk/openai@3.0.144`, `@ai-sdk/anthropic@3.0.143`) with
  `maxRetries: 0` — no hand-written chat client, no automatic billed retries.
- Model selection is from a **live** list call (`GET /v1/models`) or an
  explicit model id you type; there is no bundled/fake model list.
- **Ollama** is optional and loopback-only (`http://127.0.0.1:11434`):
  detection + listing of models you already downloaded via `GET /api/tags`,
  and text generation via `POST /api/generate`. The shell never installs or
  starts Ollama, never pulls models, and refuses remote Ollama hosts.
- Local Projects never executes code and never writes outside
  `userData/projects/` and the selected provider API.


### Model catalog and downloads

- `models.catalog.json` entries carry an explicit `availability`:
  - `available` — reviewed and downloadable after human confirmation.
  - `unavailable` — verified metadata but gated (e.g. FLUX.1-schnell,
    `gated: auto`): needs your own Hugging Face account approval; HF publishes
    no anonymous per-file SHA-256 for it. One-click install is disabled.
  - `quarantined` — requires remote/external code (TripoSR, TRELLIS.2):
    research-only reference entries; download and run are disabled, and
    `remoteCodeRequired` is `true`. This shell never runs `trust_remote_code`.
- Downloads use fixed official `https://huggingface.co/resolve` URLs pinned to
  the catalog's 40-hex commit SHA and the exact reviewed `files[]` set (no live
  tree listing is trusted). Redirects are followed manually against a host
  allow-list. Resume uses `.part` files + HTTP Range; completed files are
  size-verified always and SHA-256-verified whenever HF publishes the hash.
  Artifacts are never executed.
- Downloads hold an exclusive destination lock, validate the returned byte
  range, enforce the reviewed size while streaming, and verify the bytes on
  disk before publication. Links and special files are refused. Cancellation
  prevents publication, including cancellation on the final chunk. Existing
  final files that fail verification are preserved. Stale locks after a crash
  block resume until recovered while downloads are stopped.
- Requirement gates compare declared `minRamBytes`/`minVramBytes`/`sizeBytes`
  against measured free RAM/VRAM/disk. `null` means "not declared/derivable"
  and is reported as **unknown**, never as zero or pass. GPU VRAM is measured
  via `nvidia-smi` only; when unavailable, VRAM is reported unknown — never
  inferred from a GPU name.
- If a local runtime such as Ollama is selected later, integrate only via its
  documented local HTTP API with the same explicit-approval rules.
  (Done in v0.2.0: loopback-only, no pulls; see "Providers and models".)

### Privacy & billing

- Offline atlas and System & Models are fully local; no data leaves the
  device; no charges.
- Local Projects send your goal, prompts, and node outputs directly to the
  provider you select (OpenAI/Anthropic) under your own key and their billing
  terms, or to your local Ollama (no network beyond loopback). Budgets are
  hard stops but provider-side limits are your responsibility too.
- The online runtime processes projects/prompts/files in the hosted Director
  service under its own terms; usage may be billed by that service.
- The job log (`userData/logs/jobs.jsonl`) uses bounded, whitelisted fields and
  four rotating 1 MiB segments; project event logs have a separate policy.
  Adapters sanitize provider errors before logging. The desktop retains the
  latest 1,000 completed jobs and at most 64 active jobs.

## Development

```bash
npm ci --ignore-scripts      # locked dependencies; no dependency lifecycle hooks
npm run build               # tsc main/preload + renderer + copy assets
npm run sync-atlas          # copy ../site-source/dist/public into resources/atlas
npm test                    # vitest unit tests
npm start                   # build + launch Electron
npm run package:linux       # electron-builder: AppImage + unpacked dir
npm run package:dir         # unpacked dir only (fast debug package)
```

### Electron binary admission

The source build and synthetic checks do not require running a downloaded
Electron or installer binary. `--ignore-scripts` deliberately leaves lifecycle
installers unexecuted. Before launching a native build, verify the exact official
Electron release artifact, platform signature and hash through the reviewed
release process. A blocked download is not a reason to switch to an unreviewed
mirror. Keep quarantined packaging helpers unexecuted until the documented
vendor-binary gate is resolved.

## Packaging

- **Linux** (this repo builds it): `npm run package:linux` → `release/`
  (AppImage + `linux-unpacked/`). AppImage tooling downloads `appimagetool`
  on first use; on hosts without FUSE, use the unpacked dir.
- **Windows / macOS**: require native platform acceptance and the same release
  gates. Use the reviewed package script; macOS has no release script in this
  branch. Direct packaging-tool invocation does not establish release approval.
- Packages are **unsigned debug builds**: no code signing, no notarization,
  no store submission, no auto-update. Not store-ready by design.

## Dependency notes

- electron `^45.4.1`, electron-builder `^26.18.0`, `@types/node` `^24`.
- `ai@6.0.333` + `@ai-sdk/openai@3.0.144` + `@ai-sdk/anthropic@3.0.143` +
  `zod@4.6.7` (exact pins): provider generation/model discovery. Provider v3
  packages are the line compatible with `ai@6` (shared `@ai-sdk/provider@3`).
- TypeScript pinned to `~5.9.3`: the 7.x line is the rewritten toolchain
  preview; 5.9.x is the stable line compatible with the current ecosystem.
- Node 24.24.0 was used for this review; the package requires Node ≥ 22.
- The December 15 locked-dependency scan reports one affected version:
  `glob@7.2.3`, advisory `GHSA-c6wh-w8c3-cv3g`, in the desktop packaging chain.
  npm reports ten moderate dependency nodes because the advisory propagates
  through parents. This is not ten independent vulnerabilities. Distribution
  remains gated; see the dated evidence before changing the packaging chain.

## Version pins to review

- `PINNED_HUGGINGFACE_HUB` in `src/main/venv.ts` — verify/bump the pinned
  huggingface_hub version when installing that optional tool.
