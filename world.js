import * as THREE from 'three';
export const CHUNK = 200, HALF = 1000, CITY_Y = 6;
const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
function noise(x, z) {
  const i = Math.floor(x), k = Math.floor(z), u = smooth(0, 1, x - i), v = smooth(0, 1, z - k);
  const a = hash(i, k), b = hash(i + 1, k), c = hash(i, k + 1), d = hash(i + 1, k + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function height(x, z) {
  let h = 4 + noise(x / 130, z / 130) * 16 + noise(x / 40, z / 40) * 3;
  h += smooth(250, 800, -z) * noise(x / 220, z / 220) * 140;            // northern mountains
  h += (CITY_Y - h) * (1 - smooth(230, 360, Math.hypot(x, z)));         // flat city basin
  return h + (-12 - h) * smooth(330, 460, z + noise(x / 90, 3) * 50);   // southern coast
}
const P = a => a.map(([x, z]) => new THREE.Vector3(x, 0, z));
export const roads = [
  { w: 14, p: [[-260,30],[-140,-12],[-24,0]] },
  { w: 14, p: [[24,0],[130,18],[260,-35]] },
  { w: 10, p: [[0,-24],[-20,-95],[-95,-150],[-150,-230]] },
  { w: 9,  p: [[17,17],[75,80],[110,170],[115,255]] },
  { w: 10, p: [[-270,270],[-90,245],[115,255],[280,225]] },
  { w: 7,  p: [[-140,-12],[-150,70],[-95,115],[-125,180],[-90,245]] },
  { w: 7,  p: [[130,18],[145,-55],[105,-105],[135,-160]] },
].map(r => ({ w: r.w, pts: new THREE.CatmullRomCurve3(P(r.p)).getSpacedPoints(90) }));
roads.push({ w: 10, pts: Array.from({ length: 65 }, (_, i) => new THREE.Vector3(Math.cos(i / 64 * Math.PI * 2) * 24, 0, Math.sin(i / 64 * Math.PI * 2) * 24)) });

const nearRoad = (x, z, pad) => roads.some(r => r.pts.some(p => Math.hypot(p.x - x, p.z - z) < r.w / 2 + pad));
export const buildings = [];
roads.forEach((r, ri) => {
  for (let i = 5; i < 86 && i < r.pts.length - 1; i += 5) for (const side of [-1, 1]) {
    const a = r.pts[i], t = r.pts[i + 1].clone().sub(a).normalize(), s = hash(i, ri * 9 + side);
    const w = 9 + s * 9, d = 9 + hash(s, 1) * 7, off = r.w / 2 + d / 2 + 5;
    const x = a.x - t.z * off * side, z = a.z + t.x * off * side, rad = Math.hypot(w, d) / 2;
    if (Math.hypot(x, z) > 225 || nearRoad(x, z, rad + 1)) continue;
    if (buildings.some(b => Math.hypot(b.x - x, b.z - z) < rad + b.rad)) continue;
    const downtown = Math.hypot(x, z) < 110;
    buildings.push({ x, z, w, d, rad, s, h: downtown ? 18 + hash(s, 2) * 45 : 5 + hash(s, 3) * 7,
      rot: Math.atan2(-t.z, t.x), downtown });
  }
});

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
  const i = Math.floor(b.s * styles.length), g = new THREE.Group();
  const box = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); };
  const face = len => { const t = styles[i].clone(); t.repeat.set(Math.round(len / 3), Math.round(b.h / 3.2)); return new THREE.MeshStandardMaterial({ map: t }); };
  const side = face(b.d), front = face(b.w), roof = mat(0x6b625c);
  box(b.w, b.h, b.d, [side, side, roof, roof, front, front], 0, b.h / 2, 0);
  box(b.w + .6, .7, b.d + .6, roof, 0, b.h + .1, 0);
  box(3, 2, 3, roof, b.s * 3 - 1.5, b.h + 1.3, 0);
  for (const f of [-1, 1]) {
    box(2, 3, .3, mat(0x3a2b26), 0, 1.5, f * b.d / 2);
    if (!b.downtown) box(b.w * .7, .25, 1.6, mat(i % 2 ? 0xc8553d : 0x2a9d8f), 0, 3.4, f * (b.d / 2 + .7));
  }
  g.position.set(b.x, CITY_Y, b.z); g.rotation.y = b.rot; group.add(g);
}
const trunkG = new THREE.CylinderGeometry(.25, .4, 3, 6).translate(0, 1.5, 0);
const pineG = new THREE.ConeGeometry(2.2, 6, 7).translate(0, 5.5, 0);
const oakG = new THREE.IcosahedronGeometry(2.6, 1).translate(0, 4.6, 0);
const trunkM = mat(0x6b4a32), leafM = mat(0xffffff), groundM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), roadM = new THREE.MeshStandardMaterial({ color: 0x3d4248, side: THREE.DoubleSide }), lineM = new THREE.MeshBasicMaterial({ color: 0xf2d16b, side: THREE.DoubleSide });

