import * as THREE from 'three';
import { height } from './world.js';
export function createPlayer(scene, phys, R, start) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); scene.add(root);
  const part = (geo, color, x, y, z, parent = body) => { const o = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color })); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o; };
  part(new THREE.CapsuleGeometry(.26, .45, 4, 10), 0xef6f4a, 0, 1.18, 0);
  part(new THREE.SphereGeometry(.2, 16, 12), 0xc98d68, 0, 1.73, 0);
  part(new THREE.SphereGeometry(.215, 16, 8, 0, 7, 0, 1.4), 0x2b1d18, 0, 1.75, -.02);
  const limb = (x, y, len, color) => { const g = new THREE.Group(); g.position.set(x, y, 0); body.add(g); part(new THREE.CapsuleGeometry(.1, len, 3, 8), color, 0, -len / 2 - .05, 0, g); return g; };
  const legs = [limb(-.14, .85, .65, 0x26455c), limb(.14, .85, .65, 0x26455c)];
  const arms = [limb(-.38, 1.45, .55, 0xc98d68), limb(.38, 1.45, .55, 0xc98d68)];
  const collider = phys.createCollider(R.ColliderDesc.capsule(.6, .3).setTranslation(start.x, start.y, start.z));
  const ctl = phys.createCharacterController(.02);
  ctl.enableAutostep(.4, .2, true); ctl.enableSnapToGround(.4);
  let vy = 0, phase = 0, grounded = false, seat = null;
  return {
    root, collider,
    get sitting() { return !!seat; },
    sit(x, y, z, ry) { seat = collider.translation(); root.position.set(x, y - .85, z); root.rotation.y = ry; body.scale.y = 1; body.rotation.x = 0; legs.forEach(l => l.rotation.x = -1.5); arms.forEach(a => a.rotation.x = -.4); },
    stand() { seat = null; },
    teleport(p) { seat = null; collider.setTranslation(p); vy = 0; },
    update(dt, keys, yaw) {
      if (seat) { if (keys.KeyW || keys.KeyS || keys.KeyA || keys.KeyD || keys.Space) seat = null; else return; }
      const p = collider.translation();
      const f = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), s = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
      const swim = p.y < -.1, crouch = keys.KeyC && !swim;
      const speed = swim ? 2.5 : crouch ? 1.4 : keys.KeyQ ? 8.5 : keys.ShiftLeft ? 5 : 2.4;
      const len = Math.hypot(f, s), k = len ? speed * dt / len : 0;
      const dx = (-Math.sin(yaw) * f + Math.cos(yaw) * s) * k, dz = (-Math.cos(yaw) * f - Math.sin(yaw) * s) * k;
      if (swim) vy = (-.4 - p.y) * 3;
      else { vy -= 20 * dt; if (grounded) vy = keys.Space ? 7 : Math.max(vy, -2); }
      if (vy > 0) ctl.disableSnapToGround(); else ctl.enableSnapToGround(.4);
      ctl.computeColliderMovement(collider, { x: dx, y: vy * dt, z: dz });
      const m = ctl.computedMovement(); grounded = ctl.computedGrounded();
      const n = { x: p.x + m.x, y: p.y + m.y, z: p.z + m.z };
      if (n.y < height(n.x, n.z) - 2) { n.y = height(n.x, n.z) + 2; vy = 0; }
      collider.setTranslation(n);
      root.position.set(n.x, n.y - .9, n.z);
      if (len) { const want = Math.atan2(dx, dz), d = Math.atan2(Math.sin(want - root.rotation.y), Math.cos(want - root.rotation.y)); root.rotation.y += d * Math.min(1, dt * 12); }
      phase += dt * (len ? speed * 2.4 : 0);
      const swing = len ? Math.sin(phase) * Math.min(1, speed / 5) : 0;
      legs.forEach((l, i) => l.rotation.x = (i ? -swing : swing) + (crouch ? -.7 : 0));
      arms.forEach((a, i) => a.rotation.x = swim ? -2.6 + Math.sin(phase + i * Math.PI) : (i ? swing : -swing) * .8);
      body.scale.y = crouch ? .75 : 1; body.rotation.x = swim && len ? 1 : 0;
    }
  };
}
