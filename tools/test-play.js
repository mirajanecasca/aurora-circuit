// Live play test (run through drive.mjs as the eval): start the race, hold the
// throttle with real key events, steer, and report the live state.
(async () => {
  const g = window.__game;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const key = (type, k) => window.dispatchEvent(new KeyboardEvent(type, { key: k }));
  g.startRace();
  await sleep(3400); // let the 3-second countdown run out
  const atStart = g.state();
  key('keydown', 'ArrowUp');
  await sleep(3000); // straight down the top straight, no steering
  const straight = g.state();
  key('keydown', 'ArrowLeft');
  await sleep(800);
  key('keyup', 'ArrowLeft');
  key('keydown', 'ArrowRight');
  await sleep(800);
  key('keyup', 'ArrowRight');
  const end = g.state();
  key('keyup', 'ArrowUp');
  // Pause toggle check.
  key('keydown', 'p');
  key('keyup', 'p');
  await sleep(300);
  return {
    atStart: { progress: Math.round(atStart.progress), speed: Math.round(atStart.speed), position: atStart.position },
    straight: { progress: Math.round(straight.progress), speed: Math.round(straight.speed), offTrack: straight.offTrack, position: straight.position },
    end: { progress: Math.round(end.progress), speed: Math.round(end.speed), offTrack: end.offTrack },
    straightMoved: straight.progress > atStart.progress + 1000,
    straightFast: straight.speed > 400,
    straightOnTrack: !straight.offTrack,
    keptMoving: end.progress > straight.progress,
  };
})()
