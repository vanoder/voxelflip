// Drawing: the sky with its day-night gradient, parallax hill and ruin bands, the three biome
// palettes of tiles, tile shading, the robot miner, the lighting pass, weather, particles, the
// vignette toggle and the HUD stack.
import {
  AIR, BEDROCK, BLOCKS, COAL, DIRT, GEM, GEM_LANTERN, GLOW_ORE, GRASS, ICE, LADDER, LAVA, LEAF, PORTAL,
  SNOW, STONE, TILE, VIEW, VOID_SPIKE, WOOD,
} from './config.js';

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/** Deterministic per-tile pseudo random for shading speckles. */
function tileHash(x, y) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const BIOME_TINT = [
  { top: '#5aa844', body: '#7a5230', deep: '#7b7f87' },
  { top: '#9fd8f0', body: '#6d8fa8', deep: '#6a7f96' },
  { top: '#8a5a4a', body: '#5d3a33', deep: '#6b4a52' },
];

/** A colour scale helper so biome palettes can be blended by depth. */
function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ar = (pa >> 16) & 255, ag = (pa >> 8) & 255, ab = pa & 255;
  const br = (pb >> 16) & 255, bg = (pb >> 8) & 255, bb = pb & 255;
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return `rgb(${r},${g},${bl})`;
}

function shade(hex, amount) {
  const p = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, ((p >> 16) & 255) + amount));
  const g = Math.max(0, Math.min(255, ((p >> 8) & 255) + amount));
  const b = Math.max(0, Math.min(255, (p & 255) + amount));
  return `rgb(${r},${g},${b})`;
}

