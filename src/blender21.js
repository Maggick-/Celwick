import { eyeAt, stageFaces, projectPoint, worldCard } from './cards.js'
import { checkInputs } from './templates21.js'

// Bake the evaluated camera and surface transforms. Keep the first mesh
// separately so large relief maps don't get copied on every key.
const rounded = pt => pt.map(x => Math.round(x * 1e7) / 1e7)
const texture = i => 'textures/plate-' + String(i + 1).padStart(3, '0') + '.png'
export function stagePackage(p) {
  const { width, height, fps, length, name, stage: s } = p
  if (!s?.cards.length) throw Error('Add some cards to the stage first.')
  checkInputs(s)
  const items = new Map(),
    camera = [],
    checks = []
  const reference = new Set([1, Math.ceil(length / 2), length])
  const anchors = s.cards.map((c, i) => {
    const { x, y, z, w, h, d, yaw } = worldCard(s, c, 1)
    return { name: c.name, uid: c.uid, index: i, origin: [x, y, z], w, h, d, yaw, kind: c.kind }
  })
  for (let f = 1; f <= length; f++) {
    const eye = eyeAt(s, f)
    const { x, y, z, yaw, pitch, fov } = eye
    camera.push({ x, y, z, yaw, pitch, fov })
    for (const front of [false, true])
      for (const a of stageFaces(s, eye, f, front)) {
        if (a.tex == null) continue
        const id = [a.index, a.mode, a.tex].join('-')
        if (!items.has(id)) {
          if (items.size >= 2048)
            throw Error('Too many animated surfaces. Shorten the handoff or use sprite sheets.')
          const geom = a.mesh || a
          items.set(id, {
            id,
            index: a.index,
            mode: a.mode,
            tex: a.tex,
            count: a.count,
            shade: a.shade ?? 1,
            points: geom.points.map(rounded),
            triangles: geom.triangles || [[0, 1, 2, 3]],
            uv: geom.uv?.map(([u, v, w]) => [u / (w || 1), v / (w || 1)]) || [
              [0, 0],
              [1, 0],
              [1, 1],
              [0, 1]
            ],
            keys: []
          })
        }
        const item = items.get(id)
        item.keys.push([f, ...[0, 1, 3].map(n => rounded(a.points[n])), a.alpha, a.tile])
        if (reference.has(f)) {
          const geo = a.mesh || a
          const corners = a.mesh ? [0, 16, 288, 272] : [0, 1, 2, 3]
          for (const n of corners) {
            const pt = projectPoint(geo.points[n], eye, width, height)
            if (pt && pt[0] >= 0 && pt[0] <= width && pt[1] >= 0 && pt[1] <= height)
              checks.push([f, id, n, ...pt.slice(0, 2)])
          }
        }
      }
  }
  return {
    format: 'Celwick stage 1',
    name,
    width,
    height,
    fps,
    length,
    anchors,
    camera,
    checks,
    items: [...items.values()],
    textures: s.images.map((_, i) => texture(i))
  }
}
const bytes = s => new TextEncoder().encode(s)
export function* blenderFiles(p) {
  const data = stagePackage(p)
  yield { name: 'stage.json', data: bytes(JSON.stringify(data)), deflate: true }
  yield { name: 'build_stage.py', data: bytes(builder), deflate: true }
  yield {
    name: 'README.txt',
    data: bytes(
      'Extract this entire folder. Review build_stage.py and run it in Blender with the Text Editor or use blender --background --factory-startup --python build_stage.py -- shot.blend. Use an unused output path. In the UI this creates a new scene. Save it beside this folder or pack resources. Camera and visible surface transforms are baked at integer frames. Use Material Preview. This stage handoff omits 2D cels, the post camera, shadow, glow and lens effects. Projector UVs use the first visible pose. A projection check prints the largest visible corner error in pixels.'
    )
  }
  for (const [i, src] of p.stage.images.entries())
    yield { name: texture(i), data: Uint8Array.from(atob(src.split(',')[1]), c => c.charCodeAt(0)) }
}

