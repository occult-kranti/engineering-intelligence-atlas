import fs from 'node:fs';
import path from 'node:path';
import type { ApiProvider, CredentialProvider, ProviderCredentialStatus, VaultStatus } from '../shared/contract';
import { openRegularFile, readBoundedRegularFile, safeDirectory, writePrivateFile } from './paths';

/**
 * OS-backed credential vault.
 *
 * API keys are encrypted with Electron's safeStorage (OS keychain: DPAPI on
 * Windows, Keychain on macOS, libsecret/KWallet on Linux) and stored ONLY as
 * encrypted blobs under `userData/vault/`. Metadata (configured flag,
 * timestamps) lives in `vault.json` and never contains key material — not
 * even a last4.
 *
 * Fail-closed: when `safeStorage.isEncryptionAvailable()` is false (e.g. a
 * Linux session with no keyring/unlocked keyring), `setKey` refuses and
 * `getKey` returns null. See SECURITY.md for the rooted/unlocked-device
 * threat model.
 */

export interface SafeStorageLike {
  isEncryptionAvailable(): boolean;
  getSelectedStorageBackend?(): string;
  encryptString(plainText: string): Buffer;
  decryptString(encrypted: Buffer): string;
}

const PROVIDERS: CredentialProvider[] = ['openai', 'anthropic', 'github'];
const MAX_KEY_LENGTH = 512;
const MAX_BLOB_BYTES = 16 * 1024;
const MAX_METADATA_BYTES = 4096;

function isTimestamp(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
}

interface VaultMetaFile {
  providers: Partial<Record<CredentialProvider, { createdAt: string; updatedAt: string }>>;
}

export function isApiProvider(value: unknown): value is ApiProvider {
  return value === 'openai' || value === 'anthropic';
}

export function isCredentialProvider(value: unknown): value is CredentialProvider {
  return isApiProvider(value) || value === 'github';
}

/** Validate a candidate key without retaining or logging any part of it. */
export function validateKeyShape(key: unknown): { ok: boolean; error?: string } {
  if (typeof key !== 'string') return { ok: false, error: 'key must be a string' };
  if (key.length === 0 || key.trim().length === 0) return { ok: false, error: 'key is empty' };
  if (key.length > MAX_KEY_LENGTH) return { ok: false, error: `key exceeds ${MAX_KEY_LENGTH} characters` };
  if (/[\s\x00-\x1f\x7f]/.test(key)) return { ok: false, error: 'key contains invalid characters' };
  return { ok: true };
}

export class CredentialVault {
  private readonly safeStorage: SafeStorageLike;
  private readonly userDataPath: string;
  private meta: VaultMetaFile = { providers: {} };

  constructor(userDataPath: string, safeStorage: SafeStorageLike) {
    this.userDataPath = userDataPath;
    this.safeStorage = safeStorage;
    this.loadMeta();
  }

  private loadMeta(): void {
    try {
      const directory = safeDirectory(this.userDataPath, 'vault');
      const raw = JSON.parse(readBoundedRegularFile(path.join(directory.path, 'vault.json'), MAX_METADATA_BYTES).toString('utf8')) as VaultMetaFile;
      directory.assertUnchanged();
      if (raw && typeof raw === 'object' && raw.providers && typeof raw.providers === 'object') {
        for (const provider of PROVIDERS) {
          const item = raw.providers[provider];
          if (item && isTimestamp(item.createdAt) && isTimestamp(item.updatedAt)) this.meta.providers[provider] = { createdAt: item.createdAt, updatedAt: item.updatedAt };
        }
      }
    } catch {
      // Missing/corrupt metadata: rebuild from blob presence on demand.
      this.meta = { providers: {} };
    }
  }

  private persistMeta(): void {
    const directory = safeDirectory(this.userDataPath, 'vault', true);
    writePrivateFile(directory, 'vault.json', JSON.stringify(this.meta, null, 2));
  }

  /** True only when the OS can actually encrypt right now. */
  encryptionAvailable(): boolean {
    try {
      return this.safeStorage.isEncryptionAvailable() && this.safeStorage.getSelectedStorageBackend?.() !== 'basic_text';
    } catch {
      return false;
    }
  }

