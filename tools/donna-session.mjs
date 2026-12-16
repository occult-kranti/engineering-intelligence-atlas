#!/usr/bin/env node
/** Local owner console. Credentials never appear in arguments, stdout or Git handoffs. */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { exportSessionHandoff } from './session-handoff.mjs';
import { normalizeRuntimeOrigin } from './daftar-runtime-mcp.mjs';
const require = createRequire(import.meta.url);
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { ControlSessions } = require(path.join(repoRoot, 'desktop-shell/dist/main/controlSessions.js'));
const [operation, inputFile] = process.argv.slice(2);
const directory = process.env.DAFTAR_SESSION_DIR;
if (!directory || !path.isAbsolute(directory)) {
  process.stderr.write('Set DAFTAR_SESSION_DIR to the private runtime control-sessions directory.\n'); process.exitCode = 2;
} else {
  try {
    // Connection validation must finish before a durable session/token exists.
    // Offline status, checkpoint and export do not need a network origin.
    const runtimeOrigin = operation === 'open' ? normalizeRuntimeOrigin(process.env.DAFTAR_RUNTIME_URL) : undefined;
    const service = new ControlSessions({ directory, repoRoot });
    let input;
    if (inputFile) {
      const fd = fs.openSync(inputFile, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
      try {
        const stat = fs.fstatSync(fd); if (!stat.isFile() || stat.size > 65536) throw new Error('Input must be a bounded regular JSON file.');
        const bytes = Buffer.alloc(65537); const length = fs.readSync(fd, bytes, 0, bytes.length, 0);
        if (length > 65536) throw new Error('Input too large'); input = JSON.parse(bytes.subarray(0, length).toString('utf8'));
      } finally { fs.closeSync(fd); }
    }
    let result;
    if (operation === 'status') result = service.snapshot();
    else if (operation === 'open') {
      result = service.open(input);
      result.connection = { command: 'node', args: [path.join(repoRoot, 'tools/daftar-runtime-mcp.mjs')], env: { DAFTAR_RUNTIME_URL: runtimeOrigin, DAFTAR_CONTROL_TOKEN_FILE: service.tokenFileForOwner(result.session.id), DAFTAR_CONTROL_MODE: 'scoped' } };
    } else if (operation === 'checkpoint') result = service.checkpoint(input);
    else if (operation === 'revoke' || operation === 'close') result = service.revoke(input?.id, input?.expectedRevision, operation === 'close');
    else if (operation === 'export') {
      if (!input || Object.keys(input).length !== 1 || typeof input.id !== 'string') throw new Error('Export request requires only the saved session id.');
      const session = service.snapshot().sessions.find(row => row.id === input.id);
      if (!session) throw new Error('Session not found');
      result = exportSessionHandoff(repoRoot, session);
    }
    else throw new Error('Use status, open <request.json>, checkpoint <handoff.json>, revoke <request.json>, close <request.json>, or export <request.json>.');
    process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  } catch (error) {
    process.stderr.write(JSON.stringify({ ok: false, code: error?.code || 'SESSION_FAILED', error: error?.name === 'ControlSessionError' ? error.message : 'Session operation failed. Inspect the input and private local storage.' }) + '\n');
    process.exitCode = 1;
  }
}
