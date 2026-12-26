import {test,beforeEach,afterEach} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import app from '../dist/server/index.js';import {database} from '../scripts/d1-local.mjs';
let env;const realFetch=globalThis.fetch;beforeEach(()=>{env={DB:database(),VAULT_KEY:'a'.repeat(64)};env.DB._db.exec(readFileSync('drizzle/0000_donna.sql','utf8')+readFileSync('drizzle/0001_bridge_jobs.sql','utf8')+readFileSync('drizzle/0002_panel_boards.sql','utf8')+readFileSync('drizzle/0003_office_runs.sql','utf8'))});afterEach(()=>{globalThis.fetch=realFetch;env.DB._db.close()});
const owner={id:'owner-1',email:'owner@example.com'},other={id:'other-1',email:'other@example.com'};
async function call(path,{method='GET',body,user=owner,origin='https://office.example.com'}={}){const headers={'Content-Type':'application/json',Origin:origin};if(user){headers['oai-authenticated-user-id']=user.id;headers['oai-authenticated-user-email']=user.email}const r=await app.fetch(new Request('https://office.example.com'+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)}),env,{});return{status:r.status,data:await r.json()}}
function workspace(){return{id:'ws1',name:'Test office',companies:[{id:'co1',name:'Donna',color:'#123456',x:0,y:0,w:430,h:330,departments:[{id:'dep1',name:'Operations',parent:''}]}],agents:[{id:'ag1',name:'Donna',role:'Director',status:'idle',company:'co1',department:'dep1',task:'',burn:0,outputs:0}],notes:[],members:[{id:'owner',name:'Owner',email:'owner@example.com',role:'Owner'}],commands:[],messages:[],activity:[],budget:20,widgets:{agents:true},telemetry:{burn:Array(12).fill(0),output:Array(12).fill(0)}}}
async function create(w=workspace()){return call('/api/workspaces/'+w.id,{method:'PUT',body:{workspace:w,revision:0}})}
async function cred(provider='openai'){return call('/api/credentials',{method:'POST',body:{provider,label:'Test key',token:'sk-test-private-secret',model:'test-model',baseUrl:'https://api.example.com/v1'}})}
test('rejects unauthenticated, cross-origin, and invalid workspace writes',async()=>{assert.equal((await call('/api/bootstrap',{user:null})).status,401);assert.equal((await call('/api/credentials',{method:'POST',body:{},origin:'https://evil.example'})).status,403);const w=workspace();w.companies[0].id='" onclick="alert(1)';assert.equal((await create(w)).status,400)});
test('workspace persistence uses optimistic revisions and enforces member roles',async()=>{assert.equal((await create()).status,200);assert.equal((await call('/api/bootstrap',{user:other})).data.workspaces.length,0);const w=workspace();w.members.push({id:'viewer',name:'Other',email:other.email,role:'Viewer'});assert.equal((await call('/api/workspaces/ws1',{method:'PUT',body:{workspace:w,revision:1}})).status,200);assert.equal((await call('/api/bootstrap',{user:other})).data.workspaces[0]._role,'Viewer');assert.equal((await call('/api/workspaces/ws1',{method:'PUT',body:{workspace:w,revision:2},user:other})).status,403);assert.equal((await call('/api/workspaces/ws1',{method:'PUT',body:{workspace:w,revision:1}})).status,409)});
test('editors cannot grant themselves co-ownership',async()=>{const w=workspace();w.members.push({id:'editor',name:'Other',email:other.email,role:'Editor'});await create(w);w.members[1].role='Co-owner';assert.equal((await call('/api/workspaces/ws1',{method:'PUT',body:{workspace:w,revision:1},user:other})).status,403)});
test('vault encrypts token, never returns it, and isolates users',async()=>{const r=await cred();assert.equal(r.status,200);assert.ok(!JSON.stringify(r.data).includes('sk-test-private-secret'));const row=env.DB._db.prepare('SELECT * FROM credentials').get();assert.ok(!row.cipher.includes('sk-test'));assert.equal(row.last_four,'cret');assert.equal((await call('/api/credentials',{user:other})).data.credentials.length,0);assert.equal((await call('/api/credentials/'+row.id+'/test',{method:'POST',body:{},user:other})).status,404)});
test('custom endpoints reject local networks, userinfo, and HTTP',async()=>{for(const baseUrl of ['http://api.example.com','https://localhost','https://127.0.0.1','https://user:pass@api.example.com','https://internal.local','https://169.254.169.254','https://api.example.com?token=bad']){assert.equal((await call('/api/credentials',{method:'POST',body:{provider:'custom',label:'bad',token:'test-key-123',model:'model',baseUrl}})).status,400)}});
test('memory is scoped to the signed-in account and workspace',async()=>{await create();assert.equal((await call('/api/memories',{method:'POST',body:{workspaceId:'ws1',title:'Preference',content:'Use blueprint floors'}})).status,200);assert.equal((await call('/api/memories?workspace=ws1')).data.memories.length,1);assert.equal((await call('/api/memories?workspace=ws1',{user:other})).status,403)});
test('chat uses provider API, persists history, excludes keys from prompt, and deduplicates',async()=>{await create();const c=(await cred()).data.credentials[0];let n=0;globalThis.fetch=async(url,opts)=>{n++;assert.equal(url,'https://api.openai.com/v1/responses');assert.equal(opts.headers.Authorization,'Bearer sk-test-private-secret');assert.ok(!opts.body.includes('sk-test-private-secret'));return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify({reply:'Ready to work.',actions:[{type:'assign_task',agentId:'ag1',task:'Review build'}]})}]}],usage:{input_tokens:100,output_tokens:20,total_tokens:120}})};const body={workspaceId:'ws1',credentialId:c.id,message:'Help plan this build',requestId:'req1'};const r=await call('/api/chat',{method:'POST',body});assert.equal(r.status,200);assert.equal(r.data.reply,'Ready to work.');assert.equal(r.data.actions.length,1);assert.equal((await call('/api/chat',{method:'POST',body})).data.reply,'Ready to work.');assert.equal(n,1);const history=await call('/api/conversations/'+r.data.conversationId);assert.equal(history.data.messages.length,2);assert.equal((await call('/api/conversations/'+r.data.conversationId,{user:other})).status,404)});
test('workspace proposals require a separate apply request and are validated',async()=>{await create();assert.equal((await call('/api/actions',{method:'POST',body:{workspaceId:'ws1',requestId:'act0',action:{type:'shell',command:'run'}}})).status,400);const r=await call('/api/actions',{method:'POST',body:{workspaceId:'ws1',requestId:'act1',action:{type:'assign_task',agentId:'ag1',task:'Review build'}}});assert.equal(r.data.workspace.agents[0].task,'Review build');assert.equal(r.data.workspace._revision,2)});
test('Vast.ai controls require confirmation and check acceptance',async()=>{const c=(await cred('vast')).data.credentials[0];assert.equal((await call('/api/vast/control',{method:'POST',body:{credentialId:c.id,instanceId:123,state:'running',requestId:'start1'}})).status,400);let n=0;globalThis.fetch=async(url,o)=>{n++;assert.equal(o.method,'PUT');assert.deepEqual(JSON.parse(o.body),{state:'stopped'});return Response.json({success:true})};const body={credentialId:c.id,instanceId:123,state:'stopped',confirmed:true,requestId:'stop1'};assert.equal((await call('/api/vast/control',{method:'POST',body})).status,200);assert.equal((await call('/api/vast/control',{method:'POST',body})).status,200);assert.equal(n,1)});
test('provider errors do not expose tokens or raw upstream error bodies',async()=>{await create();const c=(await cred()).data.credentials[0];globalThis.fetch=async()=>Response.json({error:{message:'leaked sk-test-private-secret'}},{status:401});const r=await call('/api/chat',{method:'POST',body:{workspaceId:'ws1',credentialId:c.id,message:'Hello',requestId:'err1'}});assert.equal(r.status,502);assert.ok(!JSON.stringify(r.data).includes('sk-test-private-secret'))});

