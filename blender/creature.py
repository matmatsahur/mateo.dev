"""The Hollow (monster): skin-modifier body, sculpted head, armature with IK gaits. Plus the player's ape hands."""
exec(open(ROOT + "/blender/lib.py", encoding="utf-8").read(), globals())
import numpy as np
from mathutils.bvhtree import BVHTree
R.seed(5); C = coll("Creature", fresh=True); LIB = bpy.data.collections["Game Objects"]; pi = math.pi
for a in [a for a in bpy.data.actions if a.name.startswith("HG_")]: bpy.data.actions.remove(a)

def skin(name, nodes, edges, sub=2):
    """nodes: {key:(pos, radius)}"""
    ks = list(nodes); me = bpy.data.meshes.new(name); me.from_pydata([nodes[k][0] for k in ks], [(ks.index(a), ks.index(b)) for a, b in edges], [])
    o = bpy.data.objects.new(name, me); C.objects.link(o); sm = o.modifiers.new("s", 'SKIN'); sm.use_smooth_shade = True; sm.branch_smoothing = .6
    if not me.skin_vertices:
        vl = bpy.context.window_manager.windows[0].view_layer; vl.objects.active = o
    sv = me.skin_vertices[0].data
    for i, k in enumerate(ks): r = nodes[k][1]; sv[i].radius = (r, r) if not hasattr(r, "__len__") else r; sv[i].use_root = i == 0
    o.modifiers.new("u", 'SUBSURF').levels = sub
    bpy.context.view_layer.update(); m2 = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o); return m2

# ------------------------------------------------ body
S1 = lambda p, s: (p[0] * s, p[1], p[2])
N = {"pel": ((0, .62, 1.12), .17), "sp1": ((0, .36, 1.31), .125), "sp2": ((0, .08, 1.50), .19), "ch": ((0, -.20, 1.65), .275), "uc": ((0, -.42, 1.73), .235), "nk": ((0, -.66, 1.80), .12), "hb": ((0, -.86, 1.85), .115), "tail": ((0, .74, 1.06), .1)}
E = [("pel", "sp1"), ("sp1", "sp2"), ("sp2", "ch"), ("ch", "uc"), ("uc", "nk"), ("nk", "hb"), ("pel", "tail")]
AL = {"sh": ((.36, -.36, 1.72), .15), "ua": ((.55, -.36, 1.36), .088), "el": ((.70, -.30, .98), .072), "fa": ((.665, -.41, .64), .082), "wr": ((.58, -.56, .24), .05), "kn": ((.57, -.65, .11), (.09, .05)),
      "hp": ((.17, .62, 1.05), .13), "th": ((.28, .46, .85), .1), "ke": ((.34, .30, .62), .072), "sn": ((.33, .50, .38), .06), "an": ((.32, .66, .16), .048), "ft": ((.33, .47, .07), (.075, .04))}
for i, dx in enumerate((-.095, -.033, .033, .095)): AL["f%da" % i] = ((.57 + dx * 1.2, -.80, .105), .03); AL["f%db" % i] = ((.57 + dx * 1.5, -.92, .035), .019)
AL["ta"] = ((.45, -.63, .1), .027); AL["tb"] = ((.40, -.73, .04), .018)
for i, dx in enumerate((-.05, 0, .05)): AL["to%d" % i] = ((.335 + dx * 1.5, .29, .035), .024)
AE = [("sh", "ua"), ("ua", "el"), ("el", "fa"), ("fa", "wr"), ("wr", "kn"), ("wr", "ta"), ("ta", "tb"), ("hp", "th"), ("th", "ke"), ("ke", "sn"), ("sn", "an"), ("an", "ft")] + [("kn", "f%da" % i) for i in range(4)] + [("f%da" % i, "f%db" % i) for i in range(4)] + [("ft", "to%d" % i) for i in range(3)]
for s, t in ((1, "L"), (-1, "R")):
    for k, (p, r) in AL.items(): N[k + t] = (S1(p, s), r)
    E += [(a + t, b + t) for a, b in AE] + [("uc", "sh" + t), ("pel", "hp" + t)]
body = skin("HollowBody", N, E, 2)
for v in body.vertices:   # sinew + wasting
    p = v.co; k = noise.noise(p * 5.0) * .5 + (.5 - abs(noise.noise(V((p.x * 9, p.y * 9, p.z * 3))))) * .7; far = min(1, max(0, (p.z - .15) * 3)); v.co = p + v.normal * (k - .25) * .032 * (.25 + .75 * far)

