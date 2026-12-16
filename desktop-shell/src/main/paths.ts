import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';

/**
 * Resolve `relative` against `root` and guarantee the result stays inside
 * `root`. Throws on any escape attempt (`..`, absolute paths, NUL bytes).
 * Used for venv and model download destinations.
 */
export function resolveContainedPath(root: string, relative: string): string {
  if (relative.includes('\0')) {
    throw new Error('Path contains a NUL byte');
  }
  const resolvedRoot = path.resolve(root);
  const resolved = path.resolve(resolvedRoot, relative);
  if (resolved !== resolvedRoot && !resolved.startsWith(resolvedRoot + path.sep)) {
    throw new Error(`Path "${relative}" escapes the allowed root "${resolvedRoot}"`);
  }
  return resolved;
}

/**
 * Validate a file path reported by the Hugging Face API before it is used
 * as a local destination. Rejects traversal, absolute paths, backslashes,
 * and NUL bytes.
 */
export function isSafeRepoFilePath(p: string): boolean {
  if (p.length === 0 || p.length > 512) return false;
  if (p.includes('\0')) return false;
  if (p.includes('\\')) return false;
  if (p.startsWith('/') || /^[A-Za-z]:/.test(p)) return false;
  const segments = p.split('/');
  for (const seg of segments) {
    if (seg === '' || seg === '.' || seg === '..') return false;
    // Reject Windows alternate streams, device aliases, and normalized-away
    // suffixes on every platform so one reviewed manifest has one meaning.
    if (/[<>:"|?*\x00-\x1f\x7f]/.test(seg) || /[. ]$/.test(seg)) return false;
    if (/^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³]|conin\$|conout\$)(?:\.|$)/i.test(seg)) return false;
  }
  return true;
}

/** Validate a venv directory name: simple, portable, no separators. */
export function isValidVenvName(name: string): boolean {
  return /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(name) && !name.includes('..');
}

/** A trusted application root plus real, unchanged directories below it. */
export interface SafeDirectory {
  path: string;
  assertUnchanged(): void;
}

export function sameFile(a: fs.Stats, b: fs.Stats): boolean {
  return a.dev === b.dev && a.ino === b.ino;
}

/**
 * The parent of root is an application-chosen location (e.g. userData).
 * Canonicalizing that parent permits OS aliases such as macOS /var; root and
 * every child must themselves be real directories, never symlinks/junctions.
 * Recheck this guard after awaits and before mutating a child. This protects
 * against pre-existing links and detectable directory changes, not an
 * adversary who can concurrently replace trusted OS-owned ancestors.
 */
export function safeDirectory(root: string, relative = '', create = false): SafeDirectory {
  const originalRoot = path.resolve(root);
  const canonicalRoot = path.join(fs.realpathSync(path.dirname(originalRoot)), path.basename(originalRoot));
  const target = resolveContainedPath(canonicalRoot, relative);
  const parts = path.relative(canonicalRoot, target).split(path.sep).filter(Boolean);
  const captured: { path: string; stat: fs.Stats }[] = [];
  let current = canonicalRoot;
  for (const segment of ['', ...parts]) {
    for (const item of captured) {
      const now = fs.lstatSync(item.path);
      if (!now.isDirectory() || now.isSymbolicLink() || !sameFile(now, item.stat)) throw new Error('Application directory changed during creation.');
    }
    if (segment) current = path.join(current, segment);
    if (create) {
      try { fs.mkdirSync(current, { mode: 0o700 }); }
      catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error; }
    }
    const stat = fs.lstatSync(current);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('Refusing a linked or non-directory application path.');
    captured.push({ path: current, stat });
  }
  const guard: SafeDirectory = {
    path: target,
    assertUnchanged() {
      if (fs.realpathSync(originalRoot) !== canonicalRoot) throw new Error('Application root changed during the operation.');
      for (const item of captured) {
        const now = fs.lstatSync(item.path);
        if (!now.isDirectory() || now.isSymbolicLink() || !sameFile(now, item.stat)) throw new Error('Application directory changed during the operation.');
      }
    },
  };
  guard.assertUnchanged();
  return guard;
}

/** Open only an ordinary, singly linked file; never block on a FIFO/device. */
export function openRegularFile(filePath: string, flags = fs.constants.O_RDONLY, mode = 0o600): number {
  let before: fs.Stats | undefined;
  try { before = fs.lstatSync(filePath); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  if (before && (!before.isFile() || before.isSymbolicLink() || before.nlink !== 1)) throw new Error('Refusing a linked or non-regular application file.');
  const fd = fs.openSync(filePath, flags | (fs.constants.O_NOFOLLOW ?? 0) | (fs.constants.O_NONBLOCK ?? 0), mode);
  try {
    const opened = fs.fstatSync(fd);
    const named = fs.lstatSync(filePath);
    if (!opened.isFile() || opened.nlink !== 1 || named.isSymbolicLink() || !sameFile(opened, named) || (before && !sameFile(before, opened))) throw new Error('Application file changed while opening.');
    return fd;
  } catch (error) { fs.closeSync(fd); throw error; }
}

/** Bound reads before allocating or decrypting attacker-modified cache files. */
export function readBoundedRegularFile(filePath: string, maxBytes: number): Buffer {
  const fd = openRegularFile(filePath);
  try {
    const before = fs.fstatSync(fd);
    if (before.size > maxBytes) throw new Error('Application file exceeds its size limit.');
    const buffer = Buffer.alloc(Math.min(before.size + 1, maxBytes + 1));
    let size = 0;
    while (size < buffer.length) {
      const count = fs.readSync(fd, buffer, size, buffer.length - size, null);
      if (!count) break;
      size += count;
    }
    const after = fs.fstatSync(fd);
    if (size !== before.size || after.size !== before.size || after.mtimeMs !== before.mtimeMs || after.ctimeMs !== before.ctimeMs) throw new Error('Application file changed while reading.');
    return buffer.subarray(0, size);
  } finally { fs.closeSync(fd); }
}

/** Unique exclusive staging prevents predictable .tmp link overwrites. */
export function writePrivateFile(directory: SafeDirectory, name: string, data: string | Buffer): void {
  if (!isSafeRepoFilePath(name) || name.includes('/')) throw new Error('Invalid private file name.');
  directory.assertUnchanged();
  const target = path.join(directory.path, name);
  try { const fd = openRegularFile(target); fs.closeSync(fd); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  const temporary = path.join(directory.path, `.${name}.${crypto.randomUUID()}.tmp`);
  const fd = openRegularFile(temporary, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL);
  const identity = fs.fstatSync(fd);
  try {
    directory.assertUnchanged();
    fs.writeFileSync(fd, data, { encoding: 'utf8' });
    fs.fsyncSync(fd);
    directory.assertUnchanged();
    if (!sameFile(fs.lstatSync(temporary), identity)) throw new Error('Private staging file changed.');
    fs.renameSync(temporary, target);
  } finally {
    fs.closeSync(fd);
    try { directory.assertUnchanged(); if (sameFile(fs.lstatSync(temporary), identity)) fs.unlinkSync(temporary); } catch { /* Keep unrecognized paths untouched. */ }
  }
}
