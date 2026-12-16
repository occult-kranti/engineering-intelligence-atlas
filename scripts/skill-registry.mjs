#!/usr/bin/env node
/** Read-only skill/document metadata and proposals. Reuses the resource router. */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadResourceModule } from './resource-router.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const KEY = /^[a-z][a-z0-9-]{0,63}$/;
const HASH = /^[a-f0-9]{64}$/;
const CAPABILITIES = new Set(['read', 'jobs.enqueue', 'jobs.cancel', 'handoff.write']);
const RUNTIMES = new Set(['local', 'vastai', 'remote']);
const HIDDEN = /[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/;
const SECRET = /(?:^|[^A-Za-z0-9_-])(?:sk-|gh[pousr]_|github_pat_)[A-Za-z0-9_-]{8,}/;
const CONTEXT = new WeakMap();
const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const sha = value => createHash('sha256').update(value).digest('hex');
const bytes = value => Buffer.byteLength(JSON.stringify(value));
export const SKILL_REGISTRY_LIMITS = Object.freeze({ configBytes: 128 * 1024, fileBytes: 5 * 1024 * 1024,
  totalBytes: 32 * 1024 * 1024, files: 2048, skills: 64, selectedSkills: 6, packetBytes: 16384, inventoryBytes: 512 * 1024 });
function fail(message) { throw new Error(message); }
function object(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
function exact(v, keys, label) { if (!object(v) || Object.keys(v).length !== keys.length || !keys.every(k => Object.hasOwn(v, k))) fail(`Invalid ${label} fields.`); }
function text(v, max = 1000) { return typeof v === 'string' && v.trim().length > 0 && v.length <= max && !HIDDEN.test(v) && !SECRET.test(v); }
function key(v) { return typeof v === 'string' && KEY.test(v); }
function strings(v, max, predicate = s => text(s)) { return Array.isArray(v) && v.length <= max && v.every(s => typeof s === 'string' && predicate(s)) && new Set(v).size === v.length; }
function relativePath(v) { return text(v, 500) && !path.posix.isAbsolute(v) && !/[\\:#?%]/.test(v) && v.split('/').every(s => s && s !== '.' && s !== '..' && !s.startsWith('.')); }
function canonical(v) { return JSON.stringify(normalize(v)); }
function normalize(v) { return Array.isArray(v) ? v.map(normalize) : object(v) ? Object.fromEntries(Object.keys(v).sort(compare).map(k => [k, normalize(v[k])])) : v; }
function freeze(v) { if (object(v) || Array.isArray(v)) { if (!Object.isFrozen(v)) { Object.values(v).forEach(freeze); Object.freeze(v); } } return v; }
function fingerprint(s) { return [s.dev, s.ino, s.size, s.mtimeMs, s.ctimeMs].join(':'); }

function readFile(root, relative, maximum = SKILL_REGISTRY_LIMITS.fileBytes) {
  if (!relativePath(relative)) fail(`Unsafe repository file path: ${relative}`);
  let current = root;
  const parts = relative.split('/');
  for (let i = 0; i < parts.length; i++) {
    current = path.join(current, parts[i]);
    const stat = fs.lstatSync(current);
    if (stat.isSymbolicLink() || (i + 1 < parts.length ? !stat.isDirectory() : !stat.isFile())) fail('Only regular repository files and directories may be indexed.');
  }
  const fd = fs.openSync(current, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0) | (fs.constants.O_NONBLOCK ?? 0));
  try {
    const before = fs.fstatSync(fd);
    const named = fs.lstatSync(current);
    if (!before.isFile() || before.size > maximum || fingerprint(before) !== fingerprint(named) || fs.realpathSync(current) !== current) fail(`Registry input is unstable or exceeds its file bound: ${relative}`);
    const buffer = Buffer.alloc(Math.min(maximum + 1, before.size + 1));
    let length = 0, n;
    do { n = fs.readSync(fd, buffer, length, buffer.length - length, null); length += n; } while (n && length < buffer.length);
    const after = fs.fstatSync(fd), entry = fs.lstatSync(current);
    if (length !== before.size || fingerprint(before) !== fingerprint(after) || fingerprint(before) !== fingerprint(entry)) fail('Registry input changed while being read.');
    const body = buffer.subarray(0, length);
    return { path: relative, sha256: sha(body), bytes: length, identity: fingerprint(before), body };
  } finally { fs.closeSync(fd); }
}
function decode(record) { return new TextDecoder('utf-8', { fatal: true }).decode(record.body); }
function publicFile(record) { return { path: record.path, sha256: record.sha256, bytes: record.bytes }; }
function metadata(body, expectedName) {
  const front = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(body);
  if (!front || body.length > 16000) fail('Skill requires bounded frontmatter and body.');
  const lines = front[1].split(/\r?\n/), fields = {};
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    const match = /^(name|description):\s*(.*)$/.exec(lines[i]);
    if (!match || Object.hasOwn(fields, match[1])) fail('Skill frontmatter has unsupported or duplicate fields.');
    let value = match[2];
    if (/^[>|][-+]?$/.test(value)) { const folded = []; while (i + 1 < lines.length && /^\s+\S/.test(lines[i + 1])) folded.push(lines[++i].trim()); value = folded.join(' '); }
    else if (/^(["']).*\1$/.test(value)) value = value.slice(1, -1);
    fields[match[1]] = value;
  }
  if (fields.name !== expectedName || !KEY.test(fields.name) || !text(fields.description, 3000)) fail('Skill name or description is missing, invalid or mismatched.');
  return fields;
}
function tokens(value) { return [...new Set((value.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}_.+-]*/gu) ?? []).filter(v => v.length > 1 && v.length <= 48))].slice(0, 32); }
function validateConfig(config, roles) {
  exact(config, ['schemaVersion', 'registryVersion', 'resourceCatalogPath', 'roleIndexPath', 'policy', 'departments', 'skillProfiles'], 'department registry');
  if (config.schemaVersion !== 1 || !text(config.registryVersion, 100) || config.resourceCatalogPath !== 'company/role-library/resource-catalog.json' || config.roleIndexPath !== 'company/role-library/index.json') fail('Unsupported department registry schema or source path.');
  exact(config.policy, ['metadataOnly', 'capabilityGrants', 'automaticExecution', 'adaptation'], 'registry policy');
  if (config.policy.metadataOnly !== true || config.policy.capabilityGrants !== false || config.policy.automaticExecution !== false || config.policy.adaptation !== 'proposal-only') fail('Registry metadata cannot grant permissions or execute work.');
  if (!Array.isArray(config.departments) || !config.departments.length || config.departments.length > 24 || !Array.isArray(config.skillProfiles) || !config.skillProfiles.length || config.skillProfiles.length > SKILL_REGISTRY_LIMITS.skills) fail('Registry department or skill count is invalid.');
  const departments = new Set(), skills = new Set();
  for (const d of config.departments) {
    exact(d, ['id', 'title', 'roleKeys', 'taskKeywords', 'documents'], 'department');
    if (!key(d.id) || departments.has(d.id) || !text(d.title, 160) || !strings(d.roleKeys, 24, k => roles.has(k)) || !d.roleKeys.length || !strings(d.taskKeywords, 24, k => text(k, 100)) || !strings(d.documents, 8, relativePath)) fail('Invalid department applicability or document path.');
    departments.add(d.id);
  }
  for (const s of config.skillProfiles) {
    exact(s, ['skill', 'departments', 'taskKeywords', 'requiredTaskTerms', 'additionalRoleKeys', 'resourceRoutes', 'requiredCapabilities', 'runtimeKinds', 'runtimeConstraints', 'documents'], 'skill profile');
    if (!key(s.skill) || skills.has(s.skill) || !strings(s.departments, 8, k => departments.has(k)) || !s.departments.length || !strings(s.taskKeywords, 24, k => text(k, 100)) || !strings(s.requiredTaskTerms, 8, k => key(k)) || !strings(s.additionalRoleKeys, 24, k => roles.has(k)) || !strings(s.resourceRoutes, 8, key) || !s.resourceRoutes.length || !strings(s.requiredCapabilities, 4, k => CAPABILITIES.has(k)) || !strings(s.runtimeKinds, 3, k => RUNTIMES.has(k)) || !s.runtimeKinds.length || !strings(s.runtimeConstraints, 8, k => text(k, 600)) || !strings(s.documents, 8, relativePath)) fail('Invalid skill applicability or runtime constraint.');
    skills.add(s.skill);
  }
}

export async function loadSkillRegistry({ root = ROOT, registryPath = 'department-registry.json' } = {}) {
  root = fs.realpathSync(root);
  const inputs = new Map(); let total = 0;
  const read = (relative, maximum) => {
    if (inputs.has(relative)) return inputs.get(relative);
    const record = readFile(root, relative, maximum);
    total += record.bytes;
    if (total > SKILL_REGISTRY_LIMITS.totalBytes || inputs.size >= SKILL_REGISTRY_LIMITS.files) fail('Registry aggregate source bound exceeded.');
    inputs.set(relative, record); return record;
  };
  const configRecord = read(registryPath, SKILL_REGISTRY_LIMITS.configBytes), config = JSON.parse(decode(configRecord));
  const roleRecord = read('company/role-library/index.json');
  const roleIndex = JSON.parse(decode(roleRecord));
  if (!Array.isArray(roleIndex.roles) || roleIndex.roles.length > 128 || roleIndex.roles.some(r => !object(r) || !key(r.key))) fail('Role index is invalid.');
  const roles = new Set(roleIndex.roles.map(r => r.key));
  validateConfig(config, roles);
  const api = await loadResourceModule(), catalogRecord = read(config.resourceCatalogPath);
  const catalog = api.validateResourceCatalog(JSON.parse(decode(catalogRecord)));
  if (!catalog) fail('Canonical resource catalog is invalid.');
  const routes = new Map(catalog.routes.map(r => [r.skill, r]));
  const protocol = read('organization/skill_collaboration_protocol.md');
  const skillRoot = path.join(root, 'skills'), rootStat = fs.lstatSync(skillRoot);
  if (!rootStat.isDirectory() || rootStat.isSymbolicLink()) fail('Skills must be a regular directory.');
  const directories = fs.readdirSync(skillRoot, { withFileTypes: true }).filter(item => {
    if (item.isSymbolicLink()) fail('Symlinks are forbidden in the skill inventory.');
    return item.isDirectory();
  }).map(item => item.name).sort(compare);
  const names = config.skillProfiles.map(s => s.skill).sort(compare);
  if (JSON.stringify(directories) !== JSON.stringify(names)) fail('Skill profiles must cover the exact repository skill directory inventory.');
  const documents = list => [...new Set(list)].sort(compare).map(p => publicFile(read(p)));
  const departments = config.departments.map(d => ({ ...d, roleKeys: [...d.roleKeys].sort(compare), documents: documents(d.documents) })).sort((a, b) => compare(a.id, b.id));
  const skills = [];
  for (const profile of [...config.skillProfiles].sort((a, b) => compare(a.skill, b.skill))) {
    if (profile.resourceRoutes.some(r => !routes.has(r))) fail('A skill profile references an unknown canonical resource route.');
    const prefix = `skills/${profile.skill}/`, records = [];
    function visit(relative, depth = 0) {
      if (depth > 12) fail('Skill folder nesting exceeds its bound.');
      for (const entry of fs.readdirSync(path.join(root, relative), { withFileTypes: true }).sort((a, b) => compare(a.name, b.name))) {
        if (entry.isSymbolicLink() || entry.name.startsWith('.')) fail('Hidden or symlinked skill content requires separate review.');
        if (entry.name === '__pycache__' || /\.py[co]$/.test(entry.name)) continue;
        const p = relative + '/' + entry.name;
        if (entry.isDirectory()) visit(p, depth + 1);
        else if (entry.isFile()) records.push(read(p));
        else fail('Special files are forbidden in a skill bundle.');
      }
    }
    visit(prefix.slice(0, -1));
    const skillFile = records.find(r => r.path === prefix + 'SKILL.md');
    if (!skillFile) fail('Skill body is missing.');
    const info = metadata(decode(skillFile), profile.skill);
    const copy = records.find(r => r.path === prefix + 'references/collaboration_protocol.md');
    if (!copy || copy.sha256 !== protocol.sha256) fail('Packaged collaboration protocol differs from the canonical source; synchronize before routing.');
    // Every bundled file is pinned, including scripts and references not reached
    // by Markdown links. Direct local links must also resolve inside this bundle.
    for (const record of records.filter(r => r.path.endsWith('.md'))) {
      for (const match of decode(record).matchAll(/\]\(([^)\s]+)(?:\s+[^)]*)?\)/g)) {
        const raw = match[1];
        if (/^https?:\/\//.test(raw) || raw.startsWith('#')) continue;
        const target = path.posix.normalize(path.posix.join(path.posix.dirname(record.path), raw.split('#')[0]));
        if (!target.startsWith(prefix) || !relativePath(target) || !records.some(r => r.path === target)) fail('Skill local link is missing or outside its pinned bundle.');
      }
    }
    const files = records.map(publicFile).sort((a, b) => compare(a.path, b.path));
    const roleKeys = [...new Set([...profile.additionalRoleKeys, ...profile.resourceRoutes.flatMap(r => routes.get(r).roleKeys)])].sort(compare);
    const docs = documents([prefix + 'SKILL.md', ...profile.documents]);
    skills.push({ name: info.name, description: info.description, path: prefix + 'SKILL.md',
      contentRevision: sha(canonical(files.map(f => [f.path, f.sha256, f.bytes]))), files,
      departments: [...profile.departments].sort(compare), roleKeys,
      taskKeywords: [...profile.taskKeywords], requiredTaskTerms: [...profile.requiredTaskTerms], resourceRoutes: [...profile.resourceRoutes].sort(compare),
      requiredCapabilities: [...profile.requiredCapabilities].sort(compare), runtimeKinds: [...profile.runtimeKinds].sort(compare),
      runtimeConstraints: [...profile.runtimeConstraints], documents: docs,
      readingStatus: 'bytes-indexed; instructions-not-applied; external-sources-not-read', executionStatus: 'not-attempted' });
  }
  const registry = { schemaVersion: 1, registryVersion: config.registryVersion,
    policy: { ...config.policy }, configurationSha256: configRecord.sha256,
    roleIndexSha256: roleRecord.sha256, collaborationProtocolSha256: protocol.sha256,
    resourceCatalog: { path: config.resourceCatalogPath, catalogSha256: api.catalogHash(catalog), fileSha256: catalogRecord.sha256, resources: catalog.resources.length, routes: catalog.routes.length },
    departments, skills };
  registry.registryRevision = sha(canonical(registry));
  if (bytes(registry) > SKILL_REGISTRY_LIMITS.inventoryBytes) fail('Derived skill inventory exceeds its output bound.');
  for (const record of inputs.values()) {
    const target = path.join(root, record.path);
    if (fs.realpathSync(target) !== target || fingerprint(fs.lstatSync(target)) !== record.identity) fail('Registry input changed during inventory construction.');
  }
  // Retain only identities/hashes for later stale-proposal checks, not every
  // source body buffer. Historical registry objects need no executable content.
  CONTEXT.set(registry, { root, inputs: new Map([...inputs].map(([p, r]) => [p, { ...publicFile(r), identity: r.identity }])), api, catalog });
  return freeze(registry);
}

