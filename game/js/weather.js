// The sky's mood. Weather runs on its own fixed beat -- one kind every WEATHER.cycle seconds --
// and everything it changes is derived from that single state: the tint over the world, the
// precipitation the renderer paints, how much snow has settled on the turf, and the small flashes
// of lightning during a downpour.
//
// Nothing here touches worldgen or physics. The snow is a per-column number, so a column that has
// been snowed on can be drawn with a white cap and can melt again without editing a single tile.
import { AIR, BLOCKS, TILE, VIEW, WEATHER } from './config.js';
import { hash01 } from './noise.js';

export const KIND_CLEAR = 'clear';
export const KIND_RAIN = 'rain';
export const KIND_SNOW = 'snow';

const LABELS = {
  [KIND_CLEAR]: 'CLEAR SKIES',
  [KIND_RAIN]: 'RAIN',
  [KIND_SNOW]: 'SNOWFALL',
};

/**
 * A fresh weather state. `columns` is the world width, because the snow blanket is per column and
 * the weather is rebuilt with every world.
 */
export function createWeather(seed, columns) {
  return {
    seed,
    kind: KIND_CLEAR,
    previous: KIND_CLEAR,
    index: 0,
    timer: 0,
    blend: 0,
    wind: 0.5,
    flash: 0,
    nextFlash: 6,
    snowCover: new Float32Array(Math.max(1, columns)),
    changed: 0,
    cycles: 0,
  };
}

export function resetWeather(weather, seed) {
  weather.seed = seed;
  weather.kind = KIND_CLEAR;
  weather.previous = KIND_CLEAR;
  weather.index = 0;
  weather.timer = 0;
  weather.blend = 0;
  weather.flash = 0;
  weather.nextFlash = 6;
  weather.changed = 0;
  weather.cycles = 0;
  weather.snowCover.fill(0);
}

/** The kind that follows this one in the book, so the cycle is not just clear/rain/clear/rain. */
function upcomingKind(index) {
  return WEATHER.order[(index + 1) % WEATHER.order.length];
}

/** Begin a fresh cycle: the old kind becomes the thing being faded out of. */
function advance(weather) {
  weather.previous = weather.kind;
  weather.index = (weather.index + 1) % WEATHER.order.length;
  weather.kind = WEATHER.order[weather.index];
  weather.timer = 0;
  weather.blend = 1;
  weather.changed = 1;
  weather.cycles += 1;
  weather.nextFlash = 3 + hash01(weather.cycles, 17, weather.seed) * 9;
}

/** Seconds until the next turn, for the HUD. */
export function weatherCountdown(weather) {
  return Math.max(0, WEATHER.cycle - weather.timer);
}

/** How strongly the named kind is in force right now, in [0, 1]. */
export function weatherWeight(weather, kind) {
  const fadeIn = Math.max(0, Math.min(1, 1 - weather.blend));
  if (kind === weather.kind) return 0.25 + 0.75 * fadeIn;
  if (kind === weather.previous) return 0.75 * (1 - fadeIn);
  return 0;
}

export function isSnowing(weather) {
  return weatherWeight(weather, KIND_SNOW) > 0.3;
}

export function isRaining(weather) {
  return weatherWeight(weather, KIND_RAIN) > 0.3;
}

/** The wash the renderer lays over the world, blended from the outgoing and incoming kind. */
export function weatherTint(weather) {
  const incoming = WEATHER.tint[weather.kind] ?? WEATHER.tint.clear;
  const outgoing = WEATHER.tint[weather.previous] ?? WEATHER.tint.clear;
  const t = Math.max(0, Math.min(1, 1 - weather.blend));
  const parse = (hex) => Number.parseInt(hex.slice(1), 16);
  const a = parse(incoming.color);
  const b = parse(outgoing.color);
  const ar = (a >> 16) & 255;
  const ag = (a >> 8) & 255;
  const ab = a & 255;
  const br = (b >> 16) & 255;
  const bg = (b >> 8) & 255;
  const bb = b & 255;
  return {
    r: Math.round(ar * t + br * (1 - t)),
    g: Math.round(ag * t + bg * (1 - t)),
    b: Math.round(ab * t + bb * (1 - t)),
    alpha: incoming.alpha * t + outgoing.alpha * (1 - t),
    sky: incoming.sky * t + outgoing.sky * (1 - t),
    label: LABELS[weather.kind] ?? 'SKIES',
    incoming: weather.kind,
  };
}

