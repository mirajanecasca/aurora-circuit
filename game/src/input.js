// Keyboard and mouse input. Keys are a live set the world reads each step;
// clicks are reported once, with their canvas coordinates, for buttons.

export const keys = new Set();

/** Which keys count as driving keys, so the page never scrolls on them. */
const GAME_KEYS = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ',
  'w', 'a', 's', 'd', 'W', 'A', 'S', 'D',
]);

export function isDown(...names) {
  return names.some((n) => keys.has(n));
}

/** Throttle: 1 forward, -1 reverse/brake, 0 coasting. */
export function throttleInput() {
  if (isDown('ArrowUp', 'w', 'W')) return 1;
  if (isDown('ArrowDown', 's', 'S')) return -1;
  return 0;
}

/** Steering: -1 left, 1 right. */
export function steerInput() {
  let steer = 0;
  if (isDown('ArrowLeft', 'a', 'A')) steer -= 1;
  if (isDown('ArrowRight', 'd', 'D')) steer += 1;
  return steer;
}

let clickQueue = [];

/** The pointer's current position in canvas pixels (-1 when off the canvas). */
export const mouse = { x: -1, y: -1 };

/** True when the pointer is over the given button rect. */
export function isMouseOver(b) {
  return mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h;
}

/** The clicks since the last read, each {x, y} in canvas pixels. */
export function takeClicks() {
  const out = clickQueue;
  clickQueue = [];
  return out;
}

export function installInput(canvas, onFirstGesture) {
  let gestured = false;
  const gesture = () => {
    if (!gestured) { gestured = true; onFirstGesture(); }
  };
  window.addEventListener('keydown', (ev) => {
    if (GAME_KEYS.has(ev.key)) ev.preventDefault();
    if (!ev.repeat) keys.add(ev.key);
    gesture();
  });
  window.addEventListener('keyup', (ev) => { keys.delete(ev.key); });
  window.addEventListener('blur', () => { keys.clear(); });
  canvas.addEventListener('pointermove', (ev) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = (ev.clientX - rect.left) * (canvas.width / rect.width);
    mouse.y = (ev.clientY - rect.top) * (canvas.height / rect.height);
  });
  canvas.addEventListener('pointerleave', () => { mouse.x = -1; mouse.y = -1; });
  canvas.addEventListener('pointerdown', (ev) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    clickQueue.push({
      x: (ev.clientX - rect.left) * scaleX,
      y: (ev.clientY - rect.top) * scaleY,
    });
    gesture();
  });
}
