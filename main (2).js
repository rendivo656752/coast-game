import * as THREE from 'three';
import * as Rapier from 'rapier';
import { makeChunk, height, roads, buildings, CHUNK, HALF } from './world.js';
import { updateInteriors } from './interiors.js';
import { createPlayer } from './player.js';
const $ = id => document.getElementById(id);
const PRESETS = { low: { r: 1, px: .75, shadow: false }, medium: { r: 2, px: 1, shadow: true }, high: { r: 3, px: 1.5, shadow: true } };
const START = { x: 6, y: 8, z: 34 };
let save = {}; try { save = JSON.parse(localStorage.getItem('coast-save')) || {}; } catch {}

async function boot() {
  const R = Rapier.default ?? Rapier; await R.init();
  const canvas = $('game'), renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true; renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x9cc7de); scene.fog = new THREE.Fog(0x9cc7de, 150, 500);
  const camera = new THREE.PerspectiveCamera(65, 1, .1, 1500);
  scene.add(new THREE.HemisphereLight(0xdcefff, 0x6d6248, 1.4));
  const sun = new THREE.DirectionalLight(0xffe2b0, 2.4); sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, far: 300 }); sun.shadow.bias = -.0005; sun.shadow.normalBias = .3;
  scene.add(sun, sun.target);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1f7f99, roughness: .2, metalness: .3, transparent: true, opacity: .85 }));
  scene.add(sea);
  const phys = new R.World({ x: 0, y: 0, z: 0 }), chunks = new Map();
  const player = createPlayer(scene, phys, R, save.pos || START);
  let preset = PRESETS[save.preset] || PRESETS.medium; if (PRESETS[save.preset]) $('preset').value = save.preset;

  function stream(max) {
    const p = player.collider.translation(), px = Math.floor(p.x / CHUNK), pz = Math.floor(p.z / CHUNK), want = [];
    for (let x = px - preset.r; x <= px + preset.r; x++) for (let z = pz - preset.r; z <= pz + preset.r; z++)
      if (x * CHUNK >= -HALF && x * CHUNK < HALF && z * CHUNK >= -HALF && z * CHUNK < HALF) want.push([x, z, Math.hypot(x - px, z - pz)]);
    const keys = new Set(want.map(w => w[0] + ',' + w[1]));
    for (const [k, unload] of chunks) if (!keys.has(k)) { unload(); chunks.delete(k); }
    for (const [x, z] of want.sort((a, b) => a[2] - b[2])) if (max && !chunks.has(x + ',' + z)) { chunks.set(x + ',' + z, makeChunk(x, z, scene, phys, R)); max--; }
  }
  function apply() {
    renderer.setPixelRatio(Math.min(devicePixelRatio, preset.px)); renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); sun.castShadow = preset.shadow;
    scene.fog.far = 150 + preset.r * 180; scene.fog.near = scene.fog.far * .35;
  }
  const lamp = new THREE.PointLight(0xffdca8, 0, 18, 1.5); scene.add(lamp);
  const prompt = document.body.appendChild(document.createElement('div'));
  prompt.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);padding:8px 14px;border-radius:6px;background:#12343b;color:#fff4d6';
  prompt.hidden = true; let use = false;
  addEventListener('keydown', e => { if (e.code === 'KeyE' && !e.repeat) use = true; });
  const keys = {}; let yaw = 0, pitch = .3, dist = 6;
  addEventListener('keydown', e => { keys[e.code] = true; if (e.code === 'Space') e.preventDefault(); });
  addEventListener('keyup', e => keys[e.code] = false);
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
  canvas.onclick = () => canvas.requestPointerLock();
  addEventListener('mousemove', e => { if (document.pointerLockElement !== canvas) return; yaw -= e.movementX * .0025; pitch = Math.min(1.3, Math.max(-.4, pitch + e.movementY * .0025)); });
  addEventListener('wheel', e => dist = Math.min(14, Math.max(2.5, dist + e.deltaY * .005)));
  addEventListener('resize', apply);
  $('preset').onchange = e => { preset = PRESETS[e.target.value]; apply(); e.target.blur(); };
  $('reset').onclick = e => { player.teleport(START); e.target.blur(); };

  const map = $('map').getContext('2d');
  function drawMap(p) {
    map.clearRect(0, 0, 180, 180); map.save(); map.translate(90, 90); map.scale(.6, .6); map.translate(-p.x, -p.z);
    map.fillStyle = '#1f7f99'; map.fillRect(-1000, 370, 2000, 700);
    map.strokeStyle = '#fff4d6';
    for (const r of roads) { map.lineWidth = r.w * .6; map.beginPath(); r.pts.forEach(q => map.lineTo(q.x, q.z)); map.stroke(); }
    for (const b of buildings) map.fillStyle = b.type ? '#ffd23f' : '#c8876b', map.fillRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d);
    map.translate(p.x, p.z); map.rotate(-player.root.rotation.y);
    map.fillStyle = '#ff5a36'; map.beginPath(); map.moveTo(0, 14); map.lineTo(-8, -9); map.lineTo(8, -9); map.fill(); map.restore();
  }
  apply(); stream(100); phys.step(); $('status').textContent = 'Ready';
  let last = performance.now(), tick = 0, saved = 0;
  const target = new THREE.Vector3(), dir = new THREE.Vector3();
  renderer.setAnimationLoop(now => {
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    stream(1); phys.step(); player.update(dt, keys, yaw);
    const { best, indoors } = updateInteriors(dt, player, lamp), reach = indoors ? Math.min(dist, 3) : dist;
    prompt.hidden = !best; if (best) prompt.textContent = 'E: ' + best.text;
    if (use && best) best.act(); use = false;
    const p = player.root.position;
    target.copy(p).y += 1.6; dir.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const hit = phys.castRay(new R.Ray(target, dir), reach, true, undefined, undefined, player.collider);
    camera.position.copy(target).addScaledVector(dir, hit ? Math.max(.5, hit.timeOfImpact - .3) : reach); camera.lookAt(target);
    sun.position.copy(p).add({ x: 60, y: 100, z: 40 }); sun.target.position.copy(p);
    sea.position.y = Math.sin(now / 900) * .12;
    if (++tick % 6 === 0) drawMap(p);
    if (now - saved > 3000) { saved = now; try { localStorage.setItem('coast-save', JSON.stringify({ pos: player.collider.translation(), preset: $('preset').value })); } catch {} }
    renderer.render(scene, camera);
  });
}
boot().catch(e => { $('status').textContent = 'Failed to start: ' + e.message; console.error(e); });