/**
 * Tick the clock. The snow blanket is the only stateful part: snowing adds depth on every column,
 * rain strips it away, and a clear sky lets it thaw slowly. `game` gives us the surface line.
 */
export function updateWeather(weather, game, dt) {
  weather.timer += dt;
  if (weather.timer >= WEATHER.cycle) advance(weather);
  if (weather.changed) weather.changed = Math.max(0, weather.changed - dt);

  // The fade is a real-time decay, not a per-cycle animation, so the overlay never lurches.
  if (weather.blend > 0) weather.blend = Math.max(0, weather.blend - dt / WEATHER.fade);

  const gust = hash01(Math.floor(weather.timer * 0.5), weather.index, weather.seed);
  weather.wind = 0.25 + gust * 0.95;

  // Lightning belongs to the rain and is scheduled, not rolled every frame: a flash that can happen
  // on any frame looks like a bug, one that happens twice a cycle looks like weather.
  const rain = weatherWeight(weather, KIND_RAIN);
  if (rain > 0.4) {
    weather.nextFlash -= dt;
    if (weather.nextFlash <= 0) {
      weather.flash = 1;
      weather.nextFlash = 5 + hash01(weather.cycles, Math.floor(weather.timer), weather.seed) * 10;
      if (game && typeof game.sound === 'function') game.sound('thunder');
    }
  }
  weather.flash = Math.max(0, weather.flash - dt * 2.8);

  const surface = game?.worldData?.surface;
  const world = game?.world;
  if (!surface || !world) return;

  const snowing = weatherWeight(weather, KIND_SNOW);
  const raining = weatherWeight(weather, KIND_RAIN);
  const cover = weather.snowCover;
  const melt = (0.006 + raining * 0.05 + (1 - snowing) * 0.004) * dt;
  for (let x = 0; x < cover.length && x < surface.length; x += 1) {
    const top = surface[x];
    const id = world.get(x, top);
    // Snow only settles on a solid, exposed crown; an overhang or a cave mouth keeps its own weather.
    const open = top > 0 && world.get(x, top - 1) === AIR;
    const settlable = id !== AIR && BLOCKS[id] && BLOCKS[id].solid && open;
    if (snowing > 0.35 && settlable) {
      cover[x] = Math.min(1, cover[x] + snowing * 0.055 * dt);
    } else {
      cover[x] = Math.max(0, cover[x] - melt * (settlable ? 1 : 3));
    }
  }
}

/** Snow depth on a column, in [0, 1]. */
export function snowAt(weather, x) {
  if (!weather || x < 0 || x >= weather.snowCover.length) return 0;
  return weather.snowCover[x];
}

/**
 * The precipitation layer, painted over the world but under the HUD. Every drop and flake is placed
 * from its index and the clock, so there is no array to grow and the same frame always looks the
 * same. Wind bends the fall sideways; snow drifts and turns, rain is a hard slanted streak.
 */
