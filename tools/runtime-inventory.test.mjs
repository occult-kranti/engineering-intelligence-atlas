import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {listVastInstances,readVastKey,parseNvidiaInventory} from './runtime-inventory.mjs';
const key='synthetic_read_only_key_0123456789';
const row=id=>({id,actual_status:'running',gpu_name:'Synthetic GPU',num_gpus:1,gpu_ram:24576,dph_total:0.25,extra_env:[['SECRET','private']],onstart:'DO NOT EXECUTE',jupyter_token:'PRIVATE'});
const page=(rows,total=rows.length,next=null)=>({success:true,instances_found:rows.length,total_instances:total,next_token:next,instances:rows});
const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json'}});
test('Vast inventory uses only the exact official GET endpoint and an explicit safe projection',async()=>{
 const calls=[];const result=await listVastInstances({apiKey:key,fetchImpl:async(url,options)=>{calls.push({url:new URL(url),options});return response(page([row(2)]));}});
 assert.equal(result.complete,true);assert.equal(result.readOnly,true);assert.equal(result.instances[0].gpuRamMB,24576);
 assert.equal(calls[0].url.origin,'https://console.vast.ai');assert.equal(calls[0].url.pathname,'/api/v1/instances');assert.equal(calls[0].options.method,'GET');assert.equal(calls[0].options.redirect,'error');assert.equal(calls[0].options.headers.Authorization,'Bearer '+key);
 for(const secret of ['extra_env','onstart','jupyter_token','PRIVATE',key])assert.equal(JSON.stringify(result).includes(secret),false);
 assert.deepEqual(JSON.parse(calls[0].url.searchParams.get('select_cols')),['id','actual_status','gpu_name','num_gpus','gpu_ram','dph_total']);
});
test('keyset pages reconcile totals and never repeat account mutations',async()=>{
 const calls=[];const result=await listVastInstances({apiKey:key,fetchImpl:async url=>{calls.push(url);return response(calls.length===1?page([row(1)],2,'next-cursor'):page([row(2)],2));}});
 assert.equal(result.instances.length,2);assert.equal(new URL(calls[1]).searchParams.get('after_token'),'next-cursor');
});
test('repeated cursors, duplicate ids, changed totals and missing last page fail closed',async()=>{
 for(const pages of [[page([row(1)],3,'same'),page([row(2)],3,'same')],[page([row(1)],2,'next'),page([row(1)],2)],[page([row(1)],2,'next'),page([row(2)],3)],[page([row(1)],2)]]){
  let calls=0;await assert.rejects(listVastInstances({apiKey:key,fetchImpl:async()=>response(pages[calls++])}));assert.ok(calls<=2);
 }
});
test('bounded pagination cannot label a partial inventory complete',async()=>{
 await assert.rejects(listVastInstances({apiKey:key,maxPages:1,fetchImpl:async()=>response(page([row(1)],2,'next'))}),e=>e.code==='INCOMPLETE_INVENTORY');
});
test('access and rate-limit failures are redacted and are never retried',async()=>{
 for(const status of [401,403,429,500]){let count=0;await assert.rejects(listVastInstances({apiKey:key,fetchImpl:async()=>{count++;return response({secret:key,error:'PRIVATE ERROR'},status);}}),e=>!e.message.includes(key)&&!e.message.includes('PRIVATE ERROR'));assert.equal(count,1);}
});
test('oversized bodies, malformed JSON and redirect metadata are rejected',async()=>{
 for(const fetchImpl of [async()=>response({x:'x'.repeat(262145)}),async()=>new Response('{invalid'),async()=>({ok:true,redirected:true,body:null})])await assert.rejects(listVastInstances({apiKey:key,fetchImpl}));
});
test('inventory deadline aborts the underlying request and does not retry',async()=>{
 let count=0,aborted=false;await assert.rejects(listVastInstances({apiKey:key,timeoutMs:10,fetchImpl:async(_url,{signal})=>{count++;return new Promise((_,reject)=>signal.addEventListener('abort',()=>{aborted=true;reject(new Error('PRIVATE '+key));},{once:true}));}}),e=>e.code==='TIMEOUT');assert.equal(count,1);assert.equal(aborted,true);
});
test('API key import is private, bounded, and refuses symbolic or hard links',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'inventory-key-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));const file=path.join(dir,'key');fs.writeFileSync(file,key,{mode:0o600});assert.equal(readVastKey(file),key);
 const link=path.join(dir,'link');fs.symlinkSync(file,link);assert.throws(()=>readVastKey(link));fs.linkSync(file,path.join(dir,'hardlink'));assert.throws(()=>readVastKey(file));assert.throws(()=>readVastKey('relative'));
});
test('NVIDIA read-only CSV reports exact units and rejects inconsistent or excessive metrics',()=>{
 assert.deepEqual(parseNvidiaInventory('0, Synthetic GPU, 24576, 4096, 5\n'),[{index:0,name:'Synthetic GPU',memoryTotalMiB:24576,memoryUsedMiB:4096,utilizationPercent:5}]);
 for(const csv of ['0,GPU,10,11,5','0,GPU,10,2,101','0,GPU,NaN,2,5','0,GPU,10,2,5\n0,GPU,10,2,5','a'.repeat(65537)])assert.throws(()=>parseNvidiaInventory(csv));
 assert.deepEqual(parseNvidiaInventory(''),[]);
});

