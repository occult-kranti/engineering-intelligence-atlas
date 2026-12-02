---
name: blender-scene-production
description: Plan, build, animate, render, and verify editable Blender scenes using Blender Python, including procedural environments, cinematic camera previs, storyboard samples, and game asset handoff. Use for prompt-to-Blender, saved .blend deliverables, keyframe passes, or Blender-to-Godot or Unreal exports.
---

# Blender Scene Production

1. Turn the brief into a shot card: use, duration/FPS, camera beats, subject or environment, visual references, licensed inputs, destination engine, and compute budget. State sensible defaults and start with a reversible blockout. Pause before costly render or unapproved external assets.
2. Work in a fresh job directory. Preserve existing source scenes; duplicate and version any authorized edit. Build in passes: composition and scale, geometry, lighting, movement, then materials and output. Organize named collections and editable camera/action data. Keep seeds, parameters and source scripts.
3. Prefer Blender in background mode with factory settings for the first pass. Use `--disable-autoexec` and put `--python-exit-code 1` before `--python`. These switches do not sandbox an explicitly executed script. Inspect any script before running; run unfamiliar files in an isolated low-privilege environment without secrets or unnecessary network. Do not install a socket bridge, expose a port, or send arbitrary generated Python to a live Blender session by default.
4. Render one cheap still first, then inspect start/middle/end framing, camera clearance, shading, and timing. Before long work measure representative frame times and check disk and RAM/VRAM. Render numbered frames and rerender only missing or corrupt frames with the same saved source and settings. Encode after checking frame count and cadence. Never promise a universal GPU minimum, price, or render time.
5. Deliver the versioned `.blend`, script/seed, preview, and a short test/assumption receipt. Separate cinematic scene deliverables from engine assets. For Godot or Unreal, check units, pivot, texture shipping rights, axis conversion, collisions, and animation import in the actual target; a successful export does not verify engine playback.

Read [production checklist](references/production.md) before a full render, external bridge, or engine handoff. For a no-key, no-add-on smoke test and editable procedural canyon blockout, run the bundled script as described there. Its command-line parameters change a preset, not arbitrary natural-language-to-geometry conversion.
