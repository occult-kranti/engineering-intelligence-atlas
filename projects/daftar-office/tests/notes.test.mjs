// Direct unit contracts against the production note functions, clock and IDs.
// These tests have no provider, credentials, chat access or job side effects.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync,existsSync} from 'node:fs';
const index=readFileSync('worker/index.js','utf8');
const source=readFileSync(existsSync(new URL('notes-server.js',import.meta.url))?new URL('notes-server.js',import.meta.url):'worker/notes-server.js','utf8');
const {panelNoteCommand,taskContext,noteView}=new Function(index.slice(0,index.indexOf('function response('))+source+'\nreturn {panelNoteCommand,taskContext,noteView}')();
function setup() {
  const p={id:'office-art',name:'Art',company:'art',contributors:[],members:[{id:'author',available:true}]};
  const other={...p,id:'office-code',name:'Code',company:'code'};
  const task={id:'task',panelId:p.id,version:0,owner:'author',reviewer:'reviewer'};
  const alt={...task,id:'alt'};
  const s={actor:'editor',workspace:{id:'one',role:'Editor',data:{companies:[{id:'art'},{id:'code'}]}},
    projection:{tasks:[task,alt]},panels:[p,other],allowed:new Set([p.id,other.id]),board:{projects:[],audit:[]}};
  const send=cmd=>panelNoteCommand(s,cmd,{id:s.actor});
  const post=cmd=>send({panelId:p.id,kind:'brief',body:'Coordinate the design.',op:'postNote',...cmd});
  const close=noteId=>send({op:'closeNote',panelId:p.id,noteId});
  return {s,p,task,alt,other,post,close};
}

test('published notes use only explicit task material and the authenticated author',()=>{
  const {s,post,task}=setup();
  assert.deepEqual(noteView(s),[]);
  post({body:'Basic background for the workspace only',shareWithAgents:false});
  post({body:'No opt-in given'});
  post({kind:'decision',taskId:task.id,version:0,body:'Approved layout',shareWithAgents:true,
    next:'Inspect readability',actor:'forged',messages:['private'],credentials:{key:'private'}});
  assert.equal(noteView(s).length,3);
  assert.equal(noteView(s)[0].actor,s.actor);
  const packets=taskContext(task,s);
  assert.equal(packets.length,1);
  assert.equal(packets[0].kind,'decision');
  assert.equal(packets[0].next,'Inspect readability');
  assert.equal(packets[0].version,0);
  assert.equal(packets[0].actor,undefined);
  assert.doesNotMatch(JSON.stringify(s.board),/forged|private/);
  assert.doesNotMatch(JSON.stringify(s.board.audit),/Approved layout/);
});

test('active note packets stop on revision, owner, assignment, scope and transfer changes',()=>{
  const {s,p,post,task,alt,other}=setup();
  const send=()=>post({taskId:task.id,version:0,shareWithAgents:true});
  send();
  assert.equal(taskContext(task,s).length,1);
  assert.deepEqual(taskContext(alt,s),[]);
  task.version++;
  assert.throws(send,{status:409});
  assert.equal(noteView(s)[0].stale,true);
  assert.deepEqual(taskContext(task,s),[]);
  task.version=0;
  task.reviewer='new';
  assert.deepEqual(taskContext(task,s),[]);
  task.reviewer='reviewer';
  p.members[0].available=false;
  assert.deepEqual(taskContext(task,s),[]);
  p.members[0].available=true;
  for(const mutate of [()=>{p.review=true},()=>s.allowed.delete(p.id),()=>{p.department='new'},
    ()=>{p.contributors=['code']},()=>{s.workspace.data.companies[0].parentCompanyId='code'}]){
    mutate();
    assert.deepEqual(noteView(s),[]);
    assert.deepEqual(taskContext(task,s),[]);
    p.review=false;s.allowed.add(p.id);delete p.department;p.contributors=[];
    delete s.workspace.data.companies[0].parentCompanyId;
  }
  assert.equal(noteView(s).length,1);
  task.panelId=other.id;
  assert.deepEqual(noteView(s),[]);
  assert.deepEqual(taskContext(task,s),[]);
  task.panelId=p.id;
  task.handoff={id:'new'};
  assert.deepEqual(noteView(s),[]);
});

test('archive requires authorship or ownership and excludes closed notes from later packets',()=>{
  const {s,post,close,task}=setup();
  const {noteId}=post({shareWithAgents:true});
  s.actor='other';
  assert.equal(noteView(s)[0].canClose,false);
  assert.throws(()=>close(noteId),{status:403});
  s.workspace.role='Owner';
  close(noteId);
  assert.equal(taskContext(task,s).length,0);
  assert.ok(noteView(s)[0].closedAt);
  assert.equal(noteView(s)[0].canClose,false);
  assert.throws(()=>close(noteId),{status:409});
  assert.equal(s.board.notes[0].closedBy,'other');
  s.workspace.role='Editor';
  close(post().noteId);
  assert.ok(noteView(s)[0].closedAt);
});

test('invalid assignments, read-only roles, pasted secrets and malformed payloads fail before writing',()=>{
  const {s,post,p,task,other}=setup();
  for(const args of [{kind:'admin'},{body:' '},{next:'a'.repeat(401)},{body:'a'.repeat(1201)},
    {body:'authorization: Bearer sample'},{next:'password=redacted'},{body:['-----BEGIN','PRIVATE','KEY-----'].join(' ')},
    {body:'sk-'+'a'.repeat(24)},{body:'https://a:b@example.org/'},{body:'token=abc'},
    {body:123},{body:'text\u0000text'},{shareWithAgents:1},{taskId:123}])
    assert.throws(()=>post(args),{status:400});
  assert.throws(()=>post({taskId:task.id}),{status:409});
  assert.throws(()=>post({taskId:task.id,panelId:other.id,version:0}),{status:403});
  for(const role of ['Viewer','Operator']){
    s.workspace.role=role;
    assert.throws(()=>post(),{status:403});
  }
  s.workspace.role='Owner';
  s.allowed.delete(p.id);
  assert.throws(()=>post(),{status:403});
  assert.equal(s.board.notes,undefined);
  assert.equal(s.board.audit.length,0);
});

test('context stays bounded and recent without revealing notes from another panel',()=>{
  const {s,post,task,other,close}=setup();
  const first=post({shareWithAgents:true});
  for(let i=1;i<49;i++)post({body:String(i),shareWithAgents:true});
  post({panelId:other.id,body:'Elsewhere',shareWithAgents:true});
  const packet=taskContext(task,s);
  assert.equal(packet.length,6);
  assert.equal(packet[0].body,'48');
  post({body:'X'.repeat(1200),next:'Y'.repeat(400),shareWithAgents:true});
  assert.throws(()=>post({}),{status:409});
  close(first.noteId);
  post({body:'Z'.repeat(1200),next:'Q'.repeat(400),shareWithAgents:true});
  const bounded=taskContext(task,s);
  assert.ok(JSON.stringify(bounded).length<=3600);
  assert.equal(bounded[0].body,'Z'.repeat(1200));
  assert.doesNotMatch(JSON.stringify(bounded),/Elsewhere/);
});
