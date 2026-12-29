"""Prop prototypes + set dressing. Also records gameplay markers for the game."""
exec(open(ROOT + "/blender/lib.py", encoding="utf-8").read(), globals())
exec(open(ROOT + "/blender/layout.py", encoding="utf-8").read(), globals())
from mathutils.bvhtree import BVHTree
import json
R.seed(21); P = {}; pi = math.pi
D = coll("Dressing", fresh=True); LIB = coll("Game Objects")
for o in [o for o in LIB.objects if o.name.startswith(("LiftGate", "ThrowRock", "Gem_"))]: bpy.data.objects.remove(o, do_unlink=True)   # leaves the hands from creature.py alone
cave = bpy.data.objects["CaveShell"]; cb = BVHTree.FromPolygons([v.co for v in cave.data.vertices], [p.vertices[:] for p in cave.data.polygons])
def floor(x, y, z=1.0): h = cb.ray_cast(V((x, y, z)), V((0, 0, -1))); return h[0].z if h[0] else 0
def ceil(x, y, z=1.0): h = cb.ray_cast(V((x, y, z)), V((0, 0, 1))); return h[0].z if h[0] else 4
def wall(x, y, z, dx, dy): h = cb.ray_cast(V((x, y, z)), V((dx, dy, 0)).normalized()); return h[0]
class quiet:   # extra detail built inside "with quiet():" does not disturb the random layout of everything after it
    def __enter__(s): s.st = R.getstate()
    def __exit__(s, *a): R.setstate(s.st)
MK = {"lanterns": [], "glows": [], "gems": [], "rocks": [], "signs": []}

# ---------- prototypes
def crate():
    b = PB("Crate"); s = .84
    b.box((s - .06,) * 3, (0, 0, s / 2), bevel=0)
    for ax in range(3):
        for sg in (-1, 1):
            for k in range(4):
                o = [0, 0, s / 2]; o[ax] += sg * (s / 2 - .015); u = (ax + 1) % 3 if ax != 2 else 0
                sz = [s - .02] * 3; sz[ax] = .035; w = 2 if ax != 2 else 1; sz[w] = s / 4 - .012
                o[w] += (k - 1.5) * s / 4; b.box(sz, o, m="Wood", bevel=.008, jit=.002)
    for x in (-1, 1):
        for y in (-1, 1): b.box((.07, .07, s + .02), (x * (s / 2), y * (s / 2), s / 2), m="Metal", bevel=.01)
    return b.mesh()
def barrel():
    b = PB("Barrel"); n = 14
    for i in range(3):
        z0, z1 = [0, .3, .62, .92][i:i + 2]; r = [.29, .345, .345, .29]
        b.cyl(r[i], r[i + 1], z1 - z0, n, (0, 0, (z0 + z1) / 2), m="Wood", caps=False)
    b.cyl(.27, .27, .03, n, (0, 0, .88), m="Wood")
    for z, r in ((.12, .325), (.34, .358), (.60, .358), (.81, .325)): b.cyl(r, r, .045, n, (0, 0, z), m="Metal")
    return b.mesh(50)
def cart():
    b = PB("Minecart"); W, L, H = .98, 1.5, .72; t = .05; tw, tl = 1.0, 1.0
    z0, z1 = .34, .34 + H; a0 = (.36, .56); a1 = (.52, .78)
    def quad(p):   # thick plate from 4 outer points
        bm = bmesh.new(); vs = [bm.verts.new(q) for q in p]; f = bm.faces.new(vs); f.normal_update()
        e = bmesh.ops.extrude_face_region(bm, geom=[f]); n = f.normal * -t
        for g in e["geom"]:
            if isinstance(g, bmesh.types.BMVert): g.co += n
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bm.verts.index_update(); b.add(bm, "Metal")
    c = lambda sx, sy, k: ((a1 if k else a0)[0] * sx, (a1 if k else a0)[1] * sy, z1 if k else z0)
    for s1, s2 in (((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))):
        quad([c(*s1, 0), c(*s2, 0), c(*s2, 1), c(*s1, 1)])
    b.box((.74, 1.14, .06), (0, 0, z0), m="Metal"); 
    for s in (-1, 1):
        b.box((.07, 1.62, .07), (s * a1[0], 0, z1), m="Metal"); b.box((1.1, .07, .07), (0, s * a1[1], z1), m="Metal")
        b.box((.1, 1.3, .12), (s * .3, 0, .26), m="Wood")
        for y in (-.42, .42):
            b.cyl(.17, .17, .07, 14, (s * .42, y, .17), (0, pi / 2, 0), "Metal"); b.cyl(.2, .2, .025, 14, (s * .375, y, .17), (0, pi / 2, 0), "Metal")
    for y in (-.42, .42): b.rod((-.42, y, .17), (.42, y, .17), .035)
    for sx in (-1, 1):
        for y in (-.35, 0, .35): b.box((.035, .06, .74), (sx * (.45 + .02), y, z0 + H / 2), (0, sx * .22, 0), "Metal")
    return b.mesh()
def lantern():
    b = PB("Lantern"); b.cyl(.1, .1, .03, 8, (0, 0, -.42), m="Metal"); b.cyl(.075, .06, .19, 8, (0, 0, -.31), m="Lamp"); b.cyl(.11, .03, .08, 8, (0, 0, -.18), m="Metal")
    for i in range(4): a = i * pi / 2 + .4; b.rod((math.cos(a) * .09, math.sin(a) * .09, -.42), (math.cos(a) * .09, math.sin(a) * .09, -.2), .008, 5)
    b.rod((0, 0, -.15), (0, 0, 0), .008, 5); return b.mesh()