function context(registry) { const c = CONTEXT.get(registry); if (!c) fail('Use a registry derived from verified repository files.'); return c; }
function validateQuery(q, registry) {
  if (!object(q) || Object.keys(q).some(k => !['query', 'skills', 'roleKey', 'department', 'runtime', 'capabilities', 'maxSkills', 'maxBytes'].includes(k))) fail('Invalid skill selection query fields.');
  if (q.query !== undefined && (typeof q.query !== 'string' || q.query.length > 4000 || HIDDEN.test(q.query) || SECRET.test(q.query))) fail('Task query must be bounded public metadata without credentials.');
  if (q.skills !== undefined && !strings(q.skills, 6, name => registry.skills.some(s => s.name === name))) fail('Unknown or repeated requested skill.');
  if (q.roleKey !== undefined && (!text(q.roleKey, 64) || !KEY.test(q.roleKey))) fail('Invalid role key.');
  if (q.department !== undefined && !registry.departments.some(d => d.id === q.department)) fail('Unknown department template.');
  if (q.runtime !== undefined && !RUNTIMES.has(q.runtime)) fail('Unknown runtime metadata label.');
  if (q.capabilities !== undefined && !strings(q.capabilities, 4, c => CAPABILITIES.has(c))) fail('Unknown capability declaration; selection does not grant it.');
  if (q.maxSkills !== undefined && (!Number.isInteger(q.maxSkills) || q.maxSkills < 0 || q.maxSkills > 6)) fail('Select between zero and six skills.');
  if (q.maxBytes !== undefined && (!Number.isInteger(q.maxBytes) || q.maxBytes < 1024 || q.maxBytes > SKILL_REGISTRY_LIMITS.packetBytes)) fail('Skill packet limit must be 1024..16384 bytes.');
}

