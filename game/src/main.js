// Alpine Ridge Flight — bootstrap and game loop. One job: wire the modules
// together and run the sortie: title screen, take-off, ring course, landing,
// crash, and the next round. The loop is fixed-step physics over a rendered
// frame, and `?shot=` freezes a named view for screenshots.
import * as THREE from 'three';
import { buildTerrain, RUNWAY_ALT, RUNWAY_LENGTH, RUNWAY_WIDTH } from './terrain.js';
import { buildSky } from './sky.js';
import {
  buildAircraft, createFlightState, stepFlight, poseAircraft, STALL_SPEED,
} from './aircraft.js';
import { createInput } from './input.js';
import { createHud } from './hud.js';
import { createCameraRig } from './camera.js';
import { createSound } from './sound.js';
import {
  buildRings, createMissionState, checkRingPass, scoreRingPass,
  resolveGroundContact, nextRoundRings, RING_COUNT,
} from './missions.js';
import { parseShotParams, applyShot } from './shots.js';
import { clamp } from './random.js';

const SEED = parseShotParams(window.location.search).seed;
const SHOT = parseShotParams(window.location.search);

// --- Renderer and scene ----------------------------------------------------
const root = document.getElementById('game-root');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
root.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 12000);
camera.position.set(-1450, 300, -480);

const terrain = buildTerrain(scene, SEED);
const sky = buildSky(scene, SEED);
const aircraft = buildAircraft(scene);
const cameraRig = createCameraRig(camera);
cameraRig.attachPanel(scene);
const input = createInput();
const hud = createHud();
const sound = createSound();

// --- Game state ------------------------------------------------------------
const flight = createFlightState();
const mission = createMissionState();
let ringSet = buildRings(scene, SEED, 1);
let phase = 'title'; // title | flying | paused | over
let phaseTimer = 0;
let elapsed = 0;
let fps = 0;
let fpsFrames = 0;
let fpsTime = 0;
let prevPos = flight.position.clone();
let endShown = false;

function parkOnRunway() {
  flight.position.set(-RUNWAY_LENGTH / 2 + 70, RUNWAY_ALT + 2.2, 0);
  flight.heading = Math.PI / 2;
  flight.pitch = 0;
  flight.roll = 0;
  flight.speed = 0;
  flight.throttle = 0;
  flight.onGround = true;
  flight.crashed = false;
  flight.landed = false;
  flight.verticalSpeed = 0;
  prevPos.copy(flight.position);
}

function startSortie() {
  mission.status = 'flying';
  mission.startTime = elapsed;
  mission.elapsed = 0;
  parkOnRunway();
  phase = 'flying';
  hud.hideTitle();
  hud.hideEnd();
  hud.show();
  hud.centerMessage('', '');
  hud.toast('Runway 09 clear — throttle up and rotate at 65 kt');
  sound.unlock();
  sound.click();
}

function endSortie(kind, detail) {
  mission.status = kind;
  mission.sortiesLeft -= 1;
  phase = 'over';
  phaseTimer = 0;
  endShown = false;
  if (kind === 'crashed') sound.crash();
  else sound.land();
  const stats = [
    { value: mission.score.toLocaleString('en-US'), label: 'SCORE' },
    { value: String(mission.ringsDone) + '/' + RING_COUNT, label: 'RINGS' },
    { value: 'Round ' + mission.round, label: 'ROUND' },
    { value: mission.sortiesLeft + ' left', label: 'SORTIES' },
  ];
  if (kind === 'crashed') {
    hud.setEnd('SORTIE OVER', 'You crashed',
      detail || 'The ridge wins this one. Check the instruments, watch the speed, and try again.',
      stats);
  } else if (kind === 'outoffuel') {
    hud.setEnd('SORTIE OVER', 'Out of fuel',
      'Tanks dry over the valley. Next time, keep an eye on the gauge and land before it hits zero.',
      stats);
  }
  hud.centerMessage(kind === 'crashed' ? 'CRASHED' : 'OUT OF FUEL', 'bad');
}