def support(h=2.75, w=2.95):
    b = PB("Support")
    for s in (-1, 1):
        b.box((.2, .22, h + .5), (s * w / 2, 0, h / 2 - .25), (0, s * -.03, 0), bevel=.02, jit=.012)
        b.box((.12, .13, .85), (s * (w / 2 - .28), 0, h - .34), (0, s * .75, 0), bevel=.015, jit=.006)
        b.box((.23, .25, .05), (s * w / 2, 0, h - .5), (0, s * -.03, 0), "Metal", .005)
    b.box((w + .55, .24, .24), (0, 0, h + .06), (0, .012, 0), bevel=.02, jit=.014); return b.mesh()
def platform(w=2.5, legs=(), wall_hung=False):
    b = PB("Platform_%d" % int(legs[0] * 100)); n = 9
    for i in range(n):
        if i == 6 and legs[0] > 2: continue
        b.box((w / n - .02, w + R.uniform(-.12, .15), .055), ((i - (n - 1) / 2) * w / n, R.uniform(-.05, .05), -.03), (0, 0, R.uniform(-.02, .02)), jit=.004)
    for s in (-1, 1): b.box((w + .1, .13, .15), (0, s * (w / 2 - .25), -.135), jit=.008)
    H = legs[0]
    for x in (-1, 1):
        for y in (-1, 1): (PB("skip") if wall_hung else b).box((.16, .16, H + .3), (x * (w / 2 - .12), y * (w / 2 - .25), -H / 2 - .15), bevel=.02, jit=.01)
        if H > 2: b.rod((x * (w / 2 - .12), -(w / 2 - .25), -H + .5), (x * (w / 2 - .12), (w / 2 - .25), -.4), .05, 6, "Wood")
    return b.mesh()
def lamppost(h):   # foot at z=0 so it stands ON things; arm along +x, lantern hook at (.5, 0, h - .17)
    b = PB("LampPostShort"); b.box((.12, .12, h), (0, 0, h / 2), jit=.005); b.box((.28, .28, .035), (0, 0, .012), m="Metal", bevel=.006)
    b.box((.68, .08, .08), (.26, 0, h - .13)); b.box((.05, .05, .4), (.15, 0, h - .29), (0, .8, 0)); b.box((.16, .16, .05), (0, 0, h - .13), m="Metal", bevel=.005); return b.mesh()
def ladder(h):
    b = PB("Ladder_%d" % int(h * 10))
    for s in (-1, 1): b.box((.07, .09, h), (s * .28, 0, h / 2), jit=.004)
    for i in range(int(h / .33)): b.rod((-.27, 0, .25 + i * .33), (.27, 0, .25 + i * .33), .025, 6, "Wood")
    return b.mesh()
def bunk():
    b = PB("Bunk")
    for x in (-1, 1):
        for y in (-1, 1): b.box((.09, .09, 1.85), (x * .45, y * .98, .925), jit=.004)
    for z in (.4, 1.3):
        for x in (-1, 1): b.box((.05, 1.96, .14), (x * .45, 0, z))
        for i in range(8): b.box((.88, .16, .03), (0, -.86 + i * .245, z + .03), jit=.004)
        b.box((.8, 1.75, .13), (R.uniform(-.03, .03), 0, z + .11), (0, 0, R.uniform(-.04, .04)), "Cloth", .05, .02)
        b.box((.6, .36, .13), (0, .68, z + .22), (0, .05, .1), "Cloth", .06, .02)
    return b.mesh()
def locker():
    b = PB("Locker"); b.box((.52, .5, 1.85), (0, 0, .925), m="Metal", bevel=.015); b.box((.46, .02, 1.72), (0, -.258, .93), m="Metal", bevel=.006)
    for i in range(4): b.box((.24, .012, .018), (0, -.272, 1.5 + i * .05), m="Cloth", bevel=0)
    b.box((.03, .05, .13), (.17, -.28, .95), m="Metal", bevel=.006); return b.mesh()
def table():
    b = PB("Table")
    for i in range(5): b.box((1.7, .17, .05), (0, -.36 + i * .18, .76), jit=.004)
    for x in (-1, 1):
        for y in (-1, 1): b.box((.09, .09, .75), (x * .72, y * .32, .37))
        b.box((.07, .74, .09), (x * .72, 0, .67))
    return b.mesh()
def stool():
    b = PB("Stool"); b.cyl(.2, .2, .05, 12, (0, 0, .46), m="Wood")
    for i in range(3): a = i * math.tau / 3; b.rod((math.cos(a) * .19, math.sin(a) * .19, 0), (math.cos(a) * .1, math.sin(a) * .1, .45), .024, 6, "Wood")
    return b.mesh()
def pick():
    b = PB("Pickaxe"); b.rod((0, 0, 0), (0, 0, .95), .02, 7, "Wood", .026)
    pts = [(-.36, 0, .8), (-.18, 0, .9), (0, 0, .93), (.18, 0, .9), (.36, 0, .8)]
    for i, (p, q) in enumerate(zip(pts, pts[1:])): rr = [.006, .024, .03, .024, .006]; b.rod(p, q, rr[i], 6, "Metal", rr[i + 1])
    return b.mesh()
