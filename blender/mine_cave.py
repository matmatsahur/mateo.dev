"""Builds the cave shell: overlapping volumes -> voxel union -> noise -> flat walkable floor."""
import sys, importlib
exec(open(ROOT + "/blender/lib.py", encoding="utf-8").read(), globals())
exec(open(ROOT + "/blender/layout.py", encoding="utf-8").read(), globals())
import numpy as np
C = coll("Cave", fresh=True); R.seed(3)
bm = bmesh.new()
def ell(c, r, sub=3):
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1, matrix=xf(c, (0, 0, R.random() * 6), r))
for n, (x, y, rx, ry, h) in ROOMS.items():
    ell((x, y, h * .3), (rx, ry, h * .7), 4)
    for i in range(7):   # lumpy alcoves around the rim
        a = i / 7 * math.tau + R.uniform(-.3, .3); k = R.uniform(.66, .84); s = R.uniform(1.6, 2.7)
        ell((x + math.cos(a) * rx * k, y + math.sin(a) * ry * k, R.uniform(.8, h * .42)), (s, s, min(s * 1.05, h * .45)))
def tun(r, pts, z):
    L = sum((V(b) - V(a)).length for a, b in zip(pts, pts[1:])); n = int(L / (r * .42))
    for p in bez([(x, y, z) for x, y in pts], n):
        k = R.uniform(.96, 1.07); ell(p, (r * k, r * k, r * R.uniform(.97, 1.06)), 2 if r > 1 else 2)
for r, p in TUNNELS.values(): tun(r, p, 1.45)
for r, p in CRAWLS.values(): tun(r, p, .72)
me = bpy.data.meshes.new("CaveRaw"); bm.to_mesh(me); bm.free()
o = bpy.data.objects.new("CaveShell", me); C.objects.link(o)
w = bpy.context.window_manager.windows[0]; vl = w.view_layer
md = o.modifiers.new("r", 'REMESH'); md.mode = 'VOXEL'; md.voxel_size = .43; md.use_smooth_shade = True
sm = o.modifiers.new("s", 'SMOOTH'); sm.iterations = 2; sm.factor = .5
vl.update(); m2 = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
o.modifiers.clear(); o.data = m2; m2.name = "CaveShell"; bpy.data.meshes.remove(me)

crawl = [V((q.x, q.y, 0)) for r, p in CRAWLS.values() for q in bez([(x, y, 0) for x, y in p], 40)]
rooms = [(V((x, y, 0)), max(rx, ry)) for x, y, rx, ry, h in ROOMS.values()]
def near_crawl(p):
    q = V((p.x, p.y, 0))
    if any((q - c).length < r * .85 for c, r in rooms): return 0
    return max(0, 1 - min((q - c).length for c in crawl) / 2.2)
nrm = [v.normal.copy() for v in m2.vertices]
for v, n in zip(m2.vertices, nrm):
    p = v.co.copy(); a = .62 * (1 - .82 * near_crawl(p))
    if p.z > .02:
        d = noise.fractal(p * .33, 1, 2, 4) * a + (.5 - abs(noise.noise(p * .62 + V((9, 9, 9))))) * a * .75 - a * .16 + (noise.cell(p * .75) - .5) * a * .34
        k = min(1, p.z / .8); v.co = p + n * d * (.35 + .65 * k)   # +n is outwards: carves deeper
    if v.co.z < .35:
        fl = noise.fractal(V((p.x, p.y, 3)) * .45, 1, 2, 3) * .10
        t = max(0, min(1, v.co.z / .35)); v.co.z = fl if v.co.z < fl else fl + (v.co.z - fl) * (t * .5 + .5)
m2.flip_normals(); m2.shade_smooth(); m2.materials.append(mat("Cave")); m2.update()
o["col"] = True
result = {"verts": len(m2.vertices), "tris": sum(len(p.vertices) - 2 for p in m2.polygons), "dims": list(o.dimensions)}
