// The rules of a run: the generated world, the robot miner, mining and placing, the gravity flip
// and its energy, the gem goal and the portal, hazards, quests and the win/lose transitions.
import {
  AIR, BEDROCK, BLOCKS, COAL, DIRT, GEM, GEM_LANTERN, GOAL_GEMS, GRASS, ICE, LAVA, LADDER, LEAF,
  PLAYER, PORTAL, SNOW, STONE, TILE, TORCH, VIEW, VOID_SPIKE, WOOD, WORLD,
} from './config.js';
import { createWorld } from './world.js';
import { createPlayer } from './player.js';
import { createEntities } from './entities.js';
import { createWeather } from './weather.js';
import { createLighting } from './lighting.js';
import { createParticles } from './particles.js';
import { createQuests } from './quests.js';
import { createToasts } from './toasts.js';
import { createAudio } from './audio.js';
import { createMinimap } from './minimap.js';
import { craft as craftRecipe, canCraft } from './crafting.js';

export const MODE_TITLE = 'title';
export const MODE_PLAY = 'play';
export const MODE_PAUSED = 'paused';
export const MODE_WON = 'won';
export const MODE_LOST = 'lost';

const DIG_COOLDOWN = 0.13;
const PLACE_COOLDOWN = 0.14;
const FLIP_COOLDOWN = 0.45;

