import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { ControlSessionError, ControlSessions, controlStatusQuery, projectControlSession, projectControlStatus } from './controlSessions';

/** Loopback service for scoped chat credentials. It exposes no owner/vault/filesystem APIs. */
export class ControlServer {
  private server: http.Server | null = null;
  private opening: Promise<string> | null = null;
  private closing: Promise<void> | null = null;
  private pendingAdapters = 0;
  private operationTimeoutMs: number;
  constructor(private options: {
    sessions: ControlSessions;
    snapshot: () => Promise<{ snapshot: any; stateHash: string }>;
    command: (input: any) => Promise<any>;
    operationTimeoutMs?: number;
  }) {
    this.operationTimeoutMs = options.operationTimeoutMs ?? 15000;
    if (!Number.isSafeInteger(this.operationTimeoutMs) || this.operationTimeoutMs < 1 || this.operationTimeoutMs > 30000) throw new Error('Invalid control operation deadline.');
  }
  /** A response timeout does not free an adapter slot until the actual work settles. */
  private trackAdapter<T>(operation: () => Promise<T>): Promise<T> {
    if (this.pendingAdapters >= 8) return Promise.reject(new ControlSessionError('SESSION_BUSY', 'Native control operations are at capacity. Inspect outstanding work before retrying.', 429));
    this.pendingAdapters++;
    return Promise.resolve().then(operation).finally(() => { this.pendingAdapters--; });
  }
  private adapter<T>(operation: () => Promise<T>): Promise<T> {
    const work = this.trackAdapter(operation);
    let timer: ReturnType<typeof setTimeout> | undefined;
    return Promise.race([work, new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => reject(new ControlSessionError('SESSION_TIMEOUT', 'The native adapter did not confirm this request before its deadline. Inspect the saved session before retrying.', 503)), this.operationTimeoutMs);
    })]).finally(() => { if (timer) clearTimeout(timer); });
  }
  start(): Promise<string> {
    if (this.closing) return Promise.reject(new Error('Control server is closing.'));
    if (this.opening) return this.opening;
    this.opening = new Promise((resolve, reject) => {
      let active = 0;
      const server = http.createServer((req, res) => {
        const write = (status: number, value: unknown) => {
          const body = JSON.stringify(value);
          if (Buffer.byteLength(body) > 256 * 1024) throw new ControlSessionError('SESSION_OUTPUT_LIMIT', 'Session output exceeds its bound.', 503);
          if (res.destroyed || res.headersSent) return;
          res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body), 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' }); res.end(body);
        };
        void (async () => {
          const port = (server.address() as AddressInfo).port;
          if (req.headers.origin || ![`127.0.0.1:${port}`, `localhost:${port}`].includes(req.headers.host || '')) throw new ControlSessionError('SESSION_ORIGIN', 'Use the private chat bridge.', 403);
          const token = req.headers.authorization?.match(/^Bearer ([A-Za-z0-9_-]{32,256})$/)?.[1];
          const session = token ? this.options.sessions.sessionForToken(token) : null;
          if (!session) throw new ControlSessionError('UNAUTHORIZED', 'A current scoped session credential is required.', 401);
          if (active >= 8) throw new ControlSessionError('SESSION_BUSY', 'Control requests are at capacity.', 429);
          active++;
          try {
            if (req.method === 'GET' && (req.url === '/v1/control' || req.url?.startsWith('/v1/control?'))) {
              const query = controlStatusQuery(req.url);
              if (query.commandId) return write(200, { ok: true, session: projectControlSession(session, query), stateHash: null, nativeMetadataAvailable: false,
                notice: 'This receipt came from the saved session journal. Read ordinary control_status for a fresh state hash before preparing a new command.' });
              const state = await this.adapter(this.options.snapshot);
              // A slow native read must not disclose metadata after the owner revoked access.
              const current = this.options.sessions.sessionForToken(token!);
              if (!current || current.id !== session.id) throw new ControlSessionError('UNAUTHORIZED', 'This session expired or was revoked during the request.', 401);
              return write(200, projectControlStatus(current, state, query));
            }
            if (req.method !== 'POST' || !['/v1/control/command', '/v1/control/checkpoint', '/v1/control/revoke'].includes(req.url || '')) throw new ControlSessionError('SESSION_DENIED', 'This route is outside the control session.', 403);
            if (req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json') throw new ControlSessionError('JSON_REQUIRED', 'JSON is required.', 415);
            if (Number(req.headers['content-length'] || 0) > 64 * 1024) throw new ControlSessionError('REQUEST_TOO_LARGE', 'The request exceeds 64 KiB.', 413);
            const chunks: Buffer[] = []; let size = 0;
            for await (const chunk of req) { size += chunk.length; if (size > 64 * 1024) throw new ControlSessionError('REQUEST_TOO_LARGE', 'The request exceeds 64 KiB.', 413); chunks.push(chunk); }
            let body: any;
            try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new ControlSessionError('INVALID_JSON', 'Provide valid JSON.'); }
            if (req.url === '/v1/control/checkpoint') {
              const result = this.options.sessions.checkpoint(body, session.id);
              return write(200, { ...result, session: projectControlSession(result.session) });
            }
            if (req.url === '/v1/control/revoke') {
              if (!body || body.id !== session.id || !Number.isSafeInteger(body.expectedRevision) || typeof body.close !== 'boolean' || Object.keys(body).some(k => !['id', 'expectedRevision', 'close'].includes(k))) throw new ControlSessionError('SESSION_INVALID', 'Use this session id and current revision.');
              const result = this.options.sessions.revoke(body.id, body.expectedRevision, body.close);
              return write(200, { ...result, session: projectControlSession(result.session) });
            }
            const state = await this.adapter(this.options.snapshot);
            // ControlSessions owns the mutation deadline and durable uncertain
            // receipt. Give it the actual promise so retries share pending work.
            const result = await this.options.sessions.execute(session.id, body, state.snapshot, input => this.trackAdapter(() => this.options.command(input)));
            return write(200, { ...result, session: projectControlSession(result.session, { commandId: body.id }) });
          } finally { active--; }
        })().catch(error => {
          if (res.destroyed || res.headersSent) return;
          const known = error instanceof ControlSessionError;
          write(known ? error.status : 500, { ok: false, code: known ? error.code : 'SESSION_FAILED', error: known ? error.message : 'Control request could not be confirmed. Retain the original request id and inspect the saved state.' });
        });
      });
      server.requestTimeout = 15000; server.headersTimeout = 10000; server.keepAliveTimeout = 2000; server.maxHeadersCount = 24;
      server.maxConnections = 64;
      this.server = server;
      server.once('error', error => { this.opening = null; this.server = null; reject(error); });
      server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${(server.address() as AddressInfo).port}`));
    });
    return this.opening;
  }
  close(): Promise<void> {
    return this.closing ??= (async () => {
      try { await this.opening; } catch { /* A failed start has no live listener. */ }
      if (!this.server) return;
      const server = this.server;
      await new Promise<void>(resolve => { server.close(() => resolve()); server.closeAllConnections(); });
      this.server = null;
    })();
  }
}
