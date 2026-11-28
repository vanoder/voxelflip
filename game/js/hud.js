// The in-run heads-up display, painted in screen space over the shaken world: gem progress, the
// side-of-the-world gauge with depth or altitude, the flip-charge cell, a portal compass once it
// wakes, the six-slot build bar with live counts, and short banners.
import { BIOME, BIOME_NAMES, BLOCKS, ENERGY, GEM_TOTAL, GROUND_GEMS, HOTBAR, LAVA, SPIKE, TILE, TORCH, VIEW } from './config.js';
import { weatherCountdown, weatherTint } from './weather.js';
import { nearbyMobs } from './mobs.js';
import { depthMeters, drawQuestTracker } from './quests.js';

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

function panel(ctx, x, y, w, h, accent = 'rgba(130,220,240,0.35)') {
  ctx.fillStyle = 'rgba(7,12,22,0.72)';
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1;
  roundRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 8);
  ctx.stroke();
}

function label(ctx, text, x, y, color = 'rgba(180,205,225,0.72)', size = 9, align = 'left') {
  ctx.fillStyle = color;
  ctx.font = `${size}px "Courier New", monospace`;
  ctx.textAlign = align;
  ctx.fillText(text, x, y);
}

function clockText(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(whole / 60);
  return `${String(minutes).padStart(2, '0')}:${String(whole % 60).padStart(2, '0')}`;
}

function gemIcon(ctx, x, y, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = color;
  ctx.fillRect(-size / 2, -size / 2, size, size);
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.fillRect(-size / 4, -size / 4, size / 3, size / 3);
  ctx.restore();
}

function blockIcon(ctx, def, cx, cy, size) {
  const palette = def.palette ?? ['#555', '#666', '#777', '#444'];
  const half = size / 2;

  // Fixtures get their own glyphs: a torch should not look like a cube of dirt on the bar.
  if (def.fixture) {
    if (def.id === TORCH) {
      ctx.strokeStyle = palette[1];
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx, cy + half);
      ctx.lineTo(cx, cy + 1);
      ctx.stroke();
      ctx.fillStyle = '#ffc46a';
      ctx.beginPath();
      ctx.moveTo(cx, cy - half - 2);
      ctx.quadraticCurveTo(cx + 7, cy - 2, cx, cy + 2);
      ctx.quadraticCurveTo(cx - 7, cy - 2, cx, cy - half - 2);
      ctx.fill();
      ctx.fillStyle = '#fff4ca';
      ctx.beginPath();
      ctx.arc(cx, cy - 3, 2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    if (def.climb) {
      ctx.strokeStyle = palette[1];
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cx - half + 4, cy - half);
      ctx.lineTo(cx - half + 4, cy + half);
      ctx.moveTo(cx + half - 4, cy - half);
      ctx.lineTo(cx + half - 4, cy + half);
      ctx.stroke();
      ctx.lineWidth = 2;
      for (let i = -1; i <= 1; i += 1) {
        ctx.beginPath();
        ctx.moveTo(cx - half + 4, cy + i * 7);
        ctx.lineTo(cx + half - 4, cy + i * 7);
        ctx.stroke();
      }
      return;
    }
    ctx.fillStyle = '#1d3b44';
    ctx.fillRect(cx - half + 5, cy - half + 4, size - 10, size - 8);
    ctx.strokeStyle = '#7ef3ff';
    ctx.lineWidth = 1;
    ctx.strokeRect(cx - half + 5.5, cy - half + 4.5, size - 11, size - 9);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#a9ffff';
    ctx.fillRect(-4, -4, 8, 8);
    ctx.restore();
    return;
  }

  ctx.fillStyle = palette[1] ?? palette[0];
  ctx.fillRect(cx - half, cy - half, size, size);
  ctx.fillStyle = palette[2] ?? palette[0];
  ctx.fillRect(cx - half, cy - half, size, 3);
  ctx.fillRect(cx - half, cy - half, 3, size);
  ctx.fillStyle = palette[3] ?? palette[0];
  ctx.fillRect(cx - half, cy + half - 3, size, 3);
  ctx.fillRect(cx + half - 2, cy - half, 2, size);
  ctx.fillStyle = palette[0];
  for (let i = 0; i < 3; i += 1) {
    ctx.fillRect(cx - half + 5 + ((i * 7) % (size - 10)), cy - half + 7 + ((i * 5) % (size - 12)), 3, 2);
  }
  if (def.gem) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = def.id === 9 ? '#ffb9ff' : '#9bffff';
    ctx.fillRect(-4, -4, 8, 8);
    ctx.restore();
  }
}

