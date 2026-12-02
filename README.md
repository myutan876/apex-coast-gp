# Apex Coast GP

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/myutan876/apex-coast-gp/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/myutan876/apex-coast-gp/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

An original top-down 2D racing game that runs offline in a desktop browser
from static files — no network requests, no build step.

Race 3 laps around a seaside circuit against three rivals. Brake early for
the hairpin, ride the boost pads on the beach straight, and mind the grass:
off the road, your car slows down.

## Play

Open `game/index.html` in desktop Chrome (or serve `game/` with any static
server). Arrow keys or WASD drive, Space boosts, P pauses, M mutes, R
restarts, Enter starts.

The HUD shows the lap counter, position, race time, best lap, speed in
km/h, the boost meter and a live minimap. The finish line is the checkered
band on the start straight — every lap only counts after all seven
checkpoint gates are passed in order.

## Layout

- `game/index.html` — the page; `game/src/` holds the game:
  - `track.js` — the coastal circuit (Catmull-Rom spline, checkpoints, boost pads)
  - `physics.js` — arcade car physics, lap detection, race order
  - `ai.js` — rival drivers and the autopilot used for screenshots
  - `render.js` — canvas drawing: coast, track, cars, HUD, title/results
  - `game.js` — race state machine (title, countdown, racing, finished)
  - `audio.js` — synthesised WebAudio sounds (no audio files)
  - `input.js` — keyboard and mouse
  - `main.js` — bootstrap, fixed-step loop and screenshot staging
- `screenshots/` — four real renders of the game (title, lap 1, final lap, results)
- `main.ts` — the make.fun hand-in program (Node 22): copies `game/` and
  `screenshots/` to the output directory and writes `dossier.json`
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

## Entry

Built for the make.fun bounty `best-racing-game-20261202-2000`. License: MIT.

---

<sub>Entered on [make.fun](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
