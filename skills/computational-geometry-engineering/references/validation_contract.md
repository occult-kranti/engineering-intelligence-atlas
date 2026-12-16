# Geometry validation contract

## Required metadata

Record artifact hash/path; source and license; representation; units and uncertainty; coordinate reference system/handedness/up axis/origin; bounds/extents; expected dimensions; modeling and acceptable-error tolerances; topology/manifold expectations; target downstream tool/process; validation method/version; and responsible reviewer.

## Checks by category

- **Schema/format:** parse successfully; use the target format’s validator where available; retain warnings.
- **Units/transform:** verify units, scale, origin, handedness, axis, orientation, and conversion round-trip.
- **Bounds/dimensions:** compare bounding box and critical dimensions against requirements.
- **Topology:** vertices/edges/faces/components, boundary/non-manifold elements, winding/normals, Euler/genus where useful, duplicate/degenerate elements.
- **Geometry quality:** self-intersection, inverted/degenerate regions, curvature/feature preservation, resolution/approximation error.
- **Numerical behavior:** conditioning, precision, convergence, robust-predicate failures, reproducibility across seeds/platforms.
- **Domain acceptance:** structural/physical simulation, clearance/interference, manufacturing constraints, user experience, accessibility, or other task-specific tests.

## Mesh-audit limitations

`scripts/mesh_audit.py --metadata-only` captures a stable regular file, its SHA-256, byte count and identity. Its report says `analysis_status: metadata_only`; geometry and topology fields are null. It does not import or invoke trimesh. Use this mode to inventory an untrusted asset before a parser is available.

Geometry mode accepts STL and PLY only and requires `--expected-trimesh-version` from a separately reviewed environment. The script does not install dependencies or select a version on the user's behalf. It copies the captured bytes into a private read-only snapshot, runs the parser inside Linux bubblewrap with a private network namespace, clears inherited credentials, and applies process resource limits. The dependency metadata and imported module version must both match the supplied pin. A pin checks identity; it is not evidence of a security review by itself.

Default ceilings are 64 MiB of input, 64 meshes, 500,000 vertices and 1,000,000 faces in total, 1 GiB of worker address space, 20 CPU seconds, 30 wall-clock seconds and 1 MiB of worker output. These bounds can only be lowered through the Python API. Unsupported formats, missing namespaces or dependency pins, non-finite values, source changes, empty geometry, excessive output and timeouts fail closed. The script never falls back to loading the asset in its parent process. Existing reports, including symlink or hard-link aliases, are not replaced. Write each attempt to a new path.

An isolated successful run reports bounds, face/vertex counts, watertightness, winding, volume and related signals through trimesh. It does not prove units, identify every self-intersection, certify printability, validate structural or physical behavior, or establish engineering correctness. Treat `is_watertight=false` as an investigation signal, not automatic irrelevance; a valid open surface may be intentional. Treat `true` as one narrow property only. A metadata-only result, test fixture, or blocked isolation attempt must not be presented as a completed geometry audit.

## Report language

Use “observed,” “computed,” “consistent with,” “failed check,” “not tested,” and “requires domain validation.” Include exact tool versions, input hash, parameters, and limitations. Never convert a warning-free report into “safe,” “certified,” “production-ready,” or “manufacturing-approved” without the responsible authority’s separate evidence.
