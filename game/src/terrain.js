// Procedural alpine terrain: one job — build the valley the game flies in.
// A heightfield of ridged mountains around a flat valley floor, a runway strip
// down the valley axis, scattered pines, a frozen lake, and snow-capped peaks.
// Everything derives from the seed, so the same seed always builds the same valley.
import * as THREE from 'three';
import { makeFbm, clamp, smoothstep, mulberry32 } from './random.js';

export const VALLEY_HALF = 1900;      // terrain spans -1900..1900 m in x and z
export const RUNWAY_LENGTH = 900;     // runway strip length (m)
export const RUNWAY_WIDTH = 34;
export const RUNWAY_HEADING = 90;     // runway 09: eastbound, along +x
export const RUNWAY_CENTER = { x: 0, z: 0 };
export const RUNWAY_ALT = 42;         // valley floor altitude (m)

// Height of the ground at world (x, z). The valley floor is flat near the
// runway axis (|z| < 120), then the walls rise steeply into ridged peaks.
export function groundHeightAt(x, z, fbm) {
  const distFromAxis = Math.abs(z);
  const valley = smoothstep(140, 900, distFromAxis);
  const endFade = smoothstep(700, 1500, Math.abs(x));
  const ridge = fbm(x * 0.0016 + 7.3, z * 0.0016 + 2.1, 4);
  const peaks = fbm(x * 0.00045 - 3.1, z * 0.00045 + 8.8, 3);
  const wall = Math.max(0, ridge) * 260 + Math.max(0, peaks) * 620;
  const h = RUNWAY_ALT + valley * (60 + wall) + endFade * 180 * (0.5 + 0.5 * peaks);
  return h;
}

