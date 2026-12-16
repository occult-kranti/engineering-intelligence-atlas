import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import type { ControlSessionInput, ControlSessionView, SessionCheckpoint, WorkspaceVersion } from '../shared/control-session';

const ID = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,99}$/;
const HASH = /^[a-f0-9]{64}$/;
const REPOSITORY = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,99}\/[A-Za-z0-9][A-Za-z0-9_.-]{0,99}$/;
const CAPABILITIES = new Set(['read', 'jobs.enqueue', 'jobs.cancel', 'handoff.write']);
const MAX_FILE = 4 * 1024 * 1024;
const MAX_COMMAND = 64 * 1024;
const SCOPED_SESSION_LIMIT = 80 * 1024;
const SCOPED_STATUS_LIMIT = 96 * 1024;
const INPUT_KEYS = ['id', 'client', 'companyId', 'departmentId', 'runtime', 'repository', 'capabilities', 'maxTotalUsd', 'ttlMinutes'];
const CHECKPOINT_KEYS = ['id', 'sessionId', 'summary', 'completed', 'nextSteps', 'blockers', 'evidence'];
const hash = (value: string | Buffer): string => crypto.createHash('sha256').update(value).digest('hex');
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const object = (value: unknown): value is Record<string, any> => !!value && typeof value === 'object' && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
const identifier = (value: unknown): value is string => typeof value === 'string' && ID.test(value);
const digest = (value: unknown): value is string => typeof value === 'string' && HASH.test(value);
const hasShape = (value: unknown, required: string[], optional: string[] = []): value is Record<string, any> => object(value) && required.every(k => Object.hasOwn(value, k)) && Object.keys(value).every(k => required.includes(k) || optional.includes(k));
export class ControlSessionError extends Error {
  constructor(public code: string, message: string, public status = 400) { super(message); this.name = 'ControlSessionError'; }
}
function fail(code: string, message: string, status = 400): never { throw new ControlSessionError(code, message, status); }
function exact(value: unknown, keys: string[]): asserts value is Record<string, any> {
  if (!object(value) || Object.keys(value).some(k => !keys.includes(k))) fail('SESSION_INVALID', 'The session request does not match its contract.');
}
function safeText(value: unknown, max = 2000): string {
  if (typeof value !== 'string' || Buffer.byteLength(value) > max || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value)) fail('SESSION_INVALID', 'Session text exceeds its bound or contains control characters.');
  return value.replace(/(?:sk-ant-|sk-proj-|sk-|gh[pousr]_|github_pat_)[A-Za-z0-9_-]{8,}|\bBearer\s+\S+/gi, '[credential omitted]')
    .replace(/(?:["']\b(?:token|secret|password|api[_-]?key)["']|\b(?:token|secret|password|api[_-]?key))\s*[:=]\s*(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[^\s,;]+)/gi, '[credential omitted]');
}
function finiteUsd(value: unknown): value is number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 10000) return false;
  const scaled = value * 1e6;
  return Math.abs(Math.round(scaled) - scaled) <= Number.EPSILON * Math.max(1, Math.abs(scaled)) * 4;
}
const micros = (usd: number) => Math.round(usd * 1e6);
function timestamp(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
}
function inputValid(value: any): boolean {
  return [value.id, value.companyId, value.departmentId].every(identifier)
    && ['chatgpt', 'claude', 'vscode', 'donna'].includes(value.client)
    && ['local', 'vastai', 'remote'].includes(value.runtime)
    && typeof value.repository === 'string' && REPOSITORY.test(value.repository)
    && !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(value.id)
    && Array.isArray(value.capabilities) && value.capabilities.includes('read') && value.capabilities.length <= CAPABILITIES.size
    && new Set(value.capabilities).size === value.capabilities.length && value.capabilities.every((c: unknown) => typeof c === 'string' && CAPABILITIES.has(c))
    && finiteUsd(value.maxTotalUsd) && (value.capabilities.includes('jobs.enqueue') || value.maxTotalUsd === 0)
    && Number.isSafeInteger(value.ttlMinutes) && value.ttlMinutes >= 1 && value.ttlMinutes <= 480;
}
function versionValid(value: any): value is WorkspaceVersion {
  return hasShape(value, ['commit', 'branch', 'skillsSha256', 'toolsSha256', 'dirty']) && typeof value.commit === 'string' && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(value.commit)
    && typeof value.branch === 'string' && value.branch.length > 0 && Buffer.byteLength(value.branch) <= 200 && !/[\x00-\x1f\x7f]/.test(value.branch)
    && digest(value.skillsSha256) && digest(value.toolsSha256) && typeof value.dirty === 'boolean';
}
const sameVersion = (a: WorkspaceVersion, b: WorkspaceVersion) => ['commit','branch','skillsSha256','toolsSha256','dirty'].every(key => a[key as keyof WorkspaceVersion] === b[key as keyof WorkspaceVersion]);

/** Stable receipt identity; reject JSON coercions and excessive structure before reserving money. */
function canonicalJson(value: unknown): string {
  let nodes = 0;
  const seen = new Set<object>();
  const normalize = (v: unknown, depth: number): any => {
    if (++nodes > 4096 || depth > 16) fail('SESSION_INVALID', 'The command structure exceeds its bound.');
    if (v === null || typeof v === 'string' || typeof v === 'boolean') return v;
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    if ((!object(v) && !Array.isArray(v)) || seen.has(v)) fail('SESSION_INVALID', 'The command must contain bounded JSON values.');
    seen.add(v);
    let result: unknown;
    if (Array.isArray(v)) result = v.map(item => normalize(item, depth + 1));
    else result = Object.fromEntries(Object.keys(v).sort().map(key => [key, normalize(v[key], depth + 1)]));
    seen.delete(v);
    return result;
  };
  const result = JSON.stringify(normalize(value, 0));
  if (Buffer.byteLength(result) > MAX_COMMAND) fail('SESSION_INVALID', 'The command exceeds 64 KiB.');
  return result;
}

