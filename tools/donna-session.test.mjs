import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

// Exercise the unmodified CLI bytes in a disposable project. Only the durable
// ControlSessions boundary is mocked; no native process, Git remote or provider
// is used. A marker records whether the CLI attempted to create a grant.
function fixture(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'donna-owner-cli-'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const source=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
 for(const name of ['tools/donna-session.mjs','tools/session-handoff.mjs','tools/daftar-runtime-mcp.mjs','tools/atlas-mcp.mjs','headless-runtime/contract.mjs']){
  const target=path.join(root,name);fs.mkdirSync(path.dirname(target),{recursive:true});fs.copyFileSync(path.join(source,name),target);
 }
 const compiled=path.join(root,'desktop-shell/dist/main');fs.mkdirSync(compiled,{recursive:true});
 fs.writeFileSync(path.join(compiled,'controlSessions.js'),`const fs=require('node:fs');const path=require('node:path');
 exports.ControlSessions=class {
  constructor({directory}){this.directory=directory;}
  open(input){fs.writeFileSync(path.join(this.directory,'grant-created.json'),JSON.stringify(input));return{ok:true,session:{id:input.id}};}
  tokenFileForOwner(id){return path.join(this.directory,id+'.token');}
  snapshot(){return{ok:true,sessions:[]};}
 };
 `);
 const directory=path.join(root,'private');fs.mkdirSync(directory,{mode:0o700});
 const request=path.join(root,'request.json');fs.writeFileSync(request,JSON.stringify({id:'synthetic-session'}));
 const run=(operation,origin)=>spawnSync(process.execPath,[path.join(root,'tools/donna-session.mjs'),operation,...(operation==='open'?[request]:[])],{encoding:'utf8',timeout:2000,maxBuffer:65536,env:{DAFTAR_SESSION_DIR:directory,DAFTAR_RUNTIME_URL:origin}});
 return{directory,run};
}

test('invalid runtime connection configuration fails before opening a session grant',t=>{
 const f=fixture(t),result=f.run('open','http://nonloopback.invalid/path');
 assert.equal(result.status,1);assert.equal(result.stdout,'');
 assert.equal(fs.existsSync(path.join(f.directory,'grant-created.json')),false);
});
test('valid connection configuration opens once and exposes only a scoped token-file reference',t=>{
 const f=fixture(t),result=f.run('open','http://127.0.0.1:8788');
 assert.equal(result.status,0);assert.equal(result.stderr,'');
 const reply=JSON.parse(result.stdout);
 assert.equal(reply.connection.env.DAFTAR_RUNTIME_URL,'http://127.0.0.1:8788');assert.equal(reply.connection.env.DAFTAR_CONTROL_MODE,'scoped');
 assert.equal(reply.connection.env.DAFTAR_CONTROL_TOKEN_FILE,path.join(f.directory,'synthetic-session.token'));
 assert.equal(fs.existsSync(path.join(f.directory,'grant-created.json')),true);
});
test('offline owner status does not require a valid network connection setting',t=>{
 const f=fixture(t),result=f.run('status','invalid-unneeded-origin');
 assert.equal(result.status,0);assert.deepEqual(JSON.parse(result.stdout),{ok:true,sessions:[]});
 assert.equal(fs.existsSync(path.join(f.directory,'grant-created.json')),false);
});
