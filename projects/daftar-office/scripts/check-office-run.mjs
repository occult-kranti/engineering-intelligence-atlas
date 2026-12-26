// Read an authorized Agent panels export from stdin. No service access or writes.
// Recompute each receipt with the same ordered message fields used on submission.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const inputs=JSON.parse(readFileSync(0,'utf8'));
const boards=Array.isArray(inputs)?inputs:[inputs];
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const seen=new Set();
const work=[];
let reviews=0;
for(const {workspaceId,officeRun:run} of boards){
 assert(workspaceId&&run?.id&&run.jobs?.length,'Choose a board with office reports.');
 for(const j of run.jobs){
  assert(!seen.has(j.id),'Duplicate assignment');
  seen.add(j.id);
  for(const field of ['delivery','review']){
   const row=j[field];
   if(!row)continue;
   const {agent,body,next}=row;
   assert(agent&&body&&next,'Partial receipt');
   const message={agent,body,next};
   if(field==='review'){
    assert.equal(row.input,j.delivery?.hash);
    assert.notEqual(agent,j.delivery.agent);
    assert(['changes','accepted'].includes(row.outcome)&&j.stage===row.outcome);
    Object.assign(message,{input:row.input,outcome:row.outcome});
    reviews++;
   }
   work.push([[workspaceId,run.id,j.id,message],row.hash]);
  }
  assert(j.stage===(j.review?.outcome||(j.delivery?'review':'assigned')),'Inconsistent assignment stage');
 }
}
function check(){
 for(const [tuple,digest] of work)assert.equal(hash(tuple),digest,'Receipt did not match the saved message.');
}
check();
console.log({boards:boards.length,assignments:seen.size,receipts:work.length,reviews});
if(process.argv.includes('--memory')){
 assert(global.gc,'Run with --expose-gc');
 assert(work.length,'Choose a board with returned messages.');
 for(let n=0;n<200;n++)check();
 const samples=[];
 for(let i=0;i<=1000;i++){
  if(i)check();
  if(i%100)continue;
  await new Promise(r=>setImmediate(r));
  global.gc();
  const {heapUsed,arrayBuffers,rss}=process.memoryUsage();
  samples.push({pass:i,heapUsed,arrayBuffers,rss});
 }
 console.table(samples);
}
