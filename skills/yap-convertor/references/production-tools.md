# Production tool cards

Match an existing project and a measured need before proposing another dependency.
Read the installed version’s license, including notices for bundled assets. The names
below identify the upstream projects reviewed for these cards. No versions are installed
or pinned by this document. Examples are proposed checks, never benchmark results.

## How to choose

1. For an asset, confirm units and import round-trip before polishing materials.
2. For a finished shot, compare a reference pose, a busy frame and a moving edge.
3. For an interactive scene, measure simulation, CPU, GPU, memory and interaction latency separately.
4. In review, record the machine, build, command, input, expected behavior, observed difference and rerun.

## [Blender](https://docs.blender.org/manual/en/4.3/editors/video_sequencer/introduction.html)

**Film** · `blender/blender` · Check the project version

Use bpy to assemble transparent cels and animate the camera in the Video Sequencer. Make proxies for timing and keep source layers for delivery. For display-referred cels check Standard and avoid a second view transform. Compare AgX on scene-linear highlights separately. ACES needs a compatible configuration.

- **Check** — Compare the same exposure at full size and phone scale. Inspect edge quality and eye direction.
- **Vocabulary** — bpy, VSE, orthographic camera, Standard, AgX, contact shadow, compositor glare
- **License** — GNU GPL

## [Sand3D](https://github.com/Sandflow-ai/sand3d)

**Prop** · `Sandflow-ai/sand3d` · Optional · separate environment

Python modeling over Blender bpy. Assemble reusable named parts with explicit joints, pivots and materials. Current README targets Python 3.13 or 3.11 and matching bpy builds. Isolate from the existing Blender install. Convert raw text or curves to mesh for its exporter.

- **Check** — Build a hinged case. Assign metal_painted and fabric where appropriate. Reimport GLB to confirm scale.
- **Vocabulary** — parametric profile, assembly, millimetres, joint, GLB, OBJ, STL
- **License** — Apache-2.0

## [Sculta](https://github.com/wrong-nebula/sculta)

**Prop** · `wrong-nebula/sculta` · Optional · CPU geometry check

Rust CLI and MCP geometry system with booleans, spatial checks, CPU previews and GLB or STL export. Size varies by build and platform. Preview shading is distinct from final character rendering. Verify units and clearance at the expected scale.

- **Check** — Check a hollow sleeve for wall thickness, clearance and manifold edges. Inspect its section before export.
- **Vocabulary** — Sculta-Pipe, manifold, boolean, clearance, GLB, orthographic preview
- **License** — GPL-3.0

## [Vork](https://github.com/voyager-so/vork)

**Rendering** · `voyager-so/vork` · Evaluate only · compatible GPU required

Programmatic 2D motion graphics and 3D effects in Rust with Vulkan or Metal. Consider a separate timed test for an insert. Older search results describe a preview license. Check the exact checkout. Headless rendering still requires compatible hardware or an external service. Upstream benchmarks are scene dependent.

- **Check** — Time a lens glint over 48 frames with the same dimensions, samples and alpha convention as the reference. Separate start-up and steady-state times.
- **Vocabulary** — Vulkan, Metal, Slang, GPU, shot preview, version pin
- **License** — MIT OR Apache-2.0 on current main. Check LICENSE and NOTICE for the chosen revision.

## [Wicked Engine](https://github.com/turanszkij/WickedEngine)

**Game** · `turanszkij/WickedEngine` · Optional · standalone engine

C++ real-time renderer for an independent 3D game or lighting prototype. A different engine requires porting animation, materials, input and deployment. Hardware ray tracing needs a supported GPU.

- **Check** — Benchmark a fixed camera in raster and ray-traced modes. Log GPU time, shadow quality and the lowest supported device.
- **Vocabulary** — PBR, rasterization, ray tracing, GPU frame time
- **License** — MIT

## [Jolt Physics](https://github.com/jrouwe/JoltPhysics)

**Physics** · `jrouwe/JoltPhysics` · Optional · interactive 3D

Rigid bodies, contacts and collision filtering for interactive 3D scenes with many objects. Breakage needs constraints or pre-cut fragments. For a scripted trajectory, first compare a baked curve.

