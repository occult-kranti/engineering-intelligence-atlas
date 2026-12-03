import { describe, expect, it } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { composeSkillContext, loadSkillBriefs, skillCatalog } from '../src/main/skillCatalog';

function row(name: string, body: string) {
  return { name, body, path: `skills/${name}/SKILL.md`, sha256: crypto.createHash('sha256').update(body).digest('hex') };
}

describe('installed skill catalogue', () => {
  it('rejects duplicate, wrong name, bad digest and noncanonical paths and exposes only metadata', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'daftar-skill-catalog-'));
    try {
      const good = row('good-skill', 'Verified body');
      const duplicate = row('ambiguous', 'First permission prompt');
      const bad = row('bad-digest', 'Original body');
      const file = path.join(root, 'skill-briefs.json');
      fs.writeFileSync(file, JSON.stringify([good, duplicate, { path: duplicate.path }, { ...bad, body: 'tampered' }, { ...good, path: 'skills/../SKILL.md' }, { ...row('wrong-name','hello'),name:'different' }]));
      expect(loadSkillBriefs(root)).toEqual([good]);
      expect(skillCatalog(root)).toEqual([{ path: good.path, name: good.name, sha256: good.sha256 }]);
      fs.writeFileSync(file,'[');
      expect(skillCatalog(root)).toEqual([]);
      fs.writeFileSync(file,Buffer.alloc(500001));
      expect(skillCatalog(root)).toEqual([]);
    } finally { fs.rmSync(root, { recursive: true, force: true }); }
  });

  it('keeps primary first, selects a relevant later skill, and accounts for overflow and unknown paths', () => {
    const primary = row('art-role', 'first'.repeat(120));
    const other = row('heritage', 'valid'.repeat(120));
    const blender = row('blender-scene-production', '🎬'.repeat(150));
    const paths = [primary.path, other.path, blender.path, 'skills/missing/SKILL.md', blender.path];
    const context = composeSkillContext([blender, other, primary], paths, 'Produce a Blender scene', 1600);
    expect(context.selected.map(s => s.name)).toEqual(['art-role', 'blender-scene-production']);
    expect(context.deferred.map(s => s.name)).toEqual(['heritage']);
    expect(context.unavailable).toBe(1);
    expect(composeSkillContext([primary], paths, 'Art', 10).selected).toEqual([]);
  });
});
