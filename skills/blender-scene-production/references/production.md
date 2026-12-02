# Production checklist

## Start with a shot card

Prompt: “Build an editable Blender previs of a sunset canyon flythrough. Four seconds at 24 fps, one camera, wide establishing shot into a canyon reveal. Use procedural placeholders only. Save an editable scene and one preview still. Defer final rendering and keep the terrain transferable to Godot.”

Ship a cut or scene only after checking silhouettes, camera motion and clearance, continuity and flicker, framing on target aspect ratio, material/texture paths, output frame range, and color management. For a character action, test silhouette, foot contact, root motion, hand/prop alignment, and event timing separately; do not infer that environment automation produces reliable character performance.

## Run the bounded preset

With Blender 4.3.2 (verified reference version), from this skill directory:

```bash
blender -b --factory-startup --disable-autoexec --python-exit-code 1 \
  --python scripts/canyon.py -- --out ./canyon-preview --preview
```

The output directory must not yet exist. Omit `--preview` for a scene-only run. Optionally pass `--seed 17 --seconds 4 --fps 24`. Output is `canyon.blend`, `manifest.json`, and a 480 × 270 frame if requested. Re-open the saved scene to inspect/interactively edit. Validate the path before using it in other Blender versions or very different scene scales. Blender can execute explicitly supplied code even with automatic script execution disabled.

## Advanced production

- Base final settings on actual preview timings and headroom. Start with small EEVEE or low-sample CPU Cycles frames. Use GPU render only after runtime device enumeration and an actual sample; VRAM, shader and scene cost matter more than the GPU model alone.
- Render numbered PNG or EXR frames in a job directory and encode after verification. Store format, FPS, renderer, color transform, frame range, job inputs, software version and per-frame errors in the receipt. Never label an animatic as captured gameplay.
- For a Godot GLB, select only intended mesh/rig collections; check axes, meter scale, applied transforms where appropriate, material packing, rig hierarchy, clips, LODs, collision and imports. For Unreal, use the project's supported importer, check unit conversion and orientation, and re-test material/animation setup. Lighting rigs and cinematic cameras do not automatically become gameplay-ready.
- [Source inspiration: Claude Blender Skills](https://github.com/mromidev/claude-blender-skills/tree/567116bf3514ce0e469c2cb5cb04fa974fca217a) uses Claude Code and an optional manually run localhost Python bridge. It is not the API-key sidebar add-on described in the summary. Treat loopback as local reachability, not authorization or code isolation. This skill is independently written and does not use that bridge or copy its code. A separately reviewed local interactive integration is optional; never forward ports or mix it with live production files.
- [Blender command-line manual](https://docs.blender.org/manual/en/4.3/advanced/command_line/arguments.html)
