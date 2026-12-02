// AURORA CIRCUIT — entry point. Owns the loop, the screens and the buttons;
// the world owns the race and the renderer owns the picture.

import { BEST_KEY, CAR, STEP } from './config.js';
import { AudioEngine } from './audio.js';
import { installInput, isDown, keys, steerInput, takeClicks, throttleInput } from './input.js';
import { Renderer, formatTime } from './render.js';
import { stageShot } from './shots.js';
import { World, EVENT_COUNTDOWN_GO, EVENT_FINISH, SCREEN_COUNTDOWN, SCREEN_FINISH, SCREEN_PLAY, SCREEN_TITLE } from './world.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || '1') || 1;
const shot = params.get('shot');

const world = new World(seed);
const renderer = new Renderer(canvas, seed);
const audio = new AudioEngine();

let paused = false;
let lastStatus = '';
let lastBeepSecond = null;

function setStatus(text) {
  if (text !== lastStatus) {
    lastStatus = text;
    statusEl.textContent = text;
  }
}

function saveBest() {
  const best = world.player.bestLap;
  if (best === null) return;
  try {
    const prev = parseFloat(window.localStorage.getItem(BEST_KEY) || 'Infinity');
    if (best < prev) window.localStorage.setItem(BEST_KEY, String(best));
  } catch { /* private mode */ }
}

function handleEvents(events) {
  if (events & EVENT_COUNTDOWN_GO) {
    audio.countdownBeep(world.screen === SCREEN_PLAY);
    lastBeepSecond = null;
  }
  if (events & EVENT_FINISH) {
    audio.fanfare();
    saveBest();
  }
}

function startRace() {
  audio.ensure();
  world.startRace();
  paused = false;
  lastBeepSecond = null;
  setStatus('Race starting. Three laps of the Aurora Circuit.');
}

function buttonAt(x, y) {
  for (const b of renderer.buttons) {
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.id;
  }
  return null;
}

function handleClicks() {
  for (const click of takeClicks()) {
    const id = buttonAt(click.x, click.y);
    if (id === 'start' && world.screen === SCREEN_TITLE) startRace();
    else if (id === 'again' && world.screen === SCREEN_FINISH) startRace();
    else if (id === 'mute') {
      audio.ensure();
      audio.toggleMute();
    }
  }
}

function handleKeys() {
  if (isDown('Enter') && world.screen === SCREEN_TITLE) {
    keys.delete('Enter');
    startRace();
  }
  if ((isDown('r') || isDown('R')) && world.screen === SCREEN_FINISH) {
    keys.delete('r');
    keys.delete('R');
    startRace();
  }
  if ((isDown('p') || isDown('P') || isDown('Escape')) && world.screen === SCREEN_PLAY) {
    keys.delete('p');
    keys.delete('P');
    keys.delete('Escape');
    paused = !paused;
    setStatus(paused ? 'Paused.' : 'Racing.');
  }
  if (isDown('m') || isDown('M')) {
    keys.delete('m');
    keys.delete('M');
    audio.ensure();
    audio.toggleMute();
  }
}

// A staged screenshot: run the race forward now, then sit on the frame.
if (shot) {
  stageShot(shot, world);
  renderer.draw(world, audio);
  window.__shotReady = true;
} else {
  installInput(canvas, () => audio.ensure());
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    handleKeys();
    handleClicks();
    if (!paused) {
      acc += dt;
      while (acc >= STEP) {
        acc -= STEP;
        const events = world.step(STEP, { steer: steerInput(), throttle: throttleInput() }, false);
        handleEvents(events);
        if (world.screen === SCREEN_PLAY) {
          const p = world.player;
          audio.update(Math.min(1, Math.abs(p.speed) / CAR.topSpeed), p.drifting, true);
          const pos = world.positionOf(p);
          setStatus(`Lap ${Math.min(p.lap, 3)} of 3, position ${pos} of 4, ${Math.round(Math.abs(p.speed) * 0.36)} kilometres per hour, race time ${formatTime(world.time)}.`);
        }
      }
    }
    renderer.draw(world, audio);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  window.__shotReady = true;
}

// Test and debug hooks: the play-test driver reads the live state through these.
window.__game = {
  world,
  renderer,
  audio,
  startRace,
  state() {
    const p = world.player;
    return {
      screen: world.screen,
      time: world.time,
      lap: p.lap,
      speed: p.speed,
      progress: p.progress,
      position: world.positionOf(p),
      x: p.x,
      y: p.y,
      finished: p.finished,
      lapTimes: p.lapTimes,
      offTrack: p.offTrack,
    };
  },
};
