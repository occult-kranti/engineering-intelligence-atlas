#!/usr/bin/env python3
"""Bounded read-only mesh signals; geometry parsing requires Linux isolation."""
from __future__ import annotations

import argparse
from dataclasses import asdict, dataclass
import datetime as dt
import hashlib
import json
import math
import os
from pathlib import Path
import re
import selectors
import shutil
import signal
import stat
import subprocess
import sys
import tempfile
import time

FORMATS = frozenset({"stl", "ply"})
MIN_TOLERANCE = 1e-12
MAX_TOLERANCE = 1e6


class AuditError(ValueError):
    """The requested bounded audit could not be completed; publish no success."""


@dataclass(frozen=True)
class Limits:
    max_input_bytes: int = 64 * 1024 * 1024
    max_meshes: int = 64
    max_vertices: int = 500_000
    max_faces: int = 1_000_000
    max_report_bytes: int = 1024 * 1024
    memory_bytes: int = 1024 * 1024 * 1024
    cpu_seconds: int = 20
    wall_seconds: float = 30

    def __post_init__(self):
        ceilings = {"max_input_bytes": 64 * 1024 * 1024, "max_meshes": 64,
                    "max_vertices": 500_000, "max_faces": 1_000_000,
                    "max_report_bytes": 1024 * 1024, "memory_bytes": 1024 * 1024 * 1024,
                    "cpu_seconds": 20, "wall_seconds": 30}
        for key, maximum in ceilings.items():
            value = getattr(self, key)
            valid_type = type(value) in (int, float) if key == "wall_seconds" else type(value) is int
            if not valid_type or not math.isfinite(value) or not 0 < value <= maximum:
                raise AuditError("invalid or increased resource bound: " + key)


def validate_tolerance(value):
    if type(value) not in (int, float) or not math.isfinite(value) or not MIN_TOLERANCE <= value <= MAX_TOLERANCE:
        raise AuditError("tolerance must be finite and between 1e-12 and 1e6 in the declared units")
    return float(value)


def identity(value):
    return (value.st_dev, value.st_ino, value.st_size, value.st_mtime_ns, value.st_ctime_ns)


def capture_snapshot(path, maximum):
    """Read one bounded regular file; detect changes during capture without reopening it."""
    path = Path(path)
    before = path.lstat()
    if not stat.S_ISREG(before.st_mode):
        raise AuditError("input must be a regular file, not a symlink or special file")
    flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0)
    descriptor = os.open(path, flags)
    with os.fdopen(descriptor, "rb") as source:
        opened = os.fstat(source.fileno())
        if not stat.S_ISREG(opened.st_mode) or identity(opened) != identity(before):
            raise AuditError("input changed before capture")
        if not 0 < opened.st_size <= maximum:
            raise AuditError("input is empty or exceeds its byte limit")
        raw = source.read(maximum + 1)
        after = os.fstat(source.fileno())
    if not raw or len(raw) > maximum:
        raise AuditError("input is empty or exceeds its byte limit")
    if identity(opened) != identity(after) or identity(after) != identity(path.lstat()) or len(raw) != after.st_size:
        raise AuditError("input changed during capture")
    return raw, identity(after)


def strict_json(raw):
    def pairs(items):
        out = {}
        for key, value in items:
            if key in out:
                raise AuditError("duplicate worker JSON key")
            out[key] = value
        return out
    def finite_float(value):
        result = float(value)
        if not math.isfinite(result):
            raise AuditError("non-finite worker JSON number")
        return result
    def bad_constant(_value):
        raise AuditError("non-finite worker JSON number")
    return json.loads(raw, object_pairs_hook=pairs, parse_constant=bad_constant, parse_float=finite_float)


