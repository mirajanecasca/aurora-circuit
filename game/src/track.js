// The track: a closed Catmull-Rom spline through TRACK_POINTS, sampled into a
// dense centreline. Every car reads its place on the track from the nearest
// sample, which is also how laps, positions and the AI's racing line are found.

import { TRACK_POINTS, TRACK_HALF } from './config.js';

/** Target spacing between centreline samples, in pixels. */
const SPACING = 8;

/** Catmull-Rom point on the segment p1..p2, with neighbours p0 and p3. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildSamples() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  const samples = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const segLen = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const steps = Math.max(4, Math.round(segLen / SPACING));
    for (let s = 0; s < steps; s += 1) {
      samples.push(catmullRom(p0, p1, p2, p3, s / steps));
    }
  }
  // Tangent and curvature per sample, from its neighbours.
  const count = samples.length;
  const tangents = [];
  const curvature = [];
  for (let i = 0; i < count; i += 1) {
    const a = samples[(i - 1 + count) % count];
    const b = samples[(i + 1) % count];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    tangents.push([dx / len, dy / len]);
  }
  for (let i = 0; i < count; i += 1) {
    const a = tangents[(i - 2 + count) % count];
    const b = tangents[(i + 2) % count];
    // Turn rate between tangents a few samples apart: 0 on a straight, ~1 in a hairpin.
    const dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1]));
    curvature.push(Math.acos(dot));
  }
  // Total length, from the sample spacing.
  let length = 0;
  for (let i = 0; i < count; i += 1) {
    const a = samples[i];
    const b = samples[(i + 1) % count];
    length += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return { points: samples, tangents, curvature, length, count };
}

export const TRACK = buildSamples();

/** Distance along the track of sample `index`, in pixels. */
export function sampleDistance(index) {
  return (index / TRACK.count) * TRACK.length;
}

/** The nearest centreline sample to (x, y), searching a window around `hint`.
 *  A full scan is only needed once, at reset, when hint is null. */
export function nearestSample(x, y, hint) {
  const { points, count } = TRACK;
  let best = hint ?? 0;
  let bestD = Infinity;
  if (hint === null || hint === undefined) {
    for (let i = 0; i < count; i += 1) {
      const dx = points[i][0] - x;
      const dy = points[i][1] - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
    return best;
  }
  const WINDOW = 48;
  for (let k = -WINDOW; k <= WINDOW; k += 1) {
    const i = (((hint + k) % count) + count) % count;
    const dx = points[i][0] - x;
    const dy = points[i][1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

/** True when (x, y) is on the asphalt: within half the track width of the centreline. */
export function onTrack(x, y, hint) {
  const i = nearestSample(x, y, hint);
  const dx = TRACK.points[i][0] - x;
  const dy = TRACK.points[i][1] - y;
  return { on: Math.hypot(dx, dy) <= TRACK_HALF, sample: i, dist: Math.hypot(dx, dy) };
}

/** A point on the centreline `ahead` pixels past sample `index`, with a lateral offset. */
export function pointAhead(index, ahead, lateral) {
  const step = (ahead / TRACK.length) * TRACK.count;
  const i = Math.round(index + step) % TRACK.count;
  const [x, y] = TRACK.points[i];
  const [tx, ty] = TRACK.tangents[i];
  return [x - ty * lateral, y + tx * lateral];
}
