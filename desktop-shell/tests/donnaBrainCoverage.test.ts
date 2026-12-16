import { it } from 'vitest';
import assert from 'node:assert/strict';
import type { OfficeKnowledge, OfficeSnapshot } from '../src/shared/office';
import * as brain from '../src/shared/donnaBrain';

const mk=(id:string,summary:string,companyId='donna',createdAt='2026-01-01T00:00:00Z')=>({id,title:id,summary,companyId,createdAt,artifactUri:''});
const correction=(id:string,companyId:string,createdAt:string,expiresAt?:string)=>mk(id,brain.makeBrainNote({type:'decision',body:'new evidence',supersedes:'z-old',expiresAt}),companyId,createdAt);
const snapshot=(knowledge:ReturnType<typeof mk>[])=>({companies:[{id:'donna',name:'Donna',status:'active'}],knowledge} as unknown as OfficeSnapshot);
const old=mk('z-old','boundarywitness42 original');
const corrected='2026-02-01T00:00:00Z';
const checks: Array<[string,()=>void]>=[
 ['cap misses correction but limits retained old record',()=>{const records=[old,correction('a-new','donna',corrected),...Array.from({length:4999},(_,i)=>mk('m-'+i,'filler'))];const snap=snapshot(records);const g=brain.buildDonnaBrain(snap,'donna');assert.equal(g.counts.omitted,1);assert.equal(g.graph.nodes.find(n=>n.id==='knowledge:z-old').valid_until,'2026-02-01T00:00:00.000Z');assert(!g.graph.nodes.some(n=>n.id==='knowledge:a-new'));assert(brain.brainEvidence(snap,'donna','boundarywitness42','2026-01-02T00:00:00Z').results.some(n=>n.id==='knowledge:z-old'));assert(!brain.brainEvidence(snap,'donna','boundarywitness42',corrected).results.some(n=>n.id==='knowledge:z-old'));assert(!brain.filterBrainKnowledge(records,'donna',corrected).includes(old));assert.equal(records.length,5001)}],
 ['unrelated company and already expired correction cannot retire old record',()=>{const snap=snapshot([old,correction('a-external','other',corrected),correction('a-expired','donna',corrected,corrected)]);const g=brain.buildDonnaBrain(snap,'donna');assert(!g.graph.nodes.some(n=>n.id==='knowledge:a-external'));assert.equal(g.graph.nodes.find(n=>n.id==='knowledge:z-old').valid_until,undefined);assert(brain.filterBrainKnowledge(snap.knowledge,'donna',corrected).includes(old));}],
 ['deterministic first visible correction and typed directed edges',()=>{const snap=snapshot([old,correction('a-late','donna','2026-03-01T00:00:00Z'),correction('z-first','donna',corrected)]);const g=brain.buildDonnaBrain(snap,'donna');assert.equal(g.graph.nodes.find(n=>n.id==='knowledge:z-old').supersededBy,'z-first');assert(g.graph.edges.some(e=>e.source==='knowledge:z-first'&&e.target==='knowledge:z-old'&&e.type==='supersedes'));}]
];
for(const [name,run] of checks)it(name,run);
it('legacy idless summaries stay usable but cannot issue corrections; kit metadata stays separate',()=>{
  const old=mk('z-old','ordinary evidence');
  const missingId={...correction('unused','donna',corrected),id:undefined} as unknown as OfficeKnowledge;
  const legacy={...mk('unused','legacy summary'),id:undefined} as unknown as OfficeKnowledge;
  const kit={...correction('a-kit','donna',corrected),artifactUri:'daftar-kit:test'};
  const other=mk(old.id,'other company duplicate','other');
  const result=brain.filterBrainKnowledge([old,missingId,legacy,kit,other],'donna',corrected);
  assert.deepEqual(result,[old,legacy,kit]);
  const g=brain.buildDonnaBrain(snapshot([old,kit,other]),'donna');
  assert.equal(g.graph.nodes.find(n=>n.id==='knowledge:z-old')?.valid_until,undefined);
  assert(!g.graph.nodes.some(n=>n.id==='knowledge:a-kit'));
});

