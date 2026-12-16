import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { Readable } from 'node:stream';
import { downloadFile, fetchFollowingRedirects, type FetchResponseLike } from '../src/main/downloads';
import { CredentialVault, type SafeStorageLike } from '../src/main/vault';
import { importCredentialFromFile } from '../src/main/credentialImport';
import { listProviderModels } from '../src/main/providers';
import { withGlobalBudget } from '../src/main/globalBudget';
import { JobManager, MAX_ACTIVE_JOBS, MAX_COMPLETED_JOBS } from '../src/main/jobs';
import { isSafeRepoFilePath } from '../src/main/paths';
import type { RunnerGenerateRequest } from '../src/main/projects';

const roots: string[] = [];
function fixture() { const root = fs.mkdtempSync(path.join(os.tmpdir(), 'daftar-security-')); roots.push(root); return root; }
afterEach(() => { vi.useRealTimers(); for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true }); });
const URL = 'https://huggingface.co/fixture/model/resolve/revision/file.bin';
const hash = (value: string) => crypto.createHash('sha256').update(value).digest('hex');
function response(body: unknown, status = 200, headers: Record<string, string> = {}): FetchResponseLike {
  return { status, ok: status >= 200 && status < 300, headers: { get: name => headers[name.toLowerCase()] ?? null }, body: typeof body === 'string' ? Readable.from([Buffer.from(body)]) : body, json: async () => null };
}
const options = (destPath: string) => ({ destPath, url: URL, expectedSizeBytes: 4, expectedSha256: hash('DATA'), fetchFn: async () => response('DATA') });
function storage(): SafeStorageLike {
  const key = crypto.randomBytes(32);
  return {
    isEncryptionAvailable: () => true,
    encryptString(text) {
      const iv = crypto.randomBytes(12), cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
      const content = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
      return Buffer.concat([iv, cipher.getAuthTag(), content]);
    },
    decryptString(blob) {
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, blob.subarray(0, 12));
      decipher.setAuthTag(blob.subarray(12, 28));
      return decipher.update(blob.subarray(28), undefined, 'utf8') + decipher.final('utf8');
    },
  };
}

