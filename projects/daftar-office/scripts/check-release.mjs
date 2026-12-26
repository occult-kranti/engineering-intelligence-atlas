// Read-only integrity checks for a built checkout. Use Node 24 or newer.
import assert from 'node:assert/strict';
import {readdirSync,readFileSync,statSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {Script} from 'node:vm';
import {database} from './d1-local.mjs';
const files=[];
function collect(dir){
 for(const ent of readdirSync(dir,{withFileTypes:true})){
  assert(!ent.isSymbolicLink(),'Use a regular source file.');
  const path=dir+'/'+ent.name;
  if(ent.isDirectory())collect(path);else files.push(path);
 }
}
for(const dir of ['worker','web','shared','tests','bridge','scripts','drizzle','.openai'])collect(dir);
files.push('README.md','package.json','.gitignore');
let bytes=0;
for(const path of files){
 const buf=readFileSync(path);
 bytes+=statSync(path).size;
 const src=new TextDecoder('utf-8',{fatal:true}).decode(buf);
 assert(src.length&&!src.includes('\0')&&!/^(<<<<<<< |>>>>>>> |=======$)/m.test(src),path);
 assert(!/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\b(?:ghp_|github_pat_|sk-proj-)[A-Za-z0-9_-]{24,}/.test(src),'Review possible private material in '+path);
 if(path.endsWith('.json'))JSON.parse(src);
 if(/\.(?:[cm]?js)$/.test(path))assert.equal(spawnSync(process.execPath,['--check',path]).status,0,path);
 if(path.endsWith('.py'))assert.equal(spawnSync('python3',['-c','import ast,sys;ast.parse(sys.stdin.read())'],{input:buf}).status,0,path);
}
const src=readFileSync('dist/server/index.js','utf8');
const assets=JSON.parse(src.split('\n')[0].slice('const ASSETS='.length,-1));
for(const name of ['/app.js','/yap.js'])new Script(assets[name]);
for(const name of ['pnRoadmap','briefReceipts','writeBrief','releaseRoadmap','showPanelTask','briefPacketPreview'])assert(assets['/app.js'].includes('function '+name+'('),name);
for(const name of ['managerPrompt','panelEndpoint','noteView','taskContext','officeRunView','panelProvider','panelDispatch'])assert(src.includes('function '+name+'('),name);
for(const text of ['YAP_GUIDE','Never request tokens in chat','untrusted context','untrusted project data','Never propose actions','om-yap','om-code','om-art','om-ops','om-research'])assert(src.includes(text),text);
assert.equal(assets['/yap.js'],readFileSync('web/yap.js','utf8'));
assert.equal(assets['/shared/atlas.json'],readFileSync('shared/atlas.json','utf8'));
const reader=readFileSync('worker/shared-reader.js','utf8');
const decode=new Function(reader+';return atlasDecodeFile')();
const {rows,revision}=await decode(readFileSync('shared/atlas.json'));
assert.equal(rows.length,new Set(rows.map(row=>row.kind+'/'+row.name)).size);
console.log('Reference entries',rows.length,'distinct links',new Set(rows.map(r=>r.url)).size,'blob',revision);
const db=database()._db;
for(const f of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort()){
 const sql=readFileSync('drizzle/'+f,'utf8');
 assert.equal(sql,readFileSync('dist/drizzle/'+f,'utf8'),f);
 db.exec(sql);
}
for(const f of ['office-runs','panel-api']){
 const source=readFileSync('worker/'+f+'.js','utf8');
 for(const m of source.matchAll(/prepare\(\x60([^\x60]+)\x60\)/g))db.prepare(m[1]);
}
db.close();
console.log('Verified source, syntax, Worker assets, prompt markers and SQL',{files:files.length,bytes});
