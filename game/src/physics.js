// Sphere-vs-mesh collision on a BVH, plus the arm-driven "gorilla" body used by both PC and VR.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
const V3 = THREE.Vector3;
const _t = new V3(), _n = new V3(), _best = new V3(), _box = new THREE.Box3(), _c = new V3(), _step = new V3(), _ray = new THREE.Ray();

export class Collider {
  constructor(geometries) {
    let nv = 0, ni = 0;
    for (const g of geometries) { nv += g.attributes.position.count; ni += g.index.count; }
    const pos = new Float32Array(nv * 3), idx = new Uint32Array(ni), v = new V3(); let a = 0, b = 0;
    this.wood = []; // [firstTri, lastTri, material] so slaps sound right
    for (const g of geometries) {
      const p = g.attributes.position, base = a / 3;
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (g.userData.matrix) v.applyMatrix4(g.userData.matrix); pos[a++] = v.x; pos[a++] = v.y; pos[a++] = v.z; }
      for (let i = 0; i < g.index.count; i++) idx[b++] = g.index.getX(i) + base;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
    const mat = new Uint8Array(nv); let q = 0;
    geometries.forEach(g => { mat.fill(g.userData.kind || 0, q, q + g.attributes.position.count); q += g.attributes.position.count; });
    this.kind = mat; this.geo = geo; this.bvh = new MeshBVH(geo, { maxLeafSize: 8 }); this.boxes = [];
    this.hitN = new V3(); this.hitKind = 0;
  }
  // deepest contact of a sphere; returns penetration depth (0 = free). Normal in this.hitN
  touch(c, r) {
    let depth = 0, kind = 0; const idx = this.geo.index;
    this.bvh.shapecast({
      intersectsBounds: b => b.distanceToPoint(c) < r,
      intersectsTriangle: (tri, ti) => {
        tri.closestPointToPoint(c, _t); _n.copy(c).sub(_t); const d = _n.length();
        if (d >= r || r - d <= depth || d < 1e-7) return false;
        tri.getNormal(_c); if (_c.dot(_n) < -1e-6) return false; // only the side you can stand on
        depth = r - d; _best.copy(_n).divideScalar(d); kind = this.kind[idx.getX(ti * 3)]; return false;
      }
    });
    for (const b of this.boxes) if (b.on) {
      _t.copy(c).clamp(b.min, b.max); _n.copy(c).sub(_t); const d = _n.length();
      if (d < r && d > 1e-7 && r - d > depth) { depth = r - d; _best.copy(_n).divideScalar(d); kind = 2; }
    }
    if (depth > 0) { this.hitN.copy(_best); this.hitKind = kind; }
    return depth;
  }
  // moves p by delta, stops at first contact (hands stick). Returns true when blocked.
  sweepStop(p, delta, r) {
    const len = delta.length(); if (len < 1e-7) return false;
    const n = Math.ceil(len / (r * .5)); _step.copy(delta).divideScalar(n);
    for (let i = 0; i < n; i++) {
      p.add(_step); const d = this.touch(p, r);
      if (d > 5e-4) {
        const into = -_step.dot(this.hitN); p.addScaledVector(_step, -(into > 1e-6 ? Math.min(1, d / into) : 1)); // back up along the path: palms stick, they don't skate
        for (let k = 0; k < 3; k++) { const e = this.touch(p, r); if (e < 5e-4) break; p.addScaledVector(this.hitN, e); } return true; }
    }
    return false;
  }
  ray(o, d, far = 100, side = THREE.DoubleSide) {
    _ray.origin.copy(o); _ray.direction.copy(d); const h = this.bvh.raycastFirst(_ray, side, 0, far); let best = h || null;
    for (const b of this.boxes) if (b.on) { _box.min.copy(b.min); _box.max.copy(b.max); const q = _ray.intersectBox(_box, new V3()); if (q) { const dd = q.distanceTo(o); if (dd < far && (!best || dd < best.distance)) best = { point: q, distance: dd, face: { normal: d.clone().negate(), a: 0 } }; } }
    return best;
  }
  kindAt(hit) { return hit && hit.face ? this.kind[hit.face.a] : 0; }
  sees(a, b) { const d = _t.copy(b).sub(a).clone(), L = d.length(); if (L < .05) return true; const h = this.ray(a, d.divideScalar(L), L - .05); return !h; }
}