export function createRenderer(canvas) {
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const g = canvas.getContext('2d');
  g.imageSmoothingEnabled = false;

  function drawSky(game) {
    const t = game.env.worldTime; // 0 = midnight, 0.5 = noon
    const lift = Math.sin((t - 0.25) * Math.PI * 2); // -1 at midnight, +1 at noon
    const night = Math.max(0, Math.min(1, 0.5 - lift * 0.5));
    const grad = g.createLinearGradient(0, 0, 0, VIEW.height);
    grad.addColorStop(0, mix('#5ab4e6', '#080d1e', night));
    grad.addColorStop(0.52, mix('#b9e3f6', '#101833', night));
    grad.addColorStop(1, mix('#eef8ff', '#1c2742', night));
    g.fillStyle = grad;
    g.fillRect(0, 0, VIEW.width, VIEW.height);

    // sun or moon arcing over the world; warm at dawn and dusk
    const sx = VIEW.width / 2 + Math.cos(t * Math.PI * 2 - Math.PI / 2) * 620;
    const sy = 350 - Math.sin(t * Math.PI * 2 - Math.PI / 2) * 330;
    const isSun = lift > -0.12;
    if (isSun) {
      const dusk = Math.max(0, 1 - Math.abs(lift) * 1.6);
      g.save();
      g.globalAlpha = 0.9;
      g.fillStyle = mix('#fff4c2', '#ffb070', dusk);
      g.beginPath();
      g.arc(sx, sy, 32, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 0.16;
      g.beginPath();
      g.arc(sx, sy, 64, 0, Math.PI * 2);
      g.fill();
      g.restore();
    } else {
      g.save();
      g.globalAlpha = 0.85;
      g.fillStyle = '#e2ecff';
      g.beginPath();
      g.arc(sx, sy, 22, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 0.3;
      g.fillStyle = '#b9c9ee';
      g.beginPath();
      g.arc(sx + 8, sy - 6, 18, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }

    // stars come out as the sun sets
    if (night > 0.25) {
      g.save();
      g.globalAlpha = Math.min(0.9, (night - 0.25) * 1.4);
      g.fillStyle = '#ffffff';
      for (let i = 0; i < 80; i += 1) {
        const x = (tileHash(i, 3) * VIEW.width + game.camera.x * 0.04) % VIEW.width;
        const y = tileHash(i, 9) * VIEW.height * 0.5;
        const s = 1 + tileHash(i, 17) * 2;
        g.fillRect(x, y, s, s);
      }
      g.restore();
    }
  }

  /** Two parallax bands of hills and a ruin skyline in the distance. */
  function drawParallax(game) {
    const cam = game.camera;
    const bands = [
      { depth: 0.12, base: 300, amp: 70, color: 'rgba(74,110,140,0.45)', freq: 0.004 },
      { depth: 0.24, base: 400, amp: 55, color: 'rgba(52,84,110,0.55)', freq: 0.007 },
      { depth: 0.38, base: 500, amp: 40, color: 'rgba(36,58,78,0.72)', freq: 0.011 },
    ];
    for (let b = 0; b < bands.length; b += 1) {
      const band = bands[b];
      const off = cam.x * band.depth;
      const yOff = cam.y * band.depth * 0.5;
      g.fillStyle = band.color;
      g.beginPath();
      g.moveTo(0, VIEW.height);
      for (let x = 0; x <= VIEW.width; x += 16) {
        const wx = x + off;
        const y = band.base - yOff + Math.sin(wx * band.freq) * band.amp + Math.sin(wx * band.freq * 2.7 + b) * band.amp * 0.35;
        g.lineTo(x, y);
      }
      g.lineTo(VIEW.width, VIEW.height);
      g.closePath();
      g.fill();
    }
    // ruin towers in front of the furthest band
    const ruinOff = cam.x * 0.3;
    g.fillStyle = 'rgba(28,44,60,0.65)';
    for (let i = 0; i < 14; i += 1) {
      const baseX = i * 210 + tileHash(i, 5) * 80;
      const x = ((baseX - ruinOff) % (VIEW.width + 300) + VIEW.width + 300) % (VIEW.width + 300) - 150;
      const h = 90 + tileHash(i, 11) * 150;
      const w = 30 + tileHash(i, 13) * 40;
      const baseY = 486 - cam.y * 0.28 + tileHash(i, 19) * 20;
      g.fillRect(x, baseY - h, w, h);
      // broken top
      g.fillRect(x + w * 0.2, baseY - h - 16, w * 0.4, 16);
      // a lit window
      g.fillStyle = 'rgba(255,196,120,0.22)';
      g.fillRect(x + w * 0.4, baseY - h * 0.6, 5, 7);
      g.fillStyle = 'rgba(28,44,60,0.65)';
    }
  }

  function biomeFor(world, x, y) {
    return world.biomeAt(x, y);
  }

  function tileColor(world, x, y, id) {
    const biome = biomeFor(world, x, y);
    const pal = BIOME_TINT[biome];
    const h = tileHash(x, y);
    switch (id) {
      case GRASS: {
        const base = biome === 1 ? '#cfe8f4' : biome === 2 ? '#7a4636' : '#4f9d3d';
        return shade(base, Math.round((h - 0.5) * 24));
      }
      case DIRT: {
        const base = biome === 1 ? '#5f7f96' : biome === 2 ? '#5d3830' : '#7a5230';
        return shade(base, Math.round((h - 0.5) * 26));
      }
      case STONE: {
        const base = biome === 1 ? '#6f889f' : biome === 2 ? '#6a4a4e' : '#7b7f87';
        return shade(base, Math.round((h - 0.5) * 28));
      }
      case WOOD: return shade('#8b5a2b', Math.round((h - 0.5) * 20));
      case LEAF: return shade(biome === 1 ? '#7fa3a0' : '#3f7d35', Math.round((h - 0.5) * 26));
      case ICE: return shade('#a9e2f7', Math.round((h - 0.5) * 18));
      case COAL: return shade('#33333a', Math.round((h - 0.5) * 18));
      case SNOW: return shade('#eef7ff', Math.round((h - 0.5) * 12));
      case GLOW_ORE: return '#2f7487';
      case GEM: return '#1d5c6b';
      case LAVA: return '#c8431a';
      case BEDROCK: return '#26262e';
      case VOID_SPIKE: return '#241733';
      case PORTAL: return '#7a4bd6';
      default: return BLOCKS[id].color || '#555';
    }
  }

  function drawTiles(game) {
    const { world, camera } = game;
    const x0 = Math.max(0, Math.floor(camera.x / TILE) - 1);
    const y0 = Math.max(0, Math.floor(camera.y / TILE) - 1);
    const x1 = Math.min(world.width - 1, Math.floor((camera.x + VIEW.width) / TILE) + 1);
    const y1 = Math.min(world.height - 1, Math.floor((camera.y + VIEW.height) / TILE) + 1);
    const now = game.env.time;

    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const id = world.get(x, y);
        const sx = Math.round(x * TILE - camera.x);
        const sy = Math.round(y * TILE - camera.y);
        const h = tileHash(x, y);
        if (id === AIR) {
          // underground air is a dark cave, never the bright sky
          if (y > (world.surface[x] ?? 30) + 1) {
            const biome = biomeFor(world, x, y);
            g.fillStyle = biome === 1 ? '#0d1922' : biome === 2 ? '#180e11' : '#15110e';
            g.fillRect(sx, sy, TILE, TILE);
            if ((y % 4 === 0) && h > 0.55) {
              g.fillStyle = 'rgba(255,255,255,0.025)';
              g.fillRect(sx, sy, TILE, 3);
            }
          }
          continue;
        }

        if (id === PORTAL) {
          // swirling portal
          const t = now * 2;
          const grd = g.createRadialGradient(sx + 16, sy + 16, 2, sx + 16, sy + 16, 22);
          grd.addColorStop(0, '#e8d4ff');
          grd.addColorStop(0.4, '#b06cff');
          grd.addColorStop(1, 'rgba(60,20,110,0.2)');
          g.fillStyle = grd;
          g.fillRect(sx - 2, sy - 2, TILE + 4, TILE + 4);
          g.strokeStyle = `rgba(220,190,255,${0.5 + Math.sin(t) * 0.3})`;
          g.lineWidth = 2;
          g.beginPath();
          g.arc(sx + 16, sy + 16, 12 + Math.sin(t * 1.7) * 2, 0, Math.PI * 2);
          g.stroke();
          continue;
        }

        if (id === LAVA) {
          const wave = Math.sin(now * 3 + x * 0.9) * 3;
          const grd = g.createLinearGradient(0, sy, 0, sy + TILE);
          grd.addColorStop(0, '#ffb347');
          grd.addColorStop(0.45, '#f2661f');
          grd.addColorStop(1, '#8f1c05');
          g.fillStyle = grd;
          g.fillRect(sx, sy, TILE, TILE);
          g.fillStyle = `rgba(255,232,150,${0.25 + Math.sin(now * 5 + x) * 0.18})`;
          g.fillRect(sx, sy + 4 + wave, TILE, 4);
          continue;
        }

        if (id === GEM) {
          g.fillStyle = '#1b4b58';
          g.fillRect(sx, sy, TILE, TILE);
          const pulse = 0.7 + Math.sin(now * 4 + x) * 0.3;
          g.fillStyle = `rgba(67,240,255,${pulse})`;
          g.save();
          g.translate(sx + 16, sy + 16);
          g.rotate(Math.PI / 4);
          g.fillRect(-8, -8, 16, 16);
          g.restore();
          g.fillStyle = 'rgba(255,255,255,0.75)';
          g.fillRect(sx + 12, sy + 12, 4, 4);
          continue;
        }

        if (id === GLOW_ORE) {
          g.fillStyle = '#4c5864';
          g.fillRect(sx, sy, TILE, TILE);
          g.fillStyle = '#3f8fa8';
          for (let i = 0; i < 3; i += 1) {
            const px = sx + 4 + Math.floor(tileHash(x + i, y * 3 + i) * 22);
            const py = sy + 5 + Math.floor(tileHash(x * 5 + i, y + i) * 20);
            g.fillRect(px, py, 4, 4);
          }
          continue;
        }

        if (id === 6 || id === 8) {
          g.fillStyle = id === GEM_LANTERN ? '#2b4a55' : '#3a2a18';
          g.fillRect(sx + 13, sy + 10, 6, 22);
          g.fillStyle = id === GEM_LANTERN ? '#8ff6ff' : '#ffb04a';
          g.beginPath();
          g.arc(sx + 16, sy + 10, 6, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = 'rgba(255,255,255,0.8)';
          g.fillRect(sx + 14, sy + 7, 3, 4);
          continue;
        }

        if (id === LADDER) {
          g.fillStyle = '#8a6a2c';
          g.fillRect(sx + 5, sy, 4, TILE);
          g.fillRect(sx + 23, sy, 4, TILE);
          g.fillStyle = '#c9a24a';
          for (let i = 0; i < 3; i += 1) g.fillRect(sx + 4, sy + 5 + i * 10, 24, 3);
          continue;
        }

        if (id === VOID_SPIKE) {
          g.fillStyle = '#1c1229';
          g.fillRect(sx, sy, TILE, TILE);
          g.fillStyle = '#5b3a80';
          g.beginPath();
          g.moveTo(sx, sy + TILE);
          g.lineTo(sx + TILE, sy + TILE);
          g.lineTo(sx + 16, sy + 12);
          g.closePath();
          g.fill();
          g.fillStyle = 'rgba(190,140,255,0.35)';
          g.fillRect(sx + 13, sy + 22, 5, 8);
          continue;
        }

        // base tile with biome palette and shading
        g.fillStyle = tileColor(world, x, y, id);
        g.fillRect(sx, sy, TILE, TILE);

        // top/side shading: brighter top edge when the tile above is open, darker sides when exposed
        const above = world.get(x, y - 1);
        if (above === AIR || !BLOCKS[above].solid) {
          g.fillStyle = 'rgba(255,255,255,0.16)';
          g.fillRect(sx, sy, TILE, 4);
          if (id === GRASS) {
            g.fillStyle = biomeFor(world, x, y) === 1 ? '#e8f6ff' : biomeFor(world, x, y) === 2 ? '#94553f' : '#63b84c';
            g.fillRect(sx, sy, TILE, 7);
            g.fillStyle = 'rgba(0,0,0,0.12)';
            g.fillRect(sx, sy + 7, TILE, 2);
          }
          if (id === SNOW) {
            g.fillStyle = '#ffffff';
            g.fillRect(sx, sy, TILE, 6);
          }
        }
        const left = world.get(x - 1, y);
        if (left === AIR) {
          g.fillStyle = 'rgba(0,0,0,0.2)';
          g.fillRect(sx, sy, 3, TILE);
        }
        const right = world.get(x + 1, y);
        if (right === AIR) {
          g.fillStyle = 'rgba(0,0,0,0.12)';
          g.fillRect(sx + TILE - 3, sy, 3, TILE);
        }
        if (world.get(x, y + 1) === AIR) {
          g.fillStyle = 'rgba(0,0,0,0.26)';
          g.fillRect(sx, sy + TILE - 4, TILE, 4);
        }

        // speckle texture
        if (id !== BEDROCK) {
          g.fillStyle = `rgba(0,0,0,${0.05 + h * 0.06})`;
          g.fillRect(sx + 5 + Math.floor(h * 14), sy + 8 + Math.floor(h * 12), 3, 3);
          g.fillStyle = `rgba(255,255,255,0.05)`;
          g.fillRect(sx + 18 + Math.floor(h * 8), sy + 18 + Math.floor(h * 6), 3, 3);
        }

        // ice shine
        if (id === ICE) {
          g.fillStyle = 'rgba(255,255,255,0.35)';
          g.fillRect(sx + 4, sy + 4, 9, 2);
          g.fillRect(sx + 4, sy + 4, 2, 8);
        }

        if (id === GRASS && biomeFor(world, x, y) === 1) {
          g.fillStyle = 'rgba(240,252,255,0.6)';
          g.fillRect(sx + 2, sy + 1, TILE - 4, 3);
        }

        if (id === COAL) {
          g.fillStyle = 'rgba(10,10,12,0.65)';
          for (let i = 0; i < 3; i += 1) {
            const px = sx + 5 + Math.floor(tileHash(x + i, y + i * 3) * 20);
            const py = sy + 5 + Math.floor(tileHash(x * 3 + i, y + i) * 20);
            g.fillRect(px, py, 4, 4);
          }
        }

        // tile grid line
        g.strokeStyle = 'rgba(0,0,0,0.10)';
        g.lineWidth = 1;
        g.strokeRect(sx + 0.5, sy + 0.5, TILE - 1, TILE - 1);
      }
    }
  }

  function drawRobot(game) {
    const b = game.player.body;
    const sx = b.x * TILE - game.camera.x;
    const sy = b.y * TILE - game.camera.y;
    const w = 0.72 * TILE;
    const h = 1.65 * TILE;
    g.save();
    // when gravity is flipped the miner hangs from the ceiling: draw the whole body upside down
    if (b.gravitySign < 0) {
      const cx = sx + w / 2;
      const cy = sy + h / 2;
      g.translate(cx, cy);
      g.scale(1, -1);
      g.translate(-cx, -cy);
    }
    // shadow
    g.fillStyle = 'rgba(0,0,0,0.22)';
    g.beginPath();
    g.ellipse(sx + w / 2, sy + h + 3, w * 0.55, 4, 0, 0, Math.PI * 2);
    g.fill();

    // body
    g.fillStyle = '#3b4a5c';
    g.fillRect(sx + 2, sy + h * 0.34, w - 4, h * 0.44);
    g.fillStyle = '#556b82';
    g.fillRect(sx + 2, sy + h * 0.34, 4, h * 0.44);

    // head
    g.fillStyle = '#7f93a8';
    g.fillRect(sx + 3, sy + h * 0.02, w - 6, h * 0.32);
    g.fillStyle = '#2b3644';
    g.fillRect(sx + 6, sy + h * 0.10, w - 12, h * 0.12);
    const eye = b.facing >= 0 ? sx + w - 14 : sx + 8;
    g.fillStyle = '#7df3ff';
    g.fillRect(eye, sy + h * 0.12, 6, 4);
    // antenna
    g.strokeStyle = '#9fb2c6';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(sx + w / 2, sy + h * 0.02);
    g.lineTo(sx + w / 2, sy - 8);
    g.stroke();
    g.fillStyle = game.run.energy > 30 ? '#ff6a6a' : '#7a3030';
    g.beginPath();
    g.arc(sx + w / 2, sy - 10, 3, 0, Math.PI * 2);
    g.fill();

    // legs
    g.fillStyle = '#29323d';
    const step = b.onGround ? Math.sin(game.env.time * 14) * (Math.abs(b.vx) > 0.2 ? 3 : 0) : 0;
    g.fillRect(sx + 5, sy + h * 0.78, 8, h * 0.22 + step);
    g.fillRect(sx + w - 13, sy + h * 0.78, 8, h * 0.22 - step);
    // pick axe
    g.strokeStyle = '#c9a24a';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(sx + (b.facing >= 0 ? w - 2 : 2), sy + h * 0.52);
    g.lineTo(sx + (b.facing >= 0 ? w + 10 : -10), sy + h * 0.32);
    g.stroke();
    g.fillStyle = '#9fb2c6';
    g.fillRect(sx + (b.facing >= 0 ? w + 6 : -14), sy + h * 0.29, 8, 4);
    g.restore();
  }

  function drawAim(game, mouse) {
    const cell = game.cellAt(mouse.x, mouse.y);
    const reach = game.player.reaches(cell.x, cell.y);
    const sx = cell.x * TILE - game.camera.x;
    const sy = cell.y * TILE - game.camera.y;
    g.save();
    g.strokeStyle = reach ? 'rgba(255,255,255,0.9)' : 'rgba(255,110,110,0.5)';
    g.lineWidth = 2;
    g.strokeRect(sx + 1, sy + 1, TILE - 2, TILE - 2);
    g.fillStyle = reach ? 'rgba(255,255,255,0.08)' : 'rgba(255,80,80,0.06)';
    g.fillRect(sx, sy, TILE, TILE);
    g.restore();
  }

  function drawVignette() {
    const grd = g.createRadialGradient(VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.35, VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.95);
    grd.addColorStop(0, 'rgba(0,0,0,0)');
    grd.addColorStop(1, 'rgba(2,4,10,0.55)');
    g.fillStyle = grd;
    g.fillRect(0, 0, VIEW.width, VIEW.height);
  }

  function drawWeatherTint(game) {
    const tint = game.weather.state.tint;
    if (tint <= 0) return;
    g.fillStyle = `rgba(120,150,190,${tint * 0.35})`;
    g.fillRect(0, 0, VIEW.width, VIEW.height);
  }

  function drawLowEnergy(game) {
    if (game.run.energy > 25) return;
    const pulse = 0.25 + Math.sin(game.env.time * 6) * 0.12;
    const grd = g.createRadialGradient(VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.3, VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.8);
    grd.addColorStop(0, 'rgba(255,40,40,0)');
    grd.addColorStop(1, `rgba(255,40,40,${pulse})`);
    g.fillStyle = grd;
    g.fillRect(0, 0, VIEW.width, VIEW.height);
  }

  /** Paint the gameplay world (no screens or HUD). */
  function drawScene(game, mouse, opts) {
    drawSky(game);
    drawParallax(game);
    drawTiles(game);
    drawRobot(game);
    if (!opts.noAim) drawAim(game, mouse);
    game.lighting.draw(g, game.world, game.camera, game.player, VIEW);
    drawWeatherTint(game);
    game.weather.draw(g, game.camera);
    game.particles.draw(g, game.camera);
    if (game.flipFx > 0) {
      g.save();
      g.globalAlpha = Math.min(0.35, game.flipFx * 0.5);
      g.fillStyle = game.player.body.gravitySign > 0 ? '#7df3ff' : '#c07bff';
      g.fillRect(0, 0, VIEW.width, VIEW.height);
      g.restore();
    }
    drawLowEnergy(game);
    if (opts.vignette) drawVignette();
  }

  function draw(game, mouse, best, opts = {}) {
    const o = { vignette: true, noAim: false, ...opts };
    drawScene(game, mouse, o);
    return { FONT };
  }

  return { draw, drawScene, drawAim, drawVignette, drawSky, drawParallax, FONT, mix, shade };
}
