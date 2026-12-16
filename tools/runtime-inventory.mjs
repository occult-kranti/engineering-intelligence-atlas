#!/usr/bin/env node
/** Read existing GPU inventory only. No rental, start, stop, delete or shell API. */
import fs from 'node:fs';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
const execute=promisify(execFile);
const ORIGIN='https://console.vast.ai';
const COLUMNS=['id','actual_status','gpu_name','num_gpus','gpu_ram','dph_total'];
export class InventoryError extends Error {constructor(code,message){super(message);this.code=code;}}
const fail=(code,message)=>{throw new InventoryError(code,message);};
export function readVastKey(file){
  if(typeof file!=='string'||!path.isAbsolute(file)||file.includes('\0'))fail('PRIVATE_KEY_REQUIRED','Set VAST_API_KEY_FILE to an absolute private regular file.');
  let fd;
  try{
    fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
    const stat=fs.fstatSync(fd);
    if(!stat.isFile()||stat.nlink!==1||stat.size<16||stat.size>514||(process.platform!=='win32'&&![0o400,0o600].includes(stat.mode&0o777)))throw new Error();
    const buf=Buffer.alloc(515),n=fs.readSync(fd,buf,0,buf.length,0),key=buf.subarray(0,n).toString('utf8');
    if(n!==stat.size||!/^[A-Za-z0-9_-]{16,512}(?:\r?\n)?$/.test(key))throw new Error();
    return key.trim();
  }catch{fail('PRIVATE_KEY_REQUIRED','The API key file must be a bounded private regular file without symlink or hardlink aliases.');}
  finally{if(fd!==undefined)fs.closeSync(fd);}
}
async function boundedJson(response,signal,limit=262144){
  if(!response.body)fail('INVALID_RESPONSE','Inventory response has no body.');
  const reader=response.body.getReader(),chunks=[];let bytes=0;
  const cancel=()=>{void reader.cancel().catch(()=>{});};
  signal.addEventListener('abort',cancel,{once:true});
  try{for(;;){if(signal.aborted){cancel();fail('TIMEOUT','Inventory request timed out.');}const {done,value}=await reader.read();if(signal.aborted)fail('TIMEOUT','Inventory request timed out.');if(done)break;bytes+=value.byteLength;if(bytes>limit){cancel();fail('RESPONSE_LIMIT','Inventory response exceeds its bound.');}chunks.push(Buffer.from(value));}
    return JSON.parse(Buffer.concat(chunks,bytes).toString('utf8'));
  }catch(error){if(signal.aborted)fail('TIMEOUT','Inventory request timed out.');if(error instanceof InventoryError)throw error;fail('INVALID_RESPONSE','Inventory response is not valid bounded JSON.');}
  finally{signal.removeEventListener('abort',cancel);reader.releaseLock();}
}
const nullableNumber=(value,maximum)=>value===null?null:typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=maximum?value:fail('INVALID_RESPONSE','Inventory has an invalid numeric field.');
const label=(value,max)=>value===null?null:typeof value==='string'&&value.length<=max&&!/[\x00-\x1f\x7f]/.test(value)?value:fail('INVALID_RESPONSE','Inventory has an invalid metadata field.');
export async function listVastInstances({apiKey,fetchImpl=globalThis.fetch,maxPages=40,timeoutMs=20000}={}){
  if(typeof apiKey!=='string'||!/^[A-Za-z0-9_-]{16,512}$/.test(apiKey))fail('PRIVATE_KEY_REQUIRED','A valid private API credential is required.');
  if(typeof fetchImpl!=='function'||!Number.isSafeInteger(maxPages)||maxPages<1||maxPages>40||!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>30000)throw new TypeError('Invalid inventory limits');
  const controller=new AbortController(),instances=[],seenIds=new Set(),seenCursors=new Set();let cursor,total=null,timer;
  const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(new InventoryError('TIMEOUT','Inventory request timed out.'));},timeoutMs);});
  const cleanLabel=(value,max)=>{const result=label(value,max);return typeof result==='string'?result.split(apiKey).join('[credential omitted]'):result;};
  const operation=async()=>{
    for(let page=0;page<maxPages;page++){
      const url=new URL('/api/v1/instances',ORIGIN);url.searchParams.set('limit','25');url.searchParams.set('select_cols',JSON.stringify(COLUMNS));url.searchParams.set('order_by',JSON.stringify([{col:'id',dir:'asc'}]));if(cursor)url.searchParams.set('after_token',cursor);
      const response=await fetchImpl(url.href,{method:'GET',redirect:'error',signal:controller.signal,headers:{Authorization:'Bearer '+apiKey,Accept:'application/json'}});
      if(controller.signal.aborted){void response.body?.cancel().catch(()=>{});fail('TIMEOUT','Inventory request timed out.');}
      if(response.redirected||response.url&&new URL(response.url).origin!==ORIGIN){void response.body?.cancel().catch(()=>{});fail('REDIRECT_DENIED','Inventory redirects are not allowed.');}
      if(!response.ok){void response.body?.cancel().catch(()=>{});fail(response.status===401||response.status===403?'ACCESS_DENIED':response.status===429?'RATE_LIMITED':'UPSTREAM_FAILED','Inventory was not confirmed. No retry or infrastructure action was sent.');}
      const data=await boundedJson(response,controller.signal);
      if(data?.success!==true||!Array.isArray(data.instances)||data.instances.length>25||!Number.isSafeInteger(data.total_instances)||data.total_instances<0||data.total_instances>1000||data.instances_found!==data.instances.length)fail('INVALID_RESPONSE','Inventory pagination could not be verified.');
      if(total!==null&&total!==data.total_instances)fail('INVENTORY_CHANGED','Inventory changed during pagination. Review it before a fresh read.');total=data.total_instances;
      for(const row of data.instances){
        if(!row||!Number.isSafeInteger(row.id)||row.id<1||seenIds.has(row.id))fail('INVALID_RESPONSE','Inventory contains an invalid or duplicate instance id.');seenIds.add(row.id);
        instances.push({id:row.id,status:cleanLabel(row.actual_status,64),gpu:cleanLabel(row.gpu_name,160),gpuCount:nullableNumber(row.num_gpus,1024),gpuRamMB:nullableNumber(row.gpu_ram,16777216),hourlyUsd:nullableNumber(row.dph_total,100000)});
      }
      if(data.next_token===null){if(instances.length!==total)fail('INCOMPLETE_INVENTORY','The page totals do not reconcile.');return{ok:true,provider:'vastai',readOnly:true,complete:true,observedAt:new Date().toISOString(),instances};}
      if(typeof data.next_token!=='string'||!data.next_token.length||data.next_token.length>4096||seenCursors.has(data.next_token)||data.instances.length===0)fail('INVALID_RESPONSE','Inventory cursor did not advance.');
      seenCursors.add(data.next_token);cursor=data.next_token;
    }
    fail('INCOMPLETE_INVENTORY','Inventory exceeds the configured pagination bound. No partial result is labeled complete.');
  };
  try{return await Promise.race([operation(),deadline]);}
  catch(error){const timedOut=controller.signal.aborted;controller.abort();if(timedOut)fail('TIMEOUT','Inventory request timed out.');if(error instanceof InventoryError)throw error;fail('UPSTREAM_FAILED','Inventory was not confirmed. Credentials and upstream error bodies are omitted.');}
  finally{clearTimeout(timer);}
}
export function parseNvidiaInventory(csv){
  if(typeof csv!=='string'||Buffer.byteLength(csv)>65536)fail('INVALID_RESPONSE','GPU inventory exceeds its bound.');
  const rows=csv.trim()?csv.trim().split('\n'):[];if(rows.length>64)fail('INVALID_RESPONSE','Too many local GPUs.');const ids=new Set();
  return rows.map(line=>{const fields=line.split(',').map(s=>s.trim());if(fields.length!==5)fail('INVALID_RESPONSE','Local GPU output has an unexpected format.');const [index,name,total,used,util]=fields;
    const numericIndex=Number(index);if(!/^(?:0|[1-9]\d*)$/.test(index)||!Number.isSafeInteger(numericIndex)||ids.has(numericIndex))fail('INVALID_RESPONSE','Invalid local GPU index.');ids.add(numericIndex);
    const numbers=[total,used,util].map(x=>/^\d+(?:\.\d+)?$/.test(x)?Number(x):fail('INVALID_RESPONSE','Local GPU output has an unsupported numeric value.'));
    if(numbers[1]>numbers[0]||numbers[2]>100)fail('INVALID_RESPONSE','Local GPU metrics are inconsistent.');
    return{index:numericIndex,name:label(name,160),memoryTotalMiB:nullableNumber(numbers[0],16777216),memoryUsedMiB:nullableNumber(numbers[1],16777216),utilizationPercent:numbers[2]};});
}
export async function localGpuInventory(){
  const binary=process.platform==='win32'?path.join(process.env.SystemRoot||'C:\\Windows','System32','nvidia-smi.exe'):'/usr/bin/nvidia-smi';
  try{const {stdout}=await execute(binary,['--query-gpu=index,name,memory.total,memory.used,utilization.gpu','--format=csv,noheader,nounits'],{timeout:5000,maxBuffer:65536,windowsHide:true});return{ok:true,provider:'local-nvidia',readOnly:true,observedAt:new Date().toISOString(),gpus:parseNvidiaInventory(stdout)};}
  catch(error){if(error instanceof InventoryError)throw error;fail('GPU_UNAVAILABLE','A local NVIDIA driver inventory was not available at the system path. No GPU settings were changed.');}
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
  try{const args=process.argv.slice(2);if(args.length!==1||!['vastai','local'].includes(args[0]))throw new InventoryError('USAGE','Usage: node tools/runtime-inventory.mjs vastai|local. Vast uses VAST_API_KEY_FILE; choose a provider-scoped read-only API key.');const result=args[0]==='local'?await localGpuInventory():await listVastInstances({apiKey:readVastKey(process.env.VAST_API_KEY_FILE)});process.stdout.write(JSON.stringify(result,null,2)+'\n');}
  catch(error){process.stderr.write(JSON.stringify({ok:false,code:error instanceof InventoryError?error.code:'INVENTORY_FAILED',error:error instanceof InventoryError?error.message:'Inventory failed.'})+'\n');process.exitCode=1;}
}
