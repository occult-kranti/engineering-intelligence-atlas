import {afterEach,beforeEach,test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import app from '../dist/server/index.js';
import {database} from '../scripts/d1-local.mjs';

// End-to-end Worker tests. Every fetch is intercepted before fixture setup.
// The fake provider is held behind an explicit barrier in the parallel test.
const realFetch=globalThis.fetch, origin='https://office.example.com';
const secret='fake-donna-panel-key-000', model='mock-panel', limit=512;
const owner='owner-1', workspaceId='ws1';
let env, board, fixture, credentialId, panelId, requests, respond;
function mockResult(artifact) {
  return Response.json({output:[{content:[{type:'output_text',text:artifact}]}],
    usage:{input_tokens:10,output_tokens:7,ignored:{details:'not public'}}});
}
async function request(path,body,method=body?'POST':'GET',user=owner) {
  const headers={'Content-Type':'application/json',Origin:origin,
    'oai-authenticated-user-id':user,'oai-authenticated-user-email':user===owner?'owner@example.com':'viewer@example.com'};
  const r=await app.fetch(new Request(origin+path,{method,headers,body:body&&JSON.stringify(body)}),env,{});
  return {status:r.status,data:await r.json()};
}
function success(r) {
  assert.equal(r.status,200,r.data?.error || 'Unexpected Worker response');
  return r.data;
}
async function refresh() {
  board=success(await request('/api/panels?workspace='+workspaceId));
  return board;
}
function envelope(command) {
  return {requestId:crypto.randomUUID(),workspaceId,command,revision:board.revision,workspaceRevision:board.workspaceRevision};
}
const post=body=>request('/api/panels',body);
async function send(command) {
  board=success(await post(envelope(command)));
  return board;
}
const task=skill=>board.tasks.find(t=>t.skill===skill);
function dispatch(ids) {
  return {op:'dispatch',ids,credentialId,confirmed:true,model,limit};
}
async function verify(skill) {
  const t=task(skill);
  await send({op:'verify',taskId:t.id,version:t.version,reviewer:t.reviewer,evidence:'Fixture verified against the interface'});
}
const agreement='Approved interface v1. Reuse the keyboard interactions.';
async function plan(lanes=['design','code','research']) {
  await send({op:'plan',panelId,goal:'Build a shared dashboard',lanes});
}
async function prepare(lanes) {
  await plan(lanes);
  const taskId=task('yap').id;
  await send({op:'start',taskId});
  await send({op:'submit',taskId,artifact:agreement,summary:'Freeze the interface',evidence:'Approved test fixture'});
  await verify('yap');
  await send({op:'schedule',panelId});
  return board.tasks.filter(t=>t.status==='reserved').map(t=>t.id);
}

beforeEach(async()=>{
  requests=[];
  respond=async packet=>mockResult('Draft from '+packet.owner);
  globalThis.fetch=async(url,options)=>{
    if(url!=='https://api.openai.com/v1/responses') throw Error('Unexpected test provider');
    const body=JSON.parse(options.body),packet=JSON.parse(body.input[0].content);
    requests.push({body,packet});
    return respond(packet);
  };
  env={DB:database(),VAULT_KEY:'a'.repeat(64)};
  for(const migration of ['0000_donna','0001_bridge_jobs','0002_panel_boards','0003_office_runs'])
    env.DB._db.exec(readFileSync('drizzle/'+migration+'.sql','utf8'));
  fixture={id:workspaceId,name:'Test office',
    companies:['co1','co2'].map((id,i)=>({id,name:'Office '+i,color:'#123456',x:i*500,y:0,w:430,h:330,
      departments:[{id:'dep'+i,name:'Operations',parent:''}]})),
    agents:[{id:'ag1',name:'Donna',role:'Director',status:'idle',company:'co1',department:'dep0',task:'',burn:0,outputs:0}],
    notes:[],members:[{id:'owner',name:'Owner',email:'owner@example.com',role:'Owner'},
      {id:'viewer',name:'Viewer',email:'viewer@example.com',role:'Viewer'}],
    commands:[],messages:[{text:'PRIVATE TEST MESSAGE'}],activity:[],budget:20,
    widgets:{agents:true},telemetry:{burn:Array(12).fill(0),output:Array(12).fill(0)}};
  success(await request('/api/workspaces/'+workspaceId,{workspace:fixture,revision:0},'PUT'));
  credentialId=success(await request('/api/credentials',{provider:'openai',label:'Mock provider',token:secret,model,maxTokens:limit})).credentials[0].id;
  await refresh();
  await send({op:'createProject',name:'Team dashboard',company:'co1',contributors:['co2']});
  panelId=board.receipt.panelId;
  assert.ok(panelId);
});
afterEach(()=>{globalThis.fetch=realFetch; env.DB._db.close();});

test('Donna creates one version-gated plan with distinct owners, reviewer checks and retry-safe reservations',async()=>{
  const body=envelope({op:'plan',panelId,goal:'Build a shared dashboard',lanes:['design','code','research']});
  board=success(await post(body));
  const repeated=success(await post(body));
  assert.equal(repeated.receipt.replayed,true);
  assert.equal(repeated.goals.length,1);
  assert.equal(repeated.tasks.length,5);
  const [brief,art,code,research,qa]=['yap','design','code','research','qa'].map(task);
  assert.equal(brief.status,'ready');
  assert.deepEqual(brief.depends,[]);
  for(const t of board.tasks) {
    assert.equal(t.goalId,board.goals[0].id);
    assert.ok(t.owner&&t.reviewer&&t.owner!==t.reviewer);
  }
  assert.equal(new Set(board.tasks.map(t=>t.owner)).size,5);
  for(const t of [art,code,research]){
    assert.deepEqual(t.depends,[brief.id]);
    assert.equal(t.status,'blocked');
  }
  assert.deepEqual(qa.depends,[art.id,code.id,research.id]);
  await send({op:'schedule',panelId});
  assert.deepEqual(board.receipt.started,[brief.id]);
  await send({op:'start',taskId:brief.id});
  await send({op:'submit',taskId:brief.id,artifact:agreement,summary:'Fixture',evidence:'Measured input coverage'});
  assert.equal(task('design').status,'blocked');
  const wrong=await post(envelope({op:'verify',taskId:brief.id,reviewer:brief.owner,version:1,evidence:'Self review'}));
  assert.equal(wrong.status,403);
  await verify('yap');
  await send({op:'schedule',panelId});
  assert.deepEqual(new Set(board.receipt.started),new Set([art.id,code.id,research.id]));
  assert.equal(task('qa').status,'blocked');
  assert.equal(requests.length,0);
});

test('three model calls overlap, duplicate dispatches reuse the claim, QA waits for all approved versions', {timeout:8000},async()=>{
  const ids=await prepare();
  assert.equal(ids.length,3);
  const start=Promise.withResolvers(),release=Promise.withResolvers();
  respond=async p=>{
    if (requests.length===3) start.resolve('overlap');
    await release.promise;
    return mockResult('Independent '+p.owner+' output');
  };
  const body=envelope(dispatch(ids));
  const job=post(body);
  let timer;
  try {
    const result=await Promise.race([start.promise,job,new Promise(resolve=>{timer=setTimeout(()=>resolve('timeout'),3000);})]);
    assert.equal(result,'overlap');
    await refresh();
    assert.equal(board.tasks.filter(t=>t.inFlight&&t.status==='running').length,3);
    const retries=await Promise.all(Array.from({length:12},()=>post(body)));
    assert.ok(retries.every(r=>r.status===200&&r.data.receipt.replayed));
    assert.equal((await post(envelope(dispatch(ids)))).status,409);
    assert.equal(requests.length,3);
  } finally { clearTimeout(timer); release.resolve(); }
  board=success(await job);
  assert.equal(board.runs.length,1);
  assert.equal(board.runs[0].success,3);
  assert.equal(board.runs[0].failed,0);
  assert.deepEqual(board.runs[0].usage,{input_tokens:30,output_tokens:21});
  assert.equal(task('qa').status,'blocked');
  for(const {packet,body} of requests) {
    assert.equal(body.store,false);
    assert.equal(body.max_output_tokens,limit);
    assert.equal(body.model,model);
    assert.equal(packet.panelId,panelId);
    assert.equal(packet.dependencies.length,1);
    assert.equal(packet.dependencies[0].version,1);
    assert.equal(packet.dependencies[0].artifact,agreement);
    assert.equal(packet.dependencies[0].hash,task('yap').versions[0].hash);
    assert.ok(!JSON.stringify(body).includes(secret));
    assert.ok(!JSON.stringify(body).includes('PRIVATE TEST MESSAGE'));
  }
  for(const skill of ['design','code','research']){
    const t=task(skill);
    assert.equal(t.status,'review');
    assert.equal(t.versions[0].author,t.owner);
    assert.equal(t.versions[0].artifact,'Independent '+t.owner+' output');
    assert.deepEqual(t.versions[0].inputVersions,[{taskId:task('yap').id,version:1}]);
    assert.equal(task('qa').status,'blocked');
    await verify(skill);
  }
  assert.equal(task('qa').status,'ready');
  const retry=success(await post(body));
  assert.equal(retry.receipt.replayed,true);
  assert.equal(requests.length,3);
  assert.equal(retry.tasks.filter(t=>t.status==='verified').length,4);
  assert.equal((await post({...body,command:dispatch(ids.slice(0,1))})).status,409);
  assert.equal(requests.length,3);
});

test('a partial failure preserves good drafts, retries only the failed lane on explicit recovery',async()=>{
  const ids=await prepare(['design','code']);
  const failedOwner=task('code').owner;
  respond=async p=>p.owner===failedOwner?Response.json({error:'Simulated failure'},{status:503}):mockResult('Asset kit v1');
  const body=envelope(dispatch(ids));
  board=success(await post(body));
  assert.equal(board.receipt.failed,1);
  assert.equal(board.receipt.success,1);
  assert.equal(task('design').status,'review');
  assert.equal(task('code').status,'failed');
  assert.equal(task('qa').status,'blocked');
  assert.equal(task('code').versions.length,0);
  assert.equal(success(await post(body)).receipt.replayed,true);
  assert.equal(requests.length,2);
  await verify('design');
  assert.equal(task('qa').status,'blocked');
  await send({op:'resume',taskId:task('code').id});
  await send({op:'schedule',panelId});
  assert.deepEqual(board.receipt.started,[task('code').id]);
  respond=async()=>mockResult('Patched build');
  await send(dispatch([task('code').id]));
  assert.equal(requests.length,3);
  assert.equal(requests[2].packet.owner,failedOwner);
  await verify('code');
  assert.equal(task('qa').status,'ready');
  assert.equal(task('design').version,1);
  assert.equal(board.runs.length,2);
});

test('unconfirmed, duplicate, stale, unreserved and viewer dispatches stop before the provider',async()=>{
  const ids=await prepare(['design','code']);
  const cmd=dispatch(ids);
  for(const [change,status] of [
    [{confirmed:false},400],[{confirmed:'true'},400],[{ids:[ids[0],ids[0]]},400],
    [{ids:[]},400],[{ids:[task('qa').id]},409],[{model:'other-model'},409],[{limit:1024},409]
  ]) assert.equal((await post(envelope({...cmd,...change}))).status,status);
  assert.equal((await request('/api/panels',envelope(cmd),'POST','viewer-1')).status,403);
  assert.equal((await post({...envelope(cmd),revision:0})).status,409);
  await refresh();
  assert.equal(board.runs.length,0);
  assert.equal(requests.length,0);
  assert.equal(board.tasks.filter(t=>t.status==='reserved').length,2);
});


test('locking a contributor during dispatch discards stale drafts and releases worker reservations', {timeout:8000},async()=>{
  const ids=await prepare(['design','code']);
  const ready=Promise.withResolvers(),release=Promise.withResolvers();
  respond=async()=>{
    if (requests.length===2) ready.resolve('in-flight');
    await release.promise;
    return mockResult('Discard this stale delivery');
  };
  const body=envelope(dispatch(ids));
  const job=post(body);
  const revision=board.workspaceRevision;
  try {
    assert.equal(await Promise.race([ready.promise,job]),'in-flight');
    fixture.companies[1].restricted=true;
    success(await request('/api/workspaces/'+workspaceId,{workspace:fixture,revision},'PUT'));
  } finally { release.resolve(); }
  const result=success(await job);
  assert.equal(result.tasks.length,0);
  assert.ok(!result.panels.some(p=>p.id===panelId));
  assert.ok(!JSON.stringify(result).includes('Discard this stale delivery'));
  fixture.companies[1].restricted=false;
  success(await request('/api/workspaces/'+workspaceId,{workspace:fixture,revision:revision+1},'PUT'));
  await refresh();
  assert.equal(board.runs[0].failed,2);
  for(const skill of ['design','code']) {
    assert.equal(task(skill).status,'failed');
    assert.equal(task(skill).reservationId,null);
    assert.equal(task(skill).versions.length,0);
  }
  assert.equal(task('qa').status,'blocked');
  assert.equal(success(await post(body)).receipt.replayed,true);
  assert.equal(requests.length,2);
  await send({op:'capacity',capacity:1});
  assert.equal(board.capacity,1);
});