export function drawWeather(ctx, game, clock) {
  const weather = game.weather;
  if (!weather) return;
  const rain = weatherWeight(weather, KIND_RAIN);
  const snow = weatherWeight(weather, KIND_SNOW);
  if (rain < 0.02 && snow < 0.02) return;

  // Precipitation belongs to the sky, not the caves: clip the whole layer at the skyline under the
  // camera. Deep underground the line is off the top of the screen and nothing falls at all.
  const surface = game.worldData.surface;
  const sampleX = Math.max(0, Math.min(surface.length - 1, Math.round((game.camera.x + VIEW.width / 2) / TILE)));
  const horizon = surface[sampleX] * TILE - game.camera.y;
  const limit = Math.max(0, Math.min(VIEW.height, horizon));
  if (limit < 4) return;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, VIEW.width, limit);
  ctx.clip();

  if (rain > 0.02) {
    const { drops, speed, slant } = WEATHER.rain;
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < drops; i += 1) {
      const seedX = hash01(i, 3, weather.seed);
      const seedY = hash01(i, 11, weather.seed);
      const depth = 0.45 + hash01(i, 19, weather.seed) * 0.75;
      const spanY = VIEW.height + 120;
      const y = ((seedY * spanY + clock * speed * depth) % spanY) - 60;
      const drift = clock * speed * slant * weather.wind * depth * 0.55;
      const x = ((seedX * (VIEW.width + 160) + drift) % (VIEW.width + 160)) - 80;
      const length = 9 + depth * 17;
      ctx.strokeStyle = `rgba(158,206,238,${rain * (0.12 + depth * 0.2)})`;
      ctx.lineWidth = depth > 1 ? 1.5 : 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + length * slant * weather.wind, y + length);
      ctx.stroke();
    }
    ctx.restore();

    // A tiny crown of splash marks along the sample line, so the rain feels like it lands.
    const horizonSample = Math.round((game.camera.x + VIEW.width / 2) / TILE);
    const surf = game.worldData.surface[Math.max(0, Math.min(game.worldData.surface.length - 1, horizonSample))];
    const groundY = surf * TILE - game.camera.y;
    if (groundY > 0 && groundY < VIEW.height) {
      ctx.save();
      for (let i = 0; i < 22; i += 1) {
        const phase = (clock * 1.9 + hash01(i, 41, weather.seed) * 4) % 1;
        const x = hash01(i, 43, weather.seed) * VIEW.width;
        const alpha = Math.max(0, 1 - Math.abs(phase - 0.5) * 2);
        ctx.strokeStyle = `rgba(190,225,245,${alpha * 0.28 * rain})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(x, groundY + hash01(i, 47, weather.seed) * 12, 2 + phase * 5, 1 + phase * 1.6, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  if (snow > 0.02) {
    const { flakes, speed, drift } = WEATHER.snow;
    ctx.save();
    for (let i = 0; i < flakes; i += 1) {
      const depth = 0.35 + hash01(i, 7, weather.seed) * 1.4;
      const spanY = VIEW.height + 100;
      const seedY = hash01(i, 13, weather.seed);
      const y = ((seedY * spanY + clock * speed * depth) % spanY) - 50;
      const sway = Math.sin(clock * (0.7 + depth * 0.5) + i * 1.7) * 18 * drift;
      const x = (hash01(i, 23, weather.seed) * VIEW.width + sway + clock * speed * weather.wind * 0.4) % VIEW.width;
      const size = 1 + depth * 2.1;
      const alpha = snow * (0.28 + depth * 0.4);
      ctx.fillStyle = `rgba(238,248,255,${alpha})`;
      ctx.beginPath();
      ctx.arc(x, y, size, 0, Math.PI * 2);
      ctx.fill();
      if (depth > 1.2) {
        ctx.fillStyle = `rgba(255,255,255,${alpha * 0.5})`;
        ctx.fillRect(x - 2.5, y - 0.5, 5, 1);
      }
    }
    ctx.restore();
  }

  ctx.restore();

  if (weather.flash > 0.02) {
    ctx.save();
    ctx.fillStyle = `rgba(205,225,255,${weather.flash * 0.22})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.restore();
  }
}

/**
 * White caps over the columns that have gathered snow. Only the visible band is walked, and each
 * cap is a couple of rounded rectangles, so the pass stays cheap even at full depth.
 */
export function drawSnowCaps(ctx, game) {
  const weather = game.weather;
  if (!weather) return;
  const cam = game.camera;
  const data = game.worldData;
  const x0 = Math.max(0, Math.floor(cam.x / TILE) - 1);
  const x1 = Math.min(data.surface.length - 1, Math.ceil((cam.x + VIEW.width) / TILE) + 1);
  for (let x = x0; x <= x1; x += 1) {
    const depth = snowAt(weather, x);
    if (depth < 0.06) continue;
    const top = data.surface[x];
    const px = x * TILE - cam.x;
    const py = top * TILE - cam.y;
    if (py < -TILE * 2 || py > VIEW.height + TILE) continue;
    const height = 2 + depth * 5;
    const lip = 2 + depth * 4;
    ctx.fillStyle = `rgba(240,250,255,${0.34 + depth * 0.58})`;
    ctx.beginPath();
    ctx.moveTo(px - 0.5, py + 2);
    ctx.quadraticCurveTo(px + TILE * 0.2, py - lip, px + TILE * 0.5, py - lip);
    ctx.quadraticCurveTo(px + TILE * 0.8, py - lip + 0.5, px + TILE + 0.5, py + 2);
    ctx.lineTo(px + TILE, py + height);
    ctx.lineTo(px, py + height);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = `rgba(180,208,228,${0.18 + depth * 0.3})`;
    ctx.fillRect(px, py + height - 1, TILE, 1);
  }
}