parts = PB("HollowParts"); tag = []   # tag: (first vert, bone)
def T(b): tag.append((len(parts.v), b))
def grow(kind, *a, bone, **k): T(bone); getattr(parts, kind)(*a, **k)
# ribs and spine ridges
for i in range(6):
    t = i / 5; c = V((0, .16 - .52 * t, 1.46 + .24 * t)); rad = .215 + .085 * math.sin(t * 2.4 + .3)
    for s in (-1, 1):
        pts = [c + V((s * math.sin(a) * rad * 1.0, -.10 * a * .5, math.cos(a) * rad * 1.04)) for a in (.35, .8, 1.25, 1.7, 2.15, 2.5)]
        for p, q in zip(pts, pts[1:]): grow("rod", p, q, .017, 6, "Hide", .016, bone="chest" if t > .3 else "spine")
SP = [(0, .62, 1.30), (0, .48, 1.36), (0, .34, 1.45), (0, .20, 1.59), (0, .06, 1.71), (0, -.08, 1.84), (0, -.22, 1.94), (0, -.36, 1.97), (0, -.5, 1.95)]
for i, p in enumerate(SP): grow("ico", .04, 1, (.7, 1.0, 1.35), p, m="Hide", n=.3, nf=9, bone="pelvis" if i < 2 else "spine" if i < 4 else "chest")
# gem growths bursting from back and shoulders
for i in range(26):
    p = V(R.choice(SP[2:])) + V((R.uniform(-.2, .2), R.uniform(-.06, .06), -.03)); p.z -= abs(p.x) * .45; h = R.uniform(.10, .36) * (1.25 - abs(p.x) * 2.2)
    grow("crystal", h * R.uniform(.12, .18), h, p, (R.uniform(-.55, .25), p.x * 2.6 + R.uniform(-.25, .25), 0), "Crystal_Red", bone="chest" if p.y < .1 else "spine")
for s, b in ((1, "upperarm.L"), (-1, "upperarm.R")):
    for i in range(6): h = R.uniform(.08, .2); grow("crystal", h * .16, h, (s * R.uniform(.36, .5), R.uniform(-.46, -.27), R.uniform(1.68, 1.8)), (R.uniform(-.4, .4), s * R.uniform(.3, 1.1), 0), "Crystal_Red", bone=b)
# ------------------------------------------------ head (faces -Y)
def blob(c, sc, m, bone, fn, sub=3):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    for v in bm.verts: v.co = fn(v.co.normalized()); 
    bm.normal_update(); bm.verts.index_update(); T(bone); parts.add(bm, m, xf(c, (0, 0, 0), sc))
def upper(n):
    x, y, z = n; f = max(0, -y)            # f = 1 at the muzzle
    x *= (1 - .46 * f) * (1 - .16 * max(0, y)); z = z * (1 - .30 * f) if z > 0 else z * (.42 + .1 * f)
    z += .20 * math.exp(-((y + .28) / .16) ** 2) * (n.z > .1) * max(0, 1 - abs(n.x) * .8)    # brow
    for s in (-1, 1):                         # sunken sockets
        d = (V((n.x, n.y, n.z)) - V((s * .47, -.78, .36)).normalized()).length; k = math.exp(-(d / .30) ** 2) * .40; x *= 1 - k; y *= 1 - k * .8; z *= 1 - k * .2
        d = (V((n.x, n.y, n.z)) - V((s * .80, -.35, .0)).normalized()).length; x *= 1 - .2 * math.exp(-(d / .3) ** 2)     # hollow cheeks
    z += .16 * max(0, .5 - abs(n.x)) * (n.z > .3) * (1 if n.y > -.2 else 0)  # sagittal crest
    q = V((x, y, z)); return q * (1 + .06 * noise.fractal(n * 3.1, 1, 2, 3) + .03 * (.5 - abs(noise.noise(V((n.x * 9, n.y * 4, n.z * 9))))))