export function buildTerrain(scene, seed) {
  const fbm = makeFbm(seed);
  const group = new THREE.Group();
  group.name = 'terrain';

  // --- Heightfield mesh ---
  const SIZE = VALLEY_HALF * 2;
  const SEG = 180;
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cSnow = new THREE.Color(0xf4f8ff);
  const cRock = new THREE.Color(0x6f6a63);
  const cGrass = new THREE.Color(0x4d7a4a);
  const cForest = new THREE.Color(0x2e5d33);
  const cValley = new THREE.Color(0x8fae7d);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = groundHeightAt(x, z, fbm);
    pos.setY(i, h);
    // Colour by height and slope: snow on the peaks, rock on steep walls,
    // meadow on the valley floor, dark forest band on the lower slopes.
    const slope = Math.abs(fbm(x * 0.004, z * 0.004, 2));
    if (h > 420) tmp.copy(cSnow).lerp(cRock, clamp((h - 700) / 500, 0, 0.45));
    else if (h > 180) tmp.copy(cRock).lerp(cForest, clamp(0.7 - slope, 0, 0.7));
    else if (h > 90) tmp.copy(cForest).lerp(cGrass, 0.4);
    else tmp.copy(cValley).lerp(cGrass, 0.35);
    // Slight variation so the ground does not look flat-shaded.
    const v = 0.94 + 0.12 * fbm(x * 0.02, z * 0.02, 2);
    colors[i * 3] = tmp.r * v; colors[i * 3 + 1] = tmp.g * v; colors[i * 3 + 2] = tmp.b * v;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }),
  );
  ground.receiveShadow = true;
  group.add(ground);

  // --- Runway ---
  const runway = new THREE.Group();
  runway.name = 'runway';
  const strip = new THREE.Mesh(
    new THREE.BoxGeometry(RUNWAY_LENGTH, 1.2, RUNWAY_WIDTH),
    new THREE.MeshStandardMaterial({ color: 0x2c2f36, roughness: 0.85 }),
  );
  strip.position.set(RUNWAY_CENTER.x, RUNWAY_ALT + 0.4, RUNWAY_CENTER.z);
  strip.receiveShadow = true;
  runway.add(strip);
  // Centreline dashes and threshold bars.
  const dashMat = new THREE.MeshStandardMaterial({ color: 0xf5f7fa, roughness: 0.6 });
  for (let x = -RUNWAY_LENGTH / 2 + 60; x < RUNWAY_LENGTH / 2 - 40; x += 60) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(28, 0.3, 2.4), dashMat);
    dash.position.set(x, RUNWAY_ALT + 1.1, 0);
    runway.add(dash);
  }
  for (const sx of [-1, 1]) {
    for (let k = -2; k <= 2; k++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(18, 0.3, 3), dashMat);
      bar.position.set(sx * (RUNWAY_LENGTH / 2 - 32), RUNWAY_ALT + 1.1, k * 6);
      runway.add(bar);
    }
  }
  // Runway edge lights: small glowing posts along both edges.
  const lightGeo = new THREE.SphereGeometry(1.1, 8, 6);
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xffd27a });
  for (let x = -RUNWAY_LENGTH / 2 + 20; x <= RUNWAY_LENGTH / 2 - 20; x += 80) {
    for (const sz of [-1, 1]) {
      const lamp = new THREE.Mesh(lightGeo, lightMat);
      lamp.position.set(x, RUNWAY_ALT + 2.2, sz * (RUNWAY_WIDTH / 2 + 4));
      runway.add(lamp);
    }
  }
  // Windsock near the threshold.
  const sockPole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.5, 0.7, 14, 8),
    new THREE.MeshStandardMaterial({ color: 0xd8d8d8 }),
  );
  sockPole.position.set(-RUNWAY_LENGTH / 2 + 40, RUNWAY_ALT + 7, RUNWAY_WIDTH / 2 + 14);
  runway.add(sockPole);
  const sock = new THREE.Mesh(
    new THREE.ConeGeometry(2.2, 9, 10),
    new THREE.MeshStandardMaterial({ color: 0xff6a3d, roughness: 0.6 }),
  );
  sock.rotation.z = Math.PI / 2;
  sock.position.set(-RUNWAY_LENGTH / 2 + 44, RUNWAY_ALT + 13, RUNWAY_WIDTH / 2 + 14);
  runway.add(sock);
  group.add(runway);

  // --- Frozen lake off the valley's south side ---
  const lake = new THREE.Mesh(
    new THREE.CircleGeometry(150, 40),
    new THREE.MeshStandardMaterial({ color: 0xbfe3f2, roughness: 0.25, metalness: 0.35 }),
  );
  lake.rotation.x = -Math.PI / 2;
  lake.position.set(1050, RUNWAY_ALT + 1.4, 620);
  lake.receiveShadow = true;
  group.add(lake);

  // --- Pine forest: instanced trunks + cones, seeded, kept off the runway ---
  const treeCount = 900;
  const trunkGeo = new THREE.CylinderGeometry(0.9, 1.4, 7, 6);
  const coneGeo = new THREE.ConeGeometry(5.5, 16, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5a4128, roughness: 1 });
  const coneMat = new THREE.MeshStandardMaterial({ color: 0x24502c, roughness: 1 });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const cones = new THREE.InstancedMesh(coneGeo, coneMat, treeCount);
  const dummy = new THREE.Object3D();
  const rng = mulberry32(seed + 77);
  let placed = 0, guard = 0;
  while (placed < treeCount && guard < treeCount * 40) {
    guard++;
    const x = (rng() * 2 - 1) * (VALLEY_HALF - 120);
    const z = (rng() * 2 - 1) * (VALLEY_HALF - 120);
    if (Math.abs(z) < 90 && Math.abs(x) < RUNWAY_LENGTH / 2 + 80) continue; // keep the strip clear
    const h = groundHeightAt(x, z, fbm);
    if (h > 260) continue; // trees only on the lower slopes
    const s = 0.8 + rng() * 0.9;
    dummy.position.set(x, h + 3 * s, z);
    dummy.scale.setScalar(s);
    dummy.rotation.y = rng() * Math.PI * 2;
    dummy.updateMatrix();
    trunks.setMatrixAt(placed, dummy.matrix);
    dummy.position.y = h + 10 * s;
    dummy.updateMatrix();
    cones.setMatrixAt(placed, dummy.matrix);
    placed++;
  }
  trunks.count = placed; cones.count = placed;
  trunks.castShadow = true; cones.castShadow = true;
  group.add(trunks); group.add(cones);

  // --- Distant peaks: big low-poly cones ringing the valley for the horizon ---
  const peakMat = new THREE.MeshStandardMaterial({ color: 0xdde8f5, roughness: 1, flatShading: true });
  const peakMat2 = new THREE.MeshStandardMaterial({ color: 0xb9c8dd, roughness: 1, flatShading: true });
  for (let i = 0; i < 14; i++) {
    const ang = (i / 14) * Math.PI * 2 + rng() * 0.2;
    const r = 2600 + rng() * 700;
    const hgt = 700 + rng() * 700;
    const peak = new THREE.Mesh(new THREE.ConeGeometry(500 + rng() * 350, hgt, 5), i % 2 ? peakMat : peakMat2);
    peak.position.set(Math.cos(ang) * r, hgt / 2 - 40, Math.sin(ang) * r);
    group.add(peak);
  }

  scene.add(group);
  return { group, fbm, groundHeightAt: (x, z) => groundHeightAt(x, z, fbm) };
}
