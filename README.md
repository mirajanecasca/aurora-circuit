# AURORA CIRCUIT

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/mirajanecasca/aurora-circuit/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/mirajanecasca/aurora-circuit/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

A complete, self-contained browser racing game, built for the make.fun
best-racing-game bounty. No build step, no network requests: `game/` is plain
static files and `game/index.html` opens in desktop Chrome and plays.

## The game

Three laps of the Aurora Circuit against three rivals — Mara, Juno and Kito —
under the northern lights. You start last on the grid; win it from there.

- **A real circuit** — a closed loop with a long flat start straight, a fast
  right-hander, a tight hairpin, an S through the infield and a sweeping left
  back onto the straight, with red-and-white kerbs on the bends and a
  chequered start/finish line that means something: cross it three times.
- **Arcade driving** — acceleration, braking and reverse, speed-sensitive
  steering, drift skid marks, and grass that slows you down when you run
  wide. Rival cars bump and jostle; only the chaser loses speed.
- **A race to read** — lap counter, speed in km/h, race time, lap times with
  a best lap, a live position tower with gaps, and a minimap that shows the
  whole circuit and every car on it.
- **Race structure** — a 3-2-1 countdown, a final-lap call, a results table
  with every driver's time and best lap, and a best lap remembered between
  visits. Pause with P, mute with M.
- **Feel** — a procedural WebAudio engine note that rises with speed, skid
  noise in a drift, countdown beeps, a lap chime and a finish fanfare. No
  audio files: every sound is synthesised.

## Controls

- **Arrows / WASD** — drive (up accelerates, down brakes/reverses, left and
  right steer).
- **Enter** — start the race from the title screen; **R** — race again from
  the results; **P** — pause; **M** — mute.
- **Mouse** — click Start Race, Race Again, or the sound button.

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

## Files

- `game/` — the game itself: `index.html` plus ES modules under `src/`
  (config, track spline, world simulation, renderer, procedural audio,
  screenshot staging).
- `screenshots/` — four real renders of the game's own code: the grid start,
  lap two at full speed, a wheel-to-wheel battle on lap two, and the win.
- `main.ts` — the make.fun hand-in program: copies `game/` and
  `screenshots/` to `/output` and writes `dossier.json` (run it with
  `MAKEFUN_OUTPUT_DIR=out node main.ts` outside the grader).
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