export function selectSkills(registry, query = {}) {
  const c = context(registry); validateQuery(query, registry);
  const terms = tokens(query.query ?? ''), requested = new Set(query.skills ?? []);
  const eligible = registry.skills.filter(skill => !skill.requiredTaskTerms.length || requested.has(skill.name) || skill.requiredTaskTerms.some(term => terms.includes(term)));
  const ranked = eligible.map(skill => {
    const reasons = []; let score = 0;
    if (requested.has(skill.name)) { score += 1000; reasons.push('explicit-skill'); }
    if (query.department && skill.departments.includes(query.department)) { score += 50; reasons.push('department'); }
    if (query.roleKey && skill.roleKeys.includes(query.roleKey)) { score += 40; reasons.push('role'); }
    const keywords = skill.taskKeywords.join(' ').normalize('NFKC').toLowerCase();
    const corpus = (skill.name + ' ' + skill.description).normalize('NFKC').toLowerCase();
    const matches = terms.filter(term => keywords.includes(term) || corpus.includes(term));
    for (const term of matches) score += keywords.includes(term) ? 8 : 2;
    if (matches.length) reasons.push('task:' + matches.slice(0, 6).join(','));
    return { skill, score, reasons };
  }).filter(row => row.score > 0).sort((a, b) => b.score - a.score || compare(a.skill.name, b.skill.name));
  const packet = { schemaVersion: 1, status: 'no-match', registryRevision: registry.registryRevision,
    catalogSha256: registry.resourceCatalog.catalogSha256, byteLimit: query.maxBytes ?? 8192,
    policy: 'metadata-only; no-permissions; no-install; no-provider-call; no-infrastructure-action',
    selected: [], omittedCount: ranked.length, excludedByApplicability: registry.skills.length - eligible.length, resources: null, resourceStatus: 'not-selected' };
  const selected = ranked.slice(0, query.maxSkills ?? 3);
  packet.selected = selected.map(({ skill, score, reasons }) => ({ name: skill.name, path: skill.path,
    contentRevision: skill.contentRevision, description: skill.description.slice(0, 320), score, reasons,
    departments: skill.departments, resourceRoutes: skill.resourceRoutes,
    documents: skill.documents.slice(0, 3),
    constraints: { requiredCapabilities: skill.requiredCapabilities, runtimeKinds: skill.runtimeKinds,
      missingDeclaredCapabilities: query.capabilities === undefined ? null : skill.requiredCapabilities.filter(cap => !query.capabilities.includes(cap)),
      runtimeDeclaredCompatible: query.runtime === undefined ? null : skill.runtimeKinds.includes(query.runtime),
      notes: skill.runtimeConstraints, authority: 'not-checked; declarations-are-not-grants' } }));
  if (packet.selected.length) {
    const skillRoutes = [...new Set(packet.selected.flatMap(s => s.resourceRoutes))].sort(compare).slice(0, 20);
    packet.resources = c.api.routeResources(c.catalog, { skills: skillRoutes, query: query.query ?? '', maxReferences: 3, maxBytes: 3072 });
    packet.resourceStatus = packet.resources.status;
  }
  if (bytes(packet) > packet.byteLimit) { packet.resources = null; packet.resourceStatus = 'omitted-byte-budget'; }
  while (packet.selected.length && bytes(packet) > packet.byteLimit) packet.selected.pop();
  packet.omittedCount = ranked.length - packet.selected.length;
  packet.status = packet.selected.length ? 'ready' : ranked.length ? 'bounded-empty' : 'no-match';
  if (bytes(packet) > packet.byteLimit) fail('Fixed registry packet metadata exceeds the requested bound.');
  return freeze(packet);
}