async function settleWithin(operation, milliseconds=60) {
 let timer;
 try { return await Promise.race([operation.then(()=>({code:'SUCCEEDED'}),error=>({code:error.code})),new Promise(resolve=>{timer=setTimeout(()=>resolve({code:'HARNESS_DEADLINE'}),milliseconds);})]); }
 finally { clearTimeout(timer); }
}
test('inventory enforces its deadline even when an injected fetch ignores abort',async()=>{
 let release,signal;
 const operation=listVastInstances({apiKey:key,timeoutMs:10,fetchImpl:async(_url,options)=>{signal=options.signal;return new Promise(resolve=>{release=resolve;});}});
 const observed=await settleWithin(operation);
 release(response(page([])));await operation.catch(()=>{});
 assert.equal(signal.aborted,true);assert.equal(observed.code,'TIMEOUT');
});
test('inventory deadline cancels a stalled response body after headers arrive',async()=>{
 let streamController,cancelled=false;
 const operation=listVastInstances({apiKey:key,timeoutMs:10,fetchImpl:async()=>new Response(new ReadableStream({start(controller){streamController=controller;controller.enqueue(Buffer.from(JSON.stringify(page([]))));},cancel(){cancelled=true;}}))});
 const observed=await settleWithin(operation);
 if(!cancelled)streamController.close();await operation.catch(()=>{});
 assert.equal(observed.code,'TIMEOUT');assert.equal(cancelled,true);
});
test('oversized inventory rejection does not wait for upstream cancellation to settle',async()=>{
 let releaseCancellation,cancelled=false;
 const operation=listVastInstances({apiKey:key,timeoutMs:20,fetchImpl:async()=>new Response(new ReadableStream({start(controller){controller.enqueue(new Uint8Array(262145));},cancel(){cancelled=true;return new Promise(resolve=>{releaseCancellation=resolve;});}}))});
 const observed=await settleWithin(operation);
 releaseCancellation?.();await operation.catch(()=>{});
 assert.equal(observed.code,'RESPONSE_LIMIT');assert.equal(cancelled,true);
});
test('the exact inventory credential cannot be reflected through projected metadata',async()=>{
 const result=await listVastInstances({apiKey:key,fetchImpl:async()=>response(page([{...row(1),actual_status:key,gpu_name:'GPU '+key}]))});
 assert.equal(JSON.stringify(result).includes(key),false);
});
test('local GPU indices are canonical safe integers without numeric aliases',()=>{
 for(const index of ['01','9007199254740992','9'.repeat(400)])assert.throws(()=>parseNvidiaInventory(`${index},GPU,10,2,5`));
 assert.throws(()=>parseNvidiaInventory('01,GPU,10,2,5\n1,GPU,10,2,5'));
});
