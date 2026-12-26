import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

// Use the actual Worker identity/scope helpers and the dashboard's existing seed.
const read = path => readFileSync(path,'utf8');
const worker=read('worker/index.js'), web=read('web/app.js');
const part=(s,from,to)=>s.slice(s.indexOf(from),s.indexOf(to,s.indexOf(from)+1));
const roster=new Function('now','newid','fail',
  part(worker,'const managerDuties =','function managerContext(')+
  part(worker,'const managerProfiles =','function checkTree(')+
  read('worker/panel-roster.js')+'\nreturn panelRoster;'
)(()=>new Date().toISOString(),()=>crypto.randomUUID(),(status,message)=>{throw Object.assign(new Error(message),{status});});
const seed=new Function('uid',part(web,'function seed(){','const KEY=')+';return seed;')(()=>crypto.randomUUID());
function setup() {
  const w=seed(), board={projects:[],tasks:[],audit:[]};
  const run=(cmd=null)=>roster(w,board,cmd,'owner');
  const lookup=async id=>(await run()).panels.find(p=>p.id===id);
  const create=(name,company,contributors=[])=>run({op:'createProject',name,company,contributors});
  return {w,board,run,lookup,create};
}
const assignment=(id,company,project,department='')=>({id,company,department,project,task:''});

test('legacy offices, implicit Yap Convertor and repeat discovery preserve the original workspace',async()=>{
  const {w,board,run}=setup();
  const before=structuredClone(w);
  const first=await run();
  assert.equal(first.restricted,1);
  assert.equal(first.panels.length,6);
  const yap=first.panels.find(p=>p.id==='project-om-yap');
  assert.equal(yap.name,'Yap Convertor');
  assert.equal(yap.company,'donna');
  assert.equal(yap.lead,'om-yap');
  assert.ok(!JSON.stringify(first).includes('Private projects'));
  assert.deepEqual(await run(),first);
  assert.equal(board.projects.length,1);
  assert.deepEqual(w,before);
  assert.ok(first.panels.every(p=>p.members.some(m=>m.skills.includes('qa'))));
  w.companies.push({id:'new',name:'Empty Studio',parentCompanyId:'yuga',departments:[]});
  const panel=(await run()).panels.find(p=>p.id==='office-new');
  assert.ok(panel.members.length>=2 && panel.members.every(m=>m.kind==='manager'));
});

test('independent home IDs, contributor validation, access review and immutable task references',async()=>{
  const {run,create,board,lookup}=setup();
  const {panelId}=await create('Delivery','yuga',['design']);
  const {panelId:other}=await create('Delivery','design');
  assert.notEqual(panelId,other);
  await assert.rejects(create('  deLiVery ','design'),{status:409});
  const panel=await lookup(panelId);
  assert.deepEqual(panel.contributors,['design']);
  assert.ok(panel.members.some(m=>m.name==='Forma'));
  assert.ok(!panel.members.some(m=>m.name==='Sutra'));
  const task={panelId,status:'review',version:1};
  board.tasks.push(task);
  await run({op:'editProject',panelId,name:'Portfolio',company:'andolan',contributors:['8ball']});
  const edited=await lookup(panelId);
  assert.equal(edited.name,'Portfolio');
  assert.ok(edited.review);
  assert.deepEqual(edited.members,[]);
  await run({op:'reviewProject',panelId});
  const restored=await lookup(panelId);
  assert.equal(restored.review,false);
  assert.equal(restored.company,'andolan');
  assert.ok(restored.members.some(m=>m.name==='Sutra'));
  assert.ok(!restored.members.some(m=>m.name==='Forma'));
  assert.deepEqual(board.tasks,[{panelId,status:'review',version:1}]);
  assert.deepEqual(board.audit.map(e=>e.op),['createProject','createProject','editProject','reviewProject']);
  assert.ok(board.audit.every(e=>e.actor==='owner'));
  await assert.rejects(run({op:'reviewProject',panelId}),{status:409});
  await assert.rejects(run({op:'reviewProject',panelId:'office-yuga'}),{status:404});
});

