[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/jhw1106/racing-game-1202/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/jhw1106/racing-game-1202/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

# Sunset Circuit

A complete, original top-down racing game that runs in a desktop browser
from static files — no build step, no network requests, no external assets.
Every sound is synthesised live with WebAudio.

## The race

Three laps around the Sunset Circuit against three AI drivers — Mara, Juno
and Kip — from a standing grid start. The circuit mixes a long start
straight, a fast right sweeper, a tight hairpin and an S-bend. Brake early
for the hairpin, drift the S-bends with the handbrake, and stay on the
asphalt: the grass slows you down and the barrier bounces you back.

A lap only counts after all eight checkpoint gates are passed in order, so
cutting the track can never steal a lap. The first car across the checkered
line after three laps wins.

## Controls

- **↑ / W** — accelerate
- **↓ / S** — brake / reverse
- **← → / A D** — steer
- **Space** — handbrake (drift)
- **Enter** — start the race
- **R** — restart
- **P** — pause
- **M** — mute

## HUD

Lap counter, race position, speed in km/h, race time, best lap, a live
minimap of the circuit, and a results board with finish times at the end.

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

## Layout

- `game/index.html` — the page
- `game/style.css` — page styling
- `game/src/main.js` — boot, game loop, camera
- `game/src/track.js` — the circuit (spline, checkpoints, lap validation)
- `game/src/cars.js` — arcade car physics and the AI drivers
- `game/src/state.js` — race state, laps, timing, results
- `game/src/render.js` — all canvas drawing and the HUD
- `game/src/audio.js` — synthesised engine, skid, beeps and chimes
- `game/src/input.js` — keyboard input
- `game/src/shots.js` — staged scenes used for the entry screenshots
- `main.ts` — the make.fun entry program (copies game/ and screenshots/,
  writes dossier.json)
- `screenshots/` — real renders of the game

Entry for the [best-racing-game-20261202-2000 bounty](https://make.fun/bounty/best-racing-game-20261202-2000).

<sub>Entered on [make.fun](https://make.fun/?ref=51x3fk71&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
