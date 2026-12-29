// The Hollow: blind. Hunts by sound. Moves on its knuckles, same as you.
import * as THREE from 'three';
const V3 = THREE.Vector3, UP = new V3(0, 1, 0), DOWN = new V3(0, -1, 0), clamp = THREE.MathUtils.clamp, damp = (k, dt) => 1 - Math.exp(-k * dt), rnd = (a, b) => a + Math.random() * (b - a);
const _a = new V3(), _b = new V3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();

export class Nav { // walkable grid sampled from the cave itself
  constructor(col, r = .46) {
    this.s = .5; this.x0 = -36; this.z0 = -58; this.w = 142; this.h = 134; const N = this.w * this.h; this.y = new Float32Array(N).fill(NaN); this.near = new Uint8Array(N); const p = new V3();
    for (let j = 0; j < this.h; j++) for (let i = 0; i < this.w; i++) {
      p.set(this.x0 + i * this.s, 1.15, this.z0 + j * this.s); const f = col.ray(p, DOWN, 3); if (!f || f.face.normal.y < .6 || f.point.y > .7 || f.point.y < -.6) continue; const up = col.ray(p, UP, 30); if (!up || up.face.normal.y > 0 || up.point.y - f.point.y < 1.95) continue;
      const y = f.point.y; p.y = y + r + .32; if (col.touch(p, r) > .02) continue; p.y = y + 1.35; if (col.touch(p, r * .8) > .02) continue; this.y[j * this.w + i] = y;
    }
    // keep only the region connected to the hub
    const seed = this.cell(new V3(3.6, 0, -23)), ok = new Uint8Array(N), st = [seed]; ok[seed] = 1; while (st.length) { const c = st.pop(); this.nb(c, n => { if (!ok[n]) { ok[n] = 1; st.push(n); } }); } this.cells = [];
    for (let i = 0; i < N; i++) if (!ok[i]) this.y[i] = NaN; else this.cells.push(i);
    for (const c of this.cells) { let k = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (isNaN(this.y[c + j * this.w + i])) k++; this.near[c] = k; }
    this.g = new Float32Array(N); this.from = new Int32Array(N); this.mark = new Uint32Array(N); this.run = 0;
  }
  nb(c, fn) { const w = this.w; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { if (!i && !j) continue; const n = c + j * w + i; if (n < 0 || n >= this.y.length || isNaN(this.y[n]) || Math.abs(this.y[n] - this.y[c]) > .45) continue; if (i && j && (isNaN(this.y[c + i]) || isNaN(this.y[c + j * w]))) continue; fn(n, i && j ? 1.414 : 1); } }
  pos(c, out = new V3()) { return out.set(this.x0 + (c % this.w) * this.s, this.y[c], this.z0 + ((c / this.w) | 0) * this.s); }
  cell(p) { // nearest walkable cell
    const i = Math.round((p.x - this.x0) / this.s), j = Math.round((p.z - this.z0) / this.s); for (let r = 0; r < 26; r++) { let best = -1, bd = 1e9; for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue; const x = i + a, y = j + b; if (x < 0 || y < 0 || x >= this.w || y >= this.h) continue; const c = y * this.w + x; if (isNaN(this.y[c])) continue; const d = a * a + b * b; if (d < bd) { bd = d; best = c; } } if (best >= 0) return best; } return this.cells ? this.cells[0] : 0;
  }
  floor(p) { const c = this.cell(p); return this.y[c]; }
  clear(a, b) { const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(d / .25); for (let k = 0; k <= n; k++) { const t = n ? k / n : 0, i = Math.round((a.x + (b.x - a.x) * t - this.x0) / this.s), j = Math.round((a.z + (b.z - a.z) * t - this.z0) / this.s); if (isNaN(this.y[j * this.w + i])) return false; } return true; }
  path(from, to) {
    const S = this.cell(from), T = this.cell(to), w = this.w, tx = T % w, ty = (T / w) | 0, run = ++this.run, heap = [[0, S]], g = this.g; this.mark[S] = run; g[S] = 0; this.from[S] = -1; const H = c => Math.hypot(c % w - tx, ((c / w) | 0) - ty);
    const push = e => { heap.push(e); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } }, pop = () => { const t = heap[0], e = heap.pop(); if (heap.length) { heap[0] = e; let i = 0; for (; ;) { let l = i * 2 + 1; if (l >= heap.length) break; if (l + 1 < heap.length && heap[l + 1][0] < heap[l][0]) l++; if (heap[i][0] <= heap[l][0]) break; [heap[l], heap[i]] = [heap[i], heap[l]]; i = l; } } return t; };
    let found = false; while (heap.length) { const [, c] = pop(); if (c === T) { found = true; break; } this.nb(c, (n, d) => { const k = g[c] + d + this.near[n] * .12; if (this.mark[n] !== run || k < g[n] - 1e-4) { this.mark[n] = run; g[n] = k; this.from[n] = c; push([k + H(n), n]); } }); }
    if (!found) return []; const out = []; for (let c = T; c >= 0; c = this.from[c]) out.push(this.pos(c)); out.reverse();
    const sm = [out[0]]; let i = 0; while (i < out.length - 1) { let k = Math.min(out.length - 1, i + 24); while (k > i + 1 && !this.clear(out[i], out[k])) k--; sm.push(out[k]); i = k; } return sm;
  }
  length(p) { let L = 0; for (let i = 1; i < p.length; i++) L += p[i].distanceTo(p[i - 1]); return L; }
}

