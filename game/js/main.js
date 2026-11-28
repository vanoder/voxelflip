// Boot and the single loop. Reads ?seed= (decimal, hex or any short word) and ?shot= (a staged
// scene), builds the game, then runs a fixed 1/60 s simulation while painting every frame. Screen
// clicks become state changes here; the run's own keys are handled by game.js.
//
// The loop is clamped twice -- a frame never advances more than MAX_FRAME seconds and never runs
// more than MAX_STEPS steps -- so a backgrounded tab or a debugger pause cannot fast-forward the
// robot through a wall when control returns.
import { SEED_KEY, STEP, VIEW } from './config.js';
import { createAudio } from './audio.js';
import {
  MODE_LOST,
  MODE_PAUSED,
  MODE_PLAY,
  MODE_TITLE,
  MODE_WON,
  createGame,
  newWorld,
  randomSeed,
  restartRun,
  startRun,
  updateGame,
} from './game.js';
import { createInput, withoutEdges } from './input.js';
import { seedFromText } from './noise.js';
import { createParallax, createRenderer, updateParallax } from './render.js';
import { updateQuests } from './quests.js';
import { screenAction } from './screens.js';
import { stageShot } from './shots.js';
import { craftingAction } from './crafting.js';

const MAX_FRAME = 0.1;
const MAX_STEPS = 6;
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');

/** ?seed= wins, then the stored seed, then a fresh roll. Words are hashed, not rejected. */
function resolveSeed() {
  const raw = params.get('seed');
  if (raw) {
    const decimal = Number.parseInt(raw, 10);
    if (Number.isInteger(decimal) && String(decimal) === raw.trim()) return decimal >>> 0;
    if (/^0x/i.test(raw)) {
      const hex = Number.parseInt(raw, 16);
      if (Number.isInteger(hex)) return hex >>> 0;
    }
    return seedFromText(raw.slice(0, 64));
  }
  try {
    const stored = window.localStorage.getItem(SEED_KEY);
    if (stored) {
      const value = Number.parseInt(stored, 10);
      if (Number.isInteger(value)) return value >>> 0;
    }
  } catch {
    // Private mode or a blocked partition: a random seed is perfectly fine.
  }
  return randomSeed();
}

function rememberSeed(seed) {
  try {
    window.localStorage.setItem(SEED_KEY, String(seed));
  } catch {
    // Storing is a convenience, never a requirement.
  }
}

const seed = resolveSeed();
const canvas = document.getElementById('game');
const game = createGame(seed);
const renderer = createRenderer(canvas);
// The background's own clock, ticked by the loop below rather than by the simulation, so the hills
// keep drifting on the title screen and while paused.
game.parallax = createParallax();
const audio = createAudio();
const input = createInput(canvas);

game.sound = (name) => audio.play(name);
rememberSeed(seed);
document.title = 'VOXELFLIP — mine the floor, flip the sky';

function setHum() {
  if (!audio.isUnlocked() || audio.isMuted()) return;
  const level = game.mode === MODE_PLAY ? 0.024 : game.mode === MODE_PAUSED ? 0.008 : 0.014;
  audio.setHum(level);
}

function toggleFxOverlay() {
  game.fxOverlay = game.fxOverlay === false;
  game.sound('click');
}

function toggleMute() {
  game.muted = !game.muted;
  audio.setMuted(game.muted);
  if (!game.muted) {
    audio.unlock();
    setHum();
  }
  game.sound('click');
}

function newWorldAction() {
  const next = randomSeed();
  newWorld(game, next);
  if (game.mode !== MODE_TITLE) game.mode = MODE_TITLE;
  game.message = { text: '', sub: '', life: 0 };
  rememberSeed(next);
}

function beginRun() {
  audio.unlock();
  startRun(game);
  setHum();
}

function handleUi() {
  for (const click of input.takeUiClicks()) {
    if (click.button !== 0) continue;
    // The bench takes clicks before any screen does: it only exists inside a run, and closing it by
    // accident while reaching for a button would be worse than swallowing the click.
    if (game.mode === MODE_PLAY && game.crafting?.open) {
      if (craftingAction(game, click.x, click.y)) continue;
    }
    const action = screenAction(game, click.x, click.y);
    if (!action) continue;
    if (action === 'start') {
      beginRun();
    } else if (action === 'newWorld') {
      audio.unlock();
      newWorldAction();
    } else if (action === 'restart') {
      audio.unlock();
      restartRun(game);
      rememberSeed(game.seed);
      setHum();
    } else if (action === 'resume') {
      if (game.mode === MODE_PAUSED) game.mode = MODE_PLAY;
      else if (game.mode === MODE_TITLE) beginRun();
      else setHum();
    } else if (action === 'mute') {
      toggleMute();
    }
  }
}

function handleModeKeys(frame) {
  if (frame.mutePressed) toggleMute();
  if (frame.vignettePressed) toggleFxOverlay();

  if (game.mode === MODE_PAUSED) {
    if (frame.pausePressed) game.mode = MODE_PLAY;
    if (frame.restartPressed || frame.newWorldPressed) {
      restartRun(game);
      rememberSeed(game.seed);
    }
  } else if (game.mode === MODE_TITLE) {
    if (frame.restartPressed) {
      restartRun(game);
      rememberSeed(game.seed);
    }
    if (frame.newWorldPressed) newWorldAction();
  } else if (game.mode === MODE_WON || game.mode === MODE_LOST) {
    if (frame.restartPressed || frame.newWorldPressed) {
      restartRun(game);
      rememberSeed(game.seed);
    }
  }
  setHum();
}

/** Stage a scene, paint it twice, then raise the probe's flag so a capture cannot catch a blank. */
function runStagedScene(name) {
  const mouse = stageShot(name, game);
  let painted = 0;
  function paint() {
    renderer.draw(game, mouse);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let accumulator = 0;
  let last = performance.now();

  function unlockAudio() {
    audio.unlock();
    setHum();
  }
  window.addEventListener('pointerdown', unlockAudio, { once: true });
  window.addEventListener('keydown', unlockAudio, { once: true });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    input.clearHeld();
    if (game.mode === MODE_PLAY) game.mode = MODE_PAUSED;
  });

  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    accumulator += elapsed;

    handleUi();
    const frameInput = input.takeFrame();
    handleModeKeys(frameInput);

    let edges = frameInput;
    let steps = 0;
    while (accumulator >= STEP && steps < MAX_STEPS) {
      updateGame(game, STEP, edges);
      // The quest chain only reads the run, so it advances beside the simulation and never
      // inside it: a completed quest pays out on the same step the goal was reached.
      updateQuests(game, STEP);
      edges = withoutEdges(frameInput);
      accumulator -= STEP;
      steps += 1;
    }
    if (steps === MAX_STEPS) accumulator = 0;

    updateParallax(game.parallax, elapsed);
    renderer.draw(game, input.mouse());
  }

  requestAnimationFrame(frame);
}

if (shotName) runStagedScene(shotName);
else {
  setHum();
  runGame();
}

// Exposed for debugging and for the screenshot runner.
window.__voxelflip = { game, renderer, VIEW, seed };
