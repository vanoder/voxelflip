// Boot and the single loop: input, fixed 60 Hz steps, the renderer, the HUD and the overlay
// screens. ?seed=N fixes the world; ?shot=start|build|flip|win stages a screenshot scene and sets
// window.__shotReady.
import { PLAYER, STEP, STORAGE_KEY, VIEW } from './config.js';
import { createGame, MODE_LOST, MODE_PAUSED, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';
import { createRenderer } from './render.js';
import { createHud } from './hud.js';
import { createScreens } from './screens.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 1 + Math.floor(Math.random() * 999999);

const canvas = document.getElementById('game');
const game = createGame(seed);
const renderer = createRenderer(canvas);
const hud = createHud();
const screens = createScreens();

const boot = { ready: false, frames: 0, errors: [], mode: 'title', game };
window.__voxelflip = boot;
window.addEventListener('error', (event) => boot.errors.push(String(event.message || event.error)));
window.addEventListener('unhandledrejection', (event) => boot.errors.push(String(event.reason)));

function readBest() {
  try { return Number.parseInt(window.localStorage.getItem(STORAGE_KEY) ?? '0', 10) || 0; } catch { return 0; }
}
function writeBest(value) {
  try { window.localStorage.setItem(STORAGE_KEY, String(value)); } catch { /* storage off */ }
}

const view = { vignette: true, minimap: true };

function drawFrame(mouse, best) {
  renderer.draw(game, mouse, best, { vignette: view.vignette, noAim: game.run.mode !== MODE_PLAY });
  const mode = game.run.mode;
  if (mode === MODE_PLAY || mode === MODE_PAUSED) {
    hud.draw(g2(), game);
    if (view.minimap && mode === MODE_PLAY) game.minimap.draw(g2(), game.world, game.player, hud.FONT, VIEW);
  }
  game.toasts.draw(g2(), VIEW.width, hud.FONT);
  if (mode === MODE_TITLE) screens.drawTitle(g2(), game, best, game.env.time);
  else if (mode === MODE_PAUSED) screens.drawPause(g2(), game);
  else if (mode === MODE_WON) screens.drawWin(g2(), game, best, game.env.time);
  else if (mode === MODE_LOST) screens.drawLose(g2(), game, game.run.deathReason || 'Run over', best, game.env.time);
  if (game.craftOpen && mode === MODE_PLAY) screens.drawCraft(g2(), game, game.env.time);
  boot.frames += 1;
  boot.mode = mode;
  boot.ready = true;
}

let ctx2d = null;
function g2() {
  if (!ctx2d) ctx2d = canvas.getContext('2d');
  return ctx2d;
}

/** The ?shot= scene: settle the staged state, paint two frames and flag readiness. */
function runShot(name) {
  const best = stageShot(name, game);
  const mouse = { x: VIEW.width / 2 + 60, y: VIEW.height / 2 - 20 };
  let painted = 0;
  function paint() {
    drawFrame(mouse, best);
    painted += 1;
    if (painted < 3) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function createInput() {
  const held = new Set();
  const mouse = { x: VIEW.width / 2, y: VIEW.height / 2, left: false, right: false };
  const pending = { flip: false, confirm: false, pause: false, restart: false, slot: -1, craft: -1 };
  let pauseEdge = false;
  let craftToggle = false;

  function pointerPos(event) {
    const box = canvas.getBoundingClientRect();
    mouse.x = ((event.clientX - box.left) / box.width) * VIEW.width;
    mouse.y = ((event.clientY - box.top) / box.height) * VIEW.height;
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) { held.add(event.code); return; }
    held.add(event.code);
    game.audio.resume();
    if (['Space', 'Enter'].includes(event.code)) { pending.confirm = true; event.preventDefault(); }
    if (['Escape', 'KeyP'].includes(event.code)) { pending.pause = true; pauseEdge = true; }
    if (event.code === 'KeyF') pending.flip = true;
    if (event.code === 'KeyR') pending.restart = true;
    if (event.code === 'KeyC') craftToggle = true;
    if (event.code === 'KeyM') view.minimap = !view.minimap;
    if (event.code === 'KeyV') view.vignette = !view.vignette;
    if (/^Digit[1-8]$/.test(event.code)) pending.slot = Number(event.code.slice(5)) - 1;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.code)) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => { held.clear(); mouse.left = false; mouse.right = false; });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('pointermove', pointerPos);
  canvas.addEventListener('pointerdown', (event) => {
    pointerPos(event);
    game.audio.resume();
    if (event.button === 0) { mouse.left = true; pending.confirm = true; }
    if (event.button === 2) mouse.right = true;
    canvas.setPointerCapture?.(event.pointerId);
  });
  window.addEventListener('pointerup', (event) => {
    if (event.button === 0) mouse.left = false;
    if (event.button === 2) mouse.right = false;
  });
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    const dir = event.deltaY > 0 ? 1 : -1;
    pending.slot = (game.run.slot + dir + 8) % 8;
  }, { passive: false });

  return {
    mouse, held, pending,
    takeFlip() { const v = pending.flip; pending.flip = false; return v; },
    takeConfirm() { const v = pending.confirm; pending.confirm = false; return v; },
    takePause() { const v = pauseEdge; pauseEdge = false; return v; },
    takeRestart() { const v = pending.restart; pending.restart = false; return v; },
    takeSlot() { const v = pending.slot; pending.slot = -1; return v; },
    takeCraftToggle() { const v = craftToggle; craftToggle = false; return v; },
    move() {
      const l = held.has('KeyA') || held.has('ArrowLeft');
      const r = held.has('KeyD') || held.has('ArrowRight');
      return (r ? 1 : 0) - (l ? 1 : 0);
    },
    jump() { return held.has('Space'); },
    up() { return held.has('KeyW') || held.has('ArrowUp'); },
    down() { return held.has('KeyS') || held.has('ArrowDown'); },
  };
}