blob((0, -1.08, 1.90), (.165, .285, .165), "Hide", "head", upper, 5)
blob((0, -1.05, 1.80), (.105, .22, .06), "Mouth", "head", lambda n: n, 2)
def jawf(n): x, y, z = n; f = max(0, -y); return V((x * (1 - .34 * f), y, z * (.9 if z < 0 else .25) + .18 * f)) * (1 + .05 * noise.noise(n * 4))
blob((0, -1.05, 1.735), (.13, .27, .062), "Hide", "jaw", jawf, 3); blob((0, -1.05, 1.758), (.095, .215, .02), "Mouth", "jaw", lambda n: n, 2)
blob((0, -1.10, 1.785), (.045, .15, .018), "Mouth", "jaw", lambda n: V((n.x, n.y, n.z + .5 * n.y * n.y)), 2)
for up in (True, False):
    for i in range(15):
        a = (i - 7) / 7 * 1.32; x = math.sin(a) * (.086 if up else .082); y = -1.06 - math.cos(a) * (.255 if up else .245); L = R.uniform(.035, .06) * (1.75 if abs(i - 7) in (3, 4) else 1)
        z = 1.853 if up else 1.752; grow("cyl", .0125 if L < .07 else .017, .001, L, 6, (x, y, z - L / 2 if up else z + L / 2), ((pi if up else 0) + R.uniform(-.12, .12) + (.2 if up else -.12), R.uniform(-.14, .14), 0), "Teeth", bone="head" if up else "jaw")
for s in (-1, 1):   # gems where the eyes should be
    for i in range(7):
        h = R.uniform(.035, .07) * (1.3 if i == 0 else .8); o = V((R.uniform(-.026, .026), R.uniform(-.01, .02), R.uniform(-.022, .022))) * (i > 0)
        grow("crystal", h * .24, h, V((s * .062, -1.222, 1.945)) + o, (pi / 2 + R.uniform(-.45, .3), 0, s * (.25 + R.uniform(-.4, .4))), "EyeGem", bone="head")
for i in range(9): h = R.uniform(.05, .15); grow("crystal", h * .17, h, (R.uniform(-.07, .07), R.uniform(-1.08, -.9), 2.05), (R.uniform(-.5, .1), R.uniform(-.5, .5), 0), "Crystal_Red", bone="head")
# claws
for s, t in ((1, "L"), (-1, "R")):
    for i in range(4): a = V(N["f%da" % i + t][0]); b = V(N["f%db" % i + t][0]); d = (b - a).normalized(); grow("rod", b - d * .01, b + d * .075 + V((0, 0, .012)), .016, 6, "Teeth", .002, bone="fingers." + t)
    for i in range(3): b = V(N["to%d" % i + t][0]); grow("rod", b, b + V((0, -.05, -.015)), .013, 6, "Teeth", .002, bone="foot." + t)
pm = parts.mesh(35)

# ------------------------------------------------ armature
B = {"root": ((0, .1, 0), (0, -.2, 0), None), "pelvis": ((0, .72, 1.10), (0, .36, 1.31), "root"), "spine": ((0, .36, 1.31), (0, .0, 1.56), "pelvis"), "chest": ((0, 0, 1.56), (0, -.46, 1.74), "spine"), "neck": ((0, -.46, 1.74), (0, -.84, 1.85), "chest"), "head": ((0, -.84, 1.85), (0, -1.36, 1.88), "neck"), "jaw": ((0, -.88, 1.78), (0, -1.3, 1.72), "head")}
for s, t in ((1, ".L"), (-1, ".R")):
    g = lambda k: S1(AL[k][0], s)
    B.update({"upperarm" + t: (g("sh"), g("el"), "chest"), "forearm" + t: (g("el"), g("wr"), "upperarm" + t), "hand" + t: (g("wr"), S1((.57, -.70, .1), s), "forearm" + t), "fingers" + t: (S1((.57, -.70, .1), s), S1((.57, -.95, .03), s), "hand" + t),
              "thigh" + t: (g("hp"), g("ke"), "pelvis"), "shin" + t: (g("ke"), g("an"), "thigh" + t), "foot" + t: (g("an"), S1((.335, .3, .035), s), "shin" + t),
              "ikh" + t: (g("wr"), S1((.57, -.70, .1), s), "root"), "ikf" + t: (g("an"), S1((.335, .3, .035), s), "root"), "ph" + t: (S1((1.5, .35, 1.15), s), S1((1.5, .45, 1.15), s), "chest"), "pf" + t: (S1((.7, -.9, .75), s), S1((.7, -1.0, .75), s), "pelvis")})