/** Exact session tokens are 43 base64url characters. They must never enter a public handoff. */
function redactSessionTokens(text: string, tokenHashes: ReadonlySet<string>): string {
  return text.replace(/[A-Za-z0-9_-]{43,}/g, run => {
    for (let start = 0; start <= run.length - 43; start++) {
      if (tokenHashes.has(hash(run.slice(start, start + 43)))) return '[credential omitted]';
    }
    return run;
  });
}

export function controlStatusQuery(url: string): { commandId?: string } {
  const parsed = new URL(url, 'http://127.0.0.1');
  const entries = [...parsed.searchParams.entries()];
  if (parsed.pathname !== '/v1/control' || parsed.hash || entries.length > 1 || entries.some(([key, value]) => key !== 'commandId' || !identifier(value))) fail('SESSION_INVALID', 'Provide only an optional commandId from this session.');
  return entries.length ? { commandId: entries[0]![1] } : {};
}

/** Keep the latest complete handoff and bounded links; the private journal stays complete. */
export function projectControlSession(session: ControlSessionView, options: { commandId?: string } = {}) {
  exact(options, ['commandId']);
  if (options.commandId !== undefined && !identifier(options.commandId)) fail('SESSION_INVALID', 'Use a valid command receipt id.');
  const allCommands = session.commands ?? [];
  const commands = options.commandId === undefined ? allCommands.slice(-100) : allCommands.filter(command => command.id === options.commandId);
  if (options.commandId !== undefined && !commands.length) fail('SESSION_NOT_FOUND', 'This session has no receipt with that command id.', 404);
  const projection = { ...session, checkpoints: session.checkpoints.slice(-1), commands,
    handoffCount: session.checkpoints.length, handoffsOmitted: Math.max(0, session.checkpoints.length - 1),
    commandsOmitted: allCommands.length - commands.length, commandProjectionLimit: 100,
    checkpointProjectionLimit: 1, projectionByteLimit: SCOPED_SESSION_LIMIT };
  while (Buffer.byteLength(JSON.stringify(projection)) > SCOPED_SESSION_LIMIT && commands.length > (options.commandId === undefined ? 0 : 1)) {
    commands.shift(); projection.commandsOmitted++;
  }
  if (Buffer.byteLength(JSON.stringify(projection)) > SCOPED_SESSION_LIMIT) fail('SESSION_OUTPUT_LIMIT', 'The complete handoff exceeds the scoped projection bound. Inspect the private journal locally.', 503);
  return projection;
}

export function projectControlStatus(session: ControlSessionView, state: { snapshot: any; stateHash: string }, options: { commandId?: string } = {}) {
  if (!digest(state?.stateHash) || !object(state?.snapshot)) fail('SESSION_UNAVAILABLE', 'The native workspace metadata could not be verified.', 503);
  const scoped = (rows: unknown) => (Array.isArray(rows) ? rows : []).filter(row => object(row) && row.companyId === session.companyId && row.departmentId === session.departmentId);
  const employees = scoped(state.snapshot.employees), jobs = scoped(state.snapshot.jobs);
  const result = { ok: true as const, session: projectControlSession(session, options), stateHash: state.stateHash,
    employees: [] as Record<string, string>[], jobs: [] as Record<string, string>[],
    employeeCount: employees.length, jobCount: jobs.length, employeesOmitted: employees.length, jobsOmitted: jobs.length,
    metadataLimit: 50, projectionByteLimit: SCOPED_STATUS_LIMIT, infrastructureActions: false };
  const fields = { id: 100, status: 40, officeId: 100, employeeId: 100, idempotencyKey: 200 };
  const admit = (collection: 'employees' | 'jobs', row: any) => {
    const allowed = collection === 'employees' ? ['id', 'status', 'officeId'] : ['id', 'status', 'employeeId', 'idempotencyKey'];
    const metadata = Object.fromEntries(allowed.filter(key => typeof row[key] === 'string' && Buffer.byteLength(row[key]) <= fields[key as keyof typeof fields]).map(key => [key, row[key] as string]));
    if (!identifier(metadata.id)) return;
    result[collection].push(metadata); result[collection === 'employees' ? 'employeesOmitted' : 'jobsOmitted']--;
    if (Buffer.byteLength(JSON.stringify(result)) > SCOPED_STATUS_LIMIT) {
      result[collection].pop(); result[collection === 'employees' ? 'employeesOmitted' : 'jobsOmitted']++;
    }
  };
  for (let index = 0; index < 50; index++) {
    if (employees[index]) admit('employees', employees[index]);
    if (jobs[index]) admit('jobs', jobs[index]);
  }
  return result;
}

function readOnlyGit(repoRoot: string, effectiveConfiguration = false) {
  const root = path.resolve(repoRoot);
  if (fs.realpathSync(root) !== root || !fs.lstatSync(root).isDirectory()) throw new Error('Invalid checkout root');
  const environment = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_') || effectiveConfiguration && /^GIT_CONFIG_(?:GLOBAL|SYSTEM|NOSYSTEM|COUNT|KEY_\d+|VALUE_\d+)$/.test(key)));
  if (!effectiveConfiguration) Object.assign(environment, { GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: process.platform === 'win32' ? 'NUL' : '/dev/null' });
  Object.assign(environment, { GIT_NO_REPLACE_OBJECTS: '1', GIT_NO_LAZY_FETCH: '1', GIT_TERMINAL_PROMPT: '0' });
  return (...args: string[]) => new TextDecoder('utf-8', { fatal: true }).decode(execFileSync('git', ['--no-optional-locks', '-c', 'core.fsmonitor=false', '-c', `core.hooksPath=${process.platform === 'win32' ? 'NUL' : '/dev/null'}`, '-c', 'core.untrackedCache=false', '-C', root, ...args], { env: environment, timeout: 5000, maxBuffer: 4 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }));
}

