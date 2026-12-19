// Sky, sun and clouds. One job: the dome the pilot flies under — dawn light,
// a low sun, drifting cloud puffs, and fog that melts the valley into the peaks.
import * as THREE from 'three';
import { mulberry32 } from './random.js';

export function buildSky(scene, seed) {
  const group = new THREE.Group();
  group.name = 'sky';

  // Gradient dome: pale dawn horizon warming into deep blue overhead.
  const skyGeo = new THREE.SphereGeometry(5200, 24, 16);
  const top = new THREE.Color(0x2e6db4);
  const mid = new THREE.Color(0x8ec4e8);
  const low = new THREE.Color(0xf6c98a);
  const colors = new Float32Array(skyGeo.attributes.position.count * 3);
  const p = skyGeo.attributes.position;
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / 5200; // -1..1
    if (y > 0.12) c.copy(mid).lerp(top, Math.min(1, (y - 0.12) / 0.6));
    else if (y > -0.05) c.copy(low).lerp(mid, (y + 0.05) / 0.17);
    else c.copy(low);
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  skyGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const dome = new THREE.Mesh(
    skyGeo,
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false }),
  );
  group.add(dome);

  // Low dawn sun: a bright disc plus a halo sprite.
  const sunDir = new THREE.Vector3(-0.55, 0.28, -0.78).normalize();
  const sun = new THREE.Mesh(
    new THREE.CircleGeometry(190, 32),
    new THREE.MeshBasicMaterial({ color: 0xfff2c8, fog: false }),
  );
  sun.position.copy(sunDir).multiplyScalar(4800);
  sun.lookAt(0, 0, 0);
  group.add(sun);
  const haloCanvas = document.createElement('canvas');
  haloCanvas.width = haloCanvas.height = 128;
  const ctx = haloCanvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,240,200,0.85)');
  grad.addColorStop(0.4, 'rgba(255,220,150,0.28)');
  grad.addColorStop(1, 'rgba(255,220,150,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const haloTex = new THREE.CanvasTexture(haloCanvas);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: haloTex, transparent: true, fog: false, depthWrite: false,
  }));
  halo.scale.setScalar(1400);
  halo.position.copy(sunDir).multiplyScalar(4700);
  group.add(halo);

  // Lighting: warm directional sun + soft hemisphere fill.
  const sunLight = new THREE.DirectionalLight(0xffe6b8, 2.4);
  sunLight.position.copy(sunDir).multiplyScalar(1200);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.left = -260; sunLight.shadow.camera.right = 260;
  sunLight.shadow.camera.top = 260; sunLight.shadow.camera.bottom = -260;
  sunLight.shadow.camera.far = 3200;
  sunLight.shadow.bias = -0.0004;
  group.add(sunLight);
  group.add(new THREE.HemisphereLight(0xbfd9f2, 0x5a6b52, 0.85));
  scene.fog = new THREE.Fog(0xc3d5e6, 900, 5200);

  // Drifting cloud puffs: flattened white ellipsoids in loose clusters.
  const rng = mulberry32(seed + 5);
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: 1, transparent: true, opacity: 0.88, flatShading: true,
  });
  const clouds = [];
  for (let i = 0; i < 26; i++) {
    const cloud = new THREE.Group();
    const puffs = 3 + Math.floor(rng() * 4);
    for (let k = 0; k < puffs; k++) {
      const r = 26 + rng() * 42;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), cloudMat);
      puff.position.set((rng() - 0.5) * 130, (rng() - 0.5) * 14, (rng() - 0.5) * 60);
      puff.scale.y = 0.42;
      cloud.add(puff);
    }
    cloud.position.set(
      (rng() * 2 - 1) * 2400,
      420 + rng() * 320,
      (rng() * 2 - 1) * 2400,
    );
    cloud.userData.drift = 2 + rng() * 4;
    clouds.push(cloud);
    group.add(cloud);
  }

  scene.add(group);
  return {
    group,
    sunLight,
    update(dt, elapsed) {
      for (const cloud of clouds) {
        cloud.position.x += cloud.userData.drift * dt;
        if (cloud.position.x > 2600) cloud.position.x = -2600;
      }
      // Keep the shadow camera centred on the action by following the sun only;
      // the light itself stays fixed so shadows stay stable.
      void elapsed;
    },
  };
}