- **Check** — Bounce a ball against a static floor using a fixed simulation step. Check penetration, peak height loss and final rest after replay.
- **Vocabulary** — collision layer, rigid body, restitution, fixed timestep, CCD
- **License** — MIT

## [Effekseer](https://github.com/effekseer/Effekseer)

**VFX** · `effekseer/Effekseer` · Optional · export or supported runtime

Design particle effects such as tiny sun glints, motes or a camera twinkle. Budget transparent overdraw by screen area. Keep bright effects away from the answer and avoid repeated full-frame flashes.

- **Check** — Test one shutter sparkle with a short decay. Compare a still frame and the moving version at mobile scale.
- **Vocabulary** — emitter, particle lifetime, additive blending, overdraw
- **License** — MIT core. Check tool, runtime and bundled asset licenses separately.

## [Terrain3D](https://github.com/TokisanGames/Terrain3D)

**Game** · `TokisanGames/Terrain3D` · Optional · Godot 4

Editable terrain and foliage for an outdoor Godot 4 game. Pin the extension and Godot version. A street-sized 2.5D scene can use layered plates with far fewer dependencies.

- **Check** — For a playable park, load one terrain region and trace the path at child eye height. Inspect collision and foliage pop-in.
- **Vocabulary** — heightmap, terrain regions, LOD, Godot 4
- **License** — MIT

## [Voxel Tools](https://github.com/Zylann/godot_voxel)

**Game** · `Zylann/godot_voxel` · Optional · Godot

Voxel terrain with editable volume for a game that actually needs holes, caves or digging. Choose the supported module or extension build. Measure remeshing and collision rebuilds before allowing large edits.

- **Check** — Excavate a single chunk and verify the edit survives eviction and reload without a stale collider.
- **Vocabulary** — godot_voxel, voxel buffer, meshing, chunk streaming
- **License** — MIT

## [Material Maker](https://github.com/RodZill4/material-maker)

**Materials** · `RodZill4/material-maker` · Optional · offline authoring

Godot-based procedural material editor. Bake texture maps for props or painted backdrops before compositing. The owner is RodZill4. Check third-party texture rights. Treat normal and roughness maps as data and avoid crawling microdetail on cels.

- **Check** — Bake faint ceramic variation and a roughness map. Compare a static prop and a panning shot for surface shimmer.
- **Vocabulary** — node graph, procedural texture, roughness, normal map, bake
- **License** — MIT

## [Recast Navigation](https://github.com/recastnavigation/recastnavigation)

**Navigation** · `recastnavigation/recastnavigation` · Optional · moving agents

Recast builds navigation meshes. Detour queries them and DetourCrowd supports local motion. Perception, line of sight and behavior require separate logic. Match the agent radius to the actual collision shape.

- **Check** — Check a route around a narrow barrier and reject paths through a closed gate. Run a separate visibility test before approaching.
- **Vocabulary** — navmesh, agent radius, Detour, DetourCrowd, path query
- **License** — Zlib

## [ozz-animation](https://github.com/guillaumeblanc/ozz-animation)

**Animation** · `guillaumeblanc/ozz-animation` · Optional · skeletal runtime

C++ skeletal clip sampling and blending for a character runtime. Requires a compatible skeleton and conversion pipeline. The current vector rigs already expose their curves directly.

- **Check** — Measure planted foot drift when blending walk into idle. Inspect root displacement and bone orientations.
- **Vocabulary** — skeleton, clip sampling, blend weights, joint transform
- **License** — MIT

## [meshoptimizer](https://github.com/zeux/meshoptimizer)

**Rendering** · `zeux/meshoptimizer` · Optional · triangle assets

Reduce triangle mesh delivery cost through simplification, vertex cache and fetch ordering, quantization and compression. Validate decoder support and normal, UV and silhouette fidelity. Triangle reduction cannot speed up a pure vector drawing routine.

- **Check** — Compare a reduced mesh with its original at the expected screen size. Record bytes, silhouette changes and frame cost.
- **Vocabulary** — vertex cache, mesh simplification, quantization, glTF, LOD
- **License** — MIT

## [FastNoise Lite](https://github.com/Auburn/FastNoiseLite)

**Materials** · `Auburn/FastNoiseLite` · Optional · deterministic detail

Portable procedural noise for repeatable terrain, subtle pigment variation and wind fields. Hold the seed and anchor coordinates to the surface. Per-frame random noise can flicker and inflate encoded size.

