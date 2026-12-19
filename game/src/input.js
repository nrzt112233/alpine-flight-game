// Keyboard + mouse input. One job: turn keys and the mouse into the flight
// axes the physics reads, and report single-press actions (camera, pause,
// restart, mute) so main.js can act on them.
export function createInput() {
  const keys = new Set();
  const pressed = new Set(); // keys pressed since last poll, consumed once
  let mouseDX = 0;
  let mouseDown = false;

  function onKeyDown(e) {
    if (e.repeat) return;
    keys.add(e.code);
    pressed.add(e.code);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
  }
  function onKeyUp(e) {
    keys.delete(e.code);
  }
  function onMouseMove(e) {
    if (mouseDown) mouseDX += e.movementX || 0;
  }
  function onMouseDown() { mouseDown = true; }
  function onMouseUp() { mouseDown = false; }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);

  return {
    // Axes for this frame. pitch +1 = pull up, roll +1 = bank right.
    axes(dt) {
      let pitch = 0, roll = 0, throttleDelta = 0;
      if (keys.has('ArrowUp')) pitch += 1;
      if (keys.has('ArrowDown')) pitch -= 1;
      if (keys.has('ArrowLeft')) roll -= 1;
      if (keys.has('ArrowRight')) roll += 1;
      // WASD mirrors the arrows for players who prefer it.
      if (keys.has('KeyW')) throttleDelta += 1;
      if (keys.has('KeyS')) throttleDelta -= 1;
      if (keys.has('KeyA')) roll -= 1;
      if (keys.has('KeyD')) roll += 1;
      // Dragging the mouse with the button held rolls the plane gently.
      if (mouseDown && mouseDX !== 0) {
        roll += Math.max(-1, Math.min(1, mouseDX * 0.02));
        mouseDX = 0;
      } else {
        mouseDX = 0;
      }
      return { pitch, roll, throttleDelta };
    },
    // True once per physical press of the key.
    wasPressed(code) {
      if (pressed.has(code)) { pressed.delete(code); return true; }
      return false;
    },
    // True while the key is held.
    isDown(code) { return keys.has(code); },
    // Clear the one-shot presses (call once a frame after handling).
    endFrame() { pressed.clear(); },
    dispose() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
    },
  };
}
