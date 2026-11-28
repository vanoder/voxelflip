// Keyboard and pointer state for VOXELFLIP, with canvas coordinates mapped through the letterboxed
// CSS box. Edges (jump, flip, place, restart) are held for exactly one frame so a fast machine cannot
// double-trigger a flip; held state is read every simulation step.
import { VIEW } from './config.js';

const MOVE_LEFT = new Set(['ArrowLeft', 'KeyA']);
const MOVE_RIGHT = new Set(['ArrowRight', 'KeyD']);
const JUMP = new Set(['Space', 'KeyW', 'ArrowUp']);
const SLOTS = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Digit5: 4, Digit6: 5 };

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  const uiClicks = [];
  let mouse = { x: VIEW.width / 2, y: VIEW.height / 2 };
  let mineHeld = false;
  let placeQueued = 0;
  let wheel = 0;

  function toCanvas(event) {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / VIEW.width, rect.height / VIEW.height);
    const offsetX = rect.left + (rect.width - VIEW.width * scale) / 2;
    const offsetY = rect.top + (rect.height - VIEW.height * scale) / 2;
    return {
      x: (event.clientX - offsetX) / scale,
      y: (event.clientY - offsetY) / scale,
    };
  }

  function onKeyDown(event) {
    if (event.target instanceof HTMLInputElement) return;
    if (
      MOVE_LEFT.has(event.code) ||
      MOVE_RIGHT.has(event.code) ||
      JUMP.has(event.code) ||
      event.code === 'ArrowDown'
    ) {
      event.preventDefault();
    }
    if (!event.repeat) pressed.add(event.code);
    keys.add(event.code);
  }

  function onKeyUp(event) {
    keys.delete(event.code);
  }

  function onPointerDown(event) {
    mouse = toCanvas(event);
    uiClicks.push({ x: mouse.x, y: mouse.y, button: event.button });
    if (event.button === 0) mineHeld = true;
    if (event.button === 2) placeQueued += 1;
  }

  function onPointerUp(event) {
    if (event.button === 0) mineHeld = false;
  }

  function onPointerMove(event) {
    mouse = toCanvas(event);
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointermove', onPointerMove);
  window.addEventListener('blur', () => {
    keys.clear();
    mineHeld = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      wheel += event.deltaY > 0 ? 1 : -1;
    },
    { passive: false },
  );

  function takeFrame() {
    const left = [...MOVE_LEFT].some((code) => keys.has(code));
    const right = [...MOVE_RIGHT].some((code) => keys.has(code));
    let slot = -1;
    for (const [code, index] of Object.entries(SLOTS)) {
      if (pressed.has(code)) slot = index;
    }
    const frame = {
      left,
      right,
      move: (right ? 1 : 0) - (left ? 1 : 0),
      jumpHeld: [...JUMP].some((code) => keys.has(code)),
      jumpPressed: [...JUMP].some((code) => pressed.has(code)),
      flipPressed: pressed.has('KeyF'),
      restartPressed: pressed.has('KeyR'),
      pausePressed: pressed.has('Escape') || pressed.has('KeyP'),
      newWorldPressed: pressed.has('KeyN'),
      mutePressed: pressed.has('KeyM'),
      slot,
      wheel,
      mineHeld,
      placePressed: placeQueued > 0,
      mouse: { ...mouse },
    };
    pressed.clear();
    wheel = 0;
    placeQueued = 0;
    return frame;
  }

  function takeUiClicks() {
    return uiClicks.splice(0, uiClicks.length);
  }

  return { takeFrame, takeUiClicks, mouse: () => mouse };
}

/** A frame's edges, cleared, for fixed steps after the first one. */
export function withoutEdges(frame) {
  return {
    ...frame,
    jumpPressed: false,
    flipPressed: false,
    restartPressed: false,
    pausePressed: false,
    newWorldPressed: false,
    mutePressed: false,
    slot: -1,
    wheel: 0,
    placePressed: false,
  };
}
