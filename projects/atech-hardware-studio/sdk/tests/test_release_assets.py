"""Synthetic release/cache/CLI regressions. No real download, parser or hardware."""
from __future__ import annotations

import contextlib
import hashlib
import io
import json
import os
from pathlib import Path
import shutil
import stat
import struct
import subprocess
import tempfile
import types
import unittest
from unittest import mock
import warnings
import zipfile

from atech import release_assets as assets
from atech.cli import main as cli_main
from atech import sim
from atech.sim import meshes
from atech.view import bundle, scene, server


def glb(document=None, binary=None):
    document = document if document is not None else {"asset": {"version": "2.0"}, "extras": {"fixture": "synthetic"}}
    encoded = json.dumps(document, separators=(",", ":")).encode()
    encoded += b" " * (-len(encoded) % 4)
    body = struct.pack("<II", len(encoded), 0x4E4F534A) + encoded
    if binary is not None:
        binary += b"\0" * (-len(binary) % 4)
        body += struct.pack("<II", len(binary), 0x004E4942) + binary
    return struct.pack("<4sII", b"glTF", 2, 12 + len(body)) + body


def fixture_members(folder="glb_plain", marker="one"):
    return [(f"release/{folder}/button.glb", glb({"asset": {"version": "2.0"}, "extras": {"fixture": marker}})),
            ("release/manifest.json", b'{"button":{"source":"synthetic-test"}}')]


def write_archive(path, members=None, compression=zipfile.ZIP_STORED):
    with warnings.catch_warnings(), zipfile.ZipFile(path, "w", compression=compression) as archive:
        warnings.simplefilter("ignore", UserWarning)
        for name, data in fixture_members() if members is None else members:
            archive.writestr(name, data)
    return hashlib.sha256(path.read_bytes()).hexdigest()


def stamp(path):
    return hashlib.sha256(path.read_bytes()).hexdigest(), path.stat().st_mtime_ns


class ReleaseAssetTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.target = self.root / "models"
        self.target.mkdir()
        self.legacy = self.target / "legacy.glb"
        self.legacy.write_bytes(b"untouched historical model")
        self.original = stamp(self.legacy)
        self.archive = self.root / "release.zip"
        self.pin = write_archive(self.archive)
        self.archive_original = stamp(self.archive)
        self.addCleanup(assets._verify_generation.cache_clear)

    def publish(self, **kwargs):
        return assets.publish_release(self.archive, self.target, tag="v1.7", expected_sha256=self.pin,
                                      folder="glb_plain", **kwargs)

    def assert_originals_preserved(self):
        self.assertEqual(stamp(self.legacy), self.original)
        self.assertEqual(stamp(self.archive), self.archive_original)

    def test_publish_retains_original_archive_and_legacy_models(self):
        destination = self.publish()
        self.assertNotEqual(destination, self.target)
        self.assertEqual((destination / "archive.zip").read_bytes(), self.archive.read_bytes())
        self.assertEqual(assets.current_generation(self.target, self.pin, tag="v1.7", folder="glb_plain"), destination)
        self.assertEqual((destination / "button.glb").read_bytes(), fixture_members()[0][1])
        self.assert_originals_preserved()

    def test_multiple_generations_preserve_prior_files_and_atomic_pointer(self):
        first = self.publish()
        previous = {p.name: stamp(p) for p in first.iterdir()}
        second_archive = self.root / "second.zip"
        second_pin = write_archive(second_archive, fixture_members(marker="second"))
        second = assets.publish_release(second_archive, self.target, tag="v1.8", expected_sha256=second_pin, folder="glb_plain")
        self.assertNotEqual(first, second)
        self.assertEqual({p.name: stamp(p) for p in first.iterdir()}, previous)
        self.assertEqual(assets.current_generation(self.target, second_pin), second)
        self.assertIsNone(assets.current_generation(self.target, self.pin))
        self.assert_originals_preserved()

    def test_wrong_independent_pin_never_activates_or_changes_previous_selection(self):
        self.publish()
        pointer = stamp(self.target / "CURRENT.json")
        with self.assertRaisesRegex(assets.ReleaseAssetError, "trusted pin"):
            assets.publish_release(self.archive, self.target, tag="v1.8", expected_sha256="0" * 64, folder="glb_plain")
        self.assertEqual(stamp(self.target / "CURRENT.json"), pointer)
        self.assert_originals_preserved()

    def test_missing_pin_or_invalid_tag_fails_before_download(self):
        with mock.patch.dict(os.environ, {}, clear=True), mock.patch.object(bundle, "publish_release", side_effect=AssertionError("publication forbidden")):
            for tag, pin in (("v1.7", None), ("../escape", self.pin), ("--repo=other", self.pin), ("v1.7", "not-a-hash")):
                run = mock.Mock(side_effect=AssertionError("download forbidden"))
                with self.subTest(tag=tag, pin=pin), self.assertRaises(assets.ReleaseAssetError):
                    bundle.refresh(tag, self.target, expected_sha256=pin, run=run)
                run.assert_not_called()
        self.assertFalse((self.target / "CURRENT.json").exists())
        self.assert_originals_preserved()

    def test_trusted_pin_environment_is_explicitly_supported(self):
        with mock.patch.dict(os.environ, {"ATECH_RELEASE_SHA256": self.pin}):
            self.assertEqual(assets.trusted_pin("v1.7"), self.pin)

    def test_download_failure_preserves_history_and_suppresses_provider_output(self):
        self.publish()
        pointer = stamp(self.target / "CURRENT.json")
        with self.assertRaises(assets.ReleaseAssetError) as raised:
            bundle.refresh("v1.8", self.target, expected_sha256=self.pin,
                           run=mock.Mock(side_effect=subprocess.CalledProcessError(1, "gh", stderr="private-token-fixture")))
        self.assertNotIn("private-token-fixture", str(raised.exception))
        self.assertEqual(stamp(self.target / "CURRENT.json"), pointer)
        self.assert_originals_preserved()

    def test_corrupt_crc_is_not_accepted_with_new_self_hash(self):
        raw = bytearray(self.archive.read_bytes())
        index = raw.index(b"synthetic")
        raw[index] ^= 1
        bad = self.root / "corrupt.zip"
        bad.write_bytes(raw)
        with self.assertRaises((assets.ReleaseAssetError, zipfile.BadZipFile)):
            assets.publish_release(bad, self.target, tag="v1.7", expected_sha256=hashlib.sha256(raw).hexdigest(), folder="glb_plain")
        self.assertFalse((self.target / "CURRENT.json").exists())
        self.assert_originals_preserved()

    def test_truncation_trailing_bytes_and_prefixed_archives_are_rejected(self):
        raw = self.archive.read_bytes()
        for label, contents in (("truncated", raw[:-1]), ("trailing", raw + b"ignored-trailer"), ("prefixed", b"stub" + raw)):
            bad = self.root / (label + ".zip")
            bad.write_bytes(contents)
            with self.subTest(label=label), self.assertRaises((assets.ReleaseAssetError, zipfile.BadZipFile)):
                assets.publish_release(bad, self.target, tag="v1.7", expected_sha256=hashlib.sha256(contents).hexdigest(), folder="glb_plain")
        self.assertFalse((self.target / "CURRENT.json").exists())

    def test_unsafe_paths_case_collisions_and_duplicate_members_are_rejected(self):
        extras = ("../outside.txt", "/outside.txt", "a\\b.txt", "C:/outside.txt", "a/../b.txt", "NUL.txt",
                  "a/b. ", "release/glb_plain/button.glb", "RELEASE/GLB_PLAIN/BUTTON.GLB", "other/manifest.json")
        for index, name in enumerate(extras):
            bad = self.root / f"unsafe-{index}.zip"
            pin = write_archive(bad, fixture_members() + [(name, b"test")])
            with self.subTest(name=name), self.assertRaises(assets.ReleaseAssetError):
                assets.publish_release(bad, self.target, tag="v1.7", expected_sha256=pin, folder="glb_plain")
        self.assertFalse((self.root / "outside.txt").exists())
        self.assertFalse((self.target / "CURRENT.json").exists())

    def test_linked_or_data_bearing_directory_archive_entries_are_rejected(self):
        for label, mode, name, data in (("symlink", stat.S_IFLNK | 0o777, "link", b"/etc/passwd"),
                                         ("fifo", stat.S_IFIFO | 0o600, "pipe", b""),
                                         ("directory", stat.S_IFDIR | 0o755, "folder/", b"unexpected-data")):
            info = zipfile.ZipInfo(name)
            info.create_system = 3
            info.external_attr = mode << 16
            bad = self.root / f"{label}.zip"
            pin = write_archive(bad, fixture_members() + [(info, data)])
            with self.subTest(label=label), self.assertRaises(assets.ReleaseAssetError):
                assets.publish_release(bad, self.target, tag="v1.7", expected_sha256=pin, folder="glb_plain")

    def test_empty_model_set_or_missing_manifest_cannot_be_a_success(self):
        for index, members in enumerate(([], fixture_members()[:1], fixture_members()[1:],
                                         [("README", b"no models"), ("manifest.json", b"{}")] )):
            bad = self.root / f"incomplete-{index}.zip"
            pin = write_archive(bad, members)
            with self.subTest(index=index), self.assertRaises(assets.ReleaseAssetError):
                assets.publish_release(bad, self.target, tag="v1.7", expected_sha256=pin, folder="glb_plain")

    def test_member_total_archive_and_entry_limits_are_enforced(self):
        for field, value in (("archive_bytes", self.archive.stat().st_size - 1), ("member_bytes", 10),
                             ("total_bytes", 10), ("entries", 1), ("manifest_bytes", 2)):
            with self.subTest(field=field), self.assertRaises(assets.ReleaseAssetError):
                self.publish(limits=assets.Limits(**{field: value}))
        self.assertFalse((self.target / "CURRENT.json").exists())
        self.assert_originals_preserved()

    def test_limits_cannot_disable_or_raise_reviewed_ceilings(self):
        for field, value in (("entries", 0), ("archive_bytes", -1), ("member_bytes", True),
                             ("total_bytes", 513 * 1024 * 1024), ("generations", 9)):
            with self.subTest(field=field), self.assertRaises(assets.ReleaseAssetError):
                assets.Limits(**{field: value})

    def test_all_zip_members_are_read_even_when_not_selected(self):
        bad = self.root / "bad-unselected.zip"
        write_archive(bad, fixture_members() + [("notes.txt", b"unique-unselected-payload")])
        raw = bytearray(bad.read_bytes())
        raw[raw.index(b"unique-unselected-payload")] ^= 1
        bad.write_bytes(raw)
        with self.assertRaises(zipfile.BadZipFile):
            assets.publish_release(bad, self.target, tag="v1.7", expected_sha256=hashlib.sha256(raw).hexdigest(), folder="glb_plain")
        self.assertFalse((self.target / "CURRENT.json").exists())

    def test_cached_model_archive_metadata_or_extra_file_tampering_is_rejected(self):
        for item in ("button.glb", "archive.zip", "release.json", "extra.txt"):
            target = self.root / ("cache-" + item.replace(".", "-"))
            target.mkdir()
            selected = assets.publish_release(self.archive, target, tag="v1.7", expected_sha256=self.pin, folder="glb_plain")
            # Warm the bounded verifier cache; identity changes must invalidate it.
            assets.current_generation(target, self.pin)
            (selected / item).write_bytes(b"tampered")
            with self.subTest(item=item), self.assertRaises((assets.ReleaseAssetError, zipfile.BadZipFile)):
                assets.current_generation(target, self.pin)
            self.assertTrue((selected / item).exists())

    def test_symlink_or_hardlink_in_cache_is_rejected(self):
        for mode in ("symlink", "hardlink"):
            target = self.root / mode
            target.mkdir()
            selected = assets.publish_release(self.archive, target, tag="v1.7", expected_sha256=self.pin, folder="glb_plain")
            entry = selected / "button.glb"
            entry.unlink()
            if mode == "symlink":
                entry.symlink_to(self.legacy)
            else:
                os.link(self.legacy, entry)
            with self.subTest(mode=mode), self.assertRaises(assets.ReleaseAssetError):
                assets.current_generation(target, self.pin)
        self.assert_originals_preserved()

    def test_managed_storage_or_pointer_symlinks_do_not_redirect_writes(self):
        outside = self.root / "outside"
        outside.mkdir()
        alias = self.root / "alias"
        alias.symlink_to(outside, target_is_directory=True)
        with self.assertRaises(assets.ReleaseAssetError):
            assets.publish_release(self.archive, alias, tag="v1.7", expected_sha256=self.pin, folder="glb_plain")
        pointer = self.target / "CURRENT.json"
        pointer.symlink_to(outside / "pointer.json")
        with self.assertRaises(assets.ReleaseAssetError):
            self.publish()
        self.assertTrue(pointer.is_symlink())
        self.assertEqual(list(outside.iterdir()), [])

    def test_corrupt_pointer_is_preserved_for_review(self):
        pointer = self.target / "CURRENT.json"
        pointer.write_bytes(b'{"partial":')
        before = stamp(pointer)
        with self.assertRaises(assets.ReleaseAssetError):
            self.publish()
        self.assertEqual(stamp(pointer), before)

    def test_existing_lock_and_retention_limit_never_remove_old_generations(self):
        selected = self.publish(limits=assets.Limits(generations=1))
        pointer = stamp(self.target / "CURRENT.json")
        with self.assertRaisesRegex(assets.ReleaseAssetError, "history is full"):
            self.publish(limits=assets.Limits(generations=1))
        lock = self.target / ".refresh.lock"
        lock.write_bytes(b"another publisher")
        with self.assertRaises(FileExistsError):
            self.publish()
        self.assertEqual(lock.read_bytes(), b"another publisher")
        self.assertEqual(stamp(self.target / "CURRENT.json"), pointer)
        self.assertTrue(selected.exists())

    def test_failure_before_pointer_swap_keeps_old_selection_and_retains_new_generation(self):
        selected = self.publish()
        pointer = stamp(self.target / "CURRENT.json")
        with mock.patch.object(assets.os, "replace", side_effect=OSError("synthetic publish failure")), self.assertRaises(OSError):
            self.publish()
        self.assertEqual(stamp(self.target / "CURRENT.json"), pointer)
        self.assertEqual(assets.current_generation(self.target, self.pin), selected)
        self.assertEqual(len(list((self.target / ".releases").iterdir())), 2)
        self.assertFalse((self.target / ".refresh.lock").exists())

    def test_current_generation_rejects_release_identity_conflicts(self):
        self.publish()
        for kwargs in ({"tag": "v9"}, {"folder": "glb_meshopt"}):
            with self.subTest(kwargs=kwargs), self.assertRaises(assets.ReleaseAssetError):
                assets.current_generation(self.target, self.pin, **kwargs)

    def test_fetch_does_not_trust_legacy_glb_presence_and_reuses_verified_cache(self):
        cache = self.root / "cache"
        legacy_root = assets.cache_release_root(cache, "v1.7", "glb_plain")
        (legacy_root / "old.glb").write_bytes(b"historical unverified model")
        calls = []
        def fake_download(command, **options):
            calls.append(command)
            self.assertEqual(options["timeout"], 120)
            shutil.copyfile(self.archive, Path(command[command.index("-D") + 1]) / meshes.RELEASE_ASSET)
            return types.SimpleNamespace(returncode=0)
        with mock.patch.object(meshes.shutil, "which", return_value="/fixture/gh"):
            selected = meshes.fetch_glb_dir("v1.7", cache_dir=cache, expected_sha256=self.pin, run=fake_download)
        self.assertEqual(len(calls), 1)
        with mock.patch.object(meshes.shutil, "which", side_effect=AssertionError("verified cache must not download")):
            self.assertEqual(meshes.fetch_glb_dir("v1.7", cache_dir=cache, expected_sha256=self.pin), selected)
        self.assertEqual((legacy_root / "old.glb").read_bytes(), b"historical unverified model")
        (selected / "button.glb").write_bytes(b"changed")
        with mock.patch.object(meshes.shutil, "which", side_effect=AssertionError("corrupt cache must be reviewed")), self.assertRaises(meshes.MeshesUnavailableError):
            meshes.fetch_glb_dir("v1.7", cache_dir=cache, expected_sha256=self.pin)

    def test_cli_forwards_separately_trusted_release_pin_without_running_export(self):
        with mock.patch.object(sim, "mesh_library", return_value=None) as select, \
             mock.patch.object(sim, "export", return_value=[]), contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            self.assertEqual(cli_main(["sim-assets", "button", "--fetch", "v1.7", "--release-sha256", self.pin,
                                       "--out", str(self.root / "unused")]), 0)
        select.assert_called_once_with(None, "v1.7", expected_sha256=self.pin)
        self.assertFalse((self.root / "unused").exists())

    def test_cli_does_not_misrepresent_unused_pin_as_local_folder_verification(self):
        with mock.patch.object(sim, "mesh_library", side_effect=AssertionError("selection forbidden")), \
             contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            self.assertEqual(cli_main(["sim-assets", "button", "--meshes", str(self.target), "--release-sha256", self.pin,
                                       "--out", str(self.root / "unused")]), 2)

    def test_viewer_observes_new_generation_metadata_without_stale_cache(self):
        archive = self.root / "viewer.zip"
        pin = write_archive(archive, fixture_members("glb_meshopt"))
        with mock.patch.object(scene, "bundled_glb_root", return_value=self.target):
            first = assets.publish_release(archive, self.target, tag="v1.15", expected_sha256=pin, folder="glb_meshopt")
            self.assertEqual(scene.glb_dir(), first)
            self.assertEqual(scene.bundled_release()["tag"], "v1.15")
            second = assets.publish_release(archive, self.target, tag="v1.16", expected_sha256=pin, folder="glb_meshopt")
            self.assertEqual(scene.glb_dir(), second)
            self.assertEqual(scene.bundled_release()["tag"], "v1.16")
        self.assertTrue(first.exists())

    def test_live_viewer_pins_the_same_generation_for_models_and_scene_metadata(self):
        archive = self.root / "viewer.zip"
        pin = write_archive(archive, fixture_members("glb_meshopt"))
        first = assets.publish_release(archive, self.target, tag="v1.15", expected_sha256=pin, folder="glb_meshopt")
        with mock.patch.object(server, "glb_dir", return_value=first):
            handler_type = server._handler(self.root / "project.yaml", types.SimpleNamespace(version=1))
        assets.publish_release(archive, self.target, tag="v1.16", expected_sha256=pin, folder="glb_meshopt")
        handler = object.__new__(handler_type)
        handler.headers, handler.path = {"Host": "127.0.0.1:8740"}, "/scene.json"
        handler._send = mock.Mock()
        with mock.patch.object(server, "build_scene", return_value={}) as build:
            handler.do_GET()
        build.assert_called_once_with(self.root / "project.yaml", asset_root=first)
        handler.path = "/glb/button.glb"
        handler._file = mock.Mock()
        handler.do_GET()
        handler._file.assert_called_once_with(first, "button.glb", cache=False)

    def test_viewer_does_not_coerce_quoted_false_into_true(self):
        project = self.root / "project.yaml"
        project.write_text('board: 14port\nmodules:\n  - {id: button, port: 1, swap_lines: "false"}\n')
        result = scene.build_scene(project)
        self.assertEqual(len(result["unplaced"]), 1)
        self.assertIn("swap_lines", result["unplaced"][0]["why"])
        self.assertEqual(result["modules"], [])


