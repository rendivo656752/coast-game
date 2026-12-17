import * as THREE from 'three';
import { assign, shell } from './interiors.js';
export const CHUNK = 200, HALF = 1000, CITY_Y = 6;
const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
function noise(x, z) {
  const i = Math.floor(x), k = Math.floor(z), u = smooth(0, 1, x - i), v = smooth(0, 1, z - k);
  const a = hash(i, k), b = hash(i + 1, k), c = hash(i, k + 1), d = hash(i + 1, k + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const riverX = z => -430 + Math.sin(z / 90) * 45;
function base(x, z) {
  let h = 4 + noise(x / 130, z / 130) * 16 + noise(x / 40, z / 40) * 3;
  h += smooth(280, 850, -z) * noise(x / 220, z / 220) * 150;
  h += (CITY_Y - h) * (1 - smooth(230, 360, Math.hypot(x, z)));
  h += (CITY_Y - h) * (1 - smooth(130, 200, Math.hypot(x - 410, z - 100)));     // industrial pad
  const edge = z + noise(x / 90, 3) * 50;
  return h + (-12 - h) * smooth(400, x > 450 ? 425 : 530, edge);        // beaches, cliffs in the east
}
function wet(h, x, z) {                                                 // lake and river
  h += (-8 - h) * (1 - smooth(65, 125, Math.hypot(x - riverX(-300), z + 300)));
  if (z > -300) h += (-4 - h) * (1 - smooth(12, 34, Math.abs(x - riverX(z))));
  return h;
}
const grid = new Map(), cell = (i, k) => i + ',' + k;
function near(x, z, fn) {
  const i = Math.floor(x / 32), k = Math.floor(z / 32);
  for (let a = i - 1; a <= i + 1; a++) for (let b = k - 1; b <= k + 1; b++) for (const q of grid.get(cell(a, b)) || []) fn(q, Math.hypot(q.p.x - x, q.p.z - z));
}
export function height(x, z) {
  let sum = 0, weight = 0, edge = 99;
  near(x, z, (q, d) => { const R = q.w / 2 + 14; if (d < R) { const k = (1 - d / R) ** 4; sum += q.p.y * k; weight += k; edge = Math.min(edge, d - q.w / 2); } });
  let h = base(x, z);
  if (weight) h += (sum / weight - h) * (1 - smooth(4, 14, edge));      // grade land to meet roads
  return wet(h, x, z);
}
export const roads = [];
const on = (i, t) => roads[i].pts[Math.round(t * (roads[i].pts.length - 1))];
function road(w, path, type) {                                          // [road, fraction] joins an existing road
  const ends = [path[0], path[path.length - 1]].map(e => typeof e[0] === 'object' ? on(...e[0]) : null);
  const ctrl = path.map(e => { const j = typeof e[0] === 'object' ? on(...e[0]) : null; return new THREE.Vector3(j ? j.x : e[0], 0, j ? j.z : e[1]); });
  const curve = new THREE.CatmullRomCurve3(ctrl), pts = curve.getSpacedPoints(Math.max(8, Math.ceil(curve.getLength() / 4)));
  const raw = pts.map(p => Math.max(4, base(p.x, p.z))), n = pts.length - 1;
  pts.forEach((p, i) => { const s = raw.slice(Math.max(0, i - 8), i + 9); p.y = s.reduce((a, b) => a + b) / s.length; });
  ends.forEach((j, e) => { if (!j) return; const diff = j.y - pts[e * n].y; pts.forEach((p, i) => p.y += diff * Math.max(0, 1 - Math.abs(i - e * n) / 20)); });
  roads.push({ w, pts, type });
  for (const p of pts) { const k = cell(Math.floor(p.x / 32), Math.floor(p.z / 32)); if (!grid.has(k)) grid.set(k, []); grid.get(k).push({ p, w }); }
  return roads.length - 1;
}
const ring = road(10, Array.from({ length: 17 }, (_, i) => [Math.cos(i / 8 * Math.PI) * 26, Math.sin(i / 8 * Math.PI) * 26]));
const west = road(14, [[[ring, .5]], [-140,-12], [-270,25], [-430,10], [-600,40], [-780,-30]]);
const east = road(14, [[[ring, 0]], [130,18], [260,-35], [420,-10], [600,60], [780,20]]);
const north = road(10, [[[ring, .75]], [-20,-95], [-95,-150], [-150,-260], [-60,-370]]);
const south = road(12, [[[ring, .125]], [75,80], [110,170], [115,300]]);
road(12, [[-780,250], [-600,300], [-430,285], [-270,310], [-90,265], [[south, 1]], [280,285], [440,320], [620,290], [780,330]]);
const coast = 5;
road(14, [[[west, 1]], [-800,120], [[coast, 0]]], 'hwy');
road(14, [[[east, 1]], [800,180], [[coast, 1]]], 'hwy');
road(7, [[[north, 1]], [60,-440], [-30,-520], [100,-600], [40,-700], [130,-780]]);   // mountain road
road(9, [[[west, 1]], [-690,-220], [-520,-440], [-300,-420], [[north, 1]]]);          // country loop by the lake
road(7, [[[west, .25]], [-150,70], [-95,115], [-125,180], [[coast, .42]]]);
road(7, [[[east, .2]], [145,-55], [105,-105], [135,-190], [[north, .7]]]);
const sub = road(8, [[[west, .5]], [-320,100], [-290,180], [-330,240], [[coast, .24]]]);
const bulb = (x, z) => road(7, Array.from({ length: 9 }, (_, i) => [x + Math.cos(i / 4 * Math.PI) * 10, z + Math.sin(i / 4 * Math.PI) * 10]));
for (const [t, x, z] of [[.25,-250,80], [.5,-380,150], [.75,-245,205]]) { road(7, [[[sub, t]], [(on(sub, t).x + x) / 2, z + 18], [x, z]]); bulb(x - 10, z); }
const ind = road(10, [[[east, .5]], [380,90], [340,170], [420,200], [520,160], [[east, .72]]]);
road(9, [[[ind, .4]], [360,240], [[coast, .72]]]);

const nearRoad = (x, z, pad) => { let hit = false; near(x, z, (q, d) => { if (d < q.w / 2 + pad) hit = true; }); return hit; };
export const district = (x, z) => Math.hypot(x, z) < 110 ? 'downtown' : Math.hypot(x, z) < 230 ? 'midtown' : z > 210 && x > -200 ? 'beach' : x > 280 && z > -60 ? 'industrial' : x < -200 && x > -400 && z > -80 ? 'suburb' : 'rural';
export const buildings = [];
roads.forEach((r, ri) => {
  if (r.type === 'hwy') return;
  for (let i = 5; i < r.pts.length - 4; i += 5) for (const side of [-1, 1]) {
    const a = r.pts[i], t = r.pts[i + 1].clone().sub(a).setY(0).normalize(), s = hash(i, ri * 9 + side);
    const kind = district(a.x, a.z), big = kind === 'industrial';
    if (kind === 'rural' && s < .9) continue;
    const w = big ? 16 + s * 6 : 9 + s * 7, d = big ? 16 : 9 + hash(s, 1) * 5, off = r.w / 2 + d / 2 + 5;
    const x = a.x - t.z * off * side, z = a.z + t.x * off * side, rad = Math.hypot(w, d) / 2;
    if (nearRoad(x, z, Math.max(w, d) / 2 + 1) || buildings.some(b => Math.hypot(b.x - x, b.z - z) < rad + b.rad)) continue;
    const ys = [[0,0],[1,1],[1,-1],[-1,1],[-1,-1]].map(([u, v]) => height(x + u * rad * .7, z + v * rad * .7));
    const y = Math.min(...ys);
    if (y < 2.5 || Math.max(...ys) - y > 3) continue;
    const h = kind === 'downtown' ? 20 + hash(s, 2) * 45 : kind === 'beach' ? 8 + hash(s, 3) * 16 : big ? 7 : kind === 'midtown' ? 7 + hash(s, 3) * 9 : 4.5;
    buildings.push({ side, slope: Math.max(...ys) - y, x, y, z, w, d, rad, s, h, kind, rot: Math.atan2(-t.z, t.x) });
  }
});

assign(buildings);
const mat = c => new THREE.MeshStandardMaterial({ color: c, roughness: .9 });
function windows(wall, glass) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); g.fillStyle = wall; g.fillRect(0, 0, 64, 64);
  g.fillStyle = glass; g.fillRect(12, 12, 40, 40); g.fillStyle = wall; g.fillRect(30, 12, 4, 40);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
let styles;
function building(b, group) {
  styles ??= [['#d9a58b','#355c68'],['#e8d9b5','#4a6670'],['#8fb3a8','#23404a'],['#aab7c4','#2b4d6f'],['#b9735b','#33424a']].map(s => windows(...s));
  const i = { downtown: 3, beach: 1 + (b.s > .5), industrial: 4, suburb: 0, rural: 2, midtown: Math.floor(b.s * 5) }[b.kind], g = new THREE.Group();
  const box = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); };
  const face = len => { const t = styles[i].clone(); t.repeat.set(Math.round(len / 3), Math.round(b.h / 3.2)); return new THREE.MeshStandardMaterial({ map: t }); };
  const side = face(b.d), front = face(b.w), roof = mat(0x6b625c);
  if (b.type) {                                        // only the floors above the interior
    if (b.h > b.top + 1) box(b.w, b.h - b.top, b.d, [side, side, roof, roof, front, front], 0, (b.h + b.top) / 2, 0);
    g.position.set(b.x, b.y, b.z); g.rotation.y = b.rot; group.add(g); return;
  }
  box(b.w, b.h, b.d, [side, side, roof, roof, front, front], 0, b.h / 2, 0);
  box(b.w + .6, .7, b.d + .6, roof, 0, b.h + .1, 0);
  box(b.w, 3, b.d, roof, 0, -1.5, 0);
  if (b.kind === 'suburb' || b.kind === 'rural') { const r = new THREE.Mesh(new THREE.ConeGeometry(1, 3, 4).rotateY(Math.PI / 4), mat(b.s > .5 ? 0x9c4632 : 0x46545e)); r.scale.set(b.w * .75, 1, b.d * .75); r.position.y = b.h + 1.8; r.castShadow = true; g.add(r); }
  else if (b.kind === 'industrial') for (let x = -b.w / 3; x <= b.w / 3; x += b.w / 3) box(2, 3, b.d * .8, mat(0x9aa0a3), x, b.h + 1.5, 0);
  else box(3, 2, 3, roof, b.s * 3 - 1.5, b.h + 1.3, 0);
  for (const f of [-1, 1]) {
    box(2, 3, .3, mat(0x3a2b26), 0, 1.5, f * b.d / 2);
    if (b.kind !== 'downtown') box(b.w * .7, .25, 1.6, mat(i % 2 ? 0xc8553d : 0x2a9d8f), 0, 3.4, f * (b.d / 2 + .7));
  }
  g.position.set(b.x, b.y, b.z); g.rotation.y = b.rot; group.add(g);
}
const trunkG = new THREE.CylinderGeometry(.25, .4, 3, 6).translate(0, 1.5, 0);
const pineG = new THREE.ConeGeometry(2.2, 6, 7).translate(0, 5.5, 0);
const oakG = new THREE.IcosahedronGeometry(2.6, 1).translate(0, 4.6, 0);
const rockG = new THREE.DodecahedronGeometry(1), rockM = mat(0x85827a);
const trunkM = mat(0x6b4a32), leafM = mat(0xffffff), groundM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), roadM = new THREE.MeshStandardMaterial({ color: 0x3d4248, side: THREE.DoubleSide }), lineM = new THREE.MeshBasicMaterial({ color: 0xf2d16b, side: THREE.DoubleSide });