function ribbon(pts, w, lift, m, group) {
  const v = [], idx = [];
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / l * w / 2, nz = (b.x - a.x) / l * w / 2;
    for (const s of [-1, 1]) v.push(p.x + nx * s, height(p.x + nx * s, p.z + nz * s) + lift, p.z + nz * s);
    if (i) { const n = i * 2; idx.push(n - 2, n - 1, n, n - 1, n + 1, n); }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(idx); g.computeVertexNormals();
  const o = new THREE.Mesh(g, m); o.receiveShadow = m !== lineM; group.add(o);
}
export function makeChunk(cx, cz, scene, phys, R) {
  const group = new THREE.Group(), colliders = [], ox = cx * CHUNK, oz = cz * CHUNK;
  const geo = new THREE.PlaneGeometry(CHUNK, CHUNK, 40, 40).rotateX(-Math.PI / 2).translate(ox + CHUNK / 2, 0, oz + CHUNK / 2);
  const pos = geo.attributes.position, col = [], c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), y = height(x, z); pos.setY(i, y);
    c.set(y < 3 ? 0xe5cf98 : y > 75 ? 0xf1f0ea : y > 38 ? 0x7d7a70 : Math.hypot(x, z) < 225 ? 0xaaa79a : 0x6f9a52).multiplyScalar(.92 + hash(x, z) * .12);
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
    colliders.push(phys.createCollider(R.ColliderDesc.cuboid(b.w / 2, b.h / 2, b.d / 2).setTranslation(b.x, CITY_Y + b.h / 2, b.z)
      .setRotation({ x: 0, y: Math.sin(b.rot / 2), z: 0, w: Math.cos(b.rot / 2) })));
  }
  const spots = [];
  for (let i = 0; i < 260; i++) {
    const x = ox + hash(cx + i, cz) * CHUNK, z = oz + hash(cz - i, cx + 7) * CHUNK, y = height(x, z);
    if (y > 3 && y < 60 && Math.hypot(x, z) > 235 && noise(x / 100, z / 100) > .42 && !nearRoad(x, z, 4)) spots.push([x, y, z, hash(i, cx)]);
  }
  const m = new THREE.Matrix4();
  for (const [g, material, list, color] of [[trunkG, trunkM, spots], [pineG, leafM, spots.filter(s => s[3] < .6), 0x2f6b45], [oakG, leafM, spots.filter(s => s[3] >= .6), 0x6c8f36]]) {
    const im = new THREE.InstancedMesh(g, material, list.length);
    list.forEach(([x, y, z, s], i) => { im.setMatrixAt(i, m.makeScale(.7 + s * .6, .7 + s * .7, .7 + s * .6).setPosition(x, y, z)); if (color) im.setColorAt(i, c.set(color)); });
    im.castShadow = true; im.computeBoundingSphere(); group.add(im);
  }
  for (const [x, y, z] of spots) colliders.push(phys.createCollider(R.ColliderDesc.cylinder(1.5, .4).setTranslation(x, y + 1.5, z)));
  scene.add(group);
  return () => {
    scene.remove(group); colliders.forEach(k => phys.removeCollider(k, false));
    group.traverse(o => { if (o.isInstancedMesh) o.dispose(); else if (o.isMesh) { if (o !== ground && o.geometry) o.geometry.dispose(); for (const x of [o.material].flat()) if (x.map) { x.map.dispose(); x.dispose(); } } });
    geo.dispose();
  };
}
