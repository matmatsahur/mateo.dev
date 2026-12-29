// The player: ape hands, PC controls (WASD bounding + mouse-drag climbing) and VR controls (your real arms).
import * as THREE from 'three';
import { ApeBody, GorillaArms, HAND_R, REACH, G } from './physics.js';
const V3 = THREE.Vector3, UP = new V3(0, 1, 0), Q = THREE.Quaternion, clamp = THREE.MathUtils.clamp;
const _a = new V3(), _b = new V3(), _c = new V3(), _m = new THREE.Matrix4(), _q = new Q(), _q2 = new Q();
const damp = (k, dt) => 1 - Math.exp(-k * dt);

class HandView {
  constructor(side, parts, scene) {
    this.side = side; this.g = new THREE.Group(); const f = side < 0 ? -1 : 1;
    this.open = parts.Hand_Open.clone(); this.fist = parts.Hand_Fist.clone(); this.up = parts.Arm_Upper.clone(); this.fore = parts.Arm_Fore.clone();
    for (const h of [this.open, this.fist]) { h.position.set(0, 0, 0); h.scale.set(1.18 * f, 1.18, 1.18); this.g.add(h); }
    this.fist.visible = false; scene.add(this.g, this.up, this.fore); this.pos = new V3(); this.quat = new Q(); this.plant = null; this.n = new V3(0, 1, 0); this.t = 0;
    for (const o of [this.open, this.fist, this.up, this.fore]) o.traverse(m => { m.frustumCulled = false; });
  }
  show(v) { this.g.visible = this.up.visible = this.fore.visible = v; }
  // palm lies on a surface with normal n, fingers towards f
  flat(n, f, out) { _c.copy(f).addScaledVector(n, -f.dot(n)); if (_c.lengthSq() < 1e-4) _c.copy(UP).addScaledVector(n, -UP.dot(n)); _c.normalize(); _a.crossVectors(n, _c.negate()).normalize(); return out.setFromRotationMatrix(_m.makeBasis(_a, n, _c)); }
  draw(shoulder, bodyQuat) {
    this.g.position.copy(this.pos); this.g.quaternion.copy(this.quat);
    const w = _a.set(0, .004, .10).applyQuaternion(this.quat).add(this.pos), S = shoulder, d = _b.copy(w).sub(S); let L = d.length(); const U = Math.max(.34, L * .52), F = Math.max(.32, L * .5);
    d.normalize(); const x = clamp((L * L + U * U - F * F) / (2 * L), -U, U), h = Math.sqrt(Math.max(0, U * U - x * x));
    const out = _c.set(this.side * .85, -.45, .35).applyQuaternion(bodyQuat); out.addScaledVector(d, -out.dot(d)).normalize();
    const el = new V3().copy(S).addScaledVector(d, x).addScaledVector(out, h);
    this.up.position.copy(S); this.up.scale.set(1.15, 1.15, U); this.up.lookAt(el); this.fore.position.copy(el); this.fore.scale.set(1.1, 1.1, el.distanceTo(w)); this.fore.lookAt(w);
  }
}

