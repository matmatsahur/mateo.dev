"""Bakes ambient occlusion + lantern light into vertex colours, merges by material/area, exports mine.glb"""
exec(open(ROOT + "/blender/lib.py", encoding="utf-8").read(), globals())
import numpy as np, json, time
from mathutils.bvhtree import BVHTree
T0 = time.time(); MK = json.load(open(ROOT + "/blender/markers.json"))
objs = [bpy.data.objects["CaveShell"]] + list(bpy.data.collections["Dressing"].objects)
bpy.context.view_layer.update()
pos, vn, tv, tn, tuv, tm, tc, tl = [], [], [], [], [], [], [], []; base = 0; mats = []
cache = {}
for o in objs:
    me = o.data
    if me.name not in cache:
        me.calc_loop_triangles(); nv, nl, nt = len(me.vertices), len(me.loops), len(me.loop_triangles)
        a = np.empty(nv * 3, np.float32); me.vertices.foreach_get("co", a); n = np.empty(nv * 3, np.float32); me.vertices.foreach_get("normal", n)
        cn = np.empty(nl * 3, np.float32); me.corner_normals.foreach_get("vector", cn)
        uv = np.zeros(nl * 2, np.float32); 
        if me.uv_layers: me.uv_layers[0].uv.foreach_get("vector", uv)
        li = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get("loops", li); vi = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get("vertices", vi); mi = np.empty(nt, np.int32); me.loop_triangles.foreach_get("material_index", mi)
        cache[me.name] = (a.reshape(-1, 3), n.reshape(-1, 3), cn.reshape(-1, 3)[li].reshape(-1, 3, 3), uv.reshape(-1, 2)[li].reshape(-1, 3, 2), vi.reshape(-1, 3), mi)
    a, n, cn, uv, vi, mi = cache[me.name]; M = np.array(o.matrix_world, np.float32); A = M[:3, :3]; N = np.linalg.inv(A).T
    nz = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
    pos.append(a @ A.T + M[:3, 3]); vn.append(nz(n @ N.T)); tv.append(vi + base); tn.append(nz(cn @ N.T)); tuv.append(uv); base += len(a)
    lut = []
    for m in me.materials:
        if m.name not in mats: mats.append(m.name)
        lut.append(mats.index(m.name))
    tm.append(np.array(lut)[mi]); tc.append(np.full(len(vi), bool(o.get("col", True)))); tl.append(np.full(len(vi), me.name.startswith("Lantern")))
pos, vn, tv, tn, tuv, tm, tc, tl = [np.concatenate(x) for x in (pos, vn, tv, tn, tuv, tm, tc, tl)]
occ = tv[~tl]; bvh = BVHTree.FromPolygons([V(p) for p in pos.tolist()], occ.tolist(), all_triangles=True)
# --- ambient occlusion
rr = np.random.default_rng(1); K = 14; i = np.arange(K) + .5; ph = i * 2.399963; z = np.sqrt(1 - i / K); ra = np.sqrt(i / K)
hemi = np.stack([np.cos(ph) * ra, np.sin(ph) * ra, z], -1); ao = np.ones(len(pos), np.float32); used = np.unique(tv); cast = bvh.ray_cast; MAXD = 1.7
up = np.where(np.abs(vn[:, 2:3]) < .9, np.array([[0, 0, 1.]]), np.array([[1., 0, 0]])); t1 = np.cross(up, vn); t1 /= np.maximum(np.linalg.norm(t1, axis=1, keepdims=True), 1e-9); t2 = np.cross(vn, t1)
org = pos + vn * .025
for vi_ in used:
    dirs = (t1[vi_] * hemi[:, :1] + t2[vi_] * hemi[:, 1:2] + vn[vi_] * hemi[:, 2:3]).tolist(); o_ = V(org[vi_].tolist()); s = 0.
    for d in dirs:
        h = cast(o_, V(d), MAXD)
        if h[0] is not None: s += 1 - h[3] / MAXD
    ao[vi_] = 1 - s / K
