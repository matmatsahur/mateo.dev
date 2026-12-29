// Loads the Blender-built mine and gives it its look: triplanar rock, baked lantern light, crystals, dust.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { Collider } from './physics.js';
export const U = { bake: { value: 1 }, tint: { value: new THREE.Color(1, 1, 1) }, time: { value: 0 }, mon: { value: new THREE.Vector4(0, -99, 0, 1) }, lite: { value: 0 } }; // mon: where the Hollow is (lanterns die around it), lite: 1 = skip rock normal maps on slow headsets
const GUTTER = 'mix(uMon.w, 1., smoothstep(2.5, 8.5, distance(vWP, uMon.xyz)))';
const KIND = { Cave: 0, Wood: 1, Metal: 2, Cloth: 3 };

function patch(mat, mode) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uBake: U.bake, uTint: U.tint, uMon: U.mon, uLite: U.lite });
    if (mode === 'cave') Object.assign(s.uniforms, { tC: { value: mat.userData.c }, tN: { value: mat.userData.n } });
    if (mode === 'hide') Object.assign(s.uniforms, { tH: { value: mat.userData.h }, uS: { value: mat.userData.s || 1.6 }, uB: { value: mat.userData.b || .012 } });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aBake; varying vec4 vBake; varying vec3 vWP; varying vec3 vWN;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvBake = aBake; ${mode === 'hide' ? 'vWP = position; vWN = normal;' : 'vWP = (modelMatrix * vec4(position, 1.)).xyz; vWN = mat3(modelMatrix) * normal;'}`);
    let f = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vBake; varying vec3 vWP; varying vec3 vWN; uniform float uBake; uniform vec3 uTint; uniform vec4 uMon; uniform float uLite;
      ${mode === 'cave' ? 'uniform sampler2D tC; uniform sampler2D tN; vec3 gTW; vec3 gWN; float gDet = 1.; const float TS = .28;' : ''}
      ${mode === 'hide' ? 'uniform sampler2D tH; uniform float uS; uniform float uB; float hideH(vec3 p, vec3 w){ return texture2D(tH, p.zy * uS).g * w.x + texture2D(tH, p.xz * uS).g * w.y + texture2D(tH, p.xy * uS).g * w.z; }' : ''}`);
    if (mode === 'cave') f = f.replace('#include <map_fragment>', `gWN = normalize(vWN); gTW = pow(abs(gWN), vec3(5.)); gTW /= gTW.x + gTW.y + gTW.z;
        vec3 alb = texture2D(tC, vWP.zy * TS).rgb * gTW.x + texture2D(tC, vWP.xz * TS).rgb * gTW.y + texture2D(tC, vWP.xy * TS).rgb * gTW.z; diffuseColor.rgb *= alb;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(.42 + dot(alb, vec3(1.1)), .45, .95);')
      .replace('#include <normal_fragment_maps>', `if (uLite < .5) { vec3 nx = texture2D(tN, vWP.zy * TS).xyz * 2. - 1., ny = texture2D(tN, vWP.xz * TS).xyz * 2. - 1., nz = texture2D(tN, vWP.xy * TS).xyz * 2. - 1.;
        nx = vec3(nx.xy + gWN.zy, abs(nx.z) * gWN.x); ny = vec3(ny.xy + gWN.xz, abs(ny.z) * gWN.y); nz = vec3(nz.xy + gWN.xy, abs(nz.z) * gWN.z);
        vec3 wn = normalize(nx.zyx * gTW.x + ny.xzy * gTW.y + nz.xyz * gTW.z); gDet = .35 + .65 * pow(clamp(dot(wn, gWN), 0., 1.), 5.) + .35 * (wn.y - gWN.y); normal = normalize((viewMatrix * vec4(wn, 0.)).xyz); }`);
    if (mode === 'hide') f = f.replace('#include <map_fragment>', 'diffuseColor.rgb *= vBake.rgb * 1.15;')
      .replace('#include <normal_fragment_maps>', `vec3 hw = pow(abs(normalize(vWN)), vec3(4.)); hw /= hw.x + hw.y + hw.z; float hh = hideH(vWP, hw) * uB; vec3 sp = -vViewPosition, sx = dFdx(sp), sy = dFdy(sp), r1 = cross(sy, normal), r2 = cross(normal, sx); float dt = dot(sx, r1);
        vec3 gr = sign(dt) * (dFdx(hh) * r1 + dFdy(hh) * r2); normal = normalize(abs(dt) * normal - gr);`);
    f = f.replace('#include <aomap_fragment>', mode === 'hide' ? 'reflectedLight.indirectDiffuse *= vBake.a; float nearK = clamp(length(vViewPosition) / .9, .15, 1.); nearK *= nearK; reflectedLight.directDiffuse *= (.35 + .65 * vBake.a) * nearK; reflectedLight.directSpecular *= vBake.a * nearK;' :
      `vec3 bl = vBake.rgb * vBake.rgb * 4. * uBake * uTint * ${GUTTER}${mode === 'cave' ? ' * max(gDet, 0.)' : ''}; float bao = vBake.a; reflectedLight.indirectDiffuse *= bao; reflectedLight.indirectDiffuse += diffuseColor.rgb * bl; reflectedLight.directDiffuse *= .45 + .55 * bao; reflectedLight.directSpecular *= bao;`);
    s.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => 'hg-' + mode; return mat;
}

function lampMat() { // the glowing glass itself, dimmed the same way
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 2.3, .8) }); m.onBeforeCompile = s => {
    s.uniforms.uMon = U.mon; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; uniform vec4 uMon;').replace('#include <map_fragment>', `diffuseColor.rgb *= ${GUTTER};`);
  }; m.customProgramCacheKey = () => 'hg-lamp'; return m;
}

export async function loadWorld(renderer, onProgress) {
  const mgr = new THREE.LoadingManager(); let done = 0; mgr.onProgress = (u, l, t) => onProgress && onProgress(Math.max(done, done = l / Math.max(t, 12)));
  const tl = new THREE.TextureLoader(mgr), aniso = Math.min(/OculusBrowser|Quest/.test(navigator.userAgent) ? 4 : 8, renderer.capabilities.getMaxAnisotropy());
  const tex = (n, srgb) => tl.loadAsync(`assets/tex/${n}.jpg`).then(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; });
  const draco = new DRACOLoader(mgr); draco.setDecoderPath('vendor/three/addons/libs/draco/'); const gl = new GLTFLoader(mgr); gl.setDRACOLoader(draco); const glb = n => gl.loadAsync(`assets/${n}.glb`);
  const [info, mine, objects, hollow, rc, rn, wc, wn, mc, mn, hh] = await Promise.all([fetch('assets/mine.json').then(r => r.json()), glb('mine'), glb('objects'), glb('hollow'), tex('rock_c', 1), tex('rock_n'), tex('wood_c', 1), tex('wood_n'), tex('metal_c', 1), tex('metal_n'), tex('hide_h')]);
  draco.dispose(); const S = (o, m = 'std') => { const { userData, ...r } = o, x = new THREE.MeshStandardMaterial(r); Object.assign(x.userData, userData || {}); return patch(x, m); };
  const M = {
    Cave: S({ userData: { c: rc, n: rn }, roughness: .8 }, 'cave'), Wood: S({ map: wc, normalMap: wn, roughness: .82 }), Metal: S({ map: mc, normalMap: mn, roughness: .55, metalness: .45 }), Bone: S({ color: 0x9c8f72, roughness: .6 }), Cloth: S({ color: 0x3a3128, roughness: 1 }), Paint: S({ color: 0xc9bb98, roughness: .9 }), Blood: S({ color: 0x6b0d08, roughness: .4 }),
    Lamp: lampMat(), Crystal_Cyan: new THREE.MeshStandardMaterial({ color: 0x0a5a70, emissive: 0x18b8e8, emissiveIntensity: .85, roughness: .12, flatShading: true }), Crystal_Red: new THREE.MeshStandardMaterial({ color: 0x5a0508, emissive: 0xff1420, emissiveIntensity: .8, roughness: .12, flatShading: true }),
    Hide: S({ userData: { h: hh, s: 1.7, b: .016 }, roughness: .5 }, 'hide'), Fur: S({ userData: { h: hh, s: 9, b: .004 }, roughness: .85 }, 'hide'), Palm: S({ userData: { h: hh, s: 7, b: .003 }, roughness: .6, color: 0xffd8cc }, 'hide'), Teeth: new THREE.MeshStandardMaterial({ color: 0xa8946a, roughness: .3 }), Mouth: new THREE.MeshStandardMaterial({ color: 0x4a0608, roughness: .22 }), EyeGem: new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, .13, .16), fog: false }),
  };
  M.Palm.color.multiplyScalar(2.2); M.Fur.color.multiplyScalar(2.4);
  const fix = (m, name) => { const g = m.geometry; if (g.attributes.color) { let a = g.attributes.color; g.setAttribute('aBake', a); g.deleteAttribute('color'); } else g.setAttribute('aBake', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 4).map((_, i) => i % 4 === 3 ? 1 : .13), 4)); m.material = M[name] || M.Metal; };
  const world = new THREE.Group(), solids = [];
  mine.scene.updateMatrixWorld(true);
  mine.scene.traverse(m => { if (!m.isMesh) return; const [k, c] = (m.name.includes('|') ? m.name : m.parent.name).split('|'); fix(m, k); m.matrixAutoUpdate = false; m.castShadow = k !== 'Lamp'; m.receiveShadow = true; if (c === 'col') { m.geometry.userData = { matrix: m.matrixWorld, kind: KIND[k] || 0 }; solids.push(m.geometry); } });
  world.add(mine.scene); const col = new Collider(solids), parts = {};
  const matOf = m => (m.material && m.material.name) || '';
  objects.scene.traverse(m => { if (m.isMesh) { const n = matOf(m); m.userData.mat = n; if (n !== 'Gem') fix(m, n); } }); for (const o of [...objects.scene.children]) { parts[o.name] = o; }
  // gate
  const gate = parts.LiftGate; gate.removeFromParent(); gate.position.set(...info.gate); world.add(gate); const box = { on: true, min: new THREE.Vector3(-1.32, 0, info.gate[2] - .06), max: new THREE.Vector3(1.32, 2.75, info.gate[2] + .06) }; col.boxes.push(box);
  // monster
  const beast = hollow.scene; beast.traverse(m => { if (m.isMesh) { const n = matOf(m); fix(m, n); m.frustumCulled = false; m.castShadow = true; } });
  return { info, world, col, parts, gate, gateBox: box, beast, clips: hollow.animations, M };
}

// floating dust that only shows inside the headlamp beam
export function makeDust(n = 420) {
  const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), s = new Float32Array(n); for (let i = 0; i < n; i++) { p[i * 3] = Math.random() * 9; p[i * 3 + 1] = Math.random() * 6; p[i * 3 + 2] = Math.random() * 9; s[i] = Math.random(); }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('s', new THREE.BufferAttribute(s, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { eye: { value: new THREE.Vector3() }, dir: { value: new THREE.Vector3() }, t: U.time, on: { value: 1 }, px: { value: 1 } },
    vertexShader: `attribute float s; uniform vec3 eye, dir; uniform float t, on, px; varying float a; void main(){ vec3 B = vec3(9.,6.,9.); vec3 q = position + vec3(sin(t*.13+s*40.), t*.05*(s-.3), cos(t*.11+s*70.))*.6; q = eye + mod(q - eye, B) - B*.5; vec3 d = q - eye; float L = length(d); float c = smoothstep(.80,.97,dot(d/L,dir)); a = c*on*.34*smoothstep(4.6,1.,L)*smoothstep(.25,.7,L)*(.4+.6*s); vec4 mv = viewMatrix*vec4(q,1.); gl_Position = projectionMatrix*mv; gl_PointSize = clamp(px*(1.+s*1.6)/-mv.z, 1., 7.); }`,
    fragmentShader: `varying float a; void main(){ float r = length(gl_PointCoord-.5); gl_FragColor = vec4(vec3(1.,.93,.8)*a*smoothstep(.5,.05,r),1.); }` });
  const o = new THREE.Points(g, m); o.frustumCulled = false; return o;
}