ad = bpy.data.armatures.new("HollowRig"); rig = bpy.data.objects.new("Hollow", ad); C.objects.link(rig); vl = bpy.context.window_manager.windows[0].view_layer
for o in scene().objects: o.select_set(False)
vl.objects.active = rig; rig.select_set(True); bpy.ops.object.mode_set(mode='EDIT')
for n, (h, t, p) in B.items(): b = ad.edit_bones.new(n); b.head = h; b.tail = t; b.use_deform = n[:2] not in ("ik", "ph", "pf") and n != "root"
for n, (h, t, p) in B.items():
    if p: ad.edit_bones[n].parent = ad.edit_bones[p]
    if n[:3] == "ikh": ad.edit_bones[n].roll = ad.edit_bones["hand" + n[3:]].roll
    if n[:3] == "ikf": ad.edit_bones[n].roll = ad.edit_bones["foot" + n[3:]].roll
bpy.ops.object.mode_set(mode='OBJECT'); pb = rig.pose.bones
def signed(a, b, n): c = a.angle(b); return -c if a.cross(b).angle(n) < 1 else c
def pole(base, ik, pt):
    pv = pt - base.head; ax = ik.tail - base.head; ax = ax.cross(pv).cross(ax); return signed(base.x_axis, ax, base.tail - base.head)
for t in (".L", ".R"):
    for up, lo, ik, po, en in (("upperarm", "forearm", "ikh", "ph", "hand"), ("thigh", "shin", "ikf", "pf", "foot")):
        c = pb[lo + t].constraints.new('IK'); c.target = rig; c.subtarget = ik + t; c.pole_target = rig; c.pole_subtarget = po + t; c.chain_count = 2
        c.pole_angle = pole(ad.bones[up + t] if False else pb[up + t], pb[lo + t], pb[po + t].head)
        c = pb[en + t].constraints.new('COPY_ROTATION'); c.target = rig; c.subtarget = ik + t

# ------------------------------------------------ merge meshes + weights
RAD = {"pelvis": .2, "spine": .2, "chest": .32, "neck": .13, "head": .2, "jaw": .03, "upperarm": .11, "forearm": .09, "hand": .07, "fingers": .05, "thigh": .13, "shin": .08, "foot": .07}
nb = len(body.vertices); allm = ["Hide"] + [m for m in parts.mats if m != "Hide"]; me = bpy.data.meshes.new("HollowMesh")
fs = [list(p.vertices) for p in body.polygons]; mi = [0] * len(fs)
for p in pm.polygons: fs.append([i + nb for i in p.vertices]); mi.append(allm.index(parts.mats[p.material_index]))
me.from_pydata([v.co[:] for v in body.vertices] + [v.co[:] for v in pm.vertices], [], fs)
for m in allm: me.materials.append(mat(m))
me.polygons.foreach_set("material_index", mi); me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(42)); me.update(); bpy.data.meshes.remove(body)
ob = bpy.data.objects.new("HollowMesh", me); C.objects.link(ob); ob.parent = rig
defb = [n for n in B if ad.bones[n].use_deform]; vg = {n: ob.vertex_groups.new(name=n) for n in defb}
A = np.array([B[n][0] for n in defb]); Z = np.array([B[n][1] for n in defb]); rr = np.array([RAD[n.split(".")[0]] for n in defb]); P = np.array([v.co[:] for v in me.vertices])
AB = Z - A; tt = np.clip(np.einsum('vbi,bi->vb', P[:, None] - A[None], AB) / np.sum(AB * AB, 1), 0, 1); dist = np.linalg.norm(P[:, None] - (A[None] + tt[..., None] * AB[None]), axis=2) / rr
W = 1 / (dist + .05) ** 5
side = np.array([1 if n.endswith(".L") else -1 if n.endswith(".R") else 0 for n in defb]); W *= ~((side[None] * P[:, :1]) < -.02)
W[:, defb.index("jaw")] = 0
for i, n in enumerate(defb):    # keep trunk skin off the limbs
    if n[:8] in ("upperarm",): W[:, i] *= np.clip((np.abs(P[:, 0]) - .2) / .16, 0, 1)
