import * as THREE from 'three';
const sites = new Set(), mats = {};
const mat = c => mats[c] ??= new THREE.MeshStandardMaterial({ color: c, roughness: .8 });
const F = 3.4;
const TYPES = { downtown: ['office','hotel','restaurant','police','nightclub','government','shop'], midtown: ['apartment','shop','restaurant','school','hospital','house'],
  beach: ['shop','hotel','restaurant','nightclub'], suburb: ['house'], industrial: ['warehouse','garage'], rural: ['house'] };
export function assign(list) {
  const count = {};
  list.forEach((b, i) => {
    if (b.slope > .25 || (i % 4 && b.kind !== 'rural')) return;
    const t = TYPES[b.kind]; count[b.kind] = (count[b.kind] || 0) + 1;
    b.type = t[count[b.kind] % t.length];
    b.floors = b.h >= 7 && b.d >= 9 && b.type !== 'garage' ? 2 : 1;
    b.top = b.floors * F + .3; b.face = -b.side;
  });
}
function box(s, parent, cols, w, h, d, x, y, z, color, solid = true) {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color)); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o);
  if (!solid) return o;
  const { b, R, phys } = s, c = Math.cos(b.rot), n = Math.sin(b.rot);
  o.userData.col = phys.createCollider(R.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(b.x + x * c + z * n, b.y + y, b.z - x * n + z * c)
    .setRotation({ x: 0, y: Math.sin(b.rot / 2), z: 0, w: Math.cos(b.rot / 2) }));
  cols.push(o.userData.col); return o;
}
function sign(text) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 48; const g = c.getContext('2d');
  g.fillStyle = '#12343b'; g.fillRect(0, 0, 256, 48); g.fillStyle = '#fff4d6'; g.font = 'bold 28px system-ui'; g.textAlign = 'center'; g.fillText(text, 128, 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(3.2, .6), new THREE.MeshBasicMaterial({ map: t }));
}
export function shell(b, scene, phys, R, cols) {
  const g = new THREE.Group(); g.position.set(b.x, b.y, b.z); g.rotation.y = b.rot; scene.add(g);
  const s = { b, g, phys, R, open: false, lit: true, inside: null, seats: [] };
  const { w, d, face: f } = b, wall = [0xd9a58b, 0xe8d9b5, 0x8fb3a8, 0xaab7c4][Math.floor(b.s * 4)];
  const add = (...a) => box(s, g, cols, ...a);
  add(w, .4, d, 0, 0, 0, 0x8a7866);
  for (let n = 0; n < b.floors; n++) {
    const y = .2 + n * F + F / 2;
    add(.3, F, d, -w / 2, y, 0, wall); add(.3, F, d, w / 2, y, 0, wall); add(w, F, .3, 0, y, -f * d / 2, wall);
    if (n) add(w, F, .3, 0, y, f * d / 2, wall);
    else { const side = w / 2 - .8; for (const k of [-1, 1]) add(side, F, .3, k * (.8 + side / 2), y, f * d / 2, wall); add(1.6, F - 2.6, .3, 0, .2 + 2.6 + (F - 2.6) / 2, f * d / 2, wall); }
    for (const x of [-w / 2, w / 2]) add(.36, 1.3, 2, x, y + .1, 0, 0x9fd0e0, false);
    for (const x of [-w / 3, w / 3]) add(1.5, 1.3, .36, x, y + .1, f * d / 2, 0x9fd0e0, false);
  }
  add(w + .5, .3, d + .5, 0, b.floors * F + .15, 0, 0x6b625c);
  if (b.floors > 1) {                                   // stairs and upper floor with a stairwell
    const z0 = f * (d / 2 - 1.6);
    for (let i = 0; i < 14; i++) { const h = (i + 1) * F / 14; add(1.3, h, .36, -w / 2 + .85, .2 + h / 2, z0 - f * (i + .5) * .36, 0x9b7b5b); }
    add(w - 1.65, .2, d, .825, F + .1, 0, 0x8a7866);
    const end = z0 - f * 14 * .36, len = Math.abs(-f * d / 2 - end);
    add(1.65, .2, len, -w / 2 + .825, F + .1, end - f * len / 2, 0x8a7866);
  }
  s.hinge = new THREE.Group(); s.hinge.position.set(-.8, .2, f * d / 2); g.add(s.hinge);
  s.door = box(s, g, cols, 1.6, 2.6, .12, 0, 1.5, f * d / 2, 0x7a3b2a); s.hinge.attach(s.door);
  const label = sign(b.type[0].toUpperCase() + b.type.slice(1)); label.position.set(0, 3.15, f * (d / 2 + .2)); label.rotation.y = f > 0 ? 0 : Math.PI; g.add(label);
  sites.add(s);
  return () => { unfurnish(s); sites.delete(s); scene.remove(g); g.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); label.material.map.dispose(); label.material.dispose(); };
}
function furnish(s) {
  const { b } = s, { w, d, face: f } = b, g = new THREE.Group(), cols = []; s.g.add(g); s.inside = { g, cols }; s.seats = [];
  const left = b.floors > 1 ? -w / 2 + 2.2 : -w / 2 + .8, right = w / 2 - .8;
  const at = v => -f * (d / 2 - v);                     // v = distance from the back wall
  const put = (bw, h, bd, x, v, color, y = .2, solid = true) => box(s, g, cols, bw, h, bd, x, y + h / 2, at(v), color, solid);
  const chair = (x, v, y = .2, color = 0x2a9d8f) => { put(.6, .45, .6, x, v, color, y); put(.6, .6, .12, x, v - .28, color, y + .45, false); s.seats.push({ x, y: y + .45, z: at(v) }); };
  const table = (x, v) => { put(1.3, .1, .9, x, v, 0xc49a6c, .95); put(.15, .75, .15, x, v, 0x444444); };
  const bed = (x, v, y) => { put(1.5, .5, 2.2, x, v, 0x6c5b7b, y); put(1.3, .15, .5, x, v - .75, 0xffffff, y + .5, false); };
  const mid = (left + right) / 2, t = b.type;
  if (['house', 'apartment', 'hotel'].includes(t)) {
    put(2.4, .45, .9, mid, 1.2, 0xc8553d); put(2.4, .6, .25, mid, .65, 0xc8553d, .65); s.seats.push({ x: mid, y: .65, z: at(1.2) });
    table(mid, 3); put(1, 1.8, .5, right - .3, .7, 0x6b4a32);
    if (b.floors > 1) { bed(right - .8, 1.6, F + .2); put(1, 1.2, .5, mid, .6, 0x6b4a32, F + .2); } else bed(right - .8, d - 3, .2);
  } else if (t === 'restaurant' || t === 'nightclub') {
    put(right - left - 1, 1.1, .7, mid, 1.2, 0x5b3a29);
    if (t === 'nightclub') for (let i = 0; i < 12; i++) put(.9, .03, .9, mid - 1.5 + (i % 4), 3.4 + Math.floor(i / 4), [0xff4f8b, 0x38d9ff, 0xffd23f][i % 3], .2, false);
    else for (const x of [left + .8, right - .8]) for (const v of [3.4, d - 3]) { table(x, v); chair(x, v - 1); }
  } else if (t === 'shop' || t === 'warehouse' || t === 'garage') {
    for (const x of [left, right - .2]) for (let v = 2; v < d - 2; v += 2.2) t === 'shop' ? (put(.5, 1.7, 1.6, x, v, 0x8d99ae), put(.55, .3, 1.4, x, v, 0xffd23f, 1.1, false)) : put(1.2, 1.2, 1.2, x, v, 0xb08455);
    put(2, 1.1, .6, mid, 1.3, 0x5b3a29);
  } else if (t === 'hospital') {
    for (const x of [left + .5, right - .5]) bed(x, 1.6, .2);
    put(2, 1.1, .6, mid, d - 3, 0xf4f4f4); chair(left + .5, 4);
  } else {                                              // office, police, school, government
    for (const x of [left + .8, right - .8]) for (const v of [2, 4.5]) { table(x, v); chair(x, v - .9, .2, 0x33415c); put(.6, .4, .08, x, v + .2, 0x111111, 1.05, false); }
    put(2.2, 1.6, .4, mid, .5, t === 'school' ? 0x2f5d45 : 0x8d99ae, .9);
    if (b.floors > 1) { table(mid, 2); chair(mid, 1.1, F + .2); put(1.4, 1.6, .5, right - .7, .6, 0x6b4a32, F + .2); }
  }
}
function unfurnish(s) {
  if (!s.inside) return;
  s.inside.cols.forEach(c => s.phys.removeCollider(c, false)); s.inside.g.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); s.g.remove(s.inside.g); s.inside = null;
}
// Loads nearby interiors and returns the closest usable thing as { text, act }.
export function updateInteriors(dt, player, light) {
  const p = player.root.position; let best = null, bd = 1e9, lamp = null, indoors = false;
  for (const s of sites) {
    const { b } = s, dx = p.x - b.x, dz = p.z - b.z, dist = Math.hypot(dx, dz), f = b.face;
    if (dist < 35 && !s.inside) furnish(s); else if (dist > 50) unfurnish(s);
    s.hinge.rotation.y += ((s.open ? f * 1.7 : 0) - s.hinge.rotation.y) * Math.min(1, dt * 8);
    if (dist > 20) continue;
    const c = Math.cos(b.rot), n = Math.sin(b.rot), x = dx * c - dz * n, z = dx * n + dz * c, y = p.y - b.y;
    const within = Math.abs(x) < b.w / 2 && Math.abs(z) < b.d / 2 && y < b.floors * F;
    if (within) { indoors = true; lamp = s; }
    const offer = (r, lx, ly, lz, text, act) => { const q = Math.hypot(x - lx, z - lz); if (q < r && Math.abs(y - ly) < 1.3 && q < bd) { bd = q; best = { text, act }; } };
    if (!s.open || Math.abs(z - f * b.d / 2) > .7) offer(2, 0, .2, f * b.d / 2, s.open ? 'Close door' : 'Open door', () => { s.open = !s.open; s.door.userData.col.setEnabled(!s.open); });
    if (within) {
      offer(1.2, 1.3, .2, f * (b.d / 2 - .4), s.lit ? 'Lights off' : 'Lights on', () => s.lit = !s.lit);
      for (const q of s.seats) offer(1.2, q.x, q.y - .45, q.z, 'Sit', () => player.sit(b.x + q.x * c + q.z * n, b.y + q.y, b.z - q.x * n + q.z * c, b.rot + (f > 0 ? 0 : Math.PI)));
    }
  }
  light.intensity = lamp?.lit ? 25 : 0;
  if (lamp) light.position.set(lamp.b.x, p.y + 2.3, lamp.b.z);
  return { best: player.sitting ? { text: 'Stand up', act: () => player.stand() } : best, indoors };
}
