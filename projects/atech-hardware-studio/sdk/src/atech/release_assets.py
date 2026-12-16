"""Pinned, bounded release assets with immutable generations and atomic selection.

The caller supplies a separately trusted archive digest. The archive is retained
inside its generation: a receipt alone never proves that cached model bytes came
from that archive. No archive member is executed and no old generation is deleted.
"""
from __future__ import annotations

import hashlib
import json
import math
import os
import re
import shutil
import stat
import struct
import tempfile
import uuid
import zipfile
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import BinaryIO


class ReleaseAssetError(RuntimeError):
    """A release or cached generation could not be verified."""


@dataclass(frozen=True)
class Limits:
    archive_bytes: int = 256 * 1024 * 1024
    member_bytes: int = 64 * 1024 * 1024
    total_bytes: int = 512 * 1024 * 1024
    entries: int = 4096
    manifest_bytes: int = 1024 * 1024
    generations: int = 8

    def __post_init__(self) -> None:
        ceilings = {"archive_bytes": 256 * 1024 * 1024, "member_bytes": 64 * 1024 * 1024,
                    "total_bytes": 512 * 1024 * 1024, "entries": 4096,
                    "manifest_bytes": 1024 * 1024, "generations": 8}
        if any(type(getattr(self, name)) is not int or not 0 < getattr(self, name) <= bound
               for name, bound in ceilings.items()):
            raise ReleaseAssetError("Release limits must be positive integers within the reviewed ceilings.")


_SHA = re.compile(r"[a-f0-9]{64}")
_TAG = re.compile(r"[A-Za-z0-9][A-Za-z0-9._-]{0,63}")
_MODEL = re.compile(r"[a-z0-9][a-z0-9-]{0,127}\.glb")
_GENERATION = re.compile(r"[a-f0-9]{64}-[a-f0-9]{32}")
_CHUNK = 64 * 1024


def trusted_pin(tag: str, expected_sha256: str | None = None) -> str:
    if not isinstance(tag, str) or not _TAG.fullmatch(tag):
        raise ReleaseAssetError("Invalid release tag.")
    pin = expected_sha256 if expected_sha256 is not None else os.environ.get("ATECH_RELEASE_SHA256", "")
    if not isinstance(pin, str) or not _SHA.fullmatch(pin):
        raise ReleaseAssetError("A separately trusted SHA-256 is required: use --sha256 or ATECH_RELEASE_SHA256. A downloaded receipt is not a trust root.")
    return pin


def _stable(info: os.stat_result) -> tuple[int, ...]:
    return (info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns, info.st_ctime_ns)


def _open(path: Path, limit: int) -> BinaryIO:
    before = path.lstat()
    if not stat.S_ISREG(before.st_mode) or before.st_nlink != 1 or before.st_size > limit:
        raise ReleaseAssetError("Expected a bounded, singly linked regular asset file.")
    fd = os.open(path, os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0))
    try:
        after = os.fstat(fd)
        if _stable(before) != _stable(after) or not stat.S_ISREG(after.st_mode):
            raise ReleaseAssetError("Asset file changed while opening.")
        return os.fdopen(fd, "rb")
    except BaseException:
        os.close(fd)
        raise


def _read(path: Path, limit: int) -> bytes:
    with _open(path, limit) as stream:
        before = os.fstat(stream.fileno())
        data = stream.read(limit + 1)
        if len(data) != before.st_size or _stable(before) != _stable(os.fstat(stream.fileno())):
            raise ReleaseAssetError("Asset file changed while reading.")
        return data


def _json(data: bytes) -> dict:
    def unique(pairs):
        value = {}
        for key, item in pairs:
            if key in value:
                raise ReleaseAssetError("Duplicate JSON key in release metadata.")
            value[key] = item
        return value
    def finite_float(raw):
        value = float(raw)
        if not math.isfinite(value):
            raise ValueError("Non-finite number")
        return value
    try:
        value = json.loads(data.decode("utf-8"), object_pairs_hook=unique, parse_float=finite_float,
                           parse_constant=lambda _: (_ for _ in ()).throw(ValueError()))
    except (UnicodeError, ValueError, RecursionError) as error:
        raise ReleaseAssetError("Invalid release metadata JSON.") from error
    if not isinstance(value, dict):
        raise ReleaseAssetError("Release metadata must be a JSON object.")
    return value


def _write(path: Path, data: bytes) -> None:
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_NOFOLLOW", 0), 0o600)
    with os.fdopen(fd, "wb") as stream:
        stream.write(data)
        stream.flush()
        os.fsync(stream.fileno())