ao = np.clip(ao, 0, 1) ** 1.35; Tao = time.time() - T0
# --- baked lights
lights = [((x, y, z), (1.0, .50, .17), 3.4 * e, 11.) for x, y, z, e in MK["lanterns"]] + [((x, y, z + .25), (.08, .62, 1.) if c == "cyan" else (1., .035, .03), 1.5 * e, 6.5) for x, y, z, c, e in MK["glows"]]
light = np.zeros((len(tv), 3, 3), np.float32); cpos = pos[tv]
for lp, col, e, rng_ in lights:
    lp_ = np.array(lp, np.float32); d = np.linalg.norm(pos - lp_, axis=1); idx = used[d[used] < rng_]; vis = np.zeros(len(pos), np.float32)
    for k in idx:
        o_ = V(org[k].tolist()); v = V(lp) - o_; L = v.length
        if L < .22: vis[k] = 1; continue
        if cast(o_, v / L, L - .15)[0] is None: vis[k] = 1
    v = lp_ - cpos; L = np.linalg.norm(v, axis=2); ndl = np.sum(v * tn, axis=2) / np.maximum(L, 1e-4); win = np.clip(1 - (L / rng_) ** 2, 0, 1) ** 2
    light += (vis[tv] * np.clip(ndl * .8 + .2, 0, 1) * win * e / (1 + L * L * .55))[..., None] * np.array(col)
col4 = np.concatenate([np.clip(np.sqrt(np.clip(light, 0, None) / 4.0), 0, 1), ao[tv][..., None]], -1)   # sqrt-encoded, /4
# --- merge
X = coll("Export Mine", fresh=True); X.hide_viewport = False; ctr = cpos.mean(1); cell = np.clip(((ctr[:, 0] + 34) // 17), 0, 3) * 10 + np.clip((ctr[:, 1] + 8) // 21, 0, 2); names = []
glow = [k for k, m in enumerate(mats) if m in ("Lamp", "Crystal_Cyan", "Crystal_Red")]
for m in range(len(mats)):
    for c in (True, False):
        for ce in np.unique(cell):
            s = (tm == m) & (tc == c) & (cell == ce); nt = int(s.sum())
            if not nt: continue
            u, inv = np.unique(tv[s], return_inverse=True); inv = inv.reshape(-1); nm = "%s|%s|%d" % (mats[m], "col" if c else "vis", ce)
            old = bpy.data.meshes.get(nm); 
            if old: bpy.data.meshes.remove(old)
            me = bpy.data.meshes.new(nm); me.vertices.add(len(u)); me.vertices.foreach_set("co", pos[u].ravel()); me.loops.add(nt * 3); me.loops.foreach_set("vertex_index", inv.astype(np.int32)); me.polygons.add(nt); me.polygons.foreach_set("loop_start", np.arange(nt, dtype=np.int32) * 3)
            me.update(calc_edges=True)
            if mats[m] != "Cave": me.uv_layers.new(name="UVMap").uv.foreach_set("vector", tuv[s].astype(np.float32).ravel())
            at = me.color_attributes.new("Bake", 'FLOAT_COLOR', 'CORNER'); at.data.foreach_set("color", col4[s].astype(np.float32).ravel()); me.color_attributes.active_color = at; me.color_attributes.render_color_index = 0
            me.polygons.foreach_set("use_smooth", np.ones(nt, bool)); me.normals_split_custom_set(tn[s].reshape(-1, 3).tolist()); me.materials.append(mat(mats[m]))
            o = bpy.data.objects.new(nm, me); X.objects.link(o); names.append(nm)
Tm = time.time() - T0
vl = bpy.context.window_manager.windows[0].view_layer; vl.update()
for o in scene().objects: o.select_set(False)
for o in X.objects: o.select_set(True)
out = ROOT + "/game/assets/mine.glb"
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, use_active_scene=True, export_materials='PLACEHOLDER', export_animations=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True, export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6, export_draco_position_quantization=14, export_draco_normal_quantization=9, export_draco_texcoord_quantization=11, export_draco_color_quantization=8)
X.hide_viewport = True
t = lambda p: [round(p[0], 3), round(p[2], 3), round(-p[1], 3)]   # Blender -> three.js axes
exec(open(ROOT + "/blender/layout.py").read(), globals())
json.dump({"lanterns": [t(l) + [l[3]] for l in MK["lanterns"]], "glows": [t(l) + [l[3], round(l[4], 2)] for l in MK["glows"]], "gems": [{"id": g_[0], "pos": t(g_[1:])} for g_ in MK["gems"]], "rocks": [t(r) for r in MK["rocks"]], "sockets": [t(s) for s in MK["sockets"]],
  "rooms": {k: {"pos": t((r[0], r[1], 0)), "r": min(r[2], r[3]), "h": r[4]} for k, r in ROOMS.items()}, "lift": t((0, -2.7, .1)), "gate": t((0, -1.6, .12)), "spawn": t((.3, 2.6, 1.0))}, open(ROOT + "/game/assets/mine.json", "w"))
result = {"tris": len(tv), "meshes": len(names), "t_ao": Tao, "t_merge": Tm, "t": time.time() - T0, "size": os.path.getsize(out), "lightmax": float(light.max()), "light99": float(np.quantile(light, .99))}
