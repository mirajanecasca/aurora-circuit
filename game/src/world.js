// The race itself: four cars on the Aurora Circuit, arcade physics, lap and
// position tracking, the countdown and the finish. Everything here runs on the
// fixed step, from a seed, so the same inputs always give the same race.

import { CAR, DRIVERS, LAPS, STEP, TRACK_HALF } from './config.js';
import { TRACK, nearestSample, onTrack, pointAhead, sampleDistance } from './track.js';
import { mulberry32, range } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_FINISH = 'finish';

export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;
export const EVENT_COUNTDOWN_GO = 4;

/** Seconds of countdown before the lights go out. */
const COUNTDOWN_SECONDS = 3;
/** How far behind the line the grid sits, in pixels along the track. */
const GRID_GAP = 62;

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Steering + throttle for a car chasing a point ahead on the racing line. */
function chase(car, targetX, targetY, targetSpeed) {
  const dx = targetX - car.x;
  const dy = targetY - car.y;
  const want = Math.atan2(dy, dx);
  const diff = wrapAngle(want - car.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.2));
  let throttle = 1;
  if (car.speed > targetSpeed) throttle = 0;
  if (Math.abs(diff) > 1.1 && car.speed > 140) throttle = -0.6;
  return { steer, throttle };
}

export class World {
  constructor(seed = 1) {
    this.seed = seed;
    this.rng = mulberry32(seed);
    this.screen = SCREEN_TITLE;
    this.time = 0;
    this.countdown = 0;
    this.message = '';
    this.messageUntil = 0;
    this.bestLap = null;
    this.cars = [];
    this.skids = [];
    this.dust = [];
    this.finishedOrder = [];
    this.reset();
  }

  reset() {
    this.rng = mulberry32(this.seed);
    this.time = 0;
    this.countdown = 0;
    this.message = '';
    this.messageUntil = 0;
    this.skids = [];
    this.dust = [];
    this.finishedOrder = [];
    this.cars = DRIVERS.map((d, i) => {
      // Grid: two columns behind the line, player last so there is a race to win.
      const row = Math.floor(i / 2);
      const col = i % 2;
      const back = (row + 1) * GRID_GAP;
      const idx = Math.round(TRACK.count - (back / TRACK.length) * TRACK.count) % TRACK.count;
      const [x, y] = TRACK.points[idx];
      const [tx, ty] = TRACK.tangents[idx];
      const lateral = col === 0 ? -28 : 28;
      const px = x - ty * lateral;
      const py = y + tx * lateral;
      return {
        driver: d,
        index: i,
        x: px,
        y: py,
        angle: Math.atan2(ty, tx),
        speed: 0,
        sample: idx,
        lap: 1,
        progress: sampleDistance(idx) - TRACK.length,
        prevSample: idx,
        started: false,
        lapStart: 0,
        lapTimes: [],
        bestLap: null,
        finished: false,
        finishTime: null,
        offTrack: false,
        drifting: false,
        // Per-rival character: a target speed and a wandering racing line.
        cruise: CAR.topSpeed * (0.72 + 0.22 * d.skill),
        wobble: range(this.rng, 0, Math.PI * 2),
        wobbleSpeed: range(this.rng, 0.25, 0.6),
      };
    });
    // Player starts last; rivals ahead of them on the grid.
    this.cars.sort((a, b) => b.progress - a.progress);
    this.cars.forEach((c, i) => { c.grid = i + 1; });
    this.player = this.cars.find((c) => c.driver.name === 'YOU');
  }

  startRace() {
    this.reset();
    this.screen = SCREEN_COUNTDOWN;
    this.countdown = COUNTDOWN_SECONDS;
  }

