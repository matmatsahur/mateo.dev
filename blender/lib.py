"""Small modelling toolkit shared by the Hidden Gem build scripts."""
import bpy, bmesh, math, random, os
from mathutils import Vector, Matrix, Euler, Quaternion, noise
R = random.Random(11)
V = Vector

def scene():
    s = bpy.data.scenes.get("HiddenGem") or bpy.data.scenes.new("HiddenGem")
    bpy.context.window_manager.windows[0].scene = s
    return s

def coll(name, fresh=False):
    s = scene(); c = bpy.data.collections.get(name)
    if c and fresh:
        for o in list(c.objects): bpy.data.objects.remove(o, do_unlink=True)
    if not c: c = bpy.data.collections.new(name)
    if c.name not in s.collection.children: s.collection.children.link(c)
    return c

def tex(name):
    p = os.path.join(ROOT, "game", "assets", "tex", name + ".jpg")
    return bpy.data.images.get(name) or bpy.data.images.load(p)

MATS = {
 "Cave":   dict(tex="rock", rough=.92, box=.28),
 "Wood":   dict(tex="wood", rough=.85),
 "Metal":  dict(tex="metal", rough=.55, metal=.6),
 "Bone":   dict(col=(.55, .48, .36), rough=.6),
 "Cloth":  dict(col=(.16, .13, .10), rough=1),
 "Paint":  dict(col=(.62, .56, .44), rough=.9),
 "Blood":  dict(col=(.16, .012, .008), rough=.35),
 "Lamp":   dict(col=(1, .55, .2), emit=8),
 "Crystal_Cyan": dict(col=(.05, .55, .7), rough=.15, emit=1.2),
 "Crystal_Red":  dict(col=(.75, .02, .04), rough=.15, emit=1.6),
 "Hide":   dict(col=(.17, .135, .125), rough=.55, bump="hide_h", tint=True),
 "Teeth":  dict(col=(.6, .52, .38), rough=.35),
 "Mouth":  dict(col=(.18, .015, .02), rough=.3),
 "EyeGem": dict(col=(1, .05, .06), rough=.1, emit=6),
 "Fur":    dict(col=(.045, .038, .036), rough=.9, tint=True),
 "Palm":   dict(col=(.11, .085, .08), rough=.7),
 "Gem":    dict(col=(.8, .9, 1), rough=.05, emit=1),
}
def mat(name):
    m = bpy.data.materials.get(name)
    if m: return m
    d = MATS[name]; m = bpy.data.materials.new(name)
    if m.node_tree is None: m.use_nodes = True
    nt = m.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs["Roughness"].default_value = d.get("rough", .8); b.inputs["Metallic"].default_value = d.get("metal", 0)
    if "tex" in d:
        c = nt.nodes.new("ShaderNodeTexImage"); c.image = tex(d["tex"] + "_c")
        n = nt.nodes.new("ShaderNodeTexImage"); n.image = tex(d["tex"] + "_n"); n.image.colorspace_settings.name = "Non-Color"
        if "box" in d:
            co = nt.nodes.new("ShaderNodeTexCoord"); mp = nt.nodes.new("ShaderNodeMapping")
            mp.inputs["Scale"].default_value = (d["box"],) * 3; nt.links.new(co.outputs["Object"], mp.inputs[0])
            for x in (c, n): x.projection = 'BOX'; x.projection_blend = .3; nt.links.new(mp.outputs[0], x.inputs[0])
        nm = nt.nodes.new("ShaderNodeNormalMap"); nt.links.new(n.outputs[0], nm.inputs["Color"])
        nt.links.new(c.outputs[0], b.inputs["Base Color"])
        if "box" not in d: nt.links.new(nm.outputs[0], b.inputs["Normal"])
    else:
        b.inputs["Base Color"].default_value = (*d["col"], 1); m.diffuse_color = (*d["col"], 1)
    if d.get("tint"):
        at = nt.nodes.new("ShaderNodeVertexColor"); at.layer_name = "Tint"; nt.links.new(at.outputs[0], b.inputs["Base Color"])
    if "bump" in d:
        co = nt.nodes.new("ShaderNodeTexCoord"); mp = nt.nodes.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (1.6,) * 3; nt.links.new(co.outputs["Object"], mp.inputs[0])
        x = nt.nodes.new("ShaderNodeTexImage"); x.image = tex(d["bump"]); x.projection = 'BOX'; x.projection_blend = .3; nt.links.new(mp.outputs[0], x.inputs[0])
        bp = nt.nodes.new("ShaderNodeBump"); bp.inputs["Distance"].default_value = .02; nt.links.new(x.outputs[0], bp.inputs["Height"]); nt.links.new(bp.outputs[0], b.inputs["Normal"])
    if "emit" in d:
        b.inputs["Emission Color"].default_value = (*d["col"], 1); b.inputs["Emission Strength"].default_value = d["emit"]
    return m

def xf(loc=(0, 0, 0), rot=(0, 0, 0), sc=(1, 1, 1)):
    return Matrix.LocRotScale(V(loc), Euler(rot), V(sc))

def aim(a, b):
    """matrix with +Z running from a to b, origin at a"""
    d = V(b) - V(a); q = d.to_track_quat('Z', 'Y'); return Matrix.Translation(V(a)) @ q.to_matrix().to_4x4()

