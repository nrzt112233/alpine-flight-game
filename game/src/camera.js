// Camera: one job — put the viewer where the pilot sits, or just behind the
// tail, and never fight the pilot. Chase view trails the plane with a soft
// spring; cockpit view sits at the canopy and looks where the nose points,
// with a simple instrument panel in the lower frame.
import * as THREE from 'three';
import { lerp } from './random.js';

export function createCameraRig(camera) {
  const chaseOffset = new THREE.Vector3();
  const desired = new THREE.Vector3();
  const lookAt = new THREE.Vector3();
  let mode = 'chase'; // 'chase' | 'cockpit'
  let panel = null;

  return {
    get mode() { return mode; },
    toggle() {
      mode = mode === 'chase' ? 'cockpit' : 'chase';
      return mode;
    },
    setMode(next) { mode = next; },

    attachPanel(scene) {
      // A simple dark glareshield + panel that only shows in cockpit view,
      // so the cockpit frame reads as a cockpit rather than an empty void.
      panel = new THREE.Group();
      panel.name = 'cockpit-panel';
      const dashMat = new THREE.MeshStandardMaterial({ color: 0x1c2126, roughness: 0.85 });
      const dash = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.7, 0.5), dashMat);
      dash.position.set(0, -0.35, -2.7);
      panel.add(dash);
      const gaugeMat = new THREE.MeshBasicMaterial({ color: 0x9fd0ff });
      const gaugeMat2 = new THREE.MeshBasicMaterial({ color: 0x7dffb0 });
      for (let i = -1; i <= 1; i++) {
        const g = new THREE.Mesh(new THREE.CircleGeometry(0.14, 20), i === 0 ? gaugeMat2 : gaugeMat);
        g.position.set(i * 0.55, -0.28, -2.97);
        panel.add(g);
      }
      const yoke = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.04, 8, 20), dashMat);
      yoke.position.set(0, -0.55, -2.3);
      panel.add(yoke);
      panel.visible = false;
      scene.add(panel);
    },

    update(state, dt, snap) {
      const forward = new THREE.Vector3(
        Math.sin(state.heading) * Math.cos(state.pitch),
        Math.sin(state.pitch),
        -Math.cos(state.heading) * Math.cos(state.pitch),
      );
      const up = new THREE.Vector3(0, 1, 0);
      const right = new THREE.Vector3().crossVectors(forward, up).normalize();
      const trueUp = new THREE.Vector3().crossVectors(right, forward).normalize();

      if (mode === 'cockpit') {
        // Camera at the canopy, a touch above the nose, looking along the nose.
        const eye = state.position.clone()
          .addScaledVector(forward, 1.4)
          .addScaledVector(trueUp, 0.6);
        camera.position.copy(eye);
        camera.lookAt(eye.clone().addScaledVector(forward, 10));
        camera.fov = 72;
        if (panel) {
          panel.visible = true;
          panel.position.copy(state.position);
          panel.rotation.set(0, 0, 0);
          panel.rotateY(state.heading);
          panel.rotateX(-state.pitch);
          panel.rotateZ(-state.roll);
        }
      } else {
        // Chase: behind and above the tail, eased toward its spot so the
        // camera trails smoothly instead of snapping on every input.
        const back = 13.5 + state.speed * 0.045;
        const height = 4.2 + state.speed * 0.008;
        desired.copy(state.position)
          .addScaledVector(forward, -back)
          .addScaledVector(trueUp, height);
        const k = snap ? 1 : 1 - Math.exp(-5.5 * dt);
        camera.position.lerp(desired, k);
        lookAt.copy(state.position).addScaledVector(forward, 14);
        camera.lookAt(lookAt);
        camera.fov = 62;
        if (panel) panel.visible = false;
      }
      camera.updateProjectionMatrix();
    },

    // Frame the plane from the side for the title screen backdrop.
    orbitTitle(state, elapsed) {
      const ang = elapsed * 0.08;
      camera.position.set(
        state.position.x + Math.sin(ang) * 26,
        state.position.y + 7,
        state.position.z + Math.cos(ang) * 26,
      );
      camera.lookAt(state.position);
      camera.fov = 55;
      camera.updateProjectionMatrix();
      if (panel) panel.visible = false;
    },
  };
}
