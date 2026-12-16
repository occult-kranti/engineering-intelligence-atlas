#!/usr/bin/env node
/** Prepare one department job from raw, pinned Git blobs. No job execution or push.
 * Git contracts: https://git-scm.com/docs/git-worktree (no-checkout),
 * https://git-scm.com/docs/git-cat-file (raw blobs), https://git-scm.com/docs/git.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { setImmediate as yieldTurn } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const OID = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
const FIELDS = ['companyId', 'departmentId', 'jobId', 'baseCommit', 'repository', 'destination'];
const CEILINGS = Object.freeze({ files: 10000, fileBytes: 64 * 1024 * 1024, totalBytes: 512 * 1024 * 1024,
  metadataBytes: 8 * 1024 * 1024, milliseconds: 120000, gitMilliseconds: 10000 });
const sha256 = value => crypto.createHash('sha256').update(value).digest('hex');
const sameStat = (a, b) => ['dev', 'ino', 'size', 'mtimeMs', 'ctimeMs'].every(k => a[k] === b[k]);
const lexists = p => { try { fs.lstatSync(p); return true; } catch (e) { if (e.code === 'ENOENT') return false; throw e; } };
const inside = (root, candidate) => candidate === root || candidate.startsWith(root + path.sep);

export class JobWorktreeError extends Error {
  constructor(code, message, receipt = null) { super(message); this.name = 'JobWorktreeError'; this.code = code; this.receipt = receipt; }
}
const fail = (code, message) => { throw new JobWorktreeError(code, message); };

function validateRequest(request) {
  if (!request || typeof request !== 'object' || Array.isArray(request) || Object.keys(request).length !== FIELDS.length ||
      FIELDS.some(k => typeof request[k] !== 'string') || Object.keys(request).some(k => !FIELDS.includes(k)) ||
      !['companyId', 'departmentId', 'jobId'].every(k => ID.test(request[k])) || !OID.test(request.baseCommit) ||
      !/^[A-Za-z0-9][A-Za-z0-9-]{0,99}\/[A-Za-z0-9][A-Za-z0-9_.-]{0,99}$/.test(request.repository) ||
      !path.isAbsolute(request.destination) || request.destination !== path.resolve(request.destination) ||
      /[\x00-\x1f\x7f]/.test(request.destination) || Buffer.byteLength(request.destination) > 4096) {
    fail('JOB_REQUEST_INVALID', 'Use the six documented string fields, lowercase scope/job ids, an exact commit, owner/name and a canonical absolute destination.');
  }
  return Object.fromEntries(FIELDS.map(k => [k, request[k]]));
}

/** The CLI contract is flat string-valued JSON; reject duplicate keys explicitly. */
export function parseJobRequest(raw) {
  if (typeof raw !== 'string' || Buffer.byteLength(raw) > 65536) fail('JOB_REQUEST_INVALID', 'The job request exceeds 64 KiB.');
  let offset = 0;
  const space = () => { while (/\s/.test(raw[offset] ?? '') && offset < raw.length) offset++; };
  const literal = expected => { space(); if (raw[offset++] !== expected) fail('JOB_REQUEST_INVALID', 'The job request must be one flat JSON object of strings.'); };
  const string = () => {
    space();
    const match = /^"(?:[^"\\\x00-\x1f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"/.exec(raw.slice(offset));
    if (!match) fail('JOB_REQUEST_INVALID', 'The job request must contain valid JSON strings.');
    offset += match[0].length;
    return JSON.parse(match[0]);
  };
  const values = Object.create(null);
  literal('{'); space();
  if (raw[offset] !== '}') {
    for (;;) {
      const key = string(); literal(':');
      if (Object.hasOwn(values, key)) fail('JOB_REQUEST_INVALID', 'Duplicate job-request fields are not allowed.');
      values[key] = string(); space();
      if (raw[offset] !== ',') break;
      offset++;
    }
  }
  literal('}'); space();
  if (offset !== raw.length) fail('JOB_REQUEST_INVALID', 'Trailing job-request content is not allowed.');
  return validateRequest(values);
}