def sandbox_command(snapshot, config):
    """Build the only parser launch route; unavailable namespaces never trigger a fallback."""
    if not sys.platform.startswith("linux"):
        raise AuditError("geometry parsing requires a supported isolated Linux runtime; use --metadata-only")
    executable = shutil.which("bwrap")
    if not executable:
        raise AuditError("bubblewrap is unavailable; use --metadata-only or a reviewed isolated Linux runtime")
    command = [executable, "--unshare-all", "--unshare-user", "--unshare-net", "--unshare-pid",
               "--die-with-parent", "--new-session", "--cap-drop", "ALL", "--clearenv"]
    # Expose only interpreter/runtime libraries, not the user's home or project tree.
    roots = {Path("/usr"), Path("/lib"), Path("/lib64"), Path(sys.prefix), Path(sys.base_prefix)}
    for root in sorted(roots, key=str):
        if root.exists():
            command += ["--ro-bind", str(root), str(root)]
    cache = Path("/etc/ld.so.cache")
    if cache.is_file():
        command += ["--ro-bind", str(cache), str(cache)]
    command += ["--proc", "/proc", "--dev", "/dev", "--size", "16777216", "--tmpfs", "/tmp",
                "--dir", "/audit", "--ro-bind", str(Path(__file__).resolve()), "/audit/worker.py",
                "--ro-bind", str(snapshot), "/audit/input", "--chdir", "/audit"]
    for key, value in {"LANG": "C.UTF-8", "PATH": "/usr/bin:/bin", "OPENBLAS_NUM_THREADS": "1",
                       "OMP_NUM_THREADS": "1", "MKL_NUM_THREADS": "1", "MESH_AUDIT_WORKER": "isolated-v1"}.items():
        command += ["--setenv", key, value]
    return command + [str(Path(sys.executable).resolve()), "-I", "-B", "/audit/worker.py", "--worker",
                      json.dumps(config, separators=(",", ":"), allow_nan=False)]


