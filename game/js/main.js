// Boot and the one loop. Reads a seed from ?seed= and a scene from ?shot=, creates the game, then
// runs a fixed 1/60 s simulation with rendering every frame. UI clicks become state changes here;
// the run's own keys are handled by game.js.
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
import { createRenderer } from './render.js';
import { screenAction } from './screens.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : randomSeed();

const canvas = document.getElementById('game');
const game = createGame(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();
const input = createInput(canvas);

game.sound = (name) => audio.play(name);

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
  if (game.mode === MODE_TITLE) {
    newWorld(game, randomSeed());
    game.mode = MODE_TITLE;
    game.message = { text: '', sub: '', life: 0 };
  } else {
    restartRun(game);
  }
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
    if (frame.restartPressed || frame.newWorldPressed) restartRun(game);
  } else if (game.mode === MODE_TITLE) {
    if (frame.restartPressed) restartRun(game);
    if (frame.newWorldPressed) newWorldAction();
  } else if (game.mode === MODE_WON || game.mode === MODE_LOST) {
    if (frame.restartPressed) restartRun(game);
    if (frame.newWorldPressed) restartRun(game);
  }
  setHum();
}

function runStagedScene(name) {
  const mouse = stageShot(name, game);
  let painted = 0;
  function paint() {
    renderer.draw(game, mouse);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else if (painted >= 2) window.__shotReady = true;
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
    if (document.hidden && game.mode === MODE_PLAY) game.mode = MODE_PAUSED;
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
    while (accumulator >= STEP) {
      updateGame(game, STEP, edges);
      edges = withoutEdges(frameInput);
      accumulator -= STEP;
    }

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
window.__voxelflip = { game, renderer, VIEW };
