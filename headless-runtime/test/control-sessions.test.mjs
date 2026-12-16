import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { createServer } from '../server.mjs';
const require = createRequire(import.meta.url);
const { ControlSessions, captureWorkspaceVersion, captureWorkspaceRepository, projectControlSession, projectControlStatus } = require('../../desktop-shell/dist/main/controlSessions.js');
const { ControlServer } = require('../../desktop-shell/dist/main/controlServer.js');
const VERSION = {commit:'a'.repeat(40),branch:'jobs/test',skillsSha256:'b'.repeat(64),toolsSha256:'c'.repeat(64),dirty:false};
const STATE = {departments:[{id:'design',companyId:'a'},{id:'code',companyId:'a'},{id:'design-b',companyId:'b'}],employees:[{id:'designer',companyId:'a',departmentId:'design',officeId:'studio',status:'active'},{id:'coder',companyId:'a',departmentId:'code',officeId:'studio',status:'active'}],jobs:[{id:'job-a',companyId:'a',departmentId:'design',employeeId:'designer',status:'queued'},{id:'secret-b',companyId:'b',departmentId:'design-b',status:'queued',prompt:'private source must not cross boundary'}]};
function fixture(t, changes={}, options={}) {
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'donna-sessions-')); let now=1_800_000_000_000, version={...VERSION};
  const store=new ControlSessions({directory,getVersion:()=>version,expectedRepository:'occult-kranti/engineering-intelligence-atlas',now:()=>now,...options});
  const input={id:'chat-one',client:'chatgpt',companyId:'a',departmentId:'design',runtime:'local',repository:'occult-kranti/engineering-intelligence-atlas',capabilities:['read','handoff.write','jobs.enqueue','jobs.cancel'],maxTotalUsd:2,ttlMinutes:30,...changes};
  store.open(input); const token=fs.readFileSync(store.tokenFileForOwner(input.id),'utf8').trim();
  t.after(()=>fs.rmSync(directory,{recursive:true,force:true}));
  return {store,directory,token,input,setTime:n=>now=n,setVersion:v=>version=v};
}
const command=(overrides={})=>({id:'one',expectedStateHash:'d'.repeat(64),version:{...VERSION},command:{action:'enqueue_job',companyId:'a',departmentId:'design',employeeId:'designer',officeId:'studio',maxTokens:100,maxMinutes:5,maxUsd:1,goal:'Synthetic task',...overrides}});
const checkpoint=(revision=1)=>({id:'checkpoint-one',sessionId:'chat-one',expectedRevision:revision,summary:'Synthetic verification complete',completed:['fixtures only'],nextSteps:['Review next commit'],blockers:['No live provider test'],evidence:['synthetic test receipt']});
const code=(wanted)=>error=>error.code===wanted;