def _directory(path: Path, create: bool = False) -> Path:
    # Resolve an application-chosen parent (permits OS aliases such as /var),
    # then refuse links in the managed directory itself.
    parent = path.parent.resolve(strict=True)
    result = parent / path.name
    if create:
        result.mkdir(mode=0o700, exist_ok=True)
    info = result.lstat()
    if not stat.S_ISDIR(info.st_mode) or result.is_symlink() or (os.name != "nt" and info.st_mode & 0o022):
        raise ReleaseAssetError("Release storage must be a real directory.")
    return result


def _sync_directory(path: Path) -> None:
    if os.name == "nt":
        return
    descriptor = os.open(path, os.O_RDONLY | getattr(os, "O_DIRECTORY", 0) | getattr(os, "O_NOFOLLOW", 0))
    try:
        os.fsync(descriptor)
    finally:
        os.close(descriptor)


def read_model_bytes(path: Path) -> bytes:
    """Capture bounded regular model bytes before handing anything to a parser."""
    return _read(Path(path), Limits().member_bytes)


def parse_glb(data: bytes) -> tuple[dict, bytes]:
    """A bounded embedded-asset profile, not geometric or glTF conformance proof.

    Reject external/data URIs, malformed chunks, inflated allocations and cyclic
    scene graphs before an optional geometry library or the viewer sees a model.
    Meshopt's second virtual fallback buffer is permitted within the byte bound.
    """
    if len(data) < 20 or len(data) > Limits().member_bytes or struct.unpack_from("<4sII", data) != (b"glTF", 2, len(data)):
        raise ReleaseAssetError("Invalid GLB header, version, length or byte limit.")
    chunks: dict[int, bytes] = {}
    offset = 12
    while offset < len(data):
        if offset + 8 > len(data):
            raise ReleaseAssetError("Truncated GLB chunk header.")
        size, kind = struct.unpack_from("<II", data, offset)
        if size % 4 or offset + 8 + size > len(data) or kind in chunks or kind not in (0x4E4F534A, 0x004E4942) or (not chunks and kind != 0x4E4F534A):
            raise ReleaseAssetError("Unsupported, duplicate or truncated GLB chunk.")
        if kind == 0x4E4F534A and size > 4 * 1024 * 1024:
            raise ReleaseAssetError("GLB JSON exceeds the review bound.")
        chunks[kind] = data[offset + 8:offset + 8 + size]
        offset += 8 + size
    gltf, binary = _json(chunks[0x4E4F534A]), chunks.get(0x004E4942, b"")
    if not isinstance(gltf.get("asset"), dict) or gltf["asset"].get("version") != "2.0":
        raise ReleaseAssetError("GLB asset must declare glTF 2.0.")
    pending, items = [gltf], 0
    while pending:
        value = pending.pop()
        items += 1
        if items > 100000:
            raise ReleaseAssetError("GLB metadata exceeds the element bound.")
        if isinstance(value, dict):
            if "uri" in value:
                raise ReleaseAssetError("GLB external and data URIs are not allowed in this embedded-asset profile.")
            pending.extend(value.values())
        elif isinstance(value, list):
            pending.extend(value)
    def rows(name: str, maximum: int) -> list:
        values = gltf.get(name, [])
        if not isinstance(values, list) or len(values) > maximum or any(not isinstance(value, dict) for value in values):
            raise ReleaseAssetError("GLB has invalid or excessive " + name + ".")
        return values
    buffers = rows("buffers", 64)
    declared = 0
    for index, buffer in enumerate(buffers):
        size = buffer.get("byteLength")
        if type(size) is not int or not 0 <= size <= 256 * 1024 * 1024:
            raise ReleaseAssetError("GLB buffer length is invalid or excessive.")
        declared += size
        if declared > 256 * 1024 * 1024 or (index == 0 and not 0 <= len(binary) - size <= 3):
            raise ReleaseAssetError("GLB buffers exceed the decoded byte bound or physical BIN chunk.")
        if index:
            extensions = buffer.get("extensions", {})
            meshopt = extensions.get("EXT_meshopt_compression") if isinstance(extensions, dict) else None
            if not isinstance(meshopt, dict) or meshopt.get("fallback") is not True:
                raise ReleaseAssetError("Unsupported GLB auxiliary buffer.")
    if binary and not buffers:
        raise ReleaseAssetError("GLB BIN chunk lacks a declared buffer.")
    accessor_values = 0
    widths = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT2": 4, "MAT3": 9, "MAT4": 16}
    for accessor in rows("accessors", 16384):
        shape = accessor.get("type")
        count, width = accessor.get("count"), widths.get(shape) if isinstance(shape, str) else None
        if type(count) is not int or count <= 0 or width is None:
            raise ReleaseAssetError("GLB accessor shape is invalid.")
        accessor_values += count * width
        if accessor_values > 8_000_000:
            raise ReleaseAssetError("GLB decoded accessor count exceeds the review bound.")
    nodes = rows("nodes", 4096)
    children: list[list[int]] = []
    incoming = [0] * len(nodes)
    for node in nodes:
        edges = node.get("children", [])
        if not isinstance(edges, list) or len(edges) > len(nodes):
            raise ReleaseAssetError("Invalid GLB child-node list.")
        for child in edges:
            if type(child) is not int or not 0 <= child < len(nodes):
                raise ReleaseAssetError("GLB child node is out of range.")
            incoming[child] += 1
            if incoming[child] > 1:
                raise ReleaseAssetError("GLB nodes cannot have repeated or multiple parents.")
        children.append(edges)
    ready, visited = [i for i, count in enumerate(incoming) if not count], 0
    while ready:
        current = ready.pop()
        visited += 1
        for child in children[current]:
            incoming[child] -= 1
            if not incoming[child]:
                ready.append(child)
    if visited != len(nodes):
        raise ReleaseAssetError("GLB scene graph contains a cycle.")
    for scene in rows("scenes", 4096):
        roots = scene.get("nodes", [])
        if not isinstance(roots, list) or len(roots) > len(nodes) or any(type(i) is not int or not 0 <= i < len(nodes) for i in roots) or len(roots) != len(set(roots)):
            raise ReleaseAssetError("GLB scene roots are invalid.")
    return gltf, binary


