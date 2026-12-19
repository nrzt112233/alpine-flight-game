// Sound: one job — a small WebAudio engine hum, ring chime and thud, built
// from oscillators so the game ships no audio files. Everything is guarded:
// no AudioContext until the first user gesture, and mute is one key away.
export function createSound() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let engineFilter = null;
  let muted = false;
  let started = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 320;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(engineFilter).connect(engineGain).connect(ctx.destination);
      engineOsc.start();
      return true;
    } catch {
      return false;
    }
  }

  function blip(freq, dur, type, vol) {
    if (!ctx || muted) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(vol || 0.16, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur);
    } catch { /* sound is decoration; never break the game */ }
  }

  return {
    // Call from a user gesture (take-off button / first keypress).
    unlock() {
      if (started) return;
      started = true;
      if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    setEngine(throttle, speed) {
      if (!ctx || muted || !engineGain) return;
      const target = 0.015 + throttle * 0.05 + Math.min(0.02, speed * 0.0002);
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.1);
      engineOsc.frequency.setTargetAtTime(48 + throttle * 60 + speed * 0.25, ctx.currentTime, 0.1);
    },
    ring() {
      blip(880, 0.35, 'sine', 0.2);
      window.setTimeout(() => blip(1318, 0.4, 'sine', 0.16), 90);
    },
    land() {
      blip(220, 0.5, 'triangle', 0.2);
      window.setTimeout(() => blip(330, 0.6, 'triangle', 0.16), 140);
    },
    crash() {
      blip(70, 0.8, 'sawtooth', 0.28);
      window.setTimeout(() => blip(45, 0.9, 'sawtooth', 0.22), 120);
    },
    click() { blip(660, 0.08, 'square', 0.08); },
    toggleMute() {
      muted = !muted;
      if (engineGain && ctx) engineGain.gain.setTargetAtTime(muted ? 0 : 0.04, ctx.currentTime, 0.05);
      return muted;
    },
    get muted() { return muted; },
  };
}
