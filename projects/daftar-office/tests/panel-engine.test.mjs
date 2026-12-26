import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';

const source=readFileSync(new URL('../worker/panel-engine.js',import.meta.url),'utf8');
function fixture() {
  let tick=Date.parse('2026-12-26T12:00:00Z');
  const engine=new Function('now','newid','bridgeHash','fail',source+'\nreturn panelEngine;')(
    ()=>new Date(tick++).toISOString(),randomUUID,
    async s=>createHash('sha256').update(s).digest('hex'),
    (status,msg)=>{throw Object.assign(new Error(msg),{status})}
  );
  const member=(id,...skills)=>({id,skills,available:true});
  const panels=[
    {id:'one',name:'Art',company:'a',members:[
      member('lead','yap'),member('artist','design'),member('code','code'),member('qa','qa'),
      member('reviewer','qa'),member('expert','research')
    ]},
    {id:'two',name:'Integration',company:'b',members:[
      member('dev','code'),member('code','code'),member('other','qa')
    ]}
  ];
  const board={tasks:[],audit:[],capacity:4};
  const apply=cmd=>engine(board,panels,cmd,'workspace-editor');
  const read=()=>apply(null);
  const send=(op,taskId,fields={})=>apply({op,taskId,...fields});
  const add=async (fields={})=>(await apply({
    op:'createTask',panelId:'one',owner:'artist',reviewer:'reviewer',title:'Design',checks:'Pass acceptance test',...fields
  })).createdId;
  const task=async taskId=>(await read()).tasks.find(t=>t.id===taskId);
  const submit=(id,extra={})=>send('submit',id,{artifact:'asset v1',summary:'Created asset',evidence:'Reviewed sample',...extra});
  const verify=async (id,extra={})=>{
    const v=await task(id);
    return send('verify',id,{version:v.version,reviewer:v.reviewer,evidence:'Independent inspection',...extra});
  };
  const complete=async (id,extra={})=>{
    if ((await task(id)).status!=='running') await send('start',id);
    await submit(id,extra);
    await verify(id);
  };
  const offer=async id=>{
    await send('offer',id,{version:(await task(id)).version,targetPanelId:'two',recipient:'dev',targetReviewer:'other',risks:'Check edge geometry',next:'Review integration'});
    const {offer}=await task(id);
    return {version:offer.version,offerId:offer.id};
  };
  const denied=async (fn,status)=>{
    const previous=JSON.stringify(board);
    await assert.rejects(fn(),e=>e.status===status);
    assert.equal(JSON.stringify(board),previous,'rejected write mutated the board');
  };
  return {board,panels,apply,send,read,task,add,complete,submit,verify,offer,denied,advance:ms=>{tick+=ms}};
}

test('brief, parallel design and code, joint review, new revision and downstream invalidation',async()=>{
  const {add,send,apply,task,complete,submit,verify,denied}=fixture();
  const brief=await add({title:'Brief',owner:'lead',estimate:10});
  const art=await add({title:'Design',depends:[brief],assets:['assets/kit'],estimate:20});
  const code=await add({title:'Code',owner:'code',depends:[brief],assets:['src/app.js'],estimate:50});
  const qa=await add({title:'Joint review',owner:'qa',depends:[art,code],estimate:5});
  assert.equal((await task(brief)).priority,65);
  assert.deepEqual((await apply({op:'schedule'})).started,[brief]);
  assert.equal((await task(brief)).status,'reserved');
  await complete(brief);
  assert.deepEqual((await apply({op:'schedule'})).started,[code,art]);
  await complete(art);
  await send('start',code);
  await submit(code,{branch:'work',base:'initial',commit:'updated'});
  await denied(()=>send('start',qa),409);
  await verify(code);
  await send('start',qa);
  await denied(()=>submit(art),409);
  await submit(qa);
  await verify(qa);
  assert.equal((await task(qa)).verification.version,1);
  await submit(art,{artifact:'asset v2'});
  assert.equal((await task(qa)).status,'blocked');
  assert.equal((await task(code)).status,'verified');
  await verify(art);
  assert.equal((await task(qa)).status,'ready');
  await complete(qa);
  assert.deepEqual((await task(qa)).versions.at(-1).inputVersions,[{taskId:art,version:2},{taskId:code,version:1}]);
  await send('rollback',art,{version:1});
  const rolled=await task(art);
  assert.equal(rolled.version,3);
  assert.equal(rolled.status,'review');
  assert.equal(rolled.versions[0].hash,rolled.versions[2].hash);
  assert.notEqual(rolled.versions[0].hash,rolled.versions[1].hash);
  assert.equal((await task(qa)).status,'blocked');
  assert.equal((await task(code)).version,1);
});