function runGame() {
  const input = createInput();
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let lastStepMode = game.run.mode;

  function handleModeKeys() {
    const run = game.run;
    if (input.takeRestart()) {
      game.audio.resume();
      game.reset(1 + Math.floor(Math.random() * 999999));
      run.mode = MODE_PLAY;
      game.craftOpen = false;
      lastStepMode = MODE_PLAY;
      game.setMessage('A fresh world — dig deep', 3);
      game.audio.play('flip');
      return;
    }
    if (input.takePause()) {
      if (run.mode === MODE_PLAY) { run.mode = MODE_PAUSED; game.craftOpen = false; }
      else if (run.mode === MODE_PAUSED) run.mode = MODE_PLAY;
    }
    if (input.takeCraftToggle() && run.mode === MODE_PLAY) {
      game.craftOpen = !game.craftOpen;
      if (game.craftOpen) { game.audio.resume(); game.audio.play('craft'); }
    }
    if (game.craftOpen) {
      const slot = input.takeSlot();
      if (slot >= 0 && slot < 3) {
        game.craftNow(slot);
        if (!game.canCraftRecipe(slot)) game.craftOpen = false;
      }
    }
    if (input.takeConfirm()) {
      game.audio.resume();
      if (run.mode === MODE_TITLE) {
        game.reset(seed);
        run.mode = MODE_PLAY;
        input.takeFlip();
        lastStepMode = MODE_PLAY;
        game.setMessage('Mine 12 glow gems to wake the portal', 4.5);
        game.audio.play('quest');
      } else if (run.mode === MODE_WON || run.mode === MODE_LOST) {
        const nextSeed = 1 + Math.floor(Math.random() * 999999);
        if (run.mode === MODE_WON && (best === 0 || run.time < best)) { best = Math.floor(run.time); writeBest(best); }
        game.reset(nextSeed);
        run.mode = MODE_PLAY;
        game.craftOpen = false;
        lastStepMode = MODE_PLAY;
        game.audio.play('quest');
      }
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    if (!shot) handleModeKeys();
    while (accumulator >= STEP) {
      const slot = input.takeSlot();
      const flip = input.takeFlip();
      const controls = {
        move: input.move(), jump: input.jump(), up: input.up(), down: input.down(),
        flip, slot, mine: input.mouse.left, place: input.mouse.right, mouse: input.mouse,
      };
      // placing should fire once per press, mining repeats while held
      if (input.mouse.right) game.run.placeCooldown = Math.max(game.run.placeCooldown, 0);
      const before = game.run.mode;
      game.step(STEP, controls);
      if (before === MODE_PLAY && game.run.mode !== MODE_PLAY) {
        if (game.run.mode === MODE_WON && (best === 0 || game.run.time < best)) { best = Math.floor(game.run.time); writeBest(best); }
      }
      accumulator -= STEP;
    }
    // right click place should be edge-triggered; keep place for one step at a time
    input.mouse.placePulse = false;
    drawFrame(input.mouse, best);
    lastStepMode = game.run.mode;
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.run.mode === MODE_PLAY) game.run.mode = MODE_PAUSED;
  });
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