export class Player {
  constructor(game) {
    const { col, scene, camera, parts } = game; this.game = game; this.col = col; this.camera = camera; this.body = new ApeBody(col); this.arms = new GorillaArms(this.body);
    this.rig = new THREE.Group(); scene.add(this.rig); this.rig.add(camera); this.hands = [new HandView(-1, parts, scene), new HandView(1, parts, scene)];
    this.yaw = Math.PI; this.pitch = 0; this.key = {}; this.grab = [null, null]; this.want = new V3(); this.look = [0, 0]; this.step = 0; this.stride = 0; this.frozen = true; this.jumpBuf = 0; this.wallCd = 0; this.sens = 1; this.loud = 0; this.held = null; this.camY = 0; this.roll = 0; this.steps = 0;
    this.head = new V3(); this.vr = false; this.xr = [0, 1].map(() => ({ grip: null, ray: null, src: null, pos: new V3(), quat: new Q(), hist: [], squeeze: false })); this.turnReady = true; this.lampBtn = false;
  }
  spawn(p, yaw = 0) {
    this.body.pos.copy(p); this.body.vel.set(0, 0, 0); this.yaw = yaw; this.pitch = 0; this.grab = [null, null]; this.arms.reset(); this.camY = p.y; if (this.held) this.drop();
    if (this.vr) { this.placeRig(p); } else { this.rig.position.set(0, 0, 0); this.rig.quaternion.identity(); this.syncCam(1); }
    this.hands.forEach((h, i) => { h.pos.copy(p).add(_a.set(i ? .3 : -.3, -.3, 0)); h.plant = null; });
  }
  placeRig(p) { const e = new THREE.Euler().setFromQuaternion(this.camera.quaternion, 'YXZ'); this.rig.quaternion.setFromAxisAngle(UP, this.yaw - e.y); this.anchor(p); } // look towards yaw however you are standing in your room
  anchor(p) { this.rig.position.copy(p).sub(_a.copy(this.camera.position).applyQuaternion(this.rig.quaternion)); this.rig.updateMatrixWorld(true); this.arms.reset(); }
  fwd(out) { return out.set(0, 0, -1).applyQuaternion(this.vr ? this.camera.getWorldQuaternion(_q) : this.camera.quaternion); }
  noise(pos, radius, kind) { this.loud = Math.max(this.loud, Math.min(1, radius / 16)); this.game.noise(pos, radius, kind); }
  slap(i, pos, strength, kind) { this.game.audio.slap(pos, strength, kind); this.game.dust(pos, strength); if (this.vr) { const s = this.xr[i].src, a = s && s.gamepad && s.gamepad.hapticActuators && s.gamepad.hapticActuators[0]; a && a.pulse && a.pulse(clamp(.15 + strength * .75, 0, 1), 28 + strength * 45); } }

