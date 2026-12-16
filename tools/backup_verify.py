#!/usr/bin/env python3
"""Read-only, fail-closed backup verification against an independently pinned inventory.

This is a new implementation, not a recovery of the unavailable historical patch.
Only strict tar/USTAR, single-member gzip-wrapped USTAR, and ordinary stored or
deflated ZIP profiles are supported. No member is extracted or executed.
"""
from __future__ import annotations

import argparse
from contextlib import contextmanager
from dataclasses import asdict, dataclass
from datetime import datetime
import hashlib
import hmac
import json
import math
import os
from pathlib import Path
import re
import stat
import struct
import sys
import time
import unicodedata
import zlib

CHUNK = 64 * 1024
SHA256 = re.compile(r"[0-9a-f]{64}\Z")
IDENTITY = re.compile(r"[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}\Z")
UTC_TIME = re.compile(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z\Z")
WINDOWS_DEVICE = re.compile(r"(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\..*)?\Z", re.I)


class VerificationError(ValueError):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


def reject(code: str, message: str):
    raise VerificationError(code, message)


@dataclass(frozen=True)
class Limits:
    max_archive_bytes: int = 512 * 1024 * 1024
    max_manifest_bytes: int = 8 * 1024 * 1024
    max_stream_bytes: int = 2 * 1024 * 1024 * 1024
    max_total_file_bytes: int = 2 * 1024 * 1024 * 1024
    max_file_bytes: int = 512 * 1024 * 1024
    max_members: int = 100_000
    max_metadata_bytes: int = 16 * 1024 * 1024
    max_compression_ratio: float = 200.0
    max_seconds: float = 120.0

    def validate(self):
        for key, value in asdict(self).items():
            if key in ("max_compression_ratio", "max_seconds"):
                if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or value <= 0:
                    reject("invalid-limits", f"{key} must be positive and finite")
            elif type(value) is not int or value <= 0:
                reject("invalid-limits", f"{key} must be a positive integer")


class Budget:
    def __init__(self, limits: Limits):
        limits.validate()
        self.limits = limits
        self.start = time.monotonic()
        self.file_bytes = 0
        self.metadata_bytes = 0

    def check(self):
        if time.monotonic() - self.start > self.limits.max_seconds:
            reject("time-limit", "Cooperative verification time budget exceeded")

    def add_file_bytes(self, size: int):
        self.check()
        self.file_bytes += size
        if size > self.limits.max_file_bytes or self.file_bytes > self.limits.max_total_file_bytes:
            reject("file-size-limit", "Per-file or total decoded file byte limit exceeded")

    def add_metadata(self, size: int):
        self.check()
        self.metadata_bytes += size
        if self.metadata_bytes > self.limits.max_metadata_bytes:
            reject("metadata-limit", "Path and inventory metadata exceeds its configured budget")


def portable_path(value: str, directory: bool = False) -> str:
    if not isinstance(value, str) or not value or len(value.encode("utf-8", errors="surrogatepass")) > 1024:
        reject("unsafe-path", "Archive paths must be nonempty UTF-8 strings of at most 1024 bytes")
    if directory and value.endswith("/"):
        value = value[:-1]
    if (not value or value.startswith("/") or "\\" in value or ":" in value
            or unicodedata.normalize("NFC", value) != value
            or any(unicodedata.category(c) in ("Cc", "Cf", "Cs") for c in value)):
        reject("unsafe-path", "Absolute, platform-dependent, noncanonical or control-character path")
    parts = value.split("/")
    if len(parts) > 64 or any(p in ("", ".", "..") or p.endswith((".", " ")) or WINDOWS_DEVICE.fullmatch(p) for p in parts):
        reject("unsafe-path", "Empty, relative-navigation, reserved or ambiguous path component")
    return value


class Inventory:
    """Track physical entries and implicit parents, including portable aliases."""
    def __init__(self, budget: Budget):
        self.budget = budget
        self.entries: dict[str, str] = {}
        self.files: dict[str, dict] = {}
        self.parents: set[str] = set()
        self.aliases: dict[str, str] = {}

    def add(self, raw: str, kind: str) -> str:
        self.budget.check()
        name = portable_path(raw, directory=kind == "directory")
        if name in self.entries:
            reject("duplicate-path", "Duplicate archive or manifest path: " + name)
        if len(self.entries) >= self.budget.limits.max_members:
            reject("member-count-limit", "Archive or manifest entry count exceeds the configured limit")
        self.budget.add_metadata(len(name.encode("utf-8")) + 128)
        pieces = name.split("/")
        ancestors = ["/".join(pieces[:i]) for i in range(1, len(pieces))]
        for p in ancestors + [name]:
            alias = p.casefold()
            if alias in self.aliases and self.aliases[alias] != p:
                reject("ambiguous-path", "Case-folding path aliases are not supported")
            if alias not in self.aliases:
                # Charge implicit parents too: many deeply nested names must not
                # turn a small archive into an unbounded prefix index in memory.
                self.budget.add_metadata(len(p.encode("utf-8")) + len(alias.encode("utf-8")) + 128)
            self.aliases[alias] = p
        if any(self.entries.get(p) == "file" for p in ancestors) or kind == "file" and name in self.parents:
            reject("path-type-conflict", "A regular file conflicts with a directory path")
        self.parents.update(ancestors)
        self.entries[name] = kind
        return name

    def record_file(self, name: str, size: int, sha256: str):
        self.files[name] = {"size": size, "sha256": sha256}


def _fingerprint(st):
    return st.st_dev, st.st_ino, st.st_size, st.st_mtime_ns, st.st_ctime_ns


@contextmanager
def stable_input(path: Path, maximum: int):
    """Open one regular non-symlink file and reject detectable input replacement."""
    fd = None
    try:
        fd = os.open(path, os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0))
        initial = os.fstat(fd)
        entry = os.lstat(path)
        if not stat.S_ISREG(initial.st_mode) or stat.S_ISLNK(entry.st_mode) or (entry.st_dev, entry.st_ino) != (initial.st_dev, initial.st_ino):
            reject("unsafe-input", "Inputs must be ordinary files, not links or special files")
        if initial.st_size > maximum:
            reject("input-size-limit", "Input file exceeds the configured byte limit")
        with os.fdopen(fd, "rb") as stream:
            fd = None
            yield stream, initial
            final = os.fstat(stream.fileno())
            entry = os.lstat(path)
            if _fingerprint(initial) != _fingerprint(final) or _fingerprint(initial) != _fingerprint(entry):
                reject("input-changed", "An input changed or was replaced during verification")
    except (OSError, ValueError) as exc:
        if isinstance(exc, VerificationError):
            raise
        reject("input-io", f"Input could not be read safely ({exc.__class__.__name__})")
    finally:
        if fd is not None:
            os.close(fd)