export function createGame(seed) {
  const audio = createAudio();
  const particles = createParticles();
  const toasts = createToasts();
  const weather = createWeather();
  const lighting = createLighting();
  const quests = createQuests();
  const minimap = createMinimap();
  const camera = { x: 0, y: 0, shake: 0 };
  const env = { time: 0, worldTime: 0.18, daySpeed: 1 / 240 };
  const run = {
    mode: MODE_TITLE, time: 0, energy: PLAYER.maxEnergy, gemsMined: 0, flips: 0,
    maxDepth: 0, slot: 0, dug: 0, placed: 0, portalOpen: false, won: false,
    deathReason: '', deathTip: '', message: '', messageTime: 0, shake: 0,
    inv: {}, cooldown: 0, placeCooldown: 0, flipCooldown: 0, nextWorld: seed,
    hintShown: false, visitedCave: false, visitedDeep: false, visitedIsland: false,
  };

  const game = { run, env, camera, audio, particles, toasts, weather, lighting, quests, minimap, flipFx: 0, craftOpen: false };

  function freshInventory() {
    return { [DIRT]: 14, [STONE]: 8, [WOOD]: 2, [ICE]: 0, [GEM]: 0, [COAL]: 0, [LADDER]: 0, [TORCH]: 2, [GEM_LANTERN]: 0, [SNOW]: 0 };
  }

  function reset(nextSeed) {
    const s = nextSeed === undefined ? game.run.nextWorld : nextSeed;
    game.world = createWorld(s);
    game.player = createPlayer(game.world);
    game.entities = createEntities(game.world, s);
    minimap.bind(game.world);
    game.player.spawn(Math.floor(game.world.width * 0.45));
    Object.assign(run, {
      time: 0, energy: PLAYER.maxEnergy, gemsMined: 0, flips: 0, maxDepth: 0, slot: 0,
      dug: 0, placed: 0, portalOpen: false, won: false, deathReason: '', deathTip: '',
      message: 'Mine 12 glow gems to wake the portal', messageTime: 4.5,
      inv: freshInventory(), cooldown: 0, placeCooldown: 0, flipCooldown: 0,
      visitedCave: false, visitedDeep: false, visitedIsland: false,
    });
    game.flipFx = 0;
    game.craftOpen = false;
    particles.clear();
    toasts.clear();
    weather.reset();
    quests.reset();
    game.seed = s;
    camera.shake = 0;
    follow(1);
    minimap.revealAround(game.world, Math.floor(game.player.body.x), Math.floor(game.player.body.y), 12);
  }

  function follow(rate) {
    const b = game.player.body;
    const tx = (b.x + 0.36) * TILE - VIEW.width / 2;
    const ty = (b.y + 0.8) * TILE - VIEW.height / 2;
    camera.x += (tx - camera.x) * rate;
    camera.y += (ty - camera.y) * rate;
    // keep a little air above the surface in view
    camera.x = Math.max(0, Math.min(game.world.width * TILE - VIEW.width, camera.x));
    camera.y = Math.max(-40, Math.min(game.world.height * TILE - VIEW.height, camera.y));
  }

  function cellAt(px, py) {
    return { x: Math.floor((px + camera.x) / TILE), y: Math.floor((py + camera.y) / TILE) };
  }

  function toast(title, detail, color) { toasts.push(title, detail, color); }

  function setMessage(text, seconds = 3) {
    run.message = text;
    run.messageTime = seconds;
  }

  function spawnParticles(x, y, color, count) {
    particles.burst((x + 0.5) * TILE, (y + 0.5) * TILE, color, count);
  }

  function screenParticles(x, y, color, count) {
    particles.burst(x, y, color, count, { gravity: 2, glow: true });
  }

  function addInventory(id, n = 1) {
    run.inv[id] = (run.inv[id] || 0) + n;
  }

  function digAt(cx, cy) {
    const b = game.player.body;
    if (cx < 0 || cy < 0 || cx >= game.world.width || cy >= game.world.height) return false;
    if (!game.player.reaches(cx, cy)) return false;
    const found = game.world.get(cx, cy);
    if (found === PORTAL) {
      setMessage(run.gemsMined >= GOAL_GEMS ? 'The portal is awake — step inside' : 'The portal sleeps. It needs all 12 gems');
      return false;
    }
    const id = game.world.dig(cx, cy);
    if (id === AIR) return false;
    run.dug += 1;
    run.cooldown = DIG_COOLDOWN;
    const color = BLOCKS[id].color || '#999999';
    spawnParticles(cx, cy, color, 7);
    audio.play('dig');
    camera.shake = Math.min(3, camera.shake + 0.6);

    if (id === GEM) {
      run.gemsMined += 1;
      addInventory(GEM, 1);
      run.energy = Math.min(PLAYER.maxEnergy, run.energy + 26);
      audio.play('gem');
      screenParticles((cx + 0.5) * TILE - camera.x, (cy + 0.5) * TILE - camera.y, '#7df3ff', 16);
      setMessage(`Glow gem ${run.gemsMined} / ${GOAL_GEMS}   ·   flip energy charged`, 2.6);
      if (run.gemsMined === GOAL_GEMS && !run.portalOpen) openPortal();
      else if (run.gemsMined === 1) toast('First Light', 'A gem charges the flip. Press F to fall upward.', '#7df3ff');
    } else {
      if (id === GRASS) addInventory(DIRT, 1);
      else if (id === LEAF) addInventory(WOOD, 1);
      else if (id === GLOW_ORE_ID(id)) { addInventory(STONE, 1); run.energy = Math.min(PLAYER.maxEnergy, run.energy + 3); }
      else if (id === BEDROCK) { /* never dug */ }
      else addInventory(id, 1);
      if (id === COAL) run.energy = Math.min(PLAYER.maxEnergy, run.energy + 4);
    }
    // a dug block can expose friends: mark explored
    minimap.revealAround(game.world, cx, cy, 3);
    return true;
  }

  function GLOW_ORE_ID(id) { return id === 16; }

  function placeAt(cx, cy) {
    if (run.placeCooldown > 0) return false;
    const id = [DIRT, STONE, WOOD, ICE, TORCH, LADDER, GEM_LANTERN, GEM][run.slot];
    if ((run.inv[id] || 0) <= 0) { setMessage('Out of that block — mine more', 1.4); return false; }
    if (!game.player.reaches(cx, cy) || game.player.overlaps(cx, cy)) return false;
    // blocks need a neighbour to hold them
    const near = game.world.solid(cx - 1, cy) || game.world.solid(cx + 1, cy) || game.world.solid(cx, cy - 1) || game.world.solid(cx, cy + 1);
    if (!near) { setMessage('Nothing to build against', 1.2); return false; }
    if (!game.world.place(cx, cy, id)) return false;
    run.inv[id] -= 1;
    run.placed += 1;
    run.placeCooldown = PLACE_COOLDOWN;
    spawnParticles(cx, cy, BLOCKS[id].color || '#999', 4);
    audio.play('place');
    return true;
  }

  function flip() {
    if (run.flipCooldown > 0) return false;
    if (run.energy < PLAYER.flipCost) {
      setMessage(`Need ${PLAYER.flipCost} energy to flip — mine a gem`, 2);
      audio.play('hurt');
      return false;
    }
    run.energy -= PLAYER.flipCost;
    run.flips += 1;
    game.player.body.gravitySign *= -1;
    game.flipFx = 1;
    run.flipCooldown = FLIP_COOLDOWN;
    camera.shake = 5;
    audio.play('flip');
    const b = game.player.body;
    for (let i = 0; i < 18; i += 1) {
      particles.spawn((b.x + 0.36) * TILE, (b.y + 0.8) * TILE, i % 2 ? '#7df3ff' : '#c07bff', 1, {
        spread: 8, gravity: -b.gravitySign * 4, life: 0.8, glow: true, size: 2 + Math.random() * 3,
      });
    }
    if (run.flips === 1) toast('Upside Down', 'You walk the ceiling now. The island waits above.', '#c07bff');
    setMessage(b.gravitySign < 0 ? 'Gravity flipped — the ceiling is floor' : 'Gravity settles — down is down again', 1.8);
    return true;
  }

  function openPortal() {
    run.portalOpen = true;
    audio.play('portal');
    toast('Portal Awakened', 'Climb the flip to the inverted island and step in.', '#d8b6ff');
    setMessage('THE PORTAL IS AWAKE — reach the inverted island', 5);
    const [px, py] = game.world.portalPos;
    screenParticles((px + 0.5) * TILE - camera.x, (py + 0.5) * TILE - camera.y, '#d8b6ff', 40);
  }

  function drainEnergy(amount) {
    run.energy = Math.max(0, run.energy - amount);
    if (amount >= 5) {
      audio.play('hurt');
      camera.shake = Math.max(camera.shake, 4);
    }
  }

  function die(reason, tip) {
    if (run.mode !== MODE_PLAY) return;
    run.mode = MODE_LOST;
    run.deathReason = reason;
    run.deathTip = tip;
    run.energy = 0;
    audio.play('lose');
    const b = game.player.body;
    spawnParticles(Math.floor(b.x), Math.floor(b.y), '#ff6a3c', 20);
  }

  function win() {
    if (run.mode !== MODE_PLAY) return;
    run.mode = MODE_WON;
    run.won = true;
    audio.play('win');
    setMessage('Through the portal', 9);
  }

  function craftNow(index) {
    if (craftRecipe(run.inv, index)) {
      audio.play('craft');
      const name = ['Torch', 'Ladder', 'Gem Lantern'][index];
      setMessage(`Crafted ${name}`, 1.6);
      return true;
    }
    audio.play('hurt');
    setMessage('Not enough materials', 1.4);
    return false;
  }

  function bodyCellsOverlap(id) {
    const b = game.player.body;
    const x0 = Math.floor(b.x + 0.12);
    const x1 = Math.floor(b.x + PLAYER.width - 0.12);
    const y0 = Math.floor(b.y + 0.12);
    const y1 = Math.floor(b.y + PLAYER.height - 0.12);
    for (let y = y0; y <= y1; y += 1)
      for (let x = x0; x <= x1; x += 1)
        if (game.world.get(x, y) === id) return true;
    return false;
  }

  function nearPortal() {
    const b = game.player.body;
    const [px, py] = game.world.portalPos;
    const dx = Math.abs(b.x + PLAYER.width / 2 - (px + 0.5));
    const dy = Math.abs(b.y + PLAYER.height / 2 - (py + 0.5));
    return dx < 1.4 && dy < 1.6;
  }

  /** One fixed step of play. */
  function step(dt, controls) {
    env.time += dt;
    env.worldTime = (env.worldTime + dt * env.daySpeed) % 1;
    game.flipFx = Math.max(0, game.flipFx - dt * 2);
    run.messageTime = Math.max(0, run.messageTime - dt);
    if (camera.shake > 0) camera.shake = Math.max(0, camera.shake - dt * 12);

    if (run.mode !== MODE_PLAY) {
      weather.update(dt, camera);
      particles.update(dt);
      lighting.update(dt);
      lighting.collect(game.world, camera, VIEW, game.player);
      if (run.mode === MODE_TITLE) {
        const maxX = Math.max(1, game.world.width * TILE - VIEW.width);
        camera.x = (camera.x + dt * 14) % maxX;
        const ty = (WORLD.surface - 2) * TILE - VIEW.height * 0.62;
        camera.y += (ty - camera.y) * Math.min(1, dt * 1.4);
      }
      return;
    }

    run.time += dt;
    run.cooldown = Math.max(0, run.cooldown - dt);
    run.placeCooldown = Math.max(0, run.placeCooldown - dt);
    run.flipCooldown = Math.max(0, run.flipCooldown - dt);

    if (controls.flip) flip();
    if (controls.slot >= 0 && controls.slot < 8) run.slot = controls.slot;

    const body = game.player.body;
    const hazards = game.player.update(dt, controls.move, controls.jump, body.gravitySign);

    // energy: the ground refills it, walking the ceiling drains it
    if (body.onGround) run.energy = Math.min(PLAYER.maxEnergy, run.energy + PLAYER.regen * dt);
    if (body.gravitySign < 0) run.energy = Math.max(0, run.energy - PLAYER.flipDrain * dt);
    if (body.gravitySign < 0 && run.energy <= 0) {
      body.gravitySign = 1;
      game.flipFx = 0.7;
      setMessage('Energy spent — you fall back down', 2.2);
      audio.play('hurt');
      camera.shake = 4;
    }

    // depth
    const col = Math.max(0, Math.min(game.world.width - 1, Math.floor(body.x + PLAYER.width / 2)));
    const surf = game.world.surface[col] ?? WORLD.surface;
    const depth = Math.max(0, Math.round(body.y - surf));
    if (depth > run.maxDepth) {
      run.maxDepth = depth;
      if (depth >= 20 && !run.visitedCave) {
        run.visitedCave = true;
        toast('Into the Caves', 'The icy band begins. Lanterns help here.', '#9fd8f0');
      }
      if (depth >= 55 && !run.visitedDeep) {
        run.visitedDeep = true;
        toast('Magma Layer', 'The magmacrab guards the deepest gems.', '#ff8a4a');
      }
    }
    if (body.y < 14 && !run.visitedIsland) {
      run.visitedIsland = true;
      toast('The Inverted Island', 'You reached the ceiling world.', '#d8b6ff');
    }

    // mining: mouse hold, W up, S down
    const cell = cellAt(controls.mouse.x, controls.mouse.y);
    if (run.cooldown <= 0) {
      if (controls.mine) digAt(cell.x, cell.y);
      else if (controls.up) digAt(Math.floor(body.x + PLAYER.width / 2), Math.floor(body.y) - 1);
      else if (controls.down) digAt(Math.floor(body.x + PLAYER.width / 2), Math.floor(body.y + PLAYER.height) );
    }
    if (controls.place) placeAt(cell.x, cell.y);

    // hazards
    if (hazards.hitLava || bodyCellsOverlap(LAVA)) die('Melted in the lava', 'Lava pools sit at the bottom of every seed. Place blocks to bridge them.');
    else if (hazards.hitSpike || bodyCellsOverlap(VOID_SPIKE)) die('Impaled on void spikes', 'The inverted island is hung with spikes. Approach from the side or place a floor.');
    else if (run.energy <= 0 && body.gravitySign > 0 && !body.onGround && body.vy > 8) {
      // too weak to catch yourself: a soft fail only when the drop is long
      // (energy empty is not death by itself; the bar is a resource, not health)
    }

    // portal
    if (nearPortal()) {
      if (run.portalOpen) win();
      else if (run.messageTime <= 0) setMessage('The portal is dormant — it needs 12 glow gems', 2.4);
    }

    // entities, weather, world events
    game.entities.update(dt, game.player, {
      drainEnergy,
      spawnParticles: (x, y, color, n) => particles.burst(x * TILE, y * TILE, color, n, { gravity: 3, glow: true }),
    });
    weather.update(dt, camera);
    if (weather.state.mode === 'snow' && Math.random() < dt * 2.2) addSurfaceSnow();
    if (weather.state.mode !== game.lastWeather) {
      if (game.lastWeather && weather.state.mode !== 'clear') {
        const label = weather.state.mode === 'rain' ? 'Rain sweeps in' : 'Snow falls on the hills';
        toast(label, weather.state.mode === 'rain' ? 'The light goes grey.' : 'Snow settles on the grass.', '#bcd8f0');
      }
      game.lastWeather = weather.state.mode;
    }

    const q = quests.update(game);
    if (q) {
      toast(`Quest complete: ${q.title}`, q.rewardText, '#8affc1');
      audio.play('quest');
    }

    game.lighting.update(dt);
    game.lighting.collect(game.world, camera, VIEW, game.player);
    particles.update(dt);
    toasts.update(dt);

    // explored map
    run.mapClock = (run.mapClock || 0) + dt;
    if (run.mapClock > 0.2) {
      run.mapClock = 0;
      minimap.revealAround(game.world, Math.floor(body.x), Math.floor(body.y), 9);
    }

    follow(0.14);
    if (camera.shake > 0) {
      camera.x += (Math.random() - 0.5) * camera.shake;
      camera.y += (Math.random() - 0.5) * camera.shake;
    }
  }

  function addSurfaceSnow() {
    const x = 1 + Math.floor(Math.random() * (game.world.width - 2));
    const y = game.world.topAt(x);
    if (y > 0 && y < 60 && game.world.get(x, y) === GRASS && game.world.get(x, y - 1) === AIR) {
      game.world.set(x, y, SNOW);
    }
  }

  const questsListSource = [
    { id: 'first_gem', title: 'Crystal Awakening', desc: 'Mine your first glow gem' },
    { id: 'deep_survey', title: 'Into the Deep', desc: 'Reach depth 55' },
    { id: 'flip_master', title: 'Flip the World', desc: 'Flip gravity 3 times' },
  ];

  /** The quest tracker's rows: every quest with whether it is done. */
  function questRows() {
    return questsListSource.map((q) => ({
      title: q.title, desc: q.desc, done: quests.state.completed.includes(q.id),
    }));
  }

  Object.assign(game, {
    step, cellAt, digAt, placeAt, flip, drainEnergy, craftNow,
    canCraftRecipe: (i) => canCraft(run.inv, { needs: [{ [WOOD]: 1, [COAL]: 1 }, { [WOOD]: 2 }, { [GEM]: 1, [STONE]: 2 }][i] }),
    reset, follow, setMessage, toast, addSurfaceSnow,
    questRows,
    hazardsNear: () => ({ lava: bodyCellsOverlap(LAVA), spike: bodyCellsOverlap(VOID_SPIKE) }),
  });

  reset(seed);
  return game;
}