  /** Current position of a car, 1-based, by total progress (finish time once done). */
  positionOf(car) {
    const order = [...this.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    return order.indexOf(car) + 1;
  }

  /** Gap in seconds from the car ahead, by progress over a typical speed. */
  gapToAhead(car) {
    const order = [...this.cars].sort((a, b) => b.progress - a.progress);
    const i = order.indexOf(car);
    if (i === 0) return null;
    return (order[i - 1].progress - car.progress) / 420;
  }

  step(dt, input, autopilot) {
    let events = 0;
    if (this.screen === SCREEN_COUNTDOWN) {
      const before = Math.ceil(this.countdown);
      this.countdown -= dt;
      if (this.countdown <= 0) {
        this.screen = SCREEN_PLAY;
        this.time = 0;
        for (const car of this.cars) car.lapStart = 0;
        events |= EVENT_COUNTDOWN_GO;
      } else if (Math.ceil(this.countdown) !== before) {
        events |= EVENT_COUNTDOWN_GO;
      }
      return events;
    }
    if (this.screen !== SCREEN_PLAY) return events;
    this.time += dt;

    for (const car of this.cars) {
      let steer = 0;
      let throttle = 0;
      if (car === this.player) {
        if (autopilot) {
          const drive = this.autopilotDrive(car);
          steer = drive.steer;
          throttle = drive.throttle;
        } else {
          steer = input.steer;
          throttle = input.throttle;
        }
      } else {
        const drive = this.aiDrive(car);
        steer = drive.steer;
        throttle = drive.throttle;
      }
      this.driveCar(car, steer, throttle, dt);
    }
    this.collideCars();
    for (const car of this.cars) this.updateProgress(car);
    this.updateSkidsAndDust(dt);
    // Finish: the player crossing the line ends the race; rivals keep their
    // recorded times, unfinished ones are ranked by progress.
    if (this.player.finished && this.screen === SCREEN_PLAY) {
      this.screen = SCREEN_FINISH;
      events |= EVENT_FINISH;
    }
    return events;
  }

  /** The player's autopilot (also used for screenshots): the racing line, with
   *  a wandering offset and a swerve around any car directly ahead. */
  autopilotDrive(car) {
    const lateral = Math.sin(this.time * 0.4 + car.wobble) * 12;
    return this.lineDrive(car, CAR.topSpeed * 0.97, lateral);
  }

  aiDrive(car) {
    const lateral = car.driver.offset + Math.sin(this.time * car.wobbleSpeed + car.wobble) * 14;
    return this.lineDrive(car, car.cruise, lateral);
  }

  /** Chase a point on the racing line `look` ahead, at `cruise` speed, slowing
   *  for the bend ahead and swerving around a car directly in front. */
  lineDrive(car, cruise, baseLateral) {
    const look = 140 + car.speed * 0.5;
    let lateral = baseLateral;
    for (const other of this.cars) {
      if (other === car) continue;
      const dx = other.x - car.x;
      const dy = other.y - car.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 120 && dist > 1) {
        const fx = Math.cos(car.angle);
        const fy = Math.sin(car.angle);
        const ahead = dx * fx + dy * fy;
        if (ahead > 0) {
          // Side of the other car, as seen from this one: positive is left.
          const side = dx * -fy + dy * fx;
          lateral += side > 0 ? -48 : 48;
        }
      }
    }
    const [tx, ty] = pointAhead(car.sample, look, lateral);
    // Slow for the corner ahead: the sharper the bend, the slower the target.
    const aheadIdx = (car.sample + Math.round((look * 1.6 / TRACK.length) * TRACK.count)) % TRACK.count;
    const bend = TRACK.curvature[aheadIdx];
    const cornerFactor = bend > 0.45 ? 0.55 : bend > 0.25 ? 0.75 : 1;
    return chase(car, tx, ty, cruise * cornerFactor);
  }

  driveCar(car, steer, throttle, dt) {
    const ground = onTrack(car.x, car.y, car.sample);
    car.sample = ground.sample;
    car.offTrack = !ground.on;
    const top = car.offTrack ? CAR.grassTopSpeed : CAR.topSpeed;
    if (throttle > 0) {
      car.speed += CAR.accel * throttle * dt;
    } else if (throttle < 0) {
      if (car.speed > 30) car.speed += CAR.brake * throttle * dt;
      else car.speed += CAR.accel * 0.6 * throttle * dt;
    } else {
      car.speed -= car.speed * CAR.drag * dt;
    }
    if (car.offTrack) car.speed -= car.speed * CAR.grassDrag * dt;
    if (car.speed > top) car.speed = Math.max(top, car.speed - CAR.brake * dt);
    if (car.speed < -CAR.reverseTop) car.speed = -CAR.reverseTop;
    if (Math.abs(car.speed) < 4 && throttle === 0) car.speed = 0;

    const authority = Math.min(1, Math.abs(car.speed) / CAR.steerSpeed) * (car.offTrack ? 0.55 : 1);
    car.angle += steer * CAR.steerRate * authority * dt * (car.speed >= 0 ? 1 : -1);
    car.x += Math.cos(car.angle) * car.speed * dt;
    car.y += Math.sin(car.angle) * car.speed * dt;
    car.drifting = Math.abs(steer) > 0.85 && Math.abs(car.speed) > 300 && !car.offTrack;
    if (car.drifting) this.addSkid(car);
    if (car.offTrack && Math.abs(car.speed) > 120 && this.rng() < 0.5) {
      this.dust.push({ x: car.x, y: car.y, life: 0.6, size: 6 + this.rng() * 8 });
    }
  }

