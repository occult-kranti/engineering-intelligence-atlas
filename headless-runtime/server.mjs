#!/usr/bin/env node
import http from 'node:http';
import crypto from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { API_VERSION, BODY_LIMIT, OUTPUT_LIMIT, TOKEN_PATTERN, RuntimeError, assertObject } from './contract.mjs';
import { createRuntime } from './runtime.mjs';
import { providerSecretFiles, readSecretFile } from './secrets.mjs';

const digest = value => crypto.createHash('sha256').update(value).digest();

function writeJson(res, status, value) {
  const body = JSON.stringify(value);
  if (Buffer.byteLength(body) > OUTPUT_LIMIT) {
    // RuntimeController produces bounded projections; this is a final transport
    // guard for injected adapters. A saved mutation still keeps its success id.
    const receipt = value?.ok === true && typeof value.id === 'string'
      ? { ok: true, id: value.id, replayed: value.replayed === true, snapshotOmitted: true,
          notice: 'Command saved; response projection exceeded its limit. Do not replay with a new id.' }
      : { ok: false, code: 'RESPONSE_TOO_LARGE', error: 'Response exceeds its transport limit.' };
    return writeJson(res, receipt.ok ? 200 : 503, receipt);
  }
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer', 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}

async function readJson(req) {
  if (req.headers['content-type']?.split(';', 1)[0]?.trim().toLowerCase() !== 'application/json') {
    throw new RuntimeError('JSON_REQUIRED', 'Content-Type application/json is required.', 415);
  }
  if (Number(req.headers['content-length'] ?? 0) > BODY_LIMIT) {
    throw new RuntimeError('REQUEST_TOO_LARGE', 'Request exceeds 256 KiB.', 413);
  }
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > BODY_LIMIT) throw new RuntimeError('REQUEST_TOO_LARGE', 'Request exceeds 256 KiB.', 413);
    chunks.push(chunk);
  }
  try { return assertObject(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
  catch (error) {
    if (error instanceof RuntimeError) throw error;
    throw new RuntimeError('INVALID_JSON', 'A valid JSON object is required.');
  }
}

function creativeQuery(url, job = false) {
  const query = new URL(url, 'http://127.0.0.1').searchParams;
  const required = job ? ['companyId', 'jobId'] : ['companyId'];
  const allowed = job ? required : ['companyId', 'employeeId'];
  if (required.some(key => query.getAll(key).length !== 1)
      || [...query.entries()].some(([key, value]) => !allowed.includes(key)
        || query.getAll(key).length !== 1 || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(value))) {
    throw new RuntimeError('INVALID_REQUEST', job ? 'Provide only companyId and jobId.' : 'Provide companyId and an optional employeeId.');
  }
  return Object.fromEntries(query);
}

function validateServerConfiguration({ token, maxConcurrent = 32 }) {
  if (!TOKEN_PATTERN.test(token ?? '')) throw new RuntimeError('INVALID_CONFIG', 'A valid control token is required.', 503);
  if (!Number.isInteger(maxConcurrent) || maxConcurrent < 1 || maxConcurrent > 256) {
    throw new RuntimeError('INVALID_CONFIG', 'Invalid concurrency limit.', 503);
  }
}

/** Service-to-service HTTP API. Browser origins are denied unless explicitly listed. */
export function createServer({ runtime, token, allowedHosts = [], allowedOrigins = [], maxConcurrent = 32, controlTimeoutMs = 15000 }) {
  validateServerConfiguration({ token, maxConcurrent });
  if (!Number.isSafeInteger(controlTimeoutMs) || controlTimeoutMs < 1 || controlTimeoutMs > 30000) throw new RuntimeError('INVALID_CONFIG', 'Invalid control operation deadline.', 503);
  const tokenHash = digest(token);
  const hosts = new Set(allowedHosts);
  const origins = new Set(allowedOrigins);
  let active = 0;
  let pendingControl = 0;
  // A timed-out response must not turn a stalled native adapter into an
  // unlimited number of orphan operations. Actual work owns the slot.
  const trackControl = operation => {
    if (pendingControl >= 8) return Promise.reject(new RuntimeError('SESSION_BUSY', 'Native control operations are at capacity. Inspect outstanding work before retrying.', 429));
    pendingControl++;
    return Promise.resolve().then(operation).finally(() => { pendingControl--; });
  };
  const readControl = operation => {
    const pending = trackControl(operation);
    let timeout;
    return Promise.race([pending, new Promise((_, reject) => {
      timeout = setTimeout(() => reject(new RuntimeError('SESSION_TIMEOUT', 'The native adapter did not confirm this request before its deadline. Inspect the saved session before retrying.', 503)), controlTimeoutMs);
    })]).finally(() => clearTimeout(timeout));
  };
  const server = http.createServer((req, res) => {
    void (async () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      const localHosts = [`127.0.0.1:${port}`, `localhost:${port}`, `[::1]:${port}`];
      if (!localHosts.includes(req.headers.host) && !hosts.has(req.headers.host)) {
        throw new RuntimeError('INVALID_HOST', 'Host is not configured for this runtime.', 403);
      }
      if (req.headers.origin && !origins.has(req.headers.origin)) {
        throw new RuntimeError('ORIGIN_DENIED', 'Browser access requires an explicitly configured origin.', 403);
      }
      if (req.url === '/healthz' && req.method === 'GET') {
        return writeJson(res, 200, { ok: true, service: 'daftar-headless', apiVersion: API_VERSION });
      }
      const presented = req.headers.authorization?.match(/^Bearer ([A-Za-z0-9_-]{32,256})$/)?.[1];
      const isOwner = !!presented && crypto.timingSafeEqual(digest(presented), tokenHash);
      const session = !isOwner && presented ? runtime.controlSessions?.sessionForToken(presented) : null;
      if (!isOwner && !session) {
        res.setHeader('WWW-Authenticate', 'Bearer');
        throw new RuntimeError('UNAUTHORIZED', 'A runtime control credential is required.', 401);
      }
      if (active >= maxConcurrent) throw new RuntimeError('BUSY', 'Runtime request capacity reached. Retry reads later.', 429);
      active += 1;
      try {
        if ((req.url === '/v1/control' || req.url.startsWith('/v1/control?')) && req.method === 'GET') {
          if (!runtime.controlSessions) throw new RuntimeError('SESSION_UNAVAILABLE', 'This runtime has no session journal.', 503);
          const query = runtime.controlSessions.controlStatusQuery(req.url);
          if (isOwner && query.commandId) throw new RuntimeError('SESSION_INVALID', 'Command receipt lookup requires its scoped session credential.');
          if (isOwner) return writeJson(res, 200, runtime.controlSessions.snapshot());
          if (query.commandId) return writeJson(res, 200, { ok: true, session: runtime.controlSessions.projectControlSession(session, query), stateHash: null, nativeMetadataAvailable: false,
            notice: 'This receipt came from the saved session journal. Read ordinary control_status for a fresh state hash before preparing a new command.' });
          const result = await readControl(() => runtime.snapshot());
          const current = runtime.controlSessions.sessionForToken(presented);
          if (!current || current.id !== session.id) throw new RuntimeError('UNAUTHORIZED', 'This session expired or was revoked during the request.', 401);
          return writeJson(res, 200, runtime.controlSessions.projectControlStatus(current, result, query));
        }
        if (req.url === '/v1/control/open' && req.method === 'POST' && isOwner) {
          if (!runtime.controlSessions) throw new RuntimeError('SESSION_UNAVAILABLE', 'This runtime has no session journal.', 503);
          const body = await readJson(req), state = (await runtime.snapshot()).snapshot;
          if (!state.departments?.some(d => d.id === body.departmentId && d.companyId === body.companyId)) throw new RuntimeError('SESSION_SCOPE', 'Choose a department in this company.', 403);
          return writeJson(res, 200, runtime.controlSessions.open(body));
        }
        if (req.url === '/v1/control/checkpoint' && req.method === 'POST') {
          if (!runtime.controlSessions) throw new RuntimeError('SESSION_UNAVAILABLE', 'This runtime has no session journal.', 503);
          const result = runtime.controlSessions.checkpoint(await readJson(req), session?.id);
          return writeJson(res, 200, isOwner ? result : { ...result, session: runtime.controlSessions.projectControlSession(result.session) });
        }
        if (req.url === '/v1/control/revoke' && req.method === 'POST') {
          if (!runtime.controlSessions) throw new RuntimeError('SESSION_UNAVAILABLE', 'This runtime has no session journal.', 503);
          const body = await readJson(req);
          if (Object.keys(body).some(k => !['id', 'expectedRevision', 'close'].includes(k)) || typeof body.id !== 'string' || !Number.isSafeInteger(body.expectedRevision) || typeof body.close !== 'boolean' || (session && session.id !== body.id)) throw new RuntimeError('SESSION_INVALID', 'Use this session id, revision and close flag.');
          const result = runtime.controlSessions.revoke(body.id, body.expectedRevision, body.close);
          return writeJson(res, 200, isOwner ? result : { ...result, session: runtime.controlSessions.projectControlSession(result.session) });
        }
        if (req.url === '/v1/control/command' && req.method === 'POST' && session) {
          const body = await readJson(req), state = (await readControl(() => runtime.snapshot())).snapshot;
          const result = await runtime.controlSessions.execute(session.id, body, state, command => trackControl(() => runtime.command(command)));
          return writeJson(res, 200, { ...result, session: runtime.controlSessions.projectControlSession(result.session, { commandId: body.id }) });
        }
        if (!isOwner) throw new RuntimeError('SESSION_DENIED', 'This credential grants only the scoped control endpoints.', 403);
        if (req.url === '/v1/status' && req.method === 'GET') return writeJson(res, 200, await runtime.status());
        if (req.url === '/v1/office' && req.method === 'GET') return writeJson(res, 200, await runtime.snapshot());
        if ((req.url === '/v1/models' || req.url.startsWith('/v1/models?')) && req.method === 'GET') {
          const query = new URL(req.url, 'http://127.0.0.1').searchParams;
          if ([...query.keys()].some(key => !['companyId', 'employeeId'].includes(key)) || query.getAll('companyId').length !== 1 || query.getAll('employeeId').length > 1) {
            throw new RuntimeError('INVALID_REQUEST', 'Provide companyId and an optional employeeId.');
          }
          return writeJson(res, 200, await runtime.modelOperation('snapshot', Object.fromEntries(query)));
        }
        if (['/v1/models/pull', '/v1/models/cancel', '/v1/models/select'].includes(req.url) && req.method === 'POST') {
          return writeJson(res, 200, await runtime.modelOperation(req.url.endsWith('/pull') ? 'request' : req.url.split('/').at(-1), await readJson(req)));
        }
        if ((req.url === '/v1/creative' || req.url.startsWith('/v1/creative?')) && req.method === 'GET') {
          return writeJson(res, 200, await runtime.creativeOperation('snapshot', creativeQuery(req.url)));
        }
        if ((req.url === '/v1/creative/jobs' || req.url.startsWith('/v1/creative/jobs?')) && req.method === 'GET') {
          return writeJson(res, 200, await runtime.creativeOperation('job', creativeQuery(req.url, true)));
        }
        if (['/v1/creative/assign', '/v1/creative/run', '/v1/creative/cancel'].includes(req.url) && req.method === 'POST') {
          const operation = req.url.split('/').at(-1);
          return writeJson(res, operation === 'run' ? 202 : 200, await runtime.creativeOperation(operation, await readJson(req)));
        }
        if (req.url === '/v1/commands' && req.method === 'POST') return writeJson(res, 200, await runtime.command(await readJson(req)));
        if (req.url === '/v1/workers' && req.method === 'POST') {
          const body = await readJson(req);
          if (Object.keys(body).length !== 1 || typeof body.enabled !== 'boolean') {
            throw new RuntimeError('INVALID_REQUEST', 'Provide only the boolean enabled property.');
          }
          return writeJson(res, 200, await runtime.setEnabled(body.enabled));
        }
        if (req.url === '/v1/workers/run-once' && req.method === 'POST') {
          if (Object.keys(await readJson(req)).length) throw new RuntimeError('INVALID_REQUEST', 'Provide an empty object.');
          return writeJson(res, 202, runtime.runOnce());
        }
        throw new RuntimeError('NOT_FOUND', 'Runtime endpoint not found.', 404);
      } finally { active -= 1; }
    })().catch(error => {
      if (res.headersSent || res.destroyed) return;
      const known = error instanceof RuntimeError || error?.name === 'ControlSessionError';
      if (known && ['BUSY', 'STATE_BUSY', 'CREATIVE_BUSY', 'CREATIVE_STATE_BUSY'].includes(error.code)) res.setHeader('Retry-After', '1');
      writeJson(res, known ? error.status : 500, { ok: false,
        code: known ? error.code : 'RUNTIME_ERROR',
        error: known ? error.message : 'Runtime request could not be completed. Inspect state before retrying a mutation.' });
    });
  });
  server.requestTimeout = 15000;
  server.headersTimeout = 10000;
  server.keepAliveTimeout = 5000;
  server.maxHeadersCount = 32;
  server.maxConnections = Math.max(64, maxConcurrent * 2);
  return server;
}