test('session projects no token/hash/path and survives reload',t=>{
  const f=fixture(t); const result=f.store.snapshot();
  assert.equal(result.sessions[0].state,'active');
  assert.equal(JSON.stringify(result).includes(f.token),false); assert.equal(JSON.stringify(result).includes('tokenHash'),false); assert.equal(JSON.stringify(result).includes(f.directory),false);
  const reloaded=new ControlSessions({directory:f.directory,getVersion:()=>VERSION,expectedRepository:'occult-kranti/engineering-intelligence-atlas',now:()=>1_800_000_000_001});assert.equal(reloaded.sessionForToken(f.token).id,f.input.id);
  if(process.platform!=='win32')assert.equal(fs.statSync(f.store.tokenFileForOwner(f.input.id)).mode&0o777,0o600);
});
test('read only, foreign company/department, tool grants, infrastructure and excessive budget fail closed',async t=>{
  const f=fixture(t);let calls=0;const run=async()=>{calls++;return{ok:true,stateHash:'e'.repeat(64)}};
  for(const [body,reason] of [[command({companyId:'b'}),'SESSION_SCOPE'],[command({employeeId:'coder'}),'SESSION_SCOPE'],[command({action:'destroy_instance'}),'SESSION_DENIED'],[command({allowedTools:['github.publish_changes']}),'SESSION_DENIED'],[command({maxUsd:3}),'SESSION_BUDGET'],[command({maxUsd:NaN}),'SESSION_INVALID']])await assert.rejects(f.store.execute(f.input.id,body,STATE,run),code(reason));
  assert.equal(calls,0);
  const r=fixture(t,{id:'read-only',capabilities:['read','handoff.write'],maxTotalUsd:0});await assert.rejects(r.store.execute(r.input.id,command(),STATE,run),code('SESSION_DENIED'));
});
test('uncertain submission reserves budget and only identical receipt retries',async t=>{
  const f=fixture(t);const body=command();let calls=0;
  await assert.rejects(f.store.execute(f.input.id,body,STATE,async()=>{calls++;throw new Error('lost response')}),code('SESSION_UNCERTAIN'));
  assert.equal(f.store.snapshot().sessions[0].reservedUsd,1);
  await assert.rejects(f.store.execute(f.input.id,{...body,command:{...body.command,goal:'different'}},STATE,async()=>({ok:true,stateHash:'e'.repeat(64)})),code('SESSION_CONFLICT'));
  const result=await f.store.execute(f.input.id,body,STATE,async actual=>{calls++;assert.match(actual.id,/^cs_[a-f0-9]{48}$/);return{ok:true,stateHash:'e'.repeat(64),replayed:true}});
  assert.equal(result.replayed,true);assert.equal(result.session.reservedUsd,1);
  const replay=await f.store.execute(f.input.id,body,STATE,async()=>{calls++;return{ok:true,stateHash:'e'.repeat(64)}});assert.equal(replay.replayed,true);assert.equal(calls,2);
});
test('a job cannot consume more than the cumulative session reservation',async t=>{
  const f=fixture(t);for(const id of ['a','b'])await f.store.execute(f.input.id,{...command(),id},STATE,async()=>({ok:true,stateHash:'e'.repeat(64)}));
  await assert.rejects(f.store.execute(f.input.id,{...command(),id:'c'},STATE,async()=>({ok:true,stateHash:'e'.repeat(64)})),code('SESSION_BUDGET'));
  assert.equal(f.store.snapshot().sessions[0].reservedUsd,2);
});
test('code, skills, tools and uncommitted drift stop dispatch',async t=>{
  const f=fixture(t);for(const drift of [{commit:'f'.repeat(40)},{skillsSha256:'f'.repeat(64)},{toolsSha256:'f'.repeat(64)},{dirty:true}]){f.setVersion({...VERSION,...drift});await assert.rejects(f.store.execute(f.input.id,command(),STATE,async()=>({ok:true,stateHash:'e'.repeat(64)})),code('VERSION_CONFLICT'));}
});
test('expiry, revocation and handoff-required closure are enforced',t=>{
  const f=fixture(t);assert.throws(()=>f.store.revoke(f.input.id,1,true),code('HANDOFF_REQUIRED'));
  f.store.checkpoint(checkpoint());f.store.revoke(f.input.id,2,true);assert.equal(f.store.sessionForToken(f.token),null);
  const e=fixture(t);e.setTime(1_800_000_000_000+30*60000);assert.equal(e.store.sessionForToken(e.token),null);assert.equal(e.store.snapshot().sessions[0].state,'expired');
  const r=fixture(t);r.store.revoke(r.input.id,1);assert.equal(r.store.sessionForToken(r.token),null);
});
test('handoffs reject stale revisions, wrong scope, oversized input and reuse with different content',t=>{
  const f=fixture(t);f.store.checkpoint(checkpoint(),f.input.id);
  assert.equal(f.store.checkpoint(checkpoint(),f.input.id).replayed,true);
  assert.throws(()=>f.store.checkpoint({...checkpoint(),summary:'changed'},f.input.id),code('SESSION_CONFLICT'));
  assert.throws(()=>f.store.checkpoint({...checkpoint(),id:'second'},f.input.id),code('SESSION_CONFLICT'));
  assert.throws(()=>f.store.checkpoint(checkpoint(),'foreign'),code('SESSION_INVALID'));
  assert.throws(()=>f.store.checkpoint({...checkpoint(2),id:'large',summary:'x'.repeat(4001)},f.input.id),code('SESSION_INVALID'));
});
test('secret-shaped handoff fields are redacted before persistence',t=>{
  const f=fixture(t);const synthetic='ghp_'+'x'.repeat(40);f.store.checkpoint({...checkpoint(),summary:synthetic});assert.equal(fs.readFileSync(path.join(f.directory,'sessions.json'),'utf8').includes(synthetic),false);
});
test('ledger tampering, links, oversized files and stale lock never reset saved history',t=>{
  for(const kind of ['truncated','oversized','symlink','hardlink']){
    const f=fixture(t),file=path.join(f.directory,'sessions.json'),original=fs.readFileSync(file);fs.unlinkSync(file);
    if(kind==='truncated')fs.writeFileSync(file,'{"schemaVersion":1',{mode:0o600});
    if(kind==='oversized')fs.writeFileSync(file,Buffer.alloc(4*1024*1024+1),{mode:0o600});
    if(kind==='symlink'||kind==='hardlink'){const other=path.join(f.directory,'original.json');fs.writeFileSync(other,original,{mode:0o600});if(kind==='symlink')fs.symlinkSync(other,file);else fs.linkSync(other,file);}
    assert.throws(()=>f.store.snapshot(),code('SESSION_STORAGE'));
  }
  const f=fixture(t);fs.writeFileSync(path.join(f.directory,'.write-lock'),'',{mode:0o600});assert.throws(()=>f.store.checkpoint(checkpoint()),code('SESSION_BUSY'));
});
test('concurrent dispatch is serialized and lock releases after completion',async t=>{
  const f=fixture(t);let release;const wait=new Promise(resolve=>release=resolve);const first=f.store.execute(f.input.id,command(),STATE,async()=>{await wait;return{ok:true,stateHash:'e'.repeat(64)}});
  await assert.rejects(f.store.execute(f.input.id,{...command(),id:'second'},STATE,async()=>({ok:true,stateHash:'e'.repeat(64)})),code('SESSION_BUSY'));release();await first;
  assert.equal(fs.existsSync(path.join(f.directory,'.write-lock')),false);
});
test('local chat HTTP restricts token, host, origin, department metadata and owner routes',async t=>{
  const f=fixture(t);const server=new ControlServer({sessions:f.store,snapshot:async()=>({snapshot:STATE,stateHash:'d'.repeat(64)}),command:async()=>({ok:true,stateHash:'e'.repeat(64)})});const origin=await server.start();t.after(()=>server.close());
  const request=(route,extra={})=>fetch(origin+route,{headers:{authorization:'Bearer '+f.token,...extra}});
  const status=await request('/v1/control');assert.equal(status.status,200);const body=await status.json();assert.equal(body.jobs.length,1);assert.equal(JSON.stringify(body).includes('private source'),false);assert.equal(body.employees.length,1);
  assert.equal((await request('/v1/office')).status,403,'owner route denied');
  assert.equal((await request('/v1/control',{origin:'https://foreign.invalid'})).status,403,'browser origin denied');
  // Fetch normalizes the Host header. A raw local HTTP client verifies the actual wrong-host request.
  const wrongHost=await new Promise((resolve,reject)=>{const req=http.get(origin+'/v1/control',{headers:{host:'evil.invalid',authorization:'Bearer '+f.token}},res=>{res.resume();res.once('end',()=>resolve(res.statusCode))});req.once('error',reject)});
  assert.equal(wrongHost,403,'wrong host denied');assert.equal((await fetch(origin+'/v1/control')).status,401,'credential required');
  const large=await fetch(origin+'/v1/control/command',{method:'POST',headers:{authorization:'Bearer '+f.token,'content-type':'application/json'},body:' '.repeat(65537)});assert.equal(large.status,413);
  await Promise.all([server.close(),server.close()]);
});
test('headless owner token remains distinct from a scoped session token',async t=>{
  const f=fixture(t);const owner='owner_credential_'+'x'.repeat(40);const runtime={controlSessions:f.store,snapshot:async()=>({ok:true,snapshot:STATE,stateHash:'d'.repeat(64)}),status:async()=>({ok:true,execution:'headless'}),command:async()=>({ok:true,stateHash:'e'.repeat(64)})};const server=createServer({runtime,token:owner});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections()}));const origin='http://127.0.0.1:'+server.address().port;
  assert.equal((await fetch(origin+'/v1/status',{headers:{authorization:'Bearer '+f.token}})).status,403);
  assert.equal((await fetch(origin+'/v1/status',{headers:{authorization:'Bearer '+owner}})).status,200);
  const response=await fetch(origin+'/v1/control',{headers:{authorization:'Bearer '+f.token}});assert.equal(response.status,200);assert.equal((await response.json()).session.id,f.input.id);
});

