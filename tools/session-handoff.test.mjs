import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import {exportSessionHandoff} from './session-handoff.mjs';
const fixture=()=>({id:'session-one',revision:2,state:'closed',companyId:'company-one',departmentId:'engineering',client:'claude',runtime:'local',repository:'owner/project',maxTotalUsd:3,reservedUsd:1,version:{commit:'a'.repeat(40),branch:'jobs/engineering/job-one',skillsSha256:'b'.repeat(64),toolsSha256:'c'.repeat(64),dirty:false},commands:[{id:'request-1',nativeCommandId:'cs_fixture',jobId:'job-1',state:'applied'}],tokenHash:'MUST NOT EXPORT',tokenFile:'/private/credential',checkpoints:[{id:'handoff-one',sessionId:'session-one',summary:'Verified synthetic job',completed:['Tests pass'],nextSteps:['Review diff'],blockers:[],evidence:['https://github.com/owner/project']}]});
const root=t=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'donna-handoff-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));return dir;};
test('export whitelists version, scope, budget, latest handoff and job links',t=>{
 const dir=root(t),result=exportSessionHandoff(dir,fixture());assert.equal(result.replayed,false);assert.equal(result.files.length,2);
 const body=fs.readFileSync(path.join(dir,result.files[0].path),'utf8');assert.equal(body.includes('MUST NOT EXPORT'),false);assert.equal(body.includes('/private/credential'),false);
 const data=JSON.parse(body);assert.equal(data.commands[0].jobId,'job-1');assert.equal(data.version.commit,'a'.repeat(40));assert.equal(data.budget.reservedUsd,1);assert.equal(data.reviewRequiredBeforePublication,true);
});
test('identical export is an idempotent replay and conflicting bytes remain untouched',t=>{
 const dir=root(t),session=fixture(),first=exportSessionHandoff(dir,session);assert.equal(exportSessionHandoff(dir,session).replayed,true);
 const target=path.join(dir,first.files[0].path);fs.writeFileSync(target,'preserve-this-evidence');assert.throws(()=>exportSessionHandoff(dir,session),/preserved/);assert.equal(fs.readFileSync(target,'utf8'),'preserve-this-evidence');
});
test('partial exports and extra unreviewed files fail closed',t=>{
 for(const kind of ['missing','extra']){const dir=root(t),session=fixture(),first=exportSessionHandoff(dir,session),dest=path.dirname(path.join(dir,first.files[0].path));if(kind==='missing')fs.unlinkSync(path.join(dest,'handoff.md'));else fs.writeFileSync(path.join(dest,'unreviewed.txt'),'keep');assert.throws(()=>exportSessionHandoff(dir,session),/preserved/);}
});
test('unsafe identity, wrong-session handoff and malformed budget are rejected',t=>{
 for(const edit of [s=>s.id='../escape',s=>s.checkpoints[0].sessionId='other',s=>s.reservedUsd=5,s=>s.version.commit='not-a-commit',s=>s.checkpoints=[]]){const session=fixture();edit(session);assert.throws(()=>exportSessionHandoff(root(t),session));}
});
test('symlinked handoff roots cannot write outside the repository',t=>{
 const dir=root(t),outside=root(t);fs.symlinkSync(outside,path.join(dir,'.donna'));assert.throws(()=>exportSessionHandoff(dir,fixture()));assert.deepEqual(fs.readdirSync(outside),[]);
});
test('credential shapes are redacted and HTML stays inert in the Markdown handoff',t=>{
 const dir=root(t),session=fixture();session.checkpoints[0].summary='<script>alert(1)</script> api_key=SUPER_PRIVATE_KEY';
 const result=exportSessionHandoff(dir,session);for(const file of result.files)assert.equal(fs.readFileSync(path.join(dir,file.path),'utf8').includes('SUPER_PRIVATE_KEY'),false);
 assert.match(fs.readFileSync(path.join(dir,result.files[1].path),'utf8'),/&lt;script&gt;/);
});
test('quoted JSON and assignment credentials cannot enter either handoff file',t=>{
 const secret='SYNTHETIC_PRIVATE_VALUE_WITH_SPACES 012345';
 for(const summary of [JSON.stringify({api_key:secret}),JSON.stringify({password:secret}),`'secret': '${secret}'`,`apiKey="${secret}"`]){
  const dir=root(t),session=fixture();session.checkpoints[0].summary=summary;
  for(const file of exportSessionHandoff(dir,session).files)assert.equal(fs.readFileSync(path.join(dir,file.path),'utf8').includes(secret),false);
 }
});
test('credential-shaped identifiers fail before a handoff directory is created',t=>{
 const dir=root(t),session=fixture();session.companyId='github_pat_synthetic_credential_012345';
 assert.throws(()=>exportSessionHandoff(dir,session));assert.equal(fs.existsSync(path.join(dir,'.donna')),false);
});
test('handoff commit pins accept only complete SHA-1 or SHA-256 object IDs',t=>{
 for(const length of [41,63]){const session=fixture();session.version.commit='a'.repeat(length);assert.throws(()=>exportSessionHandoff(root(t),session));}
});
test('handoff receipts bind exact on-disk bytes and preserve private file modes',t=>{
 const dir=root(t),session=fixture(),result=exportSessionHandoff(dir,session);
 for(const receipt of result.files){const file=path.join(dir,receipt.path),bytes=fs.readFileSync(file);assert.equal(receipt.bytes,bytes.length);assert.equal(receipt.sha256,crypto.createHash('sha256').update(bytes).digest('hex'));if(process.platform!=='win32')assert.equal(fs.statSync(file).mode&0o777,0o600);}
 assert.deepEqual(exportSessionHandoff(dir,session).files,result.files);
});
test('identical replay bytes behind symbolic or hard links are rejected and preserved',t=>{
 for(const kind of ['symbolic','hard']){
  const dir=root(t),session=fixture(),result=exportSessionHandoff(dir,session),file=path.join(dir,result.files[0].path),bytes=fs.readFileSync(file),alias=path.join(dir,'existing-evidence.json');
  fs.renameSync(file,alias);if(kind==='symbolic')fs.symlinkSync(alias,file);else fs.linkSync(alias,file);
  assert.throws(()=>exportSessionHandoff(dir,session),/preserved/);assert.deepEqual(fs.readFileSync(alias),bytes);
 }
});