test('independent work proceeds when a prerequisite fails, reset preserves the revision history',async()=>{
  const {add,send,task,apply,denied}=fixture();
  const a=await add(),b=await add({owner:'code',depends:[a]}),other=await add({owner:'expert'});
  await send('start',a);
  await send('fail',a,{reason:'Input format needs repair'});
  assert.equal((await task(b)).status,'blocked');
  assert.deepEqual((await apply({op:'schedule'})).started,[other]);
  await send('resume',a);
  await send('start',a);
  await send('pause',a,{reason:'Check with Donna'});
  assert.equal((await task(a)).status,'paused');
  await denied(()=>send('start',a),409);
  await send('resume',a);
  assert.equal((await task(a)).status,'ready');
});

test('a single capacity budget serializes owners and overlapping paths across panels',async()=>{
  const {apply,add,send,task,denied,read}=fixture();
  const asset=await add({assets:['./Art/wood'],estimate:100});
  const overlap=await add({assets:['art\\wood/door.glb'],owner:'code',estimate:20});
  const peer=await add({panelId:'two',owner:'code',reviewer:'other',assets:['art/woodwork'],estimate:15});
  const duplicate=await add({owner:'code',estimate:10});
  await apply({op:'capacity',capacity:2});
  assert.deepEqual((await apply({op:'schedule'})).started,[asset,peer]);
  assert.equal((await read()).used,2);
  await denied(()=>apply({op:'capacity',capacity:1}),409);
  await denied(()=>send('start',duplicate),409);
  await send('pause',peer);
  assert.match((await task(overlap)).reason,/shared file/);
  await send('pause',asset);
  assert.deepEqual((await apply({op:'schedule'})).started,[overlap]);
  assert.match((await task(duplicate)).reason,/reservation/);
});

test('malformed payloads, self-dependencies, loops and unsafe paths leave the board unchanged',async()=>{
  const {apply,add,send,denied,read,board}=fixture();
  const a=await add(),b=await add({depends:[a]}),c=await add({depends:[b]});
  await denied(()=>send('editTask',a,{depends:[c]}),400);
  await denied(()=>send('editTask',a,{depends:[a]}),400);
  await denied(()=>send('start',undefined),400);
  await denied(()=>send('unknown',a),400);
  await denied(()=>apply({op:'capacity',capacity:0}),400);
  await denied(()=>add({owner:'another-panel'}),403);
  await denied(()=>add({owner:'reviewer'}),400);
  for (const bad of [{title:'   '},{depends:'bad'},{depends:['no']},{estimate:'5'},{assets:['a/../foo']},{checks:7},{assets:[{}]},{assets:['.']},{estimate:Infinity},{assets:['a/'.repeat(200)]}])
    await denied(()=>add(bad),400);
  const snapshot=JSON.stringify(board);
  await read();
  assert.equal(JSON.stringify(board),snapshot);
});

test('a task cannot start with missing people, wrong skill, withdrawn membership or a busy reviewer',async()=>{
  const {add,task,send,panels,denied}=fixture();
  const a=await add({owner:'',skill:'code'});
  assert.match((await task(a)).reason,/accountable/);
  await denied(()=>send('start',a),409);
  await send('reassign',a,{owner:'artist',reviewer:'reviewer'});
  assert.match((await task(a)).reason,/skill/);
  await send('reassign',a,{owner:'code',reviewer:'reviewer'});
  assert.equal((await task(a)).status,'ready');
  panels[0].members.find(m=>m.id==='reviewer').available=false;
  await denied(()=>send('start',a),409);
  panels[0].members.find(m=>m.id==='reviewer').available=true;
  panels[0].members=panels[0].members.filter(m=>m.id!=='code');
  await denied(()=>send('start',a),409);
});

test('code metadata must be complete, old versions and self-review are rejected',async()=>{
  const {add,send,submit,verify,denied}=fixture();
  const a=await add();
  await send('start',a);
  await denied(()=>submit(a,{branch:'main'}),400);
  await submit(a);
  await denied(()=>verify(a,{version:2}),409);
  await denied(()=>verify(a,{reviewer:'artist'}),403);
  await denied(()=>send('reassign',a,{owner:'code',reviewer:'artist'}),400);
  await denied(()=>verify(a,{evidence:'  '}),400);
  await verify(a);
  await denied(()=>verify(a),409);
});