def run_bounded(command, limits):
    """Capture bounded output and kill this child group on deadline or output overflow."""
    process = subprocess.Popen(command, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                               env={"PATH": "/usr/bin:/bin", "LANG": "C.UTF-8"}, close_fds=True, start_new_session=True)
    buffers = {"out": bytearray(), "err": bytearray()}
    ceiling = {"out": limits.max_report_bytes, "err": 65536}
    deadline = time.monotonic() + limits.wall_seconds
    try:
        with selectors.DefaultSelector() as selector:
            for pipe, label in ((process.stdout, "out"), (process.stderr, "err")):
                os.set_blocking(pipe.fileno(), False)
                selector.register(pipe, selectors.EVENT_READ, label)
            while selector.get_map() or process.poll() is None:
                remaining = deadline - time.monotonic()
                if remaining <= 0:
                    raise AuditError("isolated geometry worker exceeded its wall-clock limit")
                for key, _ in selector.select(min(remaining, 0.1)):
                    chunk = os.read(key.fileobj.fileno(), 8192)
                    if not chunk:
                        selector.unregister(key.fileobj)
                        continue
                    buffers[key.data].extend(chunk)
                    if len(buffers[key.data]) > ceiling[key.data]:
                        raise AuditError("isolated geometry worker exceeded its output limit")
        if process.returncode != 0:
            # Do not echo arbitrary asset/parser text into the owner's terminal.
            raise AuditError("isolated geometry worker failed (exit %s); no report published. Check namespace support and the pinned dependency environment, or use --metadata-only" % process.returncode)
        return bytes(buffers["out"])
    finally:
        if process.poll() is None:
            try:
                os.killpg(process.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
        process.wait(timeout=2)
        process.stdout.close()
        process.stderr.close()


def isolated_parse(raw, file_type, tolerance, expected_version, limits):
    sha256 = hashlib.sha256(raw).hexdigest()
    config = {"file_type": file_type, "tolerance": tolerance, "expected_version": expected_version,
              "sha256": sha256, "bytes": len(raw), "limits": asdict(limits)}
    with tempfile.TemporaryDirectory(prefix="mesh-audit-") as work:
        snapshot = Path(work) / "snapshot"
        with snapshot.open("xb") as output:
            output.write(raw)
        snapshot.chmod(0o400)
        result = strict_json(run_bounded(sandbox_command(snapshot, config), limits))
    if not isinstance(result, dict) or result.get("sha256") != sha256 or result.get("bytes") != len(raw):
        raise AuditError("worker receipt does not match the captured input bytes")
    if result.get("library") != {"name": "trimesh", "version": expected_version}:
        raise AuditError("worker dependency version differs from the reviewed pin")
    meshes = result.get("meshes")
    if not isinstance(meshes, list) or not 1 <= len(meshes) <= limits.max_meshes or result.get("mesh_count") != len(meshes):
        raise AuditError("worker did not return a bounded nonempty mesh set")
    for key, maximum in (("vertices", limits.max_vertices), ("faces", limits.max_faces)):
        if any(not isinstance(mesh, dict) or type(mesh.get(key)) is not int or mesh[key] <= 0 for mesh in meshes) or sum(mesh[key] for mesh in meshes) > maximum:
            raise AuditError("worker mesh counts violate the resource contract")
    return result


def apply_worker_limits(limits):
    import resource
    for kind, bound in ((resource.RLIMIT_AS, limits.memory_bytes), (resource.RLIMIT_CPU, limits.cpu_seconds),
                        (resource.RLIMIT_FSIZE, limits.max_report_bytes), (resource.RLIMIT_CORE, 0),
                        (resource.RLIMIT_NOFILE, 32), (resource.RLIMIT_NPROC, 1)):
        current = resource.getrlimit(kind)[1]
        effective = bound if current == resource.RLIM_INFINITY else min(bound, current)
        resource.setrlimit(kind, (effective, effective))


def geometry_signals(loaded, trimesh, tolerance, limits):
    meshes = list(loaded.geometry.values()) if isinstance(loaded, trimesh.Scene) and len(loaded.geometry) <= limits.max_meshes else [loaded]
    if not meshes or len(meshes) > limits.max_meshes:
        raise AuditError("mesh count is empty or exceeds its limit")
    vertices = faces = 0
    # Count every mesh before any topology, mass or area computation.
    for mesh in meshes:
        if not isinstance(mesh, trimesh.Trimesh):
            raise AuditError("input contains unsupported geometry or too many meshes")
        vertices += len(mesh.vertices)
        faces += len(mesh.faces)
        if not len(mesh.vertices) or not len(mesh.faces) or vertices > limits.max_vertices or faces > limits.max_faces:
            raise AuditError("vertex/face count is empty or exceeds its cumulative limit")
    reports = []
    for index, mesh in enumerate(meshes):
        if tuple(mesh.vertices.shape)[1:] != (3,) or tuple(mesh.faces.shape)[1:] != (3,):
            raise AuditError("only triangulated three-dimensional meshes are supported")
        if any(not math.isfinite(value) for value in mesh.vertices.flat):
            raise AuditError("mesh contains non-finite vertex coordinates")
        if mesh.faces.dtype.kind not in "iu" or mesh.faces.min() < 0 or mesh.faces.max() >= len(mesh.vertices):
            raise AuditError("mesh has non-integral or out-of-range face indices")
        area_faces = mesh.area_faces
        smallest = float(min(area_faces)) if len(area_faces) else None
        report = {
            "index": index, "type": type(mesh).__name__, "vertices": len(mesh.vertices), "faces": len(mesh.faces),
            "bounds": mesh.bounds.tolist(), "extents": mesh.extents.tolist(),
            "is_watertight": bool(mesh.is_watertight), "is_winding_consistent": bool(mesh.is_winding_consistent),
            "is_volume": bool(mesh.is_volume), "volume_in_user_units_cubed": float(mesh.volume),
            "euler_number": int(mesh.euler_number), "minimum_face_area_in_user_units_squared": smallest,
            "possible_zero_area_faces": bool(smallest is not None and smallest <= tolerance ** 2),
        }
        # Invalid numeric signals block publication instead of emitting NaN/Infinity.
        json.dumps(report, allow_nan=False)
        reports.append(report)
    return reports


def worker_main(config):
    if os.environ.get("MESH_AUDIT_WORKER") != "isolated-v1":
        raise AuditError("internal worker must be launched by the isolated audit entry point")
    limits = Limits(**config["limits"])
    apply_worker_limits(limits)
    def deny_external_actions(event, _arguments):
        if event.startswith("socket.") or event in {"subprocess.Popen", "os.system", "os.posix_spawn", "os.fork", "os.forkpty", "os.exec", "pty.spawn"}:
            raise PermissionError("network and child execution are disabled in the geometry worker")
    sys.addaudithook(deny_external_actions)
    # The OS namespace is the network boundary; the hook adds a Python API guard.
    import importlib.metadata
    installed = importlib.metadata.version("trimesh")
    if installed != config["expected_version"]:
        raise AuditError("installed trimesh version differs from the reviewed pin")
    import io
    import trimesh
    if getattr(trimesh, "__version__", None) != installed:
        raise AuditError("trimesh module identity differs from its package metadata")
    raw, _ = capture_snapshot(Path("/audit/input"), limits.max_input_bytes)
    if hashlib.sha256(raw).hexdigest() != config["sha256"] or len(raw) != config["bytes"]:
        raise AuditError("isolated input differs from the captured snapshot")
    if config["file_type"] not in FORMATS:
        raise AuditError("unsupported mesh format")
    tolerance = validate_tolerance(config["tolerance"])
    loaded = trimesh.load(file_obj=io.BytesIO(raw), file_type=config["file_type"], resolver=None, process=False)
    reports = geometry_signals(loaded, trimesh, tolerance, limits)
    result = {"sha256": config["sha256"], "bytes": len(raw), "library": {"name": "trimesh", "version": installed},
              "mesh_count": len(reports), "meshes": reports}
    encoded = json.dumps(result, allow_nan=False).encode("utf-8")
    if len(encoded) > limits.max_report_bytes:
        raise AuditError("geometry report exceeds its byte limit")
    sys.stdout.buffer.write(encoded)


def audit(path, units, tolerance, *, metadata_only=False, expected_version=None, limits=Limits()):
    tolerance = validate_tolerance(tolerance)
    if not isinstance(units, str) or not units.strip() or len(units) > 80 or any(ord(char) < 32 for char in units):
        raise AuditError("declare a short, nonempty units label without control characters")
    path = Path(path)
    file_type = path.suffix.lower().lstrip(".")
    if not metadata_only and file_type not in FORMATS:
        raise AuditError("geometry parsing accepts only .stl and .ply; use --metadata-only for other files")
    if not metadata_only and (not isinstance(expected_version, str) or not re.fullmatch(r"[0-9]+(?:\.[0-9A-Za-z]+){1,5}", expected_version)):
        raise AuditError("supply --expected-trimesh-version from the separately reviewed pinned environment")
    raw, captured_identity = capture_snapshot(path, limits.max_input_bytes)
    report = {
        "schema_version": "2.0", "created_at": dt.datetime.now(dt.timezone.utc).isoformat(),
        "input": str(path.resolve()), "sha256": hashlib.sha256(raw).hexdigest(), "bytes": len(raw),
        "capture_identity": dict(zip(("device", "inode", "size", "mtime_ns", "ctime_ns"), captured_identity)),
        "user_supplied_units": units, "user_supplied_tolerance": tolerance,
        "analysis_status": "metadata_only" if metadata_only else "parsed_signals",
        "library": None, "mesh_count": None, "meshes": None,
        "limits": asdict(limits), "isolation": None,
        "processing": "bounded stable byte capture; no repair or input modification",
        "not_tested_or_not_proven": ["actual units or scale", "self-intersection completeness", "printability or manufacturing readiness", "dimensional accuracy or tolerances", "structural/physical correctness", "safety or certification"],
        "interpretation": "Signals only. Watertightness is one narrow topology property. Qualified domain validation remains required.",
    }
    if metadata_only:
        report["not_tested_or_not_proven"].append("all geometry and topology properties; no asset parser ran")
    else:
        result = isolated_parse(raw, file_type, tolerance, expected_version, limits)
        report.update({key: result[key] for key in ("library", "mesh_count", "meshes")})
        report["isolation"] = {"provider": "bubblewrap", "network": "private namespace; no host network", "input": "private read-only snapshot", "environment": "cleared; no inherited credentials"}
        report["processing"] += "; isolated trimesh load from the same captured bytes with process=False"
    if identity(path.lstat()) != captured_identity:
        raise AuditError("source changed before audit completion; no report published")
    json.dumps(report, allow_nan=False)
    return report


def require_new_output(output, source):
    if Path(output).resolve() == Path(source).resolve():
        raise AuditError("output aliases the input; choose a new report path")
    if os.path.lexists(output):
        raise AuditError("output exists; choose a new report path")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", required=True, type=Path)
    parser.add_argument("--units", required=True)
    parser.add_argument("--tolerance", required=True, type=float)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--metadata-only", action="store_true", help="capture file identity and digest without importing or running any asset parser")
    parser.add_argument("--expected-trimesh-version", help="exact version in a separately reviewed dependency environment")
    args = parser.parse_args(argv)
    try:
        require_new_output(args.output, args.input)
        report = audit(args.input, args.units, args.tolerance, metadata_only=args.metadata_only, expected_version=args.expected_trimesh_version)
        encoded = json.dumps(report, ensure_ascii=False, indent=2, allow_nan=False) + "\n"
        require_new_output(args.output, args.input)
        args.output.parent.mkdir(parents=True, exist_ok=True)
        with args.output.open("x", encoding="utf-8") as output:
            output.write(encoded)
    except (OSError, ValueError, RecursionError, subprocess.SubprocessError) as exc:
        parser.error(str(exc))
    print(json.dumps({"output": str(args.output), "analysis_status": report["analysis_status"], "mesh_count": report["mesh_count"], "sha256": report["sha256"]}, allow_nan=False))
    return 0


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "--worker":
        try:
            worker_main(strict_json(sys.argv[2]))
        except Exception:
            # No arbitrary parser exception or asset content is echoed to stdout.
            print("isolated mesh analysis did not complete", file=sys.stderr)
            raise SystemExit(2)
    else:
        raise SystemExit(main())
