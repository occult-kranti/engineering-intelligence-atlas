import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Readable, Transform, Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { CatalogModel } from '../shared/contract';
import { isSafeRepoFilePath, openRegularFile, resolveContainedPath, safeDirectory, sameFile } from './paths';

/**
 * Hugging Face downloads over fixed official URLs.
 *
 * - File content: https://huggingface.co/<repo>/resolve/<revision>/<path>
 * - The revision is always the pinned commit SHA from the reviewed catalog.
 * - The file set is the exact reviewed set declared in the catalog (no live
 *   tree listing is trusted at download time).
 * - Every downloaded file's byte size is verified against the catalog; when
 *   the catalog carries the HF-published LFS SHA-256, content is verified.
 * - Redirects are followed manually and every redirect host must be in
 *   ALLOWED_REDIRECT_HOSTS. No downloaded artifact is ever executed.
 */

export class DownloadCancelledError extends Error {
  constructor() {
    super('Download cancelled');
    this.name = 'DownloadCancelledError';
  }
}

export class DownloadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DownloadError';
  }
}

const ALLOWED_REDIRECT_HOSTS = new Set([
  'huggingface.co',
  'cdn-lfs.huggingface.co',
  'cdn-lfs-us-1.huggingface.co',
  'cdn-lfs-eu-1.huggingface.co',
  'cdn-lfs.hf.co',
  'cas-bridge.xethub.hf.co',
  'cas-bridge-us-1.xethub.hf.co',
  'cas-bridge-eu-1.xethub.hf.co',
  'transfer.xethub.hf.co',
]);

/** Only these hosts may serve model bytes (directly or via redirect). */
export function isAllowedDownloadHost(hostname: string): boolean {
  return ALLOWED_REDIRECT_HOSTS.has(hostname.toLowerCase());
}

function validateDownloadUrl(raw: string): string {
  const url = new URL(raw);
  if (url.protocol !== 'https:') throw new DownloadError('Refusing non-HTTPS download URL.');
  if (!isAllowedDownloadHost(url.hostname)) throw new DownloadError('Refusing download to non-allow-listed host.');
  if (url.username || url.password || (url.port && url.port !== '443')) throw new DownloadError('Download URL contains credentials or a nonstandard port.');
  return url.toString();
}

async function discardBody(body: unknown): Promise<void> {
  try {
    const value = body as { cancel?: () => Promise<void>; destroy?: () => void } | null;
    if (typeof value?.cancel === 'function') await value.cancel();
    else if (typeof value?.destroy === 'function') value.destroy();
  } catch { /* Cancellation must not obscure the original refusal. */ }
}

function checkCancelled(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DownloadCancelledError();
}

/** Minimal structural type so tests can inject a fake fetch. */
export interface FetchResponseLike {
  status: number;
  ok: boolean;
  headers: { get(name: string): string | null };
  body: unknown;
  json(): Promise<unknown>;
}
export type FetchLike = (
  url: string,
  init?: { method?: string; headers?: Record<string, string>; redirect?: 'manual' | 'follow'; signal?: AbortSignal },
) => Promise<FetchResponseLike>;

function encodePathSegments(p: string): string {
  return p.split('/').map(encodeURIComponent).join('/');
}

export function buildResolveUrl(repoId: string, revision: string, filePath: string): string {
  if (!isSafeRepoFilePath(filePath)) {
    throw new DownloadError(`Refusing unsafe repo file path: ${JSON.stringify(filePath)}`);
  }
  return `https://huggingface.co/${encodePathSegments(repoId)}/resolve/${encodeURIComponent(
    revision,
  )}/${encodePathSegments(filePath)}`;
}

/**
 * Follow up to `maxRedirects` redirects manually, validating that every hop
 * stays on https: and on an allow-listed host.
 */
export async function fetchFollowingRedirects(
  fetchFn: FetchLike,
  url: string,
  init: { headers?: Record<string, string>; signal?: AbortSignal } = {},
  maxRedirects = 5,
): Promise<FetchResponseLike> {
  if (!Number.isInteger(maxRedirects) || maxRedirects < 0 || maxRedirects > 10) throw new DownloadError('Invalid redirect limit.');
  let current = validateDownloadUrl(url);
  for (let hop = 0; hop <= maxRedirects; hop++) {
    checkCancelled(init.signal);
    const res = await fetchFn(current, { ...init, redirect: 'manual' });
    if (init.signal?.aborted) { await discardBody(res.body); throw new DownloadCancelledError(); }
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      await discardBody(res.body);
      if (!location) throw new DownloadError(`Redirect without Location header (HTTP ${res.status})`);
      current = validateDownloadUrl(new URL(location, current).toString());
      continue;
    }
    return res;
  }
  throw new DownloadError(`Too many redirects (>${maxRedirects})`);
}