/** Pin the actual GitHub destination, including Git's insteadOf/pushInsteadOf rules. */
export function captureWorkspaceRepository(repoRoot: string): string {
  try {
    const git = readOnlyGit(repoRoot, true);
    if (path.resolve(git('rev-parse', '--show-toplevel').trim()) !== path.resolve(repoRoot)) throw new Error('Invalid checkout');
    const repository = (raw: string): string => {
      if (/[\x00-\x20\x7f]/.test(raw)) throw new Error('Invalid remote URL');
      let pathname: string;
      const scp = /^git@github\.com:([^?#]+)$/i.exec(raw);
      if (scp) pathname = scp[1]!;
      else {
        const url = new URL(raw);
        if (url.hostname.toLowerCase() !== 'github.com' || url.search || url.hash || url.password
          || !(url.protocol === 'https:' && !url.username && !url.port || url.protocol === 'ssh:' && url.username === 'git' && (!url.port || url.port === '22'))) throw new Error('Remote must identify GitHub without credentials');
        pathname = url.pathname.slice(1);
      }
      const name = pathname.replace(/\.git$/, '');
      if (!REPOSITORY.test(name)) throw new Error('Invalid GitHub repository');
      return name.toLowerCase();
    };
    // remote get-url reads config only; it neither contacts GitHub nor invokes
    // a transport. --all prevents a hidden second push target being overlooked.
    const fetch = git('remote', 'get-url', '--all', 'origin').trim().split('\n');
    const push = git('remote', 'get-url', '--push', '--all', 'origin').trim().split('\n');
    if (fetch.length !== 1 || push.length !== 1) throw new Error('Ambiguous repository targets');
    const name = repository(fetch[0]!);
    if (name !== repository(push[0]!)) throw new Error('Different fetch and push targets');
    return name;
  } catch { return fail('SESSION_REPOSITORY', 'The checkout must have one verified GitHub origin with matching fetch and push repositories. Credentials and remote URLs are not exposed.', 409); }
}

/** Capture reviewed checkout identity. No hooks, installs, fetches, credentials or Git writes. */
export function captureWorkspaceVersion(repoRoot: string): WorkspaceVersion {
  try {
    const root = path.resolve(repoRoot);
    // Do not use status, diff or hash-object --path: repository configuration can
    // make those run fsmonitor/clean filters. Read the index/tree and hash bytes here.
    const git = readOnlyGit(root);
    const commit = git('rev-parse', '--verify', 'HEAD').trim();
    const branch = git('rev-parse', '--abbrev-ref', 'HEAD').trim();
    if (git('rev-parse', '--is-inside-work-tree').trim() !== 'true' || path.resolve(git('rev-parse', '--show-toplevel').trim()) !== root) throw new Error('A full checkout root is required');
    const format = git('rev-parse', '--show-object-format').trim();
    if (!['sha1', 'sha256'].includes(format)) throw new Error('Unsupported Git object format');
    const indexText = git('ls-files', '--stage', '-z');
    const untracked = git('ls-files', '--others', '--exclude-standard', '-z');
    const treeText = git('ls-tree', '-r', '-z', '--full-tree', commit);
    const parse = (text: string, tree: boolean) => {
      if (text && !text.endsWith('\0')) throw new Error('Truncated Git inventory');
      const entries = new Map<string, { mode: string; oid: string }>();
      for (const line of text.split('\0').filter(Boolean)) {
        const match = (tree ? /^([0-7]{6}) blob ([a-f0-9]+)\t([\s\S]+)$/ : /^([0-7]{6}) ([a-f0-9]+) 0\t([\s\S]+)$/).exec(line);
        if (!match) throw new Error('Unsupported or conflicted Git entry');
        const [, mode, oid, name] = match as unknown as [string, string, string, string];
        if (!['100644', '100755'].includes(mode) || oid.length !== (format === 'sha1' ? 40 : 64) || path.isAbsolute(name) || name.includes('\\') || name.split('/').some(part => !part || part === '.' || part === '..') || entries.has(name)) throw new Error('Unsafe Git inventory');
        entries.set(name, { mode, oid });
        if (entries.size > 10000) throw new Error('Version inventory exceeds its limit');
      }
      return entries;
    };
    const index = parse(indexText, false), tree = parse(treeText, true);
    if (untracked.split('\0').filter(Boolean).length > 10000) throw new Error('Untracked inventory exceeds its limit');
    let dirty = !!untracked || index.size !== tree.size || [...index].some(([name, entry]) => entry.mode !== tree.get(name)?.mode || entry.oid !== tree.get(name)?.oid);
    const skills = crypto.createHash('sha256'), tools = crypto.createHash('sha256');
    const observations = new Map<string, fs.BigIntStats | null>();
    const sameStat = (a: fs.BigIntStats, b: fs.BigIntStats) => ['dev', 'ino', 'mode', 'nlink', 'size', 'mtimeNs', 'ctimeNs'].every(key => a[key as keyof fs.BigIntStats] === b[key as keyof fs.BigIntStats]);
    const buffer = Buffer.alloc(64 * 1024);
    let total = 0;
    for (const [name, entry] of [...index].sort(([a], [b]) => Buffer.compare(Buffer.from(a), Buffer.from(b)))) {
      const file = path.join(root, name);
      const selected = name.startsWith('skills/') || name.startsWith('tools/') || name.startsWith('headless-runtime/') || name === 'department-registry.json';
      let fd: number | undefined;
      let contentHash = 'missing';
      try {
        const before = fs.lstatSync(file, { bigint: true });
        if (!before.isFile() || before.isSymbolicLink() || before.nlink !== 1n || before.size > 512n * 1024n * 1024n || (total += Number(before.size)) > 512 * 1024 * 1024 || fs.realpathSync(file) !== file) throw new Error('Version inputs must be bounded regular files without aliases');
        fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
        if (!sameStat(before, fs.fstatSync(fd, { bigint: true }))) throw new Error('Version input changed');
        const blob = crypto.createHash(format).update(`blob ${before.size}\0`), content = selected ? crypto.createHash('sha256') : null;
        let bytes = 0, count = 0;
        while ((count = fs.readSync(fd, buffer, 0, buffer.length, null)) > 0) {
          bytes += count;
          if (bytes > Number(before.size)) throw new Error('Version input grew');
          blob.update(buffer.subarray(0, count)); content?.update(buffer.subarray(0, count));
        }
        if (bytes !== Number(before.size) || !sameStat(before, fs.fstatSync(fd, { bigint: true })) || !sameStat(before, fs.lstatSync(file, { bigint: true })) || fs.realpathSync(file) !== file) throw new Error('Version input changed');
        contentHash = content?.digest('hex') ?? '';
        if (blob.digest('hex') !== entry.oid || (process.platform !== 'win32' && (before.mode & 0o100n) !== (entry.mode === '100755' ? 0o100n : 0n))) dirty = true;
        observations.set(file, before);
      } catch (error: any) {
        if (error?.code !== 'ENOENT' || fd !== undefined) throw error;
        dirty = true; observations.set(file, null);
      } finally { if (fd !== undefined) fs.closeSync(fd); }
      if (name.startsWith('skills/')) skills.update(name + '\0').update(contentHash).update('\0');
      else if (name.startsWith('tools/') || name.startsWith('headless-runtime/') || name === 'department-registry.json') tools.update(name + '\0').update(contentHash).update('\0');
    }
    for (const [file, before] of observations) {
      if (before) { if (!sameStat(before, fs.lstatSync(file, { bigint: true })) || fs.realpathSync(file) !== file) throw new Error('Checkout changed during capture'); }
      else { try { fs.lstatSync(file); throw new Error('Checkout changed during capture'); } catch (error: any) { if (error?.code !== 'ENOENT') throw error; } }
    }
    if (git('rev-parse', '--verify', 'HEAD').trim() !== commit || git('rev-parse', '--abbrev-ref', 'HEAD').trim() !== branch || git('ls-files', '--stage', '-z') !== indexText || git('ls-files', '--others', '--exclude-standard', '-z') !== untracked) throw new Error('Checkout changed during capture');
    const result = { commit, branch, dirty, skillsSha256: skills.digest('hex'), toolsSha256: tools.digest('hex') };
    if (!versionValid(result)) throw new Error('Invalid version');
    return result;
  } catch { return fail('VERSION_UNAVAILABLE', 'A readable versioned checkout is required for a new control session.', 503); }
}

interface Receipt { fingerprint: string; state: 'pending' | 'applied' | 'uncertain'; reservedUsd: number; stateHash?: string; jobId?: string }
interface StoredSession extends ControlSessionView { tokenHash: string; receipts: Record<string, Receipt>; checkpointHashes: Record<string, string> }
interface Ledger { schemaVersion: 1; sessions: StoredSession[] }

function ledgerValid(value: unknown): value is Ledger {
  if (!hasShape(value, ['schemaVersion', 'sessions']) || value.schemaVersion !== 1 || !Array.isArray(value.sessions) || value.sessions.length > 64) return false;
  const ids = new Set<string>(), tokens = new Set<string>();
  for (const s of value.sessions) {
    if (!hasShape(s, [...INPUT_KEYS, 'version', 'createdAt', 'expiresAt', 'lastUsedAt', 'state', 'revision', 'reservedUsd', 'receiptCount', 'checkpoints', 'tokenHash', 'receipts', 'checkpointHashes'])
      || !inputValid(s) || !versionValid(s.version) || !digest(s.tokenHash) || ids.has(s.id) || tokens.has(s.tokenHash)
      || !timestamp(s.createdAt) || !timestamp(s.expiresAt) || Date.parse(s.expiresAt) - Date.parse(s.createdAt) !== s.ttlMinutes * 60000
      || !(s.lastUsedAt === null || timestamp(s.lastUsedAt) && Date.parse(s.lastUsedAt) >= Date.parse(s.createdAt))
      || !['active', 'revoked', 'closed'].includes(s.state) || !Number.isSafeInteger(s.revision) || s.revision < 1
      || !finiteUsd(s.reservedUsd) || !Number.isSafeInteger(s.receiptCount) || s.receiptCount < 0 || s.receiptCount > 500
      || !object(s.receipts) || Object.keys(s.receipts).length > 500 || !object(s.checkpointHashes) || !Array.isArray(s.checkpoints) || s.checkpoints.length > 32) return false;
    ids.add(s.id); tokens.add(s.tokenHash);
    let reserved = 0;
    for (const [id, receipt] of Object.entries(s.receipts)) {
      if (!identifier(id) || !hasShape(receipt, ['fingerprint', 'state', 'reservedUsd'], ['stateHash', 'jobId']) || !digest(receipt.fingerprint)
        || !['pending', 'applied', 'uncertain'].includes(receipt.state) || !finiteUsd(receipt.reservedUsd) || receipt.reservedUsd > 1000
        || (Object.hasOwn(receipt, 'stateHash') && !digest(receipt.stateHash)) || (Object.hasOwn(receipt, 'jobId') && !identifier(receipt.jobId))
        || (receipt.state === 'applied' && !digest(receipt.stateHash)) || (receipt.state === 'pending' && (Object.hasOwn(receipt, 'stateHash') || Object.hasOwn(receipt, 'jobId')))) return false;
      reserved += micros(receipt.reservedUsd);
    }
    if (s.receiptCount !== Object.keys(s.receipts).length || reserved !== micros(s.reservedUsd) || reserved > micros(s.maxTotalUsd) || (reserved > 0 && !s.capabilities.includes('jobs.enqueue'))) return false;
    if (Object.keys(s.checkpointHashes).length !== s.checkpoints.length || (s.state === 'closed' && !s.checkpoints.length)) return false;
    const checkpoints = new Set<string>();
    for (const record of s.checkpoints) {
      if (!hasShape(record, CHECKPOINT_KEYS) || !identifier(record.id) || record.sessionId !== s.id || checkpoints.has(record.id)
        || !Object.hasOwn(s.checkpointHashes, record.id) || !digest(s.checkpointHashes[record.id]) || typeof record.summary !== 'string' || !record.summary.trim()) return false;
      try {
        if (safeText(record.summary, 4000) !== record.summary) return false;
        for (const key of ['completed', 'nextSteps', 'blockers', 'evidence']) {
          if (!Array.isArray(record[key]) || record[key].length > 24 || record[key].some((item: unknown) => safeText(item, 1000) !== item)) return false;
        }
        if (hash(canonicalJson(record)) !== s.checkpointHashes[record.id]) return false;
      } catch { return false; }
      checkpoints.add(record.id);
    }
    if (Object.keys(s.checkpointHashes).some(id => !identifier(id) || !checkpoints.has(id))) return false;
    // Each new durable operation consumes a revision; an edited counter may not
    // make an old optimistic-concurrency request current again.
    if (s.revision < 1 + Object.keys(s.receipts).length + s.checkpoints.length + (s.state === 'active' ? 0 : 1)) return false;
  }
  return true;
}

/** Owner-created grants; token material is written only to a private file, never to a projection. */
export class ControlSessions {
  private directory: string;
  private ledgerFile: string;
  private now: () => number;
  private getVersion: () => WorkspaceVersion;
  private getRepository: () => string;
  private dispatchTimeoutMs: number;
  private inFlight = new Map<string, Promise<any>>();
  constructor(options: { directory: string; repoRoot?: string; getVersion?: () => WorkspaceVersion; expectedRepository?: string; now?: () => number; dispatchTimeoutMs?: number }) {
    this.directory = path.resolve(options.directory);
    this.ledgerFile = path.join(this.directory, 'sessions.json');
    this.now = options.now ?? Date.now;
    const repositoryRoot = options.repoRoot === undefined ? undefined : path.resolve(options.repoRoot);
    if (repositoryRoot) {
      if (options.expectedRepository !== undefined) fail('SESSION_INVALID', 'A production checkout cannot override its repository identity.');
      this.getRepository = () => captureWorkspaceRepository(repositoryRoot);
    } else {
      if (!options.getVersion || typeof options.expectedRepository !== 'string' || !REPOSITORY.test(options.expectedRepository)) fail('SESSION_INVALID', 'Use a checkout root, or an explicit repository with an injected version reader for isolated tests.');
      const expected = options.expectedRepository.toLowerCase();
      this.getRepository = () => expected;
    }
    this.getVersion = options.getVersion ?? (() => captureWorkspaceVersion(repositoryRoot!));
    this.dispatchTimeoutMs = options.dispatchTimeoutMs ?? 15000;
    if (!Number.isSafeInteger(this.dispatchTimeoutMs) || this.dispatchTimeoutMs < 1 || this.dispatchTimeoutMs > 30000) fail('SESSION_INVALID', 'The dispatch deadline is invalid.');
    fs.mkdirSync(this.directory, { recursive: true, mode: 0o700 });
    this.assertDirectory();
  }
  private assertDirectory(): void {
    const stat = fs.lstatSync(this.directory);
    if (!stat.isDirectory() || stat.isSymbolicLink() || fs.realpathSync(this.directory) !== this.directory || (process.platform !== 'win32' && (stat.mode & 0o077) !== 0)) fail('SESSION_STORAGE', 'Session storage must be a private directory without symlinks.', 503);
  }
  private read(): Ledger {
    this.assertDirectory();
    let fd: number | undefined;
    try {
      fd = fs.openSync(this.ledgerFile, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
      const stat = fs.fstatSync(fd);
      if (!stat.isFile() || stat.nlink !== 1 || stat.size > MAX_FILE || (process.platform !== 'win32' && (stat.mode & 0o077) !== 0)) throw new Error('Invalid ledger');
      const buf = Buffer.alloc(Math.min(stat.size + 1, MAX_FILE + 1));
      let length = 0, count = 0;
      while (length < buf.length && (count = fs.readSync(fd, buf, length, buf.length - length, null)) > 0) length += count;
      const after = fs.fstatSync(fd);
      if (length !== stat.size || ['dev', 'ino', 'mode', 'nlink', 'size', 'mtimeMs', 'ctimeMs'].some(key => stat[key as keyof fs.Stats] !== after[key as keyof fs.Stats])) throw new Error('Changing ledger');
      const encoded = new TextDecoder('utf-8', { fatal: true }).decode(buf.subarray(0, length));
      const ledger = JSON.parse(encoded);
      // Only the exact format written by this journal is accepted. This also
      // rejects duplicate JSON keys, which JSON.parse would otherwise hide.
      if (!ledgerValid(ledger) || encoded !== JSON.stringify(ledger) + '\n') throw new Error('Invalid ledger schema or encoding');
      return ledger;
    } catch (error: any) {
      if (error?.code === 'ENOENT' && fd === undefined && !fs.readdirSync(this.directory).some(name => name !== '.write-lock')) return { schemaVersion: 1, sessions: [] };
      return fail('SESSION_STORAGE', 'Session state could not be verified. Existing evidence is preserved.', 503);
    } finally { if (fd !== undefined) fs.closeSync(fd); }
  }
  private write(ledger: Ledger): void {
    for (const session of ledger.sessions) session.receiptCount = Object.keys(session.receipts).length;
    if (!ledgerValid(ledger)) fail('SESSION_STORAGE', 'New session evidence did not pass its integrity checks. Existing evidence is preserved.', 503);
    const data = JSON.stringify(ledger) + '\n';
    if (Buffer.byteLength(data) > MAX_FILE) fail('SESSION_CAPACITY', 'Session history is full. Export and review it before making a new ledger.', 409);
    const temp = path.join(this.directory, `.sessions-${crypto.randomUUID()}.tmp`);
    let fd: number | undefined;
    try {
      fd = fs.openSync(temp, 'wx', 0o600); fs.writeFileSync(fd, data); fs.fsyncSync(fd); fs.closeSync(fd); fd = undefined;
      fs.renameSync(temp, this.ledgerFile);
      if (process.platform !== 'win32') { const dir = fs.openSync(this.directory, 'r'); try { fs.fsyncSync(dir); } finally { fs.closeSync(dir); } }
    } finally { if (fd !== undefined) fs.closeSync(fd); if (fs.existsSync(temp)) fs.unlinkSync(temp); }
  }
  private lock(): () => void {
    this.assertDirectory();
    const file = path.join(this.directory, '.write-lock');
    let fd: number;
    try { fd = fs.openSync(file, 'wx', 0o600); } catch { return fail('SESSION_BUSY', 'Session evidence is locked. Inspect outstanding work before retrying the same request.', 409); }
    const held = fs.fstatSync(fd);
    return () => {
      try {
        const current = fs.lstatSync(file);
        if (!current.isFile() || current.isSymbolicLink() || current.dev !== held.dev || current.ino !== held.ino || current.nlink !== 1) fail('SESSION_STORAGE', 'The session lock changed unexpectedly. Inspect existing evidence before continuing.', 503);
        fs.unlinkSync(file);
      } finally { fs.closeSync(fd); }
    };
  }
  private view(s: StoredSession): ControlSessionView {
    const { tokenHash: _token, receipts: _receipts, checkpointHashes: _hashes, ...rest } = s;
    return clone({ ...rest, receiptCount: Object.keys(s.receipts).length,
      commands: Object.entries(s.receipts).map(([id, r]) => ({id,nativeCommandId:'cs_'+hash(s.id+'\0'+id).slice(0,48),jobId:r.jobId ?? null,state:r.state})),
      state: s.state === 'active' && Date.parse(s.expiresAt) <= this.now() ? 'expired' : s.state });
  }
  snapshot() {
    const sessions = this.read().sessions.map(s => this.view(s));
    try {
      const version = this.getVersion();
      if (!versionValid(version)) throw new Error('Invalid version');
      return { ok: true as const, sessions, version, versionError: null };
    } catch {
      return { ok: true as const, sessions, version: null, versionError: { code: 'VERSION_UNAVAILABLE', message: 'The checkout version is unavailable. Saved grants remain visible for revocation and handoff; new execution is disabled.' } };
    }
  }
  // Instance access lets the headless server reuse the exact compiled runtime's
  // projection contract without eagerly importing a possibly unbuilt checkout.
  controlStatusQuery(url: string) { return controlStatusQuery(url); }
  projectControlSession(session: ControlSessionView, options: { commandId?: string } = {}) { return projectControlSession(session, options); }
  projectControlStatus(session: ControlSessionView, state: { snapshot: any; stateHash: string }, options: { commandId?: string } = {}) { return projectControlStatus(session, state, options); }
  sessionForToken(token: string): ControlSessionView | null {
    if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
    const tokenDigest = Buffer.from(hash(token), 'hex');
    const session = this.read().sessions.find(s => crypto.timingSafeEqual(tokenDigest, Buffer.from(s.tokenHash, 'hex')));
    return session && this.view(session).state === 'active' ? this.view(session) : null;
  }
  open(input: unknown) {
    exact(input, INPUT_KEYS);
    if (!inputValid(input)) fail('SESSION_INVALID', 'Choose a valid department, repository, lifetime and explicit capabilities. A read-only session has a zero execution budget.');
    const repository = this.getRepository();
    if (input.repository.toLowerCase() !== repository) fail('SESSION_REPOSITORY', 'The requested account/repository does not match this checkout’s verified GitHub origin.', 409);
    const version = this.getVersion();
    if (!versionValid(version)) fail('VERSION_UNAVAILABLE', 'Workspace version could not be verified.', 503);
    if (version.dirty && input.capabilities.includes('jobs.enqueue')) fail('VERSION_DIRTY', 'Commit the reviewed checkout before allowing chat to enqueue jobs.', 409);
    const unlock = this.lock();
    try {
      const ledger = this.read();
      if (this.getRepository() !== repository) fail('SESSION_REPOSITORY', 'The checkout repository changed while the grant was being prepared.', 409);
      if (ledger.sessions.some(s => s.id === input.id)) fail('SESSION_CONFLICT', 'This session id already exists. Inspect it; do not overwrite its handoff.', 409);
      if (ledger.sessions.length >= 64) fail('SESSION_CAPACITY', 'Session history is full; export and review it.', 409);
      const token = crypto.randomBytes(32).toString('base64url');
      const now = this.now();
      const session: StoredSession = { ...clone(input as ControlSessionInput), repository, version: clone(version), createdAt: new Date(now).toISOString(), expiresAt: new Date(now + input.ttlMinutes * 60000).toISOString(), lastUsedAt: null, state: 'active', revision: 1, reservedUsd: 0, receiptCount: 0, checkpoints: [], receipts: Object.create(null), checkpointHashes: Object.create(null), tokenHash: hash(token) };
      const tokenFile = path.join(this.directory, `${session.id}.token`);
      const fd = fs.openSync(tokenFile, 'wx', 0o600);
      try { fs.writeFileSync(fd, token + '\n'); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
      // A failed ledger write leaves an unusable private token, never an unrecorded grant.
      ledger.sessions.push(session); this.write(ledger);
      return { ok: true as const, session: this.view(session) };
    } finally { unlock(); }
  }
  tokenFileForOwner(sessionId: string): string {
    if (!identifier(sessionId) || !this.read().sessions.some(s => s.id === sessionId)) fail('SESSION_NOT_FOUND', 'Unknown session.', 404);
    return path.join(this.directory, `${sessionId}.token`);
  }
  revoke(id: string, expectedRevision: number, close = false) {
    if (!identifier(id) || !Number.isSafeInteger(expectedRevision) || expectedRevision < 1 || typeof close !== 'boolean') fail('SESSION_INVALID', 'Use a valid session id and current revision.');
    const unlock = this.lock();
    try {
      const ledger = this.read(), s = ledger.sessions.find(x => x.id === id);
      if (!s) fail('SESSION_NOT_FOUND', 'Unknown session.', 404);
      if (s.revision !== expectedRevision) fail('SESSION_CONFLICT', 'Session changed. Refresh before changing it.', 409);
      if (s.state === 'closed') fail('SESSION_DENIED', 'A closed session is sealed and cannot be reopened or revoked again.', 403);
      if (close && !s.checkpoints.length) fail('HANDOFF_REQUIRED', 'Save a handoff before closing the session.', 409);
      s.state = close ? 'closed' : 'revoked'; s.revision++; this.write(ledger);
      return { ok: true as const, session: this.view(s) };
    } finally { unlock(); }
  }
  checkpoint(input: unknown, sessionId?: string) {
    exact(input, ['id', 'sessionId', 'expectedRevision', 'summary', 'completed', 'nextSteps', 'blockers', 'evidence']);
    if (!identifier(input.id) || !identifier(input.sessionId) || (sessionId !== undefined && (!identifier(sessionId) || sessionId !== input.sessionId)) || !Number.isSafeInteger(input.expectedRevision) || input.expectedRevision < 1) fail('SESSION_INVALID', 'Use the current session id and revision.');
    const record: any = { id: input.id, sessionId: input.sessionId, summary: safeText(input.summary, 4000) };
    if (!record.summary.trim()) fail('SESSION_INVALID', 'Write a nonempty handoff summary before closing a session.');
    for (const key of ['completed', 'nextSteps', 'blockers', 'evidence']) {
      if (!Array.isArray(input[key]) || input[key].length > 24) fail('SESSION_INVALID', 'Handoff lists are limited to 24 items.');
      record[key] = input[key].map((x: unknown) => safeText(x, 1000));
    }
    const unlock = this.lock();
    try {
      const ledger = this.read(), s = ledger.sessions.find(x => x.id === input.sessionId);
      if (!s) fail('SESSION_NOT_FOUND', 'Unknown session.', 404);
      if (sessionId !== undefined && (this.view(s).state !== 'active' || !s.capabilities.includes('handoff.write'))) fail('SESSION_DENIED', 'This session cannot write a handoff.', 403);
      const tokenHashes = new Set(ledger.sessions.map(session => session.tokenHash));
      record.summary = redactSessionTokens(record.summary, tokenHashes);
      for (const key of ['completed', 'nextSteps', 'blockers', 'evidence']) record[key] = record[key].map((item: string) => redactSessionTokens(item, tokenHashes));
      const fingerprint = hash(canonicalJson(record));
      if (Object.hasOwn(s.checkpointHashes, input.id)) {
        if (s.checkpointHashes[input.id] !== fingerprint) fail('SESSION_CONFLICT', 'Handoff id was used with different content.', 409);
        return { ok: true as const, session: this.view(s), replayed: true };
      }
      if (s.revision !== input.expectedRevision) fail('SESSION_CONFLICT', 'Session changed. Refresh before saving this handoff.', 409);
      // An owner can document an expired/revoked grant without restoring access.
      // Closed records are sealed; replay of an identical existing record is safe.
      if (s.state === 'closed') fail('SESSION_DENIED', 'A closed session cannot accept a new handoff.', 403);
      if (s.checkpoints.length >= 32) fail('SESSION_CAPACITY', 'Handoff history is full. Existing evidence is preserved.', 409);
      s.checkpoints.push(record); s.checkpointHashes[input.id] = fingerprint; s.revision++; s.lastUsedAt = new Date(this.now()).toISOString(); this.write(ledger);
      return { ok: true as const, session: this.view(s) };
    } finally { unlock(); }
  }
  /** A grant narrows native authority; it never replaces native budget/authority checks. */
  async execute(sessionId: string, envelope: any, snapshot: any, dispatch: (value: any) => Promise<any>) {
    exact(envelope, ['id', 'expectedStateHash', 'command', 'version']);
    if (!identifier(sessionId) || !identifier(envelope.id) || !digest(envelope.expectedStateHash) || !object(envelope.command) || !versionValid(envelope.version)) fail('SESSION_INVALID', 'A stable command id, current state hash and pinned version are required.');
    // Copy once before an await; a caller cannot mutate the approved command later.
    envelope = JSON.parse(canonicalJson(envelope));
    const unlock = this.lock();
    try {
      const ledger = this.read(), s = ledger.sessions.find(x => x.id === sessionId);
      if (!s || this.view(s).state !== 'active') fail('SESSION_DENIED', 'The session is expired, closed or revoked.', 403);
      const current = this.getVersion();
      if (!versionValid(current) || current.dirty || !sameVersion(current, s.version) || !sameVersion(envelope.version, s.version)) fail('VERSION_CONFLICT', 'Code or skill/tool versions changed. Open a newly reviewed session before dispatch.', 409);
      if (this.getRepository() !== s.repository.toLowerCase()) fail('SESSION_REPOSITORY', 'The checkout’s GitHub account/repository changed after this session was granted.', 409);
      const command = envelope.command;
      const capability = command.action === 'enqueue_job' ? 'jobs.enqueue' : command.action === 'cancel_job' ? 'jobs.cancel' : null;
      if (!capability || !s.capabilities.includes(capability)) fail('SESSION_DENIED', 'This session does not allow that operation.', 403);
      const allowed = command.action === 'enqueue_job'
        ? ['action', 'companyId', 'departmentId', 'officeId', 'employeeId', 'goal', 'mode', 'provider', 'model', 'maxTokens', 'maxUsd', 'maxMinutes', 'priceRates', 'dueAt', 'dependencies', 'contextHash', 'cacheKey', 'promptVersion', 'idempotencyKey', 'authorized', 'allowedTools']
        : ['action', 'companyId', 'departmentId', 'jobId'];
      if (Object.keys(command).some(key => !allowed.includes(key))) fail('SESSION_DENIED', 'This command includes fields outside the department grant.', 403);
      if (command.companyId !== s.companyId) fail('SESSION_SCOPE', 'The command is outside this company.', 403);
      const departments = Array.isArray(snapshot?.departments) ? snapshot.departments : [];
      if (!departments.some((d: any) => object(d) && d.id === s.departmentId && d.companyId === s.companyId)) fail('SESSION_SCOPE', 'The department is not in the current company.', 403);
      const rows = command.action === 'enqueue_job' ? snapshot?.employees : snapshot?.jobs;
      const target = Array.isArray(rows) ? rows.find((r: any) => object(r) && r.id === (command.action === 'enqueue_job' ? command.employeeId : command.jobId)) : null;
      if (!target || target.companyId !== s.companyId || target.departmentId !== s.departmentId || (command.departmentId !== undefined && command.departmentId !== s.departmentId)) fail('SESSION_SCOPE', 'The employee or job is outside the granted department.', 403);
      if (command.action === 'enqueue_job' && target.officeId && command.officeId !== target.officeId) fail('SESSION_SCOPE', 'Use the employee’s existing office.', 403);
      if (command.action === 'enqueue_job') {
        if ((command.authorized !== undefined && command.authorized !== false) || (command.allowedTools !== undefined && (!Array.isArray(command.allowedTools) || command.allowedTools.length))) fail('SESSION_DENIED', 'Chat sessions cannot grant job authority or tool access.', 403);
        if (!identifier(command.officeId) || !identifier(command.employeeId) || typeof command.goal !== 'string' || !command.goal.trim() || Buffer.byteLength(command.goal) > 20000
          || !Number.isSafeInteger(command.maxTokens) || command.maxTokens < 1 || command.maxTokens > 1000000 || typeof command.maxMinutes !== 'number' || !Number.isFinite(command.maxMinutes) || command.maxMinutes < 0.01 || command.maxMinutes > 1440
          || (command.mode !== undefined && !['manual', 'provider'].includes(command.mode)) || (command.provider !== undefined && !['anthropic', 'openai', 'ollama'].includes(command.provider))
          || (command.model !== undefined && (typeof command.model !== 'string' || Buffer.byteLength(command.model) > 200)) || (command.mode === 'provider' && !command.model?.trim())) fail('SESSION_INVALID', 'Provide a valid office, goal, model and bounded token/time limits.');
        if (command.dependencies !== undefined) {
          if (!Array.isArray(command.dependencies) || command.dependencies.length > 100 || new Set(command.dependencies).size !== command.dependencies.length || !command.dependencies.every(identifier)) fail('SESSION_INVALID', 'Use a bounded list of existing dependency job ids.');
          if (command.dependencies.some((id: string) => !Array.isArray(snapshot.jobs) || !snapshot.jobs.some((job: any) => object(job) && job.id === id && job.companyId === s.companyId && job.departmentId === s.departmentId))) fail('SESSION_SCOPE', 'Job dependencies must remain in the granted department.', 403);
        }
      }
      const amount = command.action === 'enqueue_job' ? command.maxUsd : 0;
      if (!finiteUsd(amount) || amount > 1000) fail('SESSION_INVALID', 'An explicit finite job budget of at most $1,000 is required.');
      const canonical = canonicalJson({ expectedStateHash: envelope.expectedStateHash, command, version: s.version });
      if (redactSessionTokens(canonical, new Set(ledger.sessions.map(session => session.tokenHash))) !== canonical) fail('SESSION_INVALID', 'Remove session credentials from the job request.');
      const fingerprint = hash(canonical);
      let receipt = Object.hasOwn(s.receipts, envelope.id) ? s.receipts[envelope.id] : undefined;
      if (receipt && receipt.fingerprint !== fingerprint) fail('SESSION_CONFLICT', 'Command id was already used with different content.', 409);
      if (receipt?.state === 'applied') return { ok: true, id: envelope.id, replayed: true, stateHash: receipt.stateHash, session: this.view(s) };
      if (this.view(s).state !== 'active') fail('SESSION_DENIED', 'The session expired while the request was being verified.', 403);
      const nativeId = 'cs_' + hash(s.id + '\0' + envelope.id).slice(0, 48);
      if (!this.inFlight.has(nativeId) && this.inFlight.size >= 8) fail('SESSION_BUSY', 'Native control operations are at capacity. Inspect outstanding receipts before retrying.', 429);
      if (!receipt) {
        if (Object.keys(s.receipts).length >= 500) fail('SESSION_CAPACITY', 'Session receipts are full. Existing receipts are retained.', 409);
        if (micros(s.reservedUsd) + micros(amount) > micros(s.maxTotalUsd)) fail('SESSION_BUDGET', 'This job exceeds the remaining session budget.', 403);
        receipt = { fingerprint, state: 'pending', reservedUsd: amount }; s.receipts[envelope.id] = receipt;
        s.reservedUsd = (micros(s.reservedUsd) + micros(amount)) / 1e6; s.revision++; this.write(ledger);
      }
      // Receipt identity is namespaced; uncertain delivery can safely replay only the same body.
      try {
        const nativeCommand = command.action === 'enqueue_job' ? {...command,departmentId:s.departmentId,idempotencyKey:nativeId,allowedTools:[],authorized:false} : command;
        let operation = this.inFlight.get(nativeId);
        if (!operation) {
          operation = Promise.resolve().then(() => dispatch({ id: nativeId, expectedStateHash: envelope.expectedStateHash, command: nativeCommand }));
          this.inFlight.set(nativeId, operation);
          // Count underlying work until it settles, even if the caller timed out.
          // A retry while it is pending reuses this promise, never a second dispatch.
          void operation.then(() => this.inFlight.delete(nativeId), () => this.inFlight.delete(nativeId));
        }
        let timer: ReturnType<typeof setTimeout> | undefined;
        let result: any;
        try {
          result = await Promise.race([operation, new Promise<never>((_resolve, reject) => { timer = setTimeout(() => reject(new Error('Native outcome timed out')), this.dispatchTimeoutMs); })]);
        } finally { if (timer) clearTimeout(timer); }
        if (result?.ok !== true || !digest(result.stateHash)) throw new Error('Unconfirmed native outcome');
        receipt.state = 'applied'; receipt.stateHash = result.stateHash;
        const jobId = result.jobId ?? result.snapshot?.jobs?.find((job: any) => job.companyId === s.companyId && job.departmentId === s.departmentId && job.idempotencyKey === nativeId)?.id;
        if (identifier(jobId)) receipt.jobId = jobId;
        s.lastUsedAt = new Date(this.now()).toISOString(); s.revision++; this.write(ledger);
        return { ok: true, id: envelope.id, replayed: result.replayed === true, stateHash: receipt.stateHash, session: this.view(s) };
      } catch {
        receipt.state = 'uncertain'; s.revision++; this.write(ledger);
        return fail('SESSION_UNCERTAIN', 'The native outcome is uncertain. Keep the same command id and body, inspect state, then replay only that request. Its budget remains reserved.', 503);
      }
    } finally { unlock(); }
  }
}