def cache_release_root(cache: Path, tag: str, folder: str) -> Path:
    if not _TAG.fullmatch(tag) or folder not in ("glb_plain", "glb_meshopt"):
        raise ReleaseAssetError("Invalid cache release identity.")
    cache = cache.expanduser().absolute()
    cache.parent.mkdir(parents=True, exist_ok=True)
    result = _directory(cache, create=True)
    for name in ("module-renders", tag, folder):
        result = _directory(result / name, create=True)
    return result


def _digest(stream: BinaryIO, limit: int) -> tuple[str, int]:
    value, count = hashlib.sha256(), 0
    while chunk := stream.read(_CHUNK):
        count += len(chunk)
        if count > limit:
            raise ReleaseAssetError("Asset exceeds its byte limit.")
        value.update(chunk)
    return value.hexdigest(), count


def _preflight_zip(stream: BinaryIO, limits: Limits) -> None:
    stream.seek(0, os.SEEK_END)
    size = stream.tell()
    stream.seek(max(0, size - 65557))
    tail = stream.read(65557)
    offset = tail.rfind(b"PK\x05\x06")
    if offset < 0 or offset + 22 > len(tail):
        raise ReleaseAssetError("ZIP end record is missing.")
    _, disk, central_disk, count_here, count, central_size, central_offset, comment = struct.unpack_from("<4s4H2IH", tail, offset)
    absolute = size - len(tail) + offset
    if disk or central_disk or count != count_here or count == 65535 or count > limits.entries or central_size > 4 * 1024 * 1024 or central_offset + central_size != absolute or offset + 22 + comment != len(tail):
        raise ReleaseAssetError("Unsupported, oversized, split, ZIP64, or trailing ZIP structure.")
    stream.seek(0)