// Static program only. Artist-provided text is data in stage.json, never Python.
const builder = String.raw`"""Import Celwick stage geometry into a separate Blender scene."""
from pathlib import Path
from math import radians, tan
import bpy, sys, json
from mathutils import Matrix, Vector
from bpy_extras.object_utils import world_to_camera_view

root = Path(__file__).resolve().parent
data = json.loads((root / "stage.json").read_text(encoding="utf-8"))
if data["format"] != "Celwick stage 1":
    raise ValueError("Expected a Celwick stage")
scene = bpy.data.scenes.new(data["name"])
bpy.context.window.scene = scene
scene.render.resolution_x = W = data["width"]
scene.render.resolution_y = H = data["height"]
scene.render.resolution_percentage = 100
scene.render.fps = data["fps"]
scene.frame_start = 1
scene.frame_end = end = data["length"]
scene.view_settings.view_transform = "Standard"
scene.render.film_transparent = True

def link(name, block):
    obj = bpy.data.objects.new(name, block)
    scene.collection.objects.link(obj)
    return obj

def xyz(v):
    return Vector((v[0],v[2],v[1]))

lens = bpy.data.cameras.new("Stage lens")
lens.sensor_fit = 'HORIZONTAL'
lens.sensor_width = 36
lens.clip_start = 0.03
lens.clip_end = 2000
scene.camera = cam = link("Stage camera", lens)
for f, eye in enumerate(data["camera"], 1):
    cam.location = xyz([eye[k] for k in ("x","y","z")])
    cam.rotation_euler = (radians(90-eye["pitch"]),0,-radians(eye["yaw"]))
    lens.lens = 18/tan(radians(eye["fov"])/2)
    cam.keyframe_insert("location", frame=f)
    cam.keyframe_insert("rotation_euler", frame=f)
    lens.keyframe_insert("lens", frame=f)

parents = []
for row in data["anchors"]:
    obj = link(row["name"], None)
    obj.location = xyz(row["origin"])
    obj.empty_display_type = 'PLAIN_AXES'
    obj.empty_display_size = 0.1
    obj["card_id"] = row.get("uid", str(row["index"]))
    parents.append(obj)

images = {}
def material(item, mesh):
    i = item["tex"]
    if i not in images:
        path = root / "textures" / ("plate-%03d.png" % (i+1))
        if not path.resolve().is_relative_to(root):
            raise ValueError("Texture outside package")
        images[i] = bpy.data.images.load(str(path),check_existing=True)
    mat = bpy.data.materials.new(mesh.name)
    mat.use_nodes = True
    if hasattr(mat, "surface_render_method"):
        mat.surface_render_method = 'BLENDED'
    mesh.materials.append(mat)
    nodes, wire = mat.node_tree.nodes, mat.node_tree.links.new
    nodes.clear()
    def node(kind, x, y=0):
        n = nodes.new("ShaderNode"+kind)
        n.location = (x,y)
        return n
    coords = node("TexCoord",-950)
    move = node("VectorMath",-730)
    move.operation = "MULTIPLY_ADD"
    move.inputs[1].default_value = (1/item["count"],1,1)
    wire(coords.outputs["UV"],move.inputs[0])
    tex = node("TexImage",-510)
    tex.image = images[i]
    tex.extension = "CLIP"
    wire(move.outputs[0],tex.inputs[0])
    ink = node("Emission",-160,120)
    wire(tex.outputs["Color"],ink.inputs[0])
    ink.inputs["Strength"].default_value = item["shade"] ** 2.2
    clear = node("BsdfTransparent",-160,-40)
    alpha = node("Math",-160,-220)
    alpha.operation = "MULTIPLY"
    wire(tex.outputs["Alpha"],alpha.inputs[0])
    mix = node("MixShader",70)
    wire(alpha.outputs[0],mix.inputs[0])
    wire(clear.outputs[0],mix.inputs[1])
    wire(ink.outputs[0],mix.inputs[2])
    wire(mix.outputs[0],node("OutputMaterial",290).inputs[0])
    return alpha.inputs[1], move.inputs[2]

def basis(key):
    o,r,b = map(xyz,key[1:4])
    u,v = r-o,b-o
    return o,Matrix((u,v,u.cross(v).normalized())).transposed()

objects = {}
for item in data["items"]:
    parent = parents[item["index"]]
    mesh = bpy.data.meshes.new(parent.name+" "+item["mode"])
    origin, axes = basis(item["keys"][0])
    inv = axes.inverted()
    mesh.from_pydata([inv @ (xyz(v)-origin) for v in item["points"]],[],item["triangles"])
    mesh.update()
    uv = mesh.uv_layers.new(name="Painting")
    for loop in mesh.loops:
        u,v = item["uv"][loop.vertex_index]
        uv.data[loop.index].uv = (u,1-v)
    alpha,offset = material(item,mesh)
    obj = objects[item["id"]] = link(mesh.name,mesh)
    obj.parent = parent
    obj.rotation_mode = 'QUATERNION'
    obj.pass_index = item["index"]+1
    visible = {k[0] for k in item["keys"]}
    for f in range(1,end+1):
        if f == 1 or ((f in visible) != (f-1 in visible)):
            obj.hide_render = obj.hide_viewport = f not in visible
            obj.keyframe_insert("hide_render",frame=f)
            obj.keyframe_insert("hide_viewport",frame=f)
    last = None
    for j,key in enumerate(item["keys"]):
        f = key[0]
        point,axes = basis(key)
        if key[1:] == last and (j+1 == len(item["keys"]) or item["keys"][j+1][1:] == last):
            continue
        last = key[1:]
        obj.location = point-parent.location
        obj.scale = (axes.col[0].length,axes.col[1].length,1)
        obj.rotation_quaternion = axes.normalized().to_quaternion()
        alpha.default_value = key[4]
        offset.default_value = (key[5]/item["count"],0,0)
        for prop in ("location","scale","rotation_quaternion"):
            obj.keyframe_insert(prop,frame=f)
        for socket in (alpha,offset):
            socket.keyframe_insert("default_value",frame=f)
maximum, samples = 0, set()
for f,id,n,x,y in data["checks"]:
    if f not in samples:
        scene.frame_set(f)
        bpy.context.view_layer.update()
        samples.add(f)
    obj = objects[id]
    pt = obj.matrix_world @ obj.data.vertices[n].co
    uv = world_to_camera_view(scene,cam,pt)
    maximum = max(maximum,abs(x-uv.x*W),abs(y-(1-uv.y)*H))
print("Celwick projection:",len(data["checks"]),"samples on",sorted(samples),"max error",maximum,"pixels")
scene.frame_set(1)
if bpy.app.background and "--" in sys.argv:
    path = Path(sys.argv[sys.argv.index("--")+1]).resolve()
    if path.suffix.lower() != ".blend" or path.exists():
        raise ValueError("Choose an unused .blend path")
    bpy.ops.wm.save_as_mainfile(filepath=str(path))
`