def read_exact(stream, size: int, budget: Budget, code="truncated-archive") -> bytes:
    budget.check()
    data = stream.read(size)
    if len(data) != size:
        reject(code, "Unexpected physical end of archive")
    return data


def _object_pairs(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            reject("manifest-duplicate-key", "Duplicate JSON object key in source manifest")
        result[key] = value
    return result


def _exact_keys(value, keys, where):
    if not isinstance(value, dict) or set(value) != set(keys):
        reject("invalid-manifest", "Unexpected or missing fields in " + where)


def load_manifest(path: Path, trusted_hash: str, expected_source_id: str,
                  expected_snapshot_id: str, origin: str, required_prefixes,
                  budget: Budget):
    if not isinstance(trusted_hash, str) or not SHA256.fullmatch(trusted_hash):
        reject("manifest-trust-required", "An independently recorded lowercase manifest SHA-256 is required")
    if not isinstance(origin, str) or not origin.strip() or len(origin) > 1024:
        reject("manifest-trust-required", "The independent trust record origin must be stated explicitly")
    if any(not isinstance(i, str) or not IDENTITY.fullmatch(i) for i in (expected_source_id, expected_snapshot_id)):
        reject("manifest-identity-required", "Expected source and snapshot identifiers are required")
    if not isinstance(required_prefixes, (list, tuple)) or not required_prefixes or len(required_prefixes) > 64:
        reject("required-scope-empty", "Between one and 64 explicit nonempty required path prefixes are required")
    prefixes = []
    for p in required_prefixes:
        if not isinstance(p, str):
            reject("required-scope-empty", "Required prefixes must be explicit strings")
        prefix = "." if p == "." else portable_path(p, directory=True) + "/"
        if prefix in prefixes:
            reject("duplicate-scope", "Repeated required path prefix")
        prefixes.append(prefix)
    with stable_input(path, budget.limits.max_manifest_bytes) as (stream, initial):
        payload = stream.read(budget.limits.max_manifest_bytes + 1)
        budget.check()
        if len(payload) > budget.limits.max_manifest_bytes:
            reject("input-size-limit", "Source manifest exceeds its byte limit")
        digest = hashlib.sha256(payload).hexdigest()
        if not hmac.compare_digest(digest, trusted_hash):
            reject("manifest-hash-mismatch", "Source manifest does not match the independently recorded SHA-256")
        try:
            value = json.loads(payload.decode("utf-8"), object_pairs_hook=_object_pairs,
                               parse_constant=lambda _: reject("invalid-manifest", "Non-finite JSON values are forbidden"))
        except (UnicodeError, json.JSONDecodeError, RecursionError) as exc:
            reject("invalid-manifest", "Source manifest is not bounded, valid UTF-8 JSON: " + exc.__class__.__name__)
    budget.check()
    _exact_keys(value, ["schema_version", "source_id", "snapshot_id", "provenance", "files"], "manifest")
    if type(value["schema_version"]) is not int or value["schema_version"] != 1:
        reject("invalid-manifest", "Unsupported source manifest schema version")
    if value["source_id"] != expected_source_id or value["snapshot_id"] != expected_snapshot_id:
        reject("manifest-identity-mismatch", "Source or snapshot identity differs from the expected identity")
    provenance = value["provenance"]
    _exact_keys(provenance, ["kind", "recorded_at", "reference"], "manifest provenance")
    if provenance["kind"] != "independent-source-inventory":
        reject("manifest-provenance", "Archive-derived inventories cannot serve as the authoritative source manifest")
    if not isinstance(provenance["reference"], str) or not provenance["reference"].strip() or len(provenance["reference"]) > 1024:
        reject("manifest-provenance", "Independent source inventory reference is required")
    stamp = provenance["recorded_at"]
    try:
        if not isinstance(stamp, str) or not UTC_TIME.fullmatch(stamp):
            raise ValueError()
        datetime.fromisoformat(stamp.replace("Z", "+00:00"))
    except ValueError:
        reject("manifest-provenance", "Source inventory recorded_at must be a valid UTC timestamp")
    rows = value["files"]
    if not isinstance(rows, list) or not rows:
        reject("manifest-empty", "An empty source file inventory cannot establish a reusable backup")
    inventory = Inventory(budget)
    total = 0
    for row in rows:
        _exact_keys(row, ["path", "size", "sha256"], "manifest file")
        name = inventory.add(row["path"], "file")
        size = row["size"]
        if type(size) is not int or size < 0 or size > budget.limits.max_file_bytes:
            reject("invalid-manifest-size", "Manifest file sizes must be bounded nonnegative integers")
        total += size
        if total > budget.limits.max_total_file_bytes:
            reject("file-size-limit", "Manifest total file bytes exceeds its configured limit")
        if not isinstance(row["sha256"], str) or not SHA256.fullmatch(row["sha256"]):
            reject("invalid-manifest-digest", "Every source file requires an exact lowercase SHA-256")
        inventory.record_file(name, size, row["sha256"])
    scopes = scope_counts(inventory.files, prefixes, budget)
    return value, inventory.files, prefixes, scopes, digest, _fingerprint(initial)


def scope_counts(files, prefixes, budget):
    result = []
    for prefix in prefixes:
        budget.check()
        rows = [item for name, item in files.items() if prefix == "." or name.startswith(prefix)]
        positive = sum(item["size"] > 0 for item in rows)
        if not rows or not positive:
            reject("required-scope-empty", "Required scope contains no nonempty regular files: " + prefix)
        result.append({"prefix": prefix, "file_count": len(rows), "nonempty_file_count": positive,
                       "total_bytes": sum(row["size"] for row in rows)})
    return result


class GzipStream:
    """Exactly one gzip member; CRC, ISIZE, physical EOF and expansion bounds."""
    def __init__(self, raw, archive_size: int, budget: Budget):
        self.raw, self.archive_size, self.budget = raw, archive_size, budget
        self.decoder = zlib.decompressobj(16 + zlib.MAX_WBITS)
        self.pending = b""
        self.buffer = bytearray()
        self.produced = 0
        self.finished = False

    def _pump(self):
        self.budget.check()
        chunk = self.pending or self.raw.read(CHUNK)
        if not chunk:
            reject("gzip-truncated", "Gzip stream ended before its validated trailer")
        try:
            decoded = self.decoder.decompress(chunk, CHUNK)
        except zlib.error:
            reject("gzip-integrity", "Gzip header, compressed stream, CRC or size trailer is invalid")
        self.pending = self.decoder.unconsumed_tail
        self.produced += len(decoded)
        if (self.produced > self.budget.limits.max_stream_bytes
                or self.produced > self.archive_size * self.budget.limits.max_compression_ratio):
            reject("expansion-limit", "Gzip expansion exceeds its byte or compression-ratio limit")
        self.buffer.extend(decoded)
        if self.decoder.eof:
            if self.decoder.unused_data or self.pending or self.raw.read(1):
                reject("gzip-trailing-data", "Concatenated gzip members or trailing bytes are not supported")
            self.finished = True

    def read(self, size: int) -> bytes:
        if size < 0 or size > CHUNK:
            reject("internal-read-bound", "Verification attempted an unbounded read")
        while len(self.buffer) < size and not self.finished:
            self._pump()
        data = bytes(self.buffer[:size])
        del self.buffer[:size]
        return data


def _tar_text(raw: bytes) -> str:
    first, separator, tail = raw.partition(b"\0")
    if separator and any(tail):
        reject("tar-header", "Nonzero bytes after a tar header string terminator")
    try:
        return first.decode("utf-8")
    except UnicodeError:
        reject("tar-header", "Tar names must use UTF-8")


def _octal(raw: bytes) -> int:
    value = raw.strip(b" \0")
    if not value or any(c < 48 or c > 55 for c in value):
        reject("tar-header", "Tar numeric fields must use nonnegative octal encoding")
    return int(value, 8)


def verify_tar(stream, budget: Budget) -> Inventory:
    inventory = Inventory(budget)
    stream_bytes = 0

    def take(size):
        nonlocal stream_bytes
        stream_bytes += size
        if stream_bytes > budget.limits.max_stream_bytes:
            reject("expansion-limit", "Tar stream byte limit exceeded")
        return read_exact(stream, size, budget)

    while True:
        header = take(512)
        if header == bytes(512):
            if take(512) != bytes(512):
                reject("tar-termination", "Tar requires two complete zero end blocks")
            while True:
                budget.check()
                tail = stream.read(CHUNK)
                stream_bytes += len(tail)
                if stream_bytes > budget.limits.max_stream_bytes:
                    reject("expansion-limit", "Tar padding exceeds the stream byte limit")
                if not tail:
                    return inventory
                if len(tail) % 512 or any(tail):
                    reject("tar-trailing-data", "Only complete zero padding blocks may follow the tar end marker")
        if header[257:265] != b"ustar\x0000" or any(header[500:]):
            reject("unsupported-tar-profile", "Only ordinary POSIX USTAR headers are supported; extensions fail closed")
        checksum = _octal(header[148:156])
        if checksum != sum(header[:148]) + 8 * 32 + sum(header[156:]):
            reject("tar-checksum", "Tar header checksum mismatch")
        for field in (header[100:108], header[108:116], header[116:124], header[136:148]):
            _octal(field)
        size = _octal(header[124:136])
        name, prefix, link = _tar_text(header[:100]), _tar_text(header[345:500]), _tar_text(header[157:257])
        if not name:
            reject("tar-header", "Tar member name must be nonempty")
        if prefix:
            name = prefix + "/" + name
        kind = header[156:157]
        if kind not in (b"0", b"\0", b"5") or link:
            reject("unsupported-member-type", "Links, devices, sparse files and tar extension records are forbidden")
        name = inventory.add(name, "directory" if kind == b"5" else "file")
        if kind == b"5":
            if size:
                reject("tar-directory-payload", "Directory entries must have no payload")
            continue
        budget.add_file_bytes(size)
        digest = hashlib.sha256()
        remaining = size
        while remaining:
            data = take(min(CHUNK, remaining))
            digest.update(data)
            remaining -= len(data)
        padding = (-size) % 512
        if padding and any(take(padding)):
            reject("tar-padding", "Nonzero tar member padding is ambiguous and unsupported")
        inventory.record_file(name, size, digest.hexdigest())


def _zip_name(raw: bytes, flags: int) -> str:
    try:
        return raw.decode("utf-8" if flags & 0x800 else "cp437")
    except UnicodeError:
        reject("zip-header", "ZIP filename encoding is invalid")


def verify_zip(stream, archive_size: int, budget: Budget) -> Inventory:
    """Validate central/local agreement, contiguous layout and each decoded byte."""
    if archive_size < 22:
        reject("zip-truncated", "ZIP end record is missing")
    stream.seek(archive_size - 22)
    end = read_exact(stream, 22, budget)
    sig, disk, central_disk, count_disk, count, central_size, central_offset, comment = struct.unpack("<4s4H2LH", end)
    if sig != b"PK\x05\x06" or comment:
        reject("zip-end-record", "ZIP must end exactly at one uncommented end record")
    if disk or central_disk or count != count_disk or count == 0xFFFF or 0xFFFFFFFF in (central_size, central_offset):
        reject("unsupported-zip-profile", "Multi-disk and ZIP64 archives are not supported")
    if count > budget.limits.max_members or central_size > budget.limits.max_metadata_bytes:
        reject("zip-metadata-limit", "ZIP entry count or central metadata exceeds its limit")
    if central_offset + central_size != archive_size - 22:
        reject("zip-layout", "ZIP central directory does not end at its physical end record")
    stream.seek(central_offset)
    records = []
    inventory = Inventory(budget)
    for _ in range(count):
        if stream.tell() + 46 > central_offset + central_size:
            reject("zip-layout", "ZIP central entry exceeds the declared directory")
        fixed = read_exact(stream, 46, budget)
        fields = struct.unpack("<4s6H3L5H2L", fixed)
        (signature, made, needed, flags, method, mtime, mdate, crc, compressed, size,
         name_len, extra_len, comment_len, member_disk, internal, external, offset) = fields
        if signature != b"PK\x01\x02" or not name_len:
            reject("zip-header", "Invalid ZIP central header or empty filename")
        if (needed not in (10, 20) or (method == 8 or flags & 8) and needed < 20
                or made >> 8 not in (0, 3) or flags & ~0x808 or method not in (0, 8)
                or extra_len or comment_len or member_disk or 0xFFFFFFFF in (size, compressed, offset)):
            reject("unsupported-zip-profile", "ZIP extensions, encryption, comments or unsupported compression are forbidden")
        if stream.tell() + name_len > central_offset + central_size:
            reject("zip-layout", "ZIP central filename exceeds the declared directory")
        raw_name = read_exact(stream, name_len, budget)
        name = _zip_name(raw_name, flags)
        mode = (external >> 16) & 0xFFFF
        file_type = stat.S_IFMT(mode)
        directory = name.endswith("/")
        if (file_type not in (0, stat.S_IFREG, stat.S_IFDIR)
                or directory and file_type == stat.S_IFREG
                or not directory and (file_type == stat.S_IFDIR or external & 0x10)):
            reject("unsupported-member-type", "ZIP links, special files or conflicting directory attributes are forbidden")
        name = inventory.add(name, "directory" if directory else "file")
        if directory and (size or crc):
            reject("zip-directory-payload", "ZIP directory entries must have no payload")
        if size > budget.limits.max_file_bytes or size > max(1, compressed) * budget.limits.max_compression_ratio:
            reject("expansion-limit", "ZIP member exceeds its decoded byte or compression-ratio limit")
        if not directory:
            budget.add_file_bytes(size)
        records.append({"name": name, "raw_name": raw_name, "needed": needed, "flags": flags,
                        "method": method, "mtime": mtime, "mdate": mdate, "crc": crc,
                        "compressed": compressed, "size": size, "offset": offset, "directory": directory})
    if stream.tell() != central_offset + central_size:
        reject("zip-layout", "Unexpected bytes in ZIP central directory")
    next_offset = 0
    for record in sorted(records, key=lambda r: r["offset"]):
        budget.check()
        if record["offset"] != next_offset:
            reject("zip-layout", "ZIP has a prepended stub, hidden entry, overlap or gap")
        stream.seek(next_offset)
        fields = struct.unpack("<4s5H3L2H", read_exact(stream, 30, budget))
        sig, needed, flags, method, mtime, mdate, crc, compressed, size, name_len, extra_len = fields
        if (sig != b"PK\x03\x04" or (needed, flags, method, mtime, mdate) != tuple(record[k] for k in ("needed", "flags", "method", "mtime", "mdate"))
                or extra_len or name_len != len(record["raw_name"])):
            reject("zip-local-mismatch", "ZIP local and central header metadata disagree")
        if read_exact(stream, name_len, budget) != record["raw_name"]:
            reject("zip-local-mismatch", "ZIP local and central names disagree")
        expected_sizes = tuple(record[k] for k in ("crc", "compressed", "size"))
        if (crc, compressed, size) != expected_sizes and not (flags & 8 and (crc, compressed, size) == (0, 0, 0)):
            reject("zip-local-mismatch", "ZIP local and central CRC or size fields disagree")
        if stream.tell() + record["compressed"] > central_offset:
            reject("zip-layout", "ZIP compressed data overlaps the central directory")
        digest, checksum, decoded_size = hashlib.sha256(), 0, 0
        decoder = zlib.decompressobj(-zlib.MAX_WBITS) if method == 8 else None

        def consume(data):
            nonlocal checksum, decoded_size
            budget.check()
            decoded_size += len(data)
            if decoded_size > record["size"]:
                reject("zip-size", "ZIP decoded data exceeds its declared size")
            checksum = zlib.crc32(data, checksum)
            digest.update(data)

        remaining = record["compressed"]
        while remaining:
            data = read_exact(stream, min(CHUNK, remaining), budget)
            remaining -= len(data)
            if decoder is None:
                consume(data)
            else:
                try:
                    while data:
                        consume(decoder.decompress(data, CHUNK))
                        data = decoder.unconsumed_tail
                        if decoder.unused_data:
                            reject("zip-trailing-data", "ZIP compressed member has unused trailing data")
                except zlib.error:
                    reject("zip-deflate-integrity", "ZIP deflate stream is invalid")
        if decoder is not None and not decoder.eof:
            reject("zip-deflate-truncated", "ZIP deflate stream has no complete end marker")
        if decoded_size != record["size"] or checksum != record["crc"]:
            reject("zip-content-integrity", "ZIP member CRC or decoded size does not match")
        if flags & 8:
            descriptor = read_exact(stream, 16, budget)
            if descriptor[:4] != b"PK\x07\x08" or struct.unpack("<3L", descriptor[4:]) != expected_sizes:
                reject("zip-descriptor", "ZIP requires an exact signed data descriptor when that flag is set")
        next_offset = stream.tell()
        if not record["directory"]:
            inventory.record_file(record["name"], decoded_size, digest.hexdigest())
    if next_offset != central_offset:
        reject("zip-layout", "ZIP has hidden or unexplained bytes before the central directory")
    return inventory


def verify_backup(archive, manifest, *, trusted_manifest_sha256: str,
                  expected_source_id: str, expected_snapshot_id: str,
                  manifest_origin: str, required_prefixes,
                  expected_archive_sha256: str | None = None,
                  limits: Limits | None = None) -> dict:
    budget = Budget(limits or Limits())
    value, expected, prefixes, source_scopes, manifest_digest, manifest_identity = load_manifest(
        Path(manifest), trusted_manifest_sha256, expected_source_id, expected_snapshot_id,
        manifest_origin, required_prefixes, budget)
    if expected_archive_sha256 is not None and (not isinstance(expected_archive_sha256, str) or not SHA256.fullmatch(expected_archive_sha256)):
        reject("invalid-transport-hash", "Expected archive SHA-256 must be lowercase hexadecimal")
    with stable_input(Path(archive), budget.limits.max_archive_bytes) as (stream, initial):
        if (initial.st_dev, initial.st_ino) == manifest_identity[:2]:
            reject("manifest-provenance", "The archive and independent source manifest must be distinct inputs")
        digest = hashlib.sha256()
        hashed_bytes = 0
        while True:
            budget.check()
            chunk = stream.read(CHUNK)
            if not chunk:
                break
            hashed_bytes += len(chunk)
            if hashed_bytes > budget.limits.max_archive_bytes:
                reject("input-size-limit", "Archive grew beyond its configured byte limit")
            digest.update(chunk)
        archive_digest = digest.hexdigest()
        if expected_archive_sha256 is not None and not hmac.compare_digest(archive_digest, expected_archive_sha256):
            reject("archive-hash-mismatch", "Archive differs from the supplied transport SHA-256")
        stream.seek(0)
        signature = stream.read(4)
        stream.seek(0)
        if signature.startswith(b"\x1f\x8b"):
            format_name = "tar.gz"
            observed = verify_tar(GzipStream(stream, initial.st_size, budget), budget)
        elif signature in (b"PK\x03\x04", b"PK\x05\x06"):
            format_name = "zip"
            observed = verify_zip(stream, initial.st_size, budget)
        else:
            format_name = "tar"
            observed = verify_tar(stream, budget)
    missing, unexpected = set(expected) - set(observed.files), set(observed.files) - set(expected)
    if missing or unexpected:
        reject("file-set-mismatch", f"Exact source file set mismatch: {len(missing)} missing, {len(unexpected)} unexpected")
    for name, wanted in expected.items():
        budget.check()
        if observed.files[name] != wanted:
            reject("source-content-mismatch", "Decoded size or SHA-256 differs from independent source inventory: " + name)
    actual_scopes = scope_counts(observed.files, prefixes, budget)
    if actual_scopes != source_scopes:
        reject("scope-mismatch", "Verified required scope inventory differs from source")
    return {
        "schema": "donna-backup-verification/v1", "status": "verified-against-independent-manifest", "reusable": True,
        "archive": {"format": format_name, "bytes": hashed_bytes, "sha256": archive_digest,
                    "transport_hash_checked": expected_archive_sha256 is not None,
                    "full_supported_stream_integrity": True, "physical_members": len(observed.entries)},
        "source_manifest": {"sha256": manifest_digest, "source_id": value["source_id"], "snapshot_id": value["snapshot_id"],
                            "provenance": value["provenance"], "independent_trust_record": manifest_origin},
        "reconciliation": {"exact_file_set": True, "files_verified": len(expected),
                           "total_file_bytes": sum(row["size"] for row in expected.values()),
                           "every_file_size_and_sha256_matched": True, "required_scopes": actual_scopes},
        "limits": asdict(budget.limits), "elapsed_seconds": time.monotonic() - budget.start,
        "limitations": ["Independent manifest origin and trusted pin must be established outside the archive; this program cannot authenticate the operator's assertion.",
                        "Supported container integrity and byte identity do not prove semantic completeness, malware absence, application restore success or authorization for operational actions.",
                        "No archive members were extracted or executed; original inputs were opened read-only.",
                        "Only the documented strict container profiles are supported; time checks are cooperative, not an OS resource sandbox."]}


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--trusted-manifest-sha256", required=True)
    parser.add_argument("--source-id", required=True)
    parser.add_argument("--snapshot-id", required=True)
    parser.add_argument("--manifest-origin", required=True, help="Independent record that supplied the trusted manifest hash")
    parser.add_argument("--require-prefix", action="append", required=True, help="Required nonempty subtree; repeat for each scope; '.' explicitly covers all paths")
    parser.add_argument("--expected-archive-sha256", help="Optional transport check; never replaces full verification")
    for name, default in asdict(Limits()).items():
        parser.add_argument("--" + name.replace("_", "-"), type=float if isinstance(default, float) else int, default=default)
    args = parser.parse_args(argv)
    try:
        report = verify_backup(args.archive, args.manifest,
                               trusted_manifest_sha256=args.trusted_manifest_sha256,
                               expected_source_id=args.source_id, expected_snapshot_id=args.snapshot_id,
                               manifest_origin=args.manifest_origin, required_prefixes=args.require_prefix,
                               expected_archive_sha256=args.expected_archive_sha256,
                               limits=Limits(**{key: getattr(args, key) for key in asdict(Limits())}))
    except VerificationError as exc:
        print(json.dumps({"schema": "donna-backup-verification/v1", "status": "not-verified", "reusable": False,
                          "error": {"code": exc.code, "message": str(exc)}}, sort_keys=True))
        return 1
    print(json.dumps(report, indent=2, sort_keys=True))
    return 0


if __name__ == "__main__":
    sys.exit(main())
