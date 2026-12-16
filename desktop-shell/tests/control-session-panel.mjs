import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { JSDOM } from 'jsdom';
import { createModuleLoader } from './renderer-module-loader.mjs';

const version={commit:'a'.repeat(40),branch:'main',skillsSha256:'b'.repeat(64),toolsSha256:'c'.repeat(64),dirty:false};
const initial=()=>({id:'s-one',client:'claude',companyId:'c-one',departmentId:'d-one',runtime:'local',repository:'owner/repo',capabilities:['read','handoff.write'],maxTotalUsd:0,ttlMinutes:30,version,createdAt:'2026-12-15T19:00:00.000Z',expiresAt:'2026-12-15T19:30:00.000Z',lastUsedAt:null,state:'active',revision:1,reservedUsd:0,receiptCount:0,checkpoints:[]});
const flush=async()=>{for(let i=0;i<4;i++)await new Promise(setImmediate);};
async function setup(t,{sessions=[],bridge:custom={},absent=false,scope:given}={}){
  const dom=new JSDOM('<!doctype html><html lang="en"><head><title>Session test</title></head><body><main id="host"></main></body></html>',{url:'http://127.0.0.1',runScripts:'outside-only'});
  const {window}=dom;window.TextEncoder=TextEncoder;Object.defineProperty(window.crypto,'randomUUID',{value:randomUUID});
  const state={sessions,scope:given??{activeCompanyId:'c-one',departments:[{id:'d-one',companyId:'c-one',name:'Engineering'},{id:'d-two',companyId:'c-two',name:'Other company'}]},calls:[]};
  const bridge=absent?undefined:{controlSessionSnapshot:async()=>({ok:true,sessions:state.sessions,version}),openControlSession:async input=>{state.calls.push(['open',input]);const session={...initial(),...input};state.sessions.push(session);return {ok:true,session};},checkpointControlSession:async input=>{state.calls.push(['checkpoint',input]);const session=state.sessions.find(s=>s.id===input.sessionId);const {expectedRevision,...record}=input;session.checkpoints.push(record);session.revision++;return {ok:true,session};},revokeControlSession:async input=>{state.calls.push(['revoke',input]);const session=state.sessions.find(s=>s.id===input.id);session.state=input.close?'closed':'revoked';session.revision++;return{ok:true,session};},copyControlSessionConnection:async id=>{state.calls.push(['copy',id]);return{ok:true};},...custom};
  const loader=createModuleLoader(window,path.resolve('dist/renderer'));
  const api=loader.run('control-sessions/panel.js');
  const host=window.document.getElementById('host'),panel=api.mountControlSessions(host,bridge,()=>state.scope);
  t.after(()=>{panel.destroy();dom.window.close();});await flush();
  const get=id=>window.document.getElementById('control-'+id);
  const submit=id=>get(id).dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
  return {dom,window,host,panel,state,get,submit};
}

test('unpaired preview explains the connection boundary and offers no active mutation form',async t=>{
  const f=await setup(t,{absent:true});assert.match(f.get('session-status').textContent,/private Donna desktop/);
  assert.equal(f.get('session-form').hidden,true);assert.equal(f.get('handoff-form').hidden,true);
  assert.equal(f.state.calls.length,0);
});

test('new sessions default to zero-budget read and handoff access in the active department',async t=>{
  const f=await setup(t);assert.equal(f.get('session-execution').checked,false);assert.equal(f.get('session-budget').disabled,true);
  assert.deepEqual([...f.get('session-department').options].map(o=>o.value),['d-one']);
  f.submit('session-form');await flush();const input=f.state.calls[0][1];
  assert.deepEqual([...input.capabilities],['read','handoff.write']);assert.equal(input.maxTotalUsd,0);assert.equal(input.companyId,'c-one');assert.equal(input.departmentId,'d-one');
  assert.equal(f.get('session-close').disabled,true);assert.match(f.get('session-details').textContent,/Waiting for chat connection/);
});

test('late scope is refreshed on opening the form; changing company rejects a stale department',async t=>{
  const f=await setup(t,{scope:{departments:[]}});
  f.state.scope={activeCompanyId:'c-one',departments:[{id:'d-one',companyId:'c-one',name:'Engineering'}]};
  const details=f.host.querySelector('details');details.open=true;details.dispatchEvent(new f.window.Event('toggle'));await flush();
  assert.equal(f.get('session-department').value,'d-one');
  f.state.scope={activeCompanyId:'c-two',departments:[{id:'d-two',companyId:'c-two',name:'Second'}]};
  f.submit('session-form');await flush();assert.equal(f.state.calls.length,0);assert.match(f.get('session-status').textContent,/Refresh sessions/);
  await f.panel.refresh();assert.equal(f.get('session-department').value,'d-two');
});

test('handoff stores separate completed/evidence/next lists and close uses the new revision',async t=>{
  const f=await setup(t,{sessions:[initial()]});assert.equal(f.get('session-close').disabled,true);
  f.get('session-summary').value='<img src=x onerror=alert(1)> reviewed';f.get('session-completed').value='One\nTwo';f.get('session-next').value='Next action';f.get('session-evidence').value='commit: fixture';
  f.submit('handoff-form');await flush();assert.equal(f.get('session-close').disabled,false);
  assert.deepEqual([...f.state.calls[0][1].completed],['One','Two']);assert.equal(f.host.querySelector('img'),null);assert.match(f.get('session-handoff').textContent,/Done: One/);
  f.get('session-close').click();await flush();assert.equal(f.state.calls[1][1].expectedRevision,2);assert.equal(f.state.calls[1][1].close,true);assert.equal(f.get('session-copy').disabled,true);
});