  // ------------------------------------------------------------------ PC
  mouse(dx, dy) {
    const s = .0021 * this.sens; if (this.frozen) return;
    if ((this.grab[0] || this.grab[1]) && !this.key.ShiftLeft && !this.key.ShiftRight) {
      const r = _a.set(1, 0, 0).applyQuaternion(this.camera.quaternion), u = _b.set(0, 1, 0).applyQuaternion(this.camera.quaternion); this.want.addScaledVector(r, -dx * .0046 * this.sens).addScaledVector(u, dy * .0046 * this.sens); this.yaw -= dx * s * .12;
    } else { this.yaw -= dx * s; this.pitch = clamp(this.pitch - dy * s, -1.5, 1.5); }
  }
  grabStart(i) {
    if (this.frozen || this.vr || this.held && i === 1) { if (this.held && i === 1 && !this.frozen) this.throwRock(); return; }
    const b = this.body, f = this.fwd(new V3()), h = this.col.ray(b.pos, f, REACH + .25); let p, n, kind = 0;
    if (h) { p = h.point.clone(); n = h.face.normal.clone(); if (n.dot(f) > 0) n.negate(); kind = this.col.kindAt(h); }
    else { const probe = _a.copy(b.pos).addScaledVector(f, .95), r = this.col.bvh.closestPointToPoint(probe, {}, 0, .62); if (!r) { this.hands[i].reach = { p: probe.clone(), t: .22 }; return; } p = r.point.clone(); n = _b.copy(b.pos).sub(p).normalize().clone(); }
    if (!this.grab[0] && !this.grab[1]) this.want.copy(b.pos);
    this.grab[i] = { p: p.addScaledVector(n, HAND_R * .8), n, t: 0 }; const sp = clamp(b.vel.length() / 7, .08, 1); this.slap(i, p, .25 + sp * .5, kind); this.noise(p, 3 + 7 * sp, 'grab');
  }
  grabEnd(i) {
    if (!this.grab[i]) return; this.grab[i] = null; if (this.grab[0] || this.grab[1]) { this.want.copy(this.body.pos); return; }
    const v = this.body.average(_a); if (v.length() > .8) { v.multiplyScalar(1.3); v.y += .7; const s = v.length(); if (s > 8) v.multiplyScalar(8 / s); this.body.vel.copy(v); this.noise(this.body.pos, 4 + s * .8, 'fling'); this.game.audio.whoosh(this.body.pos, s / 8); } else this.body.vel.multiplyScalar(.3);
  }
  plantHand(i, speed) {
    const b = this.body, s = i ? 1 : -1, y = this.yaw, r = _a.set(Math.cos(y), 0, -Math.sin(y)); const o = _b.copy(b.pos).addScaledVector(r, s * .27); o.x += b.vel.x * .13 - Math.sin(y) * .16; o.z += b.vel.z * .13 - Math.cos(y) * .16; o.y += .1;
    const h = this.col.ray(o, _c.set(0, -1, 0), 1.5), H = this.hands[i]; if (!h) { H.plant = null; return 0; }
    H.plant = { p: h.point.clone().add(_c.set(0, .035, 0)), n: h.face.normal.clone(), t: 0 }; if (H.plant.n.y < 0) H.plant.n.negate(); return this.col.kindAt(h);
  }
  mantle(wish) { // ledge in front of the chest: both palms on the edge and heave
    const b = this.body, o = _a.copy(b.pos).addScaledVector(wish, .55); o.y += .85; if (this.col.touch(o, .12) > 0 || !this.col.sees(b.pos, o)) return; const h = this.col.ray(o.clone(), _c.set(0, -1, 0), 1.7); if (!h || h.face.normal.y < .55) return;
    const top = h.point.y, up = top + .8 - b.pos.y; if (up < .1 || up > 1.55) return; this.wallCd = .45; b.vel.y = Math.max(b.vel.y, Math.sqrt(2 * G * up)); b.vel.addScaledVector(wish, .8); const r = new V3(-wish.z, 0, wish.x);
    for (const i of [0, 1]) this.hands[i].plant = { p: h.point.clone().addScaledVector(r, i ? .2 : -.2).addScaledVector(wish, -.12).add(_c.set(0, .035, 0)), n: h.face.normal.clone(), t: -.14 }; this.slap(0, h.point, .45, this.col.kindAt(h)); this.noise(h.point, 8, 'mantle');
  }
  updatePC(dt) {
    const b = this.body, k = this.key, v = b.vel; b.tick(dt); const soft = k.ShiftLeft || k.ShiftRight || k.ControlLeft;
    const ix = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0), iz = (k.KeyS || k.ArrowDown ? 1 : 0) - (k.KeyW || k.ArrowUp ? 1 : 0), sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    const wish = new V3(ix * cy + iz * sy, 0, -ix * sy + iz * cy); if (wish.lengthSq() > 1) wish.normalize(); const moving = wish.lengthSq() > .01; this.jumpBuf = Math.max(0, this.jumpBuf - dt); this.wallCd -= dt;
    const holding = this.grab[0] || this.grab[1];
    if (this.frozen) { v.x *= .8; v.z *= .8; v.y -= G * dt; b.move(_a.copy(v).multiplyScalar(dt), true); }
    else if (holding) {
      const f = this.fwd(_b); if (iz) this.want.addScaledVector(f, -iz * 2.6 * dt); if (ix) this.want.addScaledVector(_c.set(cy, 0, -sy), ix * 2 * dt);
      for (let r = 0; r < 2; r++) for (const g of this.grab) if (g) { const d = _a.copy(this.want).sub(g.p), L = d.length(); if (L > REACH) this.want.copy(g.p).add(d.multiplyScalar(REACH / L)); else if (L < .3) this.want.copy(g.p).add(d.multiplyScalar(.3 / Math.max(L, .01))); }
      if (this.jumpBuf > 0) { this.jumpBuf = 0; this.grab = [null, null]; f.y += .45; v.copy(f.normalize()).multiplyScalar(6.6); this.noise(b.pos, 11, 'leap'); this.slap(0, b.pos, .7, 0); this.game.audio.whoosh(b.pos, .8); }
      else { v.copy(this.want).sub(b.pos).multiplyScalar(17); const s = v.length(); if (s > 8.5) v.multiplyScalar(8.5 / s); const got = b.move(_a.copy(v).multiplyScalar(dt), true); b.record(got, dt); }
    } else {
      const g = b.grounded > 0; const top = soft ? 1.65 : 5.6, acc = g ? 34 : 9; const tx = wish.x * top, tz = wish.z * top;
      if (g || moving) { const dx = tx - v.x, dz = tz - v.z, L = Math.hypot(dx, dz), m = Math.min(L, acc * dt); const over = !g && Math.hypot(v.x, v.z) > top && v.x * tx + v.z * tz > 0; if (L > 1e-4 && !over) { v.x += dx / L * m; v.z += dz / L * m; } }
      if (g && b.impact > 2.6) { const s = clamp((b.impact - 2) / 7, .1, 1); for (const i of [0, 1]) this.plantHand(i); this.slap(0, _a.copy(b.pos).setY(b.pos.y - .6), .35 + s * .65, b.floorKind); this.noise(b.pos, soft ? 4 + 9 * s : 7 + 12 * s, 'land'); this.roll += (this.steps % 2 ? 1 : -1) * .02 * s; }
      if (this.jumpBuf > 0 && g) { this.jumpBuf = 0; b.grounded = 0; const kd = this.plantHand(0); this.plantHand(1); v.y = soft ? 3.6 : 5.7; const h = Math.hypot(v.x, v.z); if (moving) { const bst = Math.min(7.4, h + 1.7) / Math.max(h, .1); v.x *= bst; v.z *= bst; } this.slap(0, _a.copy(b.pos).setY(b.pos.y - .6), soft ? .3 : .85, kd); this.noise(b.pos, soft ? 5 : 14, 'jump'); }
      else if (this.jumpBuf > 0 && b.wall > 0 && this.wallCd < 0) { this.jumpBuf = 0; this.wallCd = .28; const N = b.wallN; v.x = N.x * 3.6 + wish.x * 2.4; v.z = N.z * 3.6 + wish.z * 2.4; v.y = 5.6; const i = (++this.steps) % 2, p = _a.copy(b.pos).addScaledVector(N, -.24).setY(b.pos.y - .15); this.hands[i].plant = { p: p.clone(), n: N.clone(), t: 0 }; this.slap(i, p, .85, 0); this.noise(p, 13, 'wall'); }
      else if (g && moving) {
        const sp = Math.hypot(v.x, v.z); this.stride += sp * dt;
        if (this.stride > (soft ? .62 : .8)) { this.stride = 0; const i = (++this.steps) % 2, kd = this.plantHand(i, sp), p = this.hands[i].plant ? this.hands[i].plant.p : b.pos; if (!soft) v.y = Math.max(v.y, 1.45); this.slap(i, p, soft ? .07 : .5, kd); this.noise(p, soft ? 2 : 13, soft ? 'creep' : 'run'); this.roll += (i ? -1 : 1) * (soft ? .004 : .012); }
      }
      if (!g && moving && b.wall > 0 && this.wallCd < 0 && v.y > -4 && wish.dot(b.wallN) < -.25) this.mantle(wish);
      v.y -= G * dt; b.move(_a.copy(v).multiplyScalar(dt), true); b.record(_a, dt);
    }
    this.syncCam(dt); this.handsPC(dt, soft, moving);
  }
  syncCam(dt) { const b = this.body; this.camY += (b.pos.y - this.camY) * damp(30, dt); if (Math.abs(b.pos.y - this.camY) > .35) this.camY = b.pos.y; this.roll *= Math.exp(-7 * dt); this.camera.position.set(b.pos.x, this.camY, b.pos.z); this.camera.quaternion.setFromEuler(new THREE.Euler(this.pitch, this.yaw, this.roll, 'YXZ')); this.head.copy(b.pos); }
  handsPC(dt, soft, moving) {
    const cam = this.camera, bodyQ = _q2.setFromAxisAngle(UP, this.yaw), t = this.game.time;
    this.hands.forEach((h, i) => {
      const s = i ? 1 : -1, g = this.grab[i]; const tp = new V3(), tq = new Q(); let k = 16; const f = this.fwd(new V3());
      if (h.plant && (h.plant.t += dt) > (soft ? .42 : .20)) h.plant = null; if (h.reach && (h.reach.t -= dt) < 0) h.reach = null;
      if (g) { tp.copy(g.p); h.flat(g.n, Math.abs(g.n.y) > .7 ? f : _a.copy(UP).addScaledVector(f, .25), tq); k = 42; }
      else if (h.plant) { tp.copy(h.plant.p); h.flat(h.plant.n, Math.abs(h.plant.n.y) > .6 ? f : UP, tq); k = soft ? 18 : 40; }
      else if (h.reach) { tp.copy(h.reach.p); tq.copy(cam.quaternion); k = 24; }
      else { const rock = this.held && i === 1; tp.set(s * (rock ? .24 : .30), rock ? -.2 : -.36 + Math.sin(t * 1.7 + i) * .008, rock ? -.42 : -.42).applyQuaternion(_q.setFromEuler(new THREE.Euler(this.pitch * .75, this.yaw, 0, 'YXZ'))).add(cam.position); tq.setFromEuler(new THREE.Euler(this.pitch * .75 - .25, this.yaw + s * .25, s * -.35, 'YXZ')); k = 14; if (moving) { tp.addScaledVector(_a.copy(this.body.vel), .012); } }
      h.pos.lerp(tp, damp(k, dt)); if (h.pos.distanceTo(cam.position) > 2) h.pos.copy(tp); h.quat.slerp(tq, damp(k * .9, dt)); h.fist.visible = !!(this.held && i === 1); h.open.visible = !h.fist.visible;
      h.draw(_a.set(s * .20, -.30, .10).applyQuaternion(bodyQ).add(cam.position).clone(), bodyQ);
    });
    if (this.held) this.held.mesh.position.set(0, -.035, -.09).applyQuaternion(this.hands[1].quat).add(this.hands[1].pos);
  }

  // ------------------------------------------------------------------ VR
  startVR() {
    this.vr = true; const xr = this.game.renderer.xr;
    if (!this.xrInit) { this.xrInit = true; for (let i = 0; i < 2; i++) { const c = xr.getController(i), g = xr.getControllerGrip(i); this.rig.add(c, g); c.addEventListener('connected', e => { const k = e.data.handedness === 'left' ? 0 : e.data.handedness === 'right' ? 1 : i; Object.assign(this.xr[k], { ray: c, grip: g, src: e.data }); }); c.addEventListener('disconnected', () => this.xr.forEach(x => { if (x.ray === c) x.src = null; })); } }
    this.camera.position.set(0, 0, 0); this.camera.quaternion.identity(); this.needPlace = 3; this.arms.reset();
  }
  endVR() { this.vr = false; this.rig.position.set(0, 0, 0); this.rig.quaternion.identity(); this.arms.reset(); this.camY = this.body.pos.y; this.syncCam(1); }
  updateVR(dt) {
    const cam = this.camera; if (this.needPlace > 0) { if (cam.position.lengthSq() > 0 || --this.needPlace === 0) { this.needPlace = 0; this.placeRig(this.body.pos); } else return; }
    const xr = this.game.renderer.xr, fr = xr.getFrame && xr.getFrame(), ref = xr.getReferenceSpace && xr.getReferenceSpace(), vp = fr && ref && fr.getViewerPose(ref);
    if (vp) { const t = vp.transform; cam.position.set(t.position.x, t.position.y, t.position.z); cam.quaternion.set(t.orientation.x, t.orientation.y, t.orientation.z, t.orientation.w); cam.updateMatrix(); } // this frame's pose, not last frame's
    this.rig.updateMatrixWorld(true); const head = new V3().setFromMatrixPosition(cam.matrixWorld);
    if (head.distanceTo(this.body.pos) > .6) { this.anchor(this.body.pos); head.setFromMatrixPosition(cam.matrixWorld); } // recentred, or headset back on: carry on from where the ape is
    const tg = this.xr.map((x, i) => {
      if (x.src && x.grip) { x.pos.setFromMatrixPosition(x.grip.matrixWorld); x.ray.matrixWorld.decompose(_b, x.quat, _c); x.pos.addScaledVector(_a.set(0, 0, -1).applyQuaternion(x.quat), .07); } else { x.pos.copy(head).add(_a.set(i ? .25 : -.25, -.35, -.2).applyQuaternion(this.rig.quaternion)); x.quat.copy(this.rig.quaternion); }
      return x.pos.clone();
    });
    const shift = this.arms.update(dt, head, tg, this.frozen); this.rig.position.add(shift); this.rig.updateMatrixWorld(true); this.head.copy(this.body.pos);
    this.arms.hands.forEach((h, i) => { if (h.slap > .35 && !this.frozen) { const s = clamp(h.slap / 5.5, 0, 1); this.slap(i, h.last, .08 + s * .9, h.kind); this.noise(h.last, 1.5 + 13 * s, 'slap'); } });
    if (this.body.impact > 3 && !this.frozen) { const s = clamp(this.body.impact / 9, 0, 1); this.slap(0, _a.copy(this.head).setY(this.head.y - .6), .3 + s * .5, this.body.floorKind); this.noise(this.head, 5 + 11 * s, 'land'); }
    const yawQ = _q2.setFromAxisAngle(UP, new THREE.Euler().setFromQuaternion(cam.getWorldQuaternion(new Q()), 'YXZ').y);
    this.hands.forEach((h, i) => {
      const a = this.arms.hands[i], x = this.xr[i]; h.pos.copy(a.last); const q = x.quat.clone(); if (a.touching) h.flat(a.n, _a.set(0, 0, -1).applyQuaternion(x.quat).clone(), q); h.quat.slerp(q, damp(a.touching ? 30 : 45, dt)); const holding = this.held && this.held.hand === i; h.fist.visible = !!(x.squeeze || holding); h.open.visible = !h.fist.visible;
      h.draw(_a.set((i ? 1 : -1) * .19, -.26, .06).applyQuaternion(yawQ).add(this.head).clone(), yawQ); if (holding) this.held.mesh.position.set(0, -.035, -.09).applyQuaternion(h.quat).add(h.pos);
      x.hist.push([a.real.clone(), dt]); if (x.hist.length > 7) x.hist.shift();
    });
    this.buttonsVR(dt);
  }
  buttonsVR(dt) {
    for (let i = 0; i < 2; i++) {
      const x = this.xr[i], gp = x.src && x.src.gamepad; if (!gp) continue; const sq = !!(gp.buttons[1] && gp.buttons[1].pressed), tr = !!(gp.buttons[0] && gp.buttons[0].pressed);
      if (sq && !x.squeeze && !this.held && !this.frozen) this.pickRock(this.hands[i].pos, .32, i);
      if (!sq && x.squeeze && this.held && this.held.hand === i) { const H = x.hist, v = new V3(); if (H.length > 2) { let t = 0; for (let j = 1; j < H.length; j++) t += H[j][1]; v.copy(H[H.length - 1][0]).sub(H[0][0]).divideScalar(Math.max(t, .01)); } this.throwRock(v.multiplyScalar(1.5)); }
      x.squeeze = sq; if (tr && !x.trigger) this.game.vrTrigger(i); x.trigger = tr; const btn = !!(gp.buttons[4] && gp.buttons[4].pressed); if (btn && !x.btn) this.game.toggleLamp(); x.btn = btn;
      if (i === 1) { const ax = gp.axes.length > 2 ? gp.axes[2] : gp.axes[0] || 0; const mode = this.game.opts.turn; if (mode === 'smooth') { if (Math.abs(ax) > .25) this.turn(-Math.sign(ax) * (Math.abs(ax) - .25) / .75 * 2 * dt, true); } else if (Math.abs(ax) > .7 && this.turnReady) { this.turnReady = false; this.turn(-Math.sign(ax) * mode * Math.PI / 180); } else if (Math.abs(ax) < .3) this.turnReady = true; }
    }
  }
  turn(a, smooth) { const p = this.head.clone(); this.yaw += a; const d = this.rig.position.clone().sub(p).applyAxisAngle(UP, a); this.rig.quaternion.premultiply(_q.setFromAxisAngle(UP, a)); this.rig.position.copy(p).add(d); this.rig.updateMatrixWorld(true); if (!smooth || !this.arms.hands.some(h => h.touching)) this.arms.hands.forEach(h => { h.last.sub(p).applyAxisAngle(UP, a).add(p); h.touching = false; }); this.body.vel.applyAxisAngle(UP, a); if (smooth) this.body.hist.forEach(h => h[0].applyAxisAngle(UP, a)); else this.body.hist.length = 0; }

  // ------------------------------------------------------------------ rocks
  pickRock(from, dist, hand) { const r = this.game.nearestRock(from, dist); if (!r) return false; this.held = r; r.hand = hand; r.state = 'held'; this.game.audio.click(from); return true; }
  drop() { const r = this.held; this.held = null; r.state = 'fly'; r.vel.set(0, 0, 0); r.armed = false; }
  throwRock(vel) {
    const r = this.held; if (!r) return; this.held = null; r.state = 'fly'; r.armed = true; if (vel) r.vel.copy(vel); else { const f = this.fwd(new V3()); r.mesh.position.copy(this.camera.position).addScaledVector(f, .35); r.vel.copy(f).multiplyScalar(13).addScaledVector(UP, 2).addScaledVector(this.body.vel, .5); this.hands[1].reach = { p: this.camera.position.clone().addScaledVector(f, .95), t: .2 }; }
    if (r.vel.length() > 17) r.vel.setLength(17); this.game.audio.whoosh(r.mesh.position, .5);
  }
  useKey() { if (this.frozen) return; if (this.held) this.throwRock(); else this.pickRock(_a.copy(this.camera.position).addScaledVector(this.fwd(_b), 1), 1.5, 1); }
  update(dt) { this.loud = Math.max(0, this.loud - dt * 1.4); this.vr ? this.updateVR(dt) : this.updatePC(dt); }
}