  /**
   * Store a key. Fails closed when OS encryption is unavailable. Only an
   * encrypted blob is ever written; the plaintext argument is used in memory
   * for the encrypt call and then dropped (caller clears its own copy).
   */
  setKey(provider: CredentialProvider, key: string): { ok: boolean; error?: string } {
    if (!isCredentialProvider(provider)) return { ok: false, error: 'unknown provider' };
    const shape = validateKeyShape(key);
    if (!shape.ok) return shape;
    if (!this.encryptionAvailable()) {
      return {
        ok: false,
        error:
          'OS secure storage is unavailable, so keys cannot be saved. ' +
          'Unlock/enable your system keychain (e.g. GNOME Keyring or KWallet) and retry.',
      };
    }
    let blob: Buffer;
    try {
      blob = this.safeStorage.encryptString(key);
      if (!Buffer.isBuffer(blob) || blob.length === 0 || blob.length > MAX_BLOB_BYTES) throw new Error('Invalid encrypted blob.');
    } catch {
      return { ok: false, error: 'OS encryption failed; key was not stored.' };
    }
    try {
      const directory = safeDirectory(this.userDataPath, 'vault', true);
      writePrivateFile(directory, `${provider}.bin`, blob);
      const now = new Date().toISOString();
      const prev = this.meta.providers[provider];
      this.meta.providers[provider] = { createdAt: prev?.createdAt ?? now, updatedAt: now };
      this.persistMeta();
      return { ok: true };
    } catch {
      return { ok: false, error: 'Failed to write the encrypted key blob.' };
    }
  }

  /**
   * Decrypt a key for main-process use ONLY (provider calls). This value must
   * never be sent over IPC, logged, or persisted. Returns null when no key is
   * stored, encryption is unavailable, or the blob fails to decrypt (tamper).
   */
  getKey(provider: CredentialProvider): string | null {
    if (!isCredentialProvider(provider)) return null;
    if (!this.encryptionAvailable()) return null;
    let blob: Buffer;
    try {
      const directory = safeDirectory(this.userDataPath, 'vault');
      blob = readBoundedRegularFile(path.join(directory.path, `${provider}.bin`), MAX_BLOB_BYTES);
      directory.assertUnchanged();
    } catch {
      return null;
    }
    try {
      const key = this.safeStorage.decryptString(blob);
      return validateKeyShape(key).ok ? key : null;
    } catch {
      return null; // tampered blob or changed OS keychain: fail closed
    }
  }

  /** Explicitly remove a stored key. */
  revoke(provider: CredentialProvider): { ok: boolean; error?: string } {
    if (!isCredentialProvider(provider)) return { ok: false, error: 'unknown provider' };
    try {
      const directory = safeDirectory(this.userDataPath, 'vault', true);
      const file = path.join(directory.path, `${provider}.bin`);
      try { const fd = openRegularFile(file); fs.closeSync(fd); }
      catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
      directory.assertUnchanged();
      fs.rmSync(file, { force: true });
      delete this.meta.providers[provider];
      this.persistMeta();
      return { ok: true };
    } catch {
      return { ok: false, error: 'Failed to remove the stored key.' };
    }
  }

  private providerStatus(provider: CredentialProvider): ProviderCredentialStatus {
    try {
      const directory = safeDirectory(this.userDataPath, 'vault');
      const fd = openRegularFile(path.join(directory.path, `${provider}.bin`));
      fs.closeSync(fd);
      directory.assertUnchanged();
    } catch { return { configured: false, readable: false, updatedAt: null }; }
    const readable = this.getKey(provider) !== null;
    return { configured: true, readable, updatedAt: this.meta.providers[provider]?.updatedAt ?? null };
  }

  /** Metadata-only status; safe to expose to the renderer. */
  status(): VaultStatus {
    const providers = {} as Record<CredentialProvider, ProviderCredentialStatus>;
    for (const p of PROVIDERS) providers[p] = this.providerStatus(p);
    return { encryptionAvailable: this.encryptionAvailable(), providers };
  }
}
