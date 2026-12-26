#!/usr/bin/env python3
"""Donna Site bridge for Python 3.9+. Run on the host of the Daftar runtime.

  python3 donna-bridge.py --setup --workspace-id SITE_WORKSPACE_ID
  python3 donna-bridge.py

Use --config PATH with either command to override the config location.
Put an HTTPS proxy in front of loopback port 8765, never the native owner API.
Setup reads inventory only. It cannot start workers or provision infrastructure.
A valid bridge token can submit authorized jobs within the configured policy.
Keep that token private. Replace it locally to revoke a compromised token.

Optional custom mode: set DONNA_RUNNER to an absolute executable path and
DONNA_BRIDGE_TOKEN to a random secret. Set DONNA_WORKSPACE_ID to bind it.
The runner receives JSON via stdin and should return public output on stdout.
No submitted task is directly executed by this bridge.
"""
import argparse
import concurrent.futures
import hashlib
import hmac
import http.client
import json
import math
import os
from pathlib import Path
import re
import secrets
import stat
import subprocess
import tempfile
import threading
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlencode

DEFAULT_CONFIG = Path.home() / '.config/donna-bridge/config.json'
OWNER_FILE = '/opt/daftar/deploy/secrets/control-token'
LOCAL = '127.0.0.1'
MAX_REPLY = 10 * 1024 * 1024
TERMINAL = {'completed', 'cancelled', 'failed', 'budget-exhausted'}
STATUSES = TERMINAL | {'queued', 'waiting-budget', 'running', 'paused', 'needs-review'}