idx = np.argsort(-W, axis=1)[:, :4]; starts = [t[0] for t in tag] + [len(parts.v)]; rigid = {}
for (s0, b), s1 in zip(tag, starts[1:]):
    for k in range(s0, s1): rigid[k + nb] = b
for v in range(len(P)):
    if v in rigid: vg[rigid[v]].add([v], 1, 'REPLACE'); continue
    w = W[v, idx[v]]; w = w / w.sum()
    for j, x in zip(idx[v], w):
        if x > .02: vg[defb[j]].add([v], float(x), 'REPLACE')
ob.modifiers.new("Armature", 'ARMATURE').object = rig
# colour: rgb tint + ao
bvh = BVHTree.FromPolygons([v.co for v in me.vertices], [p.vertices[:] for p in me.polygons]); at = me.color_attributes.new("Tint", 'FLOAT_COLOR', 'POINT'); rs = [V((math.cos(i * 2.4) * math.sqrt(i / 20), math.sin(i * 2.4) * math.sqrt(i / 20), math.sqrt(1 - i / 20))) for i in range(20)]
for v in me.vertices:
    q = v.normal.to_track_quat('Z', 'Y'); s = 0
    for r in rs:
        h = bvh.ray_cast(v.co + v.normal * .012, q @ r, .35)
        if h[0]: s += 1 - h[3] / .35
    ao = max(0, 1 - s / 20) ** 1.6; p = v.co; mouth = math.exp(-((p - V((0, -1.28, 1.80))).length / .15) ** 2); hands = max(0, min(1, (.55 - p.z) / .5)) * (p.y < 0); m = .75 + .5 * noise.noise(p * 3.3)
    c = V((.20, .165, .155)) * m; c = c.lerp(V((.16, .012, .01)), min(1, mouth * 1.2 + hands * .55 * (noise.noise(p * 7) > -.1))); at.data[v.index].color = (max(0, c.x), max(0, c.y), max(0, c.z), ao)

# ------------------------------------------------ animation
FPS = 30; scene().render.fps = FPS
for b in pb: b.rotation_mode = 'XYZ'
rig.animation_data_create(); info = {}
rest = {n: ad.bones[n].matrix_local.to_3x3() for n in B}
def setw(n, off): pb[n].location = rest[n].inverted() @ V(off)          # offset given in rig space
def setr(n, ax): pb[n].rotation_euler = (rest[n].inverted() @ Matrix.Rotation(V(ax).length, 3, V(ax).normalized() if V(ax).length > 1e-6 else V((1, 0, 0))) @ rest[n]).to_euler('XYZ')
KEYED = [n for n in B if n not in ("ph.L", "ph.R", "pf.L", "pf.R")]
def action(name, frames, fn, loop=True, step=2):
    act = bpy.data.actions.new("HG_" + name); rig.animation_data.action = act
    fr = list(range(0, frames + 1, step)); 
    if fr[-1] != frames: fr.append(frames)
    for f in fr:
        for n in KEYED: pb[n].location = (0, 0, 0); pb[n].rotation_euler = (0, 0, 0)
        fn((f / frames) % 1.0 if loop else f / frames)
        for n in KEYED: pb[n].keyframe_insert('rotation_euler', frame=f); (n in ("root", "pelvis") or n[:2] == "ik") and pb[n].keyframe_insert('location', frame=f)
    rig.animation_data.action = None; tr = rig.animation_data.nla_tracks.new(); tr.name = name; tr.strips.new(name, 0, act); tr.mute = True; info[name] = frames / FPS
sin, cos, tau = math.sin, math.cos, math.tau; X = V((1, 0, 0)); Y = V((0, 1, 0)); Zv = V((0, 0, 1))
def leg(ph, S, f, lift):    # returns y offset, z offset, swing amount
    ph %= 1
    if ph < f: return -S / 2 + S * ph / f, 0, 0
    u = (ph - f) / (1 - f); e = u * u * (3 - 2 * u); return S / 2 - S * e, lift * sin(pi * u), sin(pi * u)
def gait(t, S, f, lift, ofs, low):
    for n, o in ofs.items():
        y, z, sw = leg(t + o, S, f, lift); hand = n[2] == "h"; setw(n, (0, y + (-.10 if hand else .02), z)); setr(n, X * ((.9 if hand else -.6) * sw))
        if hand: setr("fingers" + n[3:], X * (.7 * sw))
