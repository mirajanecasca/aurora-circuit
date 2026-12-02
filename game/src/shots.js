// The screenshot scenes behind ?shot=start|race|battle|finish. Each one plays
// the real rules forward from a fresh race for a fixed number of steps, with
// the player's autopilot driving, so the frame is what a real race looks like
// and the same seed always gives the same frame.

import { STEP } from './config.js';
import { SCREEN_FINISH, SCREEN_PLAY } from './world.js';

const START_SECONDS = 2.5;
const RACE_SECONDS = 40;
const BATTLE_SECONDS = 30;
const FINISH_LIMIT_SECONDS = 300;

/** Simulate `seconds` of racing with the autopilot at the wheel. */
function simulate(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (world.screen === SCREEN_FINISH) break;
    world.step(STEP, { steer: 0, throttle: 0 }, true);
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * Countdown is skipped: every scene opens on the race already running, so
 * the screenshots show driving, not a number.
 */
export function stageShot(name, world) {
  world.startRace();
  // Run the countdown out instantly.
  while (world.screen !== SCREEN_PLAY) world.step(STEP, { steer: 0, throttle: 0 }, true);
  if (name === 'race') {
    simulate(world, RACE_SECONDS);
  } else if (name === 'battle') {
    simulate(world, BATTLE_SECONDS);
  } else if (name === 'finish') {
    simulate(world, FINISH_LIMIT_SECONDS);
  } else {
    // start: just launched from the grid, cars still bunched.
    simulate(world, START_SECONDS);
  }
  return { screen: world.screen, best: world.player.bestLap };
}
