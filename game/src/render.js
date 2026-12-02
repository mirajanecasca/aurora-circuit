// Everything the eye sees: the circuit, the cars, the HUD and the screens.
// The world is drawn through a camera that follows the player; the HUD is
// drawn in fixed screen space on top.

import { BEST_KEY, CAR, FIELD, FONT, LAPS, PALETTE, TRACK_HALF } from './config.js';
import { TRACK } from './track.js';
import { SCREEN_COUNTDOWN, SCREEN_FINISH, SCREEN_PLAY, SCREEN_TITLE } from './world.js';
import { isMouseOver } from './input.js';
import { mulberry32, range } from './random.js';

const VIEW_W = 1280;
const VIEW_H = 720;

export function formatTime(t) {
  if (t === null || t === undefined || !Number.isFinite(t)) return '--:--.--';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}`;
}

function fmtGap(seconds) {
  if (seconds === null) return '';
  return `+${seconds.toFixed(1)}`;
}

/** Decorations placed once, from a seed: grass patches and trees kept off the asphalt. */
function buildDecor(seed) {
  const rng = mulberry32(seed);
  const patches = [];
  for (let i = 0; i < 600; i += 1) {
    patches.push({
      x: range(rng, 0, FIELD.width),
      y: range(rng, 0, FIELD.height),
      r: range(rng, 18, 70),
      light: rng() < 0.5,
    });
  }
  const trees = [];
  let tries = 0;
  while (trees.length < 90 && tries < 2000) {
    tries += 1;
    const x = range(rng, 40, FIELD.width - 40);
    const y = range(rng, 40, FIELD.height - 40);
    let near = false;
    for (let i = 0; i < TRACK.count; i += 8) {
      const dx = TRACK.points[i][0] - x;
      const dy = TRACK.points[i][1] - y;
      if (dx * dx + dy * dy < (TRACK_HALF + 55) * (TRACK_HALF + 55)) { near = true; break; }
    }
    if (!near) trees.push({ x, y, r: range(rng, 12, 22), shade: range(rng, 0.85, 1.1) });
  }
  return { patches, trees };
}

/** Kerb blocks where the track bends hard: red/white, alternating. */
function buildKerbs() {
  const kerbs = [];
  const count = TRACK.count;
  let i = 0;
  while (i < count) {
    if (TRACK.curvature[i] > 0.26) {
      let j = i;
      while (j < count && TRACK.curvature[(j + 1) % count] > 0.26) j += 1;
      const len = j - i + 1;
      if (len >= 6) {
        const blocks = Math.max(2, Math.floor(len / 4));
        for (let b = 0; b < blocks; b += 1) {
          const s = i + Math.floor((b / blocks) * len);
          kerbs.push({ sample: s % count, red: b % 2 === 0 });
        }
      }
      i = j + 1;
    } else i += 1;
  }
  return kerbs;
}

export class Renderer {
  constructor(canvas, seed = 1) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.decor = buildDecor(seed);
    this.kerbs = buildKerbs();
    this.edgeOuter = [];
    this.edgeInner = [];
    for (let i = 0; i < TRACK.count; i += 1) {
      const [x, y] = TRACK.points[i];
      const [tx, ty] = TRACK.tangents[i];
      const nx = -ty;
      const ny = tx;
      this.edgeOuter.push([x + nx * (TRACK_HALF - 4), y + ny * (TRACK_HALF - 4)]);
      this.edgeInner.push([x - nx * (TRACK_HALF - 4), y - ny * (TRACK_HALF - 4)]);
    }
    this.buttons = [];
  }

  cameraFor(world) {
    const p = world.player;
    const cx = Math.max(VIEW_W / 2 - 80, Math.min(FIELD.width - VIEW_W / 2 + 80, p.x));
    const cy = Math.max(VIEW_H / 2 - 80, Math.min(FIELD.height - VIEW_H / 2 + 80, p.y));
    return { x: cx - VIEW_W / 2, y: cy - VIEW_H / 2 };
  }

  draw(world, audio) {
    const ctx = this.ctx;
    this.buttons = [];
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    const cam = this.cameraFor(world);
    ctx.save();
    ctx.translate(-cam.x, -cam.y);
    this.drawGrass(ctx, cam);
    this.drawTrack(ctx);
    this.drawSkids(ctx, world);
    this.drawDust(ctx, world);
    this.drawCars(ctx, world);
    this.drawTrees(ctx, cam);
    ctx.restore();
    if (world.screen === SCREEN_TITLE) this.drawTitle(ctx, world);
    else {
      this.drawHud(ctx, world, audio);
      if (world.screen === SCREEN_COUNTDOWN) this.drawCountdown(ctx, world);
      if (world.screen === SCREEN_FINISH) this.drawFinish(ctx, world);
    }
  }

  inView(cam, x, y, pad = 120) {
    return x > cam.x - pad && x < cam.x + VIEW_W + pad && y > cam.y - pad && y < cam.y + VIEW_H + pad;
  }

  drawGrass(ctx, cam) {
    ctx.fillStyle = PALETTE.grass;
    ctx.fillRect(cam.x - 40, cam.y - 40, VIEW_W + 80, VIEW_H + 80);
    for (const p of this.decor.patches) {
      if (!this.inView(cam, p.x, p.y, p.r)) continue;
      ctx.fillStyle = p.light ? PALETTE.grassLight : PALETTE.grassDark;
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  tracePath(ctx, points) {
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i][0], points[i][1]);
    ctx.closePath();
  }

  drawTrack(ctx) {
    // Asphalt bed with a darker border, then the surface.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    this.tracePath(ctx, TRACK.points);
    ctx.strokeStyle = PALETTE.asphaltEdge;
    ctx.lineWidth = TRACK_HALF * 2 + 18;
    ctx.stroke();
    this.tracePath(ctx, TRACK.points);
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = TRACK_HALF * 2;
    ctx.stroke();
    // Centre dashes.
    this.tracePath(ctx, TRACK.points);
    ctx.strokeStyle = 'rgba(232, 232, 232, 0.55)';
    ctx.lineWidth = 3;
    ctx.setLineDash([26, 34]);
    ctx.stroke();
    ctx.setLineDash([]);
    // Edge lines.
    this.tracePath(ctx, this.edgeOuter);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.lineWidth = 3;
    ctx.stroke();
    this.tracePath(ctx, this.edgeInner);
    ctx.stroke();
    // Kerbs on the bends.
    for (const k of this.kerbs) {
      const i = k.sample;
      const [x, y] = TRACK.points[i];
      const [tx, ty] = TRACK.tangents[i];
      const nx = -ty;
      const ny = tx;
      ctx.fillStyle = k.red ? PALETTE.kerbRed : PALETTE.kerbWhite;
      for (const side of [1, -1]) {
        const cx = x + nx * side * (TRACK_HALF + 2);
        const cy = y + ny * side * (TRACK_HALF + 2);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(Math.atan2(ty, tx));
        ctx.fillRect(-13, -7, 26, 14);
        ctx.restore();
      }
    }
    this.drawStartLine(ctx);
  }

  drawStartLine(ctx) {
    const [x, y] = TRACK.points[0];
    const [tx, ty] = TRACK.tangents[0];
    const nx = -ty;
    const ny = tx;
    const sq = 10;
    const cols = Math.floor((TRACK_HALF * 2) / sq);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(ty, tx));
    for (let r = 0; r < 2; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f5f5f5';
        ctx.fillRect(-sq + r * sq, -TRACK_HALF + c * sq, sq, sq);
      }
    }
    ctx.restore();
  }

  drawSkids(ctx, world) {
    ctx.fillStyle = 'rgba(20, 20, 24, 0.55)';
    for (const s of world.skids) {
      ctx.globalAlpha = Math.max(0, s.life) * 0.55;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawDust(ctx, world) {
    for (const d of world.dust) {
      ctx.globalAlpha = Math.max(0, d.life) * 0.4;
      ctx.fillStyle = '#c9b18a';
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawTrees(ctx, cam) {
    for (const t of this.decor.trees) {
      if (!this.inView(cam, t.x, t.y, t.r + 10)) continue;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
      ctx.beginPath();
      ctx.ellipse(t.x + 5, t.y + 6, t.r, t.r * 0.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = t.shade > 1 ? '#2c6b26' : '#245c20';
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3a8a30';
      ctx.beginPath();
      ctx.arc(t.x - t.r * 0.25, t.y - t.r * 0.25, t.r * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawCars(ctx, world) {
    // Backmarkers first so the leader draws on top.
    const order = [...world.cars].sort((a, b) => a.progress - b.progress);
    for (const car of order) this.drawCar(ctx, car, car === world.player);
  }

  drawCar(ctx, car, isPlayer) {
    const d = car.driver;
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    if (isPlayer) {
      ctx.shadowColor = PALETTE.accent;
      ctx.shadowBlur = 16;
    }
    // Body.
    ctx.fillStyle = d.dark;
    roundRect(ctx, -CAR.length / 2 - 1, -CAR.width / 2 - 1, CAR.length + 2, CAR.width + 2, 7);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = d.color;
    roundRect(ctx, -CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 6);
    ctx.fill();
    // Nose stripe and rear wing.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(CAR.length / 2 - 8, -2, 6, 4);
    ctx.fillStyle = d.dark;
    ctx.fillRect(-CAR.length / 2 - 2, -CAR.width / 2 - 2, 4, CAR.width + 4);
    // Windshield and roof.
    ctx.fillStyle = '#10151d';
    roundRect(ctx, 2, -CAR.width / 2 + 3, 10, CAR.width - 6, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    roundRect(ctx, -8, -CAR.width / 2 + 4, 7, CAR.width - 8, 3);
    ctx.fill();
    // Number.
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(d.number, -2, 0.5);
    ctx.restore();
    // Player marker and name tag.
    if (isPlayer) {
      ctx.fillStyle = PALETTE.accent;
      ctx.beginPath();
      ctx.moveTo(car.x, car.y - CAR.width / 2 - 22);
      ctx.lineTo(car.x - 7, car.y - CAR.width / 2 - 32);
      ctx.lineTo(car.x + 7, car.y - CAR.width / 2 - 32);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(10, 14, 20, 0.75)';
      ctx.font = `bold 11px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const w = ctx.measureText(d.name).width + 12;
      roundRect(ctx, car.x - w / 2, car.y - CAR.width / 2 - 26, w, 16, 8);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(d.name, car.x, car.y - CAR.width / 2 - 17.5);
    }
  }

  /** Fill a button rect, brighter while the pointer hovers it. */
  buttonFill(ctx, b, base, hover) {
    ctx.fillStyle = isMouseOver(b) ? hover : base;
    roundRect(ctx, b.x, b.y, b.w, b.h, 12);
    ctx.fill();
    if (isMouseOver(b)) {
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  panel(ctx, x, y, w, h) {
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelBorder;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  drawHud(ctx, world, audio) {
    const p = world.player;
    const pos = world.positionOf(p);
    const kmh = Math.round(Math.abs(p.speed) * 0.36);
    // Lap + position, top left.
    this.panel(ctx, 16, 14, 210, 86);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 12px ${FONT}`;
    ctx.fillText('LAP', 32, 38);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 30px ${FONT}`;
    ctx.fillText(`${Math.min(p.lap, LAPS)} / ${LAPS}`, 78, 42);
    ctx.fillStyle = pos === 1 ? PALETTE.gold : PALETTE.text;
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText(`P${pos}`, 32, 82);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 12px ${FONT}`;
    ctx.fillText('OF 4', 78, 82);
    // Race time, top centre.
    this.panel(ctx, VIEW_W / 2 - 95, 14, 190, 52);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('RACE TIME', VIEW_W / 2, 34);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 24px ${FONT}`;
    ctx.fillText(formatTime(world.time), VIEW_W / 2, 58);
    // Speed, top right.
    this.panel(ctx, VIEW_W - 226, 14, 210, 86);
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 40px ${FONT}`;
    ctx.fillText(String(kmh), VIEW_W - 66, 58);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 12px ${FONT}`;
    ctx.fillText('km/h', VIEW_W - 32, 56);
    const ratio = Math.min(1, Math.abs(p.speed) / CAR.topSpeed);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    roundRect(ctx, VIEW_W - 210, 76, 178, 8, 4);
    ctx.fill();
    ctx.fillStyle = p.offTrack ? '#f97316' : PALETTE.accent;
    roundRect(ctx, VIEW_W - 210, 76, 178 * ratio, 8, 4);
    ctx.fill();
    ctx.textAlign = 'left';
    // Position tower, right side.
    const order = [...world.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    this.panel(ctx, VIEW_W - 226, 112, 210, 30 + order.length * 30);
    ctx.font = `600 12px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('STANDINGS', VIEW_W - 210, 134);
    order.forEach((car, i) => {
      const y = 142 + i * 30;
      const isP = car === p;
      if (isP) {
        ctx.fillStyle = 'rgba(34, 211, 238, 0.16)';
        roundRect(ctx, VIEW_W - 218, y + 4, 194, 24, 6);
        ctx.fill();
      }
      ctx.fillStyle = i === 0 ? PALETTE.gold : PALETTE.text;
      ctx.font = `bold 14px ${FONT}`;
      ctx.fillText(`P${i + 1}`, VIEW_W - 210, y + 22);
      ctx.fillStyle = car.driver.color;
      ctx.fillRect(VIEW_W - 178, y + 11, 10, 10);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `600 14px ${FONT}`;
      ctx.fillText(car.driver.name, VIEW_W - 162, y + 22);
      ctx.textAlign = 'right';
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `600 12px ${FONT}`;
      if (car.finished) ctx.fillText(formatTime(car.finishTime), VIEW_W - 32, y + 22);
      else if (i > 0) ctx.fillText(fmtGap(world.gapToAhead(car)), VIEW_W - 32, y + 22);
      else ctx.fillText('LEADER', VIEW_W - 32, y + 22);
      ctx.textAlign = 'left';
    });
    // Lap times, bottom centre.
    const laps = p.lapTimes;
    this.panel(ctx, VIEW_W / 2 - 190, VIEW_H - 58, 380, 44);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 11px ${FONT}`;
    const parts = [];
    laps.forEach((t, i) => parts.push(`LAP ${i + 1}  ${formatTime(t)}`));
    parts.push(`BEST  ${formatTime(p.bestLap)}`);
    ctx.fillText(parts.join('   ·   ') || 'NO LAP YET — CROSS THE LINE', VIEW_W / 2, VIEW_H - 31);
    // Minimap, bottom left.
    this.drawMinimap(ctx, world);
    // Mute button, bottom right.
    const mute = { id: 'mute', x: VIEW_W - 116, y: VIEW_H - 54, w: 100, h: 40 };
    this.buttons.push(mute);
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, mute.x, mute.y, mute.w, mute.h, 10);
    ctx.fill();
    ctx.strokeStyle = isMouseOver(mute) ? 'rgba(255,255,255,0.65)' : PALETTE.panelBorder;
    ctx.lineWidth = isMouseOver(mute) ? 2 : 1;
    ctx.stroke();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `600 14px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(audio && audio.muted ? 'MUTED' : 'SOUND ON', VIEW_W - 66, VIEW_H - 29);
    // Off-track warning and centre messages.
    if (p.offTrack && world.screen === SCREEN_PLAY) {
      ctx.fillStyle = '#f97316';
      ctx.font = `bold 16px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('OFF TRACK — SLOWING DOWN', VIEW_W / 2, 108);
    }
    if (world.message && world.time < world.messageUntil && world.screen === SCREEN_PLAY) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `bold 34px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(world.message, VIEW_W / 2, 170);
    }
    ctx.textAlign = 'left';
  }

  drawMinimap(ctx, world) {
    const mw = 216;
    const mh = 148;
    const x0 = 16;
    const y0 = VIEW_H - mh - 14;
    this.panel(ctx, x0, y0, mw, mh);
    const sx = (mw - 24) / FIELD.width;
    const sy = (mh - 24) / FIELD.height;
    const s = Math.min(sx, sy);
    const ox = x0 + 12 + ((mw - 24) - FIELD.width * s) / 2;
    const oy = y0 + 12 + ((mh - 24) - FIELD.height * s) / 2;
    ctx.strokeStyle = '#d7dde5';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    this.tracePath(ctx, TRACK.points.map(([x, y]) => [ox + x * s, oy + y * s]));
    ctx.stroke();
    // Start line tick.
    const [fx, fy] = TRACK.points[0];
    ctx.fillStyle = PALETTE.gold;
    ctx.fillRect(ox + fx * s - 3, oy + fy * s - 3, 6, 6);
    for (const car of world.cars) {
      ctx.fillStyle = car.driver.color;
      ctx.beginPath();
      ctx.arc(ox + car.x * s, oy + car.y * s, car === world.player ? 6 : 4.5, 0, Math.PI * 2);
      ctx.fill();
      if (car === world.player) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  }

  drawCountdown(ctx, world) {
    const n = Math.ceil(world.countdown);
    ctx.fillStyle = 'rgba(8, 12, 18, 0.45)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 120px ${FONT}`;
    ctx.fillText(String(n), VIEW_W / 2, VIEW_H / 2 + 40);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 18px ${FONT}`;
    ctx.fillText('LIGHTS OUT IN', VIEW_W / 2, VIEW_H / 2 - 90);
    ctx.textAlign = 'left';
  }

  drawTitle(ctx, world) {
    ctx.fillStyle = 'rgba(8, 12, 18, 0.72)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `bold 15px ${FONT}`;
    ctx.fillText('A  TOP-DOWN  CIRCUIT  RACER', VIEW_W / 2, 128);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 84px ${FONT}`;
    ctx.fillText('AURORA CIRCUIT', VIEW_W / 2, 212);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 19px ${FONT}`;
    ctx.fillText('Three laps. Four drivers. One crown under the northern lights.', VIEW_W / 2, 252);
    // Mini track preview.
    const s = 0.16;
    const tw = FIELD.width * s;
    const th = FIELD.height * s;
    const ox = VIEW_W / 2 - tw / 2;
    const oy = 292;
    ctx.strokeStyle = '#8b98a8';
    ctx.lineWidth = 10;
    ctx.lineJoin = 'round';
    this.tracePath(ctx, TRACK.points.map(([x, y]) => [ox + x * s, oy + y * s]));
    ctx.stroke();
    ctx.strokeStyle = PALETTE.accent;
    ctx.lineWidth = 2;
    this.tracePath(ctx, TRACK.points.map(([x, y]) => [ox + x * s, oy + y * s]));
    ctx.stroke();
    // Best lap.
    let best = null;
    try { best = window.localStorage.getItem(BEST_KEY); } catch { /* private mode */ }
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `600 16px ${FONT}`;
    ctx.fillText(best ? `BEST LAP  ${formatTime(parseFloat(best))}` : 'NO LAP ON THE BOARD YET — SET ONE', VIEW_W / 2, 566);
    // Start button.
    const btn = { id: 'start', x: VIEW_W / 2 - 130, y: 588, w: 260, h: 56 };
    this.buttons.push(btn);
    this.buttonFill(ctx, btn, PALETTE.accent, '#7ce7f9');
    ctx.fillStyle = '#062a33';
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText('START RACE', VIEW_W / 2, btn.y + 37);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 14px ${FONT}`;
    ctx.fillText('Arrows / WASD to drive  ·  P pause  ·  M mute  ·  Enter also starts', VIEW_W / 2, 676);
    ctx.textAlign = 'left';
  }

  drawFinish(ctx, world) {
    ctx.fillStyle = 'rgba(8, 12, 18, 0.68)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const p = world.player;
    const pos = world.positionOf(p);
    const order = [...world.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = pos === 1 ? PALETTE.gold : PALETTE.text;
    ctx.font = `bold 56px ${FONT}`;
    ctx.fillText(pos === 1 ? 'YOU WIN!' : 'RACE COMPLETE', VIEW_W / 2, 128);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 18px ${FONT}`;
    ctx.fillText(`You finished P${pos} in ${formatTime(p.finishTime)}  ·  Best lap ${formatTime(p.bestLap)}`, VIEW_W / 2, 164);
    // Standings table.
    const tx = VIEW_W / 2 - 260;
    const ty = 200;
    this.panel(ctx, tx, ty, 520, 54 + order.length * 44);
    ctx.textAlign = 'left';
    order.forEach((car, i) => {
      const y = ty + 44 + i * 44;
      const isP = car === p;
      if (isP) {
        ctx.fillStyle = 'rgba(34, 211, 238, 0.14)';
        roundRect(ctx, tx + 8, y - 2, 504, 38, 8);
        ctx.fill();
      }
      ctx.fillStyle = i === 0 ? PALETTE.gold : PALETTE.text;
      ctx.font = `bold 18px ${FONT}`;
      ctx.fillText(`P${i + 1}`, tx + 24, y + 24);
      ctx.fillStyle = car.driver.color;
      ctx.fillRect(tx + 72, y + 12, 12, 12);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `600 18px ${FONT}`;
      ctx.fillText(car.driver.name, tx + 96, y + 24);
      ctx.textAlign = 'right';
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `600 15px ${FONT}`;
      const right = car.finished
        ? `${formatTime(car.finishTime)}  ·  best ${formatTime(car.bestLap)}`
        : `LAP ${Math.min(car.lap, LAPS)}/${LAPS}`;
      ctx.fillText(right, tx + 496, y + 24);
      ctx.textAlign = 'left';
    });
    const btn = { id: 'again', x: VIEW_W / 2 - 130, y: ty + 54 + order.length * 44 + 24, w: 260, h: 56 };
    this.buttons.push(btn);
    this.buttonFill(ctx, btn, PALETTE.accent, '#7ce7f9');
    ctx.fillStyle = '#062a33';
    ctx.font = `bold 22px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('RACE AGAIN', VIEW_W / 2, btn.y + 37);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 14px ${FONT}`;
    ctx.fillText('Press R or click the button', VIEW_W / 2, btn.y + 82);
    ctx.textAlign = 'left';
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
