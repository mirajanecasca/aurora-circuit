// AURORA CIRCUIT — tuning numbers, track shape and palette in one place.
// The playfield is a fixed 2200x1500 world; the camera follows the player car,
// so no rule below depends on the screen size.

export const FIELD = { width: 6600, height: 4800 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Laps in a race. */
export const LAPS = 3;

/** Centreline control points of the Aurora Circuit, clockwise from mid-way
 *  along the top straight, where the start/finish line sits. A long flat
 *  start straight, a fast right-hander, a tight hairpin at the far end, an
 *  S through the infield and a sweeping left back onto the straight. */
export const TRACK_POINTS = [
  [3150, 1140], [4500, 1140], [5550, 1800], [5700, 2850],
  [4950, 3600], [4050, 3240], [3450, 3900], [2400, 4050], [1500, 3900],
  [1050, 3450], [1050, 1800], [1800, 1140],
];

/** Half the drivable width of the asphalt, in pixels. */
export const TRACK_HALF = 78;

export const CAR = {
  length: 34,
  width: 18,
  /** px/s^2 at full throttle. */
  accel: 470,
  /** px/s^2 braking. */
  brake: 820,
  /** Top speed on asphalt, px/s. */
  topSpeed: 545,
  /** Top speed on the grass. */
  grassTopSpeed: 250,
  /** Fastest reverse, px/s. */
  reverseTop: 200,
  /** Steering rate at full lock, rad/s, reached at speed. */
  steerRate: 2.9,
  /** Speed at which full steering authority is reached. */
  steerSpeed: 210,
  /** Extra drag per second while on the grass. */
  grassDrag: 1.5,
  /** Rolling drag per second with no throttle. */
  drag: 0.22,
};

/** The four cars: the player (aurora teal) and three rivals. */
export const DRIVERS = [
  { name: 'YOU', color: '#22d3ee', dark: '#0e7490', number: '7', skill: 1.0, offset: 0 },
  { name: 'MARA', color: '#f97316', dark: '#9a3412', number: '12', skill: 0.9, offset: -30 },
  { name: 'JUNO', color: '#eab308', dark: '#854d0e', number: '23', skill: 0.94, offset: 28 },
  { name: 'KITO', color: '#a78bfa', dark: '#5b21b6', number: '44', skill: 0.87, offset: 12 },
];

export const PALETTE = {
  grass: '#3f7a37',
  grassDark: '#386b31',
  grassLight: '#4a8a41',
  asphalt: '#3c414b',
  asphaltEdge: '#2b2f38',
  line: '#e8e8e8',
  kerbRed: '#d43d2f',
  kerbWhite: '#f2f2f2',
  panel: 'rgba(12, 16, 24, 0.82)',
  panelBorder: 'rgba(255, 255, 255, 0.14)',
  text: '#f2f5f8',
  muted: '#aab4c0',
  accent: '#22d3ee',
  gold: '#f2c94c',
};

/** Best lap is kept between visits (this browser only). */
export const BEST_KEY = 'aurora-circuit.best-lap';

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
