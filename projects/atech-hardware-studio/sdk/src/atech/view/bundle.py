"""Publish a verified viewer release without deleting the existing model set.

    python -m atech.view.bundle v1.15 --sha256 <separately-trusted-archive-sha256>

ATECH_RELEASE_SHA256 is an alternative to --sha256. An archive-generated digest
or mutable tag alone is insufficient. gh downloads the private release only
when this maintainer command is explicitly invoked. Verified immutable
.releases/ generations retain their pinned archive; CURRENT.json changes in
one atomic replacement. Existing files and old generations are preserved.
"""
from __future__ import annotations

import argparse
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path
from typing import Any, Callable

from atech.release_assets import ReleaseAssetError, publish_release, trusted_pin
from atech.sim.meshes import RELEASE_ASSET
from atech.view.scene import bundled_glb_root

REPO = "atechdotdev/atech-module-renders"
FOLDER = "glb_meshopt"


def refresh(tag: str, target: Path | None = None, *, expected_sha256: str | None = None,
            run: Callable[..., Any] = subprocess.run) -> Path:
    pin = trusted_pin(tag, expected_sha256)
    root = target if target is not None else bundled_glb_root()
    with tempfile.TemporaryDirectory() as tmp:
        try:
            run(["gh", "release", "download", tag, "--repo", REPO, "-p", RELEASE_ASSET, "-D", tmp],
                check=True, capture_output=True, text=True, timeout=120)
        except (OSError, subprocess.SubprocessError) as error:
            raise ReleaseAssetError("Release download failed or timed out; existing models were preserved.") from error
        result = publish_release(Path(tmp) / RELEASE_ASSET, root, tag=tag, expected_sha256=pin, folder=FOLDER)
    return result


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("tag")
    parser.add_argument("--sha256", dest="expected_sha256")
    args = parser.parse_args(argv)
    try:
        trusted_pin(args.tag, args.expected_sha256)
        if shutil.which("gh") is None:
            raise ReleaseAssetError("The GitHub CLI (gh) is needed for this explicit release download.")
        out = refresh(args.tag, expected_sha256=args.expected_sha256)
    except (ReleaseAssetError, OSError, ValueError, zipfile.BadZipFile) as error:
        print(f"error: {error}", file=sys.stderr)
        return 1
    print(f"{len(list(out.glob('*.glb')))} verified models from {REPO} {args.tag} in {out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