export interface DownloadFileOptions {
  fetchFn: FetchLike;
  url: string;
  destPath: string;
  /** Trusted application root. Its children may not be links/junctions. */
  allowedRoot?: string;
  signal?: AbortSignal;
  /** Reviewed size is required at runtime and enforced while streaming. */
  expectedSizeBytes?: number;
  /** HF-published LFS SHA-256; verified when present (null = not published). */
  expectedSha256?: string | null;
  onProgress?: (bytesDone: number, bytesTotal: number | null) => void;
}

export interface DownloadFileResult {
  bytes: number;
  sha256: string;
  /** True when the catalog published a hash and content matched it. */
  hashVerified: boolean;
}

async function bodyToNodeStream(body: unknown): Promise<NodeJS.ReadableStream> {
  if (body == null) throw new DownloadError('Empty response body');
  if (typeof (body as { getReader?: unknown }).getReader === 'function') {
    return Readable.fromWeb(body as import('node:stream/web').ReadableStream);
  }
  if (typeof (body as { pipe?: unknown }).pipe === 'function') {
    return body as NodeJS.ReadableStream;
  }
  if (Symbol.asyncIterator in Object(body)) {
    return Readable.from(body as AsyncIterable<Uint8Array>);
  }
  throw new DownloadError('Unsupported response body type');
}

async function hashDescriptor(fd: number, signal?: AbortSignal): Promise<string> {
  const before = fs.fstatSync(fd);
  const hash = crypto.createHash('sha256');
  const buffer = Buffer.allocUnsafe(64 * 1024);
  for (let offset = 0; offset < before.size;) {
    checkCancelled(signal);
    const count = await new Promise<number>((resolve, reject) => fs.read(fd, buffer, 0, Math.min(buffer.length, before.size - offset), offset, (error, bytes) => error ? reject(error) : resolve(bytes)));
    if (!count) throw new DownloadError('File shortened while verifying its contents.');
    hash.update(buffer.subarray(0, count));
    offset += count;
  }
  checkCancelled(signal);
  const after = fs.fstatSync(fd);
  if (before.size !== after.size || before.mtimeMs !== after.mtimeMs || before.ctimeMs !== after.ctimeMs) throw new DownloadError('File changed while verifying its contents.');
  return hash.digest('hex');
}

/** The enclosing operation owns fd, including when pipeline destroys streams. */
function descriptorWriter(fd: number, start: number): Writable {
  let position = start;
  let pending = false;
  let afterWrite: (() => void) | undefined;
  return new Writable({
    write(chunk: Buffer, _encoding, callback) {
      pending = true;
      const done = (error?: Error | null) => { pending = false; callback(error); afterWrite?.(); };
      const write = (offset: number) => {
        if (offset === chunk.length) { done(); return; }
        fs.write(fd, chunk, offset, chunk.length - offset, position, (error, bytes) => {
          if (error || bytes === 0) { done(error ?? new Error('Download write made no progress.')); return; }
          position += bytes;
          write(offset + bytes);
        });
      };
      write(0);
    },
    destroy(error, callback) {
      // Wait for a pending kernel write before the owner closes its descriptor.
      if (pending) afterWrite = () => callback(error);
      else callback(error);
    },
  });
}

const activeDownloads = new Set<string>();

/**
 * Resume only a regular singly linked partial, under an exclusive destination
 * lock. Every response is bounded by the reviewed size, every range is checked,
 * and the bytes on disk are hashed before exclusive publication. A stale lock
 * after a process crash blocks reuse until explicitly recovered while idle.
 */