- **Check** — Generate a single low-frequency leaf variation map, pan the camera and check for sliding or flicker.
- **Vocabulary** — seed, OpenSimplex2, frequency, fractal octaves, domain warp
- **License** — MIT

## [Unity 6 URP](https://docs.unity3d.com/6000.0/Documentation/Manual/urp/configure-for-better-performance.html)

**Mobile** · `com.unity.render-pipelines.universal` · Optional · mobile game

Universal Render Pipeline for an interactive Unity build. Start with one directional key, baked lighting for static surfaces and device-tested quality tiers. Unity renamed the planned 2023 LTS to Unity 6. A universal 50–80 draw-call budget or 512² texture rule is unreliable. Profile CPU, GPU and memory first.

- **Check** — Fix viewport and scene motion. Toggle shadow distance, depth and opaque copies one at a time. Test changes on the slowest intended device.
- **Vocabulary** — URP, lightmap, GPU instancing, texture atlas, LOD Group, render scale
- **License** — Unity Editor and package-specific terms. Check the installed license.

## [ProBuilder](https://docs.unity3d.com/6000.0/Documentation/Manual/com.unity.probuilder.html)

**Mobile** · `com.unity.probuilder` · Optional · Unity prototyping

Block out playable scale, ramps and camera sight lines before polishing assets. Keep collision shapes simple. Inspect UVs, normals and materials before promoting a blockout to production.

- **Check** — Verify the path and both controls remain visible across the target landscape aspect ratios.
- **Vocabulary** — graybox, scale reference, collision proxy, UV
- **License** — Unity Editor and package-specific terms. Check the installed license.

## [Shader Graph](https://docs.unity3d.com/6000.0/Documentation/Manual/com.unity.shadergraph.html)

**Mobile** · `com.unity.shadergraph` · Optional · URP or HDRP

Author a controllable toon ramp, rim or soft shadow tint within a supported render pipeline. Check shader variants, transparent overdraw and texture sample cost on real hardware. Graph nodes differ across pipelines.

- **Check** — Drive two diffuse bands from the surface normal and key light, keep eyes unlit and verify readability with the rim disabled.
- **Vocabulary** — toon ramp, rim light, Shader Graph, shadow tint, alpha clip
- **License** — Unity Editor and package-specific terms. Check the installed license.

## [Addressables](https://docs.unity3d.com/6000.0/Documentation/Manual/com.unity.addressables.html)

**Mobile** · `com.unity.addressables` · Optional · Unity delivery

Load scene assets by address, separate shared materials from location-specific bundles and track handles. Release handles after use. Loading asynchronously does not prevent duplicated dependencies or memory spikes by itself.

- **Check** — Cycle court, clinic and home ten times. Log live handles and memory after returning to the court. Test a failed download.
- **Vocabulary** — async load, dependency graph, reference count, bundle layout
- **License** — Unity Editor and package-specific terms. Check the installed license.

## [Dynamic resolution](https://docs.unity3d.com/6000.0/Documentation/Manual/DynamicResolution.html)

**Mobile** · `Unity camera and render pipeline` · Optional · GPU-bound scenes

Adapt render workload on supported platforms if graphics processing exceeds budget. Keep interface labels and touch feedback crisp. Check device, graphics API and render pipeline compatibility. Lowering resolution is unlikely to fix a CPU bottleneck.

- **Check** — Compare 100% and 85% render scale. Add headroom before increasing quality. Measure sustained 95th percentile frame time at the target refresh.
- **Vocabulary** — dynamic resolution, render scale, hysteresis, frame pacing
- **License** — Unity Editor and package-specific terms. Check the installed license.

## Version checks

- [Vork license](https://github.com/voyager-so/vork/blob/main/LICENSE) — older preview terms can differ from the current branch.
- [Blender license](https://github.com/blender/blender/blob/main/COPYING) — inspect the selected release and any separately distributed dependencies.
- [Unity Editor terms](https://unity.com/legal/editor-terms-of-service/software) and [package terms](https://unity.com/legal/licenses/unity-companion-license) — check which terms each package names.
- [Unity naming](https://unity.com/blog/unity-6-features-announcement) — the planned Unity 2023 LTS became Unity 6. Use the editor revision recorded in the project.