function completeRound() {
  mission.score += 500;
  hud.centerMessage('ROUND ' + mission.round + ' COMPLETE — +' + 500, 'good');
  hud.toast('Beautiful landing. Refuelled — a fresh ring line is up.');
  sound.land();
  // Swap in the next round's rings and put the plane back on the threshold.
  scene.remove(ringSet.group);
  ringSet = nextRoundRings(scene, SEED, mission);
  parkOnRunway();
  flight.fuel = 100;
  flight.damage = 0;
  phase = 'flying';
}

function refuelStop() {
  hud.centerMessage('LANDED — REFUELLED', 'good');
  hud.toast('Quick turn: tanks full, rings still to fly.');
  sound.land();
  flight.fuel = 100;
  parkOnRunway();
  phase = 'flying';
}

// --- Ground contact ---------------------------------------------------------
function groundLevelAt(x, z) {
  const onStrip = Math.abs(z) < RUNWAY_WIDTH / 2 + 6 &&
    Math.abs(x) < RUNWAY_LENGTH / 2 + 20;
  return onStrip ? RUNWAY_ALT + 1 : terrain.groundHeightAt(x, z);
}

function checkGround(dt) {
  const groundY = groundLevelAt(flight.position.x, flight.position.z);
  const gearY = flight.position.y - 1.4;
  if (gearY > groundY) return;
  // Touching the ground.
  flight.position.y = groundY + 1.4;
  if (flight.onGround) {
    // Rolling on the runway: bleed speed with the brakes on, hold pitch level.
    flight.speed = Math.max(0, flight.speed - 18 * dt);
    flight.pitch = 0;
    if (flight.speed < 8 && flight.throttle < 0.1) flight.speed = 0;
    return;
  }
  const contact = resolveGroundContact(flight, mission, groundY);
  if (contact.kind === 'landed') {
    flight.onGround = true;
    flight.landed = true;
    if (mission.ringsDone >= RING_COUNT) completeRound();
    else refuelStop();
  } else if (contact.kind === 'hard-landing') {
    flight.damage = clamp(flight.damage + 35, 0, 100);
    flight.onGround = true;
    flight.speed *= 0.35;
    hud.centerMessage('HARD LANDING — ' + Math.round(contact.vsFpm) + ' FT/MIN', 'bad');
    hud.toast('That one hurt the airframe. Damage ' + Math.round(flight.damage) + '%.');
    if (flight.damage >= 100) endSortie('crashed', 'A hard landing broke the airframe.');
  } else {
    flight.crashed = true;
    endSortie('crashed');
  }
}

// --- Ring passing ------------------------------------------------------------
function checkRings() {
  if (mission.ringsDone >= RING_COUNT) return;
  const ring = ringSet.rings[mission.ringsDone];
  const pass = checkRingPass(ring, prevPos, flight.position);
  if (!pass) return;
  const points = scoreRingPass(mission, pass, flight.speed);
  ring.passed = true;
  ring.mesh.visible = false;
  hud.centerMessage(
    (pass.clean ? 'CLEAN RING! +' : 'RING! +') + points,
    'good',
  );
  hud.toast(pass.clean
    ? 'Dead centre — that is how you fly a ring.'
    : 'Ring ' + mission.ringsDone + ' of ' + RING_COUNT + ' — ' + (RING_COUNT - mission.ringsDone) + ' to go.');
  sound.ring();
  if (mission.ringsDone >= RING_COUNT) {
    hud.toast('All rings clear — bring her home on runway 09.');
  }
}

// --- Main loop ---------------------------------------------------------------
const clock = new THREE.Clock();
let accumulator = 0;
const STEP = 1 / 60;

