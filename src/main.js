import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { loadWorld, makeDust, U } from './world.js';
import { Player } from './player.js';
import { Monster } from './monster.js';
import { Audio } from './audio.js';
import { G } from './physics.js';
const V3 = THREE.Vector3, $ = s => document.querySelector(s), clamp = THREE.MathUtils.clamp, rnd = (a, b) => a + Math.random() * (b - a), damp = (k, dt) => 1 - Math.exp(-k * dt);
const GEMS = { hub: ['Amber', 0xffa31a], depot: ['Emerald', 0x1fff7a], grotto: ['Aquamarine', 0x2fd4ff], shaft: ['Amethyst', 0x9b4dff], bunks: ['Rose quartz', 0xff5fa8], nest: ['Bloodstone', 0xff2424] };
const LINES = ['', 'Something in the dark just woke up.', 'It used to be one of us. It moves like one of us.', 'Rocks make noise too. Throw one somewhere else.', 'Four sockets lit. It is getting faster.', 'One more. It knows what you came for.', 'THE LIFT IS AWAKE. RUN.'];
const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem('hg.' + k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem('hg.' + k, JSON.stringify(v)); } catch { } } };

class Game {
  async init() {
    this.time = 0; this.state = 'menu'; this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(0x020304); this.scene.fog = new THREE.FogExp2(0x030406, .05); this.camera = new THREE.PerspectiveCamera(82, 1, .04, 46);
    const r = this.renderer = new THREE.WebGLRenderer({ canvas: $('#view'), antialias: true, powerPreference: 'high-performance' }); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.12; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.xr.enabled = true; r.xr.setReferenceSpaceType('local-floor');
    this.audio = new Audio(); this.opts = { vol: store.get('vol', .9), sens: store.get('sens', 1), gfx: store.get('gfx', 'high'), bright: store.get('bright', 1), diff: store.get('diff', 'normal'), turn: store.get('turn', '45') }; r.toneMappingExposure = 1.12 * this.opts.bright;
    const w = await loadWorld(r, p => { const e = $('#bar'); if (e) e.style.width = p * 92 + '%'; }); Object.assign(this, { info: w.info, world: w.world, col: w.col, parts: w.parts, gate: w.gate, gateBox: w.gateBox, M: w.M }); this.scene.add(w.world); this.audio.col = this.col;
    this.lights(); this.makeGems(); this.makeRocks(); this.makePuffs(); this.dustMotes = makeDust(); this.scene.add(this.dustMotes);
    this.player = new Player(this); this.monster = new Monster(this, w.beast, w.clips); this.panel(); this.post(); this.ui(); this.resize(); addEventListener('resize', () => this.resize()); this.setGfx(this.opts.gfx); this.titleShot();
    // build the shaders now, for the headset too, so nothing freezes on the first frame
    if (navigator.xr && await navigator.xr.isSessionSupported('immersive-vr').catch(() => false)) { this.setVR(true); await r.compileAsync(this.scene, this.camera).catch(() => { }); this.setVR(false); }
    r.setRenderTarget(this.comp.renderTarget1); const ready = r.compileAsync(this.scene, this.camera).catch(() => { }); r.setRenderTarget(null); await ready; $('#bar').remove(); $('#play').disabled = false; $('#play span').textContent = 'Enter the mine'; document.body.classList.remove('loading');
    this.last = performance.now(); r.setAnimationLoop((t, f) => { if (this.manual) return; const n = performance.now(), raw = (n - this.last) / 1000, dt = Math.min(.05, raw); this.last = n; if (this.player.vr && !this.hold) this.govern(raw); if (!this.hold) this.tick(dt); this.render(dt); });
  }