class PB:
    """Prop builder: collects primitives into one UV-mapped, multi-material mesh."""
    def __init__(s, name): s.name = name; s.v = []; s.f = []; s.uv = []; s.m = []; s.mats = []
    def add(s, bm, material, M=Matrix(), uvs=1.0):
        bm.verts.ensure_lookup_table(); co = [v.co.copy() for v in bm.verts]
        ext = [max(c[i] for c in co) - min(c[i] for c in co) for i in range(3)]; g = ext.index(max(ext))
        ou, ov = R.random(), R.random(); base = len(s.v); flip = M.determinant() < 0
        if material not in s.mats: s.mats.append(material)
        mi = s.mats.index(material)
        for c in co: s.v.append(M @ c)
        for f in bm.faces:
            n = f.normal; d = max(range(3), key=lambda i: abs(n[i])); ax = [i for i in range(3) if i != d]
            if g in ax: vv = g; uu = ax[0] if ax[1] == g else ax[1]
            else: uu, vv = ax
            idx = [v.index for v in f.verts]
            if flip: idx.reverse()
            s.f.append([base + i for i in idx]); s.uv.append([(co[i][uu] * uvs + ou, co[i][vv] * uvs + ov) for i in idx]); s.m.append(mi)
        bm.free(); return s
    def box(s, size, loc=(0, 0, 0), rot=(0, 0, 0), m="Wood", bevel=.012, jit=0.0, M=None):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts: v.co = V([v.co[i] * size[i] for i in range(3)])
        if bevel: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, min(size) * .3), segments=1, affect='EDGES')
        if jit:
            for v in bm.verts: v.co += V((R.uniform(-jit, jit), R.uniform(-jit, jit), R.uniform(-jit, jit)))
        bm.normal_update(); bm.verts.index_update()
        return s.add(bm, m, (M or Matrix()) @ xf(loc, rot))
    def cyl(s, r1, r2, h, seg=10, loc=(0, 0, 0), rot=(0, 0, 0), m="Metal", M=None, caps=True):
        bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=caps, segments=seg, radius1=r1, radius2=r2, depth=h)
        bm.normal_update(); bm.verts.index_update(); return s.add(bm, m, (M or Matrix()) @ xf(loc, rot))
    def rod(s, a, b, r=.03, seg=8, m="Metal", r2=None):
        L = (V(b) - V(a)).length; return s.cyl(r, r if r2 is None else r2, L, seg, (0, 0, L / 2), m=m, M=aim(a, b))
    def ico(s, r=1, sub=2, sc=(1, 1, 1), loc=(0, 0, 0), rot=(0, 0, 0), m="Cave", n=0.0, nf=1.0, flat=None):
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r); o = V((R.uniform(0, 99),) * 3)
        for v in bm.verts:
            if n: v.co *= 1 + n * noise.fractal(v.co * nf + o, 1, 2, 4)
            v.co = V([v.co[i] * sc[i] for i in range(3)])
            if flat is not None and v.co.z > flat: v.co.z = flat + (v.co.z - flat) * .12
        bm.normal_update(); bm.verts.index_update(); return s.add(bm, m, xf(loc, rot))
    def crystal(s, r, h, loc=(0, 0, 0), rot=(0, 0, 0), m="Crystal_Cyan", seg=6, M=None):
        bm = bmesh.new(); rows = [(r * .75, 0), (r, h * .55), (r * .82, h * .78)]; rings = []
        tw = R.uniform(0, 1)
        for rr, z in rows:
            rings.append([bm.verts.new((math.cos(tw + i * math.tau / seg) * rr * R.uniform(.85, 1.12), math.sin(tw + i * math.tau / seg) * rr * R.uniform(.85, 1.12), z + R.uniform(-.04, .04) * h)) for i in range(seg)])
        top = bm.verts.new((r * R.uniform(-.2, .2), r * R.uniform(-.2, .2), h))
        for a, b in zip(rings, rings[1:]):
            for i in range(seg): bm.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]))
        for i in range(seg): bm.faces.new((rings[-1][i], rings[-1][(i + 1) % seg], top))
        bm.normal_update(); bm.verts.index_update(); return s.add(bm, m, (M or Matrix()) @ xf(loc, rot))
    def text(s, txt, size, M, m="Paint"):
        cu = bpy.data.curves.new("t", 'FONT'); cu.body = txt; cu.size = size; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.resolution_u = 2; cu.space_line = .85
        o = bpy.data.objects.new("t", cu); scene().collection.objects.link(o); bpy.context.view_layer.update()
        me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        bm = bmesh.new(); bm.from_mesh(me); bm.normal_update(); bm.verts.index_update(); s.add(bm, m, M)
        bpy.data.objects.remove(o); bpy.data.meshes.remove(me); bpy.data.curves.remove(cu); return s
    def mesh(s, angle=40):
        old = bpy.data.meshes.get(s.name)
        if old: old.name = s.name + "_old"
        me = bpy.data.meshes.new(s.name); me.from_pydata(s.v, [], s.f)
        for m in s.mats: me.materials.append(mat(m))
        uv = me.uv_layers.new(name="UVMap"); k = 0
        for p, us in zip(me.polygons, s.uv):
            for u in us: uv.data[k].uv = u; k += 1
        me.polygons.foreach_set("material_index", s.m); me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(angle)); me.update()
        return me

def put(me, c, loc=(0, 0, 0), rot=(0, 0, 0), sc=1, col=True, name=None, M=None):
    o = bpy.data.objects.new(name or me.name, me); o.matrix_world = M if M else xf(loc, rot, (sc,) * 3 if not hasattr(sc, '__len__') else sc)
    o["col"] = col; c.objects.link(o); return o

def bez(pts, n):
    """Catmull-Rom through pts, n samples"""
    p = [V(a) for a in pts]; p = [p[0] * 2 - p[1]] + p + [p[-1] * 2 - p[-2]]; out = []
    segs = len(p) - 3
    for k in range(n):
        t = k / (n - 1) * segs; i = min(int(t), segs - 1); t -= i; a, b, c, d = p[i:i + 4]
        out.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out