export async function startServer(config = {}) {
  const host = config.host ?? '127.0.0.1';
  if (!['127.0.0.1', '::1'].includes(host) && !(host === '0.0.0.0' && config.allowContainerBind === true)) {
    throw new RuntimeError('INVALID_CONFIG', 'Non-loopback binding requires the explicit container-bind setting.', 503);
  }
  const port = config.port ?? 8788;
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new RuntimeError('INVALID_CONFIG', 'Invalid port.', 503);
  const token = config.token ?? readSecretFile(config.tokenFile, { controlToken: true });
  // Validate before createRuntime starts observers or cloud synchronization.
  validateServerConfiguration({ token, maxConcurrent: config.maxConcurrent });
  let runtime;
  try { runtime = config.runtime ?? createRuntime(config); }
  catch (error) { await error?.cleanupPromise; throw error; }
  // Fail startup rather than advertising readiness with a missing native binary.
  try { await runtime.snapshot(); } catch (error) { await runtime.close(); throw error; }
  let server;
  try {
    server = createServer({ runtime, token, allowedHosts: config.allowedHosts,
      allowedOrigins: config.allowedOrigins, maxConcurrent: config.maxConcurrent });
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, host, () => { server.off('error', reject); resolve(); });
    });
  } catch (error) { await runtime.close(); throw error; }
  let closed;
  return { server, runtime, close() {
    // Multiple signal/owner cleanup paths share a single shutdown operation.
    return closed ??= (async () => {
      const closing = new Promise(resolve => server.close(resolve));
      server.closeIdleConnections();
      try { await runtime.close(); }
      finally { server.closeAllConnections(); await closing; }
    })();
  } };
}

