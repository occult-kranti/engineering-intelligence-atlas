import { describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { previewJobReferences } from '../src/main/jobReferencePreview';
import type { OfficeResult } from '../src/shared/office';

const job = {id:'job',companyId:'co',departmentId:null,officeId:'of'};
const body='private charter text';
const row = {id:'doc',companyId:'co',createdAt:'2025-01-01T00:00:00Z',artifactUri:'daftar-job-reference:v1:company',summary:JSON.stringify({kind:'daftar-job-reference',schemaVersion:1,companyId:'co',departmentId:null,version:'1',source:'private source locator',body,sha256:createHash('sha256').update(body).digest('hex'),expiresAt:'2099-01-01T00:00:00Z'})};
const snap = (jobs = [job], knowledge = [row]) => ({ok:true,snapshot:{jobs,knowledge,departments:[]}} as unknown as OfficeResult);
describe('local job reference preflight',()=>{
 it('reads the actual job and returns provenance metadata only',async()=>{
  const out=await previewJobReferences('job',async()=>snap());
  expect(out).toMatchObject({status:'ready',documents:[{recordId:'doc',scope:'company',version:'1'}]});
  expect(JSON.stringify(out)).not.toContain('private');
 });
 it('does not trust renderer scope or ambiguous jobs',async()=>{
  const read=vi.fn(async()=>snap([job,job]));
  expect(await previewJobReferences({jobId:'job',companyId:'other'},read)).toMatchObject({status:'unavailable'});
  expect(read).not.toHaveBeenCalled();
  expect(await previewJobReferences('job',read)).toMatchObject({status:'unavailable'});
 });
 it('mirrors runtime missing-department selection safely',async()=>{
  const out=await previewJobReferences('job',async()=>snap([{...job,departmentId:'other'} as never]));
  expect(out).toMatchObject({status:'blocked',reason:'department reference wrong-scope.'});
 });
});