function safePath(name) {
  const parts = name.split('/');
  if (!name || Buffer.byteLength(name) > 2048 || path.isAbsolute(name) || /[\\\x00-\x1f\x7f]/.test(name) ||
      name !== name.normalize('NFC') || parts.some(p => !p || p === '.' || p === '..' || p.toLowerCase() === '.git' ||
        /[:]/.test(p) || /[. ]$/.test(p) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(p))) {
    fail('JOB_TREE_UNSUPPORTED', 'The pinned tree contains an unsafe or nonportable path.');
  }
}

function regularParents(root, name, create = false) {
  let current = root;
  for (const part of name.split('/').slice(0, -1)) {
    current = path.join(current, part);
    if (create && !lexists(current)) fs.mkdirSync(current, {mode: 0o700});
    const info = fs.lstatSync(current);
    if (!info.isDirectory() || info.isSymbolicLink() || fs.realpathSync(current) !== current) fail('JOB_PATH_UNSAFE', 'A worktree path traverses a link or non-directory.');
  }
}

function remoteIdentity(remote) {
  let ownerPath;
  const scp = /^git@github\.com:([^\s?#]+)$/.exec(remote);
  if (scp) ownerPath = scp[1];
  else {
    let url;
    try { url = new URL(remote); } catch { fail('JOB_REPOSITORY_MISMATCH', 'Origin must identify the expected GitHub owner and repository.'); }
    if (url.hostname !== 'github.com' || url.password || url.search || url.hash ||
        !((url.protocol === 'https:' && !url.username && (!url.port || url.port === '443')) ||
          (url.protocol === 'ssh:' && url.username === 'git' && (!url.port || url.port === '22')))) {
      fail('JOB_REPOSITORY_MISMATCH', 'Origin must identify the expected GitHub owner and repository without embedded credentials.');
    }
    ownerPath = url.pathname.slice(1);
  }
  return ownerPath.replace(/\.git$/, '').toLowerCase();
}

function newJson(file, value) {
  const data = JSON.stringify(value, null, 2) + '\n';
  if (Buffer.byteLength(data) > 65536) fail('JOB_RECEIPT_INVALID', 'Job receipt exceeds its bound.');
  const fd = fs.openSync(file, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_NOFOLLOW, 0o600);
  try { fs.writeFileSync(fd, data); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  if (process.platform !== 'win32') {
    const directory = fs.openSync(path.dirname(file), 'r');
    try { fs.fsyncSync(directory); } finally { fs.closeSync(directory); }
  }
  return sha256(data);
}

/** All mutations are confined to new Git branch/worktree metadata and new files.
 * Source files, source HEAD/index, previous job paths and incomplete jobs are preserved.
 */
export async function createJobWorktree({repoRoot, request: input, signal, limits: overrides = {}}) {
  const request = validateRequest(input);
  if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides) || Object.keys(overrides).some(k => !Object.hasOwn(CEILINGS, k))) fail('JOB_LIMIT_INVALID', 'Unknown job setup limit.');
  const limits = {...CEILINGS, ...overrides};
  if (Object.entries(limits).some(([key, value]) => !Number.isSafeInteger(value) || value < 1 || value > CEILINGS[key])) fail('JOB_LIMIT_INVALID', 'Job setup limits must be positive integers within the reviewed ceilings.');
  const deadline = Date.now() + limits.milliseconds;
  const gate = () => {
    if (signal?.aborted) fail('JOB_CANCELLED', 'Job setup was cancelled; inspect any preserved partial worktree.');
    if (Date.now() >= deadline) fail('JOB_DEADLINE', 'Job setup exceeded its wall-clock budget; inspect any preserved partial worktree.');
  };
  gate();
  const root = fs.realpathSync(path.resolve(repoRoot));
  const destination = request.destination, parent = path.dirname(destination);
  if (lexists(destination)) fail('JOB_DESTINATION_EXISTS', 'Choose a new destination; existing paths are never replaced.');
  const parentInfo = fs.lstatSync(parent);
  if (!parentInfo.isDirectory() || parentInfo.isSymbolicLink() || fs.realpathSync(parent) !== parent ||
      (process.platform !== 'win32' && ((parentInfo.mode & 0o022) || (process.getuid && parentInfo.uid !== process.getuid())))) {
    fail('JOB_PATH_UNSAFE', 'Use an existing canonical destination parent owned by this account without group/world write access.');
  }
  const hooks = fs.mkdtempSync(path.join(os.tmpdir(), 'donna-job-hooks-'));
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));
  Object.assign(env, {GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_SYSTEM: os.devNull, GIT_CONFIG_GLOBAL: os.devNull,
    GIT_ATTR_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0', GIT_NO_REPLACE_OBJECTS: '1', GIT_NO_LAZY_FETCH: '1',
    GIT_ALLOW_PROTOCOL: '', GIT_PROTOCOL_FROM_USER: '0', GIT_OPTIONAL_LOCKS: '0', LC_ALL: 'C'});
  const prefix = ['--no-pager', '--no-optional-locks', '--no-replace-objects', '-c', `core.hooksPath=${hooks}`,
    '-c', 'core.fsmonitor=false', '-c', 'core.untrackedCache=false', '-c', 'core.autocrlf=false',
    '-c', 'core.sparseCheckout=false', '-c', 'core.sparseCheckoutCone=false', '-c', 'gc.auto=0',
    '-c', 'maintenance.auto=false', '-c', 'protocol.allow=never'];
  // Materialization stays isolated from inherited configuration. Identity
  // checks additionally inspect normal Git configuration, because the finished
  // worktree will inherit global/system and conditional URL rewrite rules.
  const normalIdentityEnv = {...env};
  for (const key of ['GIT_CONFIG_NOSYSTEM', 'GIT_CONFIG_SYSTEM', 'GIT_CONFIG_GLOBAL']) delete normalIdentityEnv[key];
  const callerIdentityEnv = {...normalIdentityEnv};
  for (const [key, value] of Object.entries(process.env)) {
    if (/^GIT_CONFIG_(?:GLOBAL|SYSTEM|NOSYSTEM|COUNT|KEY_\d+|VALUE_\d+|PARAMETERS)$/.test(key)) callerIdentityEnv[key] = value;
  }
  const git = (cwd, args, {optional = false, input, bytes = false, maximum = limits.metadataBytes, environment = env} = {}) => {
    gate();
    try {
      const result = execFileSync('git', [...prefix, '-C', cwd, ...args], {env: environment, encoding: bytes ? null : 'utf8',
        timeout: Math.min(limits.gitMilliseconds, Math.max(1, deadline - Date.now())), maxBuffer: maximum,
        input, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true});
      gate(); return result;
    } catch (error) {
      if (error instanceof JobWorktreeError) throw error;
      if (optional && error.status === 1) return null;
      fail('JOB_GIT_FAILED', 'A bounded local Git operation failed. No remote operation or automatic recovery was attempted.');
    }
  };
  let startReceipt = null, mutated = false, phase = 'preflight', fileCount = 0, copiedBytes = 0;
  const branch = `jobs/${request.departmentId}/${request.jobId}`;
  const receiptId = `donna-job-${request.jobId}-${crypto.randomUUID()}`;
  const baseReceipt = {schemaVersion: 1, companyId: request.companyId, departmentId: request.departmentId, jobId: request.jobId,
    repository: request.repository, baseCommit: request.baseCommit, branch, destination, executionStarted: false, pushed: false};
  const assertRepository = cwd => {
    const expected = request.repository.toLowerCase();
    for (const key of ['remote.origin.url', 'remote.origin.pushurl']) {
      const value = git(cwd, ['config', '--get-all', key], {optional: true});
      if (value === null && key.endsWith('pushurl')) continue;
      if (value === null || value.trim().includes('\n') || remoteIdentity(value.trim()) !== expected) fail('JOB_REPOSITORY_MISMATCH', 'Origin and any push URL must match the requested owner/name.');
    }
    // get-url resolves insteadOf/pushInsteadOf without invoking a transport.
    // Require the isolated, normal and caller-specific views to agree; a
    // temporary environment override must not disguise a different saved target.
    for (const environment of [env, normalIdentityEnv, callerIdentityEnv]) {
      for (const push of [false, true]) {
        let value;
        try { value = git(cwd, ['remote', 'get-url', ...(push ? ['--push'] : []), '--all', 'origin'], {environment, maximum: 65536}); }
        catch (error) {
          if (error.code !== 'JOB_GIT_FAILED') throw error;
          fail('JOB_REPOSITORY_MISMATCH', 'The effective GitHub origin could not be verified without transport. Inspect the account configuration.');
        }
        const urls = value.trim().split('\n');
        if (urls.length !== 1 || remoteIdentity(urls[0]) !== expected) fail('JOB_REPOSITORY_MISMATCH', 'The effective fetch and push destinations must each identify only the requested GitHub owner/name.');
      }
    }
  };
  try {
    if (git(root, ['rev-parse', '--is-inside-work-tree']).trim() !== 'true' || fs.realpathSync(git(root, ['rev-parse', '--show-toplevel']).trim()) !== root) fail('JOB_SOURCE_INVALID', 'Use the root of a versioned working tree.');
    const gitDir = fs.realpathSync(git(root, ['rev-parse', '--absolute-git-dir']).trim());
    const common = fs.realpathSync(path.resolve(root, git(root, ['rev-parse', '--git-common-dir']).trim()));
    if ([root, gitDir, common].some(p => inside(p, destination))) fail('JOB_PATH_UNSAFE', 'The destination must be outside the source worktree and Git metadata.');
    if (git(root, ['config', '--get', 'extensions.partialclone'], {optional: true}) !== null ||
        git(root, ['config', '--get-regexp', '^remote\..*\.promisor$'], {optional: true}) !== null) fail('JOB_SOURCE_INVALID', 'Use a complete local clone; implicit object fetching is not allowed.');
    assertRepository(root);
    if (git(root, ['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`], {optional: true}) !== null) fail('JOB_BRANCH_EXISTS', 'This department/job branch already exists. Inspect its handoff; do not overwrite it.');
    const objectFormat = git(root, ['rev-parse', '--show-object-format']).trim();
    if (!['sha1', 'sha256'].includes(objectFormat) || request.baseCommit.length !== (objectFormat === 'sha1' ? 40 : 64)) fail('JOB_SOURCE_INVALID', 'Unsupported commit object format.');
    const rawTree = git(root, ['ls-tree', '-rz', '--full-tree', request.baseCommit]);
    const rows = rawTree.split('\0').filter(Boolean).map(line => {
      const match = /^(100644|100755) blob ([a-f0-9]{40,64})\t(.+)$/.exec(line);
      if (!match || !OID.test(match[2])) fail('JOB_TREE_UNSUPPORTED', 'Only regular tracked files are supported; links, submodules and special entries require separate review.');
      safePath(match[3]); return {mode: match[1], oid: match[2], name: match[3]};
    });
    if (!rows.length || rows.length > limits.files || new Set(rows.map(r => r.name.toLowerCase())).size !== rows.length) fail('JOB_TREE_UNSUPPORTED', 'The tree is empty, exceeds its file limit, or contains case-colliding paths.');
    const pathPrefixes = new Map();
    for (const {name} of rows) {
      const parts = name.split('/');
      for (let i = 1; i <= parts.length; i++) {
        const prefix = parts.slice(0, i).join('/'), folded = prefix.toLowerCase();
        if (pathPrefixes.has(folded) && pathPrefixes.get(folded) !== prefix) fail('JOB_TREE_UNSUPPORTED', 'The tree contains case-colliding directory or file names.');
        pathPrefixes.set(folded, prefix);
      }
    }
    const manifestRelative = `.donna/jobs/${request.jobId}.json`;
    if (rows.some(r => ['.donna', '.donna/jobs', manifestRelative].includes(r.name.toLowerCase()))) fail('JOB_MANIFEST_EXISTS', 'The reserved job manifest path already exists in the pinned tree.');
    const sizes = git(root, ['cat-file', '--batch-check'], {input: rows.map(r => r.oid).join('\n') + '\n'}).trim().split('\n');
    if (sizes.length !== rows.length) fail('JOB_TREE_UNSUPPORTED', 'Git object inventory is incomplete.');
    let totalBytes = 0;
    rows.forEach((row, i) => {
      const match = /^([a-f0-9]{40,64}) blob (\d+)$/.exec(sizes[i]);
      if (!match || match[1] !== row.oid || !Number.isSafeInteger(Number(match[2])) || Number(match[2]) > limits.fileBytes) fail('JOB_TREE_UNSUPPORTED', 'A required local blob is missing or exceeds its byte limit.');
      row.size = Number(match[2]); totalBytes += row.size;
    });
    if (totalBytes > limits.totalBytes) fail('JOB_TREE_UNSUPPORTED', 'The worktree exceeds its total byte limit.');
    const expectedIndex = rows.map(r => `${r.mode} ${r.oid} 0\t${r.name}\0`).join('');
    const assertCleanSource = (cwd = root) => {
      if (git(cwd, ['rev-parse', '--verify', 'HEAD']).trim() !== request.baseCommit ||
          git(cwd, ['ls-files', '--stage', '-z']) !== expectedIndex ||
          git(cwd, ['ls-files', '--others', '--exclude-standard', '-z']).length) fail('JOB_SOURCE_DIRTY', 'The worktree must remain at the exact pinned commit with no staged, modified or untracked files.');
      for (const row of rows) {
        gate(); regularParents(cwd, row.name);
        const source = path.join(cwd, row.name), before = fs.lstatSync(source);
        if (!before.isFile() || before.isSymbolicLink() || before.nlink !== 1 || before.size !== row.size ||
            (process.platform !== 'win32' && Boolean(before.mode & 0o111) !== (row.mode === '100755'))) fail('JOB_SOURCE_DIRTY', 'Tracked source type, length or mode differs from the pinned tree.');
        const fd = fs.openSync(source, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
        try {
          if (!sameStat(before, fs.fstatSync(fd))) fail('JOB_SOURCE_DIRTY', 'Source changed during verification.');
          const hash = crypto.createHash(objectFormat).update(`blob ${row.size}\0`), buffer = Buffer.allocUnsafe(65536);
          let length = 0, n;
          while ((n = fs.readSync(fd, buffer, 0, buffer.length, null))) { gate(); length += n; if (length > row.size) fail('JOB_SOURCE_DIRTY', 'Source grew during verification.'); hash.update(buffer.subarray(0, n)); }
          if (length !== row.size || hash.digest('hex') !== row.oid || !sameStat(before, fs.fstatSync(fd)) || !sameStat(before, fs.lstatSync(source))) fail('JOB_SOURCE_DIRTY', 'Tracked bytes changed or differ from the pinned tree.');
        } finally { fs.closeSync(fd); }
      }
      if (git(cwd, ['rev-parse', '--verify', 'HEAD']).trim() !== request.baseCommit || git(cwd, ['ls-files', '--stage', '-z']) !== expectedIndex ||
          git(cwd, ['ls-files', '--others', '--exclude-standard', '-z']).length) fail('JOB_SOURCE_DIRTY', 'Worktree changed during verification.');
    };
    assertCleanSource();
    if (!sameStat(parentInfo, fs.lstatSync(parent)) && (parentInfo.ino !== fs.lstatSync(parent).ino || parentInfo.dev !== fs.lstatSync(parent).dev)) fail('JOB_PATH_UNSAFE', 'Destination parent changed.');
    if (lexists(destination)) fail('JOB_DESTINATION_EXISTS', 'The destination appeared during preflight; it was preserved.');
    startReceipt = path.join(parent, `${receiptId}-preparing.json`);
    newJson(startReceipt, {...baseReceipt, setupState: 'preparing', createdAt: new Date().toISOString(), files: rows.length, bytes: totalBytes, sourceTreeSha256: sha256(rawTree)});
    phase = 'create-worktree'; mutated = true;
    git(root, ['worktree', 'add', '--no-checkout', '-b', branch, '--', destination, request.baseCommit]);
    if (fs.realpathSync(destination) !== destination || !fs.lstatSync(destination).isDirectory()) fail('JOB_PATH_UNSAFE', 'New worktree identity could not be verified.');
    fs.chmodSync(destination, 0o700);
    phase = 'materialize';
    git(destination, ['read-tree', request.baseCommit]);
    for (const row of rows) {
      await yieldTurn(); gate(); regularParents(destination, row.name, true);
      const raw = git(root, ['cat-file', 'blob', row.oid], {bytes: true, maximum: Math.max(row.size + 1, 1024)});
      if (raw.length !== row.size || crypto.createHash(objectFormat).update(`blob ${raw.length}\0`).update(raw).digest('hex') !== row.oid) fail('JOB_BLOB_CHANGED', 'Local blob bytes differ from the pinned object id.');
      const target = path.join(destination, row.name);
      const fd = fs.openSync(target, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_NOFOLLOW, 0o600);
      try { fs.writeFileSync(fd, raw); fs.fchmodSync(fd, row.mode === '100755' ? 0o755 : 0o644); fs.fsyncSync(fd); }
      finally { fs.closeSync(fd); }
      fileCount++; copiedBytes += raw.length;
    }
    phase = 'verify'; assertCleanSource();
    if (git(destination, ['rev-parse', '--verify', 'HEAD']).trim() !== request.baseCommit ||
        git(destination, ['rev-parse', '--abbrev-ref', 'HEAD']).trim() !== branch ||
        git(destination, ['ls-files', '--stage', '-z']) !== expectedIndex) fail('JOB_SOURCE_DIRTY', 'New worktree Git identity changed while files were materialized.');
    assertCleanSource(destination);
    // Conditional Git configuration can differ on the new jobs/* branch or
    // worktree path. Verify the actual destination before recording success.
    assertRepository(root); assertRepository(destination);
    phase = 'manifest'; regularParents(destination, manifestRelative, true);
    const manifest = {schemaVersion: 1, setupState: 'prepared', companyId: request.companyId, departmentId: request.departmentId,
      jobId: request.jobId, repository: request.repository, branch, baseCommit: request.baseCommit,
      sourceTreeSha256: sha256(rawTree), files: fileCount, bytes: copiedBytes, preparedAt: new Date().toISOString(), executionStarted: false,
      reviewRequired: 'Review and commit this manifest plus job changes before granting execution. Setup does not grant tools or spending authority.'};
    const manifestPath = path.join(destination, manifestRelative), manifestSha256 = newJson(manifestPath, manifest);
    const receiptPath = path.join(parent, `${receiptId}-prepared.json`);
    const result = {...baseReceipt, ok: true, setupState: 'prepared', receiptPath, startReceipt, manifestPath, manifestSha256,
      files: fileCount, bytes: copiedBytes, sourceFilesPreserved: true, sourceHeadPreserved: true, sourceIndexPreserved: true,
      commitCreated: false, manifestNeedsReviewAndCommit: true};
    newJson(receiptPath, result);
    return result;
  } catch (error) {
    const known = error instanceof JobWorktreeError;
    const code = known ? error.code : 'JOB_SETUP_FAILED';
    const message = known ? error.message : 'Local job setup failed. Existing and partial files were preserved; inspect the receipt before retrying.';
    const receipt = {...baseReceipt, ok: false, setupState: 'incomplete', phase, code, startReceipt,
      gitStateMayExist: mutated, destinationExists: lexists(destination), filesMaterialized: fileCount,
      bytesMaterialized: copiedBytes, automaticCleanupPerformed: false, requiresInspection: mutated};
    if (startReceipt) {
      const failedPath = path.join(parent, `${receiptId}-incomplete.json`);
      try { newJson(failedPath, receipt); receipt.receiptPath = failedPath; }
      catch { receipt.receiptPath = startReceipt; receipt.finalReceiptUnavailable = true; }
    }
    throw new JobWorktreeError(code, message, receipt);
  } finally {
    // Only this process's empty temporary hook directory is removed. Git branches,
    // registered worktrees, receipts and job files are never auto-cleaned.
    try { fs.rmdirSync(hooks); } catch { /* preserve unexpected temp evidence */ }
  }
}

function readRequest(file) {
  const before = fs.lstatSync(file);
  if (!before.isFile() || before.isSymbolicLink() || before.nlink !== 1 || before.size > 65536) fail('JOB_REQUEST_INVALID', 'Request must be a bounded, singly linked regular JSON file.');
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const buffer = Buffer.alloc(before.size + 1), length = fs.readSync(fd, buffer, 0, buffer.length, 0);
    if (length !== before.size || !sameStat(before, fs.fstatSync(fd)) || !sameStat(before, fs.lstatSync(file))) fail('JOB_REQUEST_INVALID', 'The request changed while reading.');
    return parseJobRequest(new TextDecoder('utf-8', {fatal: true}).decode(buffer.subarray(0, length)));
  } finally { fs.closeSync(fd); }
}

export async function main(args = process.argv.slice(2)) {
  let requestFile, repoRoot = fileURLToPath(new URL('../', import.meta.url));
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--help') {
      process.stdout.write('Usage: node tools/donna-job-worktree.mjs --request /absolute/request.json [--repo-root /checkout]\nRequest fields: companyId, departmentId, jobId, baseCommit, repository (owner/name), destination (new absolute path). Scope/job ids use lowercase letters, digits, hyphens and underscores. The destination parent must already exist and be owned by this account. Source must be clean at the exact reviewed commit. No hooks, filters, fetches, installs, execution, commits, pushes or cleanup of partial Git state. A new untracked .donna/jobs/<jobId>.json must be reviewed and committed before an execution grant.\n');
      return 0;
    }
    if (!['--request', '--repo-root'].includes(args[i]) || !args[i + 1] || args[i + 1].startsWith('--')) fail('JOB_REQUEST_INVALID', 'Use --request PATH and optional --repo-root PATH.');
    if (args[i] === '--request') { if (requestFile) fail('JOB_REQUEST_INVALID', 'Only one request is supported.'); requestFile = args[++i]; }
    else repoRoot = args[++i];
  }
  if (!requestFile) fail('JOB_REQUEST_INVALID', '--request is required.');
  const controller = new AbortController(), interrupt = () => controller.abort();
  process.once('SIGINT', interrupt);
  try { process.stdout.write(JSON.stringify(await createJobWorktree({repoRoot, request: readRequest(requestFile), signal: controller.signal})) + '\n'); return 0; }
  finally { process.removeListener('SIGINT', interrupt); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try { process.exitCode = await main(); }
  catch (error) {
    const code = error instanceof JobWorktreeError ? error.code : 'JOB_SETUP_FAILED';
    process.stderr.write(JSON.stringify({ok: false, code, message: error instanceof JobWorktreeError ? error.message : 'Job setup could not be completed.', receipt: error.receipt ?? null}) + '\n');
    process.exitCode = code === 'JOB_CANCELLED' ? 130 : 1;
  }
}