function compassArrow(ctx, x, y, angle, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(8, 0);
  ctx.lineTo(-5, -5.5);
  ctx.lineTo(-2.5, 0);
  ctx.lineTo(-5, 5.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * The depth gauge. A signed metre count relative to the surface column under the robot, a track that
 * puts the surface line in the middle, and an arrow that points at whichever way the sky is. The
 * same number the tracker's third quest counts, so the two can never disagree.
 */
function drawDepthMeter(ctx, game, clock) {
  const p = game.player;
  const depth = depthMeters(game);
  const above = depth < 0;
  const magnitude = Math.abs(depth);
  const x = 22;
  const y = 384;
  const w = 268;
  const h = 112;

  panel(ctx, x, y, w, h);
  label(ctx, 'DEPTH GAUGE', x + 14, y + 17, 'rgba(160,235,245,0.7)', 9);
  ctx.textAlign = 'right';
  ctx.fillStyle = above ? '#ffc0f4' : '#9beeff';
  ctx.font = 'bold 10px "Courier New", monospace';
  ctx.fillText(above ? 'ABOVE SURFACE' : 'BELOW SURFACE', x + w - 14, y + 17);

  // The arrow and the big reading. It breathes a little while the robot is airborne, which is
  // what makes it read as a live instrument rather than a static plate.
  const pulse = 0.75 + 0.25 * Math.sin(clock * 4);
  const arrowX = x + 30;
  const arrowY = y + 48;
  ctx.save();
  ctx.translate(arrowX, arrowY);
  ctx.rotate(above ? -Math.PI / 2 : Math.PI / 2);
  ctx.fillStyle = above ? `rgba(255,157,226,${pulse})` : `rgba(126,243,255,${pulse})`;
  ctx.beginPath();
  ctx.moveTo(11, 0);
  ctx.lineTo(-7, -8);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-7, 8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.textAlign = 'left';
  ctx.fillStyle = above ? '#ffe0ff' : '#e8fdff';
  ctx.font = 'bold 30px "Courier New", monospace';
  ctx.fillText(String(magnitude), x + 48, y + 60);
  const digits = ctx.measureText(String(magnitude)).width;
  ctx.fillStyle = 'rgba(170,205,220,0.65)';
  ctx.font = 'bold 13px "Courier New", monospace';
  ctx.fillText('m', x + 52 + digits, y + 60);

  // Track: -40 m above the surface at the left edge, +80 m below at the right.
  const scale = { low: -40, high: 80 };
  const trackX = x + 16;
  const trackW = w - 32;
  const trackY = y + 82;
  const at = (value) => trackX + Math.max(0, Math.min(1, (value - scale.low) / (scale.high - scale.low))) * trackW;

  ctx.fillStyle = 'rgba(120,150,170,0.2)';
  ctx.fillRect(trackX, trackY, trackW, 4);

  const surfaceX = at(0);
  ctx.fillStyle = 'rgba(190,225,235,0.7)';
  ctx.fillRect(surfaceX - 1, trackY - 5, 2, 14);
  for (let mark = -40; mark <= 80; mark += 20) {
    const mx = at(mark);
    ctx.fillStyle = 'rgba(140,175,195,0.28)';
    ctx.fillRect(mx, trackY + 4, 1, 3);
    label(ctx, String(Math.abs(mark)), mx, trackY + 16, 'rgba(140,170,190,0.4)', 7, 'center');
  }

  const markerX = at(depth);
  ctx.fillStyle = above ? 'rgba(255,157,226,0.32)' : 'rgba(110,241,255,0.32)';
  ctx.fillRect(Math.min(markerX, surfaceX), trackY + 1, Math.abs(markerX - surfaceX), 2);
  ctx.fillStyle = above ? '#ffb9ff' : '#6ef1ff';
  ctx.fillRect(markerX - 2, trackY - 7, 4, 18);
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.fillRect(markerX - 1, trackY - 9, 2, 2);

  label(ctx, 'SKY', trackX + 8, trackY - 3, 'rgba(160,190,210,0.45)', 7, 'center');
  label(ctx, 'DEEP', trackX + trackW - 8, trackY - 3, 'rgba(160,190,210,0.45)', 7, 'center');
  label(ctx, '0', surfaceX, trackY - 3, 'rgba(210,240,250,0.6)', 7, 'center');
}

export function drawHud(ctx, game, clock) {
  const p = game.player;
  const data = game.worldData;
  const column = Math.max(0, Math.min(data.surface.length - 1, Math.floor(p.x + p.width / 2)));
  const surface = data.surface[column];
  const feet = p.y + p.height;
  const chest = p.y + p.height / 2;
  // "Up" is the middle of the body, not the boots: on the ceiling the boots point at the sky.
  const above = chest < surface;
  const meters = Math.round(Math.abs(feet - surface) * 2);
  const canFlip = p.energy >= ENERGY.flipCost;
  const onCeiling = p.gravityDir === -1;

  // --- gems -------------------------------------------------------------------------------
  panel(ctx, 22, 18, 268, 92);
  label(ctx, 'VOXELFLIP // GLOW GEMS', 36, 36, 'rgba(160,235,245,0.75)');
  gemIcon(ctx, 44, 66, 13, '#43e0e0');
  ctx.fillStyle = game.gems >= GEM_TOTAL ? '#a8fff0' : '#f2fbff';
  ctx.font = 'bold 27px "Courier New", monospace';
  ctx.textAlign = 'left';
  ctx.fillText(String(game.gems).padStart(2, '0'), 64, 75);
  ctx.fillStyle = 'rgba(170,205,220,0.6)';
  ctx.font = '12px "Courier New", monospace';
  ctx.fillText(`/${GEM_TOTAL}`, 104, 74);
  const missing = GEM_TOTAL - game.gems;
  label(
    ctx,
    missing === 0 ? 'PORTAL AWAKE' : `${missing} TO THE PORTAL`,
    136,
    72,
    missing === 0 ? '#8dffcf' : 'rgba(170,205,220,0.5)',
    9,
  );
  if (game.stats.deepGems > 0) {
    label(ctx, `DEEP ${game.stats.deepGems}/3`, 276, 90, 'rgba(140,236,255,0.55)', 8, 'right');
  }

  // Twelve pips: the first eight are ground gems, the last four are the void gems.
  for (let i = 0; i < GEM_TOTAL; i += 1) {
    const rare = i >= GROUND_GEMS;
    const filled = rare
      ? i - GROUND_GEMS < game.rareGems
      : i < Math.min(GROUND_GEMS, game.gems - game.rareGems);
    const px = 38 + i * 19.5;
    ctx.save();
    ctx.translate(px, 92);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = filled ? (rare ? '#f0b7ff' : '#9bffff') : 'rgba(120,150,170,0.18)';
    ctx.fillRect(-3.5, -3.5, 7, 7);
    ctx.restore();
    if (filled) {
      ctx.fillStyle = 'rgba(220,255,255,0.25)';
      ctx.fillRect(px - 1, 92 - 1, 2, 2);
    }
  }

  // --- side and depth ---------------------------------------------------------------------
  panel(ctx, 22, 120, 268, 58);
  label(ctx, 'GRAVITY', 36, 137, 'rgba(170,205,225,0.66)', 8);
  ctx.fillStyle = onCeiling ? '#ffb9ff' : '#8cecff';
  ctx.font = 'bold 15px "Courier New", monospace';
  ctx.textAlign = 'left';
  const side = onCeiling ? (p.onGround ? 'ON THE CEILING' : 'FLOATING UP') : p.onGround ? 'ON THE GROUND' : 'IN THE AIR';
  ctx.fillText(side, 36, 156);
  ctx.font = 'bold 14px "Courier New", monospace';
  ctx.textAlign = 'right';
  ctx.fillStyle = above ? '#ffd9ff' : '#d8f4ff';
  ctx.fillText(`${above ? 'ALT' : 'DEPTH'} ${meters} m`, 276, 156);

  const railX = 36;
  const railY = 165;
  const railW = 240;
  ctx.fillStyle = 'rgba(120,150,170,0.18)';
  ctx.fillRect(railX, railY, railW, 4);
  const surfaceMark = railX + railW / 2;
  ctx.fillStyle = 'rgba(160,210,225,0.55)';
  ctx.fillRect(surfaceMark - 1, railY - 3, 2, 10);
  const markerX = railX + Math.max(0, Math.min(1, 0.5 + ((feet - surface) / 70) * 0.5)) * railW;
  ctx.fillStyle = above ? '#e264f0' : '#6ef1ff';
  ctx.fillRect(markerX - 2, railY - 5, 4, 14);
  ctx.fillStyle = above ? 'rgba(226,100,240,0.35)' : 'rgba(110,241,255,0.35)';
  ctx.fillRect(Math.min(markerX, surfaceMark), railY + 1, Math.abs(markerX - surfaceMark), 2);
  label(ctx, 'SKY', railX + 8, railY + 17, 'rgba(160,190,210,0.5)', 8, 'center');
  label(ctx, 'FLOOR', railX + railW - 12, railY + 17, 'rgba(160,190,210,0.5)', 8, 'center');

  // --- flip charge ------------------------------------------------------------------------
  panel(ctx, 22, 188, 268, 56);
  label(ctx, 'FLIP CHARGE', 36, 205, 'rgba(170,205,225,0.66)', 8);
  ctx.textAlign = 'right';
  ctx.fillStyle = canFlip ? 'rgba(150,255,240,0.85)' : 'rgba(255,160,130,0.85)';
  ctx.font = 'bold 10px "Courier New", monospace';
  ctx.fillText(`${Math.round(p.energy)} / ${ENERGY.max}`, 276, 205);
  ctx.fillStyle = canFlip ? 'rgba(126,243,255,0.95)' : 'rgba(255,140,110,0.9)';
  ctx.beginPath();
  ctx.arc(31, 202, 2.6, 0, Math.PI * 2);
  ctx.fill();

  const barX = 36;
  const barY = 213;
  const barW = 240;
  const barH = 13;
  ctx.fillStyle = 'rgba(4,8,16,0.85)';
  roundRect(ctx, barX, barY, barW, barH, 3);
  ctx.fill();
  const fill = ctx.createLinearGradient(barX, 0, barX + barW, 0);
  if (canFlip) {
    fill.addColorStop(0, '#1d8f9b');
    fill.addColorStop(1, '#8dffec');
  } else {
    fill.addColorStop(0, '#8f3424');
    fill.addColorStop(1, '#ff9b69');
  }
  ctx.fillStyle = fill;
  const fraction = Math.max(0, Math.min(1, p.energy / ENERGY.max));
  roundRect(ctx, barX + 1, barY + 1, (barW - 2) * fraction, barH - 2, 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(3,8,14,0.55)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 10; i += 1) {
    const x = barX + (barW / 10) * i;
    ctx.beginPath();
    ctx.moveTo(x, barY + 1);
    ctx.lineTo(x, barY + barH - 1);
    ctx.stroke();
  }
  const costX = barX + (ENERGY.flipCost / ENERGY.max) * barW;
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.moveTo(costX, barY - 2);
  ctx.lineTo(costX, barY + barH + 2);
  ctx.stroke();

  label(ctx, game.gems < 1 ? 'LOCKED — MINE ONE GLOW GEM' : `PRESS F TO FLIP  (-${ENERGY.flipCost})`, 36, 239, game.gems < 1 ? 'rgba(255,170,140,0.72)' : 'rgba(170,210,225,0.62)', 8);
  label(ctx, game.gems < 1 ? 'NO FLIP YET' : 'FRUIT +46', 276, 239, 'rgba(120,225,240,0.7)', 8, 'right');

  // --- quest chain and depth gauge ----------------------------------------------------------
  drawQuestTracker(ctx, game, clock);
  drawDepthMeter(ctx, game, clock);

  // --- clock ------------------------------------------------------------------------------
  panel(ctx, VIEW.width - 258, 18, 236, 58);
  label(ctx, 'RUN TIME', VIEW.width - 244, 35, 'rgba(170,205,225,0.66)', 8);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#f2fbff';
  ctx.font = 'bold 22px "Courier New", monospace';
  ctx.fillText(clockText(game.time), VIEW.width - 36, 55);
  label(ctx, `SEED ${game.seed}`, VIEW.width - 244, 66, 'rgba(150,180,200,0.5)', 8);

  // --- weather and region ------------------------------------------------------------------
  const weather = game.weather;
  if (weather) {
    const tint = weatherTint(weather);
    panel(ctx, VIEW.width - 258, 84, 236, 46);
    ctx.fillStyle = `rgba(${tint.r},${tint.g},${tint.b},0.9)`;
    ctx.beginPath();
    ctx.arc(VIEW.width - 244, 100, 3.2, 0, Math.PI * 2);
    ctx.fill();
    label(ctx, tint.label, VIEW.width - 236, 103, '#dff4ff', 10);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(165,200,215,0.55)';
    ctx.font = '8px "Courier New", monospace';
    ctx.fillText(`TURNS IN ${clockText(weatherCountdown(weather))}`, VIEW.width - 36, 102);
    const here = Math.max(0, Math.min(data.surface.length - 1, Math.floor(p.x + p.width / 2)));
    const deep = p.y + p.height / 2 >= (data.magmaTop ?? game.world.height);
    const region = deep ? BIOME_NAMES[BIOME.magma] : data.cold?.[here] ? BIOME_NAMES[BIOME.ice] : BIOME_NAMES[BIOME.forest];
    const near = nearbyMobs(game);
    label(ctx, region, VIEW.width - 244, 121, deep ? 'rgba(255,160,110,0.75)' : 'rgba(160,220,235,0.6)', 8);
    ctx.textAlign = 'right';
    ctx.fillStyle = near > 0 ? 'rgba(255,150,140,0.85)' : 'rgba(150,185,200,0.42)';
    ctx.font = '8px "Courier New", monospace';
    ctx.fillText(near > 0 ? `${near} CREATURE${near > 1 ? 'S' : ''} NEAR` : 'NO MOVEMENT NEAR', VIEW.width - 36, 121);
    ctx.textAlign = 'left';
  }

  // --- portal compass ---------------------------------------------------------------------
  if (game.portalOpen) {
    const mouthX = game.portal.x;
    const mouthY = game.portal.y + game.portal.height / 2;
    const dx = mouthX - (p.x + p.width / 2);
    const dy = mouthY - (p.y + p.height / 2);
    const distance = Math.round(Math.hypot(dx, dy) * 2);
    const screenX = mouthX * TILE - game.camera.x;
    const onScreen = screenX > 40 && screenX < VIEW.width - 40;
    const panelX = VIEW.width / 2 - 116;
    panel(ctx, panelX, 18, 232, 46, 'rgba(130,255,235,0.7)');
    compassArrow(ctx, panelX + 20, 41, Math.atan2(dy, dx), 'rgba(126,243,255,0.95)');
    label(ctx, 'PORTAL OPEN', VIEW.width / 2 + 8, 35, '#b9fff4', 11, 'center');
    const vertical = dy < -2 ? 'ABOVE YOU' : dy > 2 ? 'BELOW YOU' : 'LEVEL WITH YOU';
    const direction = onScreen ? vertical : dx < 0 ? '◀ WEST' : 'EAST ▶';
    label(ctx, `${direction}  ·  ${distance} m`, VIEW.width / 2 + 8, 51, 'rgba(200,250,255,0.75)', 9, 'center');

    if (!onScreen) {
      const arrowX = dx < 0 ? 18 : VIEW.width - 18;
      ctx.save();
      ctx.translate(arrowX, VIEW.height / 2);
      ctx.rotate(dx < 0 ? Math.PI : 0);
      ctx.fillStyle = 'rgba(130,255,235,0.5)';
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(12, 0);
      ctx.lineTo(0, 10);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  } else {
    panel(ctx, VIEW.width / 2 - 120, 18, 240, 42, 'rgba(110,140,165,0.25)');
    label(ctx, 'THE PORTAL IS DORMANT', VIEW.width / 2, 35, 'rgba(190,220,235,0.78)', 10, 'center');
    label(ctx, `${GEM_TOTAL - game.gems} GEMS STILL BURIED`, VIEW.width / 2, 49, 'rgba(150,180,195,0.55)', 8, 'center');
  }

  // --- build bar --------------------------------------------------------------------------
  const slotSize = 58;
  const gap = 7;
  const barTotal = HOTBAR.length * slotSize + (HOTBAR.length - 1) * gap;
  const startX = (VIEW.width - barTotal) / 2;
  const shelfY = VIEW.height - 78;
  const selected = BLOCKS[HOTBAR[game.hotbarIndex]];
  label(
    ctx,
    `${selected.name.toUpperCase()}  ·  ${game.inventory[HOTBAR[game.hotbarIndex]] ?? 0} LEFT`,
    VIEW.width / 2,
    shelfY - 11,
    'rgba(220,245,255,0.75)',
    10,
    'center',
  );

  for (let i = 0; i < HOTBAR.length; i += 1) {
    const id = HOTBAR[i];
    const x = startX + i * (slotSize + gap);
    const active = i === game.hotbarIndex;
    const y = shelfY - (active ? 3 : 0);
    ctx.fillStyle = active ? 'rgba(17,44,52,0.92)' : 'rgba(7,12,22,0.72)';
    roundRect(ctx, x, y, slotSize, slotSize, 6);
    ctx.fill();
    ctx.strokeStyle = active ? '#7ef3ff' : 'rgba(120,160,180,0.3)';
    ctx.lineWidth = active ? 2 : 1;
    roundRect(ctx, x + (active ? 1 : 0.5), y + (active ? 0.5 : 0.5), slotSize - (active ? 2 : 1), slotSize - 1, 6);
    ctx.stroke();
    blockIcon(ctx, BLOCKS[id], x + slotSize / 2, y + slotSize / 2 - 2, 26);
    label(ctx, String(i + 1), x + 6, y + 12, active ? '#7ef3ff' : 'rgba(150,180,200,0.55)', 9);
    const count = game.inventory[id] ?? 0;
    label(ctx, String(count), x + slotSize - 6, y + slotSize - 7, count > 0 ? '#f2fbff' : 'rgba(240,130,110,0.8)', 12, 'right');
  }

  // --- control hints ----------------------------------------------------------------------
  label(ctx, 'A / D  MOVE   ·   SPACE  JUMP / CLIMB', 24, VIEW.height - 22, 'rgba(160,190,210,0.4)', 8);
  label(ctx, 'LMB  MINE   ·   RMB  BUILD   ·   1-8  SELECT', 24, VIEW.height - 10, 'rgba(160,190,210,0.4)', 8);
  label(
    ctx,
    game.muted ? 'MUTED [M]' : 'C  CRAFT   ·   F  FLIP   ·   V  FX   ·   M  MUTE',
    VIEW.width - 24,
    VIEW.height - 22,
    game.muted ? 'rgba(255,170,140,0.7)' : 'rgba(160,190,210,0.4)',
    8,
    'right',
  );
  label(ctx, 'R  NEW SEED   ·   ESC  PAUSE', VIEW.width - 24, VIEW.height - 10, 'rgba(160,190,210,0.4)', 8, 'right');

  // --- what the cursor is over ------------------------------------------------------------
  if (game.mode === 'play' && game.aim.inReach && game.aim.id !== 0) {
    const id = game.aim.id;
    const def = BLOCKS[id];
    const text = def.decor ? `${def.name.toUpperCase()} — SCENERY` : def.gem ? `${def.name.toUpperCase()} — MINE IT` : def.name.toUpperCase();
    const mx = game.aim.tileX * TILE - game.camera.x + TILE / 2;
    const my = game.aim.tileY * TILE - game.camera.y - 7;
    ctx.textAlign = 'center';
    ctx.font = 'bold 9px "Courier New", monospace';
    const width = ctx.measureText(text).width + 12;
    ctx.fillStyle = 'rgba(5,10,18,0.72)';
    roundRect(ctx, mx - width / 2, my - 11, width, 15, 3);
    ctx.fill();
    ctx.fillStyle = def.decor ? '#9fe0a0' : def.gem ? '#9bffff' : id === LAVA ? '#ff9b69' : id === SPIKE ? '#d9c2ff' : 'rgba(220,240,250,0.8)';
    ctx.fillText(text, mx, my);
  }

  // --- banner -----------------------------------------------------------------------------
  if (game.message.life > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, game.message.life * 1.4);
    const cx = VIEW.width / 2;
    const baseY = 112;
    const tall = game.message.sub ? 48 : 32;
    ctx.textAlign = 'center';
    ctx.font = 'bold 23px "Courier New", monospace';
    const width = Math.max(220, ctx.measureText(game.message.text).width + 64);
    ctx.fillStyle = 'rgba(5,10,18,0.72)';
    roundRect(ctx, cx - width / 2, baseY - 24, width, tall, 7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(126,243,255,0.3)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#b9fff4';
    ctx.fillText(game.message.text, cx, baseY);
    if (game.message.sub) {
      ctx.fillStyle = 'rgba(200,230,240,0.7)';
      ctx.font = '10px "Courier New", monospace';
      ctx.fillText(game.message.sub, cx, baseY + 17);
    }
    ctx.restore();
  }

  // --- bench prompt -----------------------------------------------------------------------
  if (game.mode === 'play' && !game.crafting.open) {
    const ready = BLOCKS[TORCH] && (game.inventory[TORCH] ?? 0) > 0;
    const crafted = game.stats.crafted ?? 0;
    label(
      ctx,
      crafted === 0 ? 'PRESS C — TORCHES, LADDERS, GEM LANTERNS' : `C  CRAFTING BENCH  ·  ${crafted} MADE`,
      VIEW.width - 24,
      VIEW.height - 34,
      ready ? 'rgba(255,200,130,0.6)' : 'rgba(160,190,210,0.35)',
      8,
      'right',
    );
  }

  // --- low charge warning -----------------------------------------------------------------
  if (game.gems > 0 && p.energy < ENERGY.flipCost * 0.5) {
    const alpha = 0.28 + 0.22 * Math.sin(clock * 5);
    ctx.strokeStyle = `rgba(255,120,100,${alpha})`;
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, VIEW.width - 4, VIEW.height - 4);
  }
}

export { roundRect };