const confirmed = (extra={}) => ({ok:true,stateHash:'e'.repeat(64),...extra});
const tick = () => new Promise(resolve=>setImmediate(resolve));

test('a missing checkout cannot hide saved grants or prevent owner revocation and final handoff',t=>{
  const f=fixture(t);f.setVersion(null);
  const snapshot=f.store.snapshot();assert.equal(snapshot.version,null);assert.equal(snapshot.versionError.code,'VERSION_UNAVAILABLE');assert.equal(snapshot.sessions.length,1);
  f.store.revoke(f.input.id,1);assert.equal(f.store.sessionForToken(f.token),null);
  assert.throws(()=>f.store.checkpoint(checkpoint(2),f.input.id),code('SESSION_DENIED'));
  const saved=f.store.checkpoint(checkpoint(2));assert.equal(saved.session.state,'revoked');
  const closed=f.store.revoke(f.input.id,saved.session.revision,true);assert.equal(closed.session.state,'closed');
  assert.throws(()=>f.store.checkpoint({...checkpoint(closed.session.revision),id:'after-close'}),code('SESSION_DENIED'));
});

test('the owner can document expiry without restoring scoped access',t=>{
  const f=fixture(t);f.setTime(1_800_000_000_000+31*60000);
  assert.throws(()=>f.store.checkpoint(checkpoint(),f.input.id),code('SESSION_DENIED'));
  assert.equal(f.store.checkpoint(checkpoint()).session.state,'expired');
  assert.equal(f.store.sessionForToken(f.token),null);
  assert.equal(f.store.revoke(f.input.id,2,true).session.state,'closed');
});

test('invalid expiry, state, budgets, capabilities and duplicate identities preserve and reject the ledger',t=>{
  const f=fixture(t),file=path.join(f.directory,'sessions.json'),original=JSON.parse(fs.readFileSync(file,'utf8'));
  const mutations=[
    ['null expiry',l=>{l.sessions[0].expiresAt=null}],
    ['invalid date',l=>{l.sessions[0].expiresAt='not-a-date'}],
    ['expiry differs from granted TTL',l=>{l.sessions[0].expiresAt=new Date(Date.parse(l.sessions[0].expiresAt)+60000).toISOString()}],
    ['invalid creation',l=>{l.sessions[0].createdAt=''}],
    ['last use predates creation',l=>{l.sessions[0].lastUsedAt='2020-01-01T00:00:00.000Z'}],
    ['invented state',l=>{l.sessions[0].state='enabled'}],
    ['unsealed closed session',l=>{l.sessions[0].state='closed'}],
    ['unaccounted reservation',l=>{l.sessions[0].reservedUsd=1}],
    ['negative grant',l=>{l.sessions[0].maxTotalUsd=-1}],
    ['oversized grant',l=>{l.sessions[0].maxTotalUsd=10001}],
    ['nonfinite grant encoded as null',l=>{l.sessions[0].maxTotalUsd=null}],
    ['extra authority field',l=>{l.sessions[0].authority='owner'}],
    ['missing read capability',l=>{l.sessions[0].capabilities=['jobs.enqueue']}],
    ['duplicate capability',l=>{l.sessions[0].capabilities.push('read')}],
    ['unsupported capability',l=>{l.sessions[0].capabilities.push('infrastructure.destroy')}],
    ['unknown client',l=>{l.sessions[0].client='owner'}],
    ['unknown runtime',l=>{l.sessions[0].runtime='shell'}],
    ['fractional revision',l=>{l.sessions[0].revision=1.5}],
    ['zero revision',l=>{l.sessions[0].revision=0}],
    ['invalid commit width',l=>{l.sessions[0].version.commit='a'.repeat(41)}],
    ['extra version field',l=>{l.sessions[0].version.allowDirty=true}],
    ['duplicate session id',l=>{l.sessions.push({...l.sessions[0],tokenHash:'f'.repeat(64)})}],
    ['duplicate credential hash',l=>{l.sessions.push({...l.sessions[0],id:'duplicate-token'})}],
  ];
  for(const [label,mutate] of mutations){const ledger=structuredClone(original);mutate(ledger);const bytes=JSON.stringify(ledger)+'\n';fs.writeFileSync(file,bytes);assert.throws(()=>f.store.snapshot(),code('SESSION_STORAGE'),label);assert.equal(fs.readFileSync(file,'utf8'),bytes,label+' evidence remains untouched');}
});

test('receipt corruption cannot lower reserved budgets, erase outcome evidence or revive an old revision',async t=>{
  const f=fixture(t);await f.store.execute(f.input.id,command(),STATE,async()=>confirmed({jobId:'job-created'}));
  const file=path.join(f.directory,'sessions.json'),original=JSON.parse(fs.readFileSync(file,'utf8'));
  const mutations=[
    ['lower total reservation',l=>{l.sessions[0].reservedUsd=0}],
    ['lower receipt reservation',l=>{l.sessions[0].receipts.one.reservedUsd=0}],
    ['reservation exceeds grant',l=>{l.sessions[0].maxTotalUsd=0.5}],
    ['unknown receipt state',l=>{l.sessions[0].receipts.one.state='done'}],
    ['invalid fingerprint',l=>{l.sessions[0].receipts.one.fingerprint='short'}],
    ['missing result hash',l=>{delete l.sessions[0].receipts.one.stateHash}],
    ['forged unsafe job id',l=>{l.sessions[0].receipts.one.jobId='../foreign'}],
    ['extra receipt authority',l=>{l.sessions[0].receipts.one.approved=true}],
    ['invalid receipt identity',l=>{l.sessions[0].receipts['../outside']=l.sessions[0].receipts.one;delete l.sessions[0].receipts.one}],
    ['rewound revision',l=>{l.sessions[0].revision=1}],
  ];
  for(const [label,mutate] of mutations){const ledger=structuredClone(original);mutate(ledger);const bytes=JSON.stringify(ledger)+'\n';fs.writeFileSync(file,bytes);assert.throws(()=>f.store.sessionForToken(f.token),code('SESSION_STORAGE'),label);assert.equal(fs.readFileSync(file,'utf8'),bytes);}
});