export const G = 9.8, HEAD_R = .19, BODY_R = .23, BODY_DROP = .43, HAND_R = .06, REACH = 1.45, STAND = BODY_DROP + BODY_R;

// The ape: a head and a barrel chest, no legs. Everything else is arms.
export class ApeBody {
  constructor(col) {
    this.col = col; this.pos = new V3(); this.vel = new V3(); this.grounded = 0; this.wallN = new V3(); this.wall = 0; this.groundN = new V3(0, 1, 0);
    this.floorKind = 0; this.impact = 0; this._q = new V3(); this._d = new V3(); this._s = new V3(); this.hist = []; this.safe = new V3();
  }
  // slide the body; returns the displacement that really happened
  move(delta, useVel) {
    const col = this.col, start = this._s.copy(this.pos), len = delta.length(), n = Math.max(1, Math.ceil(len / .09)); const st = this._d.copy(delta).divideScalar(n);
    for (let i = 0; i < n; i++) {
      this.pos.add(st);
      for (let k = 0; k < 4; k++) {
        let any = false;
        for (let part = 0; part < 2; part++) {
          const c = this._q.copy(this.pos); if (part) c.y -= BODY_DROP;
          const d = col.touch(c, part ? BODY_R : HEAD_R); if (d < 2e-4) continue;
          const N = col.hitN; any = true; this.pos.addScaledVector(N, d);
          if (N.y > .55 && part) { this.grounded = .09; this.groundN.copy(N); this.floorKind = col.hitKind; } else if (Math.abs(N.y) < .55) { this.wall = .12; this.wallN.copy(N); }
          if (useVel) { const vn = this.vel.dot(N); if (vn < 0) { if (N.y > .55) this.impact = Math.max(this.impact, -vn); this.vel.addScaledVector(N, -vn); } }
          const sn = st.dot(N); if (sn < 0) st.addScaledVector(N, -sn);
        }
        if (!any) break;
      }
    }
    return new V3().copy(this.pos).sub(start);
  }
  tick(dt) { this.grounded = Math.max(0, this.grounded - dt); this.wall = Math.max(0, this.wall - dt); this.impact = 0; }
  record(v, dt) { this.hist.push([v.clone().divideScalar(Math.max(dt, 1e-4)), dt]); let t = 0; for (let i = this.hist.length - 1; i >= 0; i--) { t += this.hist[i][1]; if (t > .09) { this.hist.splice(0, i); break; } } }
  average(out) { out.set(0, 0, 0); let t = 0; for (const [v, d] of this.hist) { out.addScaledVector(v, d); t += d; } return t ? out.divideScalar(t) : out; }
}