test('declined and duplicate handoffs cannot move ownership twice or disclose older revisions',async()=>{
  const {add,complete,offer,task,send,denied,submit,verify,board}=fixture();
  const a=await add({inputs:'private notes',assets:['secret-file']});
  await complete(a,{artifact:'v1 private'});
  const first=await offer(a);
  assert.equal((await task(a)).owner,'artist');
  await send('decline',a,first);
  assert.equal((await task(a)).owner,'artist');
  await submit(a,{artifact:'v2 permitted'});
  await verify(a);
  const second=await offer(a);
  await denied(()=>send('accept',a,first),409);
  await send('accept',a,second);
  const received=await task(a);
  assert.equal(received.owner,'dev');
  assert.equal(received.reviewer,'other');
  assert.equal(received.panelId,'two');
  assert.equal(received.versions.length,1);
  assert.equal(received.versions[0].artifact,'v2 permitted');
  assert.doesNotMatch(JSON.stringify(received),/private|secret-file/);
  await denied(()=>send('accept',a,second),409);
  await denied(()=>send('rollback',a,{version:1}),400);
  assert.equal(board.audit.filter(e=>e.op==='accept').length,1);
});

test('handoffs require current access at both ends, unchanged scope and the exact offered version',async()=>{
  const {add,complete,offer,task,send,denied,submit,verify,panels,advance}=fixture();
  const a=await add();
  await complete(a);
  const original=await offer(a);
  panels[1].review=true;
  await denied(()=>send('accept',a,original),403);
  panels[1].review=false;
  panels[1].company='different';
  await denied(()=>send('accept',a,original),403);
  panels[1].company='b';
  panels[0].members.find(m=>m.id==='artist').available=false;
  await denied(()=>send('accept',a,original),403);
  panels[0].members.find(m=>m.id==='artist').available=true;
  panels[1].members.find(m=>m.id==='dev').available=false;
  await denied(()=>send('accept',a,original),403);
  panels[1].members.find(m=>m.id==='dev').available=true;
  await submit(a,{artifact:'changed'});
  await denied(()=>send('accept',a,original),409);
  await verify(a);
  const later=await offer(a);
  advance(73*3600000);
  await denied(()=>send('accept',a,later),409);
  assert.equal((await task(a)).owner,'artist');
  assert.equal((await task(a)).offer,null);
  assert.equal((await task(a)).status,'verified');
});


test('a 500-task dependency graph ranks shared descendants once and rejects a cycle at maximum depth',async()=>{
  const {board,read,apply,denied,send,add}=fixture();
  const ids=Array.from({length:500},()=>randomUUID());
  board.tasks=ids.map((id,i)=>({
    id,panelId:'one',title:'Stage '+i,owner:'artist',reviewer:'reviewer',estimate:1,version:0,
    status:'queued',assets:[],versions:[],createdAt:'2026-12-26T10:00:00Z',depends:ids.slice(Math.max(0,i-64),i)
  }));
  const state=await read();
  assert.equal(state.tasks[0].downstream,499);
  assert.equal(state.tasks[0].priority,500);
  assert.equal(state.tasks.filter(t=>t.status==='blocked').length,499);
  await denied(()=>send('editTask',ids[0],{checks:'Required',depends:[ids.at(-1)]}),400);
  await denied(()=>add(),409);
  assert.deepEqual((await apply({op:'schedule'})).started,[ids[0]]);
});

test('a 500-task ready queue fills exactly 32 worker slots without overlapping resource locks',async()=>{
  const {board,panels,apply,read}=fixture();
  const owners=Array.from({length:40},(_,i)=>'worker-'+i);
  panels[0].members.push(...owners.map(id=>({id,available:true,skills:['code']})));
  board.capacity=32;
  board.tasks=Array.from({length:500},(_,i)=>({
    id:randomUUID(),panelId:'one',owner:owners[i%40],reviewer:'reviewer',title:'Work '+i,
    createdAt:'2026-12-26T10:00:00Z',estimate:1,status:'queued',versions:[],depends:[],
    assets:['file-'+(i%38)],version:0
  }));
  const scheduled=await apply({op:'schedule'});
  assert.equal(scheduled.started.length,32);
  assert.equal((await apply({op:'schedule'})).started.length,0);
  const active=(await read()).tasks.filter(t=>t.status==='reserved');
  assert.equal(new Set(active.map(t=>t.owner)).size,32);
  assert.equal(new Set(active.map(t=>t.assets[0])).size,32);
});


test('new revisions cannot bypass another owner’s reserved asset, denied panels conceal work',async()=>{
  const {panels,add,send,complete,submit,denied,read}=fixture();
  const a=await add({assets:['models/wheel.glb']});
  await complete(a);
  const b=await add({owner:'code',assets:['models']});
  await send('start',b);
  await denied(()=>submit(a),409);
  panels[0].review=true;
  assert.deepEqual((await read()).tasks,[]);
  await denied(()=>send('pause',b),403);
});