test('handoff hashes and record identity are verified before any projection',t=>{
  const f=fixture(t);f.store.checkpoint(checkpoint());
  const file=path.join(f.directory,'sessions.json'),original=JSON.parse(fs.readFileSync(file,'utf8'));
  for(const mutate of [
    l=>{l.sessions[0].checkpoints[0].summary='silently altered'},
    l=>{l.sessions[0].checkpoints[0].sessionId='foreign'},
    l=>{l.sessions[0].checkpointHashes['checkpoint-one']='f'.repeat(64)},
    l=>{l.sessions[0].checkpointHashes.unlisted='e'.repeat(64)},
    l=>{l.sessions[0].checkpoints.push(l.sessions[0].checkpoints[0])},
  ]){const ledger=structuredClone(original);mutate(ledger);fs.writeFileSync(file,JSON.stringify(ledger)+'\n');assert.throws(()=>f.store.snapshot(),code('SESSION_STORAGE'));}
});

test('missing and malformed-UTF8 ledgers never become a fresh empty session history',t=>{
  const f=fixture(t),file=path.join(f.directory,'sessions.json'),original=fs.readFileSync(file);
  fs.unlinkSync(file);assert.throws(()=>f.store.snapshot(),code('SESSION_STORAGE'));
  assert.throws(()=>f.store.open({...f.input,id:'replacement'}),code('SESSION_STORAGE'));assert.equal(fs.existsSync(file),false);
  fs.writeFileSync(file,Buffer.concat([original.subarray(0,2),Buffer.from([0xff]),original.subarray(2)]),{mode:0o600});
  assert.throws(()=>f.store.snapshot(),code('SESSION_STORAGE'));
});

test('prototype property names are safe record ids and cannot create phantom replays',async t=>{
  const f=fixture(t);let calls=0;
  const body={...command(),id:'constructor'};
  const first=await f.store.execute(f.input.id,body,STATE,async()=>{calls++;return confirmed()});assert.equal(first.replayed,false);
  assert.equal((await f.store.execute(f.input.id,body,STATE,async()=>{calls++;return confirmed()})).replayed,true);assert.equal(calls,1);
  const saved=f.store.checkpoint({...checkpoint(first.session.revision),id:'toString'});assert.equal(saved.session.checkpoints[0].id,'toString');
  assert.equal(f.store.checkpoint({...checkpoint(first.session.revision),id:'toString'}).replayed,true);
  assert.equal(Object.hasOwn(Object.prototype,'fingerprint'),false);
});

test('unlabelled and embedded session tokens are removed from every handoff field',t=>{
  const f=fixture(t);f.store.open({...f.input,id:'other-session'});const other=fs.readFileSync(f.store.tokenFileForOwner('other-session'),'utf8').trim();
  const result=f.store.checkpoint({...checkpoint(),summary:'prefix'+f.token+'suffix',completed:[other],nextSteps:[JSON.stringify({value:f.token})],blockers:[f.token],evidence:[other]});
  const saved=fs.readFileSync(path.join(f.directory,'sessions.json'),'utf8');
  for(const token of [f.token,other]){assert.equal(saved.includes(token),false);assert.equal(JSON.stringify(result).includes(token),false);}
  assert.match(result.session.checkpoints[0].summary,/credential omitted/);
});

test('empty handoff summaries and job requests containing session credentials are refused',async t=>{
  const f=fixture(t);assert.throws(()=>f.store.checkpoint({...checkpoint(),summary:' \n\t '}),code('SESSION_INVALID'));
  let calls=0;await assert.rejects(f.store.execute(f.input.id,command({goal:'Please remember '+f.token}),STATE,async()=>{calls++;return confirmed()}),code('SESSION_INVALID'));
  assert.equal(calls,0);assert.equal(f.store.snapshot().sessions[0].reservedUsd,0);
});

test('department grants reject broader knowledge/service fields and foreign dependencies',async t=>{
  const f=fixture(t),state=structuredClone(STATE);state.jobs.push({id:'coding-job',companyId:'a',departmentId:'code',status:'completed'});
  for(const [extra,wanted] of [[{serviceContractId:'shared-service'},'SESSION_DENIED'],[{knowledgeTransferIds:['foreign-note']},'SESSION_DENIED'],[{dependencies:['coding-job']},'SESSION_SCOPE'],[{dependencies:['secret-b']},'SESSION_SCOPE'],[{dependencies:['missing']},'SESSION_SCOPE'],[{allowedTools:null},'SESSION_DENIED'],[{authorized:'true'},'SESSION_DENIED'],[{officeId:'different-office'},'SESSION_SCOPE']]){
    await assert.rejects(f.store.execute(f.input.id,command(extra),state,async()=>assert.fail('out-of-scope command was dispatched')),code(wanted));
  }
  const allowed=await f.store.execute(f.input.id,command({dependencies:['job-a']}),state,async()=>confirmed());assert.equal(allowed.ok,true);
});

test('native receipts link jobs to a session and replace caller-selected idempotency keys',async t=>{
  const f=fixture(t);f.store.open({...f.input,id:'chat-two'});
  const received=[];
  for(const [id,jobId] of [['chat-one','job-created-one'],['chat-two','job-created-two']]){
    const result=await f.store.execute(id,command({idempotencyKey:'caller-shared-key'}),STATE,async actual=>{received.push(actual);return confirmed({jobId})});
    assert.equal(result.session.commands[0].jobId,jobId);assert.equal(result.session.commands[0].nativeCommandId,received.at(-1).id);
    assert.equal(received.at(-1).command.idempotencyKey,received.at(-1).id);assert.equal(received.at(-1).command.authorized,false);assert.deepEqual(received.at(-1).command.allowedTools,[]);
  }
  assert.notEqual(received[0].id,received[1].id);assert.notEqual(received[0].id,'caller-shared-key');
});

