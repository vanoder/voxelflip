// Canvas painting. Everything visible is drawn here in code: a sky that follows the day clock,
// parallax ridges and clouds, textured tiles with directional face shading, swaying flowers, lava
// that breathes, gems that sparkle on a rhythm, the deep cavern glittering, the robot miner, the
// portal, particles, and a tint that cools the whole world as night comes.
import {
  AIR,
  AMBER,
  BASALT,
  BEDROCK,
  BLOCKS,
  CAVERN,
  CRYSTAL,
  DIRT,
  FLOWER,
  FRUIT,
  GLOW,
  GRASS,
  ICE,
  LADDER,
  LANTERN,
  LAVA,
  MAGMA,
  MOSS,
  RARE,
  SNOW,
  SPIKE,
  STONE,
  TALLGRASS,
  TILE,
  TORCH,
  VIEW,
} from './config.js';
import { hash01, ridged2 } from './noise.js';
import { drawHud } from './hud.js';
import { drawScreen } from './screens.js';
import { drawSnowCaps, drawWeather, weatherTint } from './weather.js';
import { drawMobs } from './mobs.js';
import { drawMinimap } from './minimap.js';
import { drawToasts } from './toasts.js';
import { drawCrafting } from './crafting.js';

// ------------------------------------------------------------------ colour helpers
const rgbCache = new Map();
const shadeCache = new Map();

function rgbOf(hex) {
  const hit = rgbCache.get(hex);
  if (hit) return hit;
  const value = Number.parseInt(hex.slice(1), 16);
  const out = [(value >> 16) & 255, (value >> 8) & 255, value & 255];
  rgbCache.set(hex, out);
  return out;
}

/** Multiply a hex colour, optionally with alpha. Memoised: tile painting calls this a lot. */
function shade(hex, factor, alpha = 1) {
  const key = `${hex}|${factor.toFixed(2)}|${alpha}`;
  const hit = shadeCache.get(key);
  if (hit) return hit;
  const [r, g, b] = rgbOf(hex);
  const out = `rgba(${Math.min(255, Math.round(r * factor))},${Math.min(255, Math.round(g * factor))},${Math.min(
    255,
    Math.round(b * factor),
  )},${alpha})`;
  shadeCache.set(key, out);
  return out;
}

function mix(a, b, t) {
  const ca = rgbOf(a);
  const cb = rgbOf(b);
  return `rgb(${Math.round(ca[0] + (cb[0] - ca[0]) * t)},${Math.round(ca[1] + (cb[1] - ca[1]) * t)},${Math.round(
    ca[2] + (cb[2] - ca[2]) * t,
  )})`;
}