export async function downloadFile(options: DownloadFileOptions): Promise<DownloadFileResult> {
  const { fetchFn, signal, onProgress } = options;
  checkCancelled(signal);
  const expected = options.expectedSizeBytes;
  if (!Number.isSafeInteger(expected) || expected === undefined || expected < 0) throw new DownloadError('A nonnegative reviewed file size is required.');
  if (options.expectedSha256 != null && !/^[a-f0-9]{64}$/.test(options.expectedSha256)) throw new DownloadError('Invalid reviewed SHA-256.');
  const url = validateDownloadUrl(options.url);
  const root = path.resolve(options.allowedRoot ?? path.dirname(options.destPath));
  const relative = path.relative(root, path.resolve(options.destPath));
  resolveContainedPath(root, relative);
  const directory = safeDirectory(root, path.dirname(relative), true);
  const destPath = path.join(directory.path, path.basename(options.destPath));
  const partPath = `${destPath}.part`;
  const lockPath = `${destPath}.download.lock`;
  if (activeDownloads.has(destPath)) throw new DownloadError('A download for this destination is already running.');
  activeDownloads.add(destPath);
  let lockFd: number | undefined;
  let lockIdentity: fs.Stats | undefined;
  let fd: number | undefined;
  let response: FetchResponseLike | undefined;
  const assertFile = (file: string, descriptor: number): fs.Stats => {
    directory.assertUnchanged();
    const opened = fs.fstatSync(descriptor);
    const named = fs.lstatSync(file);
    if (!named.isFile() || named.isSymbolicLink() || opened.nlink !== 1 || !sameFile(named, opened)) throw new DownloadError('Download file changed during the operation.');
    return opened;
  };
  try {
    directory.assertUnchanged();
    try { lockFd = openRegularFile(lockPath, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL); }
    catch { throw new DownloadError('Destination is locked. Another download may be active; recover stale locks only while downloads are stopped.'); }
    lockIdentity = fs.fstatSync(lockFd);
    fs.writeFileSync(lockFd, `${process.pid}\n`, 'utf8');
    directory.assertUnchanged();

    let existing: number | undefined;
    try { existing = openRegularFile(destPath); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
    if (existing !== undefined) {
      try {
        const stat = assertFile(destPath, existing);
        if (stat.size === expected) {
          const digest = await hashDescriptor(existing, signal);
          assertFile(destPath, existing);
          if (options.expectedSha256 && digest !== options.expectedSha256) throw new DownloadError('SHA-256 mismatch on existing file; existing bytes preserved.');
          onProgress?.(stat.size, stat.size);
          checkCancelled(signal);
          return { bytes: stat.size, sha256: digest, hashVerified: options.expectedSha256 != null };
        }
        throw new DownloadError('Existing final file has the wrong size; existing bytes preserved.');
      } finally { fs.closeSync(existing); }
    }

    try { fd = openRegularFile(partPath, fs.constants.O_RDWR); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      fd = openRegularFile(partPath, fs.constants.O_RDWR | fs.constants.O_CREAT | fs.constants.O_EXCL);
    }
    let resumed = assertFile(partPath, fd).size;
    if (resumed > expected) throw new DownloadError('Partial file exceeds reviewed size; refusing to reuse it.');
    const headers: Record<string, string> = { 'Accept-Encoding': 'identity' };
    if (resumed > 0) headers.Range = `bytes=${resumed}-`;
    response = await fetchFollowingRedirects(fetchFn, url, { headers, signal });
    assertFile(partPath, fd);
    checkCancelled(signal);
    let written = resumed;
    const encoding = response.headers.get('content-encoding');
    if (encoding && encoding.toLowerCase() !== 'identity') throw new DownloadError('Encoded response cannot be reconciled with a byte range.');
    if (response.status === 416) {
      if (resumed !== expected || response.headers.get('content-range') !== `bytes */${expected}`) throw new DownloadError('Unsatisfied range does not prove a complete partial file.');
    } else {
      if (response.status !== 200 && response.status !== 206) throw new DownloadError(`Download failed (HTTP ${response.status}).`);
      if (response.status === 206) {
        const range = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(response.headers.get('content-range') ?? '');
        if (!range || Number(range[1]) !== resumed || Number(range[2]) !== expected - 1 || Number(range[3]) !== expected) throw new DownloadError('Invalid Content-Range for the reviewed file.');
      } else {
        resumed = 0;
        written = 0;
        fs.ftruncateSync(fd, 0);
      }
      const length = response.headers.get('content-length');
      if (length !== null && (!/^\d+$/.test(length) || Number(length) !== expected - resumed)) throw new DownloadError('Content-Length does not match the reviewed file size.');
      const reader = await bodyToNodeStream(response.body);
      const counter = new Transform({
        transform(chunk: Buffer, _encoding, callback) {
          try {
            checkCancelled(signal);
            if (chunk.length > expected - written) throw new DownloadError('Download exceeds the reviewed file size.');
            written += chunk.length;
            onProgress?.(written, expected);
            checkCancelled(signal);
            callback(null, chunk);
          } catch (error) { callback(error as Error); }
        },
      });
      try {
        await pipeline(reader, counter, descriptorWriter(fd, resumed), { signal });
      } catch (error) {
        if (signal?.aborted || error instanceof DownloadCancelledError) throw new DownloadCancelledError();
        throw error;
      }
    }
    checkCancelled(signal);
    const actual = assertFile(partPath, fd).size;
    if (written !== expected || actual !== expected) throw new DownloadError(`Size mismatch: got ${actual}, expected ${expected}. Partial file kept as .part.`);
    const digest = await hashDescriptor(fd, signal);
    assertFile(partPath, fd);
    if (options.expectedSha256 && digest !== options.expectedSha256) {
      fs.unlinkSync(partPath);
      throw new DownloadError('SHA-256 mismatch; downloaded data discarded.');
    }
    fs.fsyncSync(fd);
    checkCancelled(signal);
    assertFile(partPath, fd);
    // link() publishes atomically without overwriting an unexpected final path.
    fs.linkSync(partPath, destPath);
    const published = fs.lstatSync(destPath);
    if (!published.isFile() || published.isSymbolicLink() || !sameFile(published, fs.fstatSync(fd))) throw new DownloadError('Published file identity changed.');
    directory.assertUnchanged();
    fs.unlinkSync(partPath);
    return { bytes: actual, sha256: digest, hashVerified: options.expectedSha256 != null };
  } finally {
    if (response) await discardBody(response.body);
    if (fd !== undefined) fs.closeSync(fd);
    if (lockFd !== undefined) fs.closeSync(lockFd);
    if (lockIdentity) {
      try { directory.assertUnchanged(); if (sameFile(fs.lstatSync(lockPath), lockIdentity)) fs.unlinkSync(lockPath); } catch { /* Never unlink an unrecognized lock. */ }
    }
    activeDownloads.delete(destPath);
  }
}

export interface DownloadModelOptions {
  fetchFn: FetchLike;
  model: CatalogModel;
  /** Directory under userData/models; containment is enforced. */
  modelsRoot: string;
  signal?: AbortSignal;
  onProgress?: (fraction: number | null, detail: string) => void;
}

/**
 * Download the exact reviewed file set of the pinned revision into
 * `<modelsRoot>/<repoId>/<revision>/...`. Returns the local directory and a
 * per-file verification record.
 */
export async function downloadModelFiles(options: DownloadModelOptions): Promise<{
  dir: string;
  bytes: number;
  files: { path: string; bytes: number; hashVerified: boolean }[];
}> {
  const { fetchFn, model, modelsRoot, signal, onProgress } = options;
  if (model.files.length === 0) {
    throw new DownloadError('Model has no reviewed file set; refusing to enumerate the repository live.');
  }
  const modelDir = resolveContainedPath(modelsRoot, path.join(model.repoId, model.revision));
  const totalBytes = model.sizeBytes;
  let completedBytes = 0;
  let fileIndex = 0;
  const results: { path: string; bytes: number; hashVerified: boolean }[] = [];

  for (const file of model.files) {
    if (signal?.aborted) throw new DownloadCancelledError();
    fileIndex += 1;
    const dest = resolveContainedPath(modelDir, file.path);
    const url = buildResolveUrl(model.repoId, model.revision, file.path);
    const result = await downloadFile({
      fetchFn,
      url,
      destPath: dest,
      allowedRoot: modelsRoot,
      signal,
      expectedSizeBytes: file.sizeBytes,
      expectedSha256: file.sha256,
      onProgress: (fileBytes) => {
        const done = completedBytes + fileBytes;
        onProgress?.(
          totalBytes > 0 ? Math.min(1, done / totalBytes) : null,
          `file ${fileIndex}/${model.files.length}: ${file.path}`,
        );
      },
    });
    completedBytes += result.bytes;
    results.push({ path: file.path, bytes: result.bytes, hashVerified: result.hashVerified });
  }
  checkCancelled(signal);
  onProgress?.(1, 'complete');
  checkCancelled(signal);
  return { dir: modelDir, bytes: completedBytes, files: results };
}
