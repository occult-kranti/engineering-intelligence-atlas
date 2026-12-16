/** Synthetic boundary regressions; no providers, infrastructure or production state. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { validateGraph, queryGraph } from '../runtime/graph-core.mjs';
import { MemoryStore } from '../runtime/store.mjs';
import { makeBrainNote, brainEvidence, buildDonnaBrain, filterBrainKnowledge } from '../runtime/donna-brain.mjs';
const at='2026-12-15T18:00:00.000Z',grant={allowedScopes:['public'],policyVersion:'stress-regression-v1'};
const bytes=v=>Buffer.byteLength(JSON.stringify(v));
function graph(){return{schemaVersion:1,revision:'synthetic',nodes:[{id:'matrix',label:'Matrix',summary:'matrix',type:'concept',domain:'synthetic',source_ids:['s']}],edges:[],sources:[{id:'s',title:'Synthetic source',url:'https://example.org/research'}]};}
function temp(t){const root=fs.mkdtempSync(path.join(os.tmpdir(),'donna-boundary-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));return root;}
test('maximum accepted source IDs remain loadable and distinct across namespaces',t=>{
  const store=new MemoryStore(temp(t),{allowedScopes:['public','client-a'],policyVersion:grant.policyVersion});
  const a=graph(),b=graph();a.sources[0].id='s'.repeat(300);a.nodes[0].source_ids=[a.sources[0].id];
  b.sources[0].id='s'.repeat(300);b.sources[0].url='https://example.org/client-a';b.nodes[0].source_ids=[b.sources[0].id];b.nodes[0].scope='client-a';
  validateGraph(a);validateGraph(b);store.ingest(a);store.ingest(b,'client-a');
  const loaded=store.load(['public','client-a']);validateGraph(loaded);
  assert.equal(new Set(loaded.sources.map(s=>s.id)).size,2);
  assert.ok(loaded.sources.every(s=>s.id.length<=300));
  assert.equal(loaded.nodes.find(n=>(n.scope??'public')==='public').source_ids[0],loaded.sources.find(s=>s.url===a.sources[0].url).id);
});
test('cache telemetry is included in the total requested UTF-8 packet budget',t=>{
  const store=new MemoryStore(temp(t),grant),g=graph();store.ingest(g);
  const loaded=store.load();let chosen=null;
  for(let size=1;size<700;size++){
    loaded.nodes[0].summary='matrix '+'.'.repeat(size);
    const p=queryGraph(loaded,{query:'matrix',asOf:at,maxBytes:1024},grant);
    if(p.results.length&&bytes(p)>910){chosen=loaded.nodes[0].summary;break;}
  }
  assert.ok(chosen,'Exercise a packet close enough to the budget to expose telemetry overhead');
  g.nodes[0].summary=chosen;store.ingest(g);
  const miss=store.query({query:'matrix',asOf:at,maxBytes:1024}),hit=store.query({query:'matrix',asOf:at,maxBytes:1024});
  assert.equal(miss.cache.hit,false);assert.equal(hit.cache.hit,true);
  assert.ok(bytes(miss)<=1024,'cache miss packet bytes='+bytes(miss));
  assert.ok(bytes(hit)<=1024,'cache hit packet bytes='+bytes(hit));
});
test('omitting a correction record cannot make retired knowledge current again',()=>{
  const note=(id,body,options={})=>({id,companyId:'alpha',title:id,summary:makeBrainNote({type:'fact',body,...options}),artifactUri:null,createdAt:'2026-12-14T00:00:00Z'});
  const snapshot={companies:[{id:'alpha',name:'Synthetic Alpha',status:'active',assistantId:'assistant',repoUrl:null,createdAt:at}],offices:[],departments:[],employees:[],goals:[],jobs:[],portfolio:{roadmap:[]},knowledge:[note('z-old','quasarbattery obsolete') ]};
  const correction=note('a-new','quasarbattery corrected',{supersedes:'z-old'});correction.createdAt='2026-12-15T12:00:00Z';snapshot.knowledge.push(correction);
  for(let i=0;i<4999;i++)snapshot.knowledge.push(note('m'+String(i).padStart(5,'0'),'unrelated filler'));
  assert.equal(filterBrainKnowledge(snapshot.knowledge,'alpha',at).some(k=>k.id==='z-old'),false);
  const brain=buildDonnaBrain(snapshot,'alpha');assert.equal(brain.counts.omitted,1);
  const prior=brain.graph.nodes.find(n=>n.id==='knowledge:z-old');
  assert.equal(prior.valid_until,'2026-12-15T12:00:00.000Z');
  assert.equal(brainEvidence(snapshot,'alpha','quasarbattery',at).results.some(r=>r.id==='knowledge:z-old'),false);
  assert.equal(brainEvidence(snapshot,'alpha','quasarbattery','2026-12-15T11:59:59Z').results.some(r=>r.id==='knowledge:z-old'),true);
});
test('small packet budgets do not rescan the full edge list for every rejected candidate',()=>{
  let fullScans=0;
  class CountedEdges extends Array {filter(...args){fullScans++;return super.filter(...args);}}
  const g=graph();g.nodes=Array.from({length:150},(_,i)=>({...g.nodes[0],id:'n'+i,label:'Matrix '+i}));
  g.edges=new CountedEdges();
  for(let i=0;i<g.nodes.length;i++)for(let j=1;j<=4;j++)g.edges.push({source:'n'+i,target:'n'+((i+j)%g.nodes.length),type:'related'});
  validateGraph(g);
  const p=queryGraph(g,{query:'matrix',asOf:at,maxBytes:1024},grant);
  assert.ok(bytes(p)<=1024);
  assert.ok(fullScans<=2,'full edge-list scans='+fullScans+' for '+g.nodes.length+' candidates');
});