test('retry identity ignores JSON property order while preserving semantic mismatches',async t=>{
  const f=fixture(t),body=command();let calls=0;
  await assert.rejects(f.store.execute(f.input.id,body,STATE,async()=>{calls++;throw new Error('lost response')}),code('SESSION_UNCERTAIN'));
  const reverse=obj=>Object.fromEntries(Object.entries(obj).reverse());
  const reordered=reverse({...body,version:reverse(body.version),command:reverse(body.command)});
  assert.equal((await f.store.execute(f.input.id,reordered,STATE,async()=>{calls++;return confirmed()})).ok,true);
  assert.equal((await f.store.execute(f.input.id,body,STATE,async()=>{calls++;return confirmed()})).replayed,true);assert.equal(calls,2);
});

test('micro-dollar accounting accepts exact six-place amounts and does not round away excess spend',async t=>{
  const f=fixture(t,{maxTotalUsd:2.000002});
  for(const id of ['one','two'])await f.store.execute(f.input.id,{...command({maxUsd:1.000001}),id},STATE,async()=>confirmed());
  assert.equal(f.store.snapshot().sessions[0].reservedUsd,2.000002);
  await assert.rejects(f.store.execute(f.input.id,{...command({maxUsd:0.000001}),id:'excess'},STATE,async()=>confirmed()),code('SESSION_BUDGET'));
  await assert.rejects(f.store.execute(f.input.id,{...command({maxUsd:0.0000001}),id:'fraction'},STATE,async()=>confirmed()),code('SESSION_INVALID'));
});

test('expiry during version verification stops dispatch before reserving a new job',async t=>{
  let f;f=fixture(t,{}, {getVersion:()=>{if(f)f.setTime(1_800_000_000_000+30*60000);return VERSION}});let calls=0;
  await assert.rejects(f.store.execute(f.input.id,command(),STATE,async()=>{calls++;return confirmed()}),code('SESSION_DENIED'));
  assert.equal(calls,0);assert.equal(f.store.snapshot().sessions[0].reservedUsd,0);
});

test('an unverified native success stays uncertain with its reservation intact',async t=>{
  const f=fixture(t);await assert.rejects(f.store.execute(f.input.id,command(),STATE,async()=>({ok:true})),code('SESSION_UNCERTAIN'));
  const session=f.store.snapshot().sessions[0];assert.equal(session.commands[0].state,'uncertain');assert.equal(session.reservedUsd,1);
});

test('stalled delivery reuses pending work, releases the journal lock and cannot undo a later revocation',async t=>{
  const f=fixture(t,{}, {dispatchTimeoutMs:10});let finish,calls=0;const pending=new Promise(resolve=>finish=resolve),run=()=>{calls++;return pending};
  for(let i=0;i<2;i++)await assert.rejects(f.store.execute(f.input.id,command(),STATE,run),code('SESSION_UNCERTAIN'));
  assert.equal(calls,1);assert.equal(fs.existsSync(path.join(f.directory,'.write-lock')),false);
  const before=f.store.snapshot().sessions[0];f.store.revoke(f.input.id,before.revision);finish(confirmed({jobId:'late-job'}));await tick();
  const after=f.store.snapshot().sessions[0];assert.equal(after.state,'revoked');assert.equal(after.commands[0].state,'uncertain');assert.equal(after.reservedUsd,1);assert.equal(f.store.sessionForToken(f.token),null);
});

test('native dispatch timeouts retain an eight-operation bound until underlying work settles',async t=>{
  const f=fixture(t,{maxTotalUsd:10},{dispatchTimeoutMs:5}),finishes=[];let calls=0;
  const run=()=>{calls++;return new Promise(resolve=>finishes.push(resolve))};
  for(let i=0;i<8;i++)await assert.rejects(f.store.execute(f.input.id,{...command(),id:'stalled-'+i},STATE,run),code('SESSION_UNCERTAIN'));
  await assert.rejects(f.store.execute(f.input.id,{...command(),id:'ninth'},STATE,run),code('SESSION_BUSY'));assert.equal(calls,8);assert.equal(f.store.snapshot().sessions[0].reservedUsd,8);
  finishes[0](confirmed());await tick();
  const recovered=await f.store.execute(f.input.id,{...command(),id:'recovered'},STATE,async()=>confirmed());assert.equal(recovered.session.reservedUsd,9);
  for(const finish of finishes)finish(confirmed());await tick();
});

test('HTTP snapshot timeouts preserve adapter capacity until actual settlement and close without waiting for it',async t=>{
  const f=fixture(t),finishes=[];let calls=0,stall=true;
  const server=new ControlServer({sessions:f.store,operationTimeoutMs:5,snapshot:()=>{calls++;return stall?new Promise(resolve=>finishes.push(resolve)):Promise.resolve({snapshot:STATE,stateHash:'d'.repeat(64)})},command:async()=>confirmed()});
  const origin=await server.start();t.after(()=>server.close());
  const request=()=>fetch(origin+'/v1/control',{headers:{authorization:'Bearer '+f.token}});
  for(let i=0;i<8;i++){const response=await request();assert.equal(response.status,503);assert.equal((await response.json()).code,'SESSION_TIMEOUT');}
  const full=await request();assert.equal(full.status,429);assert.equal((await full.json()).code,'SESSION_BUSY');assert.equal(calls,8);
  stall=false;finishes[0]({snapshot:STATE,stateHash:'d'.repeat(64)});await tick();
  const recovered=await request();assert.equal(recovered.status,200);await recovered.json();assert.equal(calls,9);
  let timeout;try{await Promise.race([server.close(),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(new Error('close waited for a stalled adapter')),1000)})]);}finally{clearTimeout(timeout)}
  for(const finish of finishes)finish({snapshot:STATE,stateHash:'d'.repeat(64)});await tick();
});

test('a slow metadata request cannot disclose a department after its token is revoked',async t=>{
  const f=fixture(t);let finish,start;const begun=new Promise(resolve=>start=resolve),pending=new Promise(resolve=>finish=resolve);
  const server=new ControlServer({sessions:f.store,snapshot:()=>{start();return pending},command:async()=>confirmed()});const origin=await server.start();t.after(()=>server.close());
  const request=fetch(origin+'/v1/control',{headers:{authorization:'Bearer '+f.token}});await begun;f.store.revoke(f.input.id,1);
  finish({snapshot:STATE,stateHash:'d'.repeat(64)});const response=await request;assert.equal(response.status,401);assert.equal((await response.json()).code,'UNAUTHORIZED');
});