export async function routeSkills(query = {}, options = {}) { return selectSkills(await loadSkillRegistry(options), query); }

export function proposeSkillAdaptation(registry, input) {
  const c = context(registry);
  exact(input, ['skill', 'expectedRevision', 'companyId', 'departmentId', 'observation', 'candidatePatch', 'evidence', 'acceptanceChecks'], 'adaptation proposal');
  const skill = registry.skills.find(s => s.name === input.skill);
  if (!skill || input.expectedRevision !== skill.contentRevision) fail('Stale or unknown skill baseline; reconcile the proposal first.');
  if (![input.companyId, input.departmentId].every(v => text(v, 128) && /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(v)) || !text(input.observation, 2000) || !strings(input.acceptanceChecks, 8, s => text(s, 500)) || !input.acceptanceChecks.length || !Array.isArray(input.evidence) || !input.evidence.length || input.evidence.length > 8) fail('Proposal requires explicit scope, observed defect, evidence and acceptance checks.');
  for (const artifact of [input.candidatePatch, ...input.evidence]) {
    exact(artifact, ['path', 'sha256'], 'proposal artifact');
    if (!relativePath(artifact.path) || typeof artifact.sha256 !== 'string' || !HASH.test(artifact.sha256)) fail('Proposal artifacts require safe relative paths and exact hashes.');
  }
  for (const old of c.inputs.values()) if (readFile(c.root, old.path).sha256 !== old.sha256) fail('Repository input changed since this registry snapshot; rebuild before proposing.');
  const payload = { schemaVersion: 1, status: 'needs-review', registryRevision: registry.registryRevision,
    skill: skill.name, baseContentRevision: skill.contentRevision, companyId: input.companyId,
    departmentId: input.departmentId, observation: input.observation,
    candidatePatch: { ...input.candidatePatch }, evidence: input.evidence.map(e => ({ ...e })),
    acceptanceChecks: [...input.acceptanceChecks],
    artifactVerification: 'references-only; patch-and-evidence-not-read-by-proposal-builder',
    authority: 'proposal-only; no-source-edits; no-permission-grants; active-job-pins-unchanged' };
  return freeze({ ...payload, proposalId: 'skill-proposal-' + sha(canonical(payload)).slice(0, 32) });
}