class GlbPreflightTests(unittest.TestCase):
    def test_scene_without_explicit_roots_visits_each_tree_node_once(self):
        rows = meshes._node_matrices({"nodes": [{"mesh": 0, "children": [1]}, {"mesh": 1}]})
        self.assertEqual([index for _, index in rows], [0, 1])
        self.assertEqual(rows[1][0].tolist(), [[1., 0., 0., 0.], [0., 1., 0., 0.], [0., 0., 1., 0.], [0., 0., 0., 1.]])

    def test_minimal_embedded_glb_and_bundled_models_pass_structural_preflight(self):
        self.assertEqual(assets.parse_glb(glb())[0]["asset"]["version"], "2.0")
        root = Path(__file__).parents[1] / "src" / "atech" / "view" / "glb"
        paths = sorted(root.glob("*.glb"))
        self.assertEqual(len(paths), 17)
        for path in paths:
            with self.subTest(path=path.name):
                document, _ = assets.parse_glb(assets.read_model_bytes(path))
                self.assertEqual(document["asset"]["version"], "2.0")

    def test_glb_header_truncation_version_and_trailing_bytes_fail(self):
        raw = glb()
        for data in (b"", raw[:-1], raw + b"junk", raw[:4] + struct.pack("<I", 1) + raw[8:], b"fake" + raw[4:]):
            with self.subTest(length=len(data)), self.assertRaises(assets.ReleaseAssetError):
                assets.parse_glb(data)

    def test_external_and_data_uris_never_reach_optional_parser(self):
        for uri in ("https://example.invalid/model.bin", "../../secret", "data:application/octet-stream;base64,AA=="):
            data = glb({"asset": {"version": "2.0"}, "buffers": [{"uri": uri, "byteLength": 1}]})
            with self.subTest(uri=uri), mock.patch.object(meshes, "_trimesh", side_effect=AssertionError("parser forbidden")), self.assertRaises(meshes.MeshesUnavailableError):
                meshes.read_glb(Path("synthetic.glb"), source_bytes=data)

    def test_cycles_multiparents_and_extreme_decoded_allocations_fail(self):
        for extra in ({"nodes": [{"children": [0]}]}, {"nodes": [{"children": [1, 1]}, {}]},
                      {"nodes": [{"children": [-1]}]}, {"nodes": [{"children": [True]}]},
                      {"accessors": [{"count": 10**12, "type": "MAT4"}]},
                      {"accessors": [{"count": 1, "type": []}]},
                      {"buffers": [{"byteLength": 10**12}]},
                      {"buffers": [{"byteLength": 0}, {"byteLength": 0, "extensions": "invalid"}]},
                      {"scenes": [{"nodes": [0]}]}):
            with self.subTest(extra=extra), self.assertRaises(assets.ReleaseAssetError):
                assets.parse_glb(glb({"asset": {"version": "2.0"}, **extra}))

    def test_duplicate_or_nonfinite_json_fields_fail(self):
        for raw in (b'{"asset":{"version":"2.0","version":"2.0"}}', b'{"asset":{"version":"2.0"},"x":1e999}'):
            encoded = raw + b" " * (-len(raw) % 4)
            data = struct.pack("<4sIIII", b"glTF", 2, len(encoded) + 20, len(encoded), 0x4E4F534A) + encoded
            with self.subTest(raw=raw), self.assertRaises(assets.ReleaseAssetError):
                assets.parse_glb(data)

    def test_local_model_capture_rejects_symlinks_and_oversized_sparse_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            model = root / "model.glb"
            model.write_bytes(glb())
            link = root / "link.glb"
            link.symlink_to(model)
            with self.assertRaises(assets.ReleaseAssetError):
                assets.read_model_bytes(link)
            with model.open("wb") as stream:
                stream.truncate(64 * 1024 * 1024 + 1)
            with self.assertRaises(assets.ReleaseAssetError):
                assets.read_model_bytes(model)

    def test_mesh_library_hashes_the_same_snapshot_given_to_parser(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            raw = glb()
            (root / "button.glb").write_bytes(raw)
            with mock.patch.object(meshes, "read_glb", return_value=[]) as parse:
                cad = meshes.MeshLibrary(root)._release("button")
            self.assertEqual(cad.sha256, hashlib.sha256(raw).hexdigest())
            self.assertEqual(parse.call_args.kwargs["source_bytes"], raw)


if __name__ == "__main__":
    unittest.main()
