// Missions: rings, landings, crashes and scoring. One job: decide what the
// sortie is about and whether the pilot is winning, crashing or home safe.
// Mission flow: thread all six rings in order (each pass scores by how clean
// and fast it was), then land on runway 09. A gentle touchdown refuels the
// plane and starts round two with a fresh, tighter ring line. A hard impact,
// a stall into the mountainside, or empty tanks ends the sortie.
import * as THREE from 'three';
import { mulberry32, clamp } from './random.js';
import { RUNWAY_ALT, RUNWAY_LENGTH, RUNWAY_WIDTH } from './terrain.js';

export const RING_COUNT = 6;
export const RING_RADIUS = 26;
export const ROUND_BONUS = 500;

export function buildRings(scene, seed, round) {
  const rng = mulberry32(seed + round * 101);
  const group = new THREE.Group();
  group.name = 'rings';
  const rings = [];
  // Rings snake down the valley: alternating sides, descending toward the
  // runway, so the line reads as a course rather than a scatter.
  for (let i = 0; i < RING_COUNT; i++) {
    const t = i / (RING_COUNT - 1);
    const x = -1500 + t * 1500 + (rng() - 0.5) * 260;
    const z = (rng() - 0.5) * 620 * (1 - t * 0.4);
    const y = 320 - t * 160 + (rng() - 0.5) * 90;
    const ring = new THREE.Group();
    const torus = new THREE.Mesh(
      new THREE.TorusGeometry(RING_RADIUS, 2.2, 12, 40),
      new THREE.MeshStandardMaterial({
        color: 0xffb52e, emissive: 0xcc7a00, emissiveIntensity: 0.9, roughness: 0.4,
      }),
    );
    ring.add(torus);
    const inner = new THREE.Mesh(
      new THREE.TorusGeometry(RING_RADIUS - 4, 0.5, 8, 40),
      new THREE.MeshBasicMaterial({ color: 0xffe9a8 }),
    );
    ring.add(inner);
    // A small beacon light on top so the next ring is visible from afar.
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(3, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffd76a }),
    );
    beacon.position.y = RING_RADIUS + 8;
    ring.add(beacon);
    ring.position.set(x, Math.max(y, 120), z);
    // Face the ring along the valley (toward +x) so the pilot flies through it.
    ring.rotation.y = Math.PI / 2 + (rng() - 0.5) * 0.5;
    group.add(ring);
    rings.push({
      mesh: ring, torus, beacon,
      position: ring.position.clone(),
      // The torus lies in its local XY plane, so its flight-through axis is
      // its local +Z, rotated with the ring.
      normal: new THREE.Vector3(0, 0, 1).applyEuler(ring.rotation),
      passed: false,
    });
  }
  scene.add(group);
  return { group, rings };
}

export function createMissionState() {
  return {
    round: 1,
    ringsDone: 0,
    score: 0,
    sortiesLeft: 3,
    startTime: 0,
    elapsed: 0,
    status: 'title', // title | flying | landed | crashed | outoffuel | complete
    message: '',
    messageKind: '',
    lastRingTime: 0,
    bestCombo: 0,
  };
}

// Did the plane just pass through the ring's disc? Check the crossing of the
// ring's plane between the previous and current positions, then the distance
// from the ring centre at the crossing point.
export function checkRingPass(ring, prevPos, pos) {
  if (ring.passed) return null;
  const toPrev = prevPos.clone().sub(ring.position);
  const toNow = pos.clone().sub(ring.position);
  const dPrev = toPrev.dot(ring.normal);
  const dNow = toNow.dot(ring.normal);
  if (dPrev === 0 || dPrev * dNow > 0) return null; // no crossing this step
  const t = dPrev / (dPrev - dNow);
  const cross = prevPos.clone().lerp(pos, t);
  const radial = cross.clone().sub(ring.position).length();
  if (radial > RING_RADIUS - 2) return null;
  return { offset: radial, clean: radial < RING_RADIUS * 0.45 };
}

// Score a ring pass: base 100, +50 for a centred pass, + up to 100 for speed.
export function scoreRingPass(mission, pass, speed) {
  let points = 100;
  if (pass.clean) points += 50;
  points += Math.round(clamp((speed - 45) / 70, 0, 1) * 100);
  mission.score += points;
  mission.ringsDone += 1;
  return points;
}

// Ground contact: landing or crash? Runway touchdown needs low vertical
// speed, low bank and a heading near the runway's; anything else that hits
// terrain hard is a crash, a gentle belly touch on flat ground is damage.
export function resolveGroundContact(state, mission, groundY) {
  const onRunway =
    Math.abs(state.position.z) < RUNWAY_WIDTH / 2 + 6 &&
    Math.abs(state.position.x) < RUNWAY_LENGTH / 2 + 20;
  const vsFpm = -state.verticalSpeed * 196.85; // m/s -> ft/min descent
  const headingDeg = ((state.heading * 180 / Math.PI) % 360 + 360) % 360;
  const aligned = Math.abs(headingDeg - 90) < 28 || Math.abs(headingDeg - 270) < 28;
  const gentle = vsFpm < 620 && Math.abs(state.roll) < 0.35 && state.speed < 85;
  if (onRunway && gentle && aligned) {
    return { kind: 'landed', vsFpm };
  }
  if (onRunway && vsFpm < 1400 && Math.abs(state.roll) < 0.6) {
    return { kind: 'hard-landing', vsFpm };
  }
  return { kind: 'crash', vsFpm, onRunway };
}

export function nextRoundRings(scene, seed, mission) {
  mission.round += 1;
  mission.ringsDone = 0;
  mission.score += ROUND_BONUS;
  return buildRings(scene, seed, mission.round);
}