def helmet():
    b = PB("Helmet"); b.ico(.17, 2, (1, 1.15, .85), flat=None, m="Metal"); b.cyl(.23, .22, .02, 16, (0, -.02, -.03), m="Metal"); b.cyl(.05, .06, .05, 10, (0, -.2, .06), (pi / 2, 0, 0), "Bone"); return b.mesh()
def sign(txt, size=.17, w=1.2, h=.5, post=0, m="Paint"):
    n = "Sign_" + txt.split("\n")[0].replace(" ", "")[:12]; b = PB(n); k = 2 if h < .6 else 3
    for i in range(k): b.box((w + R.uniform(-.08, .08), .04, h / k - .012), (R.uniform(-.02, .02), 0, (i - (k - 1) / 2) * h / k), (0, R.uniform(-.015, .015), 0), jit=.004)
    b.text(txt, size, xf((0, -.0245, 0), (pi / 2, 0, 0)), m)
    if post: b.box((.09, .07, post), (0, .055, -post / 2 + h / 2 - .02), jit=.005)
    return b.mesh()
def stalag(h, r):
    b = PB("Stalagmite"); bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=10, radius1=r, radius2=.03, depth=h); bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > h * .5], cuts=5); o = V((R.uniform(0, 50),) * 3)
    for v in bm.verts:
        t = (v.co.z + h / 2) / h; k = (1 - t) ** .5 / max(1 - t, .08) if t < .95 else 1
        v.co.x *= min(k, 1.6) * (1 + .35 * noise.noise(v.co * 2.2 + o)); v.co.y *= min(k, 1.6) * (1 + .35 * noise.noise(v.co * 2.2 - o)); v.co.x += noise.noise(V((0, 0, v.co.z * .8)) + o) * .15 * t
        v.co.z += h / 2 - .1
    bm.normal_update(); bm.verts.index_update(); b.add(bm, "Cave"); return b.mesh(70)
def cluster(m, n=8, s=1.0, tag=""):
    b = PB("Crystals_" + m[8:] + tag)
    for i in range(n):
        a = R.uniform(0, math.tau); t = R.uniform(.05, .75) * (i > 0); h = R.uniform(.45, 1.15) * s * (1.25 - t * .7); r = h * R.uniform(.09, .15)
        b.crystal(r, h, (math.cos(a) * t * .35 * s, math.sin(a) * t * .35 * s, -.06), (-math.sin(a) * t, math.cos(a) * t, 0), m)
    b.ico(.4 * s, 2, (1, 1, .3), (0, 0, -.04), n=.5, nf=3); return b.mesh(20)
def skull():
    b = PB("ApeSkull"); b.ico(.13, 2, (1, 1.2, .95), (0, .03, .12), m="Bone", n=.06, nf=5); b.box((.17, .15, .1), (0, -.13, .06), m="Bone", bevel=.03); b.box((.15, .13, .04), (0, -.12, -.005), (.12, 0, 0), "Bone", .015)
    b.box((.2, .05, .035), (0, -.1, .165), m="Bone", bevel=.015)
    for s in (-1, 1): b.ico(.036, 1, (1, .6, 1), (s * .052, -.118, .122), m="Cloth"); b.cyl(.012, 0, .06, 5, (s * .055, -.2, .01), (pi, 0, 0), "Bone")
    return b.mesh(50)
def ribs():
    b = PB("Ribcage"); sp = [V((0, -.45 + i * .1, .1 + .05 * math.sin(i * .5))) for i in range(10)]
    for p, q in zip(sp, sp[1:]): b.rod(p, q, .026, 6, "Bone")
    for i in range(1, 8):
        for s in (-1, 1):
            if R.random() < .15: continue
            w = .24 * math.sin(.6 + i * .28); pts = [sp[i] + V((s * w * math.sin(t), .03 * t, .33 * (1 - math.cos(t)) * .62)) for t in (0, .6, 1.2, 1.8, 2.4)]
            for p, q in zip(pts, pts[1:]): b.rod(p, q, .012, 5, "Bone")
    return b.mesh(60)
def bone(): b = PB("Bone"); b.rod((-.2, 0, .03), (.2, 0, .03), .018, 6, "Bone"); [b.ico(.03, 1, (1, 1, 1), (x, y, .03), m="Bone") for x in (-.21, .21) for y in (-.018, .018)]; return b.mesh(60)
def cocoon():
    b = PB("Cocoon"); b.ico(.36, 3, (1, 1, 2.1), (0, 0, -1.3), m="Cloth", n=.35, nf=4); b.rod((0, 0, -.7), (0, 0, .4), .05, 6, "Cloth", .09)
    for i in range(6): a = R.uniform(0, 6.3); b.rod((math.cos(a) * .22, math.sin(a) * .22, -.95), (math.cos(a) * .7, math.sin(a) * .7, .3), .012, 4, "Cloth")
    return b.mesh(70)

