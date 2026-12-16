import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import type { JobKind, JobRecord, JobStatus } from '../shared/contract';
import { safeDirectory, openRegularFile } from './paths';

export const MAX_COMPLETED_JOBS = 1000;
export const MAX_ACTIVE_JOBS = 64;
const MAX_LOG_BYTES = 1024 * 1024;
const MAX_LOG_FILES = 4;
const terminal = (status: JobStatus): boolean => status === 'succeeded' || status === 'failed' || status === 'cancelled';
const boundedText = (value: string): string => value.slice(0, 1000);

/**
 * Bounded job history with append-only JSONL segments (four 1 MiB files).
 *
 * The log contains only whitelisted, bounded fields. Callers must sanitize
 * errors before passing them here; a field whitelist is not secret redaction.
 */
export class JobManager extends EventEmitter {
  private jobs = new Map<string, JobRecord>();
  private controllers = new Map<string, AbortController>();
  private completed = new Set<string>();
  private readonly logPath: string | null;

  constructor(logDir?: string) {
    super();
    if (logDir) {
      this.logPath = path.join(safeDirectory(logDir, '', true).path, 'jobs.jsonl');
    } else {
      this.logPath = null;
    }
  }

  createJob(kind: JobKind, detail: string): { job: JobRecord; signal: AbortSignal } {
    if (this.controllers.size >= MAX_ACTIVE_JOBS) throw new Error(`At most ${MAX_ACTIVE_JOBS} jobs may be active. Cancel or finish a job before starting another.`);
    const now = new Date().toISOString();
    const job: JobRecord = {
      id: crypto.randomUUID(),
      kind,
      status: 'pending',
      progress: null,
      detail: boundedText(detail),
      error: null,
      createdAt: now,
      updatedAt: now,
    };
    this.jobs.set(job.id, job);
    const controller = new AbortController();
    this.controllers.set(job.id, controller);
    this.appendLog({ ts: now, jobId: job.id, kind, event: 'created', detail });
    this.emitChanged(job);
    return { job: { ...job }, signal: controller.signal };
  }

  update(jobId: string, patch: { status?: JobStatus; progress?: number | null; detail?: string }): void {
    const job = this.jobs.get(jobId);
    if (!job || terminal(job.status)) return;
    if (patch.status !== undefined && terminal(patch.status)) { this.finish(jobId, patch.status as 'succeeded' | 'failed' | 'cancelled'); return; }
    if (patch.status !== undefined) job.status = patch.status;
    if (patch.progress !== undefined) job.progress = patch.progress;
    if (patch.detail !== undefined) job.detail = boundedText(patch.detail);
    job.updatedAt = new Date().toISOString();
    this.appendLog({
      ts: job.updatedAt,
      jobId: job.id,
      kind: job.kind,
      event: 'updated',
      status: job.status,
      progress: job.progress,
      detail: job.detail,
    });
    this.emitChanged(job);
  }

  finish(jobId: string, status: 'succeeded' | 'failed' | 'cancelled', error?: string): void {
    const job = this.jobs.get(jobId);
    if (!job || terminal(job.status)) return;
    if (status === 'succeeded' && this.controllers.get(jobId)?.signal.aborted) status = 'cancelled';
    job.status = status;
    job.error = error === undefined ? null : boundedText(error);
    job.updatedAt = new Date().toISOString();
    this.appendLog({
      ts: job.updatedAt,
      jobId: job.id,
      kind: job.kind,
      event: 'finished',
      status,
      error: job.error,
    });
    this.controllers.delete(jobId);
    this.completed.add(jobId);
    while (this.completed.size > MAX_COMPLETED_JOBS) {
      const oldest = this.completed.values().next().value!;
      this.completed.delete(oldest);
      this.jobs.delete(oldest);
    }
    this.emitChanged(job);
  }

  cancel(jobId: string): { ok: boolean; error?: string } {
    const job = this.jobs.get(jobId);
    if (!job) return { ok: false, error: 'unknown job id' };
    if (job.status === 'succeeded' || job.status === 'failed' || job.status === 'cancelled') {
      return { ok: false, error: `job already ${job.status}` };
    }
    const controller = this.controllers.get(jobId);
    if (controller) {
      controller.abort(new Error('cancelled by user'));
      return { ok: true };
    }
    // Job exists but has no live controller (e.g. pending bookkeeping):
    this.finish(jobId, 'cancelled');
    return { ok: true };
  }

  list(jobId?: string): JobRecord[] {
    if (jobId) {
      const job = this.jobs.get(jobId);
      return job ? [{ ...job }] : [];
    }
    return [...this.jobs.values()].map((j) => ({ ...j }));
  }

  private emitChanged(job: JobRecord): void {
    this.emit('job', { ...job });
  }

  private appendLog(entry: Record<string, unknown>): void {
    if (!this.logPath) return;
    // Whitelisted fields only; provider adapters sanitize credential errors.
    const safe = {
      ts: String(entry.ts ?? ''),
      jobId: String(entry.jobId ?? ''),
      kind: String(entry.kind ?? ''),
      event: String(entry.event ?? ''),
      ...(entry.status !== undefined ? { status: String(entry.status) } : {}),
      ...(entry.progress !== undefined && entry.progress !== null
        ? { progress: Number(entry.progress) }
        : {}),
      ...(entry.detail !== undefined ? { detail: String(entry.detail).slice(0, 500) } : {}),
      ...(entry.error !== undefined && entry.error !== null
        ? { error: String(entry.error).slice(0, 500) }
        : {}),
    };
    try {
      const directory = safeDirectory(path.dirname(this.logPath));
      const line = JSON.stringify(safe) + '\n';
      let size = 0;
      try { const fd = openRegularFile(this.logPath); try { size = fs.fstatSync(fd).size; } finally { fs.closeSync(fd); } }
      catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
      if (size + Buffer.byteLength(line, 'utf8') > MAX_LOG_BYTES) {
        for (let index = MAX_LOG_FILES - 1; index >= 1; index--) {
          const target = `${this.logPath}.${index}`;
          try { const fd = openRegularFile(target); fs.closeSync(fd); }
          catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
          const source = index === 1 ? this.logPath : `${this.logPath}.${index - 1}`;
          try { const fd = openRegularFile(source); fs.closeSync(fd); directory.assertUnchanged(); fs.renameSync(source, target); }
          catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
        }
      }
      directory.assertUnchanged();
      const fd = openRegularFile(this.logPath, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_APPEND);
      try { directory.assertUnchanged(); fs.writeFileSync(fd, line, 'utf8'); } finally { fs.closeSync(fd); }
    } catch {
      // Logging must never crash the job pipeline.
    }
  }
}
