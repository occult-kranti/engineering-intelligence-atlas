"""Offline safety regressions. Synthetic child programs never load asset parsers."""
import contextlib
import hashlib
import io
import json
import os
from pathlib import Path
import sys
import tempfile
import time
import types
import unittest
from unittest import mock

import mesh_audit as audit


class Array:
    def __init__(self, values, kind="f"):
        self.values = values
        self.shape = (len(values), len(values[0])) if values and isinstance(values[0], list) else (len(values),)
        self.dtype = types.SimpleNamespace(kind=kind)
    def __len__(self):
        return len(self.values)
    @property
    def flat(self):
        return (value for row in self.values for value in row) if len(self.shape) == 2 else iter(self.values)
    def min(self):
        return min(self.flat)
    def max(self):
        return max(self.flat)
    def tolist(self):
        return self.values


class Mesh:
    def __init__(self):
        self.vertices = Array([[0., 0., 0.], [1., 0., 0.], [0., 1., 0.]])
        self.faces = Array([[0, 1, 2]], "i")
        self.area_faces = [0.5]
        self.bounds = Array([[0., 0., 0.], [1., 1., 0.]])
        self.extents = Array([1., 1., 0.])
        self.is_watertight = False
        self.is_winding_consistent = True
        self.is_volume = False
        self.volume = 0.
        self.euler_number = 1


class Scene:
    def __init__(self, *meshes):
        self.geometry = dict(enumerate(meshes))


LIBRARY = types.SimpleNamespace(Scene=Scene, Trimesh=Mesh)


class MeshAuditTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.source = self.root / "fixture.stl"
        self.source.write_bytes(b"synthetic identity-only fixture; not a parsed mesh")
        self.original = self.source.read_bytes()
        self.original_stat = self.source.stat()

    def run_cli(self, *extra, output=None):
        target = output or self.root / "report.json"
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            return audit.main(["--input", str(self.source), "--units", "mm", "--tolerance", "0.01",
                               "--output", str(target), *extra])

    def assert_preserved(self):
        self.assertEqual(self.source.read_bytes(), self.original)
        self.assertEqual(self.source.stat().st_mtime_ns, self.original_stat.st_mtime_ns)

    def test_metadata_mode_has_no_parser_or_subprocess(self):
        with mock.patch.object(audit, "isolated_parse", side_effect=AssertionError("parser forbidden")), \
             mock.patch.object(audit.subprocess, "Popen", side_effect=AssertionError("child forbidden")):
            self.assertEqual(self.run_cli("--metadata-only"), 0)
        report = json.loads((self.root / "report.json").read_text())
        self.assertEqual(report["analysis_status"], "metadata_only")
        self.assertEqual(report["sha256"], hashlib.sha256(self.original).hexdigest())
        self.assertIsNone(report["mesh_count"])
        self.assertIsNone(report["library"])
        self.assert_preserved()

    def test_output_aliases_or_existing_reports_are_not_replaced(self):
        link = self.root / "alias.json"
        link.symlink_to(self.source)
        hardlink = self.root / "hardlink.json"
        os.link(self.source, hardlink)
        existing = self.root / "existing.json"
        existing.write_bytes(b"older evidence")
        dangling = self.root / "dangling.json"
        dangling.symlink_to(self.root / "missing.json")
        for target in (self.source, link, hardlink, existing, dangling):
            with self.subTest(target=target.name), self.assertRaises(SystemExit), \
                 mock.patch.object(audit, "audit", side_effect=AssertionError("preflight must stop first")):
                self.run_cli("--metadata-only", output=target)
        self.assertEqual(existing.read_bytes(), b"older evidence")
        self.assertFalse((self.root / "missing.json").exists())
        self.assert_preserved()

    def test_racing_report_creation_does_not_replace_other_writer(self):
        target = self.root / "report.json"
        original = audit.audit
        def race(*args, **kwargs):
            report = original(*args, **kwargs)
            target.write_bytes(b"other writer")
            return report
        with mock.patch.object(audit, "audit", side_effect=race), self.assertRaises(SystemExit):
            self.run_cli("--metadata-only")
        self.assertEqual(target.read_bytes(), b"other writer")
        self.assert_preserved()

    def test_special_files_and_empty_input_are_rejected_before_parsing(self):
        link, fifo, empty = (self.root / name for name in ("link.stl", "fifo.stl", "empty.stl"))
        link.symlink_to(self.source)
        os.mkfifo(fifo)
        empty.write_bytes(b"")
        for source in (link, fifo, empty, self.root):
            with self.subTest(source=source.name), self.assertRaises(audit.AuditError):
                audit.capture_snapshot(source, 100)

    def test_byte_limits_fail_before_large_read(self):
        self.source.write_bytes(b"12345")
        self.assertEqual(audit.capture_snapshot(self.source, 5)[0], b"12345")
        with self.assertRaises(audit.AuditError):
            audit.capture_snapshot(self.source, 4)

    def test_source_change_during_capture_rejects(self):
        real_fstat = os.fstat
        calls = 0
        def changing(fd):
            nonlocal calls
            calls += 1
            if calls == 2:
                self.source.write_bytes(b"changed")
            return real_fstat(fd)
        with mock.patch.object(os, "fstat", side_effect=changing), self.assertRaises(audit.AuditError):
            audit.capture_snapshot(self.source, 1024)

    def test_source_changed_during_parser_run_cannot_publish_success(self):
        def change(*_args):
            self.source.write_bytes(b"changed")
            return {"library": {"name": "trimesh", "version": "4.0.0"}, "mesh_count": 1, "meshes": [{}]}
        with mock.patch.object(audit, "isolated_parse", side_effect=change), self.assertRaises(SystemExit):
            self.run_cli("--expected-trimesh-version", "4.0.0")
        self.assertFalse((self.root / "report.json").exists())

    def test_invalid_units_and_tolerances_reject(self):
        for tolerance in (float("nan"), float("inf"), float("-inf"), 0, -1, 1e-13, 1e7, True, "0.1"):
            with self.subTest(tolerance=tolerance), self.assertRaises(audit.AuditError):
                audit.validate_tolerance(tolerance)
        for units in (None, "", " ", "mm\n", "x" * 81):
            with self.subTest(units=units), self.assertRaises(audit.AuditError):
                audit.audit(self.source, units, 0.01, metadata_only=True)

    def test_resource_limits_cannot_be_increased_or_nonfinite(self):
        for key, value in (("max_input_bytes", 65 * 1024 * 1024), ("wall_seconds", float("inf")),
                           ("memory_bytes", -1), ("max_vertices", True), ("cpu_seconds", 0)):
            with self.subTest(key=key), self.assertRaises(audit.AuditError):
                audit.Limits(**{key: value})

    def test_parse_requires_pin_and_explicit_supported_format(self):
        with self.assertRaises(audit.AuditError):
            audit.audit(self.source, "mm", 0.01)
        obj = self.root / "model.obj"
        obj.write_bytes(b"mtllib remote-resource.mtl\n")
        with mock.patch.object(audit, "isolated_parse", side_effect=AssertionError("unsupported parser forbidden")), self.assertRaises(audit.AuditError):
            audit.audit(obj, "mm", 0.01, expected_version="4.0.0")

    def test_missing_isolation_fails_without_host_parser_fallback(self):
        with mock.patch.object(audit.shutil, "which", return_value=None), self.assertRaises(SystemExit):
            self.run_cli("--expected-trimesh-version", "4.0.0")
        self.assertFalse((self.root / "report.json").exists())
        self.assert_preserved()

    def test_unsupported_platform_fails_closed(self):
        with mock.patch.object(audit.sys, "platform", "win32"), self.assertRaises(audit.AuditError):
            audit.sandbox_command(self.source, {})

    def test_sandbox_contract_excludes_host_home_and_clears_environment(self):
        with mock.patch.object(audit.shutil, "which", return_value="/usr/bin/bwrap"):
            command = audit.sandbox_command(self.source, {"pin": "4.0.0"})
        for option in ("--unshare-all", "--unshare-net", "--unshare-pid", "--clearenv", "--cap-drop", "--die-with-parent"):
            self.assertIn(option, command)
        self.assertIn("--ro-bind", command)
        self.assertNotIn(str(Path.home()), command)
        self.assertNotIn("--bind", command)

    def test_worker_json_disallows_duplicates_and_nonfinite_numbers(self):
        for raw in ('{"x":1,"x":2}', '{"x":NaN}', '{"x":1e999}', '{"x":Infinity}'):
            with self.subTest(raw=raw), self.assertRaises(audit.AuditError):
                audit.strict_json(raw)

    def worker_result(self):
        return {"sha256": hashlib.sha256(self.original).hexdigest(), "bytes": len(self.original),
                "library": {"name": "trimesh", "version": "4.0.0"}, "mesh_count": 1,
                "meshes": [{"vertices": 3, "faces": 1}]}

    def parse_result(self, result, **limits):
        with mock.patch.object(audit, "sandbox_command", return_value=["unused-fixture"]), \
             mock.patch.object(audit, "run_bounded", return_value=json.dumps(result).encode()):
            return audit.isolated_parse(self.original, "stl", 0.01, "4.0.0", audit.Limits(**limits))

    def test_receipt_must_bind_exact_captured_bytes_and_dependency_pin(self):
        self.assertEqual(self.parse_result(self.worker_result())["mesh_count"], 1)
        for key, value in (("sha256", "0" * 64), ("bytes", 0), ("library", {"name": "trimesh", "version": "wrong"})):
            result = self.worker_result()
            result[key] = value
            with self.subTest(key=key), self.assertRaises(audit.AuditError):
                self.parse_result(result)

    def test_empty_or_overlarge_worker_mesh_counts_are_rejected(self):
        for rows in ([], [{"vertices": True, "faces": 1}], [{"vertices": 500001, "faces": 1}],
                     [{"vertices": 0, "faces": 1}], [{"vertices": 3, "faces": 1000001}]):
            result = self.worker_result()
            result.update(mesh_count=len(rows), meshes=rows)
            with self.subTest(rows=rows), self.assertRaises(audit.AuditError):
                self.parse_result(result)

    def test_geometry_counts_are_cumulative_before_topology_computation(self):
        for scene, limits in ((Scene(), audit.Limits()), (Scene(Mesh(), Mesh()), audit.Limits(max_vertices=5)),
                              (Scene(Mesh(), Mesh()), audit.Limits(max_meshes=1)), (Scene(object()), audit.Limits())):
            with self.subTest(limits=limits), self.assertRaises(audit.AuditError):
                audit.geometry_signals(scene, LIBRARY, 0.01, limits)

    def test_geometry_reports_narrow_signals_without_repair(self):
        mesh = Mesh()
        result = audit.geometry_signals(mesh, LIBRARY, 0.01, audit.Limits())
        self.assertEqual(result[0]["vertices"], 3)
        self.assertFalse(result[0]["is_watertight"])
        self.assertFalse(result[0]["is_volume"])
        self.assertEqual(mesh.vertices.tolist(), [[0., 0., 0.], [1., 0., 0.], [0., 1., 0.]])

    def test_nonfinite_vertices_or_invalid_indices_fail_before_topology(self):
        for vertices, faces in (([[float("nan"), 0, 0]], [[0, 0, 0]]),
                                ([[0, 0, 0]], [[0, 0, 1]]), ([[0, 0, 0]], [[-1, 0, 0]])):
            mesh = Mesh()
            mesh.vertices, mesh.faces = Array(vertices), Array(faces, "i")
            with self.subTest(vertices=vertices, faces=faces), self.assertRaises(audit.AuditError):
                audit.geometry_signals(mesh, LIBRARY, 0.01, audit.Limits())

    def test_nonfinite_computed_signal_blocks_report(self):
        mesh = Mesh()
        mesh.volume = float("inf")
        with self.assertRaises(ValueError):
            audit.geometry_signals(mesh, LIBRARY, 0.01, audit.Limits())

    def test_worker_cannot_be_invoked_directly_as_host_fallback(self):
        with mock.patch.dict(os.environ, {}, clear=True), self.assertRaises(audit.AuditError):
            audit.worker_main({})

    def test_bounded_child_reports_success_and_reaps_process(self):
        self.assertEqual(audit.run_bounded([sys.executable, "-I", "-c", "print('synthetic')"], audit.Limits()), b"synthetic\n")

    def test_bounded_child_failure_does_not_echo_untrusted_output(self):
        with self.assertRaises(audit.AuditError) as raised:
            audit.run_bounded([sys.executable, "-I", "-c", "import sys; print('secret-fixture',file=sys.stderr); sys.exit(3)"], audit.Limits())
        self.assertNotIn("secret-fixture", str(raised.exception))

    def test_bounded_child_output_overflow_is_terminated(self):
        with self.assertRaisesRegex(audit.AuditError, "output limit"):
            audit.run_bounded([sys.executable, "-I", "-c", "import sys; sys.stdout.write('x'*10000)"], audit.Limits(max_report_bytes=100))

    def test_bounded_child_deadline_is_enforced(self):
        start = time.monotonic()
        with self.assertRaisesRegex(audit.AuditError, "wall-clock"):
            audit.run_bounded([sys.executable, "-I", "-c", "import time; time.sleep(5)"], audit.Limits(wall_seconds=0.15))
        self.assertLess(time.monotonic() - start, 2)


if __name__ == "__main__":
    unittest.main()
