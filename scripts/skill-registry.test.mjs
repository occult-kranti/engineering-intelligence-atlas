/** Offline metadata and immutable-proposal regressions; no skill execution. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { loadSkillRegistry, selectSkills, proposeSkillAdaptation, SKILL_REGISTRY_LIMITS } from './skill-registry.mjs';
import { loadResourceModule } from './resource-router.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const registry = await loadSkillRegistry(), api = await loadResourceModule();
const config = JSON.parse(fs.readFileSync(path.join(root, 'department-registry.json'), 'utf8'));
const catalog = JSON.parse(fs.readFileSync(path.join(root, registry.resourceCatalog.path), 'utf8'));
const fixturePaths = [...new Set(['department-registry.json', 'organization/skill_collaboration_protocol.md',
  'company/role-library/index.json', registry.resourceCatalog.path,
  ...registry.skills.flatMap(s => [...s.files, ...s.documents].map(f => f.path)),
  ...registry.departments.flatMap(d => d.documents.map(f => f.path))])];
function fixture(t) {
  const destination = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-registry-'));
  t.after(() => fs.rmSync(destination, { recursive: true, force: true }));
  for (const relative of fixturePaths) {
    const target = path.join(destination, relative); fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(path.join(root, relative), target);
  }
  return destination;
}
function writeConfig(directory, mutate) {
  const value = structuredClone(config); mutate(value);
  fs.writeFileSync(path.join(directory, 'department-registry.json'), JSON.stringify(value));
}
function proposal(r = registry) {
  return { skill: 'donna-session-orchestrator', expectedRevision: r.skills.find(s => s.name === 'donna-session-orchestrator').contentRevision,
    companyId: 'synthetic-company', departmentId: 'synthetic-department', observation: 'Synthetic handoff omitted a required evidence field.',
    candidatePatch: { path: 'reports/synthetic.patch', sha256: sha('synthetic patch') },
    evidence: [{ path: 'reports/synthetic-regression.json', sha256: sha('synthetic failing check') }],
    acceptanceChecks: ['A held-out synthetic handoff retains scope and evidence.'] };
}

test('derived inventory covers every repository skill and actual bundled content', () => {
  const names = fs.readdirSync(path.join(root, 'skills'), { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort();
  assert.deepEqual(registry.skills.map(s => s.name), names);
  assert.equal(registry.skills.length, 22); assert.equal(registry.departments.length, 6);
  for (const skill of registry.skills) {
    assert.ok(skill.files.some(f => f.path === skill.path));
    assert.ok(skill.files.some(f => f.path.endsWith('references/collaboration_protocol.md')));
    for (const file of skill.files) assert.equal(file.sha256, sha(fs.readFileSync(path.join(root, file.path))));
    assert.equal(skill.executionStatus, 'not-attempted');
  }
  assert.equal(registry.policy.capabilityGrants, false);
  assert.equal(registry.policy.automaticExecution, false);
  assert.equal(registry.resourceCatalog.catalogSha256, api.catalogHash(catalog));
});

test('repeated derivation and differently ordered requests are deterministic', async () => {
  const again = await loadSkillRegistry(); assert.deepEqual(again, registry);
  const a = selectSkills(registry, { skills: ['graph-memory-research', 'donna-session-orchestrator'], capabilities: ['read', 'handoff.write'], maxBytes: 16384 });
  const b = selectSkills(registry, { maxBytes: 16384, capabilities: ['handoff.write', 'read'], skills: ['donna-session-orchestrator', 'graph-memory-research'] });
  assert.deepEqual(a, b);
});

test('changing a reference changes its skill revision without changing the body hash', async t => {
  const directory = fixture(t), original = registry.skills.find(s => s.name === 'donna-session-orchestrator');
  fs.appendFileSync(path.join(directory, 'skills/donna-session-orchestrator/references/versioned-routing.md'), '\nSynthetic new evidence.\n');
  const updated = await loadSkillRegistry({ root: directory }), current = updated.skills.find(s => s.name === original.name);
  assert.notEqual(current.contentRevision, original.contentRevision);
  assert.equal(current.files.find(f => f.path === current.path).sha256, original.files.find(f => f.path === original.path).sha256);
  assert.notEqual(updated.registryRevision, registry.registryRevision);
});

test('scripts and unlinked bundle files also participate in content revisions', async t => {
  const directory = fixture(t), name = 'computational-geometry-engineering';
  const original = registry.skills.find(s => s.name === name);
  fs.appendFileSync(path.join(directory, `skills/${name}/scripts/mesh_audit.py`), '\n# Synthetic inert source revision\n');
  fs.writeFileSync(path.join(directory, `skills/${name}/references/unlinked.md`), 'Synthetic unlinked reference\n');
  const current = (await loadSkillRegistry({ root: directory })).skills.find(s => s.name === name);
  assert.notEqual(current.contentRevision, original.contentRevision);
  assert.equal(current.files.length, original.files.length + 1);
});

test('documentation changes affect registry identity without rewriting skill content', async t => {
  const directory = fixture(t);
  fs.appendFileSync(path.join(directory, 'organization/Donna-Skills-and-Department-Workflow.md'), '\nSynthetic document revision.\n');
  const updated = await loadSkillRegistry({ root: directory });
  assert.notEqual(updated.registryRevision, registry.registryRevision);
  assert.equal(updated.skills.find(s => s.name === 'donna-session-orchestrator').contentRevision, registry.skills.find(s => s.name === 'donna-session-orchestrator').contentRevision);
});

test('missing profiles and unexpected skills fail exact inventory coverage', async t => {
  const directory = fixture(t); writeConfig(directory, c => c.skillProfiles.pop());
  await assert.rejects(loadSkillRegistry({ root: directory }), /exact repository skill/);
  writeConfig(directory, () => {}); fs.mkdirSync(path.join(directory, 'skills/unreviewed-skill'));
  await assert.rejects(loadSkillRegistry({ root: directory }), /exact repository skill/);
});

test('unknown routes, documents and capability grants cannot enter the registry', async t => {
  const directory = fixture(t);
  for (const mutate of [c => { c.skillProfiles[0].resourceRoutes = ['missing-route']; },
    c => { c.departments[0].documents = ['../outside.md']; },
    c => { c.policy.capabilityGrants = true; }, c => { c.skillProfiles[0].requiredCapabilities = ['owner.all']; },
    c => { c.skillProfiles[0].execute = 'synthetic-command'; }]) {
    writeConfig(directory, mutate); await assert.rejects(loadSkillRegistry({ root: directory }));
  }
});

test('corrupt canonical resource metadata fails instead of creating a second catalog', async t => {
  const directory = fixture(t), value = structuredClone(catalog);
  value.resources[0].provenance.sourceRecordSha256 = '0'.repeat(64);
  fs.writeFileSync(path.join(directory, registry.resourceCatalog.path), JSON.stringify(value));
  await assert.rejects(loadSkillRegistry({ root: directory }), /Canonical resource catalog/);
});

test('protocol drift and missing local references block routing', async t => {
  const directory = fixture(t), protocol = path.join(directory, 'skills/donna-session-orchestrator/references/collaboration_protocol.md');
  const before = fs.readFileSync(protocol); fs.appendFileSync(protocol, '\nSynthetic drift.\n');
  await assert.rejects(loadSkillRegistry({ root: directory }), /collaboration protocol/);
  fs.writeFileSync(protocol, before);
  fs.appendFileSync(path.join(directory, 'skills/donna-session-orchestrator/SKILL.md'), '\n[missing](references/absent.md)\n');
  await assert.rejects(loadSkillRegistry({ root: directory }), /local link/);
});

test('construction rejects source changes across its asynchronous catalog read', async t => {
  const directory = fixture(t), pending = loadSkillRegistry({ root: directory });
  fs.appendFileSync(path.join(directory, 'department-registry.json'), '\n');
  await assert.rejects(pending, /changed during inventory/);
});

test('symlink and hidden bundle content are rejected before indexing', async t => {
  const directory = fixture(t), extra = path.join(directory, 'skills/donna-session-orchestrator/references/unreviewed.md');
  fs.symlinkSync(path.join(directory, 'company/role-library/donna.md'), extra);
  await assert.rejects(loadSkillRegistry({ root: directory }), /symlink/);
  fs.unlinkSync(extra); fs.writeFileSync(path.join(path.dirname(extra), '.hidden'), 'inert');
  await assert.rejects(loadSkillRegistry({ root: directory }), /Hidden/);
});

test('oversized files and invalid frontmatter fail closed', async t => {
  const directory = fixture(t), extra = path.join(directory, 'skills/donna-session-orchestrator/references/large.bin');
  const fd = fs.openSync(extra, 'w'); fs.ftruncateSync(fd, SKILL_REGISTRY_LIMITS.fileBytes + 1); fs.closeSync(fd);
  await assert.rejects(loadSkillRegistry({ root: directory }), /bound/);
  fs.unlinkSync(extra);
  const skill = path.join(directory, 'skills/donna-session-orchestrator/SKILL.md');
  fs.writeFileSync(skill, fs.readFileSync(skill, 'utf8').replace('name: donna-session-orchestrator', 'name: donna-session-orchestrator\nname: duplicate'));
  await assert.rejects(loadSkillRegistry({ root: directory }), /duplicate/);
});

test('specific task and role applicability rank useful skills with stable ties', () => {
  assert.equal(selectSkills(registry, { query: 'genomics omics sequence' }).selected[0].name, 'biology-research');
  assert.equal(selectSkills(registry, { department: 'coordination', roleKey: 'donna', query: 'ChatGPT Claude session checkpoint handoff backup' }).selected[0].name, 'donna-session-orchestrator');
  assert.equal(selectSkills(registry, { skills: ['physics-research'], query: 'genomics' }).selected[0].name, 'physics-research');
  assert.equal(selectSkills(registry).status, 'no-match');
  assert.equal(selectSkills(registry).selected.length, 0);
});

test('company-specific workflows require their task scope or explicit selection', () => {
  const generic = selectSkills(registry, { department: 'knowledge-release', query: 'archive repository handoff', maxSkills: 6, maxBytes: 16384 });
  assert.equal(generic.selected.some(s => s.name.startsWith('olympus-')), false);
  assert.equal(generic.excludedByApplicability, 2);
  const scoped = selectSkills(registry, { skills: ['olympus-project-archive'], maxSkills: 1 });
  assert.equal(scoped.selected[0].name, 'olympus-project-archive');
  assert.match(scoped.selected[0].constraints.notes.join(' '), /authorized Olympus/);
});

test('resource selection is produced by the existing canonical router', () => {
  const query = { skills: ['donna-session-orchestrator'], query: 'memory handoff', maxBytes: 16384, maxSkills: 1 };
  const packet = selectSkills(registry, query);
  assert.ok(packet.resources);
  assert.deepEqual(packet.resources, api.routeResources(catalog, { skills: [...packet.selected[0].resourceRoutes].sort(), query: query.query, maxReferences: 3, maxBytes: 3072 }));
  assert.equal(packet.resources.catalogSha256, registry.resourceCatalog.catalogSha256);
  assert.ok(packet.resources.references.every(r => r.readingStatus === 'not-read-by-router'));
});

test('declared capabilities and runtime labels remain non-authoritative', () => {
  const packet = selectSkills(registry, { skills: ['donna-session-orchestrator'], maxSkills: 1, runtime: 'vastai', capabilities: ['read'] });
  const constraints = packet.selected[0].constraints;
  assert.deepEqual(constraints.missingDeclaredCapabilities, ['handoff.write']);
  assert.equal(constraints.runtimeDeclaredCompatible, true);
  assert.match(constraints.authority, /not-checked/);
  assert.match(packet.policy, /no-infrastructure-action/);
  const supplied = selectSkills(registry, { skills: ['donna-session-orchestrator'], maxSkills: 1, capabilities: ['read', 'handoff.write'] });
  assert.deepEqual(supplied.selected[0].constraints.missingDeclaredCapabilities, []);
  assert.match(supplied.selected[0].constraints.authority, /not-grants/);
});

test('UTF-8 packet budgets include all metadata and resource details', () => {
  for (const limit of [1024, 2048, 4096, 8192, 16384]) {
    const packet = selectSkills(registry, { department: 'coordination', roleKey: 'donna', query: 'handoff memory ' + '漢'.repeat(1200), maxSkills: 6, maxBytes: limit });
    assert.ok(Buffer.byteLength(JSON.stringify(packet)) <= limit);
    assert.ok(packet.selected.length <= 6);
    assert.ok(packet.omittedCount >= 0);
  }
  const zero = selectSkills(registry, { query: 'physics', maxSkills: 0 });
  assert.equal(zero.selected.length, 0); assert.equal(zero.resources, null);
});

test('invalid, credential-bearing and permission-shaped query fields reject', () => {
  const bad = [{ action: 'run' }, { capabilities: ['*'] }, { department: 'private-company' }, { skills: ['missing'] },
    { runtime: 'rent-new-gpu' }, { query: 'ghp_' + 'SYNTHETIC_CREDENTIAL_123456' }, { query: 'x'.repeat(4001) },
    JSON.parse('{"__proto__":{"polluted":true}}'), { maxSkills: NaN }, { maxSkills: -1 }, { maxSkills: 7 },
    { maxBytes: Infinity }, { maxBytes: 1023 }, { maxBytes: 16385 }];
  for (const query of bad) assert.throws(() => selectSkills(registry, query));
  assert.equal({}.polluted, undefined);
  const cycle = {}; cycle.query = cycle; assert.throws(() => selectSkills(registry, cycle));
  assert.doesNotThrow(() => selectSkills(registry, { query: 'risk-assessment and task-specific review' }));
});

test('registry and selection are immutable and forged registry objects are refused', () => {
  assert.ok(Object.isFrozen(registry.skills[0].files));
  assert.throws(() => { registry.policy.capabilityGrants = true; }, TypeError);
  assert.throws(() => selectSkills(structuredClone(registry), { query: 'backup' }), /derived from verified/);
  const packet = selectSkills(registry, { query: 'backup' });
  assert.throws(() => packet.selected.push({ name: 'forged' }), TypeError);
});

test('adaptation proposals are deterministic, immutable and never apply patches', () => {
  const input = proposal(), before = sha(fs.readFileSync(path.join(root, 'skills/donna-session-orchestrator/SKILL.md')));
  const a = proposeSkillAdaptation(registry, input), b = proposeSkillAdaptation(registry, structuredClone(input));
  assert.deepEqual(a, b); assert.equal(a.status, 'needs-review');
  assert.match(a.authority, /no-source-edits/); assert.match(a.artifactVerification, /not-read/);
  assert.throws(() => { a.candidatePatch.sha256 = '0'.repeat(64); }, TypeError);
  assert.equal(sha(fs.readFileSync(path.join(root, 'skills/donna-session-orchestrator/SKILL.md'))), before);
  assert.equal(fs.existsSync(path.join(root, input.candidatePatch.path)), false);
});

test('stale proposal baseline and changed repository inputs reject', async t => {
  assert.throws(() => proposeSkillAdaptation(registry, { ...proposal(), expectedRevision: '0'.repeat(64) }), /Stale/);
  const directory = fixture(t), snapshot = await loadSkillRegistry({ root: directory });
  fs.appendFileSync(path.join(directory, 'skills/donna-session-orchestrator/references/versioned-routing.md'), '\nSynthetic later change.\n');
  assert.throws(() => proposeSkillAdaptation(snapshot, proposal(snapshot)), /input changed/);
});

test('proposals require bounded evidence, acceptance and safe artifact identity', () => {
  for (const mutate of [p => { p.evidence = []; }, p => { p.acceptanceChecks = []; },
    p => { p.candidatePatch.path = '../secret'; }, p => { p.candidatePatch.sha256 = 'not-a-hash'; },
    p => { p.capabilityGrants = ['jobs.enqueue']; }]) {
    const input = proposal(); mutate(input); assert.throws(() => proposeSkillAdaptation(registry, input));
  }
});

test('CLI check/list/selection stay read-only and unsupported arguments fail', () => {
  const cli = path.join(root, 'scripts/skill-registry.mjs');
  for (const args of [['--check'], ['--list'], ['--skill', 'donna-session-orchestrator', '--max-bytes', '2048']]) {
    const result = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', timeout: 10000 });
    assert.equal(result.status, 0, result.stderr); const parsed = JSON.parse(result.stdout);
    if (args[0] === '--list') { assert.equal(parsed.skills.length, 22); assert.ok(Buffer.byteLength(result.stdout) <= SKILL_REGISTRY_LIMITS.inventoryBytes + 1); }
    if (args[0] === '--skill') assert.ok(Buffer.byteLength(result.stdout.trimEnd()) <= 2048);
  }
  const bad = spawnSync(process.execPath, [cli, '--execute', 'anything'], { encoding: 'utf8', timeout: 10000 });
  assert.equal(bad.status, 1); assert.match(bad.stderr, /registry-unavailable/);
});

test('CLI help and proposal mode match the documented read-only contract', t => {
  const cli = path.join(root, 'scripts/skill-registry.mjs');
  const help = spawnSync(process.execPath, [cli, '--help'], { encoding: 'utf8', timeout: 10000 });
  assert.equal(help.status, 0); assert.match(help.stdout, /--proposal FILE/); assert.match(help.stdout, /no capability grants/);
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-proposal-cli-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const file = path.join(directory, 'proposal.json'); fs.writeFileSync(file, JSON.stringify(proposal()));
  const result = spawnSync(process.execPath, [cli, '--proposal', file], { encoding: 'utf8', timeout: 10000 });
  assert.equal(result.status, 0, result.stderr);
  const value = JSON.parse(result.stdout);
  assert.equal(value.status, 'needs-review'); assert.match(value.authority, /no-source-edits/);
  assert.match(value.artifactVerification, /not-read/);
  assert.deepEqual(fs.readdirSync(directory), ['proposal.json']);
});