describe('download filesystem, integrity, and lifecycle boundaries', () => {
  it('rejects device aliases, alternate streams, and normalized suffixes portably', () => {
    for (const name of ['weights:stream', 'NUL', 'sub/CON.txt', 'LPT1.bin', 'COM¹.txt', 'weights.', 'weights ', 'bad\tname']) expect(isSafeRepoFilePath(name)).toBe(false);
    expect(isSafeRepoFilePath('weights/model-00001-of-00004.safetensors')).toBe(true);
  });
  it.each(['symlink', 'hardlink'])('does not write through a %s partial', async kind => {
    const root = fixture(), dest = path.join(root, 'file'), victim = path.join(root, 'victim');
    fs.writeFileSync(victim, '');
    if (kind === 'symlink') fs.symlinkSync(victim, dest + '.part'); else fs.linkSync(victim, dest + '.part');
    await expect(downloadFile(options(dest))).rejects.toThrow();
    expect(fs.readFileSync(victim).length).toBe(0);
  });

  it('rejects an existing final link without reading or deleting its target', async () => {
    const root = fixture(), dest = path.join(root, 'file'), victim = path.join(root, 'victim');
    fs.writeFileSync(victim, 'DATA'); fs.symlinkSync(victim, dest);
    await expect(downloadFile(options(dest))).rejects.toThrow();
    expect(fs.readFileSync(victim, 'utf8')).toBe('DATA');
    expect(fs.lstatSync(dest).isSymbolicLink()).toBe(true);
  });

  it('detects a parent directory pivot during the network await', async () => {
    const root = fixture(), cache = path.join(root, 'cache'), outside = path.join(root, 'outside');
    fs.mkdirSync(cache); fs.mkdirSync(outside);
    await expect(downloadFile({ ...options(path.join(cache, 'file')), allowedRoot: cache, fetchFn: async () => {
      fs.renameSync(cache, path.join(root, 'original-cache')); fs.symlinkSync(outside, cache); return response('DATA');
    } })).rejects.toThrow(/changed/);
    expect(fs.readdirSync(outside)).toEqual([]);
  });

  it('stops an oversized stream before any out-of-budget bytes reach disk', async () => {
    const dest = path.join(fixture(), 'file'); let chunks = 0;
    const body = (async function* () { for (let i = 0; i < 64; i++) { chunks++; yield Buffer.alloc(65536); } })();
    await expect(downloadFile({ ...options(dest), expectedSizeBytes: 32768, expectedSha256: null, fetchFn: async () => response(body) })).rejects.toThrow(/exceeds/);
    expect(fs.statSync(dest + '.part').size).toBeLessThanOrEqual(32768);
    expect(chunks).toBeLessThan(64);
  });

  it('requires a matching range even when the catalog has no file hash', async () => {
    const dest = path.join(fixture(), 'file'); fs.writeFileSync(dest + '.part', 'AB');
    await expect(downloadFile({ ...options(dest), expectedSizeBytes: 6, expectedSha256: null, fetchFn: async () => response('ABCD', 206, { 'content-range': 'bytes 0-3/6' }) })).rejects.toThrow(/Content-Range/);
    expect(fs.readFileSync(dest + '.part', 'utf8')).toBe('AB');
    expect(fs.existsSync(dest)).toBe(false);
  });

  it('accepts 416 only with a complete partial and matching total', async () => {
    const dest = path.join(fixture(), 'file'); fs.writeFileSync(dest + '.part', 'DATA');
    await expect(downloadFile({ ...options(dest), fetchFn: async () => response(null, 416, { 'content-range': 'bytes */999' }) })).rejects.toThrow(/Unsatisfied/);
    const result = await downloadFile({ ...options(dest), fetchFn: async () => response(null, 416, { 'content-range': 'bytes */4' }) });
    expect(result.hashVerified).toBe(true);
  });

  it('cannot publish after cancellation from the final progress callback', async () => {
    const dest = path.join(fixture(), 'file'), controller = new AbortController();
    await expect(downloadFile({ ...options(dest), signal: controller.signal, onProgress: () => controller.abort() })).rejects.toThrow(/cancelled/);
    expect(fs.existsSync(dest)).toBe(false);
  });

  it('rejects pre-cancelled requests before fetching', async () => {
    const controller = new AbortController(); controller.abort(); const fetchFn = vi.fn(async () => response('DATA'));
    await expect(downloadFile({ ...options(path.join(fixture(), 'file')), signal: controller.signal, fetchFn })).rejects.toThrow(/cancelled/);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('releases locks and descriptors after repeated cancelled streams', async () => {
    const dest = path.join(fixture(), 'file');
    for (let index = 0; index < 25; index++) {
      const controller = new AbortController();
      await expect(downloadFile({ ...options(dest), signal: controller.signal, onProgress: () => controller.abort() })).rejects.toThrow(/cancelled/);
      expect(fs.existsSync(dest + '.download.lock')).toBe(false);
    }
    expect((await downloadFile(options(dest))).hashVerified).toBe(true);
  });

  it('admits only one simultaneous writer for the same destination', async () => {
    const dest = path.join(fixture(), 'file');
    const results = await Promise.allSettled(Array.from({ length: 20 }, () => downloadFile(options(dest))));
    expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1);
    expect(fs.readFileSync(dest, 'utf8')).toBe('DATA');
    expect(fs.existsSync(dest + '.download.lock')).toBe(false);
  });

  it('keeps an unexpected final file instead of overwriting it at publication', async () => {
    const dest = path.join(fixture(), 'file');
    await expect(downloadFile({ ...options(dest), onProgress: () => fs.writeFileSync(dest, 'KEEP') })).rejects.toThrow();
    expect(fs.readFileSync(dest, 'utf8')).toBe('KEEP');
  });

  it('blocks stale locks and releases redirect response bodies', async () => {
    const dest = path.join(fixture(), 'file'); fs.writeFileSync(dest + '.download.lock', 'fixture');
    const fetchFn = vi.fn(async () => response('DATA'));
    await expect(downloadFile({ ...options(dest), fetchFn })).rejects.toThrow(/locked/);
    expect(fetchFn).not.toHaveBeenCalled();
    const cancel = vi.fn(async () => undefined);
    await expect(fetchFollowingRedirects(async () => response({ cancel }, 302, { location: 'https://outside.invalid/' }), URL)).rejects.toThrow(/non-allow-listed/);
    expect(cancel).toHaveBeenCalledOnce();
  });
});

describe('credential and model-discovery boundaries', () => {
  it('never follows a predictable vault temporary-file link', () => {
    const root = fixture(), dir = path.join(root, 'vault'), victim = path.join(root, 'victim');
    fs.mkdirSync(dir); fs.writeFileSync(victim, 'KEEP'); fs.symlinkSync(victim, path.join(dir, 'openai.bin.tmp'));
    const vault = new CredentialVault(root, storage());
    expect(vault.setKey('openai', 'synthetic-key').ok).toBe(true);
    expect(vault.getKey('openai')).toBe('synthetic-key');
    expect(fs.readFileSync(victim, 'utf8')).toBe('KEEP');
  });

  it('rejects a linked vault directory and bounds encrypted blob reads', () => {
    const root = fixture(), outside = path.join(root, 'outside'); fs.mkdirSync(outside); fs.symlinkSync(outside, path.join(root, 'vault'));
    expect(new CredentialVault(root, storage()).setKey('openai', 'synthetic-key').ok).toBe(false);
    expect(fs.readdirSync(outside)).toEqual([]);
    fs.unlinkSync(path.join(root, 'vault')); fs.mkdirSync(path.join(root, 'vault'));
    fs.writeFileSync(path.join(root, 'vault', 'openai.bin'), Buffer.alloc(16385));
    const safe = storage(), decrypt = vi.spyOn(safe, 'decryptString');
    expect(new CredentialVault(root, safe).getKey('openai')).toBeNull();
    expect(decrypt).not.toHaveBeenCalled();
  });

  it('exposes only validated timestamps from vault metadata', () => {
    const root = fixture(), safe = storage(), vault = new CredentialVault(root, safe);
    vault.setKey('openai', 'synthetic-key');
    fs.writeFileSync(path.join(root, 'vault', 'vault.json'), JSON.stringify({ providers: { openai: { createdAt: 'anything', updatedAt: { body: 'untrusted object' } } } }));
    expect(new CredentialVault(root, safe).status().providers.openai.updatedAt).toBeNull();
  });

  it('rejects directories and credential-file links before importing', () => {
    const root = fixture(), file = path.join(root, 'key'), link = path.join(root, 'link'); fs.writeFileSync(file, 'fixture-key'); fs.symlinkSync(file, link);
    const setKey = vi.fn(() => ({ ok: true }));
    const vault = { encryptionAvailable: () => true, setKey, status: () => new CredentialVault(root, storage()).status() };
    expect(importCredentialFromFile(root, 'openai', vault).ok).toBe(false);
    expect(importCredentialFromFile(link, 'openai', vault).ok).toBe(false);
    expect(setKey).not.toHaveBeenCalled();
  });

  it('does not echo malformed model-list JSON fragments', async () => {
    const key = 'synthetic-sensitive-fixture';
    await expect(listProviderModels('anthropic', key, async () => new Response(key.slice(0, 12)))).rejects.toThrow('not valid JSON');
    await expect(listProviderModels('anthropic', key, async () => new Response(key))).rejects.not.toThrow(/synthetic/);
  });

  it('rejects redirects and supplies an abortable deadline on both provider calls', async () => {
    for (const provider of ['openai', 'anthropic'] as const) {
      const fetchFn: typeof fetch = async (_url, init) => { expect(init?.redirect).toBe('error'); expect(init?.signal).toBeInstanceOf(AbortSignal); return new Response('{"data":[]}'); };
      expect(await listProviderModels(provider, 'fixture-key', fetchFn)).toEqual([]);
    }
  });

  it('bounds model-list bytes, entries, and display strings', async () => {
    for (const body of [JSON.stringify({ data: Array.from({ length: 5001 }, (_, i) => ({ id: `m${i}` })) }), JSON.stringify({ data: [{ id: 'm', display_name: 'x'.repeat(513) }] }), ' '.repeat(2 * 1024 * 1024 + 1)]) {
      await expect(listProviderModels('anthropic', 'fixture-key', async () => new Response(body))).rejects.toThrow(/too many|invalid model|size limit/);
    }
  });
});

describe('resource limits and budget admission', () => {
  it('retains active jobs and only a bounded completed history', () => {
    const jobs = new JobManager(); const active = jobs.createJob('download-model', 'active');
    for (let i = 0; i < 5000; i++) { const { job } = jobs.createJob('download-model', 'fixture'); jobs.finish(job.id, 'succeeded'); }
    expect(jobs.list()).toHaveLength(MAX_COMPLETED_JOBS + 1);
    expect(jobs.list(active.job.id)).toHaveLength(1);
    jobs.finish(active.job.id, 'cancelled'); expect(jobs.list()).toHaveLength(MAX_COMPLETED_JOBS);
  });

  it('bounds active jobs and ignores late updates after completion', () => {
    const jobs = new JobManager();
    const active = Array.from({ length: MAX_ACTIVE_JOBS }, () => jobs.createJob('download-model', 'fixture'));
    expect(() => jobs.createJob('download-model', 'too many')).toThrow(/active/);
    const first = active[0]!; jobs.finish(first.job.id, 'succeeded'); jobs.update(first.job.id, { status: 'running' });
    expect(jobs.list(first.job.id)[0]?.status).toBe('succeeded');
    expect(() => jobs.createJob('download-model', 'new active')).not.toThrow();
  });

  it('rotates bounded job-log segments', () => {
    const root = fixture(), jobs = new JobManager(root);
    for (let i = 0; i < 6000; i++) { const { job } = jobs.createJob('download-model', 'x'.repeat(1000)); jobs.finish(job.id, 'failed', 'y'.repeat(1000)); }
    const files = fs.readdirSync(root); expect(files.length).toBeLessThanOrEqual(4); expect(files.length).toBeGreaterThan(1);
    for (const file of files) expect(fs.statSync(path.join(root, file)).size).toBeLessThanOrEqual(1024 * 1024);
  });

  it.each([-1, 0, NaN, Infinity, 1.5])('rejects an invalid output-token limit %s before reservation', async limit => {
    const command = vi.fn(), generate = vi.fn();
    const request = { provider: 'openai', system: '', prompt: 'fixture', maxOutputTokens: limit, billing: { source: 'fixture', inputUsdPerMillion: 1, outputUsdPerMillion: 2 } } as RunnerGenerateRequest;
    await expect(withGlobalBudget(generate, command)(request)).rejects.toThrow(/output token/);
    expect(generate).not.toHaveBeenCalled(); expect(command).not.toHaveBeenCalled();
  });

  it('settles zero when cancelled after admission but before provider dispatch', async () => {
    const controller = new AbortController(), generate = vi.fn(); const commands: unknown[] = [];
    const request = { provider: 'openai', system: '', prompt: 'fixture', maxOutputTokens: 10, abortSignal: controller.signal, billing: { source: 'fixture', inputUsdPerMillion: 1, outputUsdPerMillion: 2 } } as RunnerGenerateRequest;
    const wrapped = withGlobalBudget(generate, async command => {
      commands.push(command); controller.abort(); return { ok: true, snapshot: { lastAction: { reserved: true, attemptId: (command as { attemptId?: string }).attemptId } } } as never;
    });
    await expect(wrapped(request)).rejects.toThrow(/cancelled/);
    expect(generate).not.toHaveBeenCalled();
    expect(commands).toHaveLength(2); expect(commands[1]).toMatchObject({ action: 'settle_external', costUsd: 0, inputTokens: 0, outputTokens: 0 });
  });
});
