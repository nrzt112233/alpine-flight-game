// HUD: one job — keep the DOM instruments honest about the flight.
// Altitude, speed, heading, throttle, fuel, damage, mission text and the
// centre message are all updated here, and only here, from the flight state.
import { clamp, formatTime, headingDegrees } from './random.js';

const $ = (id) => document.getElementById(id);

export function createHud() {
  const els = {
    root: $('hud'),
    missionText: $('mission-text'),
    ringsDone: $('rings-done'),
    score: $('score'),
    compassStrip: $('compass-strip'),
    headingValue: $('heading-value'),
    clockValue: $('clock-value'),
    fpsValue: $('fps-value'),
    speedValue: $('speed-value'),
    speedBar: $('speed-bar'),
    altValue: $('alt-value'),
    altBar: $('alt-bar'),
    vspeedValue: $('vspeed-value'),
    vspeedArrow: $('vspeed-arrow'),
    throttleValue: $('throttle-value'),
    throttleBar: $('throttle-bar'),
    fuelValue: $('fuel-value'),
    fuelBar: $('fuel-bar'),
    fuelNote: $('fuel-note'),
    damageValue: $('damage-value'),
    damageBar: $('damage-bar'),
    attitudeHorizon: $('attitude-horizon'),
    centerMessage: $('center-message'),
    controlsHint: $('controls-hint'),
    toast: $('toast'),
    titleScreen: $('screen-title'),
    endScreen: $('screen-end'),
    endEyebrow: $('end-eyebrow'),
    endTitle: $('end-title'),
    endText: $('end-text'),
    endStats: $('end-stats'),
  };
  let toastTimer = 0;
  return {
    show() { els.root.classList.remove('hidden'); },
    hide() { els.root.classList.add('hidden'); },
    showTitle() { els.titleScreen.classList.remove('hidden'); },
    hideTitle() { els.titleScreen.classList.add('hidden'); },
    showEnd() { els.endScreen.classList.remove('hidden'); },
    hideEnd() { els.endScreen.classList.add('hidden'); },

    setEnd(eyebrow, title, text, stats) {
      els.endEyebrow.textContent = eyebrow;
      els.endTitle.textContent = title;
      els.endText.textContent = text;
      els.endStats.innerHTML = stats.map(
        (s) => `<div class="stat"><b>${s.value}</b><span>${s.label}</span></div>`,
      ).join('');
    },

    toast(text) {
      els.toast.textContent = text;
      els.toast.classList.add('show');
      window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => els.toast.classList.remove('show'), 2600);
    },

    centerMessage(text, kind) {
      els.centerMessage.textContent = text;
      els.centerMessage.className = kind || '';
    },

    update(state, mission, fps, cameraMode) {
      const altFt = Math.max(0, Math.round((state.position.y - 42) * 3.28084));
      const speedKt = Math.round(state.speed * 1.94384);
      const heading = Math.round(headingDegrees(state.heading));
      const vsFpm = Math.round(state.verticalSpeed * 196.85);

      els.speedValue.textContent = String(speedKt);
      els.speedBar.style.width = clamp(state.speed / 118 * 100, 0, 100) + '%';
      els.altValue.textContent = altFt.toLocaleString('en-US');
      els.altBar.style.width = clamp(altFt / 8000 * 100, 0, 100) + '%';
      els.vspeedValue.textContent = (vsFpm >= 0 ? '+' : '') + vsFpm.toLocaleString('en-US');
      els.vspeedArrow.style.transform = vsFpm >= 0 ? 'rotate(0deg)' : 'rotate(180deg)';
      els.vspeedArrow.style.color = vsFpm >= 0 ? '#7dffb0' : '#ffb347';

      els.headingValue.textContent = String(heading).padStart(3, '0') + '°';
      els.compassStrip.textContent = compassWindow(heading);

      els.clockValue.textContent = formatTime(mission.elapsed);
      els.fpsValue.textContent = fps > 0 ? fps + ' fps · ' + cameraMode : cameraMode;
      els.throttleValue.textContent = Math.round(state.throttle * 100) + '%';
      els.throttleBar.style.height = Math.round(state.throttle * 100) + '%';
      els.fuelValue.textContent = Math.round(state.fuel) + '%';
      els.fuelBar.style.width = clamp(state.fuel, 0, 100) + '%';
      els.fuelBar.classList.toggle('low', state.fuel < 25);
      els.fuelNote.textContent =
        state.fuel <= 0 ? 'Tanks dry' :
        state.fuel < 25 ? 'Low fuel — land soon' :
        state.fuel < 50 ? 'Half tanks' : 'Full tanks';
      els.damageValue.textContent = Math.round(state.damage) + '%';
      els.damageBar.style.width = clamp(state.damage, 0, 100) + '%';

      // Artificial horizon: the horizon line slides with pitch and rolls with bank.
      els.attitudeHorizon.style.transform =
        `translateY(${clamp(-state.pitch * 90, -46, 46)}px) rotate(${-state.roll * 57.3}deg)`;

      els.ringsDone.textContent = String(mission.ringsDone);
      els.score.textContent = mission.score.toLocaleString('en-US');
      els.missionText.textContent =
        mission.ringsDone < 6
          ? `Thread ring ${mission.ringsDone + 1} of 6, then land on runway 09`
          : 'All rings clear — bring her home on runway 09';
    },
  };
}

// A sliding window of compass labels centred on the current heading.
function compassWindow(heading) {
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const parts = [];
  for (let d = -60; d <= 60; d += 15) {
    const h = ((heading + d) % 360 + 360) % 360;
    const label = h % 45 === 0 ? points[Math.round(h / 45) % 8] : String(h);
    parts.push(d === 0 ? '|' + label + '|' : label);
  }
  return parts.join('  ');
}
