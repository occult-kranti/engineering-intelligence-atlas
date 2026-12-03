"""Bounded, local-only starter scene. Run from a factory-startup Blender."""
import argparse
import json
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Vector


def bounded(lo, hi):
    def parse(value):
        integer = int(value)
        if not lo <= integer <= hi:
            raise argparse.ArgumentTypeError(f"expected integer in {lo}..{hi}")
        return integer
    return parse


def material(name, rgba, roughness):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = rgba
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = rgba
    shader.inputs["Roughness"].default_value = roughness
    return mat


def wall(side, rng, mats, collection):
    xs = list(range(-36, 37, 2))
    vs = []
    for x in xs:
        center = 2.2 * math.sin(x / 12)
        inner = center + side * (4.4 + rng.uniform(-0.5, 1))
        height = 6 + 2 * math.sin(x / 4) + rng.uniform(0, 2.3)
        vs.extend(((x, inner, 0), (x, inner + side, height * .44),
                   (x, inner + side * 2, height * .8),
                   (x, inner + side * 4, height),
                   (x, inner + side * 12, height - 1)))
    faces = []
    for i in range(len(xs) - 1):
        for j in range(4):
            a = 5 * i + j
            f = (a, a + 5, a + 6, a + 1)
            faces.append(f if side > 0 else f[::-1])
    m = bpy.data.meshes.new("Canyon stratified mesh")
    m.from_pydata(vs, [], faces)
    m.update()
    ob = bpy.data.objects.new("Canyon North" if side > 0 else "Canyon South", m)
    collection.objects.link(ob)
    for mat in mats:
        m.materials.append(mat)
    for i, f in enumerate(m.polygons):
        f.material_index = i % len(mats)
    return ob


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--out", required=True, type=Path)
    p.add_argument("--seed", type=bounded(0, 2**31 - 1), default=17)
    p.add_argument("--seconds", type=bounded(1, 12), default=4)
    p.add_argument("--fps", type=int, choices=(24, 25, 30, 60), default=24)
    p.add_argument("--preview", action="store_true")
    args = p.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    if not bpy.app.background or bpy.data.filepath:
        raise RuntimeError("Start background Blender with factory settings and no opened scene")
    out = args.out.absolute()
    out.mkdir(parents=False, exist_ok=False)
    scene = bpy.context.scene
    for ob in tuple(scene.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    terrain = bpy.data.collections.new("01 Canyon geometry")
    shot = bpy.data.collections.new("02 Editable shot rig")
    scene.collection.children.link(terrain)
    scene.collection.children.link(shot)
    scene.unit_settings.system = "METRIC"
    rng = random.Random(args.seed)
    mats = [material("Layer " + str(i + 1), color, .88) for i, color in enumerate(
        ((.32,.105,.05,1),(.46,.18,.08,1),(.25,.085,.055,1),(.56,.23,.11,1)))]
    wall(-1, rng, mats, terrain)
    wall(1, rng, mats, terrain)
    bpy.ops.mesh.primitive_plane_add(size=2)
    floor = bpy.context.object
    for collection in tuple(floor.users_collection):
        collection.objects.unlink(floor)
    terrain.objects.link(floor)
    floor.name = "Canyon floor"
    floor.scale = (36, 16, 1)
    floor.data.materials.append(material("Dust", (.25,.135,.08,1), .95))
    sun_data = bpy.data.lights.new("Low sunset", "SUN")
    sun_data.energy = 3
    sun_data.color = (1, .63, .36)
    sun_data.angle = .1
    sun = bpy.data.objects.new("Low sunset", sun_data)
    shot.objects.link(sun)
    sun.rotation_euler = (.9, -.7, -.45)
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (.19,.27,.46,1)
    bg.inputs["Strength"].default_value = .45
    cam = bpy.data.objects.new("Editable flythrough camera", bpy.data.cameras.new("Wide lens"))
    shot.objects.link(cam)
    cam.data.lens = 26
    cam.data.clip_end = 300
    scene.camera = cam
    scene.render.fps = args.fps
    scene.frame_start, scene.frame_end = 1, args.fps * args.seconds
    for f, x, y, z in ((1,-26,-1.5,8), (scene.frame_end//2,-7,-1,4.1),
                        (scene.frame_end,17,1.6,5.2)):
        cam.location = (x,y,z)
        cam.rotation_euler = (Vector((x+12,2.2*math.sin((x+10)/12),2.8)) -
                              cam.location).to_track_quat("-Z","Y").to_euler()
        cam.keyframe_insert(data_path="location", frame=f)
        cam.keyframe_insert(data_path="rotation_euler", frame=f)
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 8
    scene.cycles.use_denoising = False
    scene.render.resolution_x, scene.render.resolution_y = 480, 270
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.frame_set(scene.frame_end//2)
    scene.render.filepath = "//preview.png"
    path = out / "canyon.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(path))
    manifest = {"blender": bpy.app.version_string, "seed": args.seed, "fps": args.fps,
                "frames": [scene.frame_start,scene.frame_end], "scene": path.name,
                "preview": None, "renderer": "Cycles CPU, 8 samples"}
    if args.preview:
        bpy.ops.render.render(write_still=True)
        if not (out/"preview.png").is_file():
            raise RuntimeError("Preview output is missing")
        manifest["preview"] = "preview.png"
    (out/"manifest.json").write_text(json.dumps(manifest, indent=2)+"\n", encoding="utf-8")


if __name__ == "__main__":
    main()
