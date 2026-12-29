// Local test driver (served only by tools/server.mjs at /__tools/drive.js). Steps the game without real-time frames.
const g = window.__hg; g.manual = true; g.noLock = true; const r2 = x => +x.toFixed(2);
window.T = { g,
  run(sec, o = {}) { const n = Math.round(sec * 60); for (let i = 0; i < n; i++) { if (o.each && o.each(i / 60, i) === false) break; g.tick(1 / 60); } return T.s(); },
  keys(...k) { g.player.key = {}; for (const x of k) g.player.key[x] = true; },
  s() { const p = g.player.body; return { st: g.state, pos: p.pos.toArray().map(r2), v: r2(p.vel.length()), gr: p.grounded > 0, m: g.monster.state, mp: g.monster.pos.toArray().map(r2), gems: g.order.length }; },
  at(x, y, z, yaw = 0, pitch = 0) { const P = g.player; P.body.pos.set(x, y, z); P.body.vel.set(0, 0, 0); P.yaw = yaw; P.pitch = pitch; P.camY = y; P.grab = [null, null]; },
  face(x, z) { const p = g.player.body.pos; g.player.yaw = Math.atan2(p.x - x, p.z - z); },
  tile(cols, w, h) { let c = document.getElementById('sheet'); if (!c) { c = document.createElement('canvas'); c.id = 'sheet'; c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:99;object-fit:contain;background:#222'; document.body.append(c); } c.width = cols * w; c.height = 0; T.c = c; T.cw = w; T.ch = h; T.cols = cols; T.list = []; },
  snap(label = '') { g.render(1 / 60); const o = document.createElement('canvas'); o.width = T.cw; o.height = T.ch; const x = o.getContext('2d'); x.drawImage(g.renderer.domElement, 0, 0, T.cw, T.ch); x.fillStyle = '#fff'; x.font = '15px sans-serif'; x.fillText(label, 8, 18); T.list.push(o); const rows = Math.ceil(T.list.length / T.cols); T.c.height = rows * T.ch; const y = T.c.getContext('2d'); T.list.forEach((q, i) => y.drawImage(q, (i % T.cols) * T.cw, (i / T.cols | 0) * T.ch)); },
  // bright inspection shots of the scenery: look([[x,y,z, tx,ty,tz, 'label'], ...])
  look(views, cols = 3, w = 480, h = 300) { T.hide(); T.tile(cols, w, h); g.state = 'menu'; g.monster.state = 'out'; for (const [x, y, z, tx, ty, tz, l] of views) { g.dark = 0; g.after(1 / 60); g.scene.fog.density = .004; g.hemi.intensity = 5; g.hemi.color.set(0xffffff); g.hemi.groundColor.set(0x888888); g.danger = 0; g.lamp.intensity = 0; g.player.hands.forEach(q => q.show(false)); g.camera.position.set(x, y, z); g.camera.lookAt(tx, ty, tz); g.camera.updateMatrixWorld(); T.snap(l || ''); } },
  hide() { const c = document.getElementById('sheet'); c && c.remove(); } };
export default 1;