def _inspect(stream: BinaryIO, pin: str, folder: str, limits: Limits, output: Path | None = None) -> dict[str, dict]:
    before = os.fstat(stream.fileno())
    stream.seek(0)
    if _digest(stream, limits.archive_bytes)[0] != pin:
        raise ReleaseAssetError("Archive SHA-256 does not match the separately trusted pin.")
    _preflight_zip(stream, limits)
    files: dict[str, dict] = {}
    seen: set[str] = set()
    total = 0
    with zipfile.ZipFile(stream) as archive:
        members = archive.infolist()
        if not members or len(members) > limits.entries or min(item.header_offset for item in members) != 0:
            raise ReleaseAssetError("Empty, prefixed, or oversized release ZIP.")
        for member in members:
            name = member.filename.rstrip("/") if member.is_dir() else member.filename
            parts = name.split("/")
            mode = member.external_attr >> 16
            if not name or len(name.encode("utf-8")) > 1024 or re.search(r"[\x00-\x1f\x7f]", member.orig_filename) or "\\" in name or any(p in ("", ".", "..") or ":" in p or p.endswith((".", " ")) or re.match(r"(?i)^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)", p) for p in parts) or name.casefold() in seen:
                raise ReleaseAssetError("Unsafe or duplicate archive member path.")
            seen.add(name.casefold())
            if stat.S_IFMT(mode) not in (0, stat.S_IFDIR if member.is_dir() else stat.S_IFREG) or member.external_attr & 0x400 or member.flag_bits & ~(0x800 | 0x08 | 0x06) or member.compress_type not in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED):
                raise ReleaseAssetError("Unsupported linked, special, encrypted, or compressed archive member.")
            total += member.file_size
            if member.file_size > limits.member_bytes or total > limits.total_bytes or member.file_size < 0:
                raise ReleaseAssetError("Expanded release exceeds its byte limit.")
            if member.is_dir():
                if member.file_size:
                    raise ReleaseAssetError("Directory entry contains data.")
                continue
            selected = len(parts) >= 2 and parts[-2] == folder and _MODEL.fullmatch(parts[-1])
            manifest = parts[-1] == "manifest.json"
            dest_name = parts[-1] if selected or manifest else None
            if dest_name and dest_name in files:
                raise ReleaseAssetError("Duplicate model basename or release manifest.")
            if manifest and member.file_size > limits.manifest_bytes:
                raise ReleaseAssetError("Release manifest exceeds its byte limit.")
            digest, count = hashlib.sha256(), 0
            model = bytearray()
            metadata = bytearray()
            target = open(output / dest_name, "xb") if output is not None and dest_name else None
            try:
                with archive.open(member) as content:
                    while chunk := content.read(_CHUNK):
                        count += len(chunk)
                        if count > member.file_size or count > limits.member_bytes:
                            raise ReleaseAssetError("Archive member exceeds its declared size.")
                        digest.update(chunk)
                        if selected:
                            model.extend(chunk)
                        if manifest:
                            metadata.extend(chunk)
                        if target:
                            target.write(chunk)
                if count != member.file_size:
                    raise ReleaseAssetError("Truncated archive member.")
                if selected:
                    parse_glb(bytes(model))
                if manifest:
                    _json(bytes(metadata))
                if target:
                    target.flush()
                    os.fsync(target.fileno())
            finally:
                if target:
                    target.close()
            if dest_name:
                files[dest_name] = {"bytes": count, "sha256": digest.hexdigest()}
    if not any(name.endswith(".glb") for name in files) or "manifest.json" not in files:
        raise ReleaseAssetError("Release must contain models and exactly one manifest.")
    if _stable(before) != _stable(os.fstat(stream.fileno())):
        raise ReleaseAssetError("Archive changed during verification.")
    return files


def _fingerprint(directory: Path, limit: int) -> tuple:
    records = []
    with os.scandir(directory) as entries:
        for entry in entries:
            info = entry.stat(follow_symlinks=False)
            if len(records) >= limit or not stat.S_ISREG(info.st_mode) or info.st_nlink != 1:
                raise ReleaseAssetError("Generation contains unexpected entries or links.")
            records.append((entry.name, *_stable(info)))
    return tuple(sorted(records))


@lru_cache(maxsize=8)
def _verify_generation(directory: Path, pin: str, tag: str, folder: str, fingerprint: tuple, limits: Limits) -> None:
    with _open(directory / "archive.zip", limits.archive_bytes) as archive:
        expected = _inspect(archive, pin, folder, limits)
    release = _json(_read(directory / "release.json", 4096))
    if release != {"repo": "atechdotdev/atech-module-renders", "tag": tag, "asset": "atech_module_glb.zip", "folder": folder, "zip_sha256": pin}:
        raise ReleaseAssetError("Cached release identity does not match its expected pin.")
    if {row[0] for row in fingerprint} != set(expected) | {"archive.zip", "release.json"}:
        raise ReleaseAssetError("Cached file set does not match the pinned archive.")
    for name, facts in expected.items():
        with _open(directory / name, limits.member_bytes) as stream:
            if _digest(stream, limits.member_bytes) != (facts["sha256"], facts["bytes"]):
                raise ReleaseAssetError("Cached file bytes do not match the pinned archive.")
    if _fingerprint(directory, limits.entries + 2) != fingerprint:
        raise ReleaseAssetError("Cached generation changed during verification.")