test('handoff bounds reject too many lines and UTF-8 overflow before transport',async t=>{
  const f=await setup(t,{sessions:[initial()]});f.get('session-summary').value='Summary';
  for(const text of [Array(25).fill('line').join('\n'),'🎛'.repeat(400)]){f.get('session-next').value=text;f.submit('handoff-form');await flush();assert.match(f.get('session-status').textContent,/24 lines/);assert.equal(f.state.calls.length,0);}
});

test('busy mutations are deduplicated and disposed panels ignore late completion',async t=>{
  let complete;const f=await setup(t,{sessions:[initial()],bridge:{copyControlSessionConnection:()=>new Promise(r=>{complete=r;})}});
  f.get('session-copy').click();assert.equal(f.get('session-select').disabled,true);f.get('session-copy').click();
  f.panel.destroy();complete({ok:true});await flush();assert.equal(f.host.childElementCount,0);
});

test('switching departments clears the previous session draft and displays text inertly',async t=>{
  const second={...initial(),id:'s-two',departmentId:'d-two',companyId:'c-two',client:'chatgpt',state:'revoked'};
  const f=await setup(t,{sessions:[initial(),second]});f.get('session-summary').value='Private draft for first department';
  f.get('session-select').value='s-two';f.get('session-select').dispatchEvent(new f.window.Event('change'));
  assert.equal(f.get('session-summary').value,'');for(const id of ['session-copy','session-revoke','session-close'])assert.equal(f.get(id).disabled,true);
  assert.equal(f.get('session-save').disabled,false,'The local owner can record the final handoff after revocation');
});

test('unavailable version leaves verified session revocation visible',async t=>{
  const f=await setup(t,{sessions:[initial()],bridge:{controlSessionSnapshot:async()=>({ok:true,sessions:[initial()],version:null,versionError:{code:'VERSION_UNAVAILABLE',message:'Cannot read checkout'}})}});
  assert.match(f.get('session-status').textContent,/revocation remain accessible/);assert.equal(f.get('session-revoke').disabled,false);
  assert.equal(f.get('session-execution').disabled,true);
});

test('dirty or changed versions explain execution state while preserving owner controls',async t=>{
  const changed={...version,commit:'d'.repeat(40),dirty:true};
  const f=await setup(t,{sessions:[initial()],bridge:{controlSessionSnapshot:async()=>({ok:true,sessions:[initial()],version:changed})}});
  assert.equal(f.get('session-execution').disabled,true);assert.equal(f.get('session-budget').disabled,true);
  assert.match(f.get('session-status').textContent,/uncommitted changes/);assert.match(f.get('session-details').textContent,/newly reviewed session/);
  assert.equal(f.get('session-revoke').disabled,false);
  f.submit('session-form');await flush();assert.deepEqual([...f.state.calls[0][1].capabilities],['read','handoff.write']);
});

test('command receipts are bounded, inert and distinguish uncertain delivery',async t=>{
  const session={...initial(),receiptCount:25,commands:Array.from({length:25},(_,i)=>({id:i===24?'<img src=x>':'c-'+i,nativeCommandId:'native-'+i,jobId:'job-'+i,state:i===24?'uncertain':'applied'}))};
  const f=await setup(t,{sessions:[session]});const receipt=f.get('session-receipts');
  assert.equal(receipt.querySelectorAll('li').length,20);assert.equal(receipt.querySelector('img'),null);
  assert.match(receipt.textContent,/job job-24/);assert.match(receipt.textContent,/timeout does not prove/);assert.match(receipt.textContent,/latest 20/);
});

test('stale handoff error preserves the draft and leaves closure disabled',async t=>{
  const f=await setup(t,{sessions:[initial()],bridge:{checkpointControlSession:async()=>({ok:false,error:'Session changed. Refresh before saving.'})}});
  f.get('session-summary').value='Keep my draft';f.submit('handoff-form');await flush();
  assert.equal(f.get('session-summary').value,'Keep my draft');assert.match(f.get('session-status').textContent,/Session changed/);assert.equal(f.get('session-close').disabled,true);
});

test('all form controls have accessible names and status is announced',async t=>{
  const f=await setup(t,{sessions:[initial()]});
  for(const control of f.host.querySelectorAll('input,select,textarea'))assert.ok(control.labels?.length,control.id);
  for(const button of f.host.querySelectorAll('button'))assert.ok(button.textContent.trim());
  assert.equal(f.get('session-status').getAttribute('role'),'status');assert.equal(f.get('session-status').getAttribute('aria-live'),'polite');
  const ids=[...f.host.querySelectorAll('[id]')].map(n=>n.id);assert.equal(ids.length,new Set(ids).size);
});

test('optional axe structural accessibility audit has no violations; visual contrast is not claimed',async t=>{
  const axePath=process.env.ATLAS_AXE_FILE;if(!axePath){t.skip('Set ATLAS_AXE_FILE to an independently verified axe-core distribution.');return;}
  const f=await setup(t,{sessions:[initial()]});f.window.eval(fs.readFileSync(axePath,'utf8'));
  const result=await f.window.axe.run(f.host,{runOnly:{type:'rule',values:['aria-allowed-attr','aria-valid-attr-value','button-name','label','nested-interactive','select-name']}});
  assert.equal(result.violations.length,0,JSON.stringify(result.violations.map(v=>v.id)));
});
