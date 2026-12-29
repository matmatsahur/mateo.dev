"""Hewn-stone title with gems growing out of it -> game/assets/title.webp"""
exec(open(ROOT + "/blender/lib.py", encoding="utf-8").read(), globals())
main = scene(); R.seed(4)
T = bpy.data.scenes.get("HiddenGemTitle") or bpy.data.scenes.new("HiddenGemTitle")
for o in list(T.objects): bpy.data.objects.remove(o, do_unlink=True)
cu = bpy.data.curves.new("TitleText", 'FONT'); cu.body = "HIDDEN GEM"; cu.font = bpy.data.fonts.load(r"C:\Windows\Fonts\ariblk.ttf", check_existing=True); cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.size = 1; cu.extrude = .11; cu.bevel_depth = .012; cu.space_character = 1.0; cu.space_word = .72
o = bpy.data.objects.new("TitleText", cu); T.collection.objects.link(o); w = bpy.context.window_manager.windows[0]; w.scene = T; w.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o)
ob = bpy.data.objects.new("Title", me); T.collection.objects.link(ob); m = ob.modifiers.new("r", 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = .0085; m.use_smooth_shade = True
w.view_layer.update(); m2 = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get())); ob.modifiers.clear(); ob.data = m2
N_ = [v.normal.copy() for v in m2.vertices]
for v, n in zip(m2.vertices, N_):
    p = v.co.copy(); chip = max(0, noise.noise(p * 6.5) - .30) * .10; crack = max(0, .022 - abs(noise.noise(p * 2.3 + V((7, 3, 1))))) * .8
    v.co = p + n * (noise.fractal(p * 11, 1, 2, 4) * .007 + (noise.cell(p * 6) - .5) * .006 - chip - crack)
m2.materials.clear(); st = mat("Cave").copy(); st.name = "TitleStone"
bs = next(n for n in st.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); im_ = bs.inputs['Base Color'].links[0].from_socket; hs = st.node_tree.nodes.new('ShaderNodeHueSaturation'); hs.inputs['Value'].default_value = 2.3; st.node_tree.links.new(im_, hs.inputs['Color']); st.node_tree.links.new(hs.outputs[0], bs.inputs['Base Color'])
for n in st.node_tree.nodes:
    if n.type == 'MAPPING': n.inputs["Scale"].default_value = (.8,) * 3
m2.materials.append(st)
xs = [v.co.x for v in m2.vertices]; W = max(xs) - min(xs)
b = PB("TitleGems"); m = m2; tops = [v for v in m.vertices if v.co.z > -.02]
def burst(x, y, z, n, s, red=True):
    for i in range(n):
        a = R.uniform(0, math.tau); t = R.uniform(.1, 1.0) * (i > 0); h = R.uniform(.12, .30) * s; b.crystal(h * R.uniform(.12, .17), h, (x + math.cos(a) * .03 * t, y + math.sin(a) * .03 * t, z), (-math.sin(a) * t, math.cos(a) * t, 0), "Crystal_Red")
gm = b
def spike(fx, y, ang, h, z=-.05, tilt=.5, k=.13): gm.crystal(h * k, h, (fx * W, y, z), (pi_ / 2 - tilt, 0, ang), "TitleGem")   # ang: 0 = up the page
pi_ = math.pi; MATS["TitleGem"] = dict(col=(.62, .008, .015), rough=.12, emit=.25); old = bpy.data.materials.get("TitleGem"); old and bpy.data.materials.remove(old)
for fx, y, base, n, s_ in ((.232, .30, 0, 9, 1.0), (.475, .28, -.5, 11, 1.25), (.36, -.33, pi_, 6, .62), (-.488, -.30, 2.5, 6, .6)):
    for i in range(n): f = (i / (n - 1) - .5) if n > 1 else 0; spike(fx + f * .055, y - abs(f) * .06, base - f * 1.7 + R.uniform(-.12, .12), s_ * R.uniform(.20, .40) * (1.15 - abs(f)), R.uniform(-.09, .06), R.uniform(.1, .45), R.uniform(.12, .17))
go = bpy.data.objects.new("TitleGems", b.mesh(20)); T.collection.objects.link(go)
def L(kind, loc, e, col, size=.5, rot=None):
    l = bpy.data.lights.new("TL", kind); l.energy = e; l.color = col; ob_ = bpy.data.objects.new("TL", l); ob_.location = loc; T.collection.objects.link(ob_)
    if kind == 'AREA': l.size = size; ob_.rotation_euler = (-V(loc)).to_track_quat('-Z', 'Y').to_euler()
L('AREA', (-2.4, 2.4, 1.5), 210, (1, .78, .52), .5); L('AREA', (2.6, 1.2, 1.4), 60, (1, .20, .14), .6); L('AREA', (0, -.5, 5), 70, (1, .90, .78), 2.5)
cd = bpy.data.cameras.new("TC"); c = bpy.data.objects.new("TC", cd); T.collection.objects.link(c); cd.type = 'ORTHO'; cd.ortho_scale = W * 1.09; c.location = (0, 0, 6); T.camera = c
T.world = bpy.data.worlds.get("TitleWorld") or bpy.data.worlds.new("TitleWorld"); T.world.color = (.01, .01, .012)
r = T.render; r.engine = 'BLENDER_EEVEE'; r.film_transparent = True; r.resolution_x = 1320; r.resolution_y = 250; r.resolution_percentage = 100; r.image_settings.file_format = 'WEBP'; r.image_settings.color_mode = 'RGBA'; r.image_settings.quality = 90; r.filepath = ROOT + "/game/assets/title.webp"; T.eevee.taa_render_samples = 64; T.view_settings.view_transform = 'Standard'
bpy.ops.render.render(write_still=True, scene=T.name); w.scene = main
result = {"size": os.path.getsize(r.filepath), "W": W, "verts": len(m2.vertices)}