  // ------------------------------------------------------------ building blocks
  lights() {
    this.hemi = new THREE.HemisphereLight(0x33414f, 0x0b0907, .34); this.scene.add(this.hemi); const L = this.lamp = new THREE.SpotLight(0xffecd0, 13, 30, .60, .75, .85); L.shadow.mapSize.set(1024, 1024); L.shadow.camera.near = .12; L.shadow.camera.far = 24; L.shadow.bias = -.0006; L.shadow.normalBias = .035; this.scene.add(L, L.target); this.lampOn = true; this.lampDir = new V3(0, 0, -1); this.lampK = 1;
    this.warm = new THREE.PointLight(0xff8a3a, 0, 9, 1.6); this.gemLight = new THREE.PointLight(0xffffff, 0, 6, 1.5); this.scene.add(this.warm, this.gemLight); this.dark = 0; this.vl = { on: null, k: 0 };
  }
  makeGems() {
    this.gems = this.info.gems.map((g, i) => {
      const [name, hex] = GEMS[g.id], c = new THREE.Color(hex), src = this.parts['Gem_' + g.id], mat = new THREE.MeshPhysicalMaterial({ color: c.clone().multiplyScalar(.6), emissive: c, emissiveIntensity: .55, roughness: .05, metalness: .1, clearcoat: 1, flatShading: true }), o = new THREE.Group(); src.traverse(m => { if (m.isMesh) { const k = new THREE.Mesh(m.geometry, mat); o.add(k); } }); o.scale.setScalar(1.15); o.position.set(...g.pos); this.scene.add(o);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex(), color: c, transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false })); halo.scale.setScalar(1.1); o.add(halo);
      const s = this.info.sockets[i], sock = new THREE.Mesh(o.children[0].geometry, new THREE.MeshStandardMaterial({ color: 0x111111, emissive: c, emissiveIntensity: 0, roughness: .2, flatShading: true })); sock.position.set(s[0], s[1], s[2]); sock.scale.setScalar(.42); this.scene.add(sock);
      return { id: g.id, name, hex, color: c, o, mat, halo, sock, home: new V3(...g.pos), got: false };
    }); $('#pips').innerHTML = this.gems.map(g => `<li style="--c:#${g.color.getHexString()}"></li>`).join(''); this.order = [];
  }
  glowTex() { if (this._gt) return this._gt; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(.25, 'rgba(255,255,255,.28)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return this._gt = new THREE.CanvasTexture(c); }
  makeRocks() { const g = this.parts.ThrowRock; this.rocks = this.info.rocks.map(p => { const m = g.clone(); m.position.set(...p); m.rotation.y = rnd(0, 6); m.scale.setScalar(rnd(.95, 1.25)); this.scene.add(m); return { mesh: m, vel: new V3(), state: 'rest', home: new V3(...p), armed: false }; }); }
  nearestRock(p, d) { let b = null, bd = d; for (const r of this.rocks) if (r.state === 'rest') { const k = r.mesh.position.distanceTo(p); if (k < bd) { bd = k; b = r; } } return b; }
  rocksTick(dt) {
    for (const r of this.rocks) { if (r.state !== 'fly') continue; r.vel.y -= G * dt; const p = r.mesh.position; r.mesh.rotation.x += r.vel.length() * dt * 2; if (this.col.sweepStop(p, r.vel.clone().multiplyScalar(dt), .075)) { const n = this.col.hitN, vn = r.vel.dot(n), hit = -vn; r.vel.addScaledVector(n, -vn * 1.35).multiplyScalar(.68); if (hit > 1.6) { this.audio.rock(p, clamp(hit / 13, .1, 1)); this.dust(p, clamp(hit / 14, 0, 1)); if (r.armed) { this.noise(p, 9 + hit * 1.7, 'rock'); r.armed = hit > 6; } } if (r.vel.length() < .6 && n.y > .5) { r.state = 'rest'; r.vel.set(0, 0, 0); } } if (p.y < -8) { p.copy(r.home); r.state = 'rest'; } }
  }
  makePuffs() { const n = this.pn = 140, g = new THREE.BufferGeometry(); this.pp = new Float32Array(n * 3).fill(-99); this.pa = new Float32Array(n * 2); this.pv = Array.from({ length: n }, () => ({ v: new V3(), t: 9, l: 1 })); g.setAttribute('position', new THREE.BufferAttribute(this.pp, 3)); g.setAttribute('a', new THREE.BufferAttribute(this.pa, 2)); this.pi = 0; this.puffs = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { px: { value: 600 } }, vertexShader: 'attribute vec2 a; varying float o; uniform float px; void main(){ o=a.x; vec4 m=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; gl_PointSize=min(px*a.y/-m.z,140.); }', fragmentShader: 'varying float o; void main(){ float r=length(gl_PointCoord-.5); gl_FragColor=vec4(vec3(.20,.17,.14),o*smoothstep(.5,.1,r)); }' })); this.puffs.frustumCulled = false; this.scene.add(this.puffs); }
  dust(p, s) { const k = 2 + s * 9 | 0; for (let i = 0; i < k; i++) { const j = this.pi = (this.pi + 1) % this.pn, q = this.pv[j]; q.t = 0; q.l = rnd(.4, 1.1); q.s = rnd(.03, .1) * (1 + s); q.v.set(rnd(-1, 1), rnd(.1, .9), rnd(-1, 1)).multiplyScalar(.3 + s * .8); this.pp.set([p.x + rnd(-.05, .05), p.y, p.z + rnd(-.05, .05)], j * 3); } }
  puffTick(dt) { for (let i = 0; i < this.pn; i++) { const q = this.pv[i]; q.t += dt; const u = q.t / q.l; if (u >= 1) { this.pa[i * 2] = 0; continue; } q.v.multiplyScalar(Math.exp(-3 * dt)); q.v.y -= .3 * dt; this.pp[i * 3] += q.v.x * dt; this.pp[i * 3 + 1] += q.v.y * dt; this.pp[i * 3 + 2] += q.v.z * dt; this.pa[i * 2] = .34 * (1 - u); this.pa[i * 2 + 1] = q.s * (1 + u * 3); } this.puffs.geometry.attributes.position.needsUpdate = this.puffs.geometry.attributes.a.needsUpdate = true; }

  // text that floats in front of you in VR
  panel() {
    const c = this.pc = document.createElement('canvas'); c.width = 1024; c.height = 384; this.pt = new THREE.CanvasTexture(c); this.pt.colorSpace = THREE.SRGBColorSpace; this.pm = new THREE.Mesh(new THREE.PlaneGeometry(1.2, .45), new THREE.MeshBasicMaterial({ map: this.pt, transparent: true, depthTest: false, fog: false, toneMapped: false })); this.pm.renderOrder = 50; this.pm.visible = false; this.scene.add(this.pm);
    const w = this.wc = document.createElement('canvas'); w.width = 256; w.height = 64; this.wt = new THREE.CanvasTexture(w); this.wt.colorSpace = THREE.SRGBColorSpace; this.wm = new THREE.Mesh(new THREE.PlaneGeometry(.13, .0325), new THREE.MeshBasicMaterial({ map: this.wt, transparent: true, fog: false, toneMapped: false })); this.wm.visible = false; this.scene.add(this.wm); this.wrist();
  }
  // warmer, colder: the mark of the nearest gem beats faster as you get close
  beat(g, d, dt) {
    const k = g && this.state === 'play' ? clamp(1.1 - d / 15, 0, 1) : 0; this.bp = (this.bp || 0) + dt * (3 + 15 * k); const v = k ? k * Math.round(Math.max(0, Math.sin(this.bp)) * 5) / 5 : 0, i = g ? this.gems.indexOf(g) : -1; if (v === this._bv && i === this._bi) return; this._bv = v; this._bi = i;
    if (this.player.vr) this.wrist(i, v); else [...$('#pips').children].forEach((e, j) => { e.style.background = j === i && v ? `color-mix(in srgb, var(--c) ${v * 80 | 0}%, transparent)` : ''; });
  }
  wrist(near = -1, v = 0) { const x = this.wc.getContext('2d'); x.clearRect(0, 0, 256, 64); this.gems.forEach((g, i) => { x.save(); x.translate(24 + i * 41.6, 32); x.rotate(Math.PI / 4); x.lineWidth = 3; x.strokeStyle = g.got ? '#' + g.color.getHexString() : 'rgba(216,205,180,.45)'; x.fillStyle = '#' + g.color.getHexString(); if (g.got) x.fillRect(-10, -10, 20, 20); else if (i === near && v) { x.globalAlpha = v; x.fillRect(-10, -10, 20, 20); x.globalAlpha = 1; } x.strokeRect(-10, -10, 20, 20); x.restore(); }); this.wt.needsUpdate = true; }
  say3(big, small, t) { const x = this.pc.getContext('2d'); x.clearRect(0, 0, 1024, 384); x.textAlign = 'center'; x.shadowColor = '#000'; x.shadowBlur = 16; x.fillStyle = '#d8cdb4'; const wrap = (s, y, f, lh) => { x.font = f; const o = []; let l = ''; for (const w of s.split(' ')) { if (x.measureText(l + w).width > 960) { o.push(l); l = ''; } l += w + ' '; } o.push(l); o.forEach((k, i) => x.fillText(k.trim(), 512, y + i * lh)); return y + o.length * lh; }; let y = 110; if (big) y = wrap(big, y, '600 76px Bahnschrift, "Arial Narrow", sans-serif', 80); if (small) wrap(small, y + (big ? 0 : 40), 'italic 44px Georgia, serif', 56); this.pt.needsUpdate = true; this.pm.visible = true; this.pT = t; this.pm.userData.fresh = true; }
  hint(s, t = 6) { if (this.player.vr) { if (s) this.say3('', s, t); return; } const e = $('#hint'); if (s) e.textContent = s; e.classList.toggle('on', !!s); clearTimeout(this._h); if (s) this._h = setTimeout(() => e.classList.remove('on'), t * 1000); }
  line(s, t = 5) { if (this.player.vr) { this.say3('', s, t); return; } const e = $('#line'); e.textContent = s; e.classList.add('on'); clearTimeout(this._l); this._l = setTimeout(() => e.classList.remove('on'), t * 1000); }

  post() {
    // Quest's browser discards the multisampled picture before bloom is added on top (black title screen), so no MSAA there
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: /OculusBrowser/.test(navigator.userAgent) ? 0 : 4 }); const c = this.comp = new EffectComposer(this.renderer, rt); c.addPass(new RenderPass(this.scene, this.camera)); this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .42, .55, .9); c.addPass(this.bloom); c.addPass(new OutputPass());
    this.film = new ShaderPass({ uniforms: { tDiffuse: { value: null }, t: { value: 0 }, d: { value: 0 }, k: { value: 0 } }, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform float t,d,k; varying vec2 v; float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      void main(){ vec2 c=v-.5; float r=dot(c,c); vec2 o=c*r*(.010+.05*d+.06*k); vec2 q=v+vec2((h(vec2(floor(v.y*46.),floor(t*24.)))-.5)*.05*k*step(.72,h(vec2(floor(t*14.),3.7))),0.); vec3 g=vec3(texture2D(tDiffuse,q+o).r,texture2D(tDiffuse,q).g,texture2D(tDiffuse,q-o).b); g*=1.-smoothstep(.12,.62,r*(1.25+.7*d)); g+=(h(v*vec2(1123.,987.)+fract(t))-.5)*(.045+.05*d); g=mix(g,g*vec3(1.25,.62,.6),d*smoothstep(.05,.4,r)); gl_FragColor=vec4(g,1.); }` }); c.addPass(this.film);
  }
  // Headset budget: no shadows, one small light instead of three, no clear coat, nearer horizon.
  setVR(on) { this.lamp.castShadow = !on && this.opts.gfx === 'high'; this.gemLight.visible = this.monster.eye.visible = !on; this.gems.forEach(g => { g.mat.clearcoat = on ? 0 : 1; }); this.camera.far = on ? 36 : 46; this.camera.updateProjectionMatrix(); this.scene.fog.density = .05; U.lite.value = 0; this.slow = 0; this.gov = { t: 0, n: 0, bad: 0 }; if (on && this.opts.gfx === 'low') this.cheap(2); if (on) { this.puffs.material.uniforms.px.value = 900; this.dustMotes.material.uniforms.px.value = 7; } }
  // If the headset cannot hold its frame rate, give up detail step by step rather than judder.
  govern(raw) {
    const q = this.gov; if (raw > .25) return; q.t += raw; if (++q.n < 72) return; const fps = q.n / q.t; q.t = q.n = 0; q.bad = fps < (this.hz || 72) * .88 ? q.bad + 1 : 0; if (q.bad < 3 || this.slow > 1) return; q.bad = 0; this.cheap(this.slow + 1); if (this.slow > 1) store.set('slow', 1); // next time also draw fewer pixels
  }
  cheap(n) { this.slow = n; if (n > 0) { this.camera.far = 25; this.scene.fog.density = .062; } if (n > 1) U.lite.value = 1; }
  oneLight(dt) { // VR: the brightest of lantern / gem / its eyes gets the single light, cross-faded
    const L = this.warm, v = this.vl, e = this.monster.eye, ep = this.monster.o.localToWorld(new V3().copy(e.position)), eye = this.player.head, C = [[L.position.clone(), 0xff8a3a, L.intensity, 9], [this.gemLight.position, this.gemLight.color, this.gemLight.intensity, 6], [ep, 0xff2020, this.monster.o.visible ? e.intensity : 0, 6]];
    let b = 0, bs = -1; C.forEach((c, i) => { const s = c[2] / (1 + c[0].distanceToSquared(eye) * .3); if (s > bs) { bs = s; b = i; } }); if (v.on === null) v.on = b; v.k = clamp(v.k + (v.on === b ? 5 : -5) * dt, 0, 1); if (v.k === 0) v.on = b; const c = C[v.on]; L.position.copy(c[0]); L.color.set(c[1]); L.distance = c[3]; L.intensity = c[2] * v.k;
  }
  pace() { return { easy: .8, normal: 1, hard: 1.14 }[this.opts.diff] * (this.player.vr ? .88 : 1); } // arms are slower than keys
  ears() { return { easy: .8, normal: 1, hard: 1.35 }[this.opts.diff]; }
  setGfx(g) { this.opts.gfx = g; store.set('gfx', g); const hi = g === 'high'; this.bloom.enabled = hi; this.lamp.castShadow = hi; this.renderer.setPixelRatio(hi ? Math.min(devicePixelRatio, 1.75) : Math.min(devicePixelRatio, 1) * .85); this.resize(); }
  resize() { if (this.renderer.xr.isPresenting) return; const w = innerWidth, h = innerHeight; this.renderer.setSize(w, h, false); this.comp.setPixelRatio(this.renderer.getPixelRatio()); this.comp.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); const px = this.renderer.getPixelRatio() * h; this.dustMotes.material.uniforms.px.value = px * .0065; this.puffs.material.uniforms.px.value = px; }

  // ------------------------------------------------------------ menus + input
  ui() {
    const P = this.player, cv = this.renderer.domElement; const vol = $('#vol'), sens = $('#sens'), gfx = $('#gfx'); vol.value = this.opts.vol; sens.value = this.opts.sens; gfx.value = this.opts.gfx; P.sens = this.opts.sens; this.audio.vol = this.opts.vol; $('#opts').onsubmit = e => e.preventDefault();
    vol.oninput = () => { store.set('vol', +vol.value); this.audio.setVolume(+vol.value); }; sens.oninput = () => { P.sens = +sens.value; store.set('sens', P.sens); }; gfx.onchange = () => { store.set('slow', 0); this.setGfx(gfx.value); };
    const pick = (id, k, f) => { const e = $('#' + id); e.value = this.opts[k]; e.oninput = () => { this.opts[k] = f ? +e.value : e.value; store.set(k, this.opts[k]); if (k === 'bright') this.renderer.toneMappingExposure = 1.12 * this.opts.bright; }; }; pick('bright', 'bright', 1); pick('diff', 'diff'); pick('turn', 'turn');
    $('#play').onclick = () => { this.audio.start(); this.begin(); this.lock(); }; $('#resume').onclick = () => { this.resume(); }; $('#quit').onclick = () => location.reload(); $('#again').onclick = () => { this.respawn(); this.lock(); }; $('#replay').onclick = () => { this.audio.start(); this.begin(); this.lock(); };
    addEventListener('keydown', e => { if (this.state !== 'play' || P.vr) return; if (['Space', 'ArrowUp', 'ArrowDown', 'Tab'].includes(e.code)) e.preventDefault(); if (e.repeat) return; P.key[e.code] = true; if (e.code === 'Space') P.jumpBuf = .14; if (e.code === 'KeyE') P.useKey(); if (e.code === 'KeyF') this.toggleLamp(); if ((e.code === 'Escape' || e.code === 'KeyP') && !document.pointerLockElement) this.pause(); }); addEventListener('keyup', e => { P.key[e.code] = false; }); addEventListener('blur', () => { P.key = {}; });
    addEventListener('mousemove', e => { if (this.state === 'play' && !P.vr && (document.pointerLockElement === cv || this.noLock)) P.mouse(clamp(e.movementX, -250, 250), clamp(e.movementY, -250, 250)); });
    addEventListener('mousedown', e => { if (this.state !== 'play' || P.vr) return; if (document.pointerLockElement !== cv && !this.noLock) { this.lock(); return; } if (e.button === 0) P.grabStart(0); if (e.button === 2) P.grabStart(1); }); addEventListener('mouseup', e => { if (e.button === 0) P.grabEnd(0); if (e.button === 2) P.grabEnd(1); }); addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && this.state === 'play' && !P.vr && !this.noLock) this.pause(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'play' && !P.vr && !this.manual) this.pause(); });
    // VR
    const btns = document.querySelectorAll('.govr'), note = $('#vrnote'), xr = navigator.xr; if (!xr) { note.textContent = window.isSecureContext ? 'For VR, open this same link in your headset’s browser, or in Chrome or Edge with a PC headset running.' : 'VR needs an https link.'; return; }
    const check = () => xr.isSessionSupported('immersive-vr').then(ok => { btns.forEach(b => { b.hidden = !ok; }); note.textContent = ok ? '' : 'No headset found. For VR, open this same link in your headset’s browser, or connect a PC headset.'; }).catch(() => { }); check(); xr.addEventListener && xr.addEventListener('devicechange', check);
    for (const b of btns) b.onclick = async () => { if ($('#play').disabled) return; this.audio.start(); try { const s = await xr.requestSession('immersive-vr', { requiredFeatures: ['local-floor'], optionalFeatures: ['high-fixed-foveation-level'] }); await this.enterVR(s); } catch (e) { this.setVR(false); note.textContent = 'VR would not start: ' + e.message; } };
  }
  async enterVR(s) {
    const r = this.renderer; r.xr.setFramebufferScaleFactor && r.xr.setFramebufferScaleFactor(store.get('slow', 0) || this.opts.gfx === 'low' ? .85 : 1); this.setVR(true); this.hold = false; await r.xr.setSession(s); r.xr.setFoveation && r.xr.setFoveation(1); this.hz = s.frameRate || 72; s.updateTargetFrameRate && s.supportedFrameRates && s.supportedFrameRates.includes(72) && s.updateTargetFrameRate(72).then(() => { this.hz = 72; }).catch(() => { });
    s.addEventListener('visibilitychange', () => { // Quest menu open or headset off: everything holds still, the thing included
      this.hold = s.visibilityState !== 'visible'; const c = this.audio.ctx; c && (this.hold ? c.suspend() : c.resume()); this.last = performance.now();
    });
    s.addEventListener('end', () => { this.hold = false; this.player.endVR(); this.pm.visible = this.wm.visible = false; this.warm.color.set(0xff8a3a); this.warm.distance = 9; this.setVR(false); this.camera.fov = 82; this.setGfx(this.opts.gfx); if (this.state === 'play') this.pause(); else if (this.state === 'dead' || this.state === 'won') this.show(this.state); });
    this.player.startVR(); if (this.state === 'pause') { this.state = 'play'; this.show(null); this.player.frozen = false; } else if (this.state === 'dead') this.respawn(); else this.begin();
  }
  lock() { const c = this.renderer.domElement; try { const p = c.requestPointerLock({ unadjustedMovement: true }); p && p.catch && p.catch(() => { const q = c.requestPointerLock(); q && q.catch && q.catch(() => { this.noLock = true; }); }); } catch { this.noLock = true; } }
  show(id) { for (const s of ['home', 'pause', 'dead', 'won']) $('#' + s).hidden = s !== id; document.body.classList.toggle('playing', !id); }
  pause() { if (this.state !== 'play') return; this.state = 'pause'; this.player.key = {}; this.player.grab = [null, null]; this.show('pause'); if (document.pointerLockElement) document.exitPointerLock(); this.audio.ctx && this.audio.ctx.suspend(); }
  resume() { this.state = 'play'; this.show(null); this.audio.start(); this.lock(); }

  // ------------------------------------------------------------ the night shift
  titleShot() { // it waits in the tunnel, under the lantern, just right of the menu
    const M = this.monster, p = new V3(1.15, 0, -10.6); M.state = 'out'; p.y = M.nav.floor(p); M.o.position.copy(p); M.o.quaternion.setFromAxisAngle(new V3(0, 1, 0), -.25); M.play('Idle', 0); M.eye.intensity = 2; this.player.hands.forEach(h => h.show(false)); this.camera.fov = 58;
  }
  begin() {
    this.state = 'play'; this.show(null); this.camera.fov = 82; this.camera.updateProjectionMatrix(); this.t0 = this.time; this.deaths = 0; this.order = []; this.slam = this.hunting = this.saidHunt = this.gateFast = false; this.dark = this.shk = 0; U.bake.value = 1; $('#red').style.opacity = 0; if (this.motor) { this.motor.stop(); this.motor = null; } this.audio.setVolume(this.audio.vol); this.rocks.forEach(r => { r.mesh.position.copy(r.home); r.state = 'rest'; r.armed = false; r.vel.set(0, 0, 0); }); this.gems.forEach(g => { g.got = false; g.o.visible = true; }); this.dead = 0; this.escape = 0; this.hintI = 0; this.hintT = 1.5; const M = this.monster; M.gems = 0; M.reset('sleep');
    this.gateTo = 0; this.gate.position.y = this.info.gate[1]; this.gateBox.on = true; U.tint.value.set(1, 1, 1); this.player.held = null; this.player.hands.forEach(h => h.show(true)); this.player.frozen = false; this.player.spawn(new V3(...this.info.spawn), 0); this.pips(); this.scene.fog.density = .05; this.line('The lift is dead. Six gems will wake it.', 6);
  }
  hints(dt) {
    if ((this.hintT -= dt) > 0) return; const vr = this.player.vr, H = vr ? [['Push off the ground with your hands to move.', 7, 9], ['Reach high, press the wall, pull down. Hand over hand to climb.', 7, 12], ['Loud slaps carry. Soft hands keep you alive.', 6, 16], ['Squeeze grip near a rock to hold it. Throw it to lure the thing away.', 6, 20], ['A mark on your left wrist beats when a gem is close.', 6, 22], ['If the lanterns die, it is near.', 5, 999]] : [['W A S D to bound along on your hands. Space to leap.', 7, 9], ['Look at a wall, hold a mouse button, drag down. Swap hands to climb.', 8, 13], ['Hold Shift to creep. It can only hear you.', 6, 18], ['E picks up a rock. Throw it to lure the thing away.', 6, 20], ['A mark in the corner beats when a gem is close.', 6, 22], ['If the lanterns die, it is near.', 5, 999]];
    const h = H[this.hintI]; if (!h) { this.hintT = 999; return; } this.hintI++; this.hint(h[0], h[1]); this.hintT = h[2];
  }
  noise(p, r) { if (this.state !== 'play') return; const M = this.monster; if (M.state === 'sleep') { const d = p.distanceTo(M.pos); if (d < r * .7 && d < 11) { M.wake(); M.hear(p, r); } return; } M.hear(p, r); }
  onHunt(on) { this.hunting = on; if (on && !this.saidHunt) { this.saidHunt = true; this.line('It heard you. Get away, then go quiet.', 4); } }
  canDie() { return this.state === 'play' && !this.escape && !this.god; }
  toggleLamp() { this.lampOn = !this.lampOn; this.audio.click(this.player.head); }
  shake(p, k) { const d = p.distanceTo(this.player.head); if (d > 14) return; const s = k * (1 - d / 14); this.shk = Math.max(this.shk || 0, s); if (this.player.vr && s > .12) for (const x of this.player.xr) { const a = x.src && x.src.gamepad && x.src.gamepad.hapticActuators && x.src.gamepad.hapticActuators[0]; a && a.pulse && a.pulse(s * .7, 45); } }
  pips() { [...$('#pips').children].forEach((e, i) => e.classList.toggle('on', this.gems[i].got)); this.gems.forEach(g => { g.sock.material.emissiveIntensity = g.got ? 1.6 : 0; }); this.wrist(); }
  take(g) {
    g.got = true; g.o.visible = false; this.order.push(g); const n = this.order.length, M = this.monster; M.gems = n; this.audio.chime(g.o.position); this.pips(); this.dark = n === 6 ? 1.2 : 2.6; this.line(LINES[n], n === 6 ? 7 : 5.5); this.noise(g.o.position, 9, 'gem');
    if (n === 1) { M.wake('wander'); setTimeout(() => this.audio.play('screech', M.pos.clone(), 1, { ref: 9, wet: 1.2, rate: .85 }), 1600); }
    if (n === 6) { this.ambush(); M.rage = true; M.wake('hunt'); U.tint.value.set(1.5, .16, .10); this.gateTo = 1; this.siren = 0; this.audio.play('stinger', null, .8); }
  }
  ambush() { // last gem: it is suddenly not far away, and not on your way home
    const M = this.monster, N = M.nav, P = this.player.head, home = N.path(P, new V3(0, 0, 0)), onWay = p => home.some(q => q.distanceTo(p) < 7); let best = null, bs = 1e9; for (let i = 0; i < 160; i++) { const p = N.pos(N.cells[(Math.random() * N.cells.length) | 0]), d = p.distanceTo(P); if (d < 10 || d > 24) continue; const L = N.length(N.path(p, P)), s = Math.abs(L - 17) + (onWay(p) ? 12 : 0) + (this.col.sees(p.clone().setY(1.4), P) ? 9 : 0); if (s < bs) { bs = s; best = p; } } if (best && M.pos.distanceTo(P) > 14) M.place(best);
  }
  caught() {
    if (this.state !== 'play') return; this.pm.visible = false; $('#hint').classList.remove('on'); $('#line').classList.remove('on'); this.state = 'dead'; this.deaths++; this.deadT = 0; const P = this.player, M = this.monster; P.frozen = true; P.grab = [null, null]; if (P.held) P.drop(); const f = P.fwd(new V3()); f.y = 0; if (f.lengthSq() < .01) f.set(0, 0, -1); f.normalize(); if (!P.vr) { P.pitch = 0; P.roll = 0; P.syncCam(1); }
    this.world.visible = false; this.lamp.castShadow = false; this.rocks.forEach(r => r.mesh.visible = false); this.gems.forEach(g => g.o.visible = false); M.lunge(P.vr ? P.head : this.camera.position.clone(), f); this.audio.play('scare', null, 1.15, { vary: 0 }); this.audio.play('stinger', null, .7); this.hunting = false; if (P.vr) for (const x of P.xr) { const a = x.src && x.src.gamepad && x.src.gamepad.hapticActuators && x.src.gamepad.hapticActuators[0]; a && a.pulse && a.pulse(1, 700); }
  }
  deadTick(dt) {
    this.deadT += dt; const t = this.deadT, M = this.monster, P = this.player; if (t < 1.35) { M.mix.update(dt); M.holdFace(clamp(1 - t * 1.9, 0, 1)); if (!P.vr) { this.camera.rotation.z = Math.sin(t * 71) * .03; this.camera.fov = 82 - 14 * clamp(t * 2, 0, 1); this.camera.updateProjectionMatrix(); } this.lamp.intensity = Math.random() < .22 ? 1 : 7; }
    else if (M.o.visible) { M.o.visible = false; $('#red').style.opacity = 1; const lost = this.order.pop(); if (lost) { lost.got = false; } M.gems = this.order.length; this.pips(); const msg = lost ? `It took the ${lost.name.toLowerCase()} back. ${6 - this.order.length} to find.` : 'Next time, softer hands.'; $('#deadline').textContent = msg; if (P.vr) this.say3('It heard you', msg + ' Pull a trigger to wake up.', 999); else setTimeout(() => { this.show('dead'); document.pointerLockElement && document.exitPointerLock(); }, 500); }
  }
  vrTrigger() { if (this.state === 'dead' && this.deadT > 2) this.respawn(); else if (this.state === 'won' && this.wonT > 3) this.begin(); }
  respawn() { const M = this.monster; this.lamp.castShadow = this.opts.gfx === 'high' && !this.player.vr; this.state = 'play'; this.show(null); $('#red').style.opacity = 0; this.world.visible = true; this.rocks.forEach(r => r.mesh.visible = true); this.gems.forEach(g => g.o.visible = !g.got); this.camera.fov = 82; this.camera.updateProjectionMatrix(); this.pm.visible = false; U.tint.value.set(1, 1, 1); this.gateTo = 0; this.gateBox.on = true; this.hunting = false; M.lostAt = this.time; M.reset('wander'); this.player.frozen = false; this.player.spawn(new V3(...this.info.spawn), 0); this.dark = 1.5; }
  win(dt) {
    this.escape += dt; const t = this.escape, P = this.player, M = this.monster; if (t < dt * 1.5) { this.gateTo = 0; this.gateFast = true; this.gateBox.on = true; this.motor = this.audio.play('motor', null, .35, { loop: true, wet: .3 }); this.audio.play('metal0', this.gate.position, 1.2, { ref: 4, rate: .6, wet: 1 }); M.state = 'out'; M.place(new V3(0, 0, -1.0)); M.yaw = 0; M.o.quaternion.identity(); }
    if (t > .9 && !this.slam) { this.slam = 1; M.play('Scare', .1); this.audio.screech(M.pos); this.audio.play('metal1', this.gate.position, 1.4, { ref: 5, rate: .5 }); this.shk = 1; } M.mix.update(dt); M.pos.z += ((t > .8 ? .35 : -1.4) - M.pos.z) * damp(9, dt); M.o.position.set(0, M.nav.floor(M.pos), M.pos.z);
    if (t > 2.4) { this.shk = Math.max(this.shk || 0, .45); M.o.position.y -= (t - 2.4) * (t - 2.4) * .5; } const k = clamp((t - 4.4) / 1.6, 0, 1); $('#red').style.opacity = P.vr ? 0 : k; if (P.vr) { this.lamp.intensity *= 1 - k; U.bake.value = 1 - k; }
    if (t > 6.2) { this.state = 'won'; this.wonT = 0; P.frozen = true; const s = Math.round(this.time - this.t0), best = store.get('best', 1e9); store.set('best', Math.min(best, s)); const f = x => `${x / 60 | 0}:${String(x % 60).padStart(2, '0')}`; const m = `${f(s)} underground, ${this.deaths === 0 ? 'never caught' : this.deaths === 1 ? 'caught once' : 'caught ' + this.deaths + ' times'}. ${s < best ? 'Your fastest yet.' : 'Best: ' + f(best) + '.'}`; $('#wonline').textContent = m; if (P.vr) this.say3('You got out', m + ' Pull a trigger to go back down.', 999); else { this.show('won'); document.pointerLockElement && document.exitPointerLock(); } this.audio.master && this.audio.master.gain.setTargetAtTime(.0, this.audio.ctx.currentTime, 1.6); }
  }

  // ------------------------------------------------------------ frame
  tick(dt) {
    this.time += dt; U.time.value = this.time; const P = this.player, M = this.monster, cam = this.camera;
    if (this.state === 'menu') { const t = this.time; const wide = cam.aspect > 1.15; cam.position.set(1.0 + Math.sin(t * .13) * .16, .95 + Math.sin(t * .21) * .05, -5.6); cam.lookAt(wide ? -.75 : .7, wide ? 1.35 : .9, -10.6); M.mix.update(dt); }
    if (this.state === 'play') {
      P.update(dt); this.rocksTick(dt); if (!this.escape) { M.update(dt); this.hints(dt); } if (this.state !== 'play') { return this.after(dt); }
      for (const g of this.gems) if (!g.got && !this.escape) { const p = g.o.position; if (p.distanceTo(P.head) < (P.vr ? .5 : 1.2) || P.hands.some(h => h.pos.distanceTo(p) < .3)) this.take(g); }
      const q = P.head; if (q.y < -6) P.spawn(new V3(...this.info.spawn), 0); if (this.order.length === 6 && (this.escape || (q.z > 1.95 && Math.abs(q.x) < 1.25 && q.z < 4))) this.win(dt); if (M.state === 'sleep' && this.time - this.t0 > 110) { M.wake(); this.line('Something is moving down there.', 5); }
      if (M.rage && !this.escape && (this.siren -= dt) < 0) { this.siren = 2; this.audio.play('siren', new V3(0, 3.2, 1.5), .5, { ref: 9, wet: 1, vary: 0 }); }
      if (!P.vr) { const near = this.nearestRock(P.fwd(new V3()).add(cam.position), 1.5) || (P.held && 1), hit = this.col.ray(cam.position, P.fwd(new V3()), 1.7); $('#cross').classList.toggle('reach', !!hit || !!near); const e = $('#ear'); e.firstElementChild.style.transform = `scaleX(${P.loud.toFixed(2)})`; e.classList.toggle('loud', P.loud > .6); }
    } else if (this.state === 'dead') { if (P.vr) P.updateVR(dt); this.deadTick(dt); } else if (this.state === 'won') { this.wonT += dt; if (P.vr) P.updateVR(dt); }
    this.after(dt);
  }
  after(dt) {
    const P = this.player, M = this.monster, cam = this.camera, t = this.time, menu = this.state === 'menu', eye = P.vr ? P.head : cam.position, f = menu ? cam.getWorldDirection(new V3()) : P.fwd(new V3());
    // gate
    const gy = this.info.gate[1] + this.gateTo * 2.45; this.gate.position.y += clamp(gy - this.gate.position.y, -dt * (this.gateFast ? 9 : 1.1), dt * 1.1); if (this.gateTo) this.gateBox.on = this.gate.position.y < 1.9;
    // lamp
    const md = M.o.position.distanceTo(eye), danger = this.danger = this.state === 'play' && M.state !== 'sleep' ? clamp(1 - (md - 3) / 15, 0, 1) * (this.hunting ? 1 : .72) : menu ? .3 : 0; this.lampDir.lerp(f, damp(P.vr ? 30 : 17, dt)).normalize(); const up = new V3(0, .16, 0); this.lamp.position.copy(eye).add(up).addScaledVector(f, .06); if (!P.vr) this.lamp.position.add(new V3(1, 0, 0).applyQuaternion(cam.quaternion).multiplyScalar(.12)); this.lamp.target.position.copy(this.lamp.position).add(this.lampDir); if (this.state === 'dead') { this.lamp.position.copy(eye).add(new V3(0, -.55, 0)).addScaledVector(f, .15); this.lamp.target.position.copy(eye).addScaledVector(f, 1.1).add(new V3(0, .1, 0)); } let tk = this.lampOn ? 1 : 0; if (danger > .45 && Math.sin(t * 23) + Math.sin(t * 37.3) + Math.sin(t * 7.1) > 2.35 - danger * 1.5) tk *= .12; if (this.dark > 0) tk *= Math.random() < .3 ? .7 : .1; this.lampK += (tk - this.lampK) * damp(38, dt); if (this.state !== 'dead' && !(this.escape && P.vr)) this.lamp.intensity = (menu ? 5 : 13) * this.lampK;
    this.dark = Math.max(0, this.dark - dt); let b = .94 + .04 * Math.sin(t * 9.1) + .03 * Math.sin(t * 23.7); if (this.dark > 0) b *= this.dark > .7 ? 0 : Math.random() < .5 ? .15 : .9; if (M.rage) b *= .55 + .45 * Math.sin(t * 6.2); if (!(this.escape && P.vr)) U.bake.value = b; const lb = P.vr ? b * .42 : b; this.M.Lamp.color.setRGB(5 * lb * U.tint.value.r, 2.3 * lb * U.tint.value.g, .8 * lb * U.tint.value.b); const pu = .8 + .25 * Math.sin(t * 1.4); this.M.Crystal_Cyan.emissiveIntensity = pu; this.M.Crystal_Red.emissiveIntensity = .7 + .35 * Math.sin(t * 2.3) + (this.hunting ? .6 : 0);
    // lanterns gutter out around it: the only warning you get when it is not making a sound
    const awake = this.state === 'play' && M.state !== 'sleep' && !this.escape; U.mon.value.set(M.o.position.x, awake ? M.o.position.y + 1.4 : -99, M.o.position.z, .06 + .07 * Math.random());
    // nearest small lights
    let L = null, ld = 81; for (const l of this.info.lanterns) { const d = (l[0] - eye.x) ** 2 + (l[1] - eye.y) ** 2 + (l[2] - eye.z) ** 2; if (d < ld) { ld = d; L = l; } } if (L) { this.warm.position.set(L[0], L[1], L[2]); this.warm.intensity = 2.2 * b * clamp(1 - Math.sqrt(ld) / 8.5, 0, 1) * clamp((this.warm.position.distanceTo(M.o.position) - 2.5) / 6, awake ? .08 : 1, 1); } else this.warm.intensity = 0;
    let gg = null, gd = 196; for (const g of this.gems) if (!g.got) { g.o.rotation.y = t * .8; g.o.position.y = g.home.y + Math.sin(t * 1.6 + g.home.x) * .05; g.mat.emissiveIntensity = .5 + .25 * Math.sin(t * 2.4); const d = g.o.position.distanceToSquared(eye); if (d < gd) { gd = d; gg = g; } } if (gg && this.state !== 'dead') { this.gemLight.position.copy(gg.o.position); this.gemLight.position.y += .25; this.gemLight.color.copy(gg.color); this.gemLight.intensity = 5.5 * clamp(1.15 - Math.sqrt(gd) / 13, 0, 1); } else this.gemLight.intensity = 0;
    this.beat(gg, Math.sqrt(gd), dt); if (P.vr) this.oneLight(dt);
    if (gg && this.state === 'play') { if ((this.humT = (this.humT || 0) - dt) < 0 && gd < 170) { this.humT = 3.4; this.audio.play('hum', gg.o.position, .10, { ref: 1.4, wet: .5, vary: 0 }); } }
    this.puffTick(dt); const du = this.dustMotes.material.uniforms; du.eye.value.copy(eye); du.dir.value.copy(this.lampDir); du.on.value = this.lampK; const upv = new V3(0, 1, 0).applyQuaternion(P.vr ? cam.getWorldQuaternion(new THREE.Quaternion()) : cam.quaternion); this.audio.listen(cam, eye, f, upv); this.audio.ambient(dt, eye, { danger, hunt: this.hunting, gems: this.order.length, dead: this.state !== 'play' });
    if (P.vr) { // wrist + floating text
      const h = P.hands[0]; this.wm.visible = this.state === 'play'; this.wm.position.set(0, .052, .05).applyQuaternion(h.quat).add(h.pos); this.wm.quaternion.copy(h.quat).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)));
      if (this.pm.visible) { if ((this.pT -= dt) < 0) this.pm.visible = false; const g = new V3(f.x, 0, f.z).normalize().multiplyScalar(1.7).add(eye); g.y -= .42; if (this.pm.userData.fresh) { this.pm.position.copy(g); this.pm.userData.fresh = false; } this.pm.position.lerp(g, damp(this.pm.position.distanceTo(g) > .7 ? 3.2 : .5, dt)); this.pm.lookAt(eye); this.pm.material.opacity = clamp(this.pT * 2, 0, 1); }
    } else if (this.state === 'play') { this.shk = (this.shk || 0) * Math.exp(-6 * dt); cam.rotation.z += Math.sin(t * 57) * .012 * this.shk; cam.rotation.x += Math.sin(t * 49) * .010 * this.shk; const sp = P.body.vel.length(), fov = 82 + clamp(sp - 5.6, 0, 3) * 2.4; if (Math.abs(fov - cam.fov) > .05) { cam.fov += (fov - cam.fov) * damp(5, dt); cam.updateProjectionMatrix(); } }
  }
  render(dt) { if (this.renderer.xr.isPresenting) { this.renderer.render(this.scene, this.camera); return; } const u = this.film.uniforms; u.t.value = this.time % 97; u.d.value += (this.danger * .8 - u.d.value) * damp(3, dt); u.k.value = this.state === 'dead' ? 1 : Math.max(0, (this.dark - 1) * .4); this.comp.render(dt); }
}

const game = new Game(); if (['localhost', '127.0.0.1'].includes(location.hostname)) window.__hg = game;
(async () => {
  if (window.__hg && new URLSearchParams(location.search).has('emu')) { const { XRDevice, metaQuest3 } = await import('/__dev/iwer.module.js'); const d = window.__xr = new XRDevice(metaQuest3); d.installRuntime({ forceInstall: true }); }
  await game.init();
})().catch(e => { console.error(e); $('#play span').textContent = 'Could not load'; $('#vrnote').textContent = String(e.message || e); });