function gitFixture(t,format='sha1') {
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'donna-version-')),repository=path.join(directory,'repo'),template=path.join(directory,'empty-template');fs.mkdirSync(repository);fs.mkdirSync(template);
  const environment=Object.fromEntries(Object.entries(process.env).filter(([key])=>!key.startsWith('GIT_')));
  Object.assign(environment,{GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:process.platform==='win32'?'NUL':'/dev/null',GIT_TERMINAL_PROMPT:'0'});
  const git=(...args)=>execFileSync('git',['--no-optional-locks','-c','core.hooksPath='+template,'-c','user.name=Donna synthetic test','-c','user.email=fixture@example.invalid','-c','commit.gpgsign=false','-C',repository,...args],{env:environment,encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:5000});
  git('init','--object-format='+format,'--template='+template);
  for(const [file,contents] of Object.entries({'skills/example/SKILL.md':'# Synthetic skill\n','tools/check.mjs':'export const verified = true;\n','regular.txt':'original\n','filtered.dat':'original bytes\n','.gitattributes':'filtered.dat filter=audit\n','.gitignore':'ignored/\n'})){
    const destination=path.join(repository,file);fs.mkdirSync(path.dirname(destination),{recursive:true});fs.writeFileSync(destination,contents);
  }
  git('add','--all');git('commit','-m','Synthetic fixture');t.after(()=>fs.rmSync(directory,{recursive:true,force:true}));
  return {directory,repository,git,environment};
}

test('version capture compares HEAD, index and raw working bytes and includes untracked changes',t=>{
  const f=gitFixture(t),initial=captureWorkspaceVersion(f.repository);assert.equal(initial.dirty,false);
  fs.writeFileSync(path.join(f.repository,'regular.txt'),'modified\n');assert.equal(captureWorkspaceVersion(f.repository).dirty,true);
  f.git('add','regular.txt');assert.equal(captureWorkspaceVersion(f.repository).dirty,true,'staged content matching the working file is still different from HEAD');
  f.git('commit','-m','Reviewed edit');const committed=captureWorkspaceVersion(f.repository);assert.equal(committed.dirty,false);assert.notEqual(committed.commit,initial.commit);
  fs.writeFileSync(path.join(f.repository,'new-job.mjs'),'export const work = 1;\n');assert.equal(captureWorkspaceVersion(f.repository).dirty,true);
  fs.unlinkSync(path.join(f.repository,'new-job.mjs'));fs.mkdirSync(path.join(f.repository,'ignored'));fs.writeFileSync(path.join(f.repository,'ignored','cache'),'synthetic cache');assert.equal(captureWorkspaceVersion(f.repository).dirty,false,'ignored runtime artifacts are outside source attestation');
});

test('version capture does not trust assume-unchanged flags or missing tracked files',t=>{
  const f=gitFixture(t);f.git('update-index','--assume-unchanged','regular.txt');fs.writeFileSync(path.join(f.repository,'regular.txt'),'hidden change\n');assert.equal(captureWorkspaceVersion(f.repository).dirty,true);
  fs.unlinkSync(path.join(f.repository,'tools','check.mjs'));assert.equal(captureWorkspaceVersion(f.repository).dirty,true);
});

test('version capture verifies SHA-256 Git repositories without applying content filters',t=>{
  const f=gitFixture(t,'sha256'),version=captureWorkspaceVersion(f.repository);assert.equal(version.commit.length,64);assert.equal(version.dirty,false);
  fs.appendFileSync(path.join(f.repository,'skills/example/SKILL.md'),'changed');const changed=captureWorkspaceVersion(f.repository);assert.equal(changed.dirty,true);assert.notEqual(changed.skillsSha256,version.skillsSha256);
});

test('repository fsmonitor and clean filters are never invoked by version capture',t=>{
  if(process.platform==='win32'){t.skip('POSIX executable fixture; source capture remains covered on Windows');return}
  const f=gitFixture(t),monitor=path.join(f.directory,'monitor-called'),filter=path.join(f.directory,'filter-called');
  const writeHook=(name,marker,echo)=>{const file=path.join(f.directory,name);fs.writeFileSync(file,"#!/usr/bin/env node\nconst fs=require('node:fs');fs.writeFileSync("+JSON.stringify(marker)+",'called');"+(echo?"process.stdout.write(fs.readFileSync(0));":"")+'\n',{mode:0o755});return file};
  const monitorHook=writeHook('monitor.cjs',monitor,false),filterHook=writeHook('filter.cjs',filter,true);
  f.git('config','core.fsmonitor',monitorHook);f.git('config','filter.audit.clean',filterHook);f.git('config','filter.audit.required','true');
  const result=captureWorkspaceVersion(f.repository);assert.equal(result.dirty,false);assert.equal(fs.existsSync(monitor),false);assert.equal(fs.existsSync(filter),false);
  // Harmless synthetic positive controls prove both marker hooks are observable.
  f.git('status','--porcelain');assert.equal(fs.existsSync(monitor),true);
  f.git('hash-object','--path=filtered.dat','filtered.dat');assert.equal(fs.existsSync(filter),true);
});

test('version capture rejects tracked links, file aliases and oversized source files before reading them',t=>{
  for(const kind of ['symlink','hardlink','oversized']){
    const f=gitFixture(t),file=path.join(f.repository,'regular.txt');
    if(kind==='oversized')fs.truncateSync(file,512*1024*1024+1);
    else {const outside=path.join(f.directory,'original');fs.writeFileSync(outside,'original\n');fs.unlinkSync(file);if(kind==='symlink')fs.symlinkSync(outside,file);else fs.linkSync(outside,file);}
    assert.throws(()=>captureWorkspaceVersion(f.repository),code('VERSION_UNAVAILABLE'),kind);
  }
});

