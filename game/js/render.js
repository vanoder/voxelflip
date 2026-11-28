// Canvas painting for VOXELFLIP. Everything is drawn in code: the sky changes with the day clock,
// four mountain bands and two cloud layers parallax behind the terrain, every solid tile gets
// bevels, texture and directional face shading, turf decorations sway, gems and lava are animated,
// the crystal cavern glitters in the dark, the robot is a little box-built miner, and the portal is
// a ring of live light. A gentle vignette closes the frame without swallowing the corners.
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
  LAVA,
  MOSS,
  RARE,
  SPIKE,
  STONE,
  TALLGRASS,
  TILE,
  VIEW,
} from './config.js';
import { hash01, ridged2 } from './noise.js';
import { drawHud } from './hud.js';
import { drawScreen } from './screens.js';

const colorCache = new Map();

function parseHex(hex) {
  if (colorCache.has(hex)) return colorCache.get(hex);
  let rgb;
  if (hex.startsWith('rgb')) {
    const parts = hex.match(/\d+/g) ?? ['0', '0', '0'];
    rgb = [Number(parts[0]), Number(parts[1]), Number(parts[2])];
  } else {
    const value = Number.parseInt(hex.slice(1), 16);
    rgb = [(value >> 16) & 255, (value >> 8) & 255, value & 255];
  }
  colorCache.set(hex, rgb);
  return rgb;
}

function shade(hex, factor, alpha = 1) {
  const key = `${hex}|${factor.toFixed(2)}|${alpha}`;
  const hit = colorCache.get(key);
  if (hit) return hit;
  const [r, g, b] = parseHex(hex);
  const out = `rgba(${Math.round(Math.min(255, r * factor))},${Math.round(Math.min(255, g * factor))},${Math.round(
    Math.min(255, b * factor),
  )},${alpha})`;
  colorCache.set(key, out);
  return out;
}

function mixHex(a, b, t) {
  const ca = parseHex(a);
  const cb = parseHex(b);
  const r = Math.round(ca[0] + (cb[0] - ca[0]) * t);
  const g = Math.round(ca[1] + (cb[1] - ca[1]) * t);
  const bl = Math.round(ca[2] + (cb[2] - ca[2]) * t);
  return `rgb(${r},${g},${bl})`;
}