function step(dt) {
  if (phase === 'title') {
    cameraRig.orbitTitle(flight, elapsed);
    poseAircraft(aircraft, flight, elapsed);
    return;
  }
  if (phase === 'paused' || phase === 'over') return;

  // One-shot actions.
  if (input.wasPressed('KeyC')) {
    cameraRig.toggle();
    hud.toast(cameraRig.mode === 'cockpit' ? 'Cockpit view' : 'Chase view');
  }
  if (input.wasPressed('KeyP')) {
    phase = 'paused';
    hud.centerMessage('PAUSED — P TO RESUME', '');
    return;
  }
  if (input.wasPressed('KeyR')) {
    startSortie();
    return;
  }
  if (input.wasPressed('KeyM')) {
    const muted = sound.toggleMute();
    hud.toast(muted ? 'Sound off' : 'Sound on');
  }

  const axes = input.axes(dt);
  prevPos.copy(flight.position);
  const events = stepFlight(flight, axes, dt);
  for (const e of events) {
    if (e === 'stall') hud.toast('STALL — nose down, throttle up!');
    if (e === 'overspeed') hud.toast('Overspeed — ease off in the dive.');
  }

  // Lift-off: once fast enough with the nose up, the wheels leave the ground.
  if (flight.onGround && flight.speed > STALL_SPEED && flight.pitch > 0.04) {
    flight.onGround = false;
    hud.toast('Airborne — gear up, valley ahead.');
  }
  checkGround(dt);
  checkRings();

  mission.elapsed = elapsed - mission.startTime;
  if (flight.fuel <= 0 && !flight.onGround && flight.speed < STALL_SPEED * 0.6) {
    endSortie('outoffuel');
  }
  sound.setEngine(flight.throttle, flight.speed);
}

function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.1);
  elapsed += dt;
  fpsFrames += 1;
  fpsTime += dt;
  if (fpsTime >= 0.5) {
    fps = Math.round(fpsFrames / fpsTime);
    fpsFrames = 0;
    fpsTime = 0;
  }

  if (phase === 'paused') {
    if (input.wasPressed('KeyP') || input.wasPressed('Escape')) {
      phase = 'flying';
      hud.centerMessage('', '');
    }
    input.endFrame();
    renderer.render(scene, camera);
    return;
  }

  accumulator += dt;
  let guard = 0;
  while (accumulator >= STEP && guard < 5) {
    step(STEP);
    accumulator -= STEP;
    guard += 1;
  }

  sky.update(dt, elapsed);
  poseAircraft(aircraft, flight, elapsed);
  // In cockpit view the pilot sits inside the plane: hide its exterior mesh
  // so the nose, wing and propeller do not block the view; the 3D panel
  // (part of the scene, not the plane) stays visible.
  aircraft.group.visible = cameraRig.mode !== 'cockpit';
  if (phase === 'flying') cameraRig.update(flight, dt, false);
  else if (phase === 'over') {
    phaseTimer += dt;
    cameraRig.update(flight, dt, false);
    if (phaseTimer > 1.2 && !endShown) {
      endShown = true;
      hud.hide();
      hud.showEnd();
    }
  }
  if (phase === 'flying' || phase === 'over') {
    hud.update(flight, mission, fps, cameraRig.mode === 'cockpit' ? 'COCKPIT' : 'CHASE');
  }
  input.endFrame();
  renderer.render(scene, camera);
}

// --- Wiring ------------------------------------------------------------------
document.getElementById('btn-fly').addEventListener('click', () => {
  sound.unlock();
  startSortie();
});
document.getElementById('btn-again').addEventListener('click', () => {
  if (mission.sortiesLeft <= 0) {
    mission.sortiesLeft = 3;
    mission.score = 0;
    mission.round = 1;
    mission.ringsDone = 0;
    scene.remove(ringSet.group);
    ringSet = buildRings(scene, SEED, 1);
  }
  sound.unlock();
  startSortie();
});
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
window.addEventListener('keydown', (e) => {
  if (phase === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
    sound.unlock();
    startSortie();
  }
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
});

// Park the plane on the runway for the title backdrop.
parkOnRunway();
flight.throttle = 0;

// --- Deterministic shot mode -------------------------------------------------
if (SHOT.shot) {
  cameraRig.setMode(SHOT.shot.camera);
  applyShot(flight, mission, SHOT.shot, ringSet.rings);
  mission.status = 'flying';
  phase = 'flying';
  hud.hideTitle();
  hud.hideEnd();
  hud.show();
  hud.centerMessage(SHOT.shot.message || '', SHOT.shot.message ? 'good' : '');
  hud.update(flight, mission, 60, SHOT.shot.camera.toUpperCase());
  // Frozen: render a few frames so shadows and the HUD settle, then hold.
  poseAircraft(aircraft, flight, 0);
  aircraft.group.visible = SHOT.shot.camera !== 'cockpit';
  cameraRig.update(flight, 0.016, true);
  renderer.render(scene, camera);
  window.__shotReady = true;
} else {
  hud.showTitle();
  frame();
}