test('same-name legacy labels are independent across offices and ambiguous within one office',async()=>{
  const {w,board,run,lookup}=setup();
  w.officeManagers=[
    assignment('om-art','design','Atlas'),
    assignment('om-code','yuga','Atlas'),
    assignment('om-research','','Unassigned')
  ];
  const initial=(await run()).panels;
  assert.equal(initial.filter(p=>p.name==='Atlas').length,2);
  const unscoped=initial.find(p=>p.name==='Unassigned');
  assert.ok(unscoped.review);
  assert.equal(unscoped.company,'');
  await assert.rejects(run({op:'reviewProject',panelId:unscoped.id}),{status:409});
  await run({op:'editProject',panelId:unscoped.id,name:'Research brief',company:'andolan',contributors:[]});
  await run({op:'reviewProject',panelId:unscoped.id});
  assert.equal((await lookup(unscoped.id)).company,'andolan');
  const before=await lookup('project-om-art');
  assert.equal(before.review,false);
  w.subManagers=[{...assignment('sm-'+crypto.randomUUID(),'design','ATLAS'),name:'Scene lead',managerId:'om-art'}];
  assert.ok((await lookup(before.id)).review);
  assert.equal(board.projects.length,4);
  await run({op:'reviewProject',panelId:before.id});
  assert.equal((await lookup(before.id)).review,false);
  w.officeManagers[1].project='Updated game';
  w.officeManagers[1].company='8ball';
  const moved=await lookup('project-om-code');
  assert.equal(moved.name,'Updated game');
  assert.equal(moved.company,'8ball');
  assert.ok(moved.review);
  await run({op:'reviewProject',panelId:moved.id});
  assert.equal((await lookup(moved.id)).review,false);
});

test('a restricted office or parent masks members, project labels and contributor links',async()=>{
  const {w,run,create,lookup}=setup();
  w.officeManagers=[assignment('om-code','yuga','Internal working title')];
  w.companies.find(c=>c.id==='design').parentCompanyId='yuga';
  const {panelId}=await create('Secret joint work','8ball',['design']);
  assert.ok(await lookup(panelId));
  w.companies.find(c=>c.id==='yuga').restricted=true;
  const hidden=await run();
  assert.equal(hidden.restricted,3);
  assert.equal(hidden.hiddenProjects,2);
  assert.doesNotMatch(JSON.stringify(hidden),/Internal working title|Secret joint work|Forma|Pixel|Private projects|Design & Tech/);
  await assert.rejects(run({op:'editProject',panelId,name:'Probe',company:'donna'}),{status:404});
  await assert.rejects(create('Probe','design'),{status:403});
  await assert.rejects(create('Probe','8ball',['yuga']),{status:403});
});

test('scores reward verified authors, account for active reservations, exclude inaccessible or offline agents',async()=>{
  const {w,board,lookup}=setup();
  const panelId='office-yuga';
  let panel=await lookup(panelId);
  const rig=panel.members.find(m=>m.name==='Rig');
  assert.ok(rig.available && rig.skills.includes('design'));
  const pixel=panel.members.find(m=>m.name==='Pixel');
  assert.equal(pixel.available,false);
  const version={version:1,author:rig.id};
  board.tasks.push({panelId,owner:pixel.id,skill:'design',status:'verified',version:1,verification:{version:1},versions:[version]});
  const worked=(await lookup(panelId)).members.find(m=>m.id===rig.id);
  assert.equal(worked.verified,1);
  assert.ok(worked.score>rig.score);
  board.tasks.push({panelId,status:'running',owner:rig.id,skill:'design'});
  const busy=(await lookup(panelId)).members.find(m=>m.id===rig.id);
  assert.equal(busy.load,1);
  assert.ok(busy.score<rig.score);
  w.agents.find(a=>a.id===rig.id).status='offline';
  w.officeManagers=[assignment('om-art','design','Design system')];
  panel=await lookup(panelId);
  assert.ok(!panel.members.some(m=>m.id==='om-art'));
  assert.ok(panel.gaps.includes('Missing design specialist'));
  w.agents.find(a=>a.id===rig.id).home='restricted';
  assert.ok(!(await lookup(panelId)).members.some(m=>m.id===rig.id));
});

test('invalid project mutations do not grant access or duplicate contributors',async()=>{
  const {create,run,board}=setup();
  for(const name of [null,'','    ','x'.repeat(101),'ab\ncd',42,{}])
    await assert.rejects(create(name,'design'),{status:400});
  for (const values of [['design'],['8ball','8ball'],null,{}])
    await assert.rejects(create('Project','design',values),{status:400});
  await assert.rejects(create('New','no-such-office'),{status:403});
  await assert.rejects(run({op:'anything'}),{status:400});
  assert.equal(board.projects.length,1);
  assert.deepEqual(board.audit,[]);
});

test('80 offices, 500 agents and 100 sub-managers yield repeatable panel IDs and unique team rosters',async()=>{
  const {w,run}=setup();
  w.companies=Array.from({length:80},(_,i)=>({id:'c'+i,name:'Office '+i,departments:[{id:'d'+i,name:'Design'}]}));
  w.agents=Array.from({length:500},(_,i)=>({id:'a'+i,company:'c'+(i%80),name:'Staff '+i,department:'d'+(i%80),role:'Designer',status:'idle'}));
  w.subManagers=Array.from({length:100},(_,i)=>({
    ...assignment('sm-'+crypto.randomUUID(),'c'+(i%80),'Project '+i),managerId:'om-art',name:'Lead '+i
  }));
  const first=await run();
  assert.equal(first.panels.length,181);
  for (const p of first.panels) assert.equal(new Set(p.members.map(m=>m.id)).size,p.members.length);
  assert.deepEqual(first,await run());
});

