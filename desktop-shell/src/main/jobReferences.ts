import { createHash } from 'node:crypto';
import type { OfficeJob, OfficeSnapshot } from '../shared/office';

const prefix = 'daftar-job-reference:';
const id = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,119}$/;
const digest = (body:string) => createHash('sha256').update(body, 'utf8').digest('hex');
const canonicalUtc = (value:unknown):number|null => {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value)) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) && new Date(ms).toISOString() === value.replace(/(\d\d:\d\d:\d\d)Z$/, '$1.000Z') ? ms : null;
};
export const isJobReference = (record:{ artifactUri?:string }) => typeof record.artifactUri === 'string' && record.artifactUri.trimStart().toLowerCase().startsWith(prefix);
export class JobReferenceError extends Error {
  constructor(public readonly reason: 'missing'|'expired'|'invalid'|'wrong-scope'|'ambiguous', public readonly scope:'company'|'department') {
    super(`Required ${scope} job reference is ${reason}. Refresh the saved reference before dispatch. No provider request was sent.`);
  }
}
type AdmittedJob = Pick<OfficeJob,'companyId'|'departmentId'|'officeId'>;
type Document = { recordId:string; scope:'company'|'department'; scopeId:string; version:string; source:string; createdAt:string; expiresAt:string; sha256:string; body:string };
type Packet = { status:'legacy-unconfigured'|'ready'; documents:Document[] };

/** Pure selection over trusted, admitted job scope. Nothing is fetched or granted. */
export function selectJobReferences(job:AdmittedJob,snapshot:Pick<OfficeSnapshot,'knowledge'|'departments'>,asOf:string):Packet {
  const relevant = snapshot.knowledge.filter(r=>r.companyId===job.companyId && isJobReference(r));
  if (!relevant.length) return {status:'legacy-unconfigured',documents:[]};
  const now=canonicalUtc(asOf);
  if(now===null)throw new JobReferenceError('invalid','company');
  if(job.departmentId!==null && !snapshot.departments.some(d=>d.id===job.departmentId&&d.companyId===job.companyId&&d.officeId===job.officeId&&d.status==='active'))throw new JobReferenceError('wrong-scope','department');
  const expected:Array<{scope:'company'|'department';scopeId:string;uri:string}>=[{scope:'company',scopeId:job.companyId,uri:prefix+'v1:company'}];
  if(job.departmentId!==null)expected.push({scope:'department',scopeId:job.departmentId,uri:prefix+'v1:department:'+job.departmentId});
  return {status:'ready',documents:expected.map(({scope,scopeId,uri})=>{
    const rows=relevant.filter(r=>r.artifactUri===uri);
    if(!rows.length)throw new JobReferenceError('missing',scope);
    if(rows.some(r=>canonicalUtc(r.createdAt)===null))throw new JobReferenceError('invalid',scope);
    const active=rows.filter(r=>canonicalUtc(r.createdAt)!<=now).sort((a,b)=>canonicalUtc(b.createdAt)!-canonicalUtc(a.createdAt)!);
    if(!active.length)throw new JobReferenceError('missing',scope);
    if(active.length>1&&canonicalUtc(active[0]!.createdAt)===canonicalUtc(active[1]!.createdAt))throw new JobReferenceError('ambiguous',scope);
    const row=active[0]!;
    if(!id.test(row.id)||relevant.filter(r=>r.id===row.id).length!==1||Buffer.byteLength(row.summary,'utf8')>3900)throw new JobReferenceError('invalid',scope);
    let value:Record<string,unknown>;
    try {const parsed:unknown=JSON.parse(row.summary);if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw Error();value=parsed as Record<string,unknown>;}catch{throw new JobReferenceError('invalid',scope);}
    const {companyId,departmentId,version,source,body,sha256,expiresAt}=value;
    if(companyId!==job.companyId||departmentId!==(scope==='company'?null:scopeId))throw new JobReferenceError('wrong-scope',scope);
    const expiry=canonicalUtc(expiresAt);
    if(value.kind!=='daftar-job-reference'||value.schemaVersion!==1||typeof version!=='string'||!id.test(version)||typeof source!=='string'||!source.trim()||source.length>300||typeof body!=='string'||!body.trim()||typeof sha256!=='string'||digest(body)!==sha256||typeof expiresAt!=='string'||expiry===null||expiry<=canonicalUtc(row.createdAt)!)throw new JobReferenceError('invalid',scope);
    if(expiry<=now)throw new JobReferenceError('expired',scope);
    return {recordId:row.id,scope,scopeId,version,source,createdAt:row.createdAt,expiresAt,sha256,body};
  })};
}