class Failure(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def check(condition, message):
    if not condition:
        raise ValueError(message)


def number(value, low, high):
    return type(value) in (int, float) and low <= value <= high and math.isfinite(value)


def clean(value, limit=200):
    return (isinstance(value, str) and value.isprintable() and bool(value.strip())
            and len(value.encode()) <= limit)


def private_file(path):
    # Check the open descriptor. Never follow a symlink to an unrelated secret.
    fd = os.open(path, os.O_RDONLY | getattr(os, 'O_NOFOLLOW', 0) | os.O_NONBLOCK)
    with os.fdopen(fd, 'r', encoding='utf-8') as source:
        info = os.fstat(fd)
        check(stat.S_ISREG(info.st_mode) and not info.st_mode & 0o077,
              'Config and token files must be private regular files (0400 or 0600).')
        check(info.st_size <= 512000, 'Unexpectedly large private file.')
        return source.read()


def save(path, data, create=False):
    """Persist before dispatch, including the exact owner-command envelope."""
    fd, tmp = tempfile.mkstemp(dir=path.parent)
    try:
        with os.fdopen(fd, 'w', encoding='utf-8') as dest:
            json.dump(data, dest, allow_nan=False, indent=2)
            dest.flush()
            os.fsync(dest.fileno())
        if create:
            os.link(tmp, path)  # Never silently overwrite an existing setup or job.
        else:
            os.replace(tmp, path)
        directory = os.open(path.parent, os.O_RDONLY)
        try:
            os.fsync(directory)
        finally:
            os.close(directory)
    finally:
        Path(tmp).unlink(missing_ok=True)


def validate(c):
    check(isinstance(c, dict), 'Expected a JSON configuration object.')
    token = c.get('token')
    check(clean(token, 512) and token.isascii() and len(token) >= 32,
          'Set a random bridge token of at least 32 ASCII characters.')
    if c.get('mode') == 'runner':
        path = c.get('runner', '')
        check(os.path.isabs(path) and os.path.isfile(path) and os.access(path, os.X_OK),
              'DONNA_RUNNER must be an absolute executable file.')
        return
    check(c.get('mode') == 'native', 'Expected native or runner mode.')
    for field in ('workspaceId', 'companyId', 'officeId', 'employeeId', 'model'):
        check(clean(c.get(field)), 'Invalid or missing ' + field)
    check(not c['model'].startswith(('sk-', 'ghp_', 'github_pat_', 'Bearer ')) and c['model'] != token,
          'Use a model name, never an API key.')
    check(os.path.isabs(c.get('controlTokenFile', '')), 'Use an absolute control token file path.')
    check(type(c.get('maxTokens')) is int and 1 <= c['maxTokens'] <= 1000000,
          'maxTokens must be 1 to 1000000.')
    check(number(c.get('maxMinutes'), 0.01, 1440), 'maxMinutes must be 0.01 to 1440.')
    if c.get('provider') == 'ollama':
        check(number(c.get('maxUsd'), 0, 0), 'Ollama requires maxUsd 0.')
        return
    check(c.get('provider') in ('openai', 'anthropic'), 'Unsupported native provider.')
    check(c.get('allowCloud') is True, 'Cloud requires explicit allowCloud approval.')
    check(number(c.get('maxUsd'), 0.000001, 1000), 'Cloud jobs need a positive USD cap up to 1000.')
    rates = c.get('priceRates')
    for key in ('inputUsdPerMillion', 'outputUsdPerMillion'):
        check(isinstance(rates, dict) and number(rates.get(key), 0.000001, 100000),
              'Cloud jobs require verified positive input and output rates per million.')


def owner_key(config):
    key = private_file(config['controlTokenFile']).strip()
    check(re.fullmatch(r'[A-Za-z0-9_-]{32,256}', key), 'Invalid native control token file.')
    check(key != config.get('token'), 'The bridge and owner tokens must be different.')
    check(key != config.get('model'), 'Use a model name, never an API key.')
    return key


def native(c, path, payload=None):
    """Use only the local runtime. No browser access, outbound proxies or redirects."""
    conn = http.client.HTTPConnection(LOCAL, int(os.getenv('DAFTAR_RUNTIME_PORT', '8788')), timeout=8)
    try:
        headers = {'Authorization': 'Bearer ' + owner_key(c), 'Content-Type': 'application/json'}
        body = None if payload is None else json.dumps(payload, allow_nan=False).encode()
        conn.request('GET' if body is None else 'POST', path, body, headers)
        response = conn.getresponse()
        if not 200 <= response.status < 300:
            # Never surface unfiltered owner responses or logs.
            if 400 <= response.status < 500:
                raise Failure(409 if response.status == 409 else 422,
                              'Daftar rejected the operation (HTTP %d). Check scope, policy and state.' % response.status)
            raise Failure(503, 'Daftar is unavailable. Check its local status.')
        raw = response.read(MAX_REPLY + 1)
        if len(raw) > MAX_REPLY:
            raise Failure(502, 'Native snapshot exceeds the bridge limit.')
        result = json.loads(raw)
        if not isinstance(result, dict) or result.get('ok') is False:
            raise Failure(502, 'Daftar returned an unconfirmed outcome.')
        return result
    except (OSError, http.client.HTTPException, ValueError, RecursionError) as exc:
        raise Failure(503, 'Check the local Daftar runtime and owner token file.') from exc
    finally:
        conn.close()


def office(c):
    result = native(c, '/v1/office')
    snapshot = result.get('snapshot')
    if (not isinstance(snapshot, dict) or not isinstance(result.get('stateHash'), str)
            or not re.fullmatch('[0-9a-f]{64}', result['stateHash'])
            or not all(isinstance(snapshot.get(k), list)
                       for k in ('companies', 'offices', 'employees', 'jobs'))):
        raise Failure(502, 'Invalid native office projection.')
    return result


def active(items, **criteria):
    return [row for row in items if row.get('status', 'active') == 'active'
            and all(row.get(k) == v for k, v in criteria.items())]


def employees(c, snapshot):
    return [row for row in active(snapshot['employees'])
            if row.get('companyId') in (None, c['companyId'])
            and row.get('officeId') in (None, c['officeId'])]


def binding(c, snapshot):
    if (not active(snapshot['companies'], id=c['companyId'])
            or not active(snapshot['offices'], companyId=c['companyId'], id=c['officeId'])
            or not active(employees(c, snapshot), id=c['employeeId'])):
        raise Failure(409, 'The configured company, office or employee is inactive or missing.')
    return active(employees(c, snapshot), id=c['employeeId'])[0]


def worker_enabled(c):
    enabled = native(c, '/v1/status').get('worker', {}).get('enabled')
    if not isinstance(enabled, bool):
        raise Failure(502, 'Daftar did not report worker status.')
    return enabled


def select(label, items):
    check(items, 'No active ' + label + ' available for this scope.')
    print('Choose ' + label)
    for idx, row in enumerate(items, 1):
        print('  %d. %s [%s]' % (idx, ascii(row.get('name', '')), ascii(row['id'])))
    while True:
        choice = input('Number [1]: ').strip() or '1'
        if choice.isdecimal() and 1 <= int(choice) <= len(items):
            return items[int(choice) - 1]['id']


def prompt(label, default=''):
    value = input(label + (' [' + str(default) + ']' if default != '' else '') + ': ').strip()
    return value or str(default)


def setup(path, workspace):
    check(not path.exists(), 'Config already exists. Use a separate --config path for a new binding.')
    workspace = workspace or prompt('Site workspace ID')
    check(clean(workspace), 'A Site workspace ID is required.')
    control = Path(prompt('Local Daftar control token file path', OWNER_FILE)).expanduser().absolute()
    c = dict(mode='native', token=secrets.token_urlsafe(36), workspaceId=workspace,
             controlTokenFile=str(control))
    owner_key(c)
    snapshot = office(c)['snapshot']
    print('Workers are', 'enabled.' if worker_enabled(c) else 'paused. Only the owner can start them.')
    c['companyId'] = select('company', active(snapshot['companies']))
    c['officeId'] = select('office', active(snapshot['offices'], companyId=c['companyId']))
    c['employeeId'] = select('employee', employees(c, snapshot))
    c['provider'] = select('inference provider', [
        dict(id='ollama', name='Local Ollama'), dict(id='openai', name='OpenAI API'),
        dict(id='anthropic', name='Anthropic API')])
    if c['provider'] == 'ollama':
        query = urlencode({k: c[k] for k in ('companyId', 'employeeId')})
        pool = native(c, '/v1/models?' + query)
        scope = pool.get('snapshot', pool)
        models = [dict(id=a['model'], name='Assigned local model')
                  for a in scope.get('assignments', [])
                  if a.get('companyId') == c['companyId'] and a.get('employeeId') == c['employeeId']
                  and a.get('model') and a.get('digest')]
        check(models, 'Assign a verified local Ollama model in Daftar before setup.')
        c.update(model=select('assigned model', models), maxUsd=0)
    else:
        print('Use a model already configured on this host. Enter verified USD rates, never an API key.')
        c.update(model=prompt('Model ID'), maxUsd=float(prompt('Maximum USD per job')),
                 priceRates=dict(inputUsdPerMillion=float(prompt('Input USD per million tokens')),
                                 outputUsdPerMillion=float(prompt('Output USD per million tokens'))))
        print('Each signed job can spend up to $%s. Daftar controls overall budgets.' % c['maxUsd'])
        c['allowCloud'] = input('Type ALLOW to authorize future paid jobs: ').strip() == 'ALLOW'
    c.update(maxTokens=int(prompt('Maximum tokens per job', 16000)),
             maxMinutes=float(prompt('Maximum minutes per job', 10)))
    validate(c)
    owner_key(c)
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    save(path, c, create=True)
    print('Saved private config to', path)
    print('Enter this dedicated token only in your Site bridge credential. Keep the owner token on this host.')
    print('Bridge token:', c['token'])
    print('No jobs were sent. Worker settings are unchanged.')


def public(job):
    return {k: job[k] for k in ('jobId', 'status', 'output', 'error', 'nativeId', 'usage') if k in job}


def reconcile(job, snapshot):
    """Expose only the matching job summary and numeric usage, never the office."""
    cmd = job['envelope']['command']
    for record in snapshot.get('jobs', []):
        if (record.get('companyId') != cmd['companyId'] or
                record.get('idempotencyKey') != cmd['idempotencyKey']):
            continue
        if any(record.get(k) != cmd[k] for k in ('officeId', 'employeeId', 'goal')):
            raise Failure(409, 'Native receipt does not match this assignment.')
        status = record.get('status')
        if status not in STATUSES or not clean(record.get('id')):
            raise Failure(502, 'Invalid native job receipt.')
        job.update(nativeId=record['id'], status=status)
        job.pop('error', None)
        if isinstance(record.get('summary'), str):
            job['output'] = record['summary'][:40000]
        if status in ('failed', 'needs-review', 'budget-exhausted'):
            job['error'] = 'Check the saved Daftar job for details before taking further action.'
        usage = record.get('usage')
        if isinstance(usage, dict):
            job['usage'] = {k: usage[k] for k in ('inputTokens', 'outputTokens', 'costUsd')
                            if number(usage.get(k), 0, 1e18)}
        return True
    return False


class Bridge:
    def __init__(self, config, root):
        self.c = config
        self.root = root
        self.lock = threading.Lock()
        self.pool = concurrent.futures.ThreadPoolExecutor(max_workers=2)
        self.running = set()
        self.root.mkdir(mode=0o700, parents=True, exist_ok=True)

    def health(self):
        c = self.c
        enabled = True
        if c['mode'] == 'native':
            enabled = worker_enabled(c)
            binding(c, office(c)['snapshot'])
        info = dict(status='ok', mode=c['mode'], workspaceId=c.get('workspaceId'),
                    workersEnabled=enabled, provider=c.get('provider'),
                    model=c.get('model'), maxUsd=c.get('maxUsd'))
        if c['mode'] == 'native':
            info.update({k: c[k] for k in ('companyId', 'officeId', 'employeeId', 'maxTokens', 'maxMinutes')})
            keys = ('inputUsdPerMillion', 'outputUsdPerMillion')
            info['priceRates'] = {k: 0 if c['provider'] == 'ollama' else c['priceRates'][k] for k in keys}
        return info

    def run(self, path, job):
        job['status'] = 'running'
        save(path, job)
        try:
            env = os.environ.copy()
            env.pop('DONNA_BRIDGE_TOKEN', None)
            result = subprocess.run([self.c['runner']], input=json.dumps(job), text=True, env=env,
                                    stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                                    timeout=1800, check=False)
            if result.returncode == 0:
                job.update(status='completed', output=result.stdout[-40000:])
            else:
                job.update(status='failed', error='Runner exited unsuccessfully. Check the host.')
        except subprocess.TimeoutExpired:
            job.update(status='needs-review', error='Runner timed out. Check before retrying.')
        except Exception:
            job.update(status='failed', error='Runner unavailable. Check the host.')
        with self.lock:
            save(path, job)
            self.running.discard(job['jobId'])

    def read(self, path):
        job = json.loads(private_file(path))
        c = self.c
        if ((c.get('workspaceId') and job['workspace'].get('id') != c['workspaceId']) or
                ('envelope' in job) != (c['mode'] == 'native')):
            raise Failure(404, 'Job not found.')
        if c['mode'] == 'native':
            cmd = job['envelope']['command']
            if any(cmd[k] != c[k] for k in ('companyId', 'officeId', 'employeeId')):
                raise Failure(404, 'Job not found.')
        elif job['status'] in ('queued', 'running') and job['jobId'] not in self.running:
            job.update(status='needs-review', error='Runner restarted. Verify this job on the host.')
            save(path, job)
        return job

    def poll(self, job_id):
        path = self.root / (job_id + '.json')
        with self.lock:
            if not path.exists():
                raise Failure(404, 'Job not found.')
            job = self.read(path)
            if 'envelope' in job and job['status'] not in TERMINAL:
                if reconcile(job, office(self.c)['snapshot']):
                    save(path, job)
                else:
                    job.update(status='needs-review', error='Job not visible in Daftar. Verify before retrying.')
            return public(job)

    def enqueue(self, path, job):
        c = self.c
        current = office(c)
        employee = binding(c, current['snapshot'])
        cmd = {key: c[key] for key in ('companyId', 'officeId', 'employeeId', 'provider',
                                      'model', 'maxTokens', 'maxUsd', 'maxMinutes')}
        # A client cannot set tools, policy, provider, employee or worker state.
        cmd.update(action='enqueue_job', mode='provider', authorized=True, goal=job['task'],
                   idempotencyKey=job['jobId'], allowedTools=[])
        if employee.get('departmentId'):
            cmd['departmentId'] = employee['departmentId']
        if c['provider'] != 'ollama':
            cmd['priceRates'] = {k: c['priceRates'][k] for k in ('inputUsdPerMillion', 'outputUsdPerMillion')}
        job['envelope'] = dict(id=job['jobId'], expectedStateHash=current['stateHash'], command=cmd)
        job.update(status='needs-review', error='Unconfirmed dispatch. Check this job before resubmitting.')
        save(path, job, create=True)
        try:
            receipt = native(c, '/v1/commands', job['envelope'])
            if receipt.get('ok') is True and receipt.get('id', job['jobId']) == job['jobId']:
                job.update(status='queued')
                job.pop('error', None)
                if receipt.get('snapshot'):
                    reconcile(job, receipt['snapshot'])
        except Failure as exc:
            # A lost receipt may already have committed. GET reconciles by key.
            # Never mint another ID, auto-retry an uncertain job or start workers.
            if exc.status in (409, 422):
                job.update(status='failed', error=str(exc))
                save(path, job)
                raise
        save(path, job)
        return 202, public(job)

    def submit(self, request_id, data):
        task = data.get('task')
        workspace = data.get('workspace', {})
        if (not isinstance(task, str) or not task.strip() or len(task) > 8000 or len(task.encode()) > 20000
                or not isinstance(workspace, dict) or data.get('requestId', request_id) != request_id):
            raise Failure(400, 'Valid task, workspace and matching UUID required.')
        if self.c.get('workspaceId') and workspace.get('id') != self.c['workspaceId']:
            raise Failure(403, 'This bridge is bound to a different workspace.')
        workspace = {k: str(workspace[k])[:200] for k in ('id', 'name') if k in workspace}
        job_id = hashlib.sha256(request_id.encode()).hexdigest()
        path = self.root / (job_id + '.json')
        with self.lock:
            if path.exists():
                job = self.read(path)
                if job['task'] != task or job['workspace'].get('id') != workspace.get('id'):
                    raise Failure(409, 'The request UUID already belongs to a different job.')
                return 200, public(job)
            job = dict(jobId=job_id, status='queued', requestId=request_id, task=task, workspace=workspace)
            if self.c['mode'] == 'native':
                return self.enqueue(path, job)
            save(path, job, create=True)
            self.running.add(job_id)
            self.pool.submit(self.run, path, job.copy())
            return 202, dict(jobId=job_id, status='accepted')


class Handler(BaseHTTPRequestHandler):
    timeout = 15

    def log_message(self, *args):
        pass  # Do not log request bodies, URLs or authorization headers.

    def handle_api(self):
        bridge = self.server.bridge
        auth = self.headers.get('Authorization', '').encode()
        if not hmac.compare_digest(auth, ('Bearer ' + bridge.c['token']).encode()):
            raise Failure(401, 'Unauthorized')
        if self.command == 'GET':
            if self.path == '/health':
                return 200, bridge.health()
            match = re.fullmatch(r'/jobs/([a-f0-9]{64})', self.path)
            if match:
                return 200, bridge.poll(match[1])
        elif self.path == '/jobs':
            try:
                size = int(self.headers.get('Content-Length', '0'))
                if not 0 < size <= 50000 or self.headers.get('Transfer-Encoding'):
                    raise Failure(413, 'Invalid request size')
                data = json.loads(self.rfile.read(size))
                request_id = str(uuid.UUID(self.headers.get('Idempotency-Key', '')))
                if not isinstance(data, dict):
                    raise ValueError()
                return bridge.submit(request_id, data)
            except (ValueError, TypeError, RecursionError):
                raise Failure(400, 'Valid JSON task and request UUID required.')
        raise Failure(404, 'Not found')

    def dispatch(self):
        try:
            status, data = self.handle_api()
        except Failure as exc:
            status, data = exc.status, {'error': str(exc)}
        except Exception:
            status, data = 500, {'error': 'Bridge operation failed. Check local configuration and storage.'}
        raw = json.dumps(data).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Length', str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    do_GET = dispatch
    do_POST = dispatch


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--setup', action='store_true', help='Create a native binding from local inventory.')
    parser.add_argument('--workspace-id', help='Site workspace ID for --setup.')
    parser.add_argument('--config', type=Path, help='Private JSON config (default: ~/.config/donna-bridge/config.json)', default=None)
    args = parser.parse_args()
    os.umask(0o077)
    config = (args.config or DEFAULT_CONFIG).expanduser().absolute()
    if args.setup:
        return setup(config, args.workspace_id)
    if args.workspace_id:
        parser.error('--workspace-id is only used during --setup')
    if args.config is None and os.environ.get('DONNA_RUNNER'):
        c = dict(mode='runner', runner=os.environ['DONNA_RUNNER'],
                 token=os.getenv('DONNA_BRIDGE_TOKEN', ''), workspaceId=os.getenv('DONNA_WORKSPACE_ID'))
    else:
        check(config.exists(), 'Run --setup --workspace-id SITE_WORKSPACE_ID to create the bridge config.')
        c = json.loads(private_file(config))
    validate(c)
    if c['mode'] == 'native':
        owner_key(c)
    root = Path(os.getenv('DONNA_JOB_DIR') or (config.parent / 'jobs' if c['mode'] == 'native' else './donna-jobs'))
    bridge = Bridge(c, root.expanduser().absolute())
    port = int(os.getenv('DONNA_BRIDGE_PORT', '8765'))
    with ThreadingHTTPServer((LOCAL, port), Handler) as server:
        server.bridge = bridge
        print('Donna bridge listening on http://%s:%d' % server.server_address, flush=True)
        server.serve_forever()


if __name__ == '__main__':
    try:
        main()
    except (OSError, Failure, ValueError, EOFError) as exc:
        raise SystemExit(str(exc))
    except KeyboardInterrupt:
        pass