def current_generation(root: Path, expected_sha256: str | None = None, *, tag: str | None = None, folder: str | None = None, limits: Limits = Limits()) -> Path | None:
    root = Path(root)
    if root.is_symlink():
        raise ReleaseAssetError("Release storage cannot be a symlink.")
    if not root.exists():
        return None
    root = _directory(root)
    pointer = root / "CURRENT.json"
    try:
        current = _json(_read(pointer, 4096))
    except FileNotFoundError:
        return None
    if set(current) != {"schema", "generation", "archive_sha256", "tag", "folder"} or current["schema"] != 1 or not isinstance(current["generation"], str) or not _GENERATION.fullmatch(current["generation"]):
        raise ReleaseAssetError("Invalid current-generation pointer.")
    pin = trusted_pin(current["tag"], current["archive_sha256"])
    if (tag is not None and current["tag"] != tag) or (folder is not None and current["folder"] != folder) or current["folder"] not in ("glb_plain", "glb_meshopt"):
        raise ReleaseAssetError("Current generation has a different release identity.")
    if expected_sha256 is not None and pin != expected_sha256:
        return None  # A newly supplied independent pin requires a fresh download.
    generations = _directory(root / ".releases")
    selected = _directory(generations / current["generation"])
    fingerprint = _fingerprint(selected, limits.entries + 2)
    _verify_generation(selected, pin, current["tag"], current["folder"], fingerprint, limits)
    return selected


def publish_release(archive: Path, root: Path, *, tag: str, expected_sha256: str, folder: str, limits: Limits = Limits()) -> Path:
    pin = trusted_pin(tag, expected_sha256)
    if folder not in ("glb_plain", "glb_meshopt"):
        raise ReleaseAssetError("Unknown release folder.")
    root = _directory(root, create=True)
    identity = root.stat()
    generations = _directory(root / ".releases", create=True)
    generations_identity = generations.stat()
    def unchanged():
        for directory, original in ((root, identity), (generations, generations_identity)):
            now = directory.lstat()
            if not stat.S_ISDIR(now.st_mode) or (now.st_dev, now.st_ino) != (original.st_dev, original.st_ino):
                raise ReleaseAssetError("Release directory changed during publication.")
    lock = root / ".refresh.lock"
    lock_fd = os.open(lock, os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_NOFOLLOW", 0), 0o600)
    lock_identity = os.fstat(lock_fd)
    staging: Path | None = None
    pointer: Path | None = None
    try:
        # A damaged active generation is evidence, not permission to overwrite its
        # pointer. Restore or review it explicitly before another publication.
        current_generation(root, limits=limits)
        for index, _ in enumerate(generations.iterdir(), start=1):
            if index >= limits.generations:
                raise ReleaseAssetError("Generation history is full; review and archive old generations explicitly.")
        unchanged()
        staging = Path(tempfile.mkdtemp(prefix=".staging-", dir=generations))
        with _open(archive, limits.archive_bytes) as source:
            _inspect(source, pin, folder, limits, staging)
            source.seek(0)
            with open(staging / "archive.zip", "xb") as saved:
                copied, digest = 0, hashlib.sha256()
                while chunk := source.read(_CHUNK):
                    copied += len(chunk)
                    if copied > limits.archive_bytes:
                        raise ReleaseAssetError("Archive grew while copying.")
                    digest.update(chunk)
                    saved.write(chunk)
                if digest.hexdigest() != pin:
                    raise ReleaseAssetError("Archive changed while copying.")
                saved.flush()
                os.fsync(saved.fileno())
        release = {"repo": "atechdotdev/atech-module-renders", "tag": tag, "asset": "atech_module_glb.zip", "folder": folder, "zip_sha256": pin}
        _write(staging / "release.json", json.dumps(release, sort_keys=True).encode() + b"\n")
        _verify_generation(staging, pin, tag, folder, _fingerprint(staging, limits.entries + 2), limits)
        _sync_directory(staging)
        name = pin + "-" + uuid.uuid4().hex
        destination = generations / name
        unchanged()
        staging.rename(destination)
        staging = None
        _sync_directory(generations)
        current = {"schema": 1, "generation": name, "archive_sha256": pin, "tag": tag, "folder": folder}
        pointer = root / (".CURRENT-" + uuid.uuid4().hex + ".tmp")
        _write(pointer, json.dumps(current, sort_keys=True).encode() + b"\n")
        if (root / "CURRENT.json").exists() or (root / "CURRENT.json").is_symlink():
            _read(root / "CURRENT.json", 4096)  # reject linked or oversized pointers
        unchanged()
        os.replace(pointer, root / "CURRENT.json")
        pointer = None
        _sync_directory(root)
        return destination
    finally:
        try:
            unchanged()
            if staging is not None:
                shutil.rmtree(staging)
            if pointer is not None:
                pointer.unlink(missing_ok=True)
            named_lock = lock.lstat()
            if (named_lock.st_dev, named_lock.st_ino) == (lock_identity.st_dev, lock_identity.st_ino):
                lock.unlink()
        finally:
            os.close(lock_fd)
