"""Black-box checks for the Donna adapter. Run with python3 tests/bridge_test.py."""

import hashlib
import http.client
import json
import os
from pathlib import Path
import secrets
import selectors
import subprocess
import sys
import tempfile
import threading
import unittest
import uuid
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ADAPTER = Path(__file__).resolve().parents[1] / 'bridge' / 'donna-bridge.py'
LOCAL = '127.0.0.1'


class Runtime(BaseHTTPRequestHandler):
    """Minimal Daftar runtime. Never talks to a provider or starts a job."""

    def log_message(self, *args):
        pass

    def send_json(self, data, status=200):
        raw = json.dumps(data).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def authorized(self):
        if self.headers.get('Authorization') == 'Bearer ' + self.server.owner:
            return True
        self.send_json({'error': 'Invalid runtime token'}, 401)
        return False

    def do_GET(self):
        if not self.authorized():
            return
        if self.path == '/v1/status':
            self.send_json({'worker': {'enabled': False}})
        elif self.path == '/v1/office':
            self.send_json({'stateHash': 'a' * 64, 'snapshot': self.server.snapshot})
        elif self.path.startswith('/v1/models?'):
            self.send_json({'assignments': [{'companyId': 'co1', 'employeeId': 'donna',
                                             'model': 'model-1', 'digest': 'b' * 64}]})
        else:
            self.send_json({'error': 'Unexpected GET'}, 404)

    def do_POST(self):
        if not self.authorized():
            return
        self.server.paths.append(self.path)
        if self.path != '/v1/commands':
            return self.send_json({'error': 'Unexpected write'}, 404)
        data = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        self.server.commands.append(data)
        job = dict(data['command'], id='job-1', status='queued', summary='', usage={})
        self.server.snapshot['jobs'].append(job)
        if self.server.drop_response:
            self.close_connection = True
            return
        self.send_json({'ok': True, 'snapshot': self.server.snapshot})


def start_runtime():
    runtime = ThreadingHTTPServer((LOCAL, 0), Runtime)
    runtime.commands = []
    runtime.paths = []
    runtime.drop_response = False
    runtime.snapshot = {
        'companies': [{'id': 'co1', 'name': 'ACME', 'status': 'active'}],
        'offices': [{'id': 'of1', 'name': 'Office', 'companyId': 'co1', 'status': 'active'}],
        'employees': [{'id': 'donna', 'name': 'Donna', 'companyId': None,
                       'officeId': None, 'status': 'active'}],
        'jobs': [],
    }
    threading.Thread(target=runtime.serve_forever, args=(0.02,), daemon=True).start()
    return runtime


class BridgeTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.folder = Path(temp.name)
        self.runtime = start_runtime()
        self.addCleanup(self.runtime.server_close)
        self.addCleanup(self.runtime.shutdown)
        self.token = secrets.token_hex(32)
        self.runtime.owner = secrets.token_hex(32)
        owner_file = self.folder / 'owner-token'
        owner_file.write_text(self.runtime.owner)
        owner_file.chmod(0o600)
        self.config = {
            'mode': 'native', 'token': self.token, 'workspaceId': 'site-1',
            'controlTokenFile': str(owner_file), 'companyId': 'co1',
            'officeId': 'of1', 'employeeId': 'donna', 'provider': 'ollama',
            'model': 'model-1', 'maxUsd': 0, 'maxTokens': 16000, 'maxMinutes': 10,
        }
        self.env = {
            'PATH': os.defpath, 'HOME': str(self.folder),
            'DONNA_BRIDGE_PORT': '0', 'DONNA_JOB_DIR': str(self.folder / 'jobs'),
            'DAFTAR_RUNTIME_PORT': str(self.runtime.server_port),
        }
        self.job = {'requestId': str(uuid.uuid4()), 'task': 'Summarize the latest build',
                    'workspace': {'id': 'site-1', 'name': 'Example'}}
        self.start_bridge()

    def start_bridge(self, expect_rejection=None):
        config = self.folder / 'config.json'
        config.write_text(json.dumps(self.config))
        config.chmod(0o600)
        self.bridge = subprocess.Popen(
            [sys.executable, '-IBu', str(ADAPTER), '--config', str(config)],
            cwd=self.folder, env=self.env, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
            text=True)
        self.addCleanup(self.stop_bridge, self.bridge)
        if expect_rejection:
            _, errors = self.bridge.communicate(timeout=5)
            self.assertNotEqual(self.bridge.returncode, 0)
            self.assertTrue(expect_rejection in errors, 'Unexpected config validation error')
            return
        with selectors.DefaultSelector() as selector:
            selector.register(self.bridge.stdout, selectors.EVENT_READ)
            self.assertTrue(selector.select(timeout=5), 'Bridge startup timed out')
            line = self.bridge.stdout.readline().strip()
        if not line:
            errors = self.bridge.stderr.read().replace(self.token, '<redacted>')
            self.fail('Bridge failed to start: ' + errors.replace(self.runtime.owner, '<redacted>'))
        self.assertTrue(line.startswith(f'Donna bridge listening on http://{LOCAL}:'))
        self.port = int(line.rsplit(':', 1)[-1])

    @staticmethod
    def stop_bridge(process):
        if process.poll() is None:
            process.terminate()
            try:
                process.wait(timeout=3)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()
        process.stdout.close()
        process.stderr.close()

    def request(self, path, expected, body=None, authenticated=True):
        headers = {'Content-Type': 'application/json'}
        if authenticated:
            headers['Authorization'] = 'Bearer ' + self.token
        if body is not None:
            headers['Idempotency-Key'] = body['requestId']
        client = http.client.HTTPConnection(LOCAL, self.port, timeout=5)
        try:
            client.request('POST' if body is not None else 'GET', path,
                           json.dumps(body) if body is not None else None, headers)
            response = client.getresponse()
            raw = response.read().decode()
            if self.token in raw or self.runtime.owner in raw:
                self.fail('Response included a private test credential')
            statuses = (expected,) if isinstance(expected, int) else expected
            self.assertIn(response.status, statuses, raw)
            self.assertEqual(response.getheader('Cache-Control'), 'no-store')
            return json.loads(raw)
        finally:
            client.close()

    def test_pairing_requires_bearer_and_reports_worker_state(self):
        self.request('/health', 401, authenticated=False)
        self.request('/jobs', 401, self.job, authenticated=False)
        health = self.request('/health', 200)
        self.assertEqual(health['status'], 'ok')
        self.assertEqual(health['mode'], 'native')
        self.assertEqual(health['workspaceId'], 'site-1')
        self.assertIs(health['workersEnabled'], False)
        self.assertEqual(health['provider'], 'ollama')
        self.assertEqual(health['model'], 'model-1')
        self.assertEqual(health['maxUsd'], 0)
        self.assertEqual(self.runtime.paths, [])

    def test_setup_binds_assigned_model_and_keeps_owner_token_private(self):
        config = self.folder / 'wizard.json'
        args = [sys.executable, '-IBu', str(ADAPTER), '--setup', '--workspace-id', 'site-1',
                '--config', str(config)]
        # Accept the default local model, target and caps from the mock inventory.
        proc = subprocess.run(args, env=self.env, cwd=self.folder, capture_output=True,
                              input=self.config['controlTokenFile'] + '\n' * 8, text=True, timeout=5)
        self.assertEqual(proc.returncode, 0)
        self.assertEqual(config.stat().st_mode & 0o777, 0o600)
        if self.runtime.owner in proc.stdout + proc.stderr + config.read_text():
            self.fail('Setup copied the owner credential')
        saved = json.loads(config.read_text())
        dedicated = saved.pop('token')
        self.assertGreaterEqual(len(dedicated), 32)
        self.assertTrue(dedicated in proc.stdout)
        for key, value in self.config.items():
            if key != 'token':
                self.assertEqual(saved[key], value)
        self.assertEqual(self.runtime.paths, [])

    def test_wrong_workspace_or_bad_task_does_not_dispatch(self):
        self.request('/jobs', 403, dict(self.job, workspace={'id': 'site-2'}))
        self.request('/jobs', 400, dict(self.job, task=''))
        self.request('/jobs', 400, dict(self.job, requestId='invalid'))
        self.request('/jobs/' + '0' * 64, 404)
        self.assertEqual(self.runtime.paths, [])

    def test_inactive_employee_blocks_dispatch(self):
        self.runtime.snapshot['employees'][0]['status'] = 'inactive'
        self.request('/jobs', 409, self.job)
        self.assertEqual(self.runtime.paths, [])

    def test_queue_is_host_scoped_and_status_tracks_native_completion(self):
        # A caller can describe the task but cannot override the host's policy.
        proposed = dict(self.job, employeeId='other', maxUsd=5, provider='openai',
                        allowedTools=['unassigned'], model='other-model', maxTokens=50)
        result = self.request('/jobs', 202, proposed)
        # Sites predicts the receipt ID before POST so it can recover after a timeout.
        self.assertEqual(result['jobId'], hashlib.sha256(self.job['requestId'].encode()).hexdigest())
        path = '/jobs/' + result['jobId']
        self.request(path, 401, authenticated=False)
        queued = self.request(path, 200)
        self.assertEqual(queued['status'], 'queued')
        self.assertEqual(queued['nativeId'], 'job-1')
        self.assertEqual(len(self.runtime.commands), 1)
        envelope = self.runtime.commands[0]
        self.assertEqual(envelope['expectedStateHash'], 'a' * 64)
        command = envelope['command']
        self.assertEqual(command['action'], 'enqueue_job')
        self.assertEqual(command['goal'], self.job['task'])
        self.assertEqual(command['idempotencyKey'], envelope['id'])
        self.assertEqual(command['allowedTools'], [])
        self.assertEqual(command['mode'], 'provider')
        self.assertIs(command['authorized'], True)
        for key in ('companyId', 'officeId', 'employeeId', 'provider', 'model',
                    'maxUsd', 'maxTokens', 'maxMinutes'):
            self.assertEqual(command[key], self.config[key], key)
        self.runtime.snapshot['jobs'][0].update(
            status='completed', summary='Build checked', usage={'inputTokens': 27, 'private': 1})
        finished = self.request(path, 200)
        self.assertEqual(finished['jobId'], result['jobId'])
        self.assertEqual(finished['status'], 'completed')
        self.assertEqual(finished['output'], 'Build checked')
        self.assertEqual(finished['usage'], {'inputTokens': 27})
        # A queued job is not permission to enable a worker.
        self.assertEqual(self.runtime.paths, ['/v1/commands'])

    def test_restart_does_not_repeat_a_request(self):
        first = self.request('/jobs', 202, self.job)
        self.stop_bridge(self.bridge)
        self.start_bridge()
        duplicate = self.request('/jobs', 200, self.job)
        self.assertEqual(first['jobId'], duplicate['jobId'])
        self.request('/jobs', 409, dict(self.job, task='Different work'))
        self.request('/jobs', 403, dict(self.job, workspace={'id': 'site-2'}))
        self.assertEqual(self.runtime.paths, ['/v1/commands'])

    def test_repairing_to_another_workspace_hides_old_jobs(self):
        job = self.request('/jobs', 202, self.job)
        self.stop_bridge(self.bridge)
        self.config['workspaceId'] = 'site-2'
        self.start_bridge()
        self.request('/jobs/' + job['jobId'], 404)
        self.assertEqual(self.runtime.paths, ['/v1/commands'])

    def test_concurrent_retries_enqueue_once(self):
        with ThreadPoolExecutor(max_workers=4) as pool:
            requests = [pool.submit(self.request, '/jobs', (200, 202), self.job)
                        for _ in range(4)]
            self.assertEqual(len({request.result()['jobId'] for request in requests}), 1)
        self.assertEqual(self.runtime.paths, ['/v1/commands'])

    def test_lost_acknowledgement_reconciles_without_resubmission(self):
        self.runtime.drop_response = True
        first = self.request('/jobs', 202, self.job)
        self.assertEqual(first['status'], 'needs-review')
        current = self.request('/jobs/' + first['jobId'], 200)
        self.assertEqual(current['nativeId'], 'job-1')
        self.assertEqual(current['status'], 'queued')
        self.request('/jobs', 200, self.job)
        self.assertEqual(self.runtime.paths, ['/v1/commands'])

    def test_cloud_provider_requires_explicit_host_opt_in(self):
        self.stop_bridge(self.bridge)
        self.config.update(provider='openai', maxUsd=1,
                           priceRates={'inputUsdPerMillion': 1, 'outputUsdPerMillion': 5})
        self.start_bridge(expect_rejection='allowCloud')
        self.assertEqual(self.runtime.paths, [])


if __name__ == '__main__':
    unittest.main(verbosity=2)