P = dict(crate=crate(), barrel=barrel(), cart=cart(), lantern=lantern(), support=support(), bunk=bunk(), locker=locker(), table=table(), stool=stool(), pick=pick(), helmet=helmet(), skull=skull(), ribs=ribs(), bone=bone(), cocoon=cocoon())
with quiet(): SHORT = 1.75; P["post"] = lamppost(SHORT)
P["st"] = [stalag(R.uniform(1.1, 2.6), R.uniform(.28, .5)) for _ in range(4)]
P["cc"] = [cluster("Crystal_Cyan", 9, 1.0, "_%d" % i) for i in range(3)]; P["cr"] = [cluster("Crystal_Red", 8, .9, "_%d" % i) for i in range(2)]
def lamp(x, y, z, M=None, on=True, e=1.0):
    put(P["lantern"], D, (x, y, z), (0, 0, R.uniform(0, 3)), col=False)
    if on: MK["lanterns"].append([x, y, z - .31, e])
def post_lamp(x, y, z, a, e):   # short post standing at z, arm and lantern reaching out in direction a
    put(P["post"], D, (x, y, z), (0, 0, a)); lamp(x + math.cos(a) * .5, y + math.sin(a) * .5, z + SHORT - .17, e=e)
def g(me, x, y, rz=None, col=True, dz=0, sc=1, tilt=(0, 0)): return put(me, D, (x, y, floor(x, y) + dz), (tilt[0], tilt[1], R.uniform(0, 6.3) if rz is None else rz), sc, col)

# ---------- tunnels: supports, lanterns, rails
for name, (r, pts) in TUNNELS.items():
    path = bez([(x, y, 0) for x, y in pts], 200); L = [0]
    for a, b in zip(path, path[1:]): L.append(L[-1] + (b - a).length)
    inside = lambda p: any(((p.x - x) / rx) ** 2 + ((p.y - y) / ry) ** 2 < .92 for x, y, rx, ry, h in ROOMS.values())
    k = 0; nxt = 0
    def fit(j):   # half the free width at this spot, the centred position, and the ceiling height
        t = (path[j + 1] - path[j]).normalized(); n = V((-t.y, t.x, 0)); q = path[j]; side = []
        for s in (1, -1): side.append(min((lambda h: h[3] if h[0] else 3)(cb.ray_cast(V((q.x, q.y, z)) + t * d, n * s)) for z in (.15, .5, .9, 1.3, 1.7, 2.1, 2.4) for d in (-.1, .1)))
        c = q + n * max(-.5, min(.5, (side[0] - side[1]) / 2)); return min(sum(side) / 2, 1.6), c, ceil(c.x, c.y, 1.3)
    for i, p in enumerate(path[:-1]):
        if inside(p) or L[i] < nxt: continue
        nxt = L[i] + 3.7; near = [j for j in range(len(path) - 1) if abs(L[j] - L[i]) < 1.1 and not inside(path[j])]; j = max(near, key=lambda j: fit(j)[0] - abs(L[j] - L[i]) * .1); half, p, top = fit(j)
        sx = max(.66, min(1, (half - .05) / 1.475)); sz = max(.86, min(1, (top + .06) / 2.93))   # the frame is cut to fit the tunnel
        t = path[j + 1] - path[j]; yaw = math.atan2(t.y, t.x) - pi / 2
        put(P["support"], D, (p.x, p.y, 0), (R.uniform(-.03, .03), R.uniform(-.03, .03), yaw + R.uniform(-.06, .06)), (sx, 1, sz))
        dead = "nest" in name; q = p + V((math.cos(yaw), math.sin(yaw), 0)) * .55 * sx
        if cb.find_nearest(V((q.x, q.y, 2.4 * sz)))[3] < .3: q = p - (q - p)   # that side is rock: hang it from the other one
        if k % 2 == 0 or not dead: lamp(q.x, q.y, 2.68 * sz, on=not dead and (k % 2 == 0), e=1)
        elif R.random() < .7: pass
        s = R.choice((-1, 1)); side = p + V((math.cos(yaw), math.sin(yaw), 0)) * s * 1.15 + t.normalized() * R.uniform(.9, 1.8)
        c = R.random()
        if c < .3: g(P["barrel"], side.x, side.y)
        elif c < .45: g(P["crate"], side.x, side.y, sc=.8)
        elif c < .62: put(P["pick"], D, (side.x, side.y, floor(side.x, side.y) + .02), (pi / 2, 0, R.uniform(0, 6)), col=False)
        elif c < .72: g(P["skull"], side.x, side.y, col=False)
        k += 1
rails = [(0, 6.5), (1.2, 9), (-.4, 14), (-2.6, 19.4), (-6, 22), (-11, 23), (-16, 19), (-21, 16.6), (-27, 15.5)]
rp = bez([(x, y, 0) for x, y in rails], 260); b = PB("Rails"); acc = 0; prev = {}
for i in range(len(rp) - 1):
    p = rp[i]; t = (rp[i + 1] - p).normalized(); n = V((-t.y, t.x, 0)); acc += (rp[i + 1] - p).length
    if acc > .62:
        acc = 0; q = p + n * R.uniform(-.05, .05); b.box((1.25, .17, .09), (q.x, q.y, floor(q.x, q.y) + .03), (0, 0, math.atan2(n.y, n.x) + R.uniform(-.06, .06)), jit=.012)
    if i % 5 == 0:
        for s in (-1, 1):
            c = p + n * s * .4; c.z = floor(c.x, c.y) + .11
            if s in prev: b.box(((c - prev[s]).length + .03, .06, .09), (c + prev[s]) / 2, (0, -math.asin(max(-1, min(1, (c.z - prev[s].z) / max((c - prev[s]).length, .01)))), math.atan2(c.y - prev[s].y, c.x - prev[s].x)), "Metal", .012)
            prev[s] = c
