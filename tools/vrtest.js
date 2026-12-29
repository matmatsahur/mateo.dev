// Emulated-headset test (localhost + ?emu). Moves fake controllers like real arms and reports what the body does.
const g = window.__hg, d = window.__xr, P = g.player; const raf = () => new Promise(r => requestAnimationFrame(r)), r2 = x => +x.toFixed(2);
export async function enter() { document.querySelector('#vr').click(); const t = performance.now(); while (!(P.vr && g.renderer.xr.isPresenting) && performance.now() - t < 8000) await raf(); for (let i = 0; i < 20; i++) await raf(); return { vr: P.vr, state: g.state, pos: P.body.pos.toArray().map(r2), src: P.xr.map(x => !!x.src) }; }
export const base = { x: 0, y: 1.6, z: 0 };
export function hand(i, x, y, z) { const c = d.controllers[i ? 'right' : 'left']; c.position.set(base.x + x, base.y + y, base.z + z); }
// fn(t) -> [[lx,ly,lz],[rx,ry,rz]] relative to the head, metres
export async function play(sec, fn, each) { const t0 = performance.now(), a = P.body.pos.clone(); let n = 0, top = -9, touch = 0; for (; ;) { const t = (performance.now() - t0) / 1000; if (t > sec) break; const h = fn(t); hand(0, ...h[0]); hand(1, ...h[1]); each && each(t); await raf(); n++; top = Math.max(top, P.body.pos.y); if (P.arms.hands[0].touching || P.arms.hands[1].touching) touch++; } const b = P.body.pos; return { fps: Math.round(n / sec), moved: r2(Math.hypot(b.x - a.x, b.z - a.z)), dy: r2(b.y - a.y), top: r2(top), end: b.toArray().map(r2), vel: r2(P.body.vel.length()), touching: r2(touch / n) }; }
export const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const track = keys => t => { for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) return lerp(keys[i - 1].slice(1), keys[i].slice(1), (t - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0])); return keys.at(-1).slice(1); };
// Everything a headset does to a game besides playing it: menu button, recentre, taking it off, leaving, coming back.
const wait = async n => { for (let i = 0; i < n; i++) await raf(); }, view = () => { const f = P.fwd(P.head.clone()); return Math.round(Math.atan2(-f.x, -f.z) * 57.3); };
const still = () => { for (const i of [0, 1]) hand(i, i ? .25 : -.25, -.3, -.4); };
export async function headset() {
  const o = {}, s0 = g.renderer.info.programs.length; g.god = true; still(); o.shadersBefore = s0; await enter(); o.shadersAfter = g.renderer.info.programs.length; o.intro = g.pm.visible; o.facing = view();
  // turned 90 degrees in the room, then wake up: must still face the tunnel
  const q = d.quaternion.clone ? d.quaternion.clone() : null; d.quaternion.set(0, Math.SQRT1_2, 0, Math.SQRT1_2); await wait(5); o.facingTurned = view(); g.state = 'dead'; g.deadT = 3; g.vrTrigger(); await wait(5); o.facingAfterWake = view(); d.quaternion.set(0, 0, 0, 1); await wait(5);
  // Quest menu
  g.monster.wake('wander'); await wait(10); const t0 = g.time; d.updateVisibilityState('visible-blurred'); await wait(15); const t1 = g.time; await wait(30); o.heldStill = g.time === t1; d.updateVisibilityState('visible'); await wait(10); o.resumed = g.time > t1;
  // recentre / headset picked up 2 m away
  const a = P.body.pos.clone(); d.position.set(base.x + 2, base.y, base.z + 1); base.x += 2; base.z += 1; still(); await wait(10); o.recentreMoved = r2(P.body.pos.distanceTo(a)); 
  // turning
  for (const m of ['45', '30', 'smooth']) { g.opts.turn = m; const v0 = view(); d.controllers.right.updateAxes('thumbstick', 1, 0); await wait(m === 'smooth' ? 30 : 5); d.controllers.right.updateAxes('thumbstick', 0, 0); await wait(5); o['turn' + m] = (view() - v0 + 540) % 360 - 180; } g.opts.turn = '45';
  // win, then go again without leaving VR
  g.gems.forEach(x => { if (!x.got) g.take(x); }); P.body.pos.set(0, .8, 2.8); P.anchor(P.body.pos); const T0 = performance.now(); while (g.state !== 'won' && performance.now() - T0 < 15000) await raf(); o.won = g.state; const T1 = performance.now(); while (g.wonT < 3.2 && performance.now() - T1 < 9000) await raf(); g.vrTrigger(); await wait(10); o.again = [g.state, g.order.length, P.vr, P.body.pos.toArray().map(r2)];
  // leave and come back
  await g.renderer.xr.getSession().end(); await wait(5); o.left = [g.state, !document.querySelector('#pause').hidden, !document.querySelector('#pause .govr').hidden]; document.querySelector('#pause .govr').click(); const T2 = performance.now(); while (!(P.vr && g.renderer.xr.isPresenting) && performance.now() - T2 < 8000) await raf(); await wait(20); o.back = [g.state, P.vr];
  g.state = 'dead'; g.deadT = 3; await g.renderer.xr.getSession().end(); await wait(5); o.leftDead = !document.querySelector('#dead').hidden; return o;
}
// Climb a wall hand over hand, then pick up a rock and throw it.
export async function arms() {
  const o = {}, V = P.head.constructor, up = track([[0, .1, .15, 0], [.12, .75, .2, 0], [.6, .75, -.6, 0], [.72, .1, -.6, 0], [.9, .1, .15, 0]]); g.god = true; g.monster.state = 'out'; if (!P.vr) await enter(); d.quaternion.set(0, -Math.SQRT1_2, 0, Math.SQRT1_2); still(); await wait(10);
  // arms that feel for the wall: let go and reach up, press, pull down
  for (const [n, x, z] of [['shaft wall', 3, -48], ['hub wall', 5, -22], ['lift room', 1, -1]]) {
    const E = new V(1, 0, 0), c = g.col.ray(new V(x, 1, z), E, 14); P.yaw = -Math.PI / 2; P.spawn(new V(c.point.x - .55, .8, z), P.yaw); await wait(10);
    const keep = [.5, .5], arm = (u, i) => { const h = P.head, y = u < .3 ? -.5 + u / .3 * .9 : u < .4 ? .4 : .4 - (u - .4) / .6 * .9; if (u < .4) { const w = g.col.ray(new V(h.x, h.y + y, h.z + (i ? .18 : -.18)), E, 2), D = w ? w.distance : .8; if (u < .3) keep[i] = D - .15; else if (!P.arms.hands[i].touching) keep[i] = D + .04; } return [Math.min(keep[i], 1.25) - .07, y]; }; // presses once, then only pulls
    o[n] = await play(6, t => { const a = arm(t % 1, 0), b = arm((t + .5) % 1, 1); return [[a[0], a[1], -.18], [b[0], b[1], .18]]; }); }
  P.spawn(new V(0, .8, -9), 0); await wait(15); const J = track([[0, .25, -.3, -.3], [.3, .25, -.45, -.3], [.42, .25, -1.0, -.25], [.6, .25, -.8, -.2], [1.6, .25, -.3, -.3]]); o.jump = await play(1.6, t => { const q = J(t); return [[-q[0], q[1], q[2]], q]; });
  d.quaternion.set(0, 0, 0, 1); still(); await wait(10); const r = g.rocks[0], R = d.controllers.right; P.spawn(new V(r.home.x, r.home.y + .7, r.home.z + .3), 0); await wait(20);
  for (let i = 0; i < 30; i++) { const h = P.head, m = r.mesh.position; hand(1, m.x - h.x, m.y - h.y + .1, m.z - h.z + .07); hand(0, -.3, -.2, -.2); await raf(); } o.reach = r2(P.hands[1].pos.distanceTo(r.mesh.position)); R.updateButtonValue('squeeze', 1); await wait(5); o.held = !!P.held;
  for (let k = 0; k < 20; k++) { hand(1, .25, .1, -.1); await raf(); } for (let k = 0; k < 12; k++) { hand(1, .25, .1 + k * .01, -.1 - k * .05); await raf(); } R.updateButtonValue('squeeze', 0); await wait(2); o.throwSpeed = r2(r.vel.length()); const a = r.mesh.position.clone(); await wait(120); o.flew = r2(a.distanceTo(r.mesh.position)); o.slow = [g.slow, g.hz]; return o;
}
