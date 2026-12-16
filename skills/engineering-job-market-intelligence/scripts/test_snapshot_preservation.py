"""Offline evidence-publication regressions; no collector, network or ijson is run."""
import contextlib
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import sys
import tempfile
import types
import unittest
from unittest import mock

HERE = Path(__file__).resolve().parent
SOURCE = Path(os.environ.get("SKILL_TEST_SOURCE_DIR", HERE))
sys.path.insert(0, str(SOURCE))

def load(name):
    # Optional collection/parser dependencies are inert import-only stubs.
    # main() is exercised with a synthetic collector and a small JSON scan fixture.
    modules = {key: types.ModuleType(key) for key in
               ("requests", "requests.adapters", "bs4", "urllib3", "urllib3.util", "urllib3.util.retry", "ijson", "ijson.common")}
    modules["requests.adapters"].HTTPAdapter = object
    modules["urllib3.util.retry"].Retry = object
    modules["bs4"].BeautifulSoup = object
    modules["ijson.common"].ObjectBuilder = object
    spec = importlib.util.spec_from_file_location(name, SOURCE / (name + ".py"))
    module = importlib.util.module_from_spec(spec)
    with mock.patch.dict(sys.modules, modules):
        spec.loader.exec_module(module)
    return module

collector = load("public_jobs_snapshot")
diff = load("snapshot_diff")


def identity(path):
    return hashlib.sha256(path.read_bytes()).hexdigest(), path.stat().st_mtime_ns


class SnapshotPreservationTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.previous = self.root / "previous.json"
        self.current = self.root / "current.json"
        self.previous.write_text(json.dumps({"retrieved_at": "before", "records": [{"source": "fixture", "company": "example", "source_job_id": "1", "title": "before"}], "failures": []}))
        self.current.write_text(json.dumps({"retrieved_at": "after", "records": [{"source": "fixture", "company": "example", "source_job_id": "2", "title": "after"}], "failures": []}))
        self.before = {str(p): identity(p) for p in (self.previous, self.current)}
        self.calls = []
        calls = self.calls
        class FixtureCollector:
            def __init__(self, *_args):
                calls.append("collector")
                self.logs = [{"source": "fixture", "network_requests": 0}]
            def amazon(self, *_args):
                return [{"source": "fixture", "source_job_id": "synthetic"}]
        self.fixture_collector = FixtureCollector
        def fixture_scan(path, callback):
            calls.append("scan")
            data = json.loads(Path(path).read_text())
            for record in data["records"]:
                callback(record)
            return data["retrieved_at"], data["failures"]
        self.addCleanup(mock.patch.stopall)
        mock.patch.object(collector, "Collector", FixtureCollector).start()
        mock.patch.object(diff, "scan_snapshot", fixture_scan).start()
        mock.patch("socket.socket", side_effect=AssertionError("network forbidden in fixture tests")).start()

    def invoke(self, module, args):
        with mock.patch.object(sys, "argv", [module.__name__] + list(map(str, args))), contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            return module.main()

    def preserved(self):
        for path in (self.previous, self.current):
            self.assertEqual(identity(path), self.before[str(path)])

    def diff_args(self, output):
        return ["--previous", self.previous, "--current", self.current, "--output", output]

    def test_collector_collision_is_rejected_before_any_collection(self):
        with self.assertRaises(SystemExit) as raised:
            self.invoke(collector, ["--amazon", "--output", self.previous])
        self.assertEqual(raised.exception.code, 2)
        self.assertEqual(self.calls, [])
        self.preserved()

    def reject_alias(self, alias):
        with self.assertRaises(SystemExit):
            self.invoke(diff, self.diff_args(alias))
        self.assertEqual(self.calls, [])
        self.preserved()

    def test_diff_previous_input_alias_is_rejected_before_scanning(self):
        self.reject_alias(self.previous)

    def test_diff_current_input_alias_is_rejected_before_scanning(self):
        self.reject_alias(self.current)

    def test_diff_symlink_alias_preserves_both_inputs(self):
        alias = self.root / "symlink.json"
        alias.symlink_to(self.previous)
        self.reject_alias(alias)

    def test_diff_hardlink_alias_preserves_both_inputs(self):
        alias = self.root / "hardlink.json"
        os.link(self.previous, alias)
        self.reject_alias(alias)

    def test_dangling_output_symlink_is_not_followed(self):
        target = self.root / "must-not-be-created.json"
        link = self.root / "link.json"
        link.symlink_to(target)
        with self.assertRaises(SystemExit):
            self.invoke(collector, ["--amazon", "--output", link])
        self.assertTrue(link.is_symlink())
        self.assertFalse(target.exists())
        self.assertEqual(self.calls, [])

    def test_collector_creates_a_new_fixture_snapshot(self):
        output = self.root / "nested" / "new.json"
        self.assertEqual(self.invoke(collector, ["--amazon", "--output", output]), 0)
        result = json.loads(output.read_text())
        self.assertEqual(result["record_count"], 1)
        self.assertEqual(result["crawl_log"][0]["network_requests"], 0)
        self.preserved()

    def test_diff_creates_new_report_and_preserves_source_bytes_and_mtime(self):
        output = self.root / "nested" / "changes.json"
        self.invoke(diff, self.diff_args(output))
        data = json.loads(output.read_text())
        self.assertEqual(data["summary"]["added"], 1)
        self.assertEqual(data["summary"]["removed_or_disappeared"], 1)
        self.preserved()

    def test_output_created_during_collection_is_not_replaced(self):
        output = self.root / "race.json"
        original_amazon = self.fixture_collector.amazon
        def racing(instance, *args):
            output.write_bytes(b"independent evidence")
            return original_amazon(instance, *args)
        with mock.patch.object(self.fixture_collector, "amazon", racing), self.assertRaises(SystemExit):
            self.invoke(collector, ["--amazon", "--output", output])
        self.assertEqual(output.read_bytes(), b"independent evidence")
        self.preserved()

    def test_incomplete_current_run_still_suppresses_removals(self):
        data = json.loads(self.current.read_text())
        data["failures"] = [{"source": "fixture", "error": "synthetic source unavailable"}]
        self.current.write_text(json.dumps(data))
        self.before[str(self.current)] = identity(self.current)
        output = self.root / "incomplete.json"
        self.invoke(diff, self.diff_args(output))
        result = json.loads(output.read_text())
        self.assertEqual(result["summary"]["removed_or_disappeared"], 0)
        self.assertTrue(result["summary"]["removals_suppressed_for_incomplete_current_run"])
        self.preserved()

    def test_malformed_input_closes_sqlite_and_publishes_no_report(self):
        connection = diff.sqlite3.connect(":memory:")
        output = self.root / "must-not-exist.json"
        with mock.patch.object(diff.sqlite3, "connect", return_value=connection), \
             mock.patch.object(diff, "scan_snapshot", side_effect=diff.SnapshotError("synthetic malformed JSON")), self.assertRaises(SystemExit):
            self.invoke(diff, self.diff_args(output))
        with self.assertRaises(diff.sqlite3.ProgrammingError):
            connection.execute("SELECT 1")
        self.assertFalse(output.exists())
        self.preserved()


if __name__ == "__main__":
    unittest.main()
