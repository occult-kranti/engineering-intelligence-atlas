import { JobReferenceError, selectJobReferences } from './jobReferences';
import type { JobReferencePreview, OfficeResult } from '../shared/office';

export async function previewJobReferences(jobId: unknown, read: () => Promise<OfficeResult>): Promise<JobReferencePreview> {
  const now = () => new Date().toISOString();
  if (typeof jobId !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,119}$/.test(jobId))
    return {status:'unavailable', asOf:now(), reason:'Job unavailable.'};
  const result = await read();
  const asOf = now();
  const snapshot = result.ok ? result.snapshot : null;
  const jobs = snapshot?.jobs.filter(job => job.id === jobId);
  if (!snapshot || jobs?.length !== 1)
    return {status:'unavailable', asOf, reason:'Job unavailable.'};
  try {
    const packet = selectJobReferences(jobs[0]!, snapshot, asOf);
    return {status:packet.status, asOf, documents:packet.documents.map(
      ({recordId, scope, scopeId, version, expiresAt, sha256}) => ({recordId, scope, scopeId, version, expiresAt, sha256})
    )};
  } catch (error) {
    if (error instanceof JobReferenceError) return {status:'blocked', asOf, reason:error.scope + ' reference ' + error.reason + '.'};
    return {status:'unavailable', asOf, reason:'Reference selection unavailable.'};
  }
}