function ribbon(pts, w, lift, m, group) {
  const v = [], idx = [];
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / l * w / 2, nz = (b.x - a.x) / l * w / 2;
    for (const s of [-1, 1]) v.push(p.x + nx * s, p.y + lift, p.z + nz * s);
    if (i) { const n = i * 2; idx.push(n - 2, n - 1, n, n - 1, n + 1, n); }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(idx); g.computeVertexNormals();
  const o = new THREE.Mesh(g, m); o.receiveShadow = m !== lineM; group.add(o);
}
export function makeChunk(cx, cz, scene, phys, R) {
  const group = new THREE.Group(), colliders = [], shells = [], ox = cx * CHUNK, oz = cz * CHUNK;
  const geo = new THREE.PlaneGeometry(CHUNK, CHUNK, 40, 40).rotateX(-Math.PI / 2).translate(ox + CHUNK / 2, 0, oz + CHUNK / 2);
  const pos = geo.attributes.position, col = [], c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), y = height(x, z); pos.setY(i, y);
    c.set(y < 3 ? 0xe5cf98 : y > 75 ? 0xf1f0ea : y > 45 ? 0x7d7a70 : Math.hypot(x, z) < 225 ? 0xaaa79a : 0x6f9a52).multiplyScalar(.92 + hash(x, z) * .12);
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, groundM); ground.receiveShadow = true; group.add(ground);
  colliders.push(phys.createCollider(R.ColliderDesc.trimesh(new Float32Array(pos.array), new Uint32Array(geo.index.array))));
  const inside = p => p.x >= ox && p.x < ox + CHUNK && p.z >= oz && p.z < oz + CHUNK;
  for (const r of roads) {
    let run = [];
    for (const p of r.pts) { run.push(p); if (!inside(p)) { if (run.length > 1 && inside(run[run.length - 2])) { ribbon(run, r.w, .15, roadM, group); ribbon(run, .25, .18, lineM, group); } run = [p]; } }
    if (run.length > 1) { ribbon(run, r.w, .15, roadM, group); ribbon(run, .25, .18, lineM, group); }
  }
  for (const b of buildings) if (inside(b)) {
    building(b, group);
    if (b.type) shells.push(shell(b, scene, phys, R, colliders));
    const low = b.type ? b.top : 0;
    if (b.h > low + 1) colliders.push(phys.createCollider(R.ColliderDesc.cuboid(b.w / 2, (b.h - low) / 2, b.d / 2).setTranslation(b.x, b.y + (b.h + low) / 2, b.z)
      .setRotation({ x: 0, y: Math.sin(b.rot / 2), z: 0, w: Math.cos(b.rot / 2) })));
  }
  const block = (w, h, d, x, y, z, rot, color) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color)); o.position.set(x, y, z); o.rotation.y = rot; o.castShadow = o.receiveShadow = true; group.add(o);
    colliders.push(phys.createCollider(R.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z).setRotation({ x: 0, y: Math.sin(rot / 2), z: 0, w: Math.cos(rot / 2) })));
  };
  for (const r of roads) r.pts.forEach((p, i) => {                        // bridge decks over water
    const q = r.pts[i + 1];
    if (!q || !inside(p) || height(p.x, p.z) > p.y - 1) return;
    const rot = Math.atan2(q.x - p.x, q.z - p.z), mx = (p.x + q.x) / 2, mz = (p.z + q.z) / 2, y = (p.y + q.y) / 2;
    block(r.w + 1, .6, p.distanceTo(q) + .6, mx, y - .2, mz, rot, 0x777c80);
    if (i % 5 === 0) block(2, 12, 2, mx, y - 6.5, mz, rot, 0x8d8a80);
  });
  for (const x of [-60, 20, 190]) for (let z = 400; z < 500; z += 10) if (inside({ x, z }) && height(x, z) < .8) block(6, .5, 10.2, x, .8, z, 0, 0x8a6a48);
  const spots = [];
  for (let i = 0; i < 260; i++) {
    const x = ox + hash(cx + i, cz) * CHUNK, z = oz + hash(cz - i, cx + 7) * CHUNK, y = height(x, z);
    if (y > 3 && y < 60 && district(x, z) !== 'downtown' && district(x, z) !== 'midtown' && !buildings.some(b => Math.hypot(b.x - x, b.z - z) < b.rad + 3) && noise(x / 100, z / 100) > .42 && !nearRoad(x, z, 4)) spots.push([x, y, z, hash(i, cx)]);
  }
  const m = new THREE.Matrix4();
  for (const [g, material, list, color] of [[trunkG, trunkM, spots], [pineG, leafM, spots.filter(s => s[3] < .6), 0x2f6b45], [oakG, leafM, spots.filter(s => s[3] >= .6), 0x6c8f36]]) {
    const im = new THREE.InstancedMesh(g, material, list.length);
    list.forEach(([x, y, z, s], i) => { im.setMatrixAt(i, m.makeScale(.7 + s * .6, .7 + s * .7, .7 + s * .6).setPosition(x, y, z)); if (color) im.setColorAt(i, c.set(color)); });
    im.castShadow = true; im.computeBoundingSphere(); group.add(im);
  }
  const rocks = [];
  for (let i = 0; i < 60; i++) { const x = ox + hash(i, cz + 31) * CHUNK, z = oz + hash(i + 5, cx - 13) * CHUNK, y = height(x, z); if (y > 1 && district(x, z) === 'rural' && !nearRoad(x, z, 3)) rocks.push([x, y, z, hash(i, 2)]); }
  const rm = new THREE.InstancedMesh(rockG, rockM, rocks.length);
  rocks.forEach(([x, y, z, k], i) => rm.setMatrixAt(i, m.makeScale(.4 + k * 2, .4 + k, .4 + k * 1.5).setPosition(x, y, z)));
  rm.computeBoundingSphere(); group.add(rm);
  for (const [x, y, z] of spots) colliders.push(phys.createCollider(R.ColliderDesc.cylinder(1.5, .4).setTranslation(x, y + 1.5, z)));
  scene.add(group);
  return () => {
    shells.forEach(f => f()); scene.remove(group); colliders.forEach(k => phys.removeCollider(k, false));
    group.traverse(o => { if (o.isInstancedMesh) o.dispose(); else if (o.isMesh) { if (o !== ground && o.geometry) o.geometry.dispose(); for (const x of [o.material].flat()) if (x.map) { x.map.dispose(); x.dispose(); } } });
    geo.dispose();
  };
}
