// The aircraft: one job — build the plane you can see, and fly it.
// A red-and-white alpine bush plane, built from primitives so it reads as a
// built machine from chase and cockpit views, plus arcade flight physics:
// throttle drives speed, bank turns the nose, pitch trades speed for altitude,
// and the wings only lift you above stall speed.
import * as THREE from 'three';
import { clamp, lerp } from './random.js';

export const STALL_SPEED = 34;    // m/s below which the wings stop lifting
export const MAX_SPEED = 118;     // m/s at full throttle, level flight
export const CRUISE_SPEED = 62;

export function buildAircraft(scene) {
  const plane = new THREE.Group();
  plane.name = 'aircraft';
  const white = new THREE.MeshStandardMaterial({ color: 0xf2f4f6, roughness: 0.45, metalness: 0.25 });
  const red = new THREE.MeshStandardMaterial({ color: 0xd23b2e, roughness: 0.5, metalness: 0.2 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.7, metalness: 0.3 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x9fd4ef, roughness: 0.12, metalness: 0.55 });

  // Fuselage: tapered nose cone + body + tail cone.
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.62, 4.6, 12), white);
  body.rotation.x = Math.PI / 2;
  body.castShadow = true;
  plane.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.6, 12), red);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -3.1;
  nose.castShadow = true;
  plane.add(nose);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.62, 2.0, 12), white);
  tail.rotation.x = Math.PI / 2;
  tail.position.z = 3.3;
  plane.add(tail);

  // Canopy: a glass bubble the pilot sits under.
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.72, 14, 10), glass);
  canopy.scale.set(0.95, 0.75, 1.7);
  canopy.position.set(0, 0.72, -0.6);
  plane.add(canopy);

  // Main wing (low wing) with red tips, and the tailplane + fin.
  const wing = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.16, 1.7), white);
  wing.position.set(0, -0.15, -0.4);
  wing.castShadow = true;
  plane.add(wing);
  for (const s of [-1, 1]) {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.18, 1.7), red);
    tip.position.set(s * 4.5, -0.15, -0.4);
    plane.add(tip);
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.6, 6), dark);
    strut.position.set(s * 2.2, -0.75, -0.4);
    strut.rotation.z = s * 0.5;
    plane.add(strut);
  }
  const tailplane = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 1.0), white);
  tailplane.position.set(0, 0.15, 3.9);
  plane.add(tailplane);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.5, 1.3), red);
  fin.position.set(0, 0.75, 4.0);
  plane.add(fin);

  // Spinning propeller + spinner, and fixed landing gear with tundra tyres.
  const prop = new THREE.Group();
  prop.name = 'propeller';
  const bladeGeo = new THREE.BoxGeometry(0.28, 2.6, 0.08);
  for (const a of [0, Math.PI / 2]) {
    const blade = new THREE.Mesh(bladeGeo, dark);
    blade.rotation.z = a;
    prop.add(blade);
  }
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.7, 10), red);
  spinner.rotation.x = -Math.PI / 2;
  spinner.position.z = -0.35;
  prop.add(spinner);
  prop.position.z = -4.0;
  plane.add(prop);
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.1, 6), dark);
    leg.position.set(s * 0.85, -0.85, -0.9);
    leg.rotation.z = s * 0.35;
    plane.add(leg);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 12), dark);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(s * 1.05, -1.35, -0.9);
    plane.add(wheel);
  }
  const tailWheel = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), dark);
  tailWheel.position.set(0, -0.75, 3.6);
  plane.add(tailWheel);

  // Navigation lights: red left, green right, white tail.
  const navLights = [];
  const navDefs = [
    { color: 0xff2a2a, pos: [-4.85, -0.15, -0.4] },
    { color: 0x2aff5a, pos: [4.85, -0.15, -0.4] },
    { color: 0xffffff, pos: [0, 0.2, 4.4] },
  ];
  for (const def of navDefs) {
    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 8, 6),
      new THREE.MeshBasicMaterial({ color: def.color }),
    );
    lamp.position.set(...def.pos);
    plane.add(lamp);
    navLights.push(lamp);
  }

  scene.add(plane);
  return { group: plane, propeller: prop, navLights };
}

