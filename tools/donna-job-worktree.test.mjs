import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createJobWorktree, parseJobRequest, JobWorktreeError } from './donna-job-worktree.mjs';

const tool = fileURLToPath(new URL('./donna-job-worktree.mjs', import.meta.url));
const hash = p => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
function fixture(t, objectFormat = 'sha1') {
  const parent = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'donna-job-fixture-')));
  t.after(() => fs.rmSync(parent, {recursive: true, force: true}));
  const repoRoot = path.join(parent, 'source'), hooks = path.join(parent, 'safe-hooks');
  fs.mkdirSync(repoRoot, {mode: 0o700}); fs.mkdirSync(hooks, {mode: 0o700});
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  Object.assign(env, {GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_SYSTEM: os.devNull, GIT_TERMINAL_PROMPT: '0'});
  const gitAt = (cwd, ...args) => execFileSync('git', ['-c', `core.hooksPath=${hooks}`, '-c', 'core.fsmonitor=false',
    '-c', 'user.name=Offline Fixture', '-c', 'user.email=fixture@example.invalid', '-c', 'commit.gpgSign=false', '-C', cwd, ...args],
    {env, encoding: 'utf8', timeout: 10000, maxBuffer: 8 * 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe']}).trim();
  const git = (...args) => gitAt(repoRoot, ...args);
  git('init', '-q', '--initial-branch=main', `--object-format=${objectFormat}`);
  git('remote', 'add', 'origin', 'https://github.com/fixture-owner/fixture-repo.git');
  fs.writeFileSync(path.join(repoRoot, 'README.md'), 'reviewed base\n');
  fs.mkdirSync(path.join(repoRoot, 'lib'));
  fs.writeFileSync(path.join(repoRoot, 'lib', 'example.mjs'), 'export const fixture = true;\n');
  const commit = () => { git('add', '--all'); git('commit', '-qm', 'Offline fixture'); return git('rev-parse', 'HEAD'); };
  const baseCommit = commit();
  const request = {companyId: 'fixture-company', departmentId: 'engineering', jobId: 'job-1', baseCommit,
    repository: 'fixture-owner/fixture-repo', destination: path.join(parent, 'job-1')};
  return {parent, repoRoot, git, gitAt, request, commit};
}
const code = expected => error => error instanceof JobWorktreeError && error.code === expected;

test('creates a scoped raw worktree, preserves source and records reviewable manifest', async t => {
  const f = fixture(t);
  const index = hash(path.join(f.repoRoot, '.git', 'index')), source = hash(path.join(f.repoRoot, 'README.md'));
  const result = await createJobWorktree({repoRoot: f.repoRoot, request: f.request});
  assert.equal(result.ok, true); assert.equal(result.branch, 'jobs/engineering/job-1');
  assert.equal(f.git('rev-parse', 'HEAD'), f.request.baseCommit);
  assert.equal(f.git('rev-parse', '--abbrev-ref', 'HEAD'), 'main');
  assert.equal(hash(path.join(f.repoRoot, '.git', 'index')), index);
  assert.equal(hash(path.join(f.repoRoot, 'README.md')), source);
  assert.equal(hash(path.join(f.request.destination, 'README.md')), source);
  assert.equal(f.gitAt(f.request.destination, 'rev-parse', '--abbrev-ref', 'HEAD'), result.branch);
  const manifest = JSON.parse(fs.readFileSync(result.manifestPath, 'utf8'));
  assert.equal(manifest.companyId, 'fixture-company'); assert.equal(manifest.departmentId, 'engineering');
  assert.equal(manifest.baseCommit, f.request.baseCommit); assert.equal(manifest.executionStarted, false);
  assert.equal(manifest.setupState, 'prepared'); assert.equal(result.manifestNeedsReviewAndCommit, true);
  assert.equal(result.commitCreated, false); assert.equal(result.pushed, false);
  assert.equal(JSON.parse(fs.readFileSync(result.receiptPath, 'utf8')).manifestSha256, hash(result.manifestPath));
  assert.equal(JSON.parse(fs.readFileSync(result.startReceipt, 'utf8')).setupState, 'preparing');
  assert.equal(fs.statSync(result.receiptPath).mode & 0o077, 0);
  assert.equal(fs.statSync(f.request.destination).mode & 0o077, 0);
});

test('configured fsmonitor, clean/process filters and Git hooks never execute', async t => {
  const f = fixture(t);
  fs.writeFileSync(path.join(f.repoRoot, '.gitattributes'), '*.md filter=trip\n');
  f.request.baseCommit = f.commit();
  const marker = path.join(f.parent, 'must-not-run');
  const script = path.join(f.repoRoot, '.git', 'untrusted-helper');
  fs.writeFileSync(script, `#!/usr/bin/env node\nrequire('node:fs').writeFileSync(${JSON.stringify(marker)}, 'ran');\n`);
  fs.chmodSync(script, 0o755);
  const hooks = path.join(f.repoRoot, '.git', 'untrusted-hooks'); fs.mkdirSync(hooks);
  for (const name of ['post-checkout', 'reference-transaction']) { fs.copyFileSync(script, path.join(hooks, name)); fs.chmodSync(path.join(hooks, name), 0o755); }
  f.git('config', 'core.fsmonitor', script); f.git('config', 'core.hooksPath', hooks);
  for (const mode of ['clean', 'smudge', 'process']) f.git('config', `filter.trip.${mode}`, script);
  f.git('config', 'filter.trip.required', 'true');
  const result = await createJobWorktree({repoRoot: f.repoRoot, request: f.request});
  assert.equal(result.ok, true); assert.equal(fs.existsSync(marker), false);
  assert.equal(fs.readFileSync(path.join(f.request.destination, 'README.md'), 'utf8'), 'reviewed base\n');
});

test('inherited GIT_DIR, worktree, config injection and trace environment are discarded', async t => {
  const f = fixture(t), original = {};
  const injected = {GIT_DIR: path.join(f.parent, 'missing'), GIT_WORK_TREE: f.parent, GIT_CONFIG_COUNT: '1',
    GIT_CONFIG_KEY_0: 'core.fsmonitor', GIT_CONFIG_VALUE_0: '/nonexistent-command', GIT_TRACE: path.join(f.parent, 'trace')};
  for (const [key, value] of Object.entries(injected)) { original[key] = process.env[key]; process.env[key] = value; }
  try { assert.equal((await createJobWorktree({repoRoot: f.repoRoot, request: f.request})).ok, true); }
  finally { for (const key of Object.keys(injected)) if (original[key] === undefined) delete process.env[key]; else process.env[key] = original[key]; }
  assert.equal(fs.existsSync(injected.GIT_TRACE), false);
});

test('raw source edits, staged changes and untracked files block before Git mutations', async t => {
  for (const kind of ['modified', 'staged', 'untracked']) {
    const f = fixture(t);
    if (kind === 'untracked') fs.writeFileSync(path.join(f.repoRoot, 'new.txt'), 'unfinished');
    else { fs.writeFileSync(path.join(f.repoRoot, 'README.md'), 'unreviewed new data\n'); if (kind === 'staged') f.git('add', 'README.md'); }
    await assert.rejects(createJobWorktree({repoRoot: f.repoRoot, request: f.request}), code('JOB_SOURCE_DIRTY'));
    assert.equal(fs.existsSync(f.request.destination), false);
    assert.equal(f.git('for-each-ref', '--format=%(refname)', 'refs/heads/jobs'), '');
    assert.equal(fs.readdirSync(f.parent).some(name => name.startsWith('donna-job-')), false);
  }
});

test('assume-unchanged and skip-worktree index flags cannot hide changed source bytes', async t => {
  for (const flag of ['--assume-unchanged', '--skip-worktree']) {
    const f = fixture(t);
    f.git('update-index', flag, 'README.md');
    fs.writeFileSync(path.join(f.repoRoot, 'README.md'), 'hidden unreviewed bytes');
    await assert.rejects(createJobWorktree({repoRoot: f.repoRoot, request: f.request}), code('JOB_SOURCE_DIRTY'));
    assert.equal(fs.existsSync(f.request.destination), false);
  }
});

test('old base commit cannot silently substitute for current source HEAD', async t => {
  const f = fixture(t);
  fs.writeFileSync(path.join(f.repoRoot, 'README.md'), 'new commit'); f.commit();
  await assert.rejects(createJobWorktree({repoRoot: f.repoRoot, request: f.request}), code('JOB_SOURCE_DIRTY'));
  assert.equal(fs.existsSync(f.request.destination), false);
});

test('origin and push owner mismatch are rejected without credential disclosure', async t => {
  for (const [key, remote] of [['remote.origin.url', 'https://github.com/wrong-owner/fixture-repo.git'],
    ['remote.origin.pushurl', 'git@github.com:wrong-owner/fixture-repo.git'],
    ['remote.origin.url', 'https://private-token@example.invalid/repo.git']]) {
    const f = fixture(t); f.git('config', key, remote);
    let error; try { await createJobWorktree({repoRoot: f.repoRoot, request: f.request}); } catch (e) { error = e; }
    assert.equal(error.code, 'JOB_REPOSITORY_MISMATCH');
    assert.equal(JSON.stringify({message: error.message, receipt: error.receipt}).includes('private-token'), false);
    assert.equal(fs.existsSync(f.request.destination), false);
  }
});

test('SSH origin with the same GitHub owner/name remains supported', async t => {
  const f = fixture(t); f.git('config', 'remote.origin.url', 'git@github.com:fixture-owner/fixture-repo.git');
  assert.equal((await createJobWorktree({repoRoot: f.repoRoot, request: f.request})).ok, true);
});

test('local URL rewrite rules cannot prepare a job for a different fetch or push account', async t => {
  for (const kind of ['insteadOf', 'pushInsteadOf']) {
    const f = fixture(t);
    f.git('config', `url.git@github.com:wrong-owner/.${kind}`, 'https://github.com/fixture-owner/');
    await assert.rejects(createJobWorktree({repoRoot: f.repoRoot, request: f.request}), code('JOB_REPOSITORY_MISMATCH'));
    assert.equal(fs.existsSync(f.request.destination), false);
    assert.equal(f.git('for-each-ref', '--format=%(refname)', 'refs/heads/jobs'), '');
  }
});

test('global-config overrides are checked for account identity while checkout hooks remain disabled', async t => {
  const f = fixture(t), global = path.join(f.parent, 'synthetic-global.gitconfig');
  fs.writeFileSync(global, '[url "git@github.com:wrong-owner/"]\n\tpushInsteadOf = https://github.com/fixture-owner/\n');
  const previous = process.env.GIT_CONFIG_GLOBAL; process.env.GIT_CONFIG_GLOBAL = global;
  try { await assert.rejects(createJobWorktree({repoRoot: f.repoRoot, request: f.request}), code('JOB_REPOSITORY_MISMATCH')); }
  finally { if (previous === undefined) delete process.env.GIT_CONFIG_GLOBAL; else process.env.GIT_CONFIG_GLOBAL = previous; }
  assert.equal(fs.existsSync(f.request.destination), false);
  assert.equal(f.git('for-each-ref', '--format=%(refname)', 'refs/heads/jobs'), '');
});

test('conditional account rewrites on the new job branch preserve an incomplete worktree instead of claiming prepared', async t => {
  const f = fixture(t), global = path.join(f.parent, 'synthetic-global.gitconfig'), conditional = path.join(f.parent, 'job-only.gitconfig');
  fs.writeFileSync(global, '[includeIf "onbranch:jobs/**"]\n\tpath = '+JSON.stringify(conditional)+'\n');
  fs.writeFileSync(conditional, '[url "git@github.com:wrong-owner/"]\n\tpushInsteadOf = https://github.com/fixture-owner/\n');
  const previous = process.env.GIT_CONFIG_GLOBAL; process.env.GIT_CONFIG_GLOBAL = global;
  let error;
  try { await createJobWorktree({repoRoot: f.repoRoot, request: f.request}); } catch (e) { error = e; }
  finally { if (previous === undefined) delete process.env.GIT_CONFIG_GLOBAL; else process.env.GIT_CONFIG_GLOBAL = previous; }
  assert.equal(error?.code, 'JOB_REPOSITORY_MISMATCH'); assert.equal(error.receipt.phase, 'verify');
  assert.equal(error.receipt.gitStateMayExist, true); assert.equal(error.receipt.automaticCleanupPerformed, false);
  assert.equal(fs.existsSync(path.join(f.request.destination, '.git')), true);
  assert.equal(fs.existsSync(path.join(f.request.destination, '.donna', 'jobs', 'job-1.json')), false);
  assert.equal(JSON.parse(fs.readFileSync(error.receipt.receiptPath, 'utf8')).setupState, 'incomplete');
  assert.equal(f.git('rev-parse', 'HEAD'), f.request.baseCommit);
});

test('multiple effective push targets are rejected even when every target names the same repository', async t => {
  const f = fixture(t);
  f.git('config', '--add', 'remote.origin.pushurl', 'https://github.com/fixture-owner/fixture-repo.git');
  f.git('config', '--add', 'remote.origin.pushurl', 'git@github.com:fixture-owner/fixture-repo.git');
  await assert.rejects(createJobWorktree({repoRoot: f.repoRoot, request: f.request}), code('JOB_REPOSITORY_MISMATCH'));
  assert.equal(fs.existsSync(f.request.destination), false);
});

test('partial clone settings fail closed before any implicit object fetch', async t => {
  const f = fixture(t); f.git('config', 'remote.origin.promisor', 'true');
  f.git('config', 'remote.origin.url', 'ext::must-not-run');
  await assert.rejects(createJobWorktree({repoRoot: f.repoRoot, request: f.request}), code('JOB_SOURCE_INVALID'));
  assert.equal(fs.existsSync(f.request.destination), false);
});

test('existing destination file, directory or symlink is never replaced', async t => {
  for (const kind of ['file', 'directory', 'symlink']) {
    const f = fixture(t);
    if (kind === 'file') fs.writeFileSync(f.request.destination, 'prior evidence');
    if (kind === 'directory') fs.mkdirSync(f.request.destination);
    if (kind === 'symlink') fs.symlinkSync(path.join(f.parent, 'uncreated'), f.request.destination);
    const before = fs.lstatSync(f.request.destination);
    await assert.rejects(createJobWorktree({repoRoot: f.repoRoot, request: f.request}), code('JOB_DESTINATION_EXISTS'));
    assert.equal(fs.lstatSync(f.request.destination).ino, before.ino);
    if (kind === 'file') assert.equal(fs.readFileSync(f.request.destination, 'utf8'), 'prior evidence');
  }
});

test('branch collisions preserve the earlier job and refuse a second destination', async t => {
  const f = fixture(t);
  const result = await createJobWorktree({repoRoot: f.repoRoot, request: f.request});
  const before = hash(result.manifestPath);
  const next = {...f.request, destination: path.join(f.parent, 'second')};
  await assert.rejects(createJobWorktree({repoRoot: f.repoRoot, request: next}), code('JOB_BRANCH_EXISTS'));
  assert.equal(hash(result.manifestPath), before); assert.equal(fs.existsSync(next.destination), false);
});

test('concurrent attempts create at most one branch/worktree for a department job', async t => {
  const f = fixture(t);
  const outcomes = await Promise.allSettled([createJobWorktree({repoRoot: f.repoRoot, request: f.request}),
    createJobWorktree({repoRoot: f.repoRoot, request: {...f.request, destination: path.join(f.parent, 'second')}})]);
  assert.equal(outcomes.filter(v => v.status === 'fulfilled').length, 1);
  assert.equal(outcomes.filter(v => v.status === 'rejected').length, 1);
});

test('source subtree and Git metadata destinations are refused', async t => {
  const f = fixture(t);
  for (const destination of [path.join(f.repoRoot, 'job'), path.join(f.repoRoot, '.git', 'job')]) {
    await assert.rejects(createJobWorktree({repoRoot: f.repoRoot, request: {...f.request, destination}}), code('JOB_PATH_UNSAFE'));
    assert.equal(fs.existsSync(destination), false);
  }
});

test('unsafe destination-parent permissions or aliases are refused', async t => {
  const f = fixture(t);
  const shared = path.join(f.parent, 'shared'); fs.mkdirSync(shared, {mode: 0o777}); fs.chmodSync(shared, 0o777);
  await assert.rejects(createJobWorktree({repoRoot: f.repoRoot, request: {...f.request, destination: path.join(shared, 'job')}}), code('JOB_PATH_UNSAFE'));
  const alias = path.join(f.parent, 'alias'); fs.symlinkSync(f.parent, alias, 'dir');
  await assert.rejects(createJobWorktree({repoRoot: f.repoRoot, request: {...f.request, destination: path.join(alias, 'job')}}), code('JOB_PATH_UNSAFE'));
});

test('tracked symlink and submodule tree entries are refused', async t => {
  const f = fixture(t);
  fs.symlinkSync('README.md', path.join(f.repoRoot, 'alias')); f.request.baseCommit = f.commit();
  await assert.rejects(createJobWorktree({repoRoot: f.repoRoot, request: f.request}), code('JOB_TREE_UNSUPPORTED'));
  const g = fixture(t);
  g.git('update-index', '--add', '--cacheinfo', `160000,${g.request.baseCommit},component`);
  g.git('commit', '-qm', 'Submodule fixture'); g.request.baseCommit = g.git('rev-parse', 'HEAD');
  await assert.rejects(createJobWorktree({repoRoot: g.repoRoot, request: g.request}), code('JOB_TREE_UNSUPPORTED'));
});

test('case-colliding directories and reserved manifest paths are refused', async t => {
  const f = fixture(t);
  fs.mkdirSync(path.join(f.repoRoot, 'Lib')); fs.writeFileSync(path.join(f.repoRoot, 'Lib', 'other.mjs'), 'same-folded-directory');
  f.request.baseCommit = f.commit();
  await assert.rejects(createJobWorktree({repoRoot: f.repoRoot, request: f.request}), code('JOB_TREE_UNSUPPORTED'));
  const g = fixture(t); fs.mkdirSync(path.join(g.repoRoot, '.donna', 'jobs'), {recursive: true});
  fs.writeFileSync(path.join(g.repoRoot, '.donna', 'jobs', 'job-1.json'), '{"older":true}'); g.request.baseCommit = g.commit();
  await assert.rejects(createJobWorktree({repoRoot: g.repoRoot, request: g.request}), code('JOB_MANIFEST_EXISTS'));
});

test('finite file, total-byte and file-count limits reject before creating worktree', async t => {
  const f = fixture(t);
  for (const limits of [{files: 1}, {fileBytes: 1}, {totalBytes: 1}]) {
    await assert.rejects(createJobWorktree({repoRoot: f.repoRoot, request: f.request, limits}), code('JOB_TREE_UNSUPPORTED'));
    assert.equal(fs.existsSync(f.request.destination), false);
  }
  for (const limits of [{files: Infinity}, {files: 0}, {fileBytes: 64 * 1024 * 1024 + 1}, {unknown: 1}])
    await assert.rejects(createJobWorktree({repoRoot: f.repoRoot, request: f.request, limits}), code('JOB_LIMIT_INVALID'));
});

test('write failure preserves partial branch/worktree and immutable incomplete receipt', async t => {
  const f = fixture(t), realOpen = fs.openSync;
  fs.openSync = function (file, flags, ...rest) {
    if (file === path.join(f.request.destination, 'README.md') && (flags & fs.constants.O_WRONLY)) throw Object.assign(new Error('synthetic disk failure'), {code: 'ENOSPC'});
    return realOpen.call(this, file, flags, ...rest);
  };
  let error;
  try { await createJobWorktree({repoRoot: f.repoRoot, request: f.request}); } catch (e) { error = e; }
  finally { fs.openSync = realOpen; }
  assert.equal(error.code, 'JOB_SETUP_FAILED'); assert.equal(error.receipt.gitStateMayExist, true);
  assert.equal(error.receipt.automaticCleanupPerformed, false); assert.equal(error.receipt.phase, 'materialize');
  assert.equal(fs.existsSync(path.join(f.request.destination, '.git')), true);
  assert.equal(f.git('rev-parse', 'refs/heads/jobs/engineering/job-1'), f.request.baseCommit);
  assert.equal(JSON.parse(fs.readFileSync(error.receipt.receiptPath, 'utf8')).setupState, 'incomplete');
  assert.equal(fs.existsSync(error.receipt.startReceipt), true);
  assert.equal(fs.existsSync(path.join(f.request.destination, '.donna', 'jobs', 'job-1.json')), false);
  assert.equal(f.git('rev-parse', 'HEAD'), f.request.baseCommit);
});

test('pre-cancellation creates no state and mid-copy cancellation preserves an incomplete job', async t => {
  const f = fixture(t), controller = new AbortController(); controller.abort();
  await assert.rejects(createJobWorktree({repoRoot: f.repoRoot, request: f.request, signal: controller.signal}), code('JOB_CANCELLED'));
  assert.equal(fs.existsSync(f.request.destination), false);
  const next = new AbortController(), realOpen = fs.openSync;
  fs.openSync = function (file, flags, ...rest) {
    if (file === path.join(f.request.destination, 'README.md') && (flags & fs.constants.O_WRONLY)) next.abort();
    return realOpen.call(this, file, flags, ...rest);
  };
  let error;
  try { await createJobWorktree({repoRoot: f.repoRoot, request: f.request, signal: next.signal}); } catch (e) { error = e; }
  finally { fs.openSync = realOpen; }
  assert.equal(error.code, 'JOB_CANCELLED'); assert.equal(error.receipt.setupState, 'incomplete');
  assert.equal(fs.existsSync(error.receipt.receiptPath), true);
  assert.equal(fs.existsSync(f.request.destination), true);
});

test('SHA-256 Git object repositories retain exact base identity', async t => {
  const f = fixture(t, 'sha256');
  assert.equal(f.request.baseCommit.length, 64);
  const result = await createJobWorktree({repoRoot: f.repoRoot, request: f.request});
  assert.equal(result.baseCommit, f.request.baseCommit); assert.equal(result.ok, true);
});

test('late modifications to a new worktree block a prepared manifest', async t => {
  const f = fixture(t), realOpen = fs.openSync;
  fs.openSync = function (file, flags, ...rest) {
    if (file === path.join(f.request.destination, 'lib', 'example.mjs') && (flags & fs.constants.O_WRONLY)) {
      fs.writeFileSync(path.join(f.request.destination, 'README.md'), 'concurrent change');
    }
    return realOpen.call(this, file, flags, ...rest);
  };
  let error;
  try { await createJobWorktree({repoRoot: f.repoRoot, request: f.request}); } catch (e) { error = e; }
  finally { fs.openSync = realOpen; }
  assert.equal(error.code, 'JOB_SOURCE_DIRTY'); assert.equal(error.receipt.phase, 'verify');
  assert.equal(fs.existsSync(path.join(f.request.destination, '.donna', 'jobs', 'job-1.json')), false);
  assert.equal(fs.readFileSync(path.join(f.request.destination, 'README.md'), 'utf8'), 'concurrent change');
  assert.equal(fs.readFileSync(path.join(f.repoRoot, 'README.md'), 'utf8'), 'reviewed base\n');
});

test('repeated bounded preparations retain no growing descriptor set', async t => {
  const f = fixture(t);
  for (let i = 0; i < 24; i++) fs.writeFileSync(path.join(f.repoRoot, `fixture-${i}.txt`), Buffer.alloc(32768, i));
  f.request.baseCommit = f.commit();
  const index = hash(path.join(f.repoRoot, '.git', 'index'));
  const descriptors = () => process.platform === 'linux' ? fs.readdirSync('/proc/self/fd').length : null;
  globalThis.gc?.();
  const before = {heap: process.memoryUsage().heapUsed, fds: descriptors()}, start = performance.now();
  let bytes = 0;
  for (let i = 0; i < 8; i++) {
    const result = await createJobWorktree({repoRoot: f.repoRoot, request: {...f.request, jobId: `stress-${i}`, destination: path.join(f.parent, `stress-${i}`)}});
    assert.equal(result.ok, true); bytes += result.bytes;
  }
  globalThis.gc?.();
  const after = {heap: process.memoryUsage().heapUsed, fds: descriptors()};
  if (before.fds !== null) assert.ok(after.fds <= before.fds + 2, `descriptors grew from ${before.fds} to ${after.fds}`);
  if (globalThis.gc) assert.ok(after.heap - before.heap < 4 * 1024 * 1024, 'retained heap exceeded the finite-fixture tolerance');
  assert.equal(hash(path.join(f.repoRoot, '.git', 'index')), index);
  assert.equal(f.git('for-each-ref', '--format=%(refname)', 'refs/heads/jobs/engineering').split('\n').length, 8);
  t.diagnostic(JSON.stringify({jobs: 8, filesPerJob: 26, bytesMaterialized: bytes, milliseconds: Math.round(performance.now() - start),
    fdsBefore: before.fds, fdsAfter: after.fds, explicitGc: Boolean(globalThis.gc), retainedHeapBytes: globalThis.gc ? after.heap - before.heap : null,
    claim: 'finite synthetic fixture only; not a long-duration soak or proof of no leak'}));
});

test('flat request parser rejects duplicate/prototype/nested/traversal fields', t => {
  const f = fixture(t), raw = JSON.stringify(f.request);
  assert.deepEqual(parseJobRequest(raw), f.request);
  for (const bad of [raw.replace('"companyId":', '"companyId":"other","companyId":'),
    JSON.stringify({...f.request, __proto__: null, extra: 'unknown'}), JSON.stringify({...f.request, jobId: '../escape'}),
    JSON.stringify({...f.request, jobId: 'job.lock'}), JSON.stringify({...f.request, companyId: {nested: 'bad'}}),
    raw + '{}', '{"__proto__":"bad"}', raw.replace('"engineering"', '"engineering"\n junk'), 'x'.repeat(65537)]) {
    assert.throws(() => parseJobRequest(bad), code('JOB_REQUEST_INVALID'));
  }
});

test('CLI accepts a bounded request and does not print credentials or configure an account', t => {
  const f = fixture(t), requestFile = path.join(f.parent, 'request.json');
  fs.writeFileSync(requestFile, JSON.stringify(f.request));
  const result = spawnSync(process.execPath, [tool, '--request', requestFile, '--repo-root', f.repoRoot], {encoding: 'utf8', timeout: 20000});
  assert.equal(result.status, 0, result.stderr); assert.equal(result.stderr, '');
  const output = JSON.parse(result.stdout); assert.equal(output.ok, true); assert.equal(output.pushed, false);
  const secret = spawnSync(process.execPath, [tool, '--request', requestFile, '--repo-root', f.repoRoot, '--api-key', 'secret-fixture'], {encoding: 'utf8', timeout: 10000});
  assert.equal(secret.status, 1); assert.equal(secret.stderr.includes('secret-fixture'), false);
});

test('CLI refuses linked, special and oversized request files before reading them', t => {
  const f = fixture(t), requestFile = path.join(f.parent, 'request.json');
  fs.writeFileSync(requestFile, JSON.stringify(f.request));
  const link = path.join(f.parent, 'request-link.json'); fs.symlinkSync(requestFile, link);
  const hardlink = path.join(f.parent, 'request-hardlink.json'); fs.linkSync(requestFile, hardlink);
  const large = path.join(f.parent, 'large.json'); const fd = fs.openSync(large, 'wx'); fs.ftruncateSync(fd, 65537); fs.closeSync(fd);
  for (const file of [link, hardlink, large, f.parent]) {
    const result = spawnSync(process.execPath, [tool, '--request', file, '--repo-root', f.repoRoot], {encoding: 'utf8', timeout: 10000});
    assert.equal(result.status, 1); assert.equal(JSON.parse(result.stderr).code, 'JOB_REQUEST_INVALID');
  }
  assert.equal(fs.existsSync(f.request.destination), false);
});