put(b.mesh(), D, col=False)

# ---------- lift room
b = PB("LiftCage"); W, Dp, H = 2.5, 2.1, 2.7
b.box((W, Dp, .1), (0, 0, .06), m="Metal"); b.box((W + .1, Dp + .1, .12), (0, 0, H), m="Metal")
for x in (-1, 1):
    for y in (-1, 1): b.box((.12, .12, H), (x * W / 2, y * Dp / 2, H / 2), m="Metal")
    for i in range(9): b.rod((x * W / 2, -Dp / 2 + (i + .5) * Dp / 9, .1), (x * W / 2, -Dp / 2 + (i + .5) * Dp / 9, H), .018, 6)
    b.box((.06, Dp, .1), (x * W / 2, 0, 1.1), m="Metal")
for i in range(11): b.rod((-W / 2 + (i + .5) * W / 11, -Dp / 2, .1), (-W / 2 + (i + .5) * W / 11, -Dp / 2, H), .018, 6)
b.box((W, .06, .1), (0, -Dp / 2, 1.1), m="Metal"); b.cyl(.3, .3, .3, 16, (0, 0, H + .3), (0, pi / 2, 0), "Metal")
for x in (-.15, .15): b.rod((x, 0, H + .1), (x, 0, 6.5), .025, 6)
put(b.mesh(), D, (0, -2.7, 0))
b = PB("LiftGate")
for i in range(12): b.rod((-1.2 + i * .218, 0, 0), (-1.2 + i * .218, 0, 2.5), .02, 6)
for z in (.05, 1.25, 2.5): b.box((2.46, .05, .09), (0, 0, z), m="Metal")
for i in range(4): b.rod((-1.2 + i * .6, .02, .05), (-.6 + i * .6, .02, 1.25), .012, 5); b.rod((-1.2 + i * .6, .02, 1.25), (-.6 + i * .6, .02, 2.5), .012, 5)
put(b.mesh(), LIB, (0, -1.6, .12), name="LiftGate")
b = PB("SocketPanel"); b.box((1.5, .12, .5), (0, 0, 0), m="Metal", bevel=.03)
for i in range(6): b.cyl(.085, .1, .05, 12, (-.575 + i * .23, -.07, 0), (pi / 2, 0, 0), "Metal")
MK["sockets"] = [[-.575 + i * .23, -1.31 + .11, 3.12] for i in range(6)]   # the lit gems sit in the cups
put(b.mesh(), D, (0, -1.31, 3.12), (0, 0, pi), col=False)
with quiet():   # a frame round the gate carries the panel
    b = PB("GateFrame")
    for x in (-1, 1): b.box((.11, .11, 3.55), (x * 1.42, -1.33, 1.70), m="Metal"); b.rod((x * 1.42, -1.33, 2.75), (x * .95, -1.33, 3.44), .025, 6)
    b.box((2.95, .1, .1), (0, -1.33, 3.44), m="Metal"); put(b.mesh(), D)
put(sign("SIX GEMS\nWAKE THE LIFT", .17, 1.35, .52), D, (2.15, -1.25, 1.75), (0, 0, pi - .35))
with quiet(): b = PB("SignPost"); b.box((.09, .07, 2.25), (0, .055, -.87), jit=.005); put(b.mesh(), D, (2.15, -1.25, 1.75), (0, 0, pi - .35))
g(P["barrel"], 2.5, -1.6); lamp(-1.75, -1.1, 2.55, e=1.25); 
b = PB("LampPost"); b.box((.12, .12, 2.9), (0, 0, 1.3), jit=.006); b.box((.7, .08, .08), (.25, 0, 2.62)); lp = b.mesh(); put(lp, D, (-2.25, -1.1, 0))
put(sign("KEEP QUIET\nIT HEARS YOUR HANDS", .15, 1.75, .56, 1.5), D, (-2.0, 4.2, 1.25), (0, 0, .42), name="WarnSign")
for x, y, s in ((3.6, 1.6, 1), (3.5, 2.55, .9), (3.55, 1.95, .75), (-3.7, -1.9, 1)): o = g(P["crate"], x, y, R.uniform(-.2, .2), sc=s); 
o.location.z += 0; bpy.data.objects[D.objects[-2].name].location.z += .84
g(P["cart"], 3.0, -1.0 + 4.4 - 6.3 + 1.2, .5) if False else None
g(P["helmet"], -1.6, 2.2, dz=.08, col=False); put(P["pick"], D, (-1.3, 2.6, floor(-1.3, 2.6) + .03), (pi / 2, 0, 1), col=False)

# ---------- hub
b = PB("HubPillar"); bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=False, segments=22, radius1=1.7, radius2=1.7, depth=13)
bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > 5], cuts=21)
for v in bm.verts:
    z = v.co.z / 6.5; k = .72 + .75 * z * z + .5 * noise.fractal(v.co * .5, 1, 2, 4) + .25 * (noise.cell(v.co * .9) - .5); v.co.x *= k; v.co.y *= k; v.co.z += 5.6