import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {once as eventOnce} from 'node:events';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const post = (path,body,user=owner)=>call(path,{method:'POST',body,user});
const dedicated = crypto.randomUUID();
const pairBody = {workspaceId:'ws1',label:'Test VPS',provider:'bridge',token:dedicated,baseUrl:'https://bridge.example.com'};
const health = {status:'ok',workspaceId:'ws1',mode:'native',companyId:'co1',officeId:'of1',employeeId:'donna',
  workersEnabled:false,provider:'ollama',model:'local',maxTokens:900,maxMinutes:5,maxUsd:0};
test('adapter download requires user identity and serves the tested source',async()=>{
  const url='https://office.example.com/api/bridge/download';
  assert.equal((await app.fetch(new Request(url),env)).status,401);
  const result=await app.fetch(new Request(url,{headers:{'oai-authenticated-user-id':owner.id}}),env);
  assert.equal(result.status,200);
  assert.match(result.headers.get('Content-Disposition'),/attachment; filename="donna-bridge\.py"/);
  assert.equal(await result.text(),readFileSync('bridge/donna-bridge.py','utf8'));
});
test('pairing refuses a wrong host, invalid auth and viewers before storing any key',async()=>{
  const w=workspace();
  w.members.push({id:'viewer',email:other.email,role:'Viewer',name:'Other'});
  await create(w);
  let n=0;
  globalThis.fetch=async()=>{n++;return Response.json({status:'offline'})};
  assert.equal((await post('/api/credentials',pairBody,other)).status,403);
  assert.equal((await post('/api/credentials',{...pairBody,token:'too-short'})).status,400);
  assert.equal(n,0);
  assert.equal((await post('/api/credentials',pairBody)).status,502);
  globalThis.fetch=async()=>Response.json({...health,workspaceId:'different'});
  assert.equal((await post('/api/credentials',pairBody)).status,409);
  globalThis.fetch=async()=>Response.json({error:dedicated},{status:401});
  const result=await post('/api/credentials',pairBody);
  assert.equal(result.status,502);
  assert.ok(!JSON.stringify(result).includes(dedicated));
  assert.equal((await call('/api/credentials')).data.credentials.length,0);
});
test('worker requires review of current host limits, confirmation and an exact receipt',async()=>{
  await create();
  let limits={...health},posts=0;
  globalThis.fetch=async(url,opts)=>{
    if(url.endsWith('/health'))return Response.json(limits);
    if(opts.method==='POST'){posts++;throw Error('connection interrupted')}
    return Response.json({jobId:'someone-else',status:'completed',output:'hidden'});
  };
  const {data}=await post('/api/credentials',pairBody);
  const body={workspaceId:'ws1',credentialId:data.credentialId,requestId:crypto.randomUUID(),policy:data.bridge.policy,task:'Test'};
  assert.equal((await post('/api/bridge/jobs',body)).status,400);
  body.confirmed=true;
  limits.maxMinutes+=5;
  assert.equal((await post('/api/bridge/jobs',body)).status,409);
  assert.equal(posts,0);
  limits.maxMinutes-=5;
  const result=await post('/api/bridge/jobs',body);
  assert.equal(result.data.status,'unconfirmed');
  assert.equal((await post('/api/bridge/jobs',body)).data.jobId,result.data.jobId);
  assert.equal(posts,1);
  const mismatch=await post('/api/bridge/status',body);
  assert.equal(mismatch.status,502);
  assert.ok(!JSON.stringify(mismatch).includes('hidden'));
});
test('Worker vault to real Python adapter to simulated Atlas and back, with lost acknowledgement',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'donna-test-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const control=crypto.randomUUID(), configPath=join(dir,'bridge.json'), controlTokenFile=join(dir,'control-token');
  writeFileSync(controlTokenFile,control,{mode:0o600});
  writeFileSync(configPath,JSON.stringify({...health,token:dedicated,controlTokenFile}),{mode:0o600});
  const snapshot={companies:[{id:'co1'}],offices:[{id:'of1',companyId:'co1'}],employees:[{id:'donna',companyId:'co1',officeId:'of1'}],jobs:[]};
  let dispatches=0;
  const runtime=createServer(async (req,res)=>{
    res.setHeader('Content-Type','application/json');
    if(req.headers.authorization!=='Bearer '+control){res.writeHead(401);res.end('{}');return}
    if(req.url==='/v1/status')return res.end(JSON.stringify({worker:{enabled:false}}));
    if(req.url==='/v1/office')return res.end(JSON.stringify({stateHash:'a'.repeat(64),snapshot}));
    if(req.url==='/v1/commands'&&req.method==='POST'){
      let raw='';for await(const part of req)raw+=part;
      const {id,command}=JSON.parse(raw);
      dispatches++;
      snapshot.jobs.push({...command,id:'native-1',status:'queued'});
      return res.end(JSON.stringify({ok:true,id,snapshot}));
    }
    res.writeHead(404);res.end('{}');
  });
  runtime.listen(0,'127.0.0.1');await eventOnce(runtime,'listening');
  t.after(()=>runtime.close());
  const python=spawn('python3',['-B','bridge/donna-bridge.py','--config',configPath],{env:{PATH:process.env.PATH,DONNA_BRIDGE_PORT:'0',DAFTAR_RUNTIME_PORT:String(runtime.address().port)},stdio:['ignore','pipe','inherit']});
  t.after(async()=>{if(python.exitCode===null){python.kill();await eventOnce(python,'exit')}});
  const [line]=await Promise.race([eventOnce(python.stdout,'data'),eventOnce(python,'exit').then(()=>{throw Error('Adapter exited before startup')})]);
  const local=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
  globalThis.fetch=async (url,opts)=>{
    assert.equal(new URL(url).origin,pairBody.baseUrl);
    assert.equal(opts.redirect,'error');
    assert.equal(opts.headers.Authorization,'Bearer '+dedicated);
    const result=await realFetch(local+new URL(url).pathname,opts);
    if(opts.method==='POST'){await result.text();throw Error('lost response after admission')}
    return result;
  };
  await create();
  const saved=await post('/api/credentials',pairBody);
  assert.equal(saved.status,200);
  assert.ok(!JSON.stringify(saved).includes(dedicated));
  assert.ok(!JSON.stringify(saved).includes(control));
  const credentialId=saved.data.credentialId;
  const scope={workspaceId:'ws1',credentialId};
  const b={...scope,policy:saved.data.bridge.policy,confirmed:true,requestId:crypto.randomUUID(),task:'Dry run fixture'};
  const r=await post('/api/bridge/jobs',b);
  assert.equal(r.data.status,'unconfirmed');
  assert.equal(dispatches,1);
  assert.equal((await post('/api/bridge/jobs',b)).data.jobId,r.data.jobId);
  assert.equal((await post('/api/bridge/jobs',{...b,task:'changed'})).status,409);
  assert.equal((await post('/api/bridge/status',b)).data.status,'queued');
  assert.equal(dispatches,1);
  assert.equal(snapshot.jobs[0].goal,b.task);
  assert.equal(snapshot.jobs[0].provider,'ollama');
  assert.equal(snapshot.jobs[0].idempotencyKey,r.data.jobId);
  Object.assign(snapshot.jobs[0],{status:'completed',summary:'Fixture complete.',usage:{inputTokens:31,outputTokens:4,costUsd:0}});
  const complete=await post('/api/bridge/status',b);
  assert.equal(complete.data.status,'completed');
  assert.equal(complete.data.output,'Fixture complete.');
  assert.equal(complete.data.usage.outputTokens,4);
  assert.equal(complete.data.nativeId,'native-1');
  const history=await post('/api/bridge/history',scope);
  assert.equal(history.data.jobs.length,1);
  assert.equal(history.data.jobs[0].status,'completed');
  assert.equal(history.data.jobs[0].output,undefined);
  assert.equal((await post('/api/bridge/status',b,other)).status,403);
  await call('/api/credentials/'+credentialId,{method:'DELETE'});
  assert.equal(env.DB._db.prepare('SELECT count(*) AS n FROM bridge_jobs').get().n,0);
  assert.equal(dispatches,1);
});