// --- Flight state ---------------------------------------------------------
export function createFlightState() {
  return {
    position: new THREE.Vector3(-1400, 260, -420),
    heading: Math.PI / 2,      // radians; 0 = north (-z), PI/2 = east (+x, runway 09)
    pitch: 0,                  // radians, positive = nose up
    roll: 0,                   // radians, positive = bank right
    speed: 0,                  // m/s
    throttle: 0,               // 0..1
    fuel: 100,                 // percent
    damage: 0,                 // percent
    verticalSpeed: 0,          // m/s
    onGround: true,
    crashed: false,
    landed: false,
  };
}

// Advance the flight model one step. `input` carries pitch/roll/throttle axes
// in -1..1 (or throttle delta). Returns events: 'stall', 'overspeed'.
export function stepFlight(state, input, dt) {
  const events = [];
  if (state.crashed || state.landed) return events;

  // Throttle: W/S nudge it; it also eases toward the target so the engine
  // feels like it spools rather than snapping.
  state.throttle = clamp(state.throttle + input.throttleDelta * dt * 0.55, 0, 1);

  // Roll and pitch ease toward the pilot's input, faster at higher speed.
  const authority = clamp(state.speed / 40, 0.25, 1);
  const targetRoll = input.roll * 0.9 * authority;
  const targetPitch = input.pitch * 0.42 * authority;
  state.roll = lerp(state.roll, targetRoll, 1 - Math.exp(-3.2 * dt));
  state.pitch = lerp(state.pitch, targetPitch, 1 - Math.exp(-2.6 * dt));

  // Speed: throttle pushes toward its top speed, drag pulls back, climbing
  // costs speed and diving buys it.
  const targetSpeed = 12 + state.throttle * (MAX_SPEED - 12);
  const climbCost = Math.sin(state.pitch) * 26;
  state.speed = lerp(state.speed, targetSpeed - climbCost, 1 - Math.exp(-0.55 * dt));
  if (state.speed < 0) state.speed = 0;

  // Turning: a banked wing turns the nose. Level flight holds heading.
  const turnRate = -Math.sin(state.roll) * 0.9 * clamp(state.speed / CRUISE_SPEED, 0.3, 1.4);
  state.heading += turnRate * dt;

  // Lift: below stall speed the wings give up and the nose drops.
  const stalled = state.speed < STALL_SPEED && !state.onGround;
  if (stalled) {
    state.pitch = lerp(state.pitch, -0.3, 1 - Math.exp(-1.6 * dt));
    if (!state.wasStalled) events.push('stall');
  }
  state.wasStalled = stalled;

  // Velocity from heading + pitch + speed; gravity pulls when slow or stalled.
  const dir = new THREE.Vector3(
    Math.sin(state.heading) * Math.cos(state.pitch),
    Math.sin(state.pitch),
    -Math.cos(state.heading) * Math.cos(state.pitch),
  );
  const gravitySink = stalled ? 14 : Math.max(0, (STALL_SPEED - state.speed)) * 0.12;
  state.verticalSpeed = dir.y * state.speed - gravitySink;
  state.position.addScaledVector(dir, state.speed * dt);
  state.position.y -= gravitySink * dt;
  if (state.position.y < 30) state.position.y = 30;

  // Fuel: thirsty at full throttle, gentle at cruise.
  const burn = (0.12 + state.throttle * 0.5) * dt;
  state.fuel = Math.max(0, state.fuel - burn);
  if (state.fuel <= 0 && state.throttle > 0) state.throttle = 0;

  // Overspeed buffet warning past 105 m/s in a dive.
  if (state.speed > 105 && !state.wasOverspeed) events.push('overspeed');
  state.wasOverspeed = state.speed > 105;
  return events;
}

// Apply the flight state to the visible plane mesh.
export function poseAircraft(mesh, state, elapsed) {
  mesh.group.position.copy(state.position);
  mesh.group.rotation.set(0, 0, 0);
  mesh.group.rotateY(state.heading);
  mesh.group.rotateX(-state.pitch);
  mesh.group.rotateZ(-state.roll);
  // Propeller spins with throttle; nav lights blink once a second.
  mesh.propeller.rotation.z += (2 + state.throttle * 55) * 0.016;
  const blink = Math.sin(elapsed * 6) > 0;
  for (const lamp of mesh.navLights) lamp.visible = blink || lamp === mesh.navLights[2];
}