def walk(t):
    gait(t, .78, .62, .16, {"ikh.L": 0, "ikf.R": .08, "ikh.R": .5, "ikf.L": .58}, .1); a = t * tau
    setw("pelvis", (.03 * sin(a), 0, -.10 + .025 * cos(2 * a))); setr("pelvis", Zv * .07 * sin(a) + Y * .05 * cos(a)); setr("spine", Zv * -.06 * sin(a)); setr("chest", Zv * -.10 * sin(a) + Y * .08 * sin(a) + X * .04)
    setr("neck", X * (.10 + .05 * cos(2 * a)) + Zv * .12 * sin(a + .6)); setr("head", X * (-.12 + .05 * cos(2 * a + 1)) + Y * .16 * sin(a) + Zv * .10 * sin(a + 1)); setr("jaw", X * (.16 + .05 * sin(2 * a)))
def run(t):
    gait(t, 1.45, .36, .34, {"ikh.L": 0, "ikh.R": .13, "ikf.L": .50, "ikf.R": .60}, .2); a = t * tau
    setw("pelvis", (0, 0, -.22 + .09 * sin(a + 2.4))); setr("pelvis", X * .20 * sin(a + .4)); setr("spine", X * -.16 * sin(a + .4)); setr("chest", X * (-.12 * sin(a + .2) + .05) + Y * .07 * sin(a))
    setr("neck", X * (-.05 + .10 * sin(a + 1))); setr("head", X * (-.10 - .10 * sin(a + 1)) + Y * .1 * sin(a)); setr("jaw", X * (.42 + .16 * sin(a)))
def idle(t):
    a = t * tau; tw = math.exp(-((t - .62) / .02) ** 2) - math.exp(-((t - .68) / .025) ** 2)
    setw("pelvis", (0, 0, -.07 + .012 * sin(2 * a))); setr("chest", X * .03 * sin(2 * a)); setr("spine", X * -.02 * sin(2 * a)); setr("neck", X * .16 + Zv * .28 * sin(a)); setr("head", Y * (.22 * sin(a + 1) + .35 * tw) + X * (.05 * sin(4 * a)) + Zv * .12 * sin(a + .4)); setr("jaw", X * (.12 + .07 * sin(2 * a)))
def listen(t):
    sm = lambda a, b: max(0, min(1, (t - a) / (b - a))) ** 2 * (3 - 2 * max(0, min(1, (t - a) / (b - a)))); k = sm(0, .06) - sm(.92, 1); l = k * (1 - 2 * sm(.42, .47))
    setw("pelvis", (0, 0, -.07 - .06 * k)); setr("neck", X * -.18 * k + Zv * .55 * l); setr("head", Y * .62 * l + Zv * .2 * l + X * .02 * sin(t * 60) * k); setr("jaw", X * .05); setr("chest", Zv * .14 * l + X * .015 * sin(t * tau * 2))
def scare(t):
    sm = lambda a, b: max(0, min(1, (t - a) / (b - a))); r = sm(0, .16) ** .6; sh = r * .035
    setw("pelvis", (0, .05 * r, -.10 * r)); setr("pelvis", X * -.42 * r); setr("spine", X * -.18 * r); setr("chest", X * (-.05 * r)); setr("neck", X * (.30 * r) + Zv * sh * sin(t * 97) * 2); setr("head", X * (.20 * r) + Y * (.12 * sin(t * 33) * r + sh * sin(t * 140)) + Zv * sh * 2 * sin(t * 120)); setr("jaw", X * (1.02 * r + .05 * sin(t * 150) * r))
    for s, n in ((1, ".L"), (-1, ".R")): setw("ikh" + n, (s * .06 * r, -.72 * r, 1.45 * r + .03 * sin(t * 80 + s))); setr("ikh" + n, X * (-1.15 * r)); setr("fingers" + n, X * (.5 * r + .1 * sin(t * 90)))
action("Idle", 120, idle); action("Walk", 34, walk, step=1); action("Run", 18, run, step=1); action("Listen", 96, listen, loop=False, step=1); action("Scare", 45, scare, loop=False, step=1)
for n in B: pb[n].location = (0, 0, 0); pb[n].rotation_euler = (0, 0, 0)