bm.normal_update(); bm.verts.index_update(); b.add(bm, "Cave"); put(b.mesh(80), D, (0, 22, 0))
hts = [1.25, 2.45, 3.65, 4.85, 6.05, 7.2]
for i, z in enumerate(hts):
    a = math.radians(-42 - 33 * i); rr = 5.5 - .12 * i; x, y = math.cos(a) * rr, 22 + math.sin(a) * rr
    put(platform(2.45, (z,)), D, (x, y, z), (R.uniform(-.02, .02), R.uniform(-.02, .02), a + pi / 2))
    if i in (1, 3, 5): post_lamp(x + math.cos(a) * 1.0, y + math.sin(a) * 1.0, z, a + pi, 1.1 if i < 5 else .7)
    if i == 5: MK["gems"].append(["hub", x, y, z + .45])
g(P["crate"], 5.7, 20.0, .3); g(P["crate"], 6.5, 25.5, .8); g(P["barrel"], 5.9, 26.3); g(P["barrel"], -5.8, 26.6); g(P["barrel"], -5.2, 27.1); g(P["cart"], -4.0, 25.6, .9)
for t, x, y, rz in (("LIFT", 1.75, 14.6, pi - .3), ("DEPOT", -7.0, 24.2, 1.2), ("BUNKS", 7.0, 24.3, -1.25), ("DEEP SHAFT", 1.7, 29.4, -.25)):
    put(sign(t, .22 if len(t) < 7 else .17, 1.15, .38, 1.5), D, (x, y, 1.3), (0, 0, rz))
for i in range(7): a = R.uniform(0, 6.28); x, y = math.cos(a) * 6.3, 22 + math.sin(a) * 6.3; z = ceil(x, y, 4); put(R.choice(P["st"]), D, (x, y, z + .3), (pi, 0, R.random() * 6))

# ---------- depot
for x, y, rz in ((-26.5, 15.6, 1.75), (-22.6, 16.2, 1.72)): g(P["cart"], x, y, rz, dz=.14)
put(P["cart"], D, (-27.5, 19.2, floor(-27.5, 19.2) + .5), (0, 1.75, .6)); MK["gems"].append(["depot", -26.5, 15.6, .95])
for x, y, z, s in ((-20.2, 12.4, 0, 1), (-21.2, 12.1, 0, 1), (-20.7, 12.3, .84, .95), (-28.6, 13.3, 0, 1), (-29, 14.3, 0, 1), (-28.8, 13.7, .84, 1), (-19.2, 19.6, 0, 1)): g(P["crate"], x, y, R.uniform(-.2, .2), dz=z, sc=s)
for x, y in ((-24, 11.4), (-24.7, 11.6), (-24.3, 12.1), (-19, 18.6)): g(P["barrel"], x, y)
put(lp, D, (-24.6, 20.3, 0), (0, 0, -1.4)); lamp(-24.55, 19.9, 2.55, e=1.2); put(sign("NO BLASTING\nNO SHOUTING", .15, 1.3, .5, 1.6), D, (-21.8, 20.4, 1.35), (0, 0, -.3))
# ---------- grotto
for i in range(15):
    a = i / 15 * 6.283 + R.uniform(-.15, .15); k = R.uniform(4.2, 6.6); x, y = -20 + math.cos(a) * k, 40 + math.sin(a) * k
    if any(math.hypot(x - q, y - w) < 2.3 for q, w in ((-21.5, 34), (-13.5, 42))): continue
    if i % 2: g(R.choice(P["st"]), x, y, sc=R.uniform(.7, 1.15))
    else: s = R.uniform(.8, 1.5); g(R.choice(P["cc"]), x, y, sc=s); MK["glows"].append([x, y, floor(x, y) + .7, "cyan", s * .8])
for i in range(9): x, y = -20 + R.uniform(-5, 5), 40 + R.uniform(-5, 5); z = ceil(x, y, 2); put(R.choice(P["st"]), D, (x, y, z + .3), (pi, 0, R.random() * 6), R.uniform(.7, 1.2))
def slab(name, x, y, z, r, rz=0, th=.42, root=True):
    b = PB(name); b.ico(1, 3, (r, r * .82, th), (0, 0, 0), n=.32, nf=1.1, flat=th * .42)
    if root:   # a shoulder of rock from under the slab into the cave wall, so nothing hangs in the air
        with quiet():
            h = cb.ray_cast(V((x, y, z - .35)), V((math.cos(rz), math.sin(rz), 0))); L = min(h[3] if h[0] else 2, 3.2); hx = (L + .75) / 2
            b.ico(1, 3, (hx, r * .60, .50), (hx, 0, -.46), (0, .16, 0), n=.30, nf=1.4)
    return put(b.mesh(60), D, (x, y, z), (0, 0, rz))
