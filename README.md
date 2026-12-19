# alpine-flight-game

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/nrzt112233/alpine-flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/nrzt112233/alpine-flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

Alpine Ridge Flight — a 3D dawn patrol over a high alpine valley. Fly a red-and-white bush plane through six glowing rings, mind your fuel, then bring her home on runway 09, gentle as snowfall. Built with Three.js (vendored, no network), procedural terrain, a live HUD with airspeed, altitude, heading, throttle, fuel and damage, chase and cockpit cameras, and three rounds of ring courses that get tighter each time.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. No build step, no network — the game loads only its own files.

## How to fly

- **W / S** — throttle up / down
- **Arrow keys** (or A / D) — pitch and roll; bank to turn
- **C** — chase / cockpit camera
- **P** — pause, **R** — restart sortie, **M** — mute

Thread all six rings in order (a centred pass scores more), then land on runway 09 under 600 ft/min to refuel and start the next round. Hard impacts and empty tanks end the sortie — you have three sorties per day.

## Screenshots

Deterministic views are built in: `?shot=cover&seed=1`, `?shot=cockpit&seed=1`, `?shot=runway&seed=1` and `?shot=vista&seed=1` freeze the same framed view every time.

---

<sub>Entered on [make.fun](https://make.fun/?ref=1qwprxvn&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