export function configurationFromEnv(env = process.env) {
  return { repoRoot: env.DAFTAR_REPO_ROOT || undefined, dataDir: env.DAFTAR_DATA_DIR || undefined,
    binaryPath: env.DAFTAR_CORE_BINARY || undefined, host: env.DAFTAR_HOST || '127.0.0.1',
    port: Number(env.DAFTAR_PORT || 8788), concurrency: Number(env.DAFTAR_CONCURRENCY || 2),
    allowContainerBind: env.DAFTAR_ALLOW_CONTAINER_BIND === '1',
    tokenFile: env.DAFTAR_CONTROL_TOKEN_FILE,
    creativeConfigFile: env.DAFTAR_CREATIVE_CONFIG_FILE || undefined,
    allowedHosts: (env.DAFTAR_ALLOWED_HOSTS || '').split(',').map(s => s.trim()).filter(Boolean),
    secretFiles: providerSecretFiles(env), ollamaBaseUrl: env.DAFTAR_OLLAMA_BASE_URL || undefined,
    ollamaLocalOnly: env.DAFTAR_OLLAMA_LOCAL_ONLY === '1',
    cloudSyncEnabled: env.DAFTAR_CLOUD_SYNC === '1', cloudUrl: env.DAFTAR_CLOUD_URL || undefined,
    cloudPairingFile: env.DAFTAR_CLOUD_PAIRING_FILE || undefined, cloudEncryptionKeyFile: env.DAFTAR_CLOUD_ENCRYPTION_KEY_FILE || undefined,
    cloudAllowKnownSchemaDefaults: env.DAFTAR_CLOUD_ALLOW_KNOWN_SCHEMA_DEFAULTS === '1',
    cloudSyncIntervalSeconds: Number(env.DAFTAR_CLOUD_SYNC_INTERVAL_SECONDS || 60) };
}

async function main() {
  try {
    const service = await startServer(configurationFromEnv());
    const address = service.server.address();
    process.stdout.write(`Daftar headless runtime listening on ${address.address}:${address.port}; workers paused.\n`);
    let stopping = false;
    const stop = () => {
      if (stopping) return;
      stopping = true;
      void service.close().finally(() => process.exit(0));
    };
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
  } catch (error) {
    process.stderr.write(`${error instanceof RuntimeError ? error.message : 'Runtime startup failed. Verify configuration and build.'}\n`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) void main();
