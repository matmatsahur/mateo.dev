// Emulated-headset test (localhost + ?emu). Moves fake controllers like real arms and reports what the body does.
const g = window.__hg, d = window.__xr, P = g.player; const raf = () => new Promise(r => requestAnimationFrame(r)), r2 = x => +x.toFixed(2);
export async function enter() { document.querySelector('#vr').click(); const t = performance.now(); while (!(P.vr && g.renderer.xr.isPresenting) && performance.now() - t < 8000) await raf(); for (let i = 0; i < 20; i++) await raf(); return { vr: P.vr, state: g.state, pos: P.body.pos.toArray().map(r2), src: P.xr.map(x => !!x.src) }; }
export const base = { x: 0, y: 1.6, z: 0 };
export function hand(i, x, y, z) { const c = d.controllers[i ? 'right' : 'left']; c.position.set(base.x + x, base.y + y, base.z + z); }
// fn(t) -> [[lx,ly,lz],[rx,ry,rz]] relative to the head, metres
export async function play(sec, fn, each) { const t0 = performance.now(), a = P.body.pos.clone(); let n = 0, top = -9, touch = 0; for (; ;) { const t = (performance.now() - t0) / 1000; if (t > sec) break; const h = fn(t); hand(0, ...h[0]); hand(1, ...h[1]); each && each(t); await raf(); n++; top = Math.max(top, P.body.pos.y); if (P.arms.hands[0].touching || P.arms.hands[1].touching) touch++; } const b = P.body.pos; return { fps: Math.round(n / sec), moved: r2(Math.hypot(b.x - a.x, b.z - a.z)), dy: r2(b.y - a.y), top: r2(top), end: b.toArray().map(r2), vel: r2(P.body.vel.length()), touching: r2(touch / n) }; }
export const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const track = keys => t => { for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) return lerp(keys[i - 1].slice(1), keys[i].slice(1), (t - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0])); return keys.at(-1).slice(1); };
