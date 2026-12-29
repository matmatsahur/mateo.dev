"""Preview render helper: SHOT = dict(cam, look, lens, light, path, res)"""
import bpy, math
from mathutils import Vector
def shot(path, cam, look, lens=20, res=(960, 540), power=400, sun=0, extra=(), world=.02):
    s = bpy.data.scenes["HiddenGem"]
    for o in [o for o in s.objects if o.name.startswith("_shot")]: bpy.data.objects.remove(o)
    cd = bpy.data.cameras.new("_shot"); c = bpy.data.objects.new("_shotcam", cd); s.collection.objects.link(c); cd.lens = lens; cd.clip_start = .02
    c.location = cam; c.rotation_euler = (Vector(look) - Vector(cam)).to_track_quat('-Z', 'Y').to_euler()
    def L(kind, loc, e, col=(1, .9, .75)):
        l = bpy.data.lights.new("_shot", kind); l.energy = e; l.color = col; ob = bpy.data.objects.new("_shotl", l); ob.location = loc; s.collection.objects.link(ob); return ob
    if power: L('POINT', Vector(cam) + Vector((.3, 0, .4)), power)
    if sun: L('SUN', (0, 0, 50), sun).rotation_euler = (.7, .3, .4)
    for loc, e, col in extra: L('POINT', loc, e, col)
    if not s.world: s.world = bpy.data.worlds.new("HGWorld")
    s.world.color = (world,) * 3
    try:
        if s.world.node_tree:
            for n in s.world.node_tree.nodes:
                if n.type == 'BACKGROUND': n.inputs[0].default_value = (world, world, world * 1.1, 1)
    except Exception: pass
    s.camera = c; r = s.render; r.engine = 'BLENDER_EEVEE'; r.resolution_x, r.resolution_y = res; r.resolution_percentage = 100
    r.image_settings.file_format = 'JPEG'; r.filepath = path; s.eevee.taa_render_samples = 16
    bpy.ops.render.render(write_still=True, scene=s.name)
    for o in [o for o in s.objects if o.name.startswith("_shot")]: bpy.data.objects.remove(o)