function mixAlpha(a, b, t, alpha) {
  const ca = rgbOf(a);
  const cb = rgbOf(b);
  return `rgba(${Math.round(ca[0] + (cb[0] - ca[0]) * t)},${Math.round(ca[1] + (cb[1] - ca[1]) * t)},${Math.round(
    ca[2] + (cb[2] - ca[2]) * t,
  )},${alpha})`;
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/** How much sun is up, in [0, 1]. The clock is a fraction of a full day. */
function sunHeight(phase) {
  return Math.sin((phase - 0.25) * Math.PI * 2);
}

function daylightOf(phase) {
  return Math.max(0, Math.min(1, (sunHeight(phase) + 0.22) / 0.92));
}

/**
 * One mutable clock for the background. main.js owns it and ticks it every frame, which is what
 * lets the far hills drift even while the run is frozen on the title screen.
 */
export function createParallax() {
  return { time: 0 };
}

export function updateParallax(parallax, dt) {
  if (!parallax) return;
  parallax.time += dt;
}

/**
 * Four static grain sheets, cycled by the clock. A fresh sheet every few frames reads as film
 * grain; generating pixels per frame would cost far more for no visible gain.
 */
function buildGrain() {
  const sheets = [];
  for (let s = 0; s < 4; s += 1) {
    const light = [];
    const dark = [];
    for (let i = 0; i < 620; i += 1) {
      const dot = [Math.random() * VIEW.width, Math.random() * VIEW.height, Math.random() > 0.86 ? 2 : 1];
      if (Math.random() > 0.5) light.push(dot);
      else dark.push(dot);
    }
    sheets.push({ light, dark });
  }
  return sheets;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  ctx.imageSmoothingEnabled = false;
  const grainSheets = buildGrain();

  function draw(game, mouse) {
    const clock = game.mode === 'title' ? game.titleTime : game.time + 20;
    drawSky(game, clock);
    drawWeatherSky(game);

    const shakeAmount = game.shake > 0 ? game.shake * 11 : 0;
    const sx = Math.sin(clock * 91) * shakeAmount;
    const sy = Math.cos(clock * 77) * shakeAmount;
    ctx.save();
    ctx.translate(sx, sy);
    drawTiles(game, clock);
    drawSnowCaps(ctx, game);
    drawPortal(game, clock);
    drawCaveDarkness(game);
    drawLights(game, clock);
    drawMobs(ctx, game, clock);
    drawAim(game, mouse, clock);
    drawPlayer(game, clock);
    drawFlipBurst(game);
    drawGravityTrail(game, clock);
    drawEffects(game);
    drawDayNightTint(game);
    drawWeatherWash(game);
    ctx.restore();

    drawOverlay(game, clock);
    drawWeather(ctx, game, clock);
    if (game.mode === 'play' || game.mode === 'paused') {
      drawHud(ctx, game, clock);
      drawMinimap(ctx, game, clock);
      if (game.crafting?.open) drawCrafting(ctx, game, clock, mouse);
    }
    // Achievements are shown on every screen, so the portal win still reports what was earned.
    drawToasts(ctx, game, clock);
    drawScreen(ctx, game, clock);
  }

  // ------------------------------------------------------------------ weather wash
  /** A cool veil over the sky alone, before the tiles are painted on top of it. */
  function drawWeatherSky(game) {
    if (!game.weather) return;
    const tint = weatherTint(game.weather);
    if (tint.sky < 0.01) return;
    ctx.fillStyle = `rgba(${tint.r},${tint.g},${tint.b},${tint.sky * 0.4})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height * 0.62);
  }

  /** The world tint: weather sits on top of the day clock, never instead of it. */
  function drawWeatherWash(game) {
    if (!game.weather) return;
    const tint = weatherTint(game.weather);
    if (tint.alpha < 0.002) return;
    ctx.fillStyle = `rgba(${tint.r},${tint.g},${tint.b},${tint.alpha})`;
    ctx.fillRect(-40, -40, VIEW.width + 80, VIEW.height + 80);
  }

  // ------------------------------------------------------------------ sky
  function drawSky(game, clock) {
    const phase = game.dayTime % 1;
    const light = daylightOf(phase);
    const twilight = Math.max(0, 1 - Math.abs(sunHeight(phase)) * 3.4);

    const zenith = mix(mix('#060a1a', '#2a75b4', light), '#a94f3c', twilight * 0.4);
    const horizonTint = mix(mix('#121a36', '#8bd2e9', light), '#ffae64', twilight * 0.5);
    const gradient = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    gradient.addColorStop(0, zenith);
    gradient.addColorStop(0.62, horizonTint);
    gradient.addColorStop(1, mix(horizonTint, '#191f3d', 0.35));
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);

    drawStars(game, light);
    drawCelestialBody(game, phase, light);
    drawClouds(game, light, clock);

    const sampleX = Math.max(
      0,
      Math.min(game.worldData.surface.length - 1, Math.round((game.camera.x + VIEW.width / 2) / TILE)),
    );
    const horizon = game.worldData.surface[sampleX] * TILE - game.camera.y;

    drawDriftingRocks(game, horizon, light, clock);
    drawRidges(game, horizon, light, twilight);
    drawRuinsParallax(game, horizon, light);

    if (horizon < VIEW.height) drawUnderground(game, horizon, light, clock);

    if (horizon > -80 && horizon < VIEW.height + 80) {
      const haze = ctx.createLinearGradient(0, horizon - 90, 0, horizon + 50);
      haze.addColorStop(0, 'rgba(255,255,255,0)');
      haze.addColorStop(0.55, `rgba(255,214,170,${0.1 * (1 - light) + 0.04})`);
      haze.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = haze;
      ctx.fillRect(0, horizon - 90, VIEW.width, 140);
    }
  }

  function drawStars(game, light) {
    const alpha = Math.max(0, 1 - light * 1.7);
    if (alpha <= 0.01) return;
    const drift = game.camera.x * 0.02;
    const span = VIEW.width + 200;
    for (let i = 0; i < 95; i += 1) {
      const x = (((hash01(i, 4, game.seed) * span - drift) % span) + span) % span - 100;
      const y = hash01(i, 9, game.seed) * VIEW.height * 0.62;
      const twinkle = 0.55 + 0.45 * Math.sin(game.titleTime * 2.4 + i * 1.7);
      const big = hash01(i, 13, game.seed) > 0.9;
      ctx.fillStyle = `rgba(220,236,255,${alpha * twinkle * (0.35 + hash01(i, 2, game.seed) * 0.55)})`;
      ctx.fillRect(x, y, big ? 2 : 1, big ? 2 : 1);
      if (big) {
        ctx.fillStyle = `rgba(180,220,255,${alpha * twinkle * 0.22})`;
        ctx.fillRect(x - 2, y + 0.5, 6, 1);
        ctx.fillRect(x + 0.5, y - 2, 1, 6);
      }
    }
  }

  /** The sun and the moon share one path across the sky; which one you see sets the tint. */
  function drawCelestialBody(game, phase, light) {
    const isDay = phase >= 0.25 && phase <= 0.75;
    const arc = isDay ? (phase - 0.25) / 0.5 : ((phase - 0.75 + 1) % 1) / 0.5;
    const x = 90 + arc * (VIEW.width - 180) - game.camera.x * 0.01;
    const y = 330 - Math.sin(arc * Math.PI) * 240 - game.camera.y * 0.015;

    const glow = ctx.createRadialGradient(x, y, 5, x, y, 78);
    if (isDay) {
      glow.addColorStop(0, 'rgba(255,247,190,0.85)');
      glow.addColorStop(0.18, 'rgba(255,217,120,0.35)');
      glow.addColorStop(1, 'rgba(255,200,90,0)');
    } else {
      glow.addColorStop(0, 'rgba(220,232,255,0.35)');
      glow.addColorStop(1, 'rgba(150,180,255,0)');
    }
    ctx.fillStyle = glow;
    ctx.fillRect(x - 80, y - 80, 160, 160);

    if (isDay) {
      ctx.fillStyle = '#fff3b0';
      ctx.beginPath();
      ctx.arc(x, y, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.arc(x - 7, y - 7, 9, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#dfe9ff';
      ctx.beginPath();
      ctx.arc(x, y, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = mixAlpha('#dfe9ff', '#0b1128', 0.15 + (1 - light) * 0.35, 0.9);
      ctx.beginPath();
      ctx.arc(x + 6, y - 4, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#dfe9ff';
      ctx.beginPath();
      ctx.arc(x - 3, y + 4, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawClouds(game, light, clock) {
    for (let i = 0; i < 8; i += 1) {
      const speed = 3 + hash01(i, 8, game.seed) * 3;
      const span = VIEW.width + 420;
      const x = (((i * 231 + clock * speed - game.camera.x * 0.07) % span) + span) % span - 210;
      const y = 70 + hash01(i, 6, game.seed) * 220 - game.camera.y * 0.035;
      const w = 80 + hash01(i, 5, game.seed) * 100;
      const h = 15 + hash01(i, 7, game.seed) * 15;
      ctx.fillStyle = `rgba(232,244,255,${0.1 + light * 0.16})`;
      roundRect(ctx, x - w / 2, y - h / 2, w, h + 6, 10);
      ctx.fill();
      roundRect(ctx, x - w * 0.28, y - h * 0.9, w * 0.5, h, 9);
      ctx.fill();
    }
  }

  /** Floating rock shards high above the hills, just to put something in the empty sky. */
  function drawDriftingRocks(game, horizon, light, clock) {
    if (horizon < 260) return;
    const span = VIEW.width + 520;
    for (let i = 0; i < 5; i += 1) {
      const x = ((((i * 317 - game.camera.x * 0.07 + Math.sin(clock * 0.05 + i) * 16) % span) + span) % span) - 260;
      const y = horizon - 300 - hash01(i, 41, game.seed) * 120 + Math.sin(clock * 0.16 + i * 2.1) * 4;
      const w = 34 + hash01(i, 42, game.seed) * 66;
      const h = 10 + hash01(i, 43, game.seed) * 20;
      ctx.fillStyle = mixAlpha('#1a2438', '#5a7e8e', light, 0.16 + hash01(i, 44, game.seed) * 0.12);
      ctx.beginPath();
      ctx.moveTo(x - w / 2, y);
      ctx.lineTo(x + w / 2, y);
      ctx.lineTo(x + w * 0.27, y + h * 0.75);
      ctx.lineTo(x + w * 0.12, y + h * 0.45);
      ctx.lineTo(x - w * 0.04, y + h);
      ctx.lineTo(x - w * 0.22, y + h * 0.5);
      ctx.lineTo(x - w * 0.36, y + h * 0.7);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = mixAlpha('#2a3b36', '#7a9c82', light, 0.12);
      ctx.fillRect(x - w / 2, y - 1, w, 2);
    }
  }

  /** Four ridge bands, far to near, each scrolling a little faster than the one behind it. */
  function drawRidges(game, horizon, light, twilight) {
    if (horizon < -220) return;
    const bands = [
      { parallax: 0.016, amp: 148, base: 196, freq: 0.62, color: mixAlpha('#2b3f5c', '#9dbcc8', light, 0.24), seed: game.seed + 201 },
      { parallax: 0.031, amp: 126, base: 142, freq: 0.88, color: mixAlpha('#22344c', '#86a8b8', light, 0.34), seed: game.seed + 211 },
      { parallax: 0.068, amp: 112, base: 72, freq: 1.22, color: mixAlpha('#182037', '#6a8fa0', light, 0.72), seed: game.seed + 5 },
      { parallax: 0.132, amp: 88, base: 28, freq: 1.7, color: mixAlpha('#101627', '#466b78', light, 0.92), seed: game.seed + 12 },
    ];

    for (const band of bands) {
      const step = band.parallax < 0.05 ? 36 : 24;
      const profile = [];
      for (let x = 0; x <= VIEW.width + step; x += step) {
        const wx = (x + game.camera.x * band.parallax) / 220;
        const ridge = ridged2(wx * band.freq, band.seed * 0.013, band.seed, 4);
        const roll = Math.sin(wx * 1.7 + band.seed) * 0.08;
        profile.push({ x, peak: horizon - band.base - (ridge + roll) * band.amp });
      }

      ctx.beginPath();
      ctx.moveTo(0, VIEW.height);
      for (const point of profile) ctx.lineTo(point.x, point.peak);
      ctx.lineTo(VIEW.width, VIEW.height);
      ctx.closePath();
      ctx.fillStyle = band.color;
      ctx.fill();

      // A lit rim on every crest: snow on the far ranges, warm rock on the near ones.
      ctx.beginPath();
      for (const point of profile) ctx.lineTo(point.x, point.peak);
      ctx.strokeStyle =
        band.parallax < 0.05
          ? mixAlpha('#8fb4c8', '#eaf3f5', light, 0.16 + twilight * 0.05)
          : `rgba(255,196,140,${0.1 * (1 - light) + 0.05 * twilight})`;
      ctx.lineWidth = band.parallax < 0.05 ? 1 : 2;
      ctx.stroke();
    }

    const haze = ctx.createLinearGradient(0, horizon - 230, 0, horizon - 20);
    haze.addColorStop(0, 'rgba(255,255,255,0)');
    haze.addColorStop(0.6, `rgba(205,232,242,${0.05 + light * 0.05})`);
    haze.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, horizon - 230, VIEW.width, 210);
  }

  /**
   * Three silhouette bands of hills with ruins on them, drawn between the far ridges and the
   * world: a broken tower and a low wall on every layer, each scrolling at its own speed so the
   * sky has depth before the tiles begin. The arches are holes cut with the even-odd rule, which
   * keeps the sky gradient visible through them instead of painting it again.
   */
  function drawRuinsParallax(game, horizon, light) {
    if (horizon < -320) return;
    const cam = game.camera.x;
    const drift = (game.parallax?.time ?? 0) * 5;
    const layers = [
      { p: 0.048, base: 244, amp: 52, wave: 250, spacing: 296, seed: 611, alpha: 0.18, far: '#22344a', near: '#93aebc', tower: 86 },
      { p: 0.104, base: 158, amp: 62, wave: 176, spacing: 238, seed: 653, alpha: 0.4, far: '#152238', near: '#6f8fa2', tower: 112 },
      { p: 0.196, base: 76, amp: 70, wave: 126, spacing: 188, seed: 701, alpha: 0.86, far: '#0a1120', near: '#46656f', tower: 142 },
    ];

    for (const layer of layers) {
      const shift = cam * layer.p + drift * layer.p * 4;

      // The hill body itself: three sines of different periods, so no two crests repeat.
      ctx.beginPath();
      ctx.moveTo(-24, VIEW.height);
      for (let x = -24; x <= VIEW.width + 24; x += 14) {
        const wx = (x + shift) / layer.wave;
        const roll =
          Math.sin(wx) * 0.5 + Math.sin(wx * 1.83 + layer.seed) * 0.32 + Math.sin(wx * 0.47 + 2.1) * 0.18;
        ctx.lineTo(x, horizon - layer.base - roll * layer.amp);
      }
      ctx.lineTo(VIEW.width + 24, VIEW.height);
      ctx.closePath();
      ctx.fillStyle = mixAlpha(layer.far, layer.near, light, layer.alpha);
      ctx.fill();

      // Ruins, one per slot, skipped now and then so the skyline is not a picket fence.
      const span = layer.spacing;
      const first = Math.floor(shift / span) - 1;
      const count = Math.ceil(VIEW.width / span) + 3;
      for (let slot = first; slot < first + count; slot += 1) {
        const pick = hash01(slot, layer.seed, game.seed);
        if (pick < 0.42) continue;
        const x = slot * span - shift + hash01(slot, layer.seed + 3, game.seed) * 60;
        if (x < -120 || x > VIEW.width + 120) continue;
        const w = 20 + hash01(slot, layer.seed + 5, game.seed) * 24;
        const tall = layer.tower * (0.45 + hash01(slot, layer.seed + 7, game.seed) * 0.7);
        const ground = horizon - layer.base + 4;
        const top = ground - tall;

        ctx.beginPath();
        ctx.rect(x, top, w, tall);
        // A broken crown: a stub of wall beside the gap where the rest fell away.
        ctx.rect(x + w * 0.58, top - 16, w * 0.26, 17);
        // The arch: two jambs and a round head, cut out below.
        const aw = w * 0.32;
        const ah = Math.min(tall * 0.62, 48);
        const cx = x + w / 2;
        ctx.moveTo(cx - aw / 2, ground);
        ctx.lineTo(cx - aw / 2, ground - ah + aw / 2);
        ctx.arc(cx, ground - ah + aw / 2, aw / 2, Math.PI, 0, false);
        ctx.lineTo(cx + aw / 2, ground);
        ctx.closePath();
        ctx.fillStyle = mixAlpha(layer.far, layer.near, light, Math.min(1, layer.alpha + 0.06));
        ctx.fill('evenodd');

        // A single lit window on the nearest band, which is what makes a ruin read as built.
        if (layer.p > 0.15 && tall > 96) {
          ctx.fillStyle = `rgba(255,196,120,${0.16 + 0.1 * Math.sin(cam * 0.01 + slot)})`;
          ctx.fillRect(x + w * 0.28, top + tall * 0.28, 3, 4);
        }
      }

      // A faint crest line on the near band separates the ruins from the hills behind them.
      if (layer.p > 0.15) {
        ctx.beginPath();
        for (let x = -24; x <= VIEW.width + 24; x += 14) {
          const wx = (x + shift) / layer.wave;
          const roll =
            Math.sin(wx) * 0.5 + Math.sin(wx * 1.83 + layer.seed) * 0.32 + Math.sin(wx * 0.47 + 2.1) * 0.18;
          ctx.lineTo(x, horizon - layer.base - roll * layer.amp + 0.5);
        }
        ctx.strokeStyle = `rgba(255,206,150,${0.04 + 0.05 * (1 - light)})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
  }

  /** Below the skyline: dark rock, distant cave walls and drifting underground dust. */
  function drawUnderground(game, horizon, light, clock) {
    const top = Math.max(0, horizon - 10);
    const dark = ctx.createLinearGradient(0, top, 0, VIEW.height);
    dark.addColorStop(0, 'rgba(14,19,34,0)');
    dark.addColorStop(0.13, 'rgba(17,23,41,0.76)');
    dark.addColorStop(0.45, 'rgba(11,16,31,0.9)');
    dark.addColorStop(1, 'rgba(7,11,22,0.96)');
    ctx.fillStyle = dark;
    ctx.fillRect(0, top, VIEW.width, VIEW.height - top);

    if (horizon < VIEW.height - 20) {
      const layers = [
        { offset: 104, amp: 34, color: 'rgba(30,40,64,0.5)', parallax: 0.18, seedOffset: 71 },
        { offset: 252, amp: 48, color: 'rgba(20,28,48,0.55)', parallax: 0.32, seedOffset: 93 },
      ];
      for (const layer of layers) {
        const base = horizon + layer.offset;
        if (base > VIEW.height + 80) continue;
        ctx.beginPath();
        ctx.moveTo(0, VIEW.height);
        for (let x = 0; x <= VIEW.width + 30; x += 30) {
          const wx = (x + game.camera.x * layer.parallax) / 180;
          const n =
            Math.sin(wx * 0.8 + layer.seedOffset) * 0.45 +
            Math.sin(wx * 2.3 + 1.7) * 0.2 +
            hash01(Math.floor(wx * 2), layer.seedOffset, 3) * 0.35;
          ctx.lineTo(x, base + n * layer.amp);
        }
        ctx.lineTo(VIEW.width, VIEW.height);
        ctx.closePath();
        ctx.fillStyle = layer.color;
        ctx.fill();
      }

      // Faint strata: enough to keep the dark from reading as a flat fill.
      for (let i = 0; i < 9; i += 1) {
        const y = horizon + 80 + i * 92 - ((game.camera.y * 0.18) % 92);
        if (y < 0 || y > VIEW.height) continue;
        ctx.strokeStyle = `rgba(80,92,130,${0.035 + (i % 3) * 0.012})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = 0; x <= VIEW.width; x += 40) ctx.lineTo(x, y + Math.sin(x * 0.01 + i) * 8);
        ctx.stroke();
      }
    }

    const span = VIEW.height - Math.max(0, horizon) + 120;
    if (span <= 0) return;
    for (let i = 0; i < 46; i += 1) {
      const x =
        ((hash01(i, 22, game.seed) * (VIEW.width + 120) + Math.sin(clock * 0.25 + i) * 18 - game.camera.x * 0.06) %
          (VIEW.width + 120) +
          (VIEW.width + 120)) %
        (VIEW.width + 120);
      const y = Math.max(0, horizon) + ((hash01(i, 33, game.seed) * span + Math.sin(clock * 0.18 + i * 2) * 12) % span);
      ctx.fillStyle = `rgba(150,205,230,${0.08 + 0.12 * (0.5 + 0.5 * Math.sin(clock * 1.4 + i))})`;
      ctx.fillRect(x, y, 1.5, 1.5);
    }
  }

  // ------------------------------------------------------------------ tiles
  function drawTiles(game, clock) {
    const world = game.world;
    const cam = game.camera;
    const x0 = Math.max(0, Math.floor(cam.x / TILE) - 1);
    const x1 = Math.min(world.width - 1, Math.ceil((cam.x + VIEW.width) / TILE) + 1);
    const y0 = Math.max(0, Math.floor(cam.y / TILE) - 1);
    const y1 = Math.min(world.height - 1, Math.ceil((cam.y + VIEW.height) / TILE) + 1);

    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const id = world.get(x, y);
        if (id === AIR) continue;
        drawTile(game, x, y, Math.round(x * TILE - cam.x), Math.round(y * TILE - cam.y), id, clock);
      }
    }
  }

  function drawTile(game, tx, ty, px, py, id, clock) {
    const def = BLOCKS[id];
    const seed = game.seed;

    if (def.decor) {
      drawDecor(tx, ty, px, py, id, clock, seed);
      return;
    }
    if (id === LAVA) {
      drawLava(tx, ty, px, py, clock);
      return;
    }
    if (id === SPIKE) {
      drawSpike(tx, ty, px, py);
      return;
    }
    if (id === FRUIT) {
      drawFruit(tx, ty, px, py, clock);
      return;
    }
    if (id === TORCH) {
      drawTorch(px, py, clock, tx, ty);
      return;
    }
    if (id === LADDER) {
      drawLadder(px, py);
      return;
    }
    if (id === LANTERN) {
      drawLantern(px, py, clock, tx, ty);
      return;
    }
    if (id === MAGMA) {
      drawMagma(px, py, clock, tx, ty);
      return;
    }

    const palette = def.palette;
    const variant = palette[Math.floor(hash01(tx, ty, seed) * palette.length) % palette.length];

    if ((id === CRYSTAL || id === AMBER) && ty >= game.world.height - CAVERN.topFromBottom) {
      const halo = ctx.createRadialGradient(px + TILE / 2, py + TILE / 2, 2, px + TILE / 2, py + TILE / 2, TILE * 1.4);
      halo.addColorStop(0, id === CRYSTAL ? 'rgba(90,220,240,0.22)' : 'rgba(240,160,70,0.14)');
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(px - TILE, py - TILE, TILE * 3, TILE * 3);
    }

    ctx.fillStyle = variant;
    ctx.fillRect(px, py, TILE, TILE);
    drawBlockTexture(tx, ty, px, py, id, variant, seed, clock);

    // Bevels: light from above and the left, weight below and the right.
    ctx.fillStyle = shade(variant, 1.28, 0.7);
    ctx.fillRect(px, py, TILE, 2);
    ctx.fillRect(px, py, 2, TILE);
    ctx.fillStyle = shade(variant, 0.55, 0.62);
    ctx.fillRect(px, py + TILE - 3, TILE, 3);
    ctx.fillRect(px + TILE - 2, py, 2, TILE);

    drawFaceShading(game, tx, ty, px, py);
  }

  function drawBlockTexture(tx, ty, px, py, id, variant, seed, clock) {
    if (id === GRASS) {
      ctx.fillStyle = shade('#3f8a3f', 1.02);
      ctx.fillRect(px, py, TILE, 7);
      ctx.fillStyle = shade('#5aac4d', 1.02);
      ctx.fillRect(px, py, TILE, 3);
      for (let i = 0; i < 3; i += 1) {
        const bx = px + 3 + hash01(tx, i + 2, seed) * (TILE - 6);
        ctx.fillStyle = i % 2 ? '#4f9c43' : '#67ba55';
        ctx.fillRect(Math.round(bx), py + 2 - (i % 2), 2, 5 + (i % 2) * 2);
      }
      return;
    }

    if (id === STONE || id === BASALT || id === BEDROCK) {
      for (let i = 0; i < 3; i += 1) {
        const rx = px + 4 + hash01(tx + i, ty, seed) * (TILE - 9);
        const ry = py + 5 + hash01(tx, ty + i, seed) * (TILE - 11);
        ctx.fillStyle = shade(variant, i % 2 ? 0.72 : 1.24, 0.55);
        ctx.fillRect(Math.round(rx), Math.round(ry), 3, 2);
      }
      if (hash01(tx, ty, seed + 9) > 0.75) {
        ctx.strokeStyle = shade(variant, 0.55, 0.4);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(px + 5, py + 6);
        ctx.lineTo(px + 10, py + 11);
        ctx.lineTo(px + 8, py + 16);
        ctx.stroke();
      }
      return;
    }

    if (id === DIRT || id === MOSS) {
      for (let i = 0; i < 4; i += 1) {
        const rx = px + 3 + hash01(tx + i, ty + 2, seed) * (TILE - 7);
        const ry = py + 6 + hash01(tx, ty + i + 3, seed) * (TILE - 11);
        ctx.fillStyle = shade(variant, i % 2 ? 0.72 : 1.3, 0.55);
        ctx.fillRect(Math.round(rx), Math.round(ry), 2 + (i % 2), 2);
      }
      return;
    }

    if (id === SNOW) {
      // Blown drifts: soft horizontal scallops rather than speckles, so snow reads as soft.
      for (let i = 0; i < 3; i += 1) {
        const ry = py + 5 + i * 7 + hash01(tx, ty + i, seed) * 2;
        ctx.strokeStyle = shade(variant, i % 2 ? 0.88 : 1.06, 0.6);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(px + 2, ry);
        ctx.quadraticCurveTo(px + TILE * 0.4, ry - 3, px + TILE * 0.62, ry);
        ctx.quadraticCurveTo(px + TILE * 0.8, ry + 2, px + TILE - 2, ry - 1);
        ctx.stroke();
      }
      return;
    }

    if (id === ICE) {
      // Froststone: a couple of fracture lines and one bright glint per tile.
      ctx.strokeStyle = 'rgba(238,253,255,0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px + 3, py + TILE - 4);
      ctx.lineTo(px + 9, py + 11);
      ctx.lineTo(px + 7, py + 4);
      ctx.moveTo(px + 9, py + 11);
      ctx.lineTo(px + TILE - 4, py + 8);
      ctx.stroke();
      if (hash01(tx, ty, seed + 11) > 0.55) {
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        ctx.fillRect(px + TILE - 8, py + 5, 2, 2);
      }
      ctx.fillStyle = 'rgba(200,245,255,0.12)';
      ctx.fillRect(px, py, TILE, TILE);
      return;
    }

    if (id === CRYSTAL || id === AMBER) {
      ctx.fillStyle = shade(variant, 1.55, 0.55);
      ctx.beginPath();
      ctx.moveTo(px + 5, py + TILE - 5);
      ctx.lineTo(px + TILE * 0.5, py + 4);
      ctx.lineTo(px + TILE - 5, py + TILE - 5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = shade(variant, 1.9, 0.7);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px + TILE * 0.5, py + 5);
      ctx.lineTo(px + TILE * 0.5, py + TILE - 6);
      ctx.stroke();
      drawSparkle(px + TILE - 8, py + 5, 2, clock, hash01(tx, ty, seed + 5));
      return;
    }

    if (id === GLOW || id === RARE) drawGemTile(tx, ty, px, py, id === RARE, clock, seed);
  }

  /** Bright lip where a face is open to the air, weight where it is not. */
  function drawFaceShading(game, tx, ty, px, py) {
    const world = game.world;
    const openTop = !world.solid(tx, ty - 1) && world.get(tx, ty - 1) !== LAVA;
    const openBottom = !world.solid(tx, ty + 1);
    const openLeft = !world.solid(tx - 1, ty);
    const openRight = !world.solid(tx + 1, ty);
    if (openTop) {
      ctx.fillStyle = 'rgba(255,255,255,0.19)';
      ctx.fillRect(px, py, TILE, 1);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(px, py + 1, TILE, 3);
    }
    if (openBottom) {
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.fillRect(px, py + TILE - 2, TILE, 2);
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.fillRect(px, py + TILE - 6, TILE, 4);
    }
    if (openLeft) {
      ctx.fillStyle = 'rgba(255,255,255,0.09)';
      ctx.fillRect(px, py, 2, TILE);
    }
    if (openRight) {
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.fillRect(px + TILE - 2, py, 2, TILE);
    }
    if (openBottom || openRight) {
      ctx.fillStyle = 'rgba(6,10,18,0.3)';
      if (openBottom) ctx.fillRect(px, py + TILE - 1, TILE, 1);
      if (openRight) ctx.fillRect(px + TILE - 1, py, 1, TILE);
    }
  }

  /** A four-point sparkle that pulses and turns. Small, but it is what makes ore read as alive. */
  function drawSparkle(x, y, size, clock, phase) {
    const t = clock * 2.4 + phase * 9;
    const pulse = 0.5 + 0.5 * Math.sin(t);
    const length = size * (1.2 + pulse * 2.2);
    ctx.strokeStyle = `rgba(255,255,255,${0.25 + pulse * 0.6})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x - length, y);
    ctx.lineTo(x + length, y);
    ctx.moveTo(x, y - length);
    ctx.lineTo(x, y + length);
    ctx.stroke();
    if (pulse > 0.72) {
      ctx.fillStyle = `rgba(255,255,255,${0.4 + pulse * 0.4})`;
      ctx.fillRect(x - 1, y - 1, 2, 2);
    }
  }

  /** A wall torch: bracket, handle, and a flame that leans with its own phase. */
  function drawTorch(px, py, clock, tx, ty) {
    const sway = Math.sin(clock * 7 + hash01(tx, ty, 3) * 9) * 1.8;
    const cx = px + TILE / 2;
    ctx.fillStyle = '#3a2a1c';
    ctx.fillRect(cx - 2, py + TILE - 12, 4, 10);
    ctx.fillStyle = '#8a5a2c';
    ctx.fillRect(cx - 1, py + TILE - 13, 2, 10);
    ctx.strokeStyle = '#5c4224';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx - 5, py + TILE - 4);
    ctx.lineTo(cx + 5, py + TILE - 6);
    ctx.stroke();
    const flame = ctx.createRadialGradient(cx, py + TILE - 15, 1, cx, py + TILE - 15, 11);
    flame.addColorStop(0, 'rgba(255,244,196,0.95)');
    flame.addColorStop(0.4, 'rgba(255,180,80,0.7)');
    flame.addColorStop(1, 'rgba(255,110,30,0)');
    ctx.fillStyle = flame;
    ctx.fillRect(cx - 12, py + TILE - 27, 24, 24);
    ctx.fillStyle = '#ffc46a';
    ctx.beginPath();
    ctx.moveTo(cx + sway * 0.3, py + TILE - 24);
    ctx.quadraticCurveTo(cx + 5 + sway, py + TILE - 16, cx, py + TILE - 12);
    ctx.quadraticCurveTo(cx - 5 + sway, py + TILE - 16, cx + sway * 0.3, py + TILE - 24);
    ctx.fill();
    ctx.fillStyle = '#fff4ca';
    ctx.beginPath();
    ctx.arc(cx + sway * 0.2, py + TILE - 16, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  /** A ladder: two stiles and three rungs, drawn dark so it reads against cave rock. */
  function drawLadder(px, py) {
    ctx.fillStyle = 'rgba(14,10,8,0.25)';
    ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
    ctx.strokeStyle = '#6b4a2b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(px + 5, py + 1);
    ctx.lineTo(px + 5, py + TILE - 1);
    ctx.moveTo(px + TILE - 5, py + 1);
    ctx.lineTo(px + TILE - 5, py + TILE - 1);
    ctx.stroke();
    ctx.strokeStyle = '#a8794a';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i += 1) {
      const ry = py + 5 + i * 7;
      ctx.beginPath();
      ctx.moveTo(px + 5, ry);
      ctx.lineTo(px + TILE - 5, ry);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(px + 4, py + 2, 1, TILE - 4);
  }

  /** A gem lantern: a caged crystal that breathes, brighter than a torch and colder. */
  function drawLantern(px, py, clock, tx, ty) {
    const pulse = 0.5 + 0.5 * Math.sin(clock * 2.1 + hash01(tx, ty, 7) * 6);
    const cx = px + TILE / 2;
    const cy = py + TILE / 2;
    const halo = ctx.createRadialGradient(cx, cy, 2, cx, cy, 15 + pulse * 4);
    halo.addColorStop(0, `rgba(180,255,255,${0.5 + pulse * 0.25})`);
    halo.addColorStop(1, 'rgba(60,200,220,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(px - 8, py - 8, TILE + 16, TILE + 16);
    ctx.strokeStyle = '#9fb4c4';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx, py + 1);
    ctx.lineTo(cx, py + 5);
    ctx.stroke();
    ctx.fillStyle = '#1d3b44';
    ctx.fillRect(cx - 7, py + 5, 14, 15);
    ctx.strokeStyle = '#7ef3ff';
    ctx.lineWidth = 1;
    ctx.strokeRect(cx - 6.5, py + 5.5, 13, 14);
    ctx.save();
    ctx.translate(cx, cy + 1);
    ctx.rotate(Math.PI / 4 + Math.sin(clock * 1.3) * 0.12);
    ctx.fillStyle = '#a9ffff';
    ctx.fillRect(-4, -4, 8, 8);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-1.4, -1.4, 2.8, 2.8);
    ctx.restore();
    ctx.fillStyle = 'rgba(20,44,52,0.9)';
    ctx.fillRect(cx - 8, py + 19, 16, 2);
  }

  /** Magma: a dark crust over a moving orange core, with a pulse that is slower than lava's. */
  function drawMagma(px, py, clock, tx, ty) {
    const beat = 0.5 + 0.5 * Math.sin(clock * 1.3 + tx * 0.3 + ty * 0.2);
    const grad = ctx.createLinearGradient(px, py, px + TILE, py + TILE);
    grad.addColorStop(0, '#4d1a0e');
    grad.addColorStop(0.45, `rgb(${140 + beat * 70},${52 + beat * 20},${22})`);
    grad.addColorStop(1, '#2a0d08');
    ctx.fillStyle = grad;
    ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = `rgba(255,${150 + beat * 70},80,${0.5 + beat * 0.4})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(px + 4, py + 6 + hash01(tx, ty, 5) * 4);
    ctx.lineTo(px + 10, py + 12);
    ctx.lineTo(px + 8, py + TILE - 4);
    ctx.moveTo(px + 10, py + 12);
    ctx.lineTo(px + TILE - 4, py + 9);
    ctx.moveTo(px + TILE - 4, py + 9);
    ctx.lineTo(px + TILE - 6, py + TILE - 5);
    ctx.stroke();
    ctx.fillStyle = `rgba(255,190,110,${0.12 + beat * 0.1})`;
    ctx.fillRect(px, py, TILE, 2);
  }

  /**
   * A gem tile: dark socket, glowing halo, a diamond core and a twinkling star. The star's phase is
   * seeded per tile so a vein sparkles in a scatter rather than in lockstep.
   */
  function drawGemTile(tx, ty, px, py, rare, clock, seed) {
    const pulse = 0.5 + 0.5 * Math.sin(clock * 3.2 + hash01(tx, ty, seed) * 7);
    const cx = px + TILE / 2;
    const cy = py + TILE / 2;
    const outer = rare ? '#e264f0' : '#43e0e0';
    const inner = rare ? '#ffd0ff' : '#d8ffff';

    const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, TILE * (1.15 + pulse * 0.2));
    glow.addColorStop(0, rare ? 'rgba(226,100,240,0.62)' : 'rgba(67,224,224,0.6)');
    glow.addColorStop(0.55, rare ? 'rgba(160,60,220,0.22)' : 'rgba(40,170,190,0.2)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(px - TILE, py - TILE, TILE * 3, TILE * 3);

    ctx.fillStyle = rare ? '#291430' : '#0f2b32';
    ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
    ctx.strokeStyle = shade(outer, 0.55, 0.8);
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 3.5, py + 3.5, TILE - 7, TILE - 7);

    // The core turns a little: a diamond that rocks instead of spinning reads as a crystal.
    const angle = Math.sin(clock * 1.6 + hash01(tx, ty, seed) * 6) * 0.25;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI / 4 + angle);
    ctx.fillStyle = outer;
    ctx.fillRect(-6, -6, 12, 12);
    ctx.fillStyle = inner;
    ctx.fillRect(-2.5, -2.5, 5, 5);
    ctx.restore();

    // Sparkle star, brightest on the beat.
    const star = 7 + pulse * 6;
    ctx.strokeStyle = `rgba(255,255,255,${0.3 + pulse * 0.55})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - star, cy);
    ctx.lineTo(cx + star, cy);
    ctx.moveTo(cx, cy - star);
    ctx.lineTo(cx, cy + star);
    ctx.stroke();
    ctx.fillStyle = `rgba(255,255,255,${0.5 * pulse})`;
    ctx.fillRect(cx - 1, cy - 1, 2, 2);
  }

  function drawLava(tx, ty, px, py, clock) {
    const wave = Math.sin(clock * 2.4 + tx * 0.7) * 3 + Math.sin(clock * 4.1 + ty) * 2;
    ctx.fillStyle = '#591508';
    ctx.fillRect(px, py, TILE, TILE);
    const grad = ctx.createLinearGradient(px, py + wave, px, py + TILE);
    grad.addColorStop(0, '#ffb347');
    grad.addColorStop(0.32, '#ef6a1b');
    grad.addColorStop(1, '#a52509');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(px, py + 5 + wave);
    for (let i = 0; i <= 4; i += 1) {
      ctx.lineTo(px + i * (TILE / 4), py + 4 + Math.sin(clock * 3 + tx * 1.3 + i) * 2.5 + wave * 0.4);
    }
    ctx.lineTo(px + TILE, py + TILE);
    ctx.lineTo(px, py + TILE);
    ctx.closePath();
    ctx.fill();
    const bubble = (clock * 0.7 + hash01(tx, ty, 4)) % 1;
    ctx.fillStyle = `rgba(255,226,140,${0.25 + bubble * 0.5})`;
    ctx.beginPath();
    ctx.arc(px + 5 + hash01(tx, ty, 7) * 14, py + TILE - 3 - bubble * 11, 1.4 + bubble * 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,160,60,0.18)';
    ctx.fillRect(px - 2, py - 2, TILE + 4, TILE + 4);
  }

  function drawSpike(tx, ty, px, py) {
    for (let i = 0; i < 3; i += 1) {
      const cx = px + 3 + i * 8;
      const w = 4 + (i % 2) * 2;
      const drop = 13 + ((tx + i * 5) % 7);
      const grad = ctx.createLinearGradient(cx, py, cx, py + drop);
      grad.addColorStop(0, '#3b2a54');
      grad.addColorStop(0.55, '#6a4f94');
      grad.addColorStop(1, '#ded2ff');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(cx - w, py);
      ctx.lineTo(cx, py + drop);
      ctx.lineTo(cx + w, py);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(155,120,230,0.16)';
    ctx.beginPath();
    ctx.arc(px + TILE / 2, py + 10, 14, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawFruit(tx, ty, px, py, clock) {
    const bob = Math.sin(clock * 2 + hash01(tx, ty, 3) * 6) * 1.5;
    const cx = px + TILE / 2;
    const cy = py + TILE / 2 + bob;
    const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, 18);
    glow.addColorStop(0, 'rgba(110,230,255,0.5)');
    glow.addColorStop(1, 'rgba(60,150,220,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - 18, cy - 18, 36, 36);
    ctx.strokeStyle = '#2d8ac4';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy + 3);
    ctx.lineTo(cx - 2, py + 3);
    ctx.stroke();
    ctx.fillStyle = '#74e3ff';
    ctx.beginPath();
    ctx.arc(cx, cy + 2, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#bff8ff';
    ctx.beginPath();
    ctx.arc(cx - 1.4, cy, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  /** A flower or a clump of thistle: stem, leaves, and a head that leans with the clock. */
  function drawDecor(tx, ty, px, py, id, clock, seed) {
    const base = py + TILE - 1;
    const sway = Math.sin(clock * 1.6 + hash01(tx, ty, seed) * 6.3) * 1.4;
    const lean = sway + (hash01(tx + 3, ty, seed) - 0.5) * 2;
    const midX = px + TILE / 2;
    ctx.save();
    ctx.lineCap = 'round';

    if (id === TALLGRASS) {
      for (let i = 0; i < 4; i += 1) {
        const off = (i - 1.5) * 4.2;
        const height = 9 + Math.floor(hash01(tx + i, ty, seed) * 8);
        ctx.strokeStyle = i % 2 ? '#3f8a4a' : '#57a860';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(midX + off, base);
        ctx.quadraticCurveTo(midX + off + lean * 0.6, base - height * 0.6, midX + off + lean, base - height);
        ctx.stroke();
        if (i % 2 === 0) {
          ctx.fillStyle = '#2f6f3e';
          ctx.beginPath();
          ctx.moveTo(midX + off, base - 5);
          ctx.lineTo(midX + off - 4, base - 9);
          ctx.lineTo(midX + off + 1, base - 8);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.restore();
      return;
    }

    const height = 11 + Math.floor(hash01(tx, ty + 5, seed) * 5);
    ctx.strokeStyle = '#3c8a4c';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(midX, base);
    ctx.quadraticCurveTo(midX + lean * 0.5, base - height * 0.55, midX + lean, base - height);
    ctx.stroke();

    ctx.fillStyle = '#3f8a4f';
    ctx.beginPath();
    ctx.ellipse(midX - 4, base - 5, 3.4, 1.7, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(midX + 4, base - 7, 3.2, 1.6, 0.5, 0, Math.PI * 2);
    ctx.fill();

    const hx = midX + lean;
    const hy = base - height;
    const petal = hash01(tx, ty + 9, seed) > 0.5 ? '#ff9de2' : '#ffe58a';
    ctx.fillStyle = petal;
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2 + clock * 0.15;
      ctx.beginPath();
      ctx.ellipse(hx + Math.cos(a) * 2.6, hy + Math.sin(a) * 2.6, 2.3, 1.5, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#fff6c8';
    ctx.beginPath();
    ctx.arc(hx, hy, 1.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(255,220,140,${0.12 + 0.08 * Math.sin(clock * 2 + tx)})`;
    ctx.beginPath();
    ctx.arc(hx, hy, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ------------------------------------------------------------------ portal
  function drawPortal(game, clock) {
    const p = game.portal;
    if (!p) return;
    const cx = p.x * TILE - game.camera.x;
    const top = p.y * TILE - game.camera.y;
    const w = p.width * TILE;
    const h = p.height * TILE;
    const active = game.portalOpen;
    const pulse = 0.5 + 0.5 * Math.sin(clock * 2.8);

    if (active) {
      const beam = ctx.createLinearGradient(0, top - VIEW.height, 0, top + h + 300);
      beam.addColorStop(0, 'rgba(80,240,255,0)');
      beam.addColorStop(0.45, `rgba(80,240,255,${0.07 + pulse * 0.04})`);
      beam.addColorStop(0.7, `rgba(180,255,255,${0.14 + pulse * 0.05})`);
      beam.addColorStop(1, 'rgba(80,240,255,0)');
      ctx.fillStyle = beam;
      ctx.fillRect(cx - w * 1.8, top - VIEW.height, w * 3.6, h + VIEW.height + 300);
    }

    ctx.fillStyle = active ? '#23464f' : '#1f2230';
    roundRect(ctx, cx - w / 2 - 8, top - 4, 8, h + 16, 3);
    ctx.fill();
    roundRect(ctx, cx + w / 2, top - 4, 8, h + 16, 3);
    ctx.fill();

    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i < 4; i += 1) {
        ctx.fillStyle = active
          ? `rgba(120,255,250,${0.35 + pulse * 0.4})`
          : `rgba(90,110,140,${0.2 + pulse * 0.1})`;
        ctx.fillRect(cx + side * (w / 2 + 3), top + 12 + i * (h / 4), 2, 6);
      }
    }

    if (!active) {
      ctx.fillStyle = 'rgba(13,17,32,0.82)';
      ctx.beginPath();
      ctx.ellipse(cx, top + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.setLineDash([5, 6]);
      ctx.strokeStyle = `rgba(100,130,165,${0.35 + pulse * 0.15})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(cx, top + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(170,200,225,0.4)';
      ctx.font = '9px "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('12 GEMS', cx, top + h / 2 + 3);
      ctx.textAlign = 'left';
      return;
    }

    const glow = ctx.createRadialGradient(cx, top + h / 2, 4, cx, top + h / 2, w * 1.35);
    glow.addColorStop(0, 'rgba(190,255,255,0.55)');
    glow.addColorStop(0.45, 'rgba(70,220,255,0.28)');
    glow.addColorStop(1, 'rgba(40,140,220,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - w * 1.5, top - 30, w * 3, h + 60);

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, top + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
    ctx.clip();
    const swirl = ctx.createLinearGradient(cx - w / 2, top, cx + w / 2, top + h);
    swirl.addColorStop(0, '#103a58');
    swirl.addColorStop(0.5, '#2fe4e8');
    swirl.addColorStop(1, '#9bffff');
    ctx.fillStyle = swirl;
    ctx.fillRect(cx - w / 2, top, w, h);
    for (let i = 0; i < 7; i += 1) {
      const a = clock * 1.4 + (i / 7) * Math.PI * 2;
      const ex = cx + Math.cos(a) * w * 0.26;
      const ey = top + h / 2 + Math.sin(a) * h * 0.34;
      ctx.fillStyle = `rgba(220,255,255,${0.25 + 0.35 * (0.5 + 0.5 * Math.sin(a * 2))})`;
      ctx.beginPath();
      ctx.ellipse(ex, ey, 2.5, 7, a, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 12; i += 1) {
      const a = clock * 0.7 + i * 2.1;
      const radius = 0.3 + (i % 5) * 0.13;
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.fillRect(cx + Math.cos(a) * w * radius * 0.8, top + h / 2 + Math.sin(a * 1.3) * h * radius * 0.65, 1.5, 1.5);
    }
    ctx.restore();

    ctx.strokeStyle = `rgba(220,255,255,${0.65 + pulse * 0.3})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(cx, top + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // ------------------------------------------------------------------ atmosphere
  function drawCaveDarkness(game) {
    const p = game.player;
    const tx = Math.floor(p.x + p.width / 2);
    const surface = game.worldData.surface[Math.max(0, Math.min(game.worldData.surface.length - 1, tx))];
    if (p.y < surface + 2) return;
    const px = (p.x + p.width / 2) * TILE - game.camera.x;
    const py = (p.y + p.height / 2) * TILE - game.camera.y;
    const dark = ctx.createRadialGradient(px, py, 60, px, py, 560);
    dark.addColorStop(0, 'rgba(4,8,18,0)');
    dark.addColorStop(0.45, 'rgba(4,8,18,0.1)');
    dark.addColorStop(0.78, 'rgba(4,8,18,0.32)');
    dark.addColorStop(1, 'rgba(4,8,18,0.58)');
    ctx.fillStyle = dark;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }

  /**
   * Placed light. Every visible tile that carries a light radius — torches, gem lanterns, and the
   * magma itself — throws an additive radial gradient into the darkness. The falloff is a smooth
   * four-stop curve rather than a flat disc, and each source gets a small flicker so a wall of
   * torches never looks like a set of identical lamps.
   */
  function drawLights(game, clock) {
    const world = game.world;
    const cam = game.camera;
    const x0 = Math.max(0, Math.floor(cam.x / TILE) - 1);
    const x1 = Math.min(world.width - 1, Math.ceil((cam.x + VIEW.width) / TILE) + 1);
    const y0 = Math.max(0, Math.floor(cam.y / TILE) - 1);
    const y1 = Math.min(world.height - 1, Math.ceil((cam.y + VIEW.height) / TILE) + 1);
    const lit = [];

    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const def = BLOCKS[world.get(x, y)];
        if (!def) continue;
        if (def.light > 0) lit.push({ x, y, radius: def.light, kind: def.id });
        else if (def.id === MAGMA) lit.push({ x, y, radius: 1.5, kind: MAGMA });
      }
    }
    if (lit.length === 0) return;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const light of lit) {
      const cx = light.x * TILE - cam.x + TILE / 2;
      const cy = light.y * TILE - cam.y + TILE / 2;
      if (cx < -160 || cx > VIEW.width + 160 || cy < -160 || cy > VIEW.height + 160) continue;
      const phase = hash01(light.x, light.y, game.seed) * Math.PI * 2;
      const flicker = 1 + Math.sin(clock * 8.3 + phase) * 0.035 + Math.sin(clock * 3.1 + phase * 2) * 0.02;
      const radius = light.radius * TILE * flicker;
      const warm = light.kind === TORCH;
      const gem = light.kind === LANTERN;
      const core = gem ? 'rgba(170,250,255,0.5)' : warm ? 'rgba(255,206,140,0.55)' : 'rgba(255,120,50,0.4)';
      const mid = gem ? 'rgba(60,200,230,0.16)' : warm ? 'rgba(255,150,70,0.2)' : 'rgba(230,70,20,0.14)';
      const halo = ctx.createRadialGradient(cx, cy, 1, cx, cy, radius);
      halo.addColorStop(0, core);
      halo.addColorStop(0.28, gem ? 'rgba(120,226,246,0.2)' : warm ? 'rgba(255,170,90,0.24)' : 'rgba(240,90,30,0.16)');
      halo.addColorStop(0.62, mid);
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    }
    ctx.restore();
  }

  /**
   * The day-night cycle as a light: a cool wash that deepens toward the small hours, plus a warm
   * band at dawn and dusk. Applied to the world only, before the HUD, so the interface stays legible.
   */
  function drawDayNightTint(game) {
    const light = daylightOf(game.dayTime % 1);
    const night = 1 - light;
    if (night > 0.01) {
      ctx.fillStyle = `rgba(14,22,58,${0.3 * night})`;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
    const twilight = Math.max(0, 1 - Math.abs(sunHeight(game.dayTime % 1)) * 3.4);
    if (twilight > 0.02) {
      ctx.fillStyle = `rgba(255,140,80,${0.07 * twilight})`;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
  }

  /**
   * The lens pass: a vignette that pulls the corners down, then a film-grain sheet on top. V turns
   * both off for a clean capture; the HUD is drawn after this, so the interface stays crisp.
   */
  function drawOverlay(game, clock) {
    if (game.fxOverlay === false) return;

    const v = ctx.createRadialGradient(
      VIEW.width / 2,
      VIEW.height / 2,
      VIEW.height * 0.46,
      VIEW.width / 2,
      VIEW.height / 2,
      VIEW.width * 0.76,
    );
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(0.62, 'rgba(4,8,16,0.08)');
    v.addColorStop(1, 'rgba(2,5,12,0.26)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);

    const sheet = grainSheets[Math.floor(clock * 18) % grainSheets.length];
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    for (const dot of sheet.light) ctx.fillRect(dot[0], dot[1], dot[2], dot[2]);
    ctx.fillStyle = 'rgba(0,0,0,0.055)';
    for (const dot of sheet.dark) ctx.fillRect(dot[0], dot[1], dot[2], dot[2]);
  }

  // ------------------------------------------------------------------ player
  function drawPlayer(game, clock) {
    const p = game.player;
    const cx = (p.x + p.width / 2) * TILE - game.camera.x;
    const cy = (p.y + p.height / 2) * TILE - game.camera.y;
    const w = p.width * TILE;
    const h = p.height * TILE;
    const moving = Math.abs(p.vx) > 0.4 && p.onGround;
    const bob = moving ? Math.sin(p.walkPhase * 3.6) * 1.3 : Math.sin(clock * 2.2) * 0.5;
    const stride = moving ? Math.sin(p.walkPhase * 3.6) * 4 : 0;

    ctx.save();
    ctx.translate(cx, cy);
    // Flip the whole robot with gravity, so its boots always point at the floor it stands on.
    ctx.scale(1, p.gravityDir);
    ctx.translate(0, bob);

    const left = -w / 2;
    const top = -h / 2;

    const bootGlow = p.gravityDir > 0 ? top + h + 2 : top - 2;
    const thruster = ctx.createRadialGradient(0, bootGlow, 1, 0, bootGlow, 10);
    thruster.addColorStop(0, 'rgba(120,240,255,0.32)');
    thruster.addColorStop(1, 'rgba(120,240,255,0)');
    ctx.fillStyle = thruster;
    ctx.fillRect(-12, bootGlow - 10, 24, 20);

    // Backpack and its lamp.
    ctx.fillStyle = '#49525f';
    roundRect(ctx, left - 4, top + 14, 5, h * 0.42, 2);
    ctx.fill();
    ctx.fillStyle = '#7ef3ff';
    ctx.fillRect(left - 3, top + 19, 2, 4);

    // Legs and boots.
    ctx.strokeStyle = '#59616b';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4, top + h - 16);
    ctx.lineTo(-4 + stride, top + h - 5);
    ctx.moveTo(4, top + h - 16);
    ctx.lineTo(4 - stride, top + h - 5);
    ctx.stroke();
    ctx.fillStyle = '#e58a3a';
    ctx.fillRect(-7 + stride, top + h - 6, 6, 5);
    ctx.fillRect(1 - stride, top + h - 6, 6, 5);

    // Torso with a chest panel.
    ctx.fillStyle = '#dfe4d8';
    roundRect(ctx, left + 1, top + 10, w - 2, h - 21, 3);
    ctx.fill();
    ctx.fillStyle = '#39424c';
    ctx.fillRect(left + 3, top + 14, w - 6, 7);
    ctx.fillStyle = '#6ef1ff';
    ctx.fillRect(left + 4.5, top + 16, 3, 3);
    ctx.fillStyle = '#ff9d4a';
    ctx.fillRect(left + 9, top + 16, 3, 3);
    ctx.fillStyle = '#aab3a8';
    ctx.fillRect(left + 1, top + h - 15, w - 2, 3);

    // Arms: one hangs, one swings the pickaxe.
    ctx.strokeStyle = '#bfc6b9';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(left + 1, top + 17);
    ctx.lineTo(left - 3, top + 24);
    ctx.stroke();

    const swing = p.mineSwing > 0 ? Math.sin(clock * 18) * 0.9 - 0.5 : -0.15;
    ctx.save();
    ctx.translate(left + w - 1, top + 18);
    ctx.rotate(swing * p.facing);
    ctx.strokeStyle = '#bfc6b9';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(6, 6);
    ctx.stroke();
    ctx.strokeStyle = '#8a5a36';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(5, 5);
    ctx.lineTo(13, -4);
    ctx.stroke();
    ctx.fillStyle = '#b9c3cc';
    ctx.beginPath();
    ctx.moveTo(10, -7);
    ctx.lineTo(17, -6);
    ctx.lineTo(15, -1);
    ctx.lineTo(9, -2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Helmet, visor, lamp, antenna.
    ctx.fillStyle = '#e8ecdf';
    roundRect(ctx, left + 2, top + 1, w - 4, 13, 3);
    ctx.fill();
    ctx.fillStyle = '#16212c';
    roundRect(ctx, left + 4, top + 4, w - 8, 6, 1.5);
    ctx.fill();
    ctx.fillStyle = '#73f6ff';
    ctx.fillRect(left + 5.5, top + 6, 2.2, 2.2);
    ctx.fillRect(left + 9.5, top + 6, 2.2, 2.2);
    ctx.fillStyle = '#ffd36b';
    ctx.fillRect(left + w - 6.5, top + 5, 1.6, 2);
    ctx.strokeStyle = '#8e98a6';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, top + 1);
    ctx.lineTo(0, top - 6);
    ctx.stroke();
    const antenna = 0.6 + 0.4 * Math.sin(clock * 4);
    ctx.fillStyle = `rgba(255,160,80,${antenna})`;
    ctx.beginPath();
    ctx.arc(0, top - 7, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(left + 3, top + 2, w - 7, 1);
    ctx.restore();

    if (game.mode === 'play' || game.mode === 'paused') {
      const lamp = ctx.createRadialGradient(cx, cy, 8, cx, cy, 95);
      lamp.addColorStop(0, 'rgba(180,240,255,0.08)');
      lamp.addColorStop(1, 'rgba(180,240,255,0)');
      ctx.fillStyle = lamp;
      ctx.fillRect(cx - 95, cy - 95, 190, 190);
    }
  }

  // ------------------------------------------------------------------ the twist's light show
  function drawFlipBurst(game) {
    const flash = game.flipFlash;
    if (!flash || flash <= 0) return;
    const p = game.player;
    const px = (p.x + p.width / 2) * TILE - game.camera.x;
    const py = (p.y + p.height / 2) * TILE - game.camera.y;
    const progress = 1 - Math.min(1, flash);
    const fade = 1 - progress;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const radius = 16 + progress * 148;

    ctx.strokeStyle = `rgba(120,252,255,${0.6 * fade})`;
    ctx.lineWidth = 1 + 4 * fade;
    ctx.beginPath();
    ctx.ellipse(px, py, radius, radius * 0.7, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = `rgba(255,157,226,${0.4 * fade})`;
    ctx.lineWidth = 1 + 2 * fade;
    ctx.beginPath();
    ctx.ellipse(px, py, radius * 0.58, radius * 0.4, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Streaks skewed along gravity, so the burst says which way the world now pulls.
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      const inner = 10 + progress * 70;
      const outer = inner + 8 + progress * 22;
      ctx.strokeStyle = `rgba(200,255,255,${0.34 * fade})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(px + Math.cos(a) * inner, py + Math.sin(a) * inner * 0.7 + p.gravityDir * progress * 26);
      ctx.lineTo(px + Math.cos(a) * outer, py + Math.sin(a) * outer * 0.7 + p.gravityDir * progress * 42);
      ctx.stroke();
    }

    const core = ctx.createRadialGradient(px, py, 2, px, py, 60 + progress * 50);
    core.addColorStop(0, `rgba(255,255,255,${0.5 * fade})`);
    core.addColorStop(0.4, `rgba(120,252,255,${0.22 * fade})`);
    core.addColorStop(1, 'rgba(120,252,255,0)');
    ctx.fillStyle = core;
    ctx.fillRect(px - 120, py - 120, 240, 240);
    ctx.restore();
  }

  /** On the ceiling, faint chevrons drift past the robot showing which way is "down" now. */
  function drawGravityTrail(game, clock) {
    const p = game.player;
    if (p.gravityDir !== -1) return;
    if (game.mode !== 'play' && game.mode !== 'paused') return;
    const cx = (p.x + p.width / 2) * TILE - game.camera.x;
    const cy = (p.y + p.height / 2) * TILE - game.camera.y;
    ctx.save();
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 3; i += 1) {
      const t = (clock * 0.7 + i / 3) % 1;
      const y = cy + 26 + t * 46;
      ctx.strokeStyle = `rgba(255,157,226,${(1 - t) * 0.3})`;
      ctx.beginPath();
      ctx.moveTo(cx - 9, y);
      ctx.lineTo(cx, y - 6);
      ctx.lineTo(cx + 9, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ------------------------------------------------------------------ aim and particles
  function drawAim(game, mouse, clock) {
    if (game.mode !== 'play' && game.mode !== 'paused') return;
    const { aim } = game;
    if (aim.tileX < 0) return;
    const px = aim.tileX * TILE - game.camera.x;
    const py = aim.tileY * TILE - game.camera.y;
    const color = !aim.inReach
      ? 'rgba(255,130,110,0.6)'
      : aim.canMine
        ? 'rgba(160,255,240,0.7)'
        : 'rgba(210,230,255,0.42)';

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    const arm = 5;
    ctx.beginPath();
    ctx.moveTo(px + 1, py + arm);
    ctx.lineTo(px + 1, py + 1);
    ctx.lineTo(px + arm, py + 1);
    ctx.moveTo(px + TILE - arm, py + 1);
    ctx.lineTo(px + TILE - 1, py + 1);
    ctx.lineTo(px + TILE - 1, py + arm);
    ctx.moveTo(px + 1, py + TILE - arm);
    ctx.lineTo(px + 1, py + TILE - 1);
    ctx.lineTo(px + arm, py + TILE - 1);
    ctx.moveTo(px + TILE - arm, py + TILE - 1);
    ctx.lineTo(px + TILE - 1, py + TILE - 1);
    ctx.lineTo(px + TILE - 1, py + TILE - arm);
    ctx.stroke();

    if (game.mining.progress > 0) {
      const progress = game.mining.progress;
      ctx.fillStyle = 'rgba(10,16,24,0.35)';
      ctx.fillRect(px, py, TILE, TILE);
      ctx.strokeStyle = 'rgba(220,255,255,0.85)';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 4; i += 1) {
        const a = i * 1.7 + 0.4;
        const reach = TILE * 0.25 + progress * TILE * 0.22;
        ctx.beginPath();
        ctx.moveTo(px + TILE / 2, py + TILE / 2);
        ctx.lineTo(px + TILE / 2 + Math.cos(a) * reach, py + TILE / 2 + Math.sin(a) * reach);
        ctx.stroke();
      }
      ctx.strokeStyle = `rgba(120,255,240,${0.5 + 0.3 * Math.sin(clock * 12)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px + TILE / 2, py + TILE / 2, TILE * 0.72, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
      ctx.stroke();
    }

    ctx.strokeStyle = aim.inReach ? 'rgba(230,250,255,0.8)' : 'rgba(255,150,130,0.7)';
    const mx = mouse.x;
    const my = mouse.y;
    ctx.beginPath();
    ctx.moveTo(mx - 7, my);
    ctx.lineTo(mx - 2, my);
    ctx.moveTo(mx + 2, my);
    ctx.lineTo(mx + 7, my);
    ctx.moveTo(mx, my - 7);
    ctx.lineTo(mx, my - 2);
    ctx.moveTo(mx, my + 2);
    ctx.lineTo(mx, my + 7);
    ctx.stroke();
    ctx.restore();
  }

  function drawEffects(game) {
    const cam = game.camera;
    for (const p of game.effects.particles) {
      const px = p.x * TILE - cam.x;
      const py = p.y * TILE - cam.y;
      if (px < -20 || px > VIEW.width + 20 || py < -20 || py > VIEW.height + 20) continue;
      const alpha = Math.max(0, Math.min(1, p.life / Math.max(0.001, p.maxLife)));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(px, py);
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.color;
      const size = Math.max(1, p.size * TILE);
      ctx.fillRect(-size / 2, -size / 2, size, size);
      ctx.restore();
    }
    for (const f of game.effects.floaters) {
      const alpha = Math.max(0, Math.min(1, f.life / f.maxLife));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = f.color;
      ctx.font = 'bold 11px "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0,0,0,0.8)';
      ctx.shadowBlur = 4;
      ctx.fillText(f.text, f.x * TILE - cam.x, f.y * TILE - cam.y);
      ctx.restore();
    }
  }

  return { draw, ctx };
}

export { roundRect, shade, mix, daylightOf };
