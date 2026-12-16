"""Synthetic regressions for the new read-only backup verifier.

The source inventory is built from separately specified fixture content, never
by reading archive members. No downloaded archive or infrastructure is used.
"""
from dataclasses import replace
import gzip
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import stat
import struct
import subprocess
import sys
import tarfile
import tempfile
import unittest
from unittest import mock
import warnings
import zipfile

MODULE = Path(__file__).resolve().parents[1] / "tools" / "backup_verify.py"
SPEC = importlib.util.spec_from_file_location("backup_verify", MODULE)
verify = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = verify
SPEC.loader.exec_module(verify)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def source_manifest(files):
    return {"schema_version": 1, "source_id": "synthetic-source", "snapshot_id": "synthetic-snapshot",
            "provenance": {"kind": "independent-source-inventory", "recorded_at": "2026-12-13T18:00:00Z",
                           "reference": "synthetic source fixture specified independently of archive"},
            "files": [{"path": name, "size": len(data), "sha256": sha(data)} for name, data in files.items()]}


def make_tar(files, *, special=None, directories=(), format=tarfile.USTAR_FORMAT):
    buffer = io.BytesIO()
    with tarfile.open(fileobj=buffer, mode="w", format=format) as archive:
        for name in directories:
            info = tarfile.TarInfo(name)
            info.type = tarfile.DIRTYPE
            archive.addfile(info)
        for name, data in files:
            info = tarfile.TarInfo(name)
            info.size = len(data)
            archive.addfile(info, io.BytesIO(data))
        if special:
            info = tarfile.TarInfo(special[0])
            info.type = special[1]
            info.linkname = special[2]
            archive.addfile(info)
    return buffer.getvalue()


def make_zip(files, *, compression=zipfile.ZIP_STORED, directories=(), extras=None, streaming=False):
    class Unseekable(io.BytesIO):
        def seekable(self):
            return False
        def seek(self, *args):
            raise io.UnsupportedOperation("Synthetic stream")
    buffer = Unseekable() if streaming else io.BytesIO()
    with zipfile.ZipFile(buffer, "w", compression=compression, allowZip64=False) as archive:
        for name in directories:
            archive.writestr(name.rstrip("/") + "/", b"")
        for name, data in files:
            info = zipfile.ZipInfo(name)
            info.compress_type = compression
            if extras:
                info.extra = extras
            archive.writestr(info, data)
    return buffer.getvalue()


def fix_tar_checksum(header):
    header[148:156] = b"        "
    header[148:156] = ("%06o\0 " % sum(header)).encode("ascii")
    return bytes(header)


class BackupVerificationTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="backup-verifier-")
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.files = {"media/example.bin": b"independent media bytes\x00\x01", "metadata/state.json": b'{"value":7}\n'}
        self.manifest = self.root / "source-manifest.json"
        self.archive = self.root / "candidate.bin"
        self.set_manifest(source_manifest(self.files))

    def set_manifest(self, value=None, raw=None):
        payload = raw if raw is not None else (json.dumps(value, sort_keys=True) + "\n").encode("utf-8")
        self.manifest.write_bytes(payload)
        self.pin = sha(payload)

    def run_verify(self, data=None, **overrides):
        if data is not None:
            self.archive.write_bytes(data)
        args = {"trusted_manifest_sha256": self.pin, "expected_source_id": "synthetic-source",
                "expected_snapshot_id": "synthetic-snapshot", "manifest_origin": "separate synthetic trusted fixture record",
                "required_prefixes": ["media", "metadata"]}
        args.update(overrides)
        return verify.verify_backup(self.archive, self.manifest, **args)

    def rejected(self, data, code=None, **overrides):
        with self.assertRaises(verify.VerificationError) as caught:
            self.run_verify(data, **overrides)
        if code:
            self.assertEqual(caught.exception.code, code)
        return caught.exception

    def test_supported_formats_verify_every_byte_and_exact_nonempty_scopes(self):
        tar = make_tar(self.files.items(), directories=["media", "metadata"])
        cases = [("tar", tar), ("tar.gz", gzip.compress(tar, mtime=0)),
                 ("zip", make_zip(self.files.items(), directories=["media", "metadata"])),
                 ("zip", make_zip(self.files.items(), compression=zipfile.ZIP_DEFLATED)),
                 ("zip", make_zip(self.files.items(), compression=zipfile.ZIP_DEFLATED, streaming=True))]
        for name, data in cases:
            with self.subTest(format=name, size=len(data)):
                report = self.run_verify(data, expected_archive_sha256=sha(data))
                self.assertTrue(report["reusable"])
                self.assertEqual(report["archive"]["format"], name)
                self.assertEqual(report["archive"]["sha256"], sha(data))
                self.assertEqual(report["reconciliation"]["files_verified"], 2)
                self.assertTrue(all(s["nonempty_file_count"] == 1 for s in report["reconciliation"]["required_scopes"]))

    def test_B1_self_hash_cannot_accept_gzip_without_trailer(self):
        data = gzip.compress(make_tar(self.files.items()), mtime=0)[:-8]
        self.rejected(data, "gzip-truncated", expected_archive_sha256=sha(data))

    def test_B2_reused_transport_hash_cannot_accept_corrupt_zip_payload(self):
        data = bytearray(make_zip(self.files.items()))
        name_len, extra_len = struct.unpack_from("<HH", data, 26)
        data[30 + name_len + extra_len] ^= 1
        data = bytes(data)
        self.rejected(data, "zip-content-integrity", expected_archive_sha256=sha(data))

    def test_B2_valid_repacked_wrong_content_fails_source_hash(self):
        altered = dict(self.files)
        altered["media/example.bin"] = b"X" + altered["media/example.bin"][1:]
        data = gzip.compress(make_tar(altered.items()), mtime=0)
        self.rejected(data, "source-content-mismatch", expected_archive_sha256=sha(data))

    def test_B3_empty_required_scope_does_not_pass_vacuous_all(self):
        files = {"metadata/state.json": b"nonempty metadata"}
        self.set_manifest(source_manifest(files))
        self.rejected(make_tar(files.items(), directories=["media"]), "required-scope-empty")

    def test_empty_source_inventory_is_rejected(self):
        self.set_manifest(source_manifest({}))
        self.rejected(make_tar([]), "manifest-empty")

    def test_empty_file_placeholder_does_not_satisfy_required_scope(self):
        files = {"media/.keep": b"", "metadata/state.json": b"metadata"}
        self.set_manifest(source_manifest(files))
        self.rejected(make_tar(files.items()), "required-scope-empty")

    def test_required_scope_must_be_explicit_nonempty_and_bounded(self):
        for prefixes in ([], (), [""], ["/"], "media", ["media"] * 65):
            with self.subTest(prefixes=str(prefixes)[:30]):
                self.rejected(make_tar(self.files.items()), required_prefixes=prefixes)
        report = self.run_verify(make_tar(self.files.items()), required_prefixes=["."])
        self.assertEqual(report["reconciliation"]["required_scopes"][0]["file_count"], 2)

    def test_exact_set_detects_equal_count_substitution(self):
        altered = {"media/example.bin": self.files["media/example.bin"], "metadata/other.json": self.files["metadata/state.json"]}
        self.rejected(make_tar(altered.items()), "file-set-mismatch")

    def test_missing_and_unexpected_members_fail(self):
        self.rejected(make_tar(list(self.files.items())[:1]), "file-set-mismatch")
        self.rejected(make_tar([*self.files.items(), ("extra.txt", b"unexpected")]), "file-set-mismatch")

    def test_source_size_is_checked_independently_of_file_count(self):
        value = source_manifest(self.files)
        value["files"][0]["size"] += 1
        self.set_manifest(value)
        self.rejected(make_tar(self.files.items()), "source-content-mismatch")

    def test_manifest_pin_origin_and_expected_identities_are_required(self):
        for kwargs, code in [({"trusted_manifest_sha256": ""}, "manifest-trust-required"),
                             ({"trusted_manifest_sha256": "0" * 64}, "manifest-hash-mismatch"),
                             ({"manifest_origin": " "}, "manifest-trust-required"),
                             ({"expected_source_id": "other-source"}, "manifest-identity-mismatch"),
                             ({"expected_snapshot_id": "other-snapshot"}, "manifest-identity-mismatch")]:
            with self.subTest(code=code):
                self.rejected(make_tar(self.files.items()), code, **kwargs)

    def test_archive_generated_manifest_is_never_authoritative(self):
        value = source_manifest(self.files)
        value["provenance"]["kind"] = "generated-from-archive"
        self.set_manifest(value)
        self.rejected(make_tar(self.files.items()), "manifest-provenance")

    def test_duplicate_json_keys_and_invalid_json_fail(self):
        original = json.dumps(source_manifest(self.files))
        for raw in [original.replace('"schema_version": 1', '"schema_version": 1, "schema_version": 1').encode(),
                    b'{"schema_version":NaN}', b'\xff', b'[[[[', b'\xef\xbb\xbf' + original.encode()]:
            with self.subTest(prefix=raw[:25]):
                self.set_manifest(raw=raw)
                self.rejected(make_tar(self.files.items()))

    def test_unknown_manifest_fields_and_invalid_provenance_fail(self):
        mutations = [lambda v: v.update(archive_sha256="0" * 64),
                     lambda v: v["provenance"].update(recorded_at="2026-99-01T00:00:00Z"),
                     lambda v: v["provenance"].update(reference=""),
                     lambda v: v.update(schema_version=True)]
        for change in mutations:
            value = source_manifest(self.files)
            change(value)
            self.set_manifest(value)
            self.rejected(make_tar(self.files.items()))

    def test_invalid_manifest_sizes_digests_duplicates_and_path_conflicts(self):
        for size in [-1, True, 1.5, "3"]:
            value = source_manifest(self.files)
            value["files"][0]["size"] = size
            self.set_manifest(value)
            self.rejected(make_tar(self.files.items()), "invalid-manifest-size")
        value = source_manifest(self.files)
        value["files"][0]["sha256"] = "XYZ"
        self.set_manifest(value)
        self.rejected(make_tar(self.files.items()), "invalid-manifest-digest")
        value = source_manifest(self.files)
        value["files"].append(value["files"][0])
        self.set_manifest(value)
        self.rejected(make_tar(self.files.items()), "duplicate-path")
        self.set_manifest(source_manifest({"media": b"file", "media/child": b"child"}))
        self.rejected(make_tar(self.files.items()), "path-type-conflict")

    def test_unsafe_paths_are_rejected_in_manifest_and_tar(self):
        bad = ["../escape", "/absolute", "a//b", "a/./b", "a/../b", "a\\b", "C:drive", "a\nb", "a\u200bb", "NUL.txt", "a. ", "a/", "cafe\u0301.txt"]
        for name in bad:
            with self.subTest(name=repr(name)):
                value = source_manifest(self.files)
                value["files"][0]["path"] = name
                self.set_manifest(value)
                self.rejected(make_tar(self.files.items()), "unsafe-path")
                self.set_manifest(source_manifest(self.files))
                self.rejected(make_tar([*self.files.items(), (name, b"untrusted")]), "unsafe-path")

    def test_zip_paths_and_nul_ambiguity_are_rejected(self):
        for name in ["../escape", "/absolute", "a\\b", "a\nname", "a:b"]:
            self.rejected(make_zip([*self.files.items(), (name, b"untrusted")]), "unsafe-path")
        data = bytearray(make_zip(self.files.items()))
        data[30 + 2] = 0
        central = data.index(b"PK\x01\x02")
        data[central + 46 + 2] = 0
        self.rejected(bytes(data), "unsafe-path")

    def test_duplicate_members_and_casefold_aliases_fail(self):
        repeated = [*self.files.items(), next(iter(self.files.items()))]
        self.rejected(make_tar(repeated), "duplicate-path")
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", UserWarning)
            self.rejected(make_zip(repeated), "duplicate-path")
        self.rejected(make_tar([*self.files.items(), ("MEDIA/other.bin", b"other")]), "ambiguous-path")

    def test_file_directory_conflicts_fail_even_in_reverse_order(self):
        for rows in [[("media", b"x"), ("media/child", b"x")], [("media/child", b"x"), ("media", b"x")]]:
            self.rejected(make_tar(rows), "path-type-conflict")
            self.rejected(make_zip(rows), "path-type-conflict")

    def test_tar_links_devices_fifo_and_extensions_are_rejected(self):
        for member_type in [tarfile.SYMTYPE, tarfile.LNKTYPE, tarfile.CHRTYPE, tarfile.BLKTYPE, tarfile.FIFOTYPE, tarfile.GNUTYPE_SPARSE]:
            with self.subTest(type=member_type):
                self.rejected(make_tar(self.files.items(), special=("untrusted", member_type, "media/example.bin" if member_type in (tarfile.SYMTYPE, tarfile.LNKTYPE) else "")), "unsupported-member-type")
        longname = "media/" + "x" * 120
        self.rejected(make_tar([(longname, b"payload")], format=tarfile.PAX_FORMAT), "unsupported-member-type")

    def test_zip_symlink_and_special_attributes_are_rejected(self):
        for mode in [stat.S_IFLNK, stat.S_IFCHR, stat.S_IFIFO]:
            buffer = io.BytesIO()
            with zipfile.ZipFile(buffer, "w") as archive:
                for name, data in self.files.items():
                    info = zipfile.ZipInfo(name)
                    info.create_system = 3
                    info.external_attr = (mode | 0o777) << 16
                    archive.writestr(info, data)
            self.rejected(buffer.getvalue(), "unsupported-member-type")

    def test_gzip_corrupt_crc_and_isize_fail(self):
        original = gzip.compress(make_tar(self.files.items()), mtime=0)
        for pos in [-8, -4]:
            changed = bytearray(original)
            changed[pos] ^= 1
            self.rejected(bytes(changed), "gzip-integrity")

    def test_gzip_concat_and_trailing_data_fail(self):
        original = gzip.compress(make_tar(self.files.items()), mtime=0)
        for tail in [original, gzip.compress(b"", mtime=0), b"junk", b"\x00"]:
            self.rejected(original + tail, "gzip-trailing-data")

    def test_tar_concat_trailing_bytes_and_partial_zero_padding_fail(self):
        original = make_tar(self.files.items())
        for tail in [original, b"junk", b"\x00"]:
            self.rejected(original + tail, "tar-trailing-data")

    def test_tar_end_blocks_and_payload_must_be_complete(self):
        files = {"media/example.bin": b"x" * 1024, "metadata/state.json": b"data"}
        self.set_manifest(source_manifest(files))
        original = make_tar(files.items())
        for data in [original[:700], original[:2560], original[:3072]]:
            self.rejected(data, "truncated-archive")

    def test_tar_checksum_numeric_fields_and_padding_fail_closed(self):
        original = make_tar(self.files.items())
        bad = bytearray(original)
        bad[0] ^= 1
        self.rejected(bytes(bad), "tar-checksum")
        header = bytearray(original[:512])
        header[124:136] = b"-0000000001\0"
        self.rejected(fix_tar_checksum(header) + original[512:], "tar-header")
        bad = bytearray(original)
        bad[512 + len(next(iter(self.files.values())))] = 1
        self.rejected(bytes(bad), "tar-padding")

    def test_zip_truncation_concat_trailing_and_prefix_stubs_fail(self):
        original = make_zip(self.files.items())
        for data in [original[:-1], original[:-22], original + original, original + b"\0", b"MZ-stub" + original]:
            self.rejected(data)

    def test_zip_central_local_names_and_sizes_must_agree(self):
        original = make_zip(self.files.items())
        bad = bytearray(original)
        bad[30] ^= 1
        self.rejected(bytes(bad), "zip-local-mismatch")
        bad = bytearray(original)
        struct.pack_into("<L", bad, 22, 999)
        self.rejected(bytes(bad), "zip-local-mismatch")

    def test_zip_data_descriptor_is_verified(self):
        original = make_zip(self.files.items(), compression=zipfile.ZIP_DEFLATED, streaming=True)
        bad = bytearray(original)
        offset = bad.index(b"PK\x07\x08")
        bad[offset + 4] ^= 1
        self.rejected(bytes(bad), "zip-descriptor")

    def test_zip_deflate_requires_exact_complete_compressed_stream(self):
        files = {"media/example.bin": b"synthetic deflate payload" * 4}
        self.set_manifest(source_manifest(files))
        original = make_zip(files.items(), compression=zipfile.ZIP_DEFLATED)
        central = original.index(b"PK\x01\x02")
        start = 30 + struct.unpack_from("<H", original, 26)[0]
        for replacement, code in [(original[start:central] + b"unused", "zip-trailing-data"),
                                  (original[start:central][:-1], "zip-deflate-truncated")]:
            data = bytearray(original[:start] + replacement + original[central:])
            shifted_central = start + len(replacement)
            struct.pack_into("<L", data, 18, len(replacement))
            struct.pack_into("<L", data, shifted_central + 20, len(replacement))
            struct.pack_into("<L", data, len(data) - 6, shifted_central)
            self.rejected(bytes(data), code, required_prefixes=["media"])

    def test_archive_headers_cannot_exceed_limits_by_lying_about_source_size(self):
        larger = dict(self.files)
        larger["media/example.bin"] = b"x" * 64
        limits = replace(verify.Limits(), max_file_bytes=32)
        self.rejected(make_tar(larger.items()), "file-size-limit", limits=limits)
        self.rejected(make_zip(larger.items()), "expansion-limit", limits=limits)

    def test_zip_hides_no_local_entries_outside_declared_inventory(self):
        data = bytearray(make_zip(self.files.items()))
        struct.pack_into("<HH", data, len(data) - 14, 1, 1)
        self.rejected(bytes(data), "zip-layout")

    def test_utf8_nfc_paths_are_supported_without_normalizing_other_paths(self):
        files = {"media/caf\u00e9-\u96ea.bin": b"synthetic UTF-8 name"}
        self.set_manifest(source_manifest(files))
        for data in [make_tar(files.items()), make_zip(files.items())]:
            self.assertTrue(self.run_verify(data, required_prefixes=["media"])["reusable"])

    def test_zip_unsupported_extra_comment_and_flags_fail_closed(self):
        self.rejected(make_zip(self.files.items(), extras=b"\x55\x54\x01\x00\0"), "unsupported-zip-profile")
        original = make_zip(self.files.items())
        bad = bytearray(original)
        central = bad.index(b"PK\x01\x02")
        struct.pack_into("<H", bad, central + 8, 1)
        self.rejected(bytes(bad), "unsupported-zip-profile")
        bad = bytearray(original)
        struct.pack_into("<H", bad, len(bad) - 2, 4)
        self.rejected(bytes(bad) + b"note", "zip-end-record")

    def test_resource_byte_count_and_ratio_caps_fail_closed(self):
        original = make_tar(self.files.items())
        for limits in [replace(verify.Limits(), max_archive_bytes=100),
                       replace(verify.Limits(), max_manifest_bytes=100),
                       replace(verify.Limits(), max_members=1),
                       replace(verify.Limits(), max_file_bytes=1),
                       replace(verify.Limits(), max_total_file_bytes=1),
                       replace(verify.Limits(), max_stream_bytes=511)]:
            with self.subTest(limits=limits):
                self.rejected(original, limits=limits)
        self.rejected(gzip.compress(original, mtime=0), "expansion-limit", limits=replace(verify.Limits(), max_compression_ratio=1))
        self.rejected(make_zip(self.files.items()), "metadata-limit", limits=replace(verify.Limits(), max_metadata_bytes=1))
        data = bytearray(make_zip(self.files.items()))
        struct.pack_into("<L", data, len(data) - 10, verify.Limits().max_metadata_bytes + 1)
        self.rejected(bytes(data), "zip-metadata-limit")

    def test_implicit_path_parent_index_has_aggregate_metadata_budget(self):
        path = "/".join("segment" + str(i) for i in range(60)) + "/payload"
        files = {path: b"nonempty"}
        self.set_manifest(source_manifest(files))
        self.rejected(make_zip(files.items()), "metadata-limit", required_prefixes=["."],
                      limits=replace(verify.Limits(), max_metadata_bytes=4096))

    def test_invalid_limits_and_cooperative_deadline_fail(self):
        for limits in [replace(verify.Limits(), max_members=True), replace(verify.Limits(), max_seconds=float("nan")),
                       replace(verify.Limits(), max_compression_ratio=float("inf")), replace(verify.Limits(), max_archive_bytes=0)]:
            self.rejected(make_tar(self.files.items()), "invalid-limits", limits=limits)
        with mock.patch.object(verify.time, "monotonic", side_effect=[0, 10]):
            self.rejected(make_tar(self.files.items()), "time-limit", limits=replace(verify.Limits(), max_seconds=1))

    def test_transport_digest_is_additional_not_a_substitute(self):
        self.rejected(make_tar(self.files.items()), "archive-hash-mismatch", expected_archive_sha256="0" * 64)
        self.rejected(make_tar(self.files.items()), "invalid-transport-hash", expected_archive_sha256="not-a-hash")

    def test_symlink_and_special_input_files_are_rejected(self):
        target = self.root / "actual.tar"
        target.write_bytes(make_tar(self.files.items()))
        self.archive.symlink_to(target)
        self.rejected(None)
        self.archive.unlink()
        if hasattr(os, "mkfifo"):
            os.mkfifo(self.archive)
            self.rejected(None, "unsafe-input")

    def test_detectable_mutation_during_verification_fails(self):
        original_verify = verify.verify_tar
        def change_then_parse(stream, budget):
            with self.archive.open("ab") as file:
                file.write(bytes(512))
            return original_verify(stream, budget)
        with mock.patch.object(verify, "verify_tar", side_effect=change_then_parse):
            self.rejected(make_tar(self.files.items()), "input-changed")

    def test_inputs_preserved_and_no_members_extracted(self):
        data = gzip.compress(make_tar(self.files.items()), mtime=0)
        self.archive.write_bytes(data)
        before = {p.name: (p.read_bytes(), p.stat().st_mtime_ns) for p in self.root.iterdir()}
        report = self.run_verify()
        after = {p.name: (p.read_bytes(), p.stat().st_mtime_ns) for p in self.root.iterdir()}
        self.assertTrue(report["reusable"])
        self.assertEqual(before, after)
        self.assertFalse((self.root / "media").exists())

    def test_cli_success_failure_are_machine_readable_and_nonzero_on_failure(self):
        self.archive.write_bytes(make_tar(self.files.items()))
        command = [sys.executable, str(MODULE), str(self.archive), "--manifest", str(self.manifest),
                   "--trusted-manifest-sha256", self.pin, "--source-id", "synthetic-source", "--snapshot-id", "synthetic-snapshot",
                   "--manifest-origin", "independent synthetic test record", "--require-prefix", "media"]
        result = subprocess.run(command, capture_output=True, text=True, timeout=10)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertTrue(json.loads(result.stdout)["reusable"])
        self.archive.write_bytes(b"incomplete")
        result = subprocess.run(command, capture_output=True, text=True, timeout=10)
        self.assertEqual(result.returncode, 1, result.stderr)
        self.assertFalse(json.loads(result.stdout)["reusable"])


if __name__ == "__main__":
    unittest.main()