// Arm locomotion. Feed it where the head and hands really are; it works out how the body is thrown around.
export class GorillaArms {
  constructor(body) {
    this.b = body; this.hands = [0, 1].map(() => ({ last: new V3(), touching: false, was: false, kind: 0, n: new V3(0, 1, 0), slap: 0, real: new V3(), prevReal: new V3() })); this.offset = new V3(); this.lastHead = new V3();
    this.jump = 1.15; this.maxJump = 7; this.minSpeed = .4; this.slip = .03; this.ready = false;
  }
  reset() { this.ready = false; this.b.hist.length = 0; this.b.vel.set(0, 0, 0); }
  // head, targets: world positions implied by the headset with the current rig. Returns how far the rig must shift.
  update(dt, head, targets, frozen) {
    const b = this.b, col = b.col, shift = new V3(), d = new V3(), before = new V3(), tmp = new V3();
    if (!this.ready) { b.pos.copy(head); this.hands.forEach((h, i) => { h.last.copy(targets[i]); h.real.copy(targets[i]); h.touching = false; }); this.ready = true; }
    b.tick(dt);
    // 1. head moved in the room; the body follows, walls push the rig back
    const lean = d.copy(head).sub(b.pos); b.move(lean, false); shift.copy(b.pos).sub(head);
    // 2. ballistic flight
    if (!frozen) {
      const held = this.hands[0].touching || this.hands[1].touching;
      if (!held) b.vel.y -= G * dt;
      if (b.grounded > 0 && !held) { const k = Math.exp(-7 * dt); b.vel.x *= k; b.vel.z *= k; }
      before.copy(b.pos); if (!held) b.move(tmp.copy(b.vel).multiplyScalar(dt), true); shift.copy(b.pos).sub(head);
    }
    // 3. hands: wherever a palm is blocked, the difference moves the body instead
    const push = new V3(); let nT = 0;
    this.hands.forEach((h, i) => {
      h.was = h.touching; h.slap = 0; h.prevReal.copy(h.real); const tgt = h.real.copy(targets[i]).add(shift);
      const arm = tmp.copy(tgt).sub(b.pos); if (arm.length() > REACH) tgt.copy(b.pos).add(arm.setLength(REACH));
      if (tgt.distanceTo(h.last) > 1.1) h.last.copy(tgt).lerp(b.pos, .5);
      const p = h.last.clone(), mv = d.copy(tgt).sub(p); if (h.was) mv.y -= 2 * G * dt * dt;
      const start = p.clone(); let hit = col.sweepStop(p, mv.clone(), HAND_R);
      const N = hit ? col.hitN : h.n, reachUp = N.y < .6 && mv.y > .5 * dt && -mv.dot(N) < .5 * mv.length(); // sliding a hand up a wall to reach: never grabs
      if (hit && reachUp) { hit = false; p.copy(tgt); for (let k = 0; k < 5; k++) { const e = col.touch(p, HAND_R); if (e < 5e-4) break; p.addScaledVector(col.hitN, e); } }
      else if (!hit && h.was && !reachUp && mv.dot(h.n) < .4 * dt && col.touch(start, HAND_R + .02) > 0) { col.hitN.copy(h.n); col.hitKind = h.kind; p.copy(start); hit = true; } // fur has grip: a pulling palm only lets go when you lift it
      h.slide = reachUp;
      if (hit && !frozen) {
        h.n.copy(col.hitN); h.kind = col.hitKind; if (!h.was) h.slap = Math.max(.01, -mv.dot(h.n) / dt);
        const rest = mv.copy(tgt).sub(p); rest.addScaledVector(h.n, -rest.dot(h.n)).multiplyScalar(this.slip); p.add(rest);
        push.add(tmp.copy(h.was ? h.last : p).sub(tgt)); h.touching = true; nT++; h.hold = h.was ? h.last.clone() : p; b.vel.set(0, 0, 0);
      } else h.touching = false;
      h.p = p;
    });
    if (nT === 2) push.multiplyScalar(.5);
    if (nT) { const real = b.move(push, false); shift.copy(b.pos).sub(head); b.record(real, dt); } else b.record(tmp.copy(b.vel).multiplyScalar(dt), dt);
    // 4. settle the visible hands against the surface
    this.hands.forEach((h, i) => {
      const tgt = tmp.copy(targets[i]).add(shift), arm = d.copy(tgt).sub(b.pos); if (arm.length() > REACH) tgt.copy(b.pos).add(arm.setLength(REACH));
      const p = h.last.clone(); if (h.touching) p.copy(h.hold); const mv = tgt.clone().sub(p);
      if (h.slide) { p.copy(h.p); } else if (col.sweepStop(p, mv, HAND_R)) { if (!frozen) { h.touching = true; h.n.copy(col.hitN); } } h.last.copy(p);
    });
    if (nT && !frozen) { const v = b.average(tmp), s = v.length(); if (s > this.minSpeed) b.vel.copy(v).multiplyScalar(Math.min(this.jump, this.maxJump / s)); else b.vel.set(0, 0, 0); }
    return shift;
  }
}