const managerIds = ['om-yap','om-art','om-code','om-research','om-ops'];
const assignment = (id, overrides = {}) => ({id,company:'co1',department:'dep1',project:'Project-' + id,task:'Task-' + id,...overrides});
function managerOffice() {
  const w = workspace();
  const co = w.companies[0];
  co.departments.push(
    {id:'sibling',name:'SIBLING_ONLY',parent:''},
    {id:'child2',name:'Grandchild',parent:'child'},
    {id:'child',name:'Child',parent:'dep1'}
  );
  w.companies.push(
    {...co,id:'co2',name:'OTHER_OFFICE',departments:[{id:'dep2',name:'Other',parent:''}]},
    {...co,id:'secret',name:'RESTRICTED_ONLY',restricted:true,departments:[{id:'locked',name:'Locked',parent:''}]}
  );
  w.agents.push(
    {...w.agents[0],id:'grandchild',name:'CHILD_OK',department:'child2'},
    {...w.agents[0],id:'unrelated',name:'SIBLING_AGENT',department:'sibling'},
    {...w.agents[0],id:'extern',name:'OTHER_AGENT',department:'dep2',company:'co2'},
    {...w.agents[0],id:'hidden',name:'RESTRICTED_AGENT',department:'locked',company:'secret'}
  );
  const note = {title:'Note',x:0,y:0,color:'#112233',todos:[]};
  w.notes.push(
    {...note,id:'n1',company:'co1',body:'OFFICE_NOTE'},
    {...note,id:'n2',company:'co2',body:'OTHER_NOTE'},
    {...note,id:'n3',company:'secret',body:'RESTRICTED_NOTE'},
    {...note,id:'n4',company:'co1',department:'child',body:'CHILD_NOTE'},
    {...note,id:'n5',body:'UNSCOPED_NOTE'}
  );
  w.officeManagers = managerIds.map(id => assignment(id));
  return w;
}
const managerOutput = () => Response.json({output:[{content:[{type:'output_text',text:JSON.stringify({
  reply:'Proposed plan',
  actions:[
    {type:'assign_task',agentId:'grandchild',task:'Review'},
    {type:'assign_task',agentId:'unrelated',task:'No'},
    {type:'create_agent',companyId:'co2',departmentId:'dep2',name:'No'},
    {type:'remember',title:'No',content:'No'},
    {type:'add_note',companyId:'co1',title:'No'}
  ]
})}]}]});
test('five manager requests can be in flight independently with isolated context, proposals and durable routing',async()=>{
  assert.equal((await create(managerOffice())).status,200);
  await post('/api/memories',{workspaceId:'ws1',title:'CONFIDENTIAL_MEMORY',content:'Private'});
  const credentialId = (await cred()).data.credentialId;
  const bodies = managerIds.map(managerId => ({
    managerId,credentialId,workspaceId:'ws1',message:'Plan for '+managerId,requestId:crypto.randomUUID()
  }));
  const payloads = [];
  let release;
  const barrier = new Promise(resolve => { release = resolve });
  globalThis.fetch = async(url,opts) => {
    payloads.push(JSON.parse(opts.body));
    if (payloads.length === 5) release();
    await barrier;
    return managerOutput();
  };
  const timer = setTimeout(release,2000);
  const results = await Promise.all(bodies.map(b => post('/api/chat',b)));
  clearTimeout(timer);
  assert.equal(payloads.length,5);
  assert.equal(new Set(results.map(r=>r.data.conversationId)).size,5);
  const listing = (await call('/api/conversations?workspace=ws1')).data.conversations;
  for (const [i,r] of results.entries()) {
    const id = managerIds[i];
    assert.equal(r.status,200);
    assert.equal(r.data.managerId,id);
    const sent = payloads.find(p => p.input.at(-1).content === bodies[i].message);
    assert.equal(sent.input.length,1);
    assert.ok(sent.instructions.includes('Task-'+id));
    assert.ok(sent.instructions.includes('Project-'+id));
    assert.match(sent.instructions,/CHILD_OK/);
    assert.match(sent.instructions,/CHILD_NOTE/);
    assert.doesNotMatch(sent.instructions,/RESTRICTED_|OTHER_|SIBLING_|CONFIDENTIAL_MEMORY|OFFICE_NOTE|UNSCOPED_NOTE/);
    for (const peer of managerIds.filter(x => x !== id)) assert.ok(!sent.instructions.includes('Task-'+peer));
    if (id==='om-yap') assert.match(sent.instructions,/intent, V1, V2 and five terms/i);
    assert.deepEqual(r.data.actions.map(a=>a.agentId),id==='om-yap'?[]:['grandchild']);
    assert.equal(listing.find(x=>x.id===r.data.conversationId).managerId,id);
    const detail = (await call('/api/conversations/'+r.data.conversationId)).data;
    assert.equal(detail.conversation.managerId,id);
    assert.equal(detail.messages.length,2);
    assert.equal(detail.messages[1].result.managerId,id);
  }
  assert.equal((await post('/api/chat',bodies[0])).status,200);
  assert.equal((await post('/api/chat',{...bodies[0],managerId:'om-art'})).status,409);
  assert.equal(payloads.length,5);
  const follow = {...bodies[0],requestId:crypto.randomUUID(),message:'Next',conversationId:results[0].data.conversationId};
  assert.equal((await post('/api/chat',follow)).status,200);
  assert.deepEqual(payloads.at(-1).input.map(m=>m.role),['user','assistant','user']);
  assert.equal(payloads.at(-1).input[0].content,bodies[0].message);
});
test('manager routing respects permissions, reassignments, normal personas and user-controlled titles',async()=>{
  const w = managerOffice();
  w.members.push({id:'viewer',email:other.email,role:'Viewer',name:'Other'});
  w.officeManagers[1] = assignment('om-art',{department:''});
  w.officeManagers[2] = assignment('om-code',{department:'',company:''});
  assert.equal((await create(w)).status,200);
  const credentialId = (await cred()).data.credentialId;
  const payloads = [];
  globalThis.fetch = async(url,opts) => {payloads.push(JSON.parse(opts.body));return managerOutput()};
  const send = (options={},user=owner) => post('/api/chat',{
    credentialId,workspaceId:w.id,message:'om-yap_ This title should not route chat.',requestId:crypto.randomUUID(),...options
  },user);
  assert.equal((await send({managerId:'om-yap'},other)).status,403);
  assert.equal((await send({managerId:'other'})).status,400);
  assert.equal((await send({managerId:'om-yap',agentId:'ag1'})).status,400);
  assert.equal(payloads.length,0);
  const director = await send();
  assert.equal(director.status,200);
  assert.equal(director.data.managerId,'');
  for (const id of managerIds) assert.ok(payloads.at(-1).instructions.includes('Task-'+id));
  const persona = await send({agentId:'ag1'});
  assert.equal(persona.status,200);
  assert.match(payloads.at(-1).instructions,/Donna, Director\. Coordinate with Donna/);
  const art = await send({managerId:'om-art'});
  assert.equal(art.status,200);
  assert.match(payloads.at(-1).instructions,/OFFICE_NOTE/);
  assert.doesNotMatch(payloads.at(-1).instructions,/OTHER_|RESTRICTED_/);
  assert.equal((await send({managerId:'om-code'})).status,200);
  assert.match(payloads.at(-1).instructions,/OTHER_OFFICE/);
  assert.doesNotMatch(payloads.at(-1).instructions,/RESTRICTED_/);
  const conversationId = art.data.conversationId;
  assert.equal((await send({conversationId})).status,409);
  assert.equal((await send({conversationId,managerId:'om-ops'})).status,409);
  assert.equal((await send({conversationId:director.data.conversationId,managerId:'om-art'})).status,409);
  assert.equal((await call('/api/conversations/'+conversationId,{user:other})).status,404);
  w.officeManagers[1] = assignment('om-art',{company:'co2',department:'dep2'});
  assert.equal((await call('/api/workspaces/ws1',{method:'PUT',body:{workspace:w,revision:1}})).status,200);
  assert.equal((await send({conversationId,managerId:'om-art'})).status,409);
  assert.equal(payloads.length,4);
});
test('office manager configuration rejects unbounded, duplicate, unknown and inaccessible assignments',async()=>{
  const w = managerOffice(), valid = assignment('om-yap');
  const invalid = [null,{},[null],[valid,valid],[...w.officeManagers,valid],
    ...[{id:'om-fake'},{id:'toString'},{company:''},{department:'dep2'},{company:'absent',department:''},
      {company:'secret',department:'locked'},{company:123},{department:null},{project:[]},
      {project:'x'.repeat(101)},{task:'x'.repeat(501)},{role:'director'}].map(changes => [{...valid,...changes}])];
  for (const officeManagers of invalid) assert.equal((await create({...w,officeManagers})).status,400);
  assert.equal((await create({...w,officeManagers:[{...valid,project:'x'.repeat(100),task:'y'.repeat(500)}]})).status,200);
});
test('stale manager assignments do not block edits or silently widen access',async()=>{
  const w = managerOffice();
  assert.equal((await create(w)).status,200);
  const credentialId = (await cred()).data.credentialId;
  let calls=0;
  globalThis.fetch=async()=>{calls++;return managerOutput()};
  for (const revision of [1,2,3]) {
    if (revision===1) w.companies[0].restricted=true;
    if (revision===2) {
      w.companies[0].restricted=false;
      w.companies[0].departments=w.companies[0].departments.filter(d=>d.id!=='dep1');
      w.agents=w.agents.filter(a=>a.department!=='dep1');
      for (const d of w.companies[0].departments) if (d.parent==='dep1') d.parent='';
    }
    if (revision===3) {
      w.companies.shift();
      w.agents=w.agents.filter(a=>a.company!=='co1');
    }
    assert.equal((await call('/api/workspaces/ws1',{method:'PUT',body:{workspace:w,revision}})).status,200);
    const send=await post('/api/chat',{workspaceId:'ws1',credentialId,managerId:'om-yap',requestId:crypto.randomUUID(),message:'Check'});
    assert.equal(send.status,403);
  }
  assert.equal(calls,0);
});

