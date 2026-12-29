"""Generates the tileable textures used by the game (run inside Blender)."""
import bpy, numpy as np, os
OUT = os.path.join(ROOT, "game", "assets", "tex"); os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(7)

def spec(n, beta, ax=1.0, ay=1.0, lo=0.0):
    f = np.fft.fft2(rng.standard_normal((n, n)))
    fx = np.fft.fftfreq(n)[None, :] * n * ax; fy = np.fft.fftfreq(n)[:, None] * n * ay
    r = np.sqrt(fx**2 + fy**2); r[0, 0] = 1
    a = r ** (-beta); a[r < lo] = 0; a[0, 0] = 0
    h = np.real(np.fft.ifft2(f * a)); h -= h.mean(); return h / h.std()

def worley(n, k):
    p = rng.random((k, 2)); g = (np.arange(n) + .5) / n
    d1 = np.full((n, n), 9.); d2 = np.full((n, n), 9.)
    for px, py in p:
        dx = np.abs(g - px); dx = np.minimum(dx, 1 - dx)[None, :]
        dy = np.abs(g - py); dy = np.minimum(dy, 1 - dy)[:, None]
        d = np.sqrt(dx**2 + dy**2); m = d < d1
        d2 = np.where(m, d1, np.minimum(d2, d)); d1 = np.where(m, d, d1)
    return d1, d2

def sst(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def normal(h, s):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * s; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * s
    l = np.sqrt(dx**2 + dy**2 + 1)
    return np.stack([-dx / l * .5 + .5, -dy / l * .5 + .5, 1 / l * .5 + .5], -1)

def save(name, rgb, q=88):
    n = rgb.shape[0]; img = bpy.data.images.get(name) or bpy.data.images.new(name, n, n)
    px = np.ones((n, n, 4), np.float32); px[..., :3] = np.clip(rgb, 0, 1)
    img.pixels.foreach_set(px.ravel()); img.update()
    img.filepath_raw = os.path.join(OUT, name + ".jpg"); img.file_format = 'JPEG'; img.save(quality=q)

mix = lambda a, b, t: np.array(a)[None, None] * (1 - t[..., None]) + np.array(b)[None, None] * t[..., None]
N = 1024
# rock: tilted slabs (each worley cell gets its own slope) + strata + grit
def slabs(n, k, warp):
    p = rng.random((k, 2)); sl = rng.normal(0, 1, (k, 2)); lv = rng.normal(0, .35, k); g = (np.arange(n) + .5) / n
    best = np.full((n, n), 9.); out = np.zeros((n, n))
    for (px, py), (sx, sy), l in zip(p, sl, lv):
        dx = (g[None, :] - px + .5) % 1 - .5; dy = (g[:, None] - py + .5) % 1 - .5
        d = np.sqrt(dx**2 + dy**2) + warp; m = d < best
        out = np.where(m, (dx * sx + dy * sy) * np.sqrt(k) * .9 + l, out); best = np.where(m, d, best)
    return out
fb = spec(N, 1.6); wp = spec(N, 1.7) * .02; fine = spec(N, .85, lo=24); strata = spec(N, 1.35, ax=1, ay=.16)
S1 = slabs(N, 26, wp); S2 = slabs(N, 170, wp * .5)
blur = lambda h: (h + np.roll(h, 1, 0) + np.roll(h, -1, 0) + np.roll(h, 1, 1) + np.roll(h, -1, 1)) / 5
h = blur(blur(S1 * 1.5 + S2 * .75)) * 1.3 + fb * .55 + strata * .35 + fine * .16
save("rock_n", normal(h, 2.1))
cav = h - sum(np.roll(np.roll(h, i, 0), j, 1) for i in (-9, 0, 9) for j in (-9, 0, 9)) / 9
t = sst(-1.7, 1.9, fb * .8 + S1 * .5 + fine * .4)
c = mix((.19, .175, .17), (.47, .435, .40), t) * (1 + np.clip(cav, -.5, .4) * .8)[..., None]
rust = sst(.9, 2.2, spec(N, 1.8))[..., None]; c = c * (1 - rust * .4) + np.array((.34, .23, .15)) * rust * .4
save("rock_c", c)
# wood: grain runs along V
g = spec(N, 1.25, ax=1, ay=14); g2 = spec(N, .7, ax=1, ay=30, lo=12); big = spec(N, 1.9)
crack = sst(1.5, 2.3, spec(N, 1.0, ax=1, ay=22, lo=6))
h = g * .5 + g2 * .28 - crack * 2.2
save("wood_n", normal(h, 1.9))
t = sst(-1.8, 1.8, g + g2 * .5)
c = mix((.17, .105, .065), (.47, .33, .215), t) * (1 - crack * .8)[..., None]
c *= (1 - .45 * sst(.2, 1.8, big))[..., None]; save("wood_c", c)
# metal with rust
p = sst(-.2, .7, spec(N, 1.6)); f = spec(N, .8, lo=16); s = spec(N, .6, ax=30, ay=1, lo=10)
save("metal_n", normal(p * .9 + f * .22 * p + s * .05, 1.7))
rc = mix((.20, .085, .04), (.46, .22, .10), sst(-1.6, 1.6, f)); mc = mix((.20, .21, .22), (.34, .35, .36), sst(-2, 2, s))
save("metal_c", mc * (1 - p[..., None]) + rc * p[..., None])
# flesh / hide height map (greyscale)
v1, v2 = worley(N, 420); b1, b2 = worley(N, 50); vein = np.abs(spec(N, 1.7)); vein = 1 - sst(0, .16, vein)
h = sst(0, .03, v2 - v1) * .35 + sst(0, .08, b2 - b1) * .3 + vein * .5 + spec(N, 1.2) * .06
h = (h - h.min()) / (h.max() - h.min()); save("hide_h", np.repeat(h[..., None], 3, -1))
result = {"files": {f: os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT)}}