test('version capture rejects a checkout that changes while a tracked file is being hashed',t=>{
  const f=gitFixture(t),file=path.join(f.repository,'regular.txt'),inode=fs.statSync(file).ino,read=fs.readSync;let changed=false;
  t.mock.method(fs,'readSync',function(fd,...args){const length=read.call(this,fd,...args);if(!changed&&fs.fstatSync(fd).ino===inode){changed=true;fs.writeFileSync(file,'changing\n')}return length});
  assert.throws(()=>captureWorkspaceVersion(f.repository),code('VERSION_UNAVAILABLE'));assert.equal(changed,true);
});

test('ambiguous JSON keys and forged receipt counts cannot be accepted as journal evidence',async t=>{
  const f=fixture(t),file=path.join(f.directory,'sessions.json'),original=fs.readFileSync(file,'utf8');
  fs.writeFileSync(file,original.replace('"state":"active"','"state":"revoked","state":"active"'));assert.throws(()=>f.store.sessionForToken(f.token),code('SESSION_STORAGE'));
  fs.writeFileSync(file,original);await f.store.execute(f.input.id,command(),STATE,async()=>confirmed());
  const ledger=JSON.parse(fs.readFileSync(file,'utf8'));ledger.sessions[0].receiptCount=0;fs.writeFileSync(file,JSON.stringify(ledger)+'\n');assert.throws(()=>f.store.snapshot(),code('SESSION_STORAGE'));
});

test('a closed session cannot be moved back to revoked and opened for new handoffs',t=>{
  const f=fixture(t);f.store.checkpoint(checkpoint());const closed=f.store.revoke(f.input.id,2,true);
  for(const close of [false,true])assert.throws(()=>f.store.revoke(f.input.id,closed.session.revision,close),code('SESSION_DENIED'));
  assert.equal(f.store.snapshot().sessions[0].state,'closed');
});

test('session ids cannot resolve to Windows device files on a different host',t=>{
  const f=fixture(t);for(const id of ['CON','nul','Aux.session','COM1','Lpt9'])assert.throws(()=>f.store.open({...f.input,id}),code('SESSION_INVALID'));
});

test('production grants require the actual origin account and cannot override it with a test option',async t=>{
  const f=gitFixture(t);f.git('remote','add','origin','https://github.com/occult-kranti/engineering-intelligence-atlas.git');
  const input=fixture(t).input,directory=path.join(f.directory,'sessions');
  assert.throws(()=>new ControlSessions({directory,repoRoot:f.repository,expectedRepository:input.repository,getVersion:()=>VERSION}),code('SESSION_INVALID'));
  assert.throws(()=>new ControlSessions({directory,getVersion:()=>VERSION}),code('SESSION_INVALID'));
  const store=new ControlSessions({directory,repoRoot:f.repository});
  assert.throws(()=>store.open({...input,repository:'wrong-account/engineering-intelligence-atlas'}),code('SESSION_REPOSITORY'));assert.deepEqual(fs.readdirSync(directory),[]);
  const opened=store.open(input);assert.equal(opened.session.repository,input.repository);
  f.git('remote','set-url','origin','https://github.com/wrong-account/engineering-intelligence-atlas.git');
  await assert.rejects(store.execute(input.id,{...command(),version:opened.session.version},STATE,async()=>assert.fail('wrong-account dispatch')),code('SESSION_REPOSITORY'));
  f.git('remote','remove','origin');assert.equal(store.snapshot().sessions[0].id,input.id);store.revoke(input.id,1);store.checkpoint(checkpoint(2));assert.equal(store.revoke(input.id,3,true).session.state,'closed');
});

test('repository identity validates all effective fetch/push targets and exposes no URL credentials',t=>{
  const f=gitFixture(t);f.git('remote','add','origin','https://github.com/occult-kranti/engineering-intelligence-atlas.git');
  for(const url of ['https://github.com/occult-kranti/engineering-intelligence-atlas.git','git@github.com:occult-kranti/engineering-intelligence-atlas.git','ssh://git@github.com/occult-kranti/engineering-intelligence-atlas.git']){
    f.git('remote','set-url','origin',url);assert.equal(captureWorkspaceRepository(f.repository),'occult-kranti/engineering-intelligence-atlas');
  }
  f.git('remote','set-url','origin','https://github.com/occult-kranti/engineering-intelligence-atlas.git');
  f.git('remote','set-url','--push','origin','https://github.com/other-account/engineering-intelligence-atlas.git');assert.throws(()=>captureWorkspaceRepository(f.repository),code('SESSION_REPOSITORY'));
  f.git('config','--unset-all','remote.origin.pushurl');
  f.git('config','url.git@github.com:other-account/.pushInsteadOf','https://github.com/occult-kranti/');assert.throws(()=>captureWorkspaceRepository(f.repository),code('SESSION_REPOSITORY'));
  f.git('config','--unset-all','url.git@github.com:other-account/.pushInsteadOf');
  f.git('config','--add','remote.origin.url','https://github.com/other-account/alternate.git');assert.throws(()=>captureWorkspaceRepository(f.repository),code('SESSION_REPOSITORY'));
  f.git('config','--unset-all','remote.origin.url');
  const secret='synthetic-private-credential';
  f.git('config','remote.origin.url','https://'+secret+'@github.com/occult-kranti/engineering-intelligence-atlas.git');
  assert.throws(()=>captureWorkspaceRepository(f.repository),error=>error.code==='SESSION_REPOSITORY'&&!String(error).includes(secret));
});