function mixRgba(a, b, t, alpha) {
  const ca = parseHex(a);
  const cb = parseHex(b);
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

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  ctx.imageSmoothingEnabled = false;

  function draw(game, mouse) {
    const clock = game.mode === 'title' ? game.titleTime : game.time + 20;
    drawBackground(game, clock);

    const shakeAmount = game.shake > 0 ? game.shake * 11 : 0;
    const sx = Math.sin(clock * 91) * shakeAmount;
    const sy = Math.cos(clock * 77) * shakeAmount;
    ctx.save();
    ctx.translate(sx, sy);
    drawTiles(game, clock);
    drawPortal(game, clock);
    drawCaveDarkness(game);
    drawAim(game, mouse, clock);
    drawPlayer(game, clock);
    drawFlipBurst(game);
    drawGravityPull(game, clock);
    drawEffects(game);
    ctx.restore();

    drawVignette();
    if (game.mode === 'play' || game.mode === 'paused') drawHud(ctx, game, clock);
    drawScreen(ctx, game, clock);
  }

  // ------------------------------------------------------------------ sky and distance
  function drawBackground(game, clock) {
    const phase = game.dayTime % 1;
    const sunAlt = Math.sin((phase - 0.25) * Math.PI * 2);
    const day = Math.max(0, Math.min(1, (sunAlt + 0.22) / 0.92));
    const twilight = Math.max(0, 1 - Math.abs(sunAlt) * 3.4);
    const top = mixHex(mixHex('#070b1d', '#2b78b6', day), '#b25540', twilight * 0.42);
    const low = mixHex(mixHex('#141c39', '#8dd3ea', day), '#ffb066', twilight * 0.5);
    const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    grad.addColorStop(0, top);
    grad.addColorStop(0.62, low);
    grad.addColorStop(1, mixHex(low, '#1a2140', 0.35));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);

    drawStars(game, phase, day);
    drawOrb(game, phase, day);
    drawClouds(game, day, clock);

    const surfaceAtCenter = game.worldData.surface[
      Math.max(0, Math.min(game.worldData.surface.length - 1, Math.round((game.camera.x + VIEW.width / 2) / TILE)))
    ];
    const horizon = surfaceAtCenter * TILE - game.camera.y;
    drawSkyDebris(game, horizon, day, clock);
    drawMountains(game, horizon, day, twilight);

    if (horizon < VIEW.height) {
      const dark = ctx.createLinearGradient(0, Math.max(0, horizon - 10), 0, VIEW.height);
      dark.addColorStop(0, 'rgba(14,19,34,0)');
      dark.addColorStop(0.13, 'rgba(17,23,41,0.76)');
      dark.addColorStop(0.45, 'rgba(11,16,31,0.9)');
      dark.addColorStop(1, 'rgba(7,11,22,0.96)');
      ctx.fillStyle = dark;
      ctx.fillRect(0, Math.max(0, horizon - 10), VIEW.width, VIEW.height - Math.max(0, horizon - 10));
      drawCaveWalls(game, horizon, clock);

      // faint strata so the dark underground is not a dead flat colour
      ctx.save();
      for (let i = 0; i < 9; i += 1) {
        const y = horizon + 80 + i * 92 - ((game.camera.y * 0.18) % 92);
        if (y < 0 || y > VIEW.height) continue;
        ctx.strokeStyle = `rgba(80,92,130,${0.035 + (i % 3) * 0.012})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = 0; x <= VIEW.width; x += 40) {
          ctx.lineTo(x, y + Math.sin(x * 0.01 + i) * 8);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    // A soft horizon haze where sky meets the hills.
    if (horizon > -80 && horizon < VIEW.height + 80) {
      const haze = ctx.createLinearGradient(0, horizon - 90, 0, horizon + 50);
      haze.addColorStop(0, 'rgba(255,255,255,0)');
      haze.addColorStop(0.55, `rgba(255,214,170,${0.1 * (1 - day) + 0.04})`);
      haze.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = haze;
      ctx.fillRect(0, horizon - 90, VIEW.width, 140);
    }
  }

  function drawSkyDebris(game, horizon, day, clock) {
    if (horizon < 260) return;
    const span = VIEW.width + 520;
    ctx.save();
    for (let i = 0; i < 5; i += 1) {
      const x = ((i * 317 - game.camera.x * 0.07 + Math.sin(clock * 0.05 + i) * 16) % span + span) % span - 260;
      const y = horizon - 300 - hash01(i, 41, game.seed) * 120 + Math.sin(clock * 0.16 + i * 2.1) * 4;
      const w = 34 + hash01(i, 42, game.seed) * 66;
      const h = 10 + hash01(i, 43, game.seed) * 20;
      const color = mixRgba('#1a2438', '#5a7e8e', day, 0.16 + hash01(i, 44, game.seed) * 0.12);
      ctx.fillStyle = color;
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
      ctx.fillStyle = mixRgba('#2a3b36', '#7a9c82', day, 0.12);
      ctx.fillRect(x - w / 2, y - 1, w, 2);
    }
    ctx.restore();
  }

  function drawCaveWalls(game, horizon, clock) {
    if (horizon >= VIEW.height - 20) return;
    ctx.save();
    const layers = [
      { offset: 104, amp: 34, color: 'rgba(30,40,64,0.5)', parallax: 0.18, seed: game.seed + 71 },
      { offset: 252, amp: 48, color: 'rgba(20,28,48,0.55)', parallax: 0.32, seed: game.seed + 93 },
    ];
    for (const layer of layers) {
      const base = horizon + layer.offset;
      if (base > VIEW.height + 80) continue;
      ctx.beginPath();
      ctx.moveTo(0, VIEW.height);
      for (let x = 0; x <= VIEW.width + 30; x += 30) {
        const wx = (x + game.camera.x * layer.parallax) / 180;
        const n = Math.sin(wx * 0.8 + layer.seed) * 0.45 + Math.sin(wx * 2.3 + 1.7) * 0.2 + hash01(Math.floor(wx * 2), layer.seed, 3) * 0.35;
        ctx.lineTo(x, base + n * layer.amp);
      }
      ctx.lineTo(VIEW.width, VIEW.height);
      ctx.closePath();
      ctx.fillStyle = layer.color;
      ctx.fill();
    }
    // Cave dust drifting in the dark.
    for (let i = 0; i < 46; i += 1) {
      const span = VIEW.height - Math.max(0, horizon) + 120;
      if (span <= 0) break;
      const x = (hash01(i, 22, game.seed) * (VIEW.width + 120) + Math.sin(clock * 0.25 + i) * 18 - game.camera.x * 0.06) % (VIEW.width + 120);
      const y = Math.max(0, horizon) + ((hash01(i, 33, game.seed) * span + Math.sin(clock * 0.18 + i * 2) * 12) % span);
      const alpha = 0.08 + 0.12 * (0.5 + 0.5 * Math.sin(clock * 1.4 + i));
      ctx.fillStyle = `rgba(150,205,230,${alpha})`;
      ctx.fillRect(x, y, 1.5, 1.5);
    }
    ctx.restore();
  }

  function drawStars(game, phase, day) {
    const alpha = Math.max(0, 1 - day * 1.7);
    if (alpha <= 0.01) return;
    ctx.save();
    const drift = game.camera.x * 0.02;
    for (let i = 0; i < 95; i += 1) {
      const x = (hash01(i, 4, game.seed) * (VIEW.width + 200) - drift + 200) % (VIEW.width + 200);
      const y = hash01(i, 9, game.seed) * VIEW.height * 0.62;
      const twinkle = 0.55 + 0.45 * Math.sin(game.titleTime * 2.4 + i * 1.7);
      const size = hash01(i, 13, game.seed) > 0.9 ? 2 : 1;
      ctx.fillStyle = `rgba(220,236,255,${alpha * twinkle * (0.35 + hash01(i, 2, game.seed) * 0.55)})`;
      ctx.fillRect(x, y, size, size);
      if (size === 2) {
        ctx.fillStyle = `rgba(180,220,255,${alpha * twinkle * 0.22})`;
        ctx.fillRect(x - 2, y + 0.5, 6, 1);
        ctx.fillRect(x + 0.5, y - 2, 1, 6);
      }
    }
    ctx.restore();
  }

  function drawOrb(game, phase, day) {
    const isDay = phase >= 0.25 && phase <= 0.75;
    const p = isDay ? (phase - 0.25) / 0.5 : ((phase - 0.75 + 1) % 1) / 0.5;
    const x = 90 + p * (VIEW.width - 180) - game.camera.x * 0.01;
    const y = 330 - Math.sin(p * Math.PI) * 240 - game.camera.y * 0.015;
    if (isDay) {
      const glow = ctx.createRadialGradient(x, y, 6, x, y, 80);
      glow.addColorStop(0, 'rgba(255,247,190,0.85)');
      glow.addColorStop(0.18, 'rgba(255,217,120,0.35)');
      glow.addColorStop(1, 'rgba(255,200,90,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - 90, y - 90, 180, 180);
      ctx.fillStyle = '#fff3b0';
      ctx.beginPath();
      ctx.arc(x, y, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.arc(x - 7, y - 7, 9, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const glow = ctx.createRadialGradient(x, y, 5, x, y, 70);
      glow.addColorStop(0, 'rgba(220,232,255,0.35)');
      glow.addColorStop(1, 'rgba(150,180,255,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - 80, y - 80, 160, 160);
      ctx.fillStyle = '#dfe9ff';
      ctx.beginPath();
      ctx.arc(x, y, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(130,150,200,0.45)';
      ctx.beginPath();
      ctx.arc(x + 6, y - 4, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#dfe9ff';
      ctx.beginPath();
      ctx.arc(x - 3, y + 4, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawClouds(game, day, clock) {
    ctx.save();
    for (let i = 0; i < 8; i += 1) {
      const speed = 3 + hash01(i, 8, game.seed) * 3;
      const span = VIEW.width + 420;
      const x = ((i * 231 + clock * speed - game.camera.x * 0.07) % span + span) % span - 210;
      const y = 70 + hash01(i, 6, game.seed) * 220 - game.camera.y * 0.035;
      const w = 80 + hash01(i, 5, game.seed) * 100;
      const h = 15 + hash01(i, 7, game.seed) * 15;
      const alpha = 0.1 + day * 0.16;
      ctx.fillStyle = `rgba(232,244,255,${alpha})`;
      roundRect(ctx, x - w / 2, y - h / 2, w, h + 6, 10);
      ctx.fill();
      roundRect(ctx, x - w * 0.28, y - h * 0.9, w * 0.5, h, 9);
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * Four mountain bands, far to near. The two new distant bands sit high above the near ridges,
   * move at a fifth of the camera speed and wash toward the sky colour, which is what makes the
   * world read as deep rather than as a hillside behind a wall. All four share one silhouette
   * function, sampled through ridged noise so the peaks stay sharp when they scroll.
   */
  function drawMountains(game, horizon, day, twilight) {
    if (horizon < -220) return;
    const bands = [
      { parallax: 0.016, amp: 148, base: 196, freq: 0.62, color: mixRgba('#2b3f5c', '#9dbcc8', day, 0.24), seed: game.seed + 201 },
      { parallax: 0.031, amp: 126, base: 142, freq: 0.88, color: mixRgba('#22344c', '#86a8b8', day, 0.34), seed: game.seed + 211 },
      { parallax: 0.068, amp: 112, base: 72, freq: 1.22, color: mixRgba('#182037', '#6a8fa0', day, 0.72), seed: game.seed + 5 },
      { parallax: 0.132, amp: 88, base: 28, freq: 1.7, color: mixRgba('#101627', '#466b78', day, 0.92), seed: game.seed + 12 },
    ];
    ctx.save();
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
      ctx.lineTo(profile[0].x, profile[0].peak);
      for (const point of profile) ctx.lineTo(point.x, point.peak);
      ctx.lineTo(VIEW.width, VIEW.height);
      ctx.closePath();
      ctx.fillStyle = band.color;
      ctx.fill();

      // A thin lit rim on each crest: snow on the far ranges, sun-warm rock on the near ones.
      ctx.beginPath();
      for (const point of profile) ctx.lineTo(point.x, point.peak);
      if (band.parallax < 0.05) {
        ctx.strokeStyle = mixRgba('#8fb4c8', '#eaf3f5', day, 0.16 + twilight * 0.05);
      } else {
        ctx.strokeStyle = `rgba(255,196,140,${0.1 * (1 - day) + 0.05 * twilight})`;
      }
      ctx.lineWidth = band.parallax < 0.05 ? 1 : 2;
      ctx.stroke();
    }

    // Atmospheric haze between the two far ranges and the near ones, so the bands separate.
    const haze = ctx.createLinearGradient(0, horizon - 230, 0, horizon - 20);
    haze.addColorStop(0, 'rgba(255,255,255,0)');
    haze.addColorStop(0.6, `rgba(205,232,242,${0.05 + day * 0.05})`);
    haze.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, horizon - 230, VIEW.width, 210);
    ctx.restore();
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
        const px = Math.round(x * TILE - cam.x);
        const py = Math.round(y * TILE - cam.y);
        drawTile(ctx, game, x, y, px, py, id, clock);
      }
    }
  }

  function drawTile(g, game, tx, ty, px, py, id, clock) {
    const def = BLOCKS[id];
    const seed = game.seed;
    const variant = def.palette ? def.palette[Math.floor(hash01(tx, ty, seed) * def.palette.length) % def.palette.length] : '#555';

    // Decorations are sprites over their column, never a square: no bevel, no face shading, just a
    // stem and a head that leans a little with the clock. They are drawn after the turf they stand
    // on because the tile pass walks top to bottom.
    if (id === FLOWER || id === TALLGRASS) {
      drawDecor(g, tx, ty, px, py, id, clock, seed);
      return;
    }

    // Deep crystal throws a faint halo onto its neighbours. Only below the cavern line, so the
    // surface veins stay crisp and the cost stays with the tiles that need the atmosphere.
    if ((id === CRYSTAL || id === AMBER) && ty >= game.world.height - CAVERN.topFromBottom) {
      const halo = g.createRadialGradient(px + TILE / 2, py + TILE / 2, 2, px + TILE / 2, py + TILE / 2, TILE * 1.5);
      halo.addColorStop(0, id === CRYSTAL ? 'rgba(90,220,240,0.22)' : 'rgba(240,160,70,0.16)');
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = halo;
      g.fillRect(px - TILE, py - TILE, TILE * 3, TILE * 3);
    }

    if (id === LAVA) {
      drawLava(g, tx, ty, px, py, clock);
      return;
    }
    if (id === SPIKE) {
      drawSpike(g, tx, ty, px, py);
      return;
    }
    if (id === FRUIT) {
      drawFruit(g, tx, ty, px, py, clock);
      return;
    }

    g.fillStyle = variant;
    g.fillRect(px, py, TILE, TILE);

    if (id === GRASS) {
      g.fillStyle = shade('#3f8a3f', 1.05);
      g.fillRect(px, py, TILE, 7);
      g.fillStyle = shade('#59aa4c', 1.02);
      g.fillRect(px, py, TILE, 3);
      for (let i = 0; i < 3; i += 1) {
        const bx = px + 3 + hash01(tx, i + 2, seed) * (TILE - 6);
        g.fillStyle = i % 2 ? '#4f9c43' : '#66b954';
        g.fillRect(Math.round(bx), py + 2 - (i % 2), 2, 5 + (i % 2) * 2);
      }
    }

    // Bevels: light on top and left, shadow on bottom and right.
    g.fillStyle = shade(variant, 1.28, 0.7);
    g.fillRect(px, py, TILE, 2);
    g.fillRect(px, py, 2, TILE);
    g.fillStyle = shade(variant, 0.55, 0.62);
    g.fillRect(px, py + TILE - 3, TILE, 3);
    g.fillRect(px + TILE - 2, py, 2, TILE);

    // Per-kind texture.
    if (id === STONE || id === BASALT || id === BEDROCK) {
      for (let i = 0; i < 3; i += 1) {
        const rx = px + 4 + hash01(tx + i, ty, seed) * (TILE - 9);
        const ry = py + 5 + hash01(tx, ty + i, seed) * (TILE - 11);
        g.fillStyle = shade(variant, i % 2 ? 0.72 : 1.24, 0.55);
        g.fillRect(Math.round(rx), Math.round(ry), 3, 2);
      }
      if (hash01(tx, ty, seed + 9) > 0.75) {
        g.strokeStyle = shade(variant, 0.55, 0.4);
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(px + 5, py + 6);
        g.lineTo(px + 10, py + 11);
        g.lineTo(px + 8, py + 16);
        g.stroke();
      }
    } else if (id === DIRT || id === MOSS) {
      for (let i = 0; i < 4; i += 1) {
        const rx = px + 3 + hash01(tx + i, ty + 2, seed) * (TILE - 7);
        const ry = py + 6 + hash01(tx, ty + i + 3, seed) * (TILE - 11);
        g.fillStyle = shade(variant, i % 2 ? 0.72 : 1.3, 0.55);
        g.fillRect(Math.round(rx), Math.round(ry), 2 + (i % 2), 2);
      }
    } else if (id === CRYSTAL || id === AMBER) {
      g.fillStyle = shade(variant, 1.55, 0.55);
      g.beginPath();
      g.moveTo(px + 5, py + TILE - 5);
      g.lineTo(px + TILE * 0.5, py + 4);
      g.lineTo(px + TILE - 5, py + TILE - 5);
      g.closePath();
      g.fill();
      g.strokeStyle = shade(variant, 1.9, 0.7);
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(px + TILE * 0.5, py + 5);
      g.lineTo(px + TILE * 0.5, py + TILE - 6);
      g.stroke();
      const sparkle = 0.4 + 0.6 * Math.sin(clock * 2.6 + hash01(tx, ty, seed) * 9);
      g.fillStyle = `rgba(255,255,255,${0.25 + sparkle * 0.45})`;
      g.fillRect(px + TILE - 8, py + 5, 2, 2);
    } else if (id === GLOW || id === RARE) {
      drawGemBlock(g, tx, ty, px, py, id === RARE, clock, seed);
    }

    // Exposed faces are shaded by direction, so every block reads as a solid cube rather than a
    // flat square: a bright lip and a short lit band on top, weight and a soft falloff underneath,
    // and slighter light and shadow on the sides. Flat fills only, so a full screen stays cheap.
    const openTop = !game.world.solid(tx, ty - 1) && game.world.get(tx, ty - 1) !== LAVA;
    const openBottom = !game.world.solid(tx, ty + 1);
    const openLeft = !game.world.solid(tx - 1, ty);
    const openRight = !game.world.solid(tx + 1, ty);
    if (openTop) {
      g.fillStyle = 'rgba(255,255,255,0.19)';
      g.fillRect(px, py, TILE, 1);
      g.fillStyle = 'rgba(255,255,255,0.08)';
      g.fillRect(px, py + 1, TILE, 3);
    }
    if (openBottom) {
      g.fillStyle = 'rgba(0,0,0,0.42)';
      g.fillRect(px, py + TILE - 2, TILE, 2);
      g.fillStyle = 'rgba(0,0,0,0.16)';
      g.fillRect(px, py + TILE - 6, TILE, 4);
    }
    if (openLeft) {
      g.fillStyle = 'rgba(255,255,255,0.09)';
      g.fillRect(px, py, 2, TILE);
    }
    if (openRight) {
      g.fillStyle = 'rgba(0,0,0,0.2)';
      g.fillRect(px + TILE - 2, py, 2, TILE);
    }
    // A one-pixel dark line inside the shadowed edges only: it sharpens the silhouette without
    // dulling the lit lip along the top, which is what makes a stack of blocks read as cubes.
    if (openBottom || openRight) {
      g.fillStyle = 'rgba(6,10,18,0.3)';
      if (openBottom) g.fillRect(px, py + TILE - 1, TILE, 1);
      if (openRight) g.fillRect(px + TILE - 1, py, 1, TILE);
    }
  }

  // ------------------------------------------------------------------ the twist's light show
  /** Expanding rings and streaks around the robot at the instant gravity turns over. */
  function drawFlipBurst(game) {
    const flash = game.flipFlash;
    if (!flash || flash <= 0) return;
    const p = game.player;
    const px = (p.x + p.width / 2) * TILE - game.camera.x;
    const py = (p.y + p.height / 2) * TILE - game.camera.y;
    const t = 1 - Math.min(1, flash);
    const fade = 1 - t;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    const radius = 16 + t * 148;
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

    // Radial streaks along the new pull, so the flip reads as a direction, not a flash.
    const dir = p.gravityDir;
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      const inner = 10 + t * 70;
      const outer = inner + 8 + t * 22;
      const sx = px + Math.cos(a) * inner;
      const sy = py + Math.sin(a) * inner * 0.7 + dir * t * 26;
      const ex = px + Math.cos(a) * outer;
      const ey = py + Math.sin(a) * outer * 0.7 + dir * t * 42;
      ctx.strokeStyle = `rgba(200,255,255,${0.34 * fade})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }

    const core = ctx.createRadialGradient(px, py, 2, px, py, 60 + t * 50);
    core.addColorStop(0, `rgba(255,255,255,${0.5 * fade})`);
    core.addColorStop(0.4, `rgba(120,252,255,${0.22 * fade})`);
    core.addColorStop(1, 'rgba(120,252,255,0)');
    ctx.fillStyle = core;
    ctx.fillRect(px - 120, py - 120, 240, 240);
    ctx.restore();
  }

  /** While the robot walks on the ceiling, faint chevrons drift upward to show the pull. */
  function drawGravityPull(game, clock) {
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
      const alpha = (1 - t) * 0.3;
      ctx.strokeStyle = `rgba(255,157,226,${alpha})`;
      ctx.beginPath();
      ctx.moveTo(cx - 9, y);
      ctx.lineTo(cx, y - 6);
      ctx.lineTo(cx + 9, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawGemBlock(g, tx, ty, px, py, rare, clock, seed) {
    const pulse = 0.5 + 0.5 * Math.sin(clock * 3.2 + hash01(tx, ty, seed) * 7);
    const cx = px + TILE / 2;
    const cy = py + TILE / 2;
    const outer = rare ? '#e264f0' : '#43e0e0';
    const inner = rare ? '#ffd0ff' : '#d8ffff';

    const glow = g.createRadialGradient(cx, cy, 1, cx, cy, TILE * (1.15 + pulse * 0.2));
    glow.addColorStop(0, rare ? 'rgba(226,100,240,0.62)' : 'rgba(67,224,224,0.6)');
    glow.addColorStop(0.55, rare ? 'rgba(160,60,220,0.22)' : 'rgba(40,170,190,0.2)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = glow;
    g.fillRect(px - TILE, py - TILE, TILE * 3, TILE * 3);

    g.fillStyle = rare ? '#2a1530' : '#102c33';
    g.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
    g.strokeStyle = shade(outer, 0.55, 0.8);
    g.lineWidth = 1;
    g.strokeRect(px + 3.5, py + 3.5, TILE - 7, TILE - 7);

    g.save();
    g.translate(cx, cy);
    g.rotate(Math.PI / 4);
    g.fillStyle = outer;
    g.fillRect(-6, -6, 12, 12);
    g.fillStyle = inner;
    g.fillRect(-2.5, -2.5, 5, 5);
    g.restore();

    g.strokeStyle = `rgba(255,255,255,${0.3 + pulse * 0.5})`;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(cx - 9, cy);
    g.lineTo(cx + 9, cy);
    g.moveTo(cx, cy - 9);
    g.lineTo(cx, cy + 9);
    g.stroke();
  }

  function drawLava(g, tx, ty, px, py, clock) {
    const wave = Math.sin(clock * 2.4 + tx * 0.7) * 3 + Math.sin(clock * 4.1 + ty) * 2;
    g.fillStyle = '#5c1609';
    g.fillRect(px, py, TILE, TILE);
    const grad = g.createLinearGradient(px, py + wave, px, py + TILE);
    grad.addColorStop(0, '#ffb347');
    grad.addColorStop(0.32, '#ef6a1b');
    grad.addColorStop(1, '#a8260a');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(px, py + 5 + wave);
    for (let i = 0; i <= 4; i += 1) {
      g.lineTo(px + i * (TILE / 4), py + 4 + Math.sin(clock * 3 + tx * 1.3 + i) * 2.5 + wave * 0.4);
    }
    g.lineTo(px + TILE, py + TILE);
    g.lineTo(px, py + TILE);
    g.closePath();
    g.fill();
    const bubble = (clock * 0.7 + hash01(tx, ty, 4)) % 1;
    g.fillStyle = `rgba(255,226,140,${0.25 + bubble * 0.5})`;
    g.beginPath();
    g.arc(px + 5 + hash01(tx, ty, 7) * 14, py + TILE - 3 - bubble * 11, 1.4 + bubble * 1.8, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255,160,60,0.18)';
    g.fillRect(px - 2, py - 2, TILE + 4, TILE + 4);
  }

  function drawSpike(g, tx, ty, px, py) {
    g.save();
    const baseY = py;
    for (let i = 0; i < 3; i += 1) {
      const cx = px + 3 + i * 8;
      const w = 4 + (i % 2) * 2;
      const drop = 13 + ((tx + i * 5) % 7);
      const grad = g.createLinearGradient(cx, baseY, cx, baseY + drop);
      grad.addColorStop(0, '#3b2a54');
      grad.addColorStop(0.55, '#6a4f94');
      grad.addColorStop(1, '#ded2ff');
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(cx - w, baseY);
      g.lineTo(cx, baseY + drop);
      g.lineTo(cx + w, baseY);
      g.closePath();
      g.fill();
    }
    g.fillStyle = 'rgba(155,120,230,0.16)';
    g.beginPath();
    g.arc(px + TILE / 2, baseY + 10, 14, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  function drawFruit(g, tx, ty, px, py, clock) {
    const bob = Math.sin(clock * 2 + hash01(tx, ty, 3) * 6) * 1.5;
    const cx = px + TILE / 2;
    const cy = py + TILE / 2 + bob;
    const glow = g.createRadialGradient(cx, cy, 1, cx, cy, 18);
    glow.addColorStop(0, 'rgba(110,230,255,0.5)');
    glow.addColorStop(1, 'rgba(60,150,220,0)');
    g.fillStyle = glow;
    g.fillRect(cx - 18, cy - 18, 36, 36);
    g.strokeStyle = '#2d8ac4';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(cx, cy + 3);
    g.lineTo(cx - 2, py + 3);
    g.stroke();
    g.fillStyle = '#74e3ff';
    g.beginPath();
    g.arc(cx, cy + 2, 4.5, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#bff8ff';
    g.beginPath();
    g.arc(cx - 1.4, cy, 1.4, 0, Math.PI * 2);
    g.fill();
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

    ctx.save();
    if (active) {
      const beam = ctx.createLinearGradient(0, top - VIEW.height, 0, top + h + 300);
      beam.addColorStop(0, 'rgba(80,240,255,0)');
      beam.addColorStop(0.45, `rgba(80,240,255,${0.07 + pulse * 0.04})`);
      beam.addColorStop(0.7, `rgba(180,255,255,${0.14 + pulse * 0.05})`);
      beam.addColorStop(1, 'rgba(80,240,255,0)');
      ctx.fillStyle = beam;
      ctx.fillRect(cx - w * 1.8, top - VIEW.height, w * 3.6, h + VIEW.height + 300);
    }

    // Pillars made of dark stone with inset runes.
    ctx.fillStyle = active ? '#23464f' : '#202331';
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

    if (active) {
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
        const rr = 0.3 + (i % 5) * 0.13;
        const ex = cx + Math.cos(a) * w * rr * 0.8;
        const ey = top + h / 2 + Math.sin(a * 1.3) * h * rr * 0.65;
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.fillRect(ex, ey, 1.5, 1.5);
      }
      ctx.restore();

      ctx.strokeStyle = `rgba(220,255,255,${0.65 + pulse * 0.3})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, top + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(14,18,34,0.82)';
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
    }
    ctx.restore();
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

  function drawVignette() {
    // A soft, slightly cool falloff at the frame edge. The curve is eased over three stops so the
    // centre stays open (the game is read there) and the darkening only arrives in the last fifth.
    const v = ctx.createRadialGradient(VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.46, VIEW.width / 2, VIEW.height / 2, VIEW.width * 0.76);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(0.62, 'rgba(4,8,16,0.08)');
    v.addColorStop(1, 'rgba(2,5,12,0.26)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }

  // A flower or thistle: two leaves, a stem and a lit head. The head colour comes from the tile
  // palette so a whole meadow shares a family of hues without any two clumps looking identical.
  function drawDecor(g, tx, ty, px, py, id, clock, seed) {
    const base = py + TILE - 1;
    const sway = Math.sin(clock * 1.6 + hash01(tx, ty, seed) * 6.3) * 1.4;
    const lean = sway + (hash01(tx + 3, ty, seed) - 0.5) * 2;
    g.save();
    g.lineCap = 'round';
    if (id === TALLGRASS) {
      for (let i = 0; i < 4; i += 1) {
        const off = (i - 1.5) * 4.2;
        const height = 9 + Math.floor(hash01(tx + i, ty, seed) * 8);
        g.strokeStyle = i % 2 ? '#3f8a4a' : '#57a860';
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(px + TILE / 2 + off, base);
        g.quadraticCurveTo(px + TILE / 2 + off + lean * 0.6, base - height * 0.6, px + TILE / 2 + off + lean, base - height);
        g.stroke();
        if (i % 2 === 0) {
          g.fillStyle = '#2f6f3e';
          g.beginPath();
          g.moveTo(px + TILE / 2 + off, base - 5);
          g.lineTo(px + TILE / 2 + off - 4, base - 9);
          g.lineTo(px + TILE / 2 + off + 1, base - 8);
          g.closePath();
          g.fill();
        }
      }
      g.restore();
      return;
    }

    const height = 11 + Math.floor(hash01(tx, ty + 5, seed) * 5);
    g.strokeStyle = '#3c8a4c';
    g.lineWidth = 1.8;
    g.beginPath();
    g.moveTo(px + TILE / 2, base);
    g.quadraticCurveTo(px + TILE / 2 + lean * 0.5, base - height * 0.55, px + TILE / 2 + lean, base - height);
    g.stroke();
    g.fillStyle = '#3f8a4f';
    g.beginPath();
    g.ellipse(px + TILE / 2 - 4, base - 5, 3.4, 1.7, -0.5, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.ellipse(px + TILE / 2 + 4, base - 7, 3.2, 1.6, 0.5, 0, Math.PI * 2);
    g.fill();
    const hx = px + TILE / 2 + lean;
    const hy = base - height;
    const petal = hash01(tx, ty + 9, seed) > 0.5 ? '#ff9de2' : '#ffe58a';
    g.fillStyle = petal;
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2 + clock * 0.15;
      g.beginPath();
      g.ellipse(hx + Math.cos(a) * 2.6, hy + Math.sin(a) * 2.6, 2.3, 1.5, a, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#fff6c8';
    g.beginPath();
    g.arc(hx, hy, 1.7, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = `rgba(255,220,140,${0.12 + 0.08 * Math.sin(clock * 2 + tx)})`;
    g.beginPath();
    g.arc(hx, hy, 5.5, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  // ------------------------------------------------------------------ player and aim
  function drawAim(game, mouse, clock) {
    if (game.mode !== 'play' && game.mode !== 'paused') return;
    const { aim } = game;
    if (aim.tileX < 0) return;
    const px = aim.tileX * TILE - game.camera.x;
    const py = aim.tileY * TILE - game.camera.y;
    const inReach = aim.inReach;
    const color = !inReach ? 'rgba(255,130,110,0.6)' : aim.canMine ? 'rgba(160,255,240,0.7)' : 'rgba(210,230,255,0.42)';
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    const len = 5;
    ctx.beginPath();
    ctx.moveTo(px + 1, py + len);
    ctx.lineTo(px + 1, py + 1);
    ctx.lineTo(px + len, py + 1);
    ctx.moveTo(px + TILE - len, py + 1);
    ctx.lineTo(px + TILE - 1, py + 1);
    ctx.lineTo(px + TILE - 1, py + len);
    ctx.moveTo(px + 1, py + TILE - len);
    ctx.lineTo(px + 1, py + TILE - 1);
    ctx.lineTo(px + len, py + TILE - 1);
    ctx.moveTo(px + TILE - len, py + TILE - 1);
    ctx.lineTo(px + TILE - 1, py + TILE - 1);
    ctx.lineTo(px + TILE - 1, py + TILE - len);
    ctx.stroke();

    if (game.mining.progress > 0) {
      ctx.fillStyle = 'rgba(10,16,24,0.35)';
      ctx.fillRect(px, py, TILE, TILE);
      ctx.strokeStyle = 'rgba(220,255,255,0.85)';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 4; i += 1) {
        const a = i * 1.7 + 0.4;
        const len2 = TILE * 0.25 + game.mining.progress * TILE * 0.22;
        ctx.beginPath();
        ctx.moveTo(px + TILE / 2, py + TILE / 2);
        ctx.lineTo(px + TILE / 2 + Math.cos(a) * len2, py + TILE / 2 + Math.sin(a) * len2);
        ctx.stroke();
      }
      ctx.strokeStyle = `rgba(120,255,240,${0.5 + 0.3 * Math.sin(clock * 12)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px + TILE / 2, py + TILE / 2, TILE * 0.72, -Math.PI / 2, -Math.PI / 2 + game.mining.progress * Math.PI * 2);
      ctx.stroke();
    }

    // Cursor crosshair in the middle of the hovered tile.
    ctx.strokeStyle = inReach ? 'rgba(230,250,255,0.8)' : 'rgba(255,150,130,0.7)';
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

  function drawPlayer(game, clock) {
    const p = game.player;
    const cx = (p.x + p.width / 2) * TILE - game.camera.x;
    const cy = (p.y + p.height / 2) * TILE - game.camera.y;
    const w = p.width * TILE;
    const h = p.height * TILE;
    const moving = Math.abs(p.vx) > 0.4 && p.onGround;
    const bob = moving ? Math.sin(p.walkPhase * 3.6) * 1.3 : Math.sin(clock * 2.2) * 0.5;
    const legSwing = moving ? Math.sin(p.walkPhase * 3.6) * 4 : 0;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, p.gravityDir);
    ctx.translate(0, bob);

    const left = -w / 2;
    const top = -h / 2;

    // shadow / thruster glow under the boots
    const under = p.gravityDir > 0 ? top + h + 2 : top - 2;
    const thruster = ctx.createRadialGradient(0, under, 1, 0, under, 10);
    thruster.addColorStop(0, 'rgba(120,240,255,0.32)');
    thruster.addColorStop(1, 'rgba(120,240,255,0)');
    ctx.fillStyle = thruster;
    ctx.fillRect(-12, under - 10, 24, 20);

    // backpack
    ctx.fillStyle = '#49525f';
    roundRect(ctx, left - 4, top + 14, 5, h * 0.42, 2);
    ctx.fill();
    ctx.fillStyle = '#7ef3ff';
    ctx.fillRect(left - 3, top + 19, 2, 4);

    // legs and boots
    ctx.strokeStyle = '#59616b';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4, top + h - 16);
    ctx.lineTo(-4 + legSwing, top + h - 5);
    ctx.moveTo(4, top + h - 16);
    ctx.lineTo(4 - legSwing, top + h - 5);
    ctx.stroke();
    ctx.fillStyle = '#e58a3a';
    ctx.fillRect(-7 + legSwing, top + h - 6, 6, 5);
    ctx.fillRect(1 - legSwing, top + h - 6, 6, 5);

    // torso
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

    // arms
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
    // pickaxe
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

    // head
    ctx.fillStyle = '#e8ecdf';
    roundRect(ctx, left + 2, top + 1, w - 4, 13, 3);
    ctx.fill();
    ctx.fillStyle = '#16212c';
    roundRect(ctx, left + 4, top + 4, w - 8, 6, 1.5);
    ctx.fill();
    ctx.fillStyle = '#73f6ff';
    ctx.fillRect(left + 5.5, top + 6, 2.2, 2.2);
    ctx.fillRect(left + 9.5, top + 6, 2.2, 2.2);
    // head lamp
    ctx.fillStyle = '#ffd36b';
    ctx.fillRect(left + w - 6.5, top + 5, 1.6, 2);
    // antenna
    ctx.strokeStyle = '#8e98a6';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, top + 1);
    ctx.lineTo(0, top - 6);
    ctx.stroke();
    const antennaGlow = 0.6 + 0.4 * Math.sin(clock * 4);
    ctx.fillStyle = `rgba(255,160,80,${antennaGlow})`;
    ctx.beginPath();
    ctx.arc(0, top - 7, 2, 0, Math.PI * 2);
    ctx.fill();

    // helmet highlight
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(left + 3, top + 2, w - 7, 1);
    ctx.restore();

    // The suit's lamp catches dust.
    if (game.mode === 'play' || game.mode === 'paused') {
      const px = cx;
      const py = cy;
      const lamp = ctx.createRadialGradient(px, py, 8, px, py, 95);
      lamp.addColorStop(0, 'rgba(180,240,255,0.08)');
      lamp.addColorStop(1, 'rgba(180,240,255,0)');
      ctx.fillStyle = lamp;
      ctx.fillRect(px - 95, py - 95, 190, 190);
    }
  }

  function drawEffects(game) {
    const cam = game.camera;
    for (const p of game.effects.particles) {
      const alpha = Math.max(0, Math.min(1, p.life / Math.max(0.001, p.maxLife)));
      const px = p.x * TILE - cam.x;
      const py = p.y * TILE - cam.y;
      if (px < -20 || px > VIEW.width + 20 || py < -20 || py > VIEW.height + 20) continue;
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

export { roundRect, shade, mixHex };
