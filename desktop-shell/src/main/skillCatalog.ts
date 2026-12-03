import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const MAX_BUNDLE_BYTES = 500_000;
const MAX_SKILLS = 256;
const SKILL_BODY_BUDGET = 32_000; // UTF-8 bytes, excluding the bounded metadata index.
const CATALOG_PATH = /^skills\/([a-z][a-z0-9-]{0,63})\/SKILL\.md$/;
const SHA256 = /^[a-f0-9]{64}$/;

export interface SkillMetadata { path: string; name: string; sha256: string }
export interface SkillBrief extends SkillMetadata { body: string }

/** Read only the installed, fixed seed bundle; never open an assigned path. */
export function loadSkillBriefs(seedDir: string): SkillBrief[] {
  let fd: number | undefined;
  try {
    fd = fs.openSync(path.join(seedDir, 'skill-briefs.json'),
      fs.constants.O_RDONLY | fs.constants.O_NONBLOCK | (fs.constants.O_NOFOLLOW ?? 0));
    const stat = fs.fstatSync(fd);
    if (!stat.isFile() || stat.size > MAX_BUNDLE_BYTES) return [];
    const buffer = Buffer.allocUnsafe(stat.size + 1);
    let total = 0;
    for (let n; total < buffer.length && (n = fs.readSync(fd, buffer, total, buffer.length - total, null));) total += n;
    if (total !== stat.size) return [];
    const raw: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, total)));
    if (!Array.isArray(raw) || raw.length > MAX_SKILLS) return [];
    const ids = new Set<string>();
    const duplicate = new Set<string>();
    const out: SkillBrief[] = [];
    for (const row of raw) {
      if (!row || typeof row !== 'object' || typeof row.path !== 'string') continue;
      const canonical = CATALOG_PATH.exec(row.path)?.[1];
      if (!canonical) continue;
      if (ids.has(row.path)) duplicate.add(row.path);
      ids.add(row.path);
      if (typeof row.body !== 'string' || row.body.length > 16000 ||
          (row.name !== undefined && row.name !== canonical) ||
          typeof row.sha256 !== 'string' || !SHA256.test(row.sha256) ||
          crypto.createHash('sha256').update(row.body).digest('hex') !== row.sha256) continue;
      out.push({ path: row.path, name: canonical, sha256: row.sha256, body: row.body });
    }
    return out.filter(row => !duplicate.has(row.path));
  } catch { return []; }
  finally { if (fd !== undefined) fs.closeSync(fd); }
}

export function skillCatalog(seedDir: string): SkillMetadata[] {
  return loadSkillBriefs(seedDir).map(({ path, name, sha256 }) => ({ path, name, sha256 }));
}

const stop = new Set(['and', 'with', 'from', 'that', 'this', 'skill', 'skills', 'using', 'need', 'role', 'review', 'work', 'project', 'task']);
function tokens(text: string): Set<string> {
  return new Set((text.toLowerCase().match(/[a-z0-9]{3,}/g) ?? []).filter(word => !stop.has(word)));
}

/** Keep the first assignment as the primary role. Rank remaining verified
 * assignments for this goal, with saved order breaking ties. Do not truncate
 * instructions mid-brief: metadata lists assignments that did not fit. */
export function composeSkillContext(catalog: SkillBrief[], paths: string[], goal: string, byteBudget = SKILL_BODY_BUDGET) {
  const byPath = new Map(catalog.map(brief => [brief.path, brief]));
  const distinct = [...new Set(paths)].slice(0, 20);
  const assigned = distinct.map(p => byPath.get(p)).filter((row): row is SkillBrief => row !== undefined);
  const desired = tokens(goal.slice(0, 4000));
  const score = (row: SkillBrief) => [...tokens(row.name)].filter(word => desired.has(word)).length;
  const [primary, ...supporting] = assigned;
  const ranked = primary ? [primary, ...supporting.sort((a, b) => score(b) - score(a))] : [];
  let remaining = Math.min(SKILL_BODY_BUDGET, Math.max(0, byteBudget));
  const selected: SkillBrief[] = [];
  for (const row of ranked) {
    const cost = Buffer.byteLength(row.body, 'utf8') + 128;
    if (cost > remaining) continue;
    remaining -= cost;
    selected.push(row);
  }
  const loaded = new Set(selected.map(row => row.path));
  const deferred = assigned.filter(row => !loaded.has(row.path)).map(({ name, sha256 }) => ({ name, sha256 }));
  return { assigned, selected, deferred, unavailable: distinct.length - assigned.length };
}