test('large scoped status keeps a full latest handoff, explicit omissions and older receipt lookup within the MCP envelope',t=>{
  const f=fixture(t);
  for(let i=0;i<6;i++){
    const note={...checkpoint(i+1),id:'large-'+i,summary:'q'.repeat(4000),completed:Array(24).fill('a'.repeat(900)),nextSteps:Array(24).fill('b'.repeat(900)),blockers:Array(18).fill('c'.repeat(900)),evidence:[]};
    f.store.checkpoint(note);
  }
  const file=path.join(f.directory,'sessions.json'),ledger=JSON.parse(fs.readFileSync(file,'utf8'));
  for(let i=0;i<120;i++)ledger.sessions[0].receipts['history-'+String(i).padStart(3,'0')]={fingerprint:crypto.createHash('sha256').update(String(i)).digest('hex'),state:'uncertain',reservedUsd:0};
  ledger.sessions[0].receiptCount=120;ledger.sessions[0].revision+=120;fs.writeFileSync(file,JSON.stringify(ledger)+'\n');
  const before=crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'),session=f.store.snapshot().sessions[0];
  const state={snapshot:{employees:[],jobs:[]},stateHash:'d'.repeat(64)};
  for(let i=0;i<100;i++){
    state.snapshot.employees.push({id:'employee-'+String(i).padStart(3,'0')+'x'.repeat(85),companyId:'a',departmentId:'design',officeId:'o'.repeat(100),status:'active'});
    state.snapshot.jobs.push({id:'job-'+String(i).padStart(3,'0')+'y'.repeat(92),companyId:'a',departmentId:'design',employeeId:'e'.repeat(100),idempotencyKey:'k'.repeat(200),status:'queued'});
  }
  const result=projectControlStatus(session,state);assert.equal(result.session.handoffCount,6);assert.equal(result.session.handoffsOmitted,5);assert.deepEqual(result.session.checkpoints,[session.checkpoints.at(-1)]);
  assert.equal(result.session.receiptCount,120);assert.equal(result.session.commandsOmitted,120-result.session.commands.length);assert.ok(result.session.commands.length<=100);
  assert.equal(result.employeesOmitted,100-result.employees.length);assert.equal(result.jobsOmitted,100-result.jobs.length);assert.ok(result.employees.length<=50&&result.jobs.length<=50);
  assert.ok(Buffer.byteLength(JSON.stringify(result))<=96*1024);
  const mcp={content:[{type:'text',text:JSON.stringify(result)}],structuredContent:result,isError:false};assert.ok(Buffer.byteLength(JSON.stringify(mcp))<512*1024);
  assert.equal(result.session.commands.some(command=>command.id==='history-000'),false);
  const requested=projectControlSession(session,{commandId:'history-000'});assert.equal(requested.commands.length,1);assert.equal(requested.commands[0].id,'history-000');assert.equal(requested.commandsOmitted,119);
  assert.throws(()=>projectControlSession(session,{commandId:'missing'}),code('SESSION_NOT_FOUND'));
  assert.equal(f.store.snapshot().sessions[0].checkpoints.length,6);assert.equal(crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'),before,'projection never edits complete private evidence');
});

test('both scoped transports provide journal-only receipt recovery and reject ambiguous query scopes',async t=>{
  for(const mode of ['desktop','headless']){
    const f=fixture(t);await assert.rejects(f.store.execute(f.input.id,command(),STATE,async()=>{throw new Error('uncertain fixture')}),code('SESSION_UNCERTAIN'));
    let calls=0;const snapshot=()=>{calls++;return Promise.reject(new Error('unavailable native adapter'))};
    let server,origin;
    if(mode==='desktop'){server=new ControlServer({sessions:f.store,snapshot,command:async()=>confirmed()});origin=await server.start();t.after(()=>server.close());}
    else {server=createServer({runtime:{controlSessions:f.store,snapshot,command:async()=>confirmed()},token:'owner_'+'x'.repeat(40)});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));origin='http://127.0.0.1:'+server.address().port;t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections()}));}
    const request=query=>fetch(origin+'/v1/control'+query,{headers:{authorization:'Bearer '+f.token}});
    const response=await request('?commandId=one');assert.equal(response.status,200,mode);const body=await response.json();assert.equal(body.stateHash,null);assert.equal(body.nativeMetadataAvailable,false);assert.equal(body.session.commands[0].state,'uncertain');assert.equal(calls,0);
    for(const query of ['?commandId=','?commandId=one&commandId=two','?companyId=foreign','?commandId=../outside','?commandId=__proto__']){const invalid=await request(query);assert.equal(invalid.status,400,mode+' '+query);await invalid.json();}
    const missing=await request('?commandId=missing');assert.equal(missing.status,404);await missing.json();assert.equal(calls,0);
  }
});

test('headless scoped deadlines also bound stalled work and preserve receipt/revocation access at capacity',async t=>{
  const f=fixture(t);await assert.rejects(f.store.execute(f.input.id,command(),STATE,async()=>{throw new Error('uncertain fixture')}),code('SESSION_UNCERTAIN'));
  let calls=0;const finishes=[],runtime={controlSessions:f.store,snapshot:()=>{calls++;return new Promise(resolve=>finishes.push(resolve))},command:async()=>confirmed()};
  const server=createServer({runtime,token:'owner_'+'x'.repeat(40),controlTimeoutMs:5});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections()}));const origin='http://127.0.0.1:'+server.address().port;
  const request=route=>fetch(origin+route,{headers:{authorization:'Bearer '+f.token}});
  for(let i=0;i<8;i++){const response=await request('/v1/control');assert.equal(response.status,503);assert.equal((await response.json()).code,'SESSION_TIMEOUT');}
  const full=await request('/v1/control');assert.equal(full.status,429);await full.json();assert.equal(calls,8);
  const receipt=await request('/v1/control?commandId=one');assert.equal(receipt.status,200);const record=await receipt.json();assert.equal(record.session.commands[0].id,'one');assert.equal(calls,8);
  const revoke=await fetch(origin+'/v1/control/revoke',{method:'POST',headers:{authorization:'Bearer '+f.token,'content-type':'application/json'},body:JSON.stringify({id:f.input.id,expectedRevision:record.session.revision,close:false})});assert.equal(revoke.status,200);assert.equal((await revoke.json()).session.state,'revoked');
  for(const finish of finishes)finish({snapshot:STATE,stateHash:'d'.repeat(64)});await tick();
});

test('quoted JSON and assignment credential values are removed before checkpoint persistence or status',t=>{
  const f=fixture(t),secret='syntheticValueWithoutProviderPrefix';
  const result=f.store.checkpoint({...checkpoint(),summary:JSON.stringify({api_key:secret}),completed:["{'password': '"+secret+" with spaces'}"],nextSteps:['token="'+secret+' with spaces"'],blockers:['secret='+secret],evidence:[JSON.stringify({password:secret+'"escaped'})]});
  const saved=fs.readFileSync(path.join(f.directory,'sessions.json'),'utf8');assert.equal(saved.includes(secret),false);
  assert.equal(JSON.stringify(result).includes(secret),false);assert.equal(JSON.stringify(f.store.snapshot()).includes(secret),false);assert.match(result.session.checkpoints[0].summary,/credential omitted/);
});