# ------------------------------------------------ player hands: fingers +Y, palm -Z, thumb towards -X (right hand)
def hand(name, fist):
    n = {"w": ((0, -.035, 0), (.036, .028)), "p": ((0, .035, .002), (.052, .026)), "k": ((0, .078, .004), (.054, .021)), "fa": ((0, -.12, .004), (.036, .033))}; e = [("fa", "w"), ("w", "p"), ("p", "k")]
    for i, (dx, L) in enumerate(((-.040, .88), (-.0135, 1), (.0135, .97), (.040, .80))):
        a = ((dx * 1.08, .102, .003), .0145)
        if fist: b = ((dx * 1.02, .118, -.030), .0145); c = ((dx * .98, .082, -.050), .013)
        else: b = ((dx * 1.35, .102 + .050 * L, -.001), .0135); c = ((dx * 1.52, .102 + .094 * L, -.012), .0115)
        n["a%d" % i], n["b%d" % i], n["c%d" % i] = a, b, c; e += [("k", "a%d" % i), ("a%d" % i, "b%d" % i), ("b%d" % i, "c%d" % i)]
    if fist: n["t1"] = ((-.062, .040, -.020), .0155); n["t2"] = ((-.045, .078, -.050), .0135)
    else: n["t1"] = ((-.070, .035, -.012), .0155); n["t2"] = ((-.097, .072, -.020), .0130)
    e += [("p", "t1"), ("t1", "t2")]; m = skin(name + "_s", n, e, 2); me = bpy.data.meshes.get(name); me and bpy.data.meshes.remove(me); m.name = name
    for v in m.vertices: v.co += v.normal * noise.noise(v.co * 60) * .0022
    b = PB(name + "_f"); vs = [v for v in m.vertices if v.co.y < .085 and v.normal.z > -.35]
    for v in R.sample(vs, min(130, len(vs))): d = (v.normal * .5 + V((R.uniform(-.2, .2), -.9 if v.co.y < .0 else -.4, 0))).normalized(); L = R.uniform(.012, .03); b.rod(v.co - v.normal * .003, v.co + d * L, .0034, 3, "Fur", .0002)
    return finish(name, m, b, lambda p, no: 1 if (no.z < -.25 and p.y > -.05) or p.y > .135 else 0)
def finish(name, m, b, pal):
    fm = b.mesh(80); nb = len(m.vertices); me = bpy.data.meshes.new(name); me.from_pydata([v.co[:] for v in m.vertices] + [v.co[:] for v in fm.vertices], [], [list(p.vertices) for p in m.polygons] + [[i + nb for i in p.vertices] for p in fm.polygons])
    me.materials.append(mat("Fur")); me.materials.append(mat("Palm")); me.polygons.foreach_set("material_index", [pal(p.center, p.normal) for p in m.polygons] + [0] * len(fm.polygons)); me.shade_smooth(); me.update()
    at = me.color_attributes.new("Tint", 'FLOAT_COLOR', 'POINT')
    for v in me.vertices: k = .8 + .45 * noise.noise(v.co * 45); at.data[v.index].color = (.062 * k, .050 * k, .046 * k, 1)
    old = bpy.data.objects.get(name); old and bpy.data.objects.remove(old); return put(me, LIB, (8 + len(LIB.objects) * .3, -9, 0), name=name)
hand("Hand_Open", False); hand("Hand_Fist", True)
def seg(name, r0, r1):   # unit-length arm segment along -Y
    m = skin(name + "_s", {"a": ((0, 0, 0), r0), "b": ((0, -.33, 0), (r0 + r1) * .56), "c": ((0, -.7, 0), (r0 + r1) * .5), "d": ((0, -1, 0), r1)}, [("a", "b"), ("b", "c"), ("c", "d")], 2); b = PB(name + "_f")
    for v in R.sample(list(m.vertices), min(110, len(m.vertices))): d = (v.normal * .3 + V((R.uniform(-.1, .1), -1.6, R.uniform(-.1, .1)))) * R.uniform(.03, .06); b.rod(v.co - v.normal * .002, v.co + d + v.normal * .01, .006, 3, "Fur", .0004)
    return finish(name, m, b, lambda p, no: 0)
seg("Arm_Upper", .055, .046); seg("Arm_Fore", .046, .035)
result = {"verts": len(me.vertices), "tris": sum(len(p.vertices) - 2 for p in me.polygons), "anims": info, "lib": {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in LIB.objects}}