export class Monster {
  constructor(game, beast, clips) {
    this.game = game; this.nav = new Nav(game.col); this.o = new THREE.Group(); this.tilt = new THREE.Group(); this.o.add(this.tilt); this.tilt.add(beast); game.scene.add(this.o); this.mix = new THREE.AnimationMixer(beast); this.act = {}; for (const c of clips) { const a = this.act[c.name] = this.mix.clipAction(c); if (c.name === 'Listen' || c.name === 'Scare') { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; } }
    this.head = null; beast.traverse(b => { if (b.isBone && b.name === 'head') this.head = b; }); this.pos = new V3(); this.vel = 0; this.yaw = 0; this.path = []; this.state = 'sleep'; this.t = 0; this.alert = 0; this.target = new V3(); this.heardAt = -99; this.climb = 0; this.gems = 0; this.rage = false; this.cur = null; this.stepT = 0; this.breathT = 0; this.repath = 0; this.lostAt = -99; this.stuck = 0; this.headPos = new V3(); this.eye = new THREE.PointLight(0xff2020, 0, 6, 1.6); this.eye.position.set(0, 1.9, 1.5); this.o.add(this.eye);
    this.place(new V3(24, 0, -44.5)); this.play('Idle', 0);
  }
  place(p) { const c = this.nav.cell(p); this.nav.pos(c, this.pos); this.o.position.copy(this.pos); this.path = []; this.climb = 0; this.vel = 0; }
  reset(state) { // back to its lair, whatever it was doing
    this.mix.stopAllAction(); this.cur = null; this.tilt.quaternion.identity(); this.o.visible = true; this.rage = false; this.alert = 0; this.heardAt = -99; this.pause = 0; this.wait = 0; this.next = null; this.t = 0; this.yaw = 2.6; this.place(new V3(24, 0, -44.5)); this.state = 'x'; this.play('Idle', 0); if (state === 'sleep') this.state = 'sleep'; else this.set(state);
  }
  play(n, fade = .25, rate = 1) { const a = this.act[n]; if (!a) return; a.timeScale = rate; if (this.cur === n) return; const p = this.act[this.cur]; this.cur = n; a.reset(); a.timeScale = rate; a.fadeIn(fade).play(); p && p.fadeOut(fade); }
  go(p) { this.path = this.nav.path(this.pos, p); while (this.path.length > 1 && (this.nav.clear(this.pos, this.path[1]) || Math.hypot(this.path[0].x - this.pos.x, this.path[0].z - this.pos.z) < .4)) this.path.shift(); this.repath = this.state === 'hunt' ? .3 : 1.2; }
  set(s) { if (this.state === s) return; const was = this.state; this.state = s; this.t = 0; const A = this.game.audio, G = this.game;
    if (s === 'hunt') { if (was !== 'hunt') { A.screech(this.headPos, 1); G.onHunt(true); } this.repath = 0; } else if (was === 'hunt') G.onHunt(false);
    if (s === 'listen') { this.path = []; this.play('Listen', .12); A.click3(this.headPos); } if (s === 'wander') this.pick(); if (s === 'search') this.searchN = 3;
  }
  pick() { const P = this.game.player.head, near = Math.random() < (this.game.time - this.lostAt < 18 ? .1 : .38 + this.gems * .06); let best = null, bs = -1e9; for (let i = 0; i < 26; i++) { const c = this.nav.cells[(Math.random() * this.nav.cells.length) | 0], p = this.nav.pos(c), dp = Math.hypot(p.x - P.x, p.z - P.z), dm = p.distanceTo(this.pos); const s = (near ? -Math.abs(dp - 9) : Math.min(dm, 26) * .5) - this.nav.near[c] * 1.5 + Math.random() * 4 - (Math.hypot(p.x, p.z) < 8 ? 14 : 0); if (s > bs) { bs = s; best = p; } } this.go(best); }
  wake(state = 'wander') { if (this.state === 'sleep') { this.set(state); } }
  hear(p, radius) {
    if (this.state === 'sleep' || this.state === 'dead' || this.state === 'out') return 0; const d = p.distanceTo(this.pos), wall = d > 7 && !this.game.col.sees(_a.copy(this.headPos), _b.copy(p).setY(p.y + .25)) ? .8 : 1, R = radius * (1 + this.gems * .06) * wall * this.game.ears(); if (d > R) return 0; const s = 1 - d / R, now = this.game.time;
    this.alert += .28 + s * .9; this.heardAt = now; this.target.copy(p);
    if (this.state === 'hunt') { this.repath = Math.min(this.repath, .08); } else if (s > .5 || this.alert > 1.35) this.set('hunt'); else if (this.state !== 'investigate') { if (this.state !== 'listen') this.set('listen'); this.next = 'investigate'; } else this.repath = Math.min(this.repath, .15);
    return s;
  }
  update(dt) {
    const G = this.game, P = G.player.head, now = G.time; this.t += dt; this.repath -= dt; this.mix.update(dt); if (this.head) this.head.getWorldPosition(this.headPos); else this.headPos.copy(this.pos).setY(this.pos.y + 1.8); if (this.state === 'dead' || this.state === 'out') return;
    this.alert = Math.max(0, this.alert - dt * (this.state === 'hunt' ? .1 : .13)); let speed = 0; const flat = Math.hypot(P.x - this.pos.x, P.z - this.pos.z), quiet = now - this.heardAt;
    if (this.state === 'sleep') { this.play('Idle'); this.breathe(dt); this.pose(dt, 0); return; }
    if (this.rage && this.state !== 'hunt') { this.target.copy(P); this.heardAt = now; this.set('hunt'); } if (this.rage && quiet > 2.5) { this.heardAt = now - .5; this.target.copy(P); }
    switch (this.state) {
      case 'wander': speed = 1.45 + this.gems * .12; if (!this.path.length) { if (this.t > this.wait) { this.wait = 0; this.pick(); } else if (!this.wait) { this.wait = this.t + rnd(1.5, 4.5); } speed = 0; } break;
      case 'listen': if (this.t > 1.5) this.set(this.next || 'wander'); break;
      case 'investigate': speed = 3.1 + this.gems * .12; if (this.repath <= 0) this.go(this.target); if (!this.path.length || Math.hypot(this.target.x - this.pos.x, this.target.z - this.pos.z) < 1.3) { this.next = 'search'; this.set('listen'); } break;
      case 'search': speed = 2.1; if (!this.path.length) { if (this.searchN-- <= 0) { this.lostAt = now; this.set('wander'); } else if (Math.random() < .45 && this.t > .5) { this.next = 'search2'; this.play('Listen', .15); this.path = []; this.pause = 1.3; } const q = _a.copy(this.target); q.x += rnd(-5, 5); q.z += rnd(-5, 5); this.go(q.clone()); } break;
      case 'search2': this.set('search'); break;
      case 'hunt': speed = (this.rage ? 5.5 : 5.1) + this.gems * .06; if (quiet < 1.1 && flat < 9) this.target.copy(P); if (this.repath <= 0) this.go(this.target);
        if (quiet > (this.rage ? 99 : 3.2) && (!this.path.length || Math.hypot(this.target.x - this.pos.x, this.target.z - this.pos.z) < 1.4)) { this.alert = .5; this.next = 'search'; this.searchN = 3; this.set('listen'); } break;
    }
    speed *= this.game.pace(); if (this.pause > 0) { this.pause -= dt; speed = 0; }
    // move along the path
    let moved = 0; if (speed && this.path.length) { let left = speed * dt; const t = this.path[0]; _a.copy(t).sub(this.pos).setY(0); const L = _a.length(); if (L < .28) this.path.shift(); else { const want = Math.atan2(_a.x, _a.z); let dy = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)); this.yaw += clamp(dy, -dt * 6.5, dt * 6.5); const align = clamp(1.25 - Math.abs(dy) * .7, .15, 1); this.vel += (speed * align - this.vel) * damp(5, dt); left = this.vel * dt; this.pos.addScaledVector(_a.divideScalar(L), Math.min(left, L)); moved = this.vel; } } else { this.vel *= Math.exp(-8 * dt); if (this.state === 'hunt' && flat < 5 && quiet < 1.5) { const w = Math.atan2(P.x - this.pos.x, P.z - this.pos.z); this.yaw += clamp(Math.atan2(Math.sin(w - this.yaw), Math.cos(w - this.yaw)), -dt * 5, dt * 5); } }
    const fl = this.nav.floor(this.pos), hunting = this.state === 'hunt', above = P.y - fl; // it can climb. slowly.
    const reach = hunting && flat < 2.9 && quiet < 5 && above > 2.0; const goal = reach ? above - 1.35 : 0; this.climb += clamp(goal - this.climb, -dt * 7, dt * (1.15 + this.gems * .1)); this.climb = Math.max(0, this.climb); this.pos.y += (fl - this.pos.y) * damp(9, dt);
    if (this.climb > .15) this.play('Walk', .2, 1.5); else if (moved > 3.4) this.play('Run', .2, moved / 5.4); else if (moved > .25) this.play('Walk', .25, clamp(moved / 1.12, .6, 2.3)); else if (this.state !== 'listen' && !(this.pause > 0)) this.play('Idle', .35);
    this.pose(dt, moved); this.steps(dt, moved); this.breathe(dt);
    // touch
    const mx = this.headPos.x - P.x, my = this.headPos.y - P.y, mz = this.headPos.z - P.z, hd = Math.hypot(mx, my, mz), body = Math.hypot(P.x - this.pos.x, P.z - this.pos.z), dy = P.y - (this.pos.y + this.climb), R = hunting ? 1.05 : .55; if ((hd < R || (body < (hunting ? .95 : .72) && dy > -.4 && dy < 2.3)) && G.canDie()) G.caught();
  }
  pose(dt) { this.o.position.set(this.pos.x, this.pos.y + this.climb, this.pos.z); this.o.quaternion.slerp(_q.setFromAxisAngle(UP, this.yaw), damp(14, dt)); const up = clamp(this.climb / 1.2, 0, 1) * -1.15; this.tilt.quaternion.slerp(_q2.setFromAxisAngle(_a.set(1, 0, 0), up), damp(6, dt)); this.eye.intensity = this.state === 'hunt' ? 5 : 1.6; }
  steps(dt, v) { if (v < .3 && this.climb < .2) return; this.stepT -= dt * Math.max(v, 1.4); if (this.stepT <= 0) { this.stepT = v > 3.4 ? .85 : .55; this.game.audio.beastStep(this.pos, v > 3.4 ? 1 : .55); this.game.shake(this.pos, v > 3.4 ? .5 : .2); } }
  breathe(dt) { this.breathT -= dt; if (this.breathT <= 0) { const h = this.state === 'hunt'; this.breathT = h ? rnd(.7, 1.1) : rnd(2.4, 4); this.game.audio.breath(this.headPos, h ? 1 : .6, h); } }
  lunge(cam, dir) { // jump-scare: put its face exactly in front of yours
    this.state = 'dead'; this.mix.stopAllAction(); this.cur = null; this.tilt.quaternion.identity(); this.play('Scare', 0, 1.15); this.mix.update(.32); this.yaw = Math.atan2(-dir.x, -dir.z); this.o.quaternion.setFromAxisAngle(UP, this.yaw); this.scareCam = cam; this.scareDir = dir.clone(); this.eye.intensity = .5; this.holdFace(1);
  }
  holdFace(k) { this.o.position.set(0, 0, 0); this.o.updateMatrixWorld(true); this.head.getWorldPosition(_a); _b.copy(this.scareCam).addScaledVector(this.scareDir, .98 + .75 * k).add(new V3(0, -.10, 0)); this.o.position.copy(_b.sub(_a)); this.o.updateMatrixWorld(true); }
}