test('department leads staff only their own project subtree and a change to department triggers review',async()=>{
  const {w,run,lookup}=setup();
  w.officeManagers=[assignment('om-art','yuga','Environment study','world')];
  const id='project-om-art';
  let panel=await lookup(id);
  assert.equal(panel.lead,'om-art');
  assert.equal(panel.department,'world');
  assert.ok(panel.members.some(m=>m.name==='Rig'));
  assert.ok(!panel.members.some(m=>m.name==='Forge'));
  assert.ok(!(await lookup('office-yuga')).members.some(m=>m.id==='om-art'));
  w.officeManagers[0].department='game';
  assert.equal((await lookup(id)).review,true);
  await run({op:'reviewProject',panelId:id});
  panel=await lookup(id);
  assert.equal(panel.department,'game');
  assert.ok(panel.members.some(m=>m.name==='Forge'));
  assert.ok(panel.members.some(m=>m.name==='Rig'));
  await run({op:'editProject',name:'Joint study',company:'yuga',contributors:['design'],panelId:id});
  await run({op:'reviewProject',panelId:id});
  assert.ok(!(await lookup(id)).members.some(m=>m.id==='om-art'));
});

test('assigned roles cannot be impersonated via a workstation ID or a visitor with no home',async()=>{
  const {w,lookup}=setup();
  const sample=w.agents.find(a=>a.name==='Rig');
  w.agents.push({...sample,id:'om-art',name:'Impostor'}, {...sample,id:'orphan',home:'',visitor:true});
  const panel=await lookup('office-yuga');
  assert.equal(panel.members.filter(m=>m.id==='om-art').length,1);
  assert.ok(!panel.members.some(m=>m.id==='orphan' || m.name==='Impostor'));
  assert.equal((await lookup('office-design')).lead,'om-art');
});

test('a manager leaving a shared label creates a separate scope without taking the other team’s work',async()=>{
  const {w,run,board}=setup();
  w.officeManagers=[assignment('om-art','design','Shared'),assignment('om-code','design','Shared')];
  const panel=(await run()).panels.find(p=>p.name==='Shared');
  await run({op:'reviewProject',panelId:panel.id});
  board.tasks.push({id:'original',panelId:panel.id,status:'queued'});
  w.officeManagers[0].company='yuga';
  const after=await run();
  const split=after.panels.filter(p=>p.name==='Shared');
  assert.equal(split.length,2);
  assert.ok(split.every(p=>p.review));
  assert.equal(split.find(p=>p.company==='design').id,panel.id);
  assert.notEqual(split.find(p=>p.company==='yuga').id,panel.id);
  assert.equal(board.tasks[0].panelId,panel.id);
  assert.deepEqual(after,await run());
});

test('standing panels give each available specialist one seat and exclude missing or offline staff',async()=>{
 const {w,run}=setup();
 const {panels}=await run();
 for(const p of panels){
  const ids=p.seats.map(s=>s.id);
  assert.ok(ids.includes(p.lead));
  assert.ok(ids.length>=3);
  assert.equal(new Set(ids).size,ids.length);
  for(const id of ids)assert.ok(p.members.some(m=>m.available&&m.id===id));
 }
 const agent=w.agents.find(a=>panels.some(p=>p.seats.some(s=>s.id===a.id)));
 assert.ok(agent);
 agent.status='offline';
 assert.ok((await run()).panels.every(p=>!p.seats.some(s=>s.id===agent.id)));
});

test('elapsed time compares completed goals only in the same panel and specialties',()=>{
 const src=read('web/panels.js');
 const compare=new Function(src.slice(src.indexOf('function panelTimes('))+';return panelTimes;')();
 const tasks=[1,2,3,4,5].map(n=>({id:n,version:1,verification:{version:1},status:'verified',verifiedAt:new Date(n*1000).toISOString(),specialty:n===3?'research':'code'}));
 const goals=tasks.map(t=>({ids:[t.id],at:new Date(0).toISOString(),panelId:t.id===4?'other':'home'}));
 assert.deepEqual(compare(goals,tasks),{last:5000,prior:2000});
 tasks[1].version=2;
 assert.deepEqual(compare(goals,tasks),{last:5000,prior:1000});
 goals[4].ids.push(6);
 assert.deepEqual(compare(goals,tasks),{last:4000,prior:undefined});
});