for i, (a, z) in enumerate(((2.05, 1.15), (2.55, 2.3), (3.05, 3.45), (3.5, 4.5))): x, y = -20 + math.cos(a) * 6.3, 40 + math.sin(a) * 6.1; slab("GrottoLedge%d" % i, x, y, z, 1.45, a)
MK["gems"].append(["grotto", x, y, z + .62]); c = put(P["cc"][0], D, (x - .75, y - .5, z + .1), (.3, 0, 1), .7); MK["glows"].append([x - .75, y - .5, z + .6, "cyan", .5])
# ---------- deep shaft
for i in range(9):
    a = math.radians(-60 + 47 * i); z = 1.15 + 1.13 * i; rr = 5.0; x, y = 3 + math.cos(a) * rr, 48 + math.sin(a) * rr
    if i % 4 == 2:
        put(platform(2.3, (.6,), True), D, (x, y, z), (.02, -.03, a + pi / 2))
        with quiet():   # two beams and two struts driven into the wall hold it up
            b = PB("ShaftBracket%d" % i); o_ = V((math.cos(a), math.sin(a), 0)); t_ = V((-o_.y, o_.x, 0)); c = V((x, y, z)); reach = lambda p: (lambda h: h[3] if h[0] else 1.5)(cb.ray_cast(p, o_))
            for s in (-1, 1):
                p0 = c + t_ * s * .8 - o_ * 1.0 + V((0, 0, -.27)); b.rod(p0, p0 + o_ * (reach(p0) + .4), .08, 6, "Wood"); p1 = c + t_ * s * .8 + V((0, 0, -1.55)); b.rod(p0 + o_ * .45, p1 + o_ * (reach(p1) + .3), .06, 6, "Wood")
            put(b.mesh(), D)
    else: slab("ShaftLedge%d" % i, x, y, z, 1.55, a)
    if i in (0, 4, 7):   # stands on the ledge, as near the wall as the rock allows
        o = D.objects[-1]; tb = BVHTree.FromPolygons([o.matrix_world @ v.co for v in o.data.vertices], [q.vertices[:] for q in o.data.polygons]); at = None
        for rr_ in [5.0 + .05 * n for n in range(17, -1, -1)]:
            px, py = 3 + math.cos(a) * rr_, 48 + math.sin(a) * rr_; h = tb.ray_cast(V((px, py, z + 1.2)), V((0, 0, -1)))
            if h[0] and h[1].z > .8 and all(cb.find_nearest(V((px, py, h[0].z + k)))[3] > .22 for k in (.3, .9, 1.5, SHORT)): at = (px, py, h[0].z - .01); break
        assert at, "no room for the lamp on ledge %d" % i; post_lamp(*at, a + pi, 1.15)
MK["gems"].append(["shaft", x, y, z + .62])
b = PB("ShaftRope")
for i in range(26): b.rod((.05 * math.sin(i * .5), .05 * math.cos(i * .4), -i * .5), (.05 * math.sin(i * .5 + .5), .05 * math.cos(i * .4 + .4), -(i + 1) * .5), .035, 6, "Cloth")
put(b.mesh(), D, (3, 48, ceil(3, 48, 8) + .15)); g(P["ribs"], 3.6, 47.2); g(P["skull"], 3.9, 46.3, col=False); put(sign("DON'T LOOK DOWN", .15, 1.5, .34, 1.5), D, (.3, 44.6, 1.3), (0, 0, .5))
# ---------- bunks
for x, y, rz in ((27.6, 20.6, .1), (28.6, 17.6, 0), (27.0, 14.4, -.5), (20.0, 13.6, .4)): g(P["bunk"], x, y, rz)
for i in range(4): put(P["locker"], D, (22.0 + i * .56, 13.0 + .05 * i, floor(22 + i * .5, 13.2)), (0, 0, pi + .06))
MK["gems"].append(["bunks", 23.1, 13.05, 2.2]); put(P["locker"], D, (25.0, 13.9, .3), (-pi / 2 + .1, 0, pi - .5))
g(P["table"], 23.2, 18.2, .3); g(P["stool"], 22.0, 18.9); g(P["stool"], 24.4, 17.4); put(P["stool"], D, (24.3, 19.6, .2), (pi / 2, .3, 1)); put(P["helmet"], D, (23.5, 18.4, .85), (0, 0, 2), col=False); put(P["skull"], D, (22.8, 18.1, .79), (0, 0, .4), col=False)
zc = ceil(23.2, 18.2); lamp(23.2, 18.2, zc + .02, e=1.5); put(sign("IT LEARNED\nTO MOVE LIKE US", .15, 1.7, .52, 1.6, "Blood"), D, (18.6, 20.9, 1.35), (0, 0, .7))
# ---------- nest
for i in range(9):
    a = i / 9 * 6.283 + .3; k = R.uniform(4.4, 6.0); x, y = 24 + math.cos(a) * k, 42 + math.sin(a) * k * .9
    if any(math.hypot(x - q, y - w) < 2.2 for q, w in ((19, 45.5), (25.5, 36), (18.4, 39.4))): continue
    s = R.uniform(.8, 1.35); g(R.choice(P["cr"]), x, y, sc=s); MK["glows"].append([x, y, floor(x, y) + .6, "red", s * .8])