export async function main(args = process.argv.slice(2)) {
  const query = { skills: [] }; let mode = 'route', proposalPath;
  const values = new Set(['--query', '--role', '--department', '--skill', '--runtime', '--capability', '--limit', '--max-bytes', '--proposal']);
  for (let i = 0; i < args.length; i++) {
    const flag = args[i];
    if (flag === '--help') { process.stdout.write('Usage: node scripts/skill-registry.mjs [--department KEY] [--role KEY] [--skill NAME] [--query TEXT] [--runtime local|vastai|remote] [--capability KEY] [--limit 0..6] [--max-bytes 1024..16384]\n       node scripts/skill-registry.mjs --check | --list | --proposal FILE\nRead-only metadata and proposals; no capability grants, installation, provider or infrastructure calls.\n'); return 0; }
    if (flag === '--check' || flag === '--list') { if (mode !== 'route') fail('Choose one registry mode.'); mode = flag.slice(2); continue; }
    if (!values.has(flag) || i + 1 >= args.length || args[i + 1].startsWith('--')) fail('Unsupported or missing registry argument.');
    const value = args[++i];
    if (flag === '--query') query.query = value;
    else if (flag === '--role') query.roleKey = value;
    else if (flag === '--department') query.department = value;
    else if (flag === '--skill') query.skills.push(value);
    else if (flag === '--runtime') query.runtime = value;
    else if (flag === '--capability') (query.capabilities ??= []).push(value);
    else if (flag === '--limit') query.maxSkills = Number(value);
    else if (flag === '--max-bytes') query.maxBytes = Number(value);
    else { if (mode !== 'route') fail('Choose one registry mode.'); mode = 'proposal'; proposalPath = value; }
  }
  const registry = await loadSkillRegistry();
  const result = mode === 'check' ? { valid: true, skills: registry.skills.length, departments: registry.departments.length,
    files: registry.skills.reduce((n, s) => n + s.files.length, 0), registryRevision: registry.registryRevision,
    resourceCatalog: registry.resourceCatalog, policy: registry.policy }
    : mode === 'list' ? registry
    : mode === 'proposal' ? proposeSkillAdaptation(registry, JSON.parse(decode(readFile(fs.realpathSync(path.dirname(path.resolve(proposalPath))), path.basename(proposalPath), 32768))))
    : selectSkills(registry, query);
  process.stdout.write(JSON.stringify(result) + '\n'); return 0;
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try { process.exitCode = await main(); }
  catch (error) { process.stderr.write(JSON.stringify({ status: 'registry-unavailable', error: error instanceof Error ? error.message : 'Skill registry failed.' }) + '\n'); process.exitCode = 1; }
}