const subAssignment = (n,overrides={}) => ({
  id:'sm-00000000-0000-4000-8000-'+String(n).padStart(12,'0'),
  managerId:managerIds[n % managerIds.length], name:'Specialist '+n,
  company:'co1',department:'child',project:'Special project '+n,task:'Assignment #'+n+'!',...overrides
});
test('sub-manager validation checks IDs, names, types, limits, company and department ancestry',async()=>{
  const w=managerOffice(), one=subAssignment(1);
  const tooMany=Array.from({length:101},(_,i)=>subAssignment(i));
  const cases=[null,{},[null],[one,one],tooMany,...[
    {id:'sm-abc'},{id:'om-yap'},{managerId:'unknown'},{managerId:one.id},{managerId:'constructor'},
    {name:'   '},{name:'x'.repeat(61)},{project:'p'.repeat(101)},{task:'t'.repeat(501)},
    {department:'sibling'},{department:''},{company:'',department:''},{company:'co2',department:'dep2'},
    {company:'secret',department:'locked'},{company:'missing',department:''},{scope:'override'},
    ...Object.keys(one).map(k=>({[k]:false}))
  ].map(fields=>[{...one,...fields}])];
  for(const subManagers of cases) assert.equal((await create({...w,subManagers})).status,400);
  w.subManagers=[subAssignment(1,{name:'N'.repeat(60),project:'P'.repeat(100),task:'T'.repeat(500),department:'child2'}),subAssignment(2,{department:'dep1'})];
  assert.equal((await create(w)).status,200);
  assert.deepEqual((await call('/api/bootstrap')).data.workspaces[0].subManagers,w.subManagers);
});
test('sub-managers inherit only their role and allowed subtree, retain separate history and fail closed on reassignment',async()=>{
  const w=managerOffice(), first=subAssignment(1), peer=subAssignment(6);
  w.subManagers=[first,peer,subAssignment(0)];
  w.members.push({id:'viewer',email:other.email,role:'Viewer',name:'Other'});
  assert.equal((await create(w)).status,200);
  await post('/api/memories',{workspaceId:'ws1',title:'PRIVATE_DIRECTOR_MEMORY',content:'Sensitive'});
  const credentialId=(await cred()).data.credentialId;
  const prompts=[];
  globalThis.fetch=async(url,opts)=>{prompts.push(JSON.parse(opts.body));return managerOutput()};
  const send=(managerId,conversationId=null,user=owner)=>post('/api/chat',{
    workspaceId:w.id,credentialId,managerId,conversationId,message:'Plan',requestId:crypto.randomUUID()
  },user);
  assert.equal((await send(first.id,null,other)).status,403);
  assert.equal((await send(subAssignment(97).id)).status,400);
  const result=await send(first.id);
  assert.equal(result.status,200);
  assert.deepEqual(result.data.actions.map(a=>a.agentId),['grandchild']);
  const {conversationId}=result.data;
  const prompt=prompts.at(-1).instructions;
  assert.match(prompt,/CHILD_OK/);
  assert.match(prompt,/CHILD_NOTE/);
  assert.match(prompt,/Assignment #1!/);
  assert.doesNotMatch(prompt,/Assignment #6!|Task-om-|PRIVATE_DIRECTOR_MEMORY|SIBLING_|OTHER_|RESTRICTED_|OFFICE_NOTE|"id":"ag1"/);
  assert.equal((await send(first.id,conversationId)).status,200);
  assert.equal(prompts.at(-1).input.length,3);
  for(const id of ['',peer.id,first.managerId,'om-yap']) assert.equal((await send(id,conversationId)).status,409);
  assert.equal((await call('/api/conversations/'+conversationId,{user:other})).status,404);
  const yap=await send(w.subManagers[2].id);
  assert.equal(yap.status,200);
  assert.deepEqual(yap.data.actions,[]);
  assert.match(prompts.at(-1).instructions,/intent, V1, V2 and five terms/i);
  assert.equal((await send(first.managerId)).status,200);
  assert.match(prompts.at(-1).instructions,/Assignment #6!/);
  assert.doesNotMatch(prompts.at(-1).instructions,/Assignment #0!/);
  const update=revision=>call('/api/workspaces/ws1',{method:'PUT',body:{workspace:w,revision}});
  w.officeManagers[1].department='sibling';
  assert.equal((await update(1)).status,400);
  w.officeManagers[1].department='dep1';
  first.managerId='om-code';
  assert.equal((await update(1)).status,200);
  assert.equal((await send(first.id,conversationId)).status,409);
  w.companies[0].restricted=true;
  assert.equal((await update(2)).status,200);
  assert.equal((await send(first.id)).status,403);
  w.companies[0].restricted=false;
  w.companies[0].departments.find(d=>d.id==='child').parent='sibling';
  assert.equal((await update(3)).status,200);
  assert.equal((await send(first.id)).status,403);
  w.subManagers.shift();
  assert.equal((await update(4)).status,200);
  assert.equal((await send(first.id,conversationId)).status,400);
  assert.equal((await send('',conversationId)).status,409);
  assert.equal(prompts.length,4);
});
test('105 simultaneous manager conversations preserve identities, retries, context and all history entries',{timeout:15000},async()=>{
  const w=managerOffice();
  w.subManagers=Array.from({length:100},(_,i)=>subAssignment(i));
  assert.equal((await create(w)).status,200);
  const credentialId=(await cred()).data.credentialId;
  const ids=[...managerIds,...w.subManagers.map(m=>m.id)];
  const bodies=ids.map((managerId,n)=>({
    managerId,workspaceId:w.id,credentialId,message:'Parallel '+n,requestId:'manager-parallel-'+n
  }));
  const observed=new Map(), gate=Promise.withResolvers();
  let active=0, peak=0, calls=0;
  globalThis.fetch=async(url,opts)=>{
    const {instructions,input}=JSON.parse(opts.body);
    calls++;
    observed.set(input.at(-1).content,{instructions,input});
    peak=Math.max(peak,++active);
    if(active===ids.length) gate.resolve();
    await gate.promise;
    active--;
    return managerOutput();
  };
  const sendAll=()=>Promise.all(bodies.map(body=>post('/api/chat',body)));
  const results=await sendAll();
  assert.equal(peak,105);
  assert.equal(observed.size,105);
  assert.equal(new Set(results.map(r=>r.data.conversationId)).size,105);
  const list=(await call('/api/conversations?workspace=ws1')).data.conversations;
  assert.equal(list.length,105);
  const listing=new Map(list.map(row=>[row.id,row.managerId]));
  for (const [i,r] of results.entries()) {
    assert.equal(r.status,200);
    const id=ids[i], conversation=r.data.conversationId;
    assert.ok(conversation.length<=100);
    assert.equal(r.data.managerId,id);
    assert.equal(listing.get(conversation),id);
    const p=observed.get(bodies[i].message);
    assert.equal(p.input.length,1);
    assert.doesNotMatch(p.instructions,/RESTRICTED_|OTHER_|SIBLING_/);
    if(i>=5) assert.deepEqual(p.instructions.match(/Assignment #\d+!/g),['Assignment #'+(i-5)+'!']);
    const detail=(await call('/api/conversations/'+conversation)).data;
    assert.equal(detail.conversation.managerId,id);
    assert.equal(detail.messages.length,2);
    assert.equal(detail.messages[0].content,bodies[i].message);
    assert.equal(detail.messages[1].result.managerId,id);
  }
  assert.deepEqual(await sendAll(),results);
  assert.equal(calls,105);
  assert.equal(env.DB._db.prepare('SELECT count(*) AS n FROM messages').get().n,210);
});


test('office links and department cycles fail closed while older workspaces still save',async()=>{
 const w=managerOffice();
 const createBad=async mutate=>{const x=structuredClone(w); mutate(x);assert.equal((await create(x)).status,400)};
 await createBad(x=>x.companies[1].parentCompanyId='co2');
 await createBad(x=>x.companies[1].parentCompanyId='unknown');
 await createBad(x=>{x.companies[1].parentCompanyId='co1';x.companies[0].parentCompanyId='co2'});
 await createBad(x=>x.companies[0].departments[0].parent='child');
 await createBad(x=>x.companies[0].departments[0].parent='unknown');
 await createBad(x=>x.agents[0].department='dep2');
 await createBad(x=>{x.subManagers=[subAssignment(1,{id:'om-yap'})]});
 assert.equal((await create(w)).status,200);
});
test('a company lead sees linked offices, a department lead stays in their own branch',async()=>{
 const w=managerOffice();w.companies[1].parentCompanyId='co1';
 w.officeManagers[0].department='';
 assert.equal((await create(w)).status,200);
 const credentialId=(await cred()).data.credentialId;let prompts=[];
 globalThis.fetch=async (url,o)=>{prompts.push(JSON.parse(o.body).instructions);return managerOutput()};
 for(const managerId of ['om-yap','om-art']){
 const r=await post('/api/chat',{workspaceId:'ws1',managerId,message:'test',requestId:crypto.randomUUID(),credentialId});assert.equal(r.status,200)}
 assert.match(prompts[0],/OTHER_OFFICE/);assert.doesNotMatch(prompts[1],/OTHER_OFFICE/);
 for(const p of prompts)assert.doesNotMatch(p,/RESTRICTED_ONLY/);
});
test('stress a large floor with 80 locations, 500 agents and 500 notes, plus stale edits',async()=>{
 const w=workspace();
 w.companies=Array.from({length:80},(_,i)=>({...w.companies[0],id:'o'+i,name:'Office '+i,x:(i%10)*480,y:Math.floor(i/10)*420,departments:[{id:'d'+i,name:'Engineering',parent:''}]}));
 w.agents=Array.from({length:500},(_,i)=>({...w.agents[0],id:'a'+i,company:'o'+(i%80),department:'d'+(i%80)}));
 w.notes=Array.from({length:500},(_,i)=>({id:'n'+i,title:'Review '+i,x:i,y:i,color:'#669977',todos:[],company:'o'+(i%80)}));
 assert.equal((await create(w)).status,200);
 const save=revision=>call('/api/workspaces/ws1',{method:'PUT',body:{workspace:w,revision}});
 assert.equal((await save(1)).status,200);assert.equal((await save(1)).status,409);
 w.agents.push({...w.agents[0],id:'overflow'});assert.equal((await save(2)).status,400);
});
test('office serves the local Yap tool with no external executable scripts',async()=>{
 const res=await app.fetch(new Request('https://office.example.com/yap.html'),env,{});
 assert.equal(res.status,200);
 const page=await res.text();assert.ok(page.includes('src="yap.js"'));assert.doesNotMatch(page,/src="https:/);
 const js=await app.fetch(new Request('https://office.example.com/yap.js'),env,{});assert.equal(js.status,200);
 assert.match(await js.text(),/const API_KEY = ''/);
});
