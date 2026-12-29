// Automatic playtest (localhost only, after /__tools/drive.js). A simple bot plays with the PC controls.
//   climb('hub')        can the route to a high gem really be climbed?
//   run('normal')       a whole game with the thing awake: gems, catches, time, escape
const g = window.__hg, T = window.T, P = g.player, B = P.body, V3 = B.pos.constructor, D = Math.PI / 180, r1 = x => +x.toFixed(1);
const at = (x, y, z) => new V3(x, z, -y); // Blender metres -> game
const ring = (cx, cy, rx, ry, list) => list.map(([a, z]) => at(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, z));
export const ROUTES = {
  hub: [1.25, 2.45, 3.65, 4.85, 6.05, 7.2].map((z, i) => { const a = (-42 - 33 * i) * D, r = 5.5 - .12 * i; return at(Math.cos(a) * r, 22 + Math.sin(a) * r, z); }),
  grotto: ring(-20, 40, 6.3, 6.1, [[2.05, 1.3], [2.55, 2.45], [3.05, 3.6], [3.5, 4.65]]),
  shaft: Array.from({ length: 9 }, (_, i) => { const a = (-60 + 47 * i) * D, z = 1.15 + 1.13 * i; return at(3 + Math.cos(a) * 5, 48 + Math.sin(a) * 5, z + (i % 4 === 2 ? 0 : .15)); }),
};
const step = () => g.tick(1 / 60), flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function* hop(w) { // one ledge to the next: run up, leap, brake in the air so as to land on it
  let t = 0; const from = B.pos.clone(); while (t < 9) {
    const d = flat(B.pos, w), feet = B.pos.y - .66, up = w.y - feet, g0 = B.grounded > 0; if (d < .8 && g0 && Math.abs(up) < .4) return true;
    T.face(w.x, w.z); const to = ((w.x - B.pos.x) * B.vel.x + (w.z - B.pos.z) * B.vel.z) / Math.max(d, .05), air = (B.vel.y + Math.sqrt(Math.max(0, B.vel.y ** 2 - 19.6 * up))) / 9.8;
    T.keys(...(g0 ? (d > .3 ? ['KeyW'] : []) : to * air > d + .1 ? ['KeyS'] : ['KeyW']));
    if (g0 && up > .3 && d < 4.6 && (to > 3 || flat(B.pos, from) > .8)) P.jumpBuf = .14; else if (!g0 && B.wall > 0 && B.vel.y < .5 && up > .2) P.jumpBuf = .14; t += 1 / 60; yield; }
  return false;
}
function* walk(p, creep) { let path = [], re = 0, t = 0; while (t < 90) { if ((re -= 1 / 60) < 0) { path = g.monster.nav.path(B.pos, p); re = .7; } while (path.length > 1 && flat(B.pos, path[0]) < .6) path.shift(); const w = path[0] || p; if (flat(B.pos, p) < 1) return true; T.face(w.x, w.z); const k = creep && creep() ? ['KeyW', 'ShiftLeft'] : ['KeyW']; T.keys(...k); if (B.wall > 0 && Math.hypot(B.vel.x, B.vel.z) < .8 && B.grounded > 0) P.jumpBuf = .14; t += 1 / 60; yield; } return false; }
const drain = (it, stop) => { let r; let n = 0; do { r = it.next(); if (!r.done) { step(); n++; } if (stop && stop()) return { cut: true, n }; } while (!r.done); return { ok: r.value, n }; };
export function climb(name) {
  g.begin(); g.god = true; g.monster.state = 'out'; const W = ROUTES[name], s = W[0], c = g.info.rooms[name].pos, st = new V3(c[0] + (s.x - c[0]) * .5, .8, c[2] + (s.z - c[2]) * .5); T.at(st.x, st.y, st.z); T.run(.3); const out = []; let falls = 0;
  for (let i = 0; i < W.length; i++) { const r = drain(hop(W[i], i)); if (!r.ok) { out.push(`${i} FAIL at ${B.pos.toArray().map(r1)}`); if (B.pos.y < W[i].y - .8 && ++falls > 3) break; T.at(W[i].x, W[i].y + .8, W[i].z); T.run(.3); } else out.push(`${i} ${r1(r.n / 60)}s`); }
  const gem = g.gems.find(q => q.id === name), got = drain(hop(gem.home.clone().setY(W.at(-1).y), 9)); T.keys(); return { name, steps: out, gem: gem.got }; }
export function run(diff = 'normal', vr = false, order = ['hub', 'depot', 'grotto', 'shaft', 'nest', 'bunks']) {
  g.opts.diff = diff; g.begin(); g.god = false; const log = []; let caught = 0, hunts = 0, was = false; const t0 = g.time, N = g.monster.nav, M = g.monster;
  const tick0 = g.tick; const stop = () => { if (g.hunting && !was) hunts++; was = !!g.hunting; return g.state !== 'play' || g.time - t0 > 900; };
  const go = p => drain(walk(p, () => M.state !== 'sleep' && !g.hunting && !M.rage && M.pos.distanceTo(B.pos) < 13), stop);
  while (g.order.length < 6 && g.time - t0 < 900) {
    const id = order.find(k => !g.gems.find(q => q.id === k).got), gem = g.gems.find(q => q.id === id), R = ROUTES[id], r = R ? go(new V3(...g.info.rooms[id].pos).lerp(R[0], .4)) : go(gem.home);
    if (!r.cut) { let ok = true; if (R) for (const w of R) { const h = drain(hop(w), stop); if (h.cut) { ok = false; break; } if (!h.ok) { ok = false; log.push(`${id}: slipped`); break; } } if (ok && g.state === 'play') drain(hop(gem.home.clone().setY(R ? R.at(-1).y : Math.max(0, gem.home.y - .7))), () => stop() || gem.got); if (!gem.got && g.state === 'play' && gem.home.distanceTo(B.pos) < 2.5) { P.jumpBuf = .14; for (let i = 0; i < 40 && !gem.got; i++) step(); } if (gem.got) log.push(`${id} at ${Math.round(g.time - t0)}s`); }
    if (g.state === 'dead') { caught++; log.push(`caught near ${id} at ${Math.round(g.time - t0)}s`); T.keys(); while (g.deadT < 2.5) step(); g.respawn(); if (caught > 8) break; }
  }
  if (g.order.length === 6) { drain(walk(new V3(0, 0, .6)), stop); if (g.state === 'play') { let n = 0; while (g.state === 'play' && n++ < 900) { T.face(0, 2.8); T.keys(...(B.pos.z < 2.6 ? ['KeyW'] : [])); step(); } } if (g.state === 'dead') { caught++; log.push('caught on the way out'); } }
  T.keys(); return { diff, end: g.state, time: Math.round(g.time - t0), caught, hunts, gems: g.order.length, log };
}
