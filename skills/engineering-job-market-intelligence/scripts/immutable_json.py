"""Exclusive JSON publication for immutable evidence; never replace an input."""
import json
import os
from pathlib import Path


def require_new_output(path, protected=()):
    target = Path(path)
    resolved = target.resolve()
    for source in protected:
        if resolved == Path(source).resolve():
            raise ValueError("output aliases an input snapshot; choose a new report path")
        if target.exists() and Path(source).exists() and os.path.samefile(target, source):
            raise ValueError("output aliases an input snapshot; choose a new report path")
    if os.path.lexists(target):
        raise FileExistsError("output already exists; choose a new report path")


def write_json_new(path, payload, protected=()):
    require_new_output(path, protected)
    # Serialization errors occur before a destination is created.
    raw = json.dumps(payload, ensure_ascii=False, indent=2, allow_nan=False) + "\n"
    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    # The preflight is for useful errors. Exclusive creation is the race-safe gate,
    # including an existing symlink, hard link or file created after the preflight.
    with target.open("x", encoding="utf-8") as output:
        output.write(raw)
