// Exercise the assembled Worker and real SQLite statements. No credentials,
// network dispatch or writes to a production account are used by this suite.
import {test, beforeEach, afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import app from '../dist/server/index.js';
import {database} from '../scripts/d1-local.mjs';

let env;
beforeEach(()=>{
  env={DB:database()};
  for(const f of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())
    env.DB._db.exec(readFileSync('drizzle/'+f,'utf8'));
});
afterEach(()=>env.DB._db.close());

function fixture(id='hq',n=2) {
  const companies=Array.from({length:n},(_,i)=>({
    id:'c'+i, name:'Studio '+i, color:'#aabbcc',x:i*500,y:0,w:400,h:350,
    departments:[{id:'d'+i,name:'Design',parent:''}]
  }));
  return {
    id,name:'Headquarters',companies,
    members:['Owner','Editor','Operator','Viewer'].map(role=>({
      id:role,name:role,email:role.toLowerCase()+'@example.com',role
    })),
    agents:[],notes:[],commands:[],messages:[],activity:[],budget:20,widgets:{agents:true},
    telemetry:{burn:Array(12).fill(0),output:Array(12).fill(0)}
  };
}
const base='https://office.example.com';
async function request(path,method='GET',body,user='owner',origin=base) {
  const headers={'Content-Type':'application/json',Origin:origin};
  if(user) Object.assign(headers,{'oai-authenticated-user-id':user,'oai-authenticated-user-email':user+'@example.com'});
  const req=new Request(base+path,{method,headers,body:body && JSON.stringify(body)});
  const res=await app.fetch(req,env,{});
  return {status:res.status,data:await res.json()};
}
async function ok(promise){
  const result=await promise;
  assert.equal(result.status,200,JSON.stringify(result.data).slice(0,170));
  return result.data;
}
const save=(workspace,revision=0)=>ok(request('/api/workspaces/'+workspace.id,'PUT',{workspace,revision}));
const read=(id='hq',user='owner')=>request('/api/panels?workspace='+id,'GET',undefined,user);
const get=(id,user)=>ok(read(id,user));
const post=(state,command,requestId=crypto.randomUUID(),user='owner',origin=base)=>request('/api/panels','POST',{
  workspaceId:state.workspaceId,revision:state.revision,workspaceRevision:state.workspaceRevision,requestId,command
},user,origin);
const write=(...args)=>ok(post(...args));
const add=(panelId='office-c0',extra={})=>({
  op:'createTask',panelId,title:'Visual handoff',owner:'om-art',reviewer:'om-ops',checks:'Check silhouette',...extra
});
const find=(s,id)=>s.tasks.find(t=>t.id===id);
const submit=(taskId,artifact)=>({op:'submit',taskId,artifact,summary:'Changes reviewed',evidence:'Inspectable example'});
const verify=(taskId,reviewer='om-ops',version=1)=>({op:'verify',taskId,version,reviewer,evidence:'Confirmed at workspace review'});
async function finish(s,id){
  const t=find(s,id);
  const started=await write(s,{op:'start',taskId:id});
  const submitted=await write(started,submit(id,t.title+' deliverable'));
  return write(submitted,verify(id,t.reviewer,t.version+1));
}

test('same-name workspaces stay isolated, members receive server-side access and scope checks',async()=>{
  await save(fixture());
  await save(fixture('hq-b'));
  const state=await get();
  assert.equal((await read('hq','')).status,401);
  assert.equal((await read('hq','outsider')).status,403);
  assert.equal((await post(state,add(),crypto.randomUUID(),'outsider')).status,403);
  assert.equal((await post(state,add(),crypto.randomUUID(),'owner','https://wrong.example.com')).status,403);
  for(const role of ['viewer','operator']){
    assert.equal((await get('hq',role)).canEdit,false);
    assert.equal((await post(state,add(),crypto.randomUUID(),role)).status,403);
  }
  assert.equal((await post(state,add('office-invented'))).status,403);
  const requestId=crypto.randomUUID();
  const first=await write(state,add(),requestId,'editor');
  assert.equal(first.tasks.length,1);
  assert.equal(first.audit.at(-1).actor,'editor');
  const blank=await get('hq-b');
  assert.equal(blank.tasks.length,0);
  assert.equal((await post(blank,{op:'start',taskId:first.tasks[0].id})).status,403);
  assert.equal((await post(state,add(),requestId,'owner')).status,409);
  const second=await write(blank,add(),requestId);
  assert.notEqual(first.tasks[0].id,second.tasks[0].id);
});

test('64 simultaneous copies of one command produce one task, 32 conflicting writers produce one winner',async()=>{
  await save(fixture());
  const initial=await get(),requestId=crypto.randomUUID();
  const rows=await Promise.all(Array.from({length:64},()=>write(initial,add(),requestId)));
  assert.equal(rows.filter(r=>!r.receipt.replayed).length,1);
  const after=await get();
  assert.equal(after.revision,1);
  assert.equal(after.tasks.length,1);
  assert.equal((await post(after,{op:'capacity',capacity:8},requestId)).status,409);
  const competing=await Promise.all(Array.from({length:32},(_,i)=>post(after,add('office-c0',{title:'Alternative '+i}))));
  assert.equal(competing.filter(r=>r.status===200).length,1);
  assert.equal(competing.filter(r=>r.status===409).length,31);
  const latest=await get();
  assert.equal(latest.tasks.length,2);
  assert.equal(latest.revision,2);
  assert.equal(env.DB._db.prepare('select count(*) n from panel_requests').get().n,2);
  const replay=await write(initial,add(),requestId);
  assert.equal(replay.receipt.replayed,true);
  assert.equal(replay.receipt.appliedRevision,1);
  assert.equal(replay.tasks.length,2);
  const office=fixture(); office.companies[1].restricted=true;
  await save(office,1);
  assert.equal((await post(latest,add())).status,409,'workspace revision is independently checked');
});

test('Donna plan requires the exact approved design and code versions before joint QA',async()=>{
  await save(fixture());
  let s=await write(await get(),{op:'plan',panelId:'office-c0',goal:'Build an editable control',lanes:['design','code']});
  const [brief,design,code,qa]=s.goals[0].ids;
  assert.equal(s.tasks.length,4);
  assert.deepEqual(find(s,qa).depends,[design,code]);
  s=await write(s,{op:'schedule'});
  assert.deepEqual(s.receipt.started,[brief]);
  s=await finish(s,brief);
  s=await write(s,{op:'schedule',panelId:'office-c0'});
  assert.deepEqual(new Set(s.receipt.started),new Set([design,code]));
  assert.equal(find(s,design).status,'reserved');
  s=await finish(s,design);
  s=await write(s,{op:'start',taskId:code});
  s=await write(s,submit(code,'First implementation'));
  assert.equal((await post(s,{op:'start',taskId:qa})).status,409);
  assert.equal((await post(s,verify(code,find(s,code).owner))).status,403);
  s=await write(s,verify(code,find(s,code).reviewer));
  assert.equal(find(s,qa).status,'ready');
  s=await finish(s,qa);
  assert.equal(find(s,qa).status,'verified');
  s=await write(s,submit(code,'Second implementation'));
  assert.equal(find(s,qa).status,'blocked');
  assert.equal(find(s,design).status,'verified');
  assert.equal((await post(s,verify(code,find(s,code).reviewer,1))).status,409);
  s=await write(s,{op:'rollback',taskId:code,version:1});
  assert.equal(find(s,code).version,3);
  assert.equal(find(s,code).versions.at(-1).artifact,'First implementation');
  assert.equal(find(s,qa).status,'blocked');
});

test('handoff review, revocation, re-offer and two simultaneous acceptances preserve ownership',async()=>{
  const w=fixture();await save(w);
  let s=await write(await get(),add());
  const id=s.tasks[0].id;
  s=await finish(s,id);
  const offer={op:'offer',taskId:id,version:1,targetPanelId:'office-c1',recipient:'om-code',targetReviewer:'om-research',next:'Check app integration',risks:'Review the form'};
  const decide=(state,op)=>({op,taskId:id,version:1,offerId:find(state,id).offer.id});
  s=await write(s,offer);
  s=await write(s,decide(s,'decline'));
  assert.equal(find(s,id).owner,'om-art');
  s=await write(s,offer);
  const accept=decide(s,'accept');
  w.companies[1].restricted=true;
  await save(w,1);
  const locked=await get();
  assert.equal(find(locked,id).offer,null);
  assert.equal((await post(locked,accept)).status,403);
  assert.equal(find(await get(),id).owner,'om-art');
  w.companies[1].restricted=false;
  await save(w,2);
  s=await get();
  if(find(s,id).offer) s=await write(s,decide(s,'decline'));
  s=await write(s,offer);
  const cmd=decide(s,'accept'),key=crypto.randomUUID();
  const [a,b]=await Promise.all([write(s,cmd,key),write(s,cmd,key)]);
  assert.equal([a,b].filter(r=>r.receipt.replayed).length,1);
  const final=await get();
  assert.equal(find(final,id).panelId,'office-c1');
  assert.equal(find(final,id).owner,'om-code');
  assert.equal(final.audit.filter(e=>e.op==='accept').length,1);
  assert.equal((await post(final,cmd)).status,409);
});

test('verified work may be reused only when inputs, permissions and content match',async()=>{
  await save(fixture());
  let s=await write(await get(),add());
  const src=s.tasks[0].id;
  s=await finish(s,src);
  s=await write(s,add());
  const copyId=s.tasks.at(-1).id;
  const command={op:'reuse',taskId:copyId,sourceId:src,version:1,hash:find(s,src).versions[0].hash};
  assert.equal((await post(s,{...command,hash:'changed'})).status,409);
  s=await write(s,command);
  assert.equal(find(s,copyId).status,'review');
  assert.equal(find(s,copyId).versions[0].hash,command.hash);
  s=await write(s,add('office-c0',{checks:'Other constraints'}));
  assert.equal((await post(s,{...command,taskId:s.tasks.at(-1).id})).status,409);
});

test('project rename and move keep stable identities, hide records pending scope review and deny editor approval',async()=>{
  await save(fixture());
  let s=await write(await get(),{op:'createProject',company:'c0',name:'Map',contributors:['c1']});
  const panelId=s.receipt.panelId;
  assert.equal((await post(s,{op:'createProject',company:'c0',name:' map '})).status,409);
  s=await write(s,{op:'createProject',company:'c1',name:'Map'});
  assert.notEqual(panelId,s.receipt.panelId);
  s=await write(s,add(panelId));
  const id=s.tasks[0].id;
  s=await write(s,{op:'editProject',panelId,company:'c1',name:'Map release'});
  assert.equal(s.tasks.length,0);
  assert.equal((await post(s,{op:'start',taskId:id})).status,403);
  assert.equal((await post(s,{op:'reviewProject',panelId},crypto.randomUUID(),'editor')).status,403);
  s=await write(s,{op:'reviewProject',panelId});
  assert.equal(find(s,id).panelId,panelId);
  assert.equal(s.panels.find(p=>p.id===panelId).name,'Map release');
});

test('80 offices, 500 agents, five manager projects and 100 sub-manager projects produce 185 distinct panels',async()=>{
  const w=fixture('hq',80);
  w.agents=Array.from({length:500},(_,i)=>({
    id:'agent'+i,name:'Artist '+i,role:'Artist',company:'c'+(i%80),department:'d'+(i%80),status:'idle',task:'',burn:0,outputs:0
  }));
  w.officeManagers=['om-yap','om-art','om-code','om-research','om-ops'].map((id,i)=>({
    id,company:'c'+i,department:'',project:'Manager project '+i,task:''
  }));
  w.subManagers=Array.from({length:100},(_,i)=>({
    id:'sm-'+crypto.randomUUID(),name:'Service '+i,managerId:w.officeManagers[i%5].id,
    company:'c'+(i%5),department:'',project:'Child project '+i,task:''
  }));
  await save(w);
  const s=await get();
  assert.equal(s.panels.filter(p=>p.kind==='office').length,80);
  assert.equal(s.panels.filter(p=>p.kind==='project').length,105);
  assert.equal(new Set(s.panels.map(p=>p.id)).size,185);
  assert.equal(s.panels.filter(p=>p.review).length,0);
  const second=await write(s,{op:'capacity',capacity:8});
  assert.deepEqual(second.panels.map(p=>p.id),s.panels.map(p=>p.id));
  assert.equal(second.panels.flatMap(p=>p.members).some(m=>m.id==='agent499'),true);
});


test('Donna discovers every authorized workspace at sign-in, with no metadata from restricted rooms or other accounts',async()=>{
 const primary=fixture(),second=fixture('branch');
 primary.companies[1].restricted=true;
 second.officeManagers=[{id:'om-art',company:'c1',department:'',task:'',project:'Gallery'}];
 await save(primary);await save(second);
 let d=await get('branch');
 await write(d,{op:'createProject',name:'Prototype',company:'c0',contributors:[]});
 const boots=await ok(request('/api/bootstrap'));
 assert.equal(boots.directory.length,2);
 const h=boots.directory.find(w=>w.workspaceId==='hq'),b=boots.directory.find(w=>w.workspaceId==='branch');
 assert.equal(h.offices,1);assert.equal(h.restricted,1);assert.equal(b.offices,2);assert.equal(b.projects,3);
 assert.equal(b.revision,1);
 assert.equal((await ok(request('/api/bootstrap','GET',null,'other'))).directory.length,0);
});