for i in range(8): a = R.uniform(0, 6.3); k = R.uniform(1.5, 4.8); x, y = 24 + math.cos(a) * k, 42 + math.sin(a) * k; z = ceil(x, y, 2); put(P["cocoon"], D, (x, y, z - .2), (0, 0, a), R.uniform(.7, 1.15), col=False)
for i in range(6): a = R.uniform(0, 6.3); g(P["ribs"], 24 + math.cos(a) * R.uniform(1.2, 3.8), 42 + math.sin(a) * R.uniform(1.2, 3.6), col=False, sc=R.uniform(.9, 1.4))
for i in range(30): a = R.uniform(0, 6.3); k = R.uniform(.2, 3.6); g(P["bone"], 24 + math.cos(a) * k, 42 + math.sin(a) * k, col=False, sc=R.uniform(.8, 1.4), tilt=(0, R.uniform(-.3, .3)))
for i in range(9): a = R.uniform(0, 6.3); k = R.uniform(.5, 3); g(P["skull"], 24 + math.cos(a) * k, 42 + math.sin(a) * k, col=False, sc=R.uniform(.9, 1.2))
slab("NestAltar", 24, 42, .25, 1.0, .4, .5, root=False); MK["gems"].append(["nest", 24, 42, .95]); put(sign("DO NOT ENTER", .19, 1.6, .36, 1.5, "Blood"), D, (14.2, 49.3, 1.25), (0, 0, 1.3)); put(sign("TURN BACK", .2, 1.4, .36, 1.5, "Blood"), D, (27.4, 28.2, 1.25), (0, 0, -.5))

# ---------- scattered boulders + throwable rock spots
for i in range(46):
    n = R.choice(list(ROOMS)); x, y, rx, ry, h = ROOMS[n]; a = R.uniform(0, 6.3); w = wall(x, y, .5, math.cos(a), math.sin(a))
    if not w or math.hypot(w.x - x, w.y - y) > rx * 1.05: continue
    b = PB("Boulder"); s = R.uniform(.25, .75); b.ico(s, 2, (1.2, 1, .8), n=.55, nf=1.3 / s); put(b.mesh(50), D, (w.x, w.y, .1), (0, 0, a))
for n, off in (("lift", [(-1.2, 3.3), (1.9, 2.4)]), ("hub", [(3.2, -3), (-3.4, 2), (1.8, 5)]), ("depot", [(2, 1.5), (-1.5, -2.5)]), ("grotto", [(1, -2.5), (2.8, 2)]), ("shaft", [(-1.5, -2.5), (1.8, 2)]), ("bunks", [(-2, 2.6), (2.4, 2.2)]), ("nest", [(-3.5, 1), (2.8, -2.8)])):
    for dx, dy in off: x, y = ROOMS[n][0] + dx, ROOMS[n][1] + dy; MK["rocks"].append([x, y, floor(x, y) + .1])

# ---------- loose game objects
b = PB("ThrowRock"); b.ico(.085, 2, (1.15, 1, .85), n=.5, nf=9); put(b.mesh(40), LIB, (6, -8, 0), name="ThrowRock")
def gem(name, seg, rows, sx=1, sy=1):
    bm = bmesh.new(); rings = []; 
    for r, z, off in rows: rings.append([bm.verts.new((math.cos((i + off) / seg * math.tau) * r * sx, math.sin((i + off) / seg * math.tau) * r * sy, z)) for i in range(seg)] if r > 0 else [bm.verts.new((0, 0, z))])
    for (a, ra), (b_, rb) in zip(zip(rings, rows), zip(rings[1:], rows[1:])):
        if len(a) == 1 or len(b_) == 1:
            o, l = (a[0], b_) if len(a) == 1 else (b_[0], a)
            for i in range(seg): bm.faces.new((l[i], l[(i + 1) % seg], o) if len(b_) == 1 else (l[(i + 1) % seg], l[i], o))
        else:
            for i in range(seg):
                if ra[2] == rb[2]: bm.faces.new((a[i], a[(i + 1) % seg], b_[(i + 1) % seg], b_[i]))
                elif rb[2] > ra[2]: bm.faces.new((a[i], a[(i + 1) % seg], b_[i])); bm.faces.new((a[(i + 1) % seg], b_[(i + 1) % seg], b_[i]))
                else: bm.faces.new((a[i], a[(i + 1) % seg], b_[(i + 1) % seg])); bm.faces.new((a[i], b_[(i + 1) % seg], b_[i]))
    if len(rings[-1]) > 1: bm.faces.new(rings[-1])
    if len(rings[0]) > 1: bm.faces.new(rings[0][::-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bm.verts.index_update(); b = PB(name); b.add(bm, "Gem"); return b.mesh(1)
G = [gem("Gem_hub", 10, [(0, -.17, 0), (.15, .02, .5), (.15, .04, .5), (.115, .085, 0), (.075, .1, .5)]), gem("Gem_depot", 4, [(.02, -.16, .5), (.09, -.08, .5), (.13, .0, .5), (.13, .03, .5), (.09, .08, .5)], 1.05, 1.35),
     gem("Gem_grotto", 6, [(0, -.22, 0), (.085, -.08, 0), (.1, .08, 0), (0, .2, 0)]), gem("Gem_shaft", 8, [(0, -.17, 0), (.12, -.02, 0), (.14, .03, .5), (.09, .09, 0)], .8, 1.25),
     gem("Gem_bunks", 3, [(.02, -.13, 0), (.15, .0, 0), (.15, .03, 0), (.1, .08, 0)]), gem("Gem_nest", 12, [(0, -.2, 0), (.1, -.1, .5), (.155, .02, 0), (.12, .09, .5), (0, .13, 0)])]
for i, m in enumerate(G): put(m, LIB, (7 + i * .6, -8, 0), name=m.name)
json.dump(MK, open(ROOT + "/blender/markers.json", "w"))
result = {"objects": len(D.objects), "tris": sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in D.objects), "gems": MK["gems"], "lanterns": len(MK["lanterns"]), "glows": len(MK["glows"])}
