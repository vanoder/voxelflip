// Keyboard and pointer state. Held keys are read every simulation step; pressed keys are edges that
// live for exactly one step, so a fast machine cannot trigger two flips from one tap. Pointer
// positions are mapped through the letterboxed CSS box back into the canvas's 1280x720 space.
import { VIEW } from './config.js';

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const JUMP = new Set(['Space', 'KeyW', 'ArrowUp']);
const SLOT_KEYS = {
  Digit1: 0,
  Digit2: 1,
  Digit3: 2,
  Digit4: 3,
  Digit5: 4,
  Digit6: 5,
  Digit7: 6,
  Digit8: 7,
};
const OWNED_KEYS = ['ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'Space'];

export function createInput(canvas) {
  const held = new Set();
  const edges = new Set();
  const uiClicks = [];
  let mouse = { x: VIEW.width / 2, y: VIEW.height / 2 };
  let mineHeld = false;
  let placeQueue = 0;
  let wheelSteps = 0;
  let wheelRemainder = 0;
  let pointerId = null;

  /** Client coordinates -> canvas coordinates, undoing the CSS object-fit box. */
  function toCanvas(event) {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / VIEW.width, rect.height / VIEW.height) || 1;
    const offsetX = rect.left + (rect.width - VIEW.width * scale) / 2;
    const offsetY = rect.top + (rect.height - VIEW.height * scale) / 2;
    return { x: (event.clientX - offsetX) / scale, y: (event.clientY - offsetY) / scale };
  }

  function onKeyDown(event) {
    const target = event.target;
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
    if (OWNED_KEYS.includes(event.code)) event.preventDefault();
    if (!event.repeat) edges.add(event.code);
    held.add(event.code);
  }

  function onKeyUp(event) {
    held.delete(event.code);
  }

  function onPointerDown(event) {
    if (pointerId === null) pointerId = event.pointerId;
    if (event.pointerId === pointerId && canvas.setPointerCapture) {
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch {
        // Synthetic pointers in headless probes have no capture target; that is fine.
      }
    }
    mouse = toCanvas(event);
    uiClicks.push({ x: mouse.x, y: mouse.y, button: event.button });
    if (event.button === 0) mineHeld = true;
    if (event.button === 2) placeQueue += 1;
  }

  function onPointerUp(event) {
    if (event.button === 0) mineHeld = false;
    if (event.pointerId !== pointerId) return;
    pointerId = null;
    if (canvas.releasePointerCapture) {
      try {
        canvas.releasePointerCapture(event.pointerId);
      } catch {
        // Already gone.
      }
    }
  }

  function clearHeld() {
    held.clear();
    mineHeld = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', clearHeld);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('pointermove', (event) => {
    mouse = toCanvas(event);
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaMode === 2 ? event.deltaY * 120 : event.deltaY;
      wheelRemainder += delta;
      // One hotbar step per 40 px, so a single wheel click is one step and a trackpad flick is not
      // three. The remainder carries over to the next event.
      while (Math.abs(wheelRemainder) >= 40) {
        wheelSteps += wheelRemainder > 0 ? 1 : -1;
        wheelRemainder -= Math.sign(wheelRemainder) * 40;
      }
    },
    { passive: false },
  );

  const anyHeld = (set) => [...set].some((code) => held.has(code));
  const anyEdge = (set) => [...set].some((code) => edges.has(code));

  function takeFrame() {
    let slot = -1;
    for (const [code, index] of Object.entries(SLOT_KEYS)) {
      if (edges.has(code)) slot = index;
    }
    const frame = {
      left: anyHeld(LEFT),
      right: anyHeld(RIGHT),
      move: (anyHeld(RIGHT) ? 1 : 0) - (anyHeld(LEFT) ? 1 : 0),
      jumpHeld: anyHeld(JUMP),
      jumpPressed: anyEdge(JUMP),
      flipPressed: edges.has('KeyF'),
      craftPressed: edges.has('KeyC'),
      restartPressed: edges.has('KeyR'),
      pausePressed: edges.has('Escape') || edges.has('KeyP'),
      newWorldPressed: edges.has('KeyN'),
      mutePressed: edges.has('KeyM'),
      vignettePressed: edges.has('KeyV'),
      slot,
      wheel: wheelSteps,
      mineHeld,
      placePressed: placeQueue > 0,
      mouse: { x: mouse.x, y: mouse.y },
    };
    edges.clear();
    wheelSteps = 0;
    placeQueue = 0;
    return frame;
  }

  function takeUiClicks() {
    return uiClicks.splice(0, uiClicks.length);
  }

  return { takeFrame, takeUiClicks, mouse: () => mouse, clearHeld };
}

/** A copy of a frame with every one-shot edge spent, for the 2nd..nth fixed step of a render. */
export function withoutEdges(frame) {
  return {
    ...frame,
    jumpPressed: false,
    flipPressed: false,
    craftPressed: false,
    restartPressed: false,
    pausePressed: false,
    newWorldPressed: false,
    mutePressed: false,
    vignettePressed: false,
    slot: -1,
    wheel: 0,
    placePressed: false,
  };
}
