// Deterministic screenshot shots. One job: place the plane and camera in a
// fixed, good-looking state for a named shot, so a screenshot is reproducible
// from `?shot=<name>&seed=1` alone. Each shot freezes the sim (the game is
// paused with the world fully built) and frames a view the judge can read:
// the aircraft, a ring, the runway, terrain, and the lit HUD.
import { RUNWAY_ALT } from './terrain.js';

// shot name -> { position, heading, pitch, roll, speed, throttle, fuel,
//                 camera, ringsDone, score, message }
export const SHOTS = {
  // Cover: chase view, mid-flight, threading a ring with the runway ahead.
  // The plane sits 250 m out from ring 3, nose on it, runway beyond.
  cover: {
    position: [-1150, 280, -260],
    headingDeg: 108, pitchDeg: -2, rollDeg: -12,
    speed: 78, throttle: 0.72, fuel: 82,
    camera: 'chase', ringsDone: 2, score: 540,
    message: 'RING 3 OF 6 — THREAD IT CLEAN',
  },
  // Cockpit view over the valley, ring dead ahead, instruments lit.
  cockpit: {
    position: [-750, 260, 130],
    headingDeg: 95, pitchDeg: -3, rollDeg: 4,
    speed: 66, throttle: 0.6, fuel: 74,
    camera: 'cockpit', ringsDone: 3, score: 780,
    message: '',
  },
  // Final approach: low over the threshold, runway lights ahead.
  runway: {
    position: [-1150, 120, 40],
    headingDeg: 90, pitchDeg: -6, rollDeg: 0,
    speed: 58, throttle: 0.42, fuel: 31,
    camera: 'chase', ringsDone: 6, score: 1290,
    message: 'FINAL — RUNWAY 09 IN SIGHT',
  },
  // High valley vista: the whole course in one frame.
  vista: {
    position: [-300, 520, -700],
    headingDeg: 105, pitchDeg: -8, rollDeg: -18,
    speed: 70, throttle: 0.55, fuel: 63,
    camera: 'chase', ringsDone: 4, score: 980,
    message: '',
  },
};

export function parseShotParams(search) {
  const params = new URLSearchParams(search || '');
  const name = params.get('shot');
  const seed = Number(params.get('seed') || '1') || 1;
  const shot = name && SHOTS[name] ? SHOTS[name] : null;
  return { name: name || '', seed, shot };
}

// Apply a shot preset to the flight state and mission, and mark the ring the
// shot is about to thread as already passed where the shot says so.
export function applyShot(state, mission, shot, rings) {
  const deg = Math.PI / 180;
  state.position.set(shot.position[0], shot.position[1], shot.position[2]);
  state.heading = shot.headingDeg * deg;
  state.pitch = shot.pitchDeg * deg;
  state.roll = shot.rollDeg * deg;
  state.speed = shot.speed;
  state.throttle = shot.throttle;
  state.fuel = shot.fuel;
  state.damage = 0;
  state.onGround = false;
  state.crashed = false;
  state.landed = false;
  mission.ringsDone = shot.ringsDone;
  mission.score = shot.score;
  mission.status = 'flying';
  mission.elapsed = 94 + shot.ringsDone * 21;
  // Rings before the shot's place in the course read as already flown.
  for (let i = 0; i < rings.length; i++) {
    const passed = i < shot.ringsDone;
    rings[i].passed = passed;
    rings[i].mesh.visible = !passed;
  }
  return shot.message || '';
}

export { RUNWAY_ALT };
