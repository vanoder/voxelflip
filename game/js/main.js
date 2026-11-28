// Boot and the one loop. Reads a seed from ?seed= (decimal, hex or any short word) and a scene from
// ?shot=, creates the game, then runs a fixed 1/60 s simulation with rendering every frame. UI clicks
// become state changes here; the run's own keys are handled by game.js.
//
// The loop is clamped twice: a frame never advances more than MAX_FRAME seconds, and a single frame
// never runs more than MAX_STEPS simulation steps. Together they keep a background tab, a debugger
// pause or a cold first frame from fast-forwarding the robot through a wall.
import { STEP, VIEW } from './config.js';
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
import { createRenderer } from './render.js';
import { screenAction } from './screens.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.1;
const MAX_STEPS = 6;
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');

/** Resolve ?seed= first, then the stored seed, then a fresh roll. Words are hashed, not rejected. */
function resolveSeed() {
  const raw = params.get('seed');
  if (raw) {
    const numeric = Number.parseInt(raw, 10);
    if (Number.isInteger(numeric) && String(numeric) === raw.trim()) return numeric >>> 0;
    const hex = /^0x/i.test(raw) ? Number.parseInt(raw, 16) : Number.NaN;
    if (Number.isInteger(hex)) return hex >>> 0;
    return seedFromText(raw.slice(0, 64));
  }
  try {
    const stored = window.localStorage.getItem('voxelflip-seed');
    if (stored) {
      const value = Number.parseInt(stored, 10);
      if (Number.isInteger(value)) return value >>> 0;
    }
  } catch {
    // Private mode or a blocked storage partition: fall through to a random seed.
  }
  return randomSeed();
}

function rememberSeed(seed) {
  try {
    window.localStorage.setItem('voxelflip-seed', String(seed));
  } catch {
    // Storing is a convenience, never a requirement.
  }
}

const seed = resolveSeed();
const canvas = document.getElementById('game');
const game = createGame(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();
const input = createInput(canvas);

game.sound = (name) => audio.play(name);
rememberSeed(seed);

document.title = 'VOXELFLIP — mine the floor, flip the sky';

function setHum() {
  if (!audio.isUnlocked()) return;
  if (audio.isMuted()) return;
  const level = game.mode === MODE_PLAY ? 0.024 : game.mode === MODE_PAUSED ? 0.008 : 0.014;
  audio.setHum(level);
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

function handleUi() {
  for (const click of input.takeUiClicks()) {
    if (click.button !== 0) continue;
    const action = screenAction(game, click.x, click.y);
    if (!action) continue;
    if (action === 'start') {
      audio.unlock();
      startRun(game);
      setHum();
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
      else if (game.mode === MODE_TITLE) {
        audio.unlock();
        startRun(game);
      }
      setHum();
    } else if (action === 'mute') {
      toggleMute();
    }
  }
}

function handleModeKeys(frame) {
  if (frame.mutePressed) toggleMute();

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
    if (frame.restartPressed) {
      restartRun(game);
      rememberSeed(game.seed);
    }
    if (frame.newWorldPressed) restartRun(game);
  }
  setHum();
}

/** Stage a screenshot scene, paint it twice, and only then raise the probe's flag. */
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
    if (document.hidden) {
      input.clearHeld();
      if (game.mode === MODE_PLAY) game.mode = MODE_PAUSED;
    }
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
      edges = withoutEdges(frameInput);
      accumulator -= STEP;
      steps += 1;
    }
    if (steps === MAX_STEPS) accumulator = 0;

    renderer.draw(game, input.mouse());
  }

  requestAnimationFrame(frame);
}

if (shotName) runStagedScene(shotName);
else {
  // The title screen is the first thing anyone sees, and it earns its music on the first gesture.
  setHum();
  runGame();
}

// Exposed for debugging and for the screenshot runner.
window.__voxelflip = { game, renderer, VIEW, seed };