  addSkid(car) {
    const bx = car.x - Math.cos(car.angle) * (CAR.length / 2);
    const by = car.y - Math.sin(car.angle) * (CAR.length / 2);
    const px = -Math.sin(car.angle);
    const py = Math.cos(car.angle);
    for (const side of [-1, 1]) {
      this.skids.push({
        x: bx + px * side * (CAR.width / 2 - 2),
        y: by + py * side * (CAR.width / 2 - 2),
        life: 1,
      });
    }
    if (this.skids.length > 500) this.skids.splice(0, this.skids.length - 500);
  }

  updateSkidsAndDust(dt) {
    for (const s of this.skids) s.life -= dt * 0.12;
    this.skids = this.skids.filter((s) => s.life > 0);
    for (const d of this.dust) d.life -= dt;
    this.dust = this.dust.filter((d) => d.life > 0);
  }

  collideCars() {
    for (let i = 0; i < this.cars.length; i += 1) {
      for (let j = i + 1; j < this.cars.length; j += 1) {
        const a = this.cars[i];
        const b = this.cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const min = CAR.length * 0.95;
        if (dist > 0.01 && dist < min) {
          const push = (min - dist) / 2;
          const nx = dx / dist;
          const ny = dy / dist;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
          // Only the faster car loses speed: a bump costs the chaser, never
          // both cars at once, so a train of cars cannot grind to a halt.
          if (a.speed > b.speed) a.speed *= 0.92;
          else if (b.speed > a.speed) b.speed *= 0.92;
        }
      }
    }
  }

  updateProgress(car) {
    const prev = car.prevSample;
    const now = car.sample;
    const count = TRACK.count;
    let lapDelta = 0;
    if (prev > count * 0.75 && now < count * 0.25) lapDelta = 1;
    else if (prev < count * 0.25 && now > count * 0.75) lapDelta = -1;
    car.prevSample = now;
    if (lapDelta > 0) {
      // The first crossing is the race start: the grid sits just behind the
      // line, so it starts lap 1 rather than completing one.
      if (!car.started) {
        car.started = true;
        car.lapStart = this.time;
      } else {
        const lapTime = this.time - car.lapStart;
        // A lap only counts if it took a plausible time: crossing the line
        // backwards and forwards at the line cannot farm laps.
        if (lapTime > 8) {
          car.lapTimes.push(lapTime);
          if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
          car.lap += 1;
          car.lapStart = this.time;
          if (car === this.player) {
            if (car.lap > LAPS) {
              this.message = 'FINISH!';
              this.messageUntil = this.time + 2.5;
            } else if (car.lap === LAPS) {
              this.message = 'FINAL LAP';
              this.messageUntil = this.time + 2.5;
            } else {
              this.message = `LAP ${car.lap}`;
              this.messageUntil = this.time + 1.5;
            }
          }
          if (car.lap > LAPS && !car.finished) {
            car.finished = true;
            car.finishTime = this.time;
            this.finishedOrder.push(car);
          }
        }
      }
    } else if (lapDelta < 0) {
      car.lap = Math.max(1, car.lap - 1);
    }
    const s = sampleDistance(now);
    // Before the start crossing, progress is negative (behind the line), so
    // it stays continuous as the car crosses: -ε … 0 … +ε.
    car.progress = car.started ? (car.lap - 1) * TRACK.length + s : s - TRACK.length;
  }
}
