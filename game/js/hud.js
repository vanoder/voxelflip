// The heads-up display of a run: gem progress, the flip-charge meter, a side-of-the-world gauge
// with depth or altitude, the six-slot hotbar with live counts, a portal compass, the clock, and
// short banners. The HUD is painted in screen space after the shaken world.
//
// When the twelfth gem wakes the portal, the compass grows a small arrow that points at the portal
// from wherever the player is, plus an edge chevron while it is off screen. That turns "return to
// the surface" from a memory test into a direction you can follow.
import {
  BLOCKS,
  ENERGY,
  GEM_TOTAL,
  GROUND_GEMS,
  HOTBAR,
  LAVA,
  SPIKE,
  TILE,
  VIEW,
} from './config.js';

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

function label(ctx, text, x, y, color = 'rgba(180,205,225,0.72)', size = 9) {
  ctx.fillStyle = color;
  ctx.font = `${size}px "Courier New", monospace`;
  ctx.textAlign = 'left';
  ctx.fillText(text, x, y);
}

function timeText(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  const m = Math.floor(whole / 60);
  const s = whole % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** A small filled chevron rotated to a screen-space angle, used by the portal compass. */
function directionArrow(ctx, x, y, angle, color) {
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

export function drawHud(ctx, game, clock) {
  const p = game.player;
  const world = game.worldData;
  const surface = world.surface[Math.max(0, Math.min(world.surface.length - 1, Math.floor(p.x + p.width / 2)))];
  const feet = p.y + p.height;
  const middle = p.y + p.height / 2;
  // "Above the shelf" is where the body sits, not where its boots are: while standing on the
  // ceiling the boots are the part closest to the ground, and they would read as "below".
  const above = middle < surface;
  const distanceTiles = Math.abs(feet - surface);
  const meters = Math.round(distanceTiles * 2);
  const flipReady = p.energy >= ENERGY.flipCost;
  const atCeiling = p.gravityDir === -1;

  // --- gem panel -----------------------------------------------------------------
  panel(ctx, 22, 18, 268, 92);
  label(ctx, 'VOXELFLIP // GLOW GEMS', 36, 36, 'rgba(160,235,245,0.75)', 9);
  drawGemIcon(ctx, 44, 66, 13, '#43e0e0');
  ctx.fillStyle = game.gems >= GEM_TOTAL ? '#a8fff0' : '#f2fbff';
  ctx.font = 'bold 27px "Courier New", monospace';
  ctx.textAlign = 'left';
  ctx.fillText(String(game.gems).padStart(2, '0'), 64, 75);
  ctx.fillStyle = 'rgba(170,205,220,0.6)';
  ctx.font = '12px "Courier New", monospace';
  ctx.fillText(`/${GEM_TOTAL}`, 104, 74);
  const need = GEM_TOTAL - game.gems;
  ctx.fillStyle = need === 0 ? '#8dffcf' : 'rgba(170,205,220,0.5)';
  ctx.font = '9px "Courier New", monospace';
  ctx.fillText(need === 0 ? 'PORTAL AWAKE' : `${need} TO THE PORTAL`, 136, 72);
  if (game.stats.deepGems > 0) {
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(140,236,255,0.55)';
    ctx.font = '8px "Courier New", monospace';
    ctx.fillText(`DEEP ${game.stats.deepGems}/3`, 276, 90);
    ctx.textAlign = 'left';
  }

  for (let i = 0; i < GEM_TOTAL; i += 1) {
    const rare = i >= GROUND_GEMS;
    const groundFilled = !rare && i < Math.min(GROUND_GEMS, game.gems - game.rareGems);
    const gemFilled = rare && i - GROUND_GEMS < game.rareGems;
    const px = 38 + i * 19.5;
    const py = 92;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = gemFilled
      ? '#f0b7ff'
      : groundFilled
        ? '#9bffff'
        : 'rgba(120,150,170,0.18)';
    ctx.fillRect(-3.5, -3.5, 7, 7);
    ctx.restore();
    if (gemFilled || groundFilled) {
      ctx.fillStyle = 'rgba(220,255,255,0.25)';
      ctx.fillRect(px - 1, py - 1, 2, 2);
    }
  }

  // --- side and depth gauge ------------------------------------------------------
  panel(ctx, 22, 120, 268, 58);
  label(ctx, 'GRAVITY', 36, 137, 'rgba(170,205,225,0.66)', 8);
  ctx.fillStyle = atCeiling ? '#ffb9ff' : '#8cecff';
  ctx.font = 'bold 15px "Courier New", monospace';
  ctx.textAlign = 'left';
  const sideText = atCeiling ? (p.onGround ? 'ON THE CEILING' : 'FLOATING UP') : p.onGround ? 'ON THE GROUND' : 'IN THE AIR';
  ctx.fillText(sideText, 36, 156);
  ctx.font = 'bold 14px "Courier New", monospace';
  ctx.textAlign = 'right';
  ctx.fillStyle = above ? '#ffd9ff' : '#d8f4ff';
  ctx.fillText(`${above ? 'ALT' : 'DEPTH'} ${meters} m`, 276, 156);
  // gauge rail
  const railX = 36;
  const railY = 165;
  const railW = 240;
  ctx.fillStyle = 'rgba(120,150,170,0.18)';
  ctx.fillRect(railX, railY, railW, 4);
  const surfaceMark = railX + railW / 2;
  ctx.fillStyle = 'rgba(160,210,225,0.55)';
  ctx.fillRect(surfaceMark - 1, railY - 3, 2, 10);
  const pos = Math.max(0, Math.min(1, 0.5 + ((feet - surface) / 70) * 0.5));
  const markerX = railX + pos * railW;
  ctx.fillStyle = above ? '#e264f0' : '#6ef1ff';
  ctx.fillRect(markerX - 2, railY - 5, 4, 14);
  ctx.fillStyle = above ? 'rgba(226,100,240,0.35)' : 'rgba(110,241,255,0.35)';
  ctx.fillRect(Math.min(markerX, surfaceMark), railY + 1, Math.abs(markerX - surfaceMark), 2);
  ctx.fillStyle = 'rgba(160,190,210,0.5)';
  ctx.font = '8px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('SKY', railX + 8, railY + 17);
  ctx.fillText('FLOOR', railX + railW - 12, railY + 17);

  // --- flip charge ---------------------------------------------------------------
  panel(ctx, 22, 188, 268, 56);
  label(ctx, 'FLIP CHARGE', 36, 205, 'rgba(170,205,225,0.66)', 8);
  ctx.textAlign = 'right';
  ctx.fillStyle = flipReady ? 'rgba(150,255,240,0.85)' : 'rgba(255,160,130,0.85)';
  ctx.font = 'bold 10px "Courier New", monospace';
  ctx.fillText(`${Math.round(p.energy)} / ${ENERGY.max}`, 276, 205);
  // A small lamp beside the label tells at a glance whether a flip is affordable.
  ctx.fillStyle = flipReady ? 'rgba(126,243,255,0.95)' : 'rgba(255,140,110,0.9)';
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
  const fraction = Math.max(0, Math.min(1, p.energy / ENERGY.max));
  const fillGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
  if (flipReady) {
    fillGrad.addColorStop(0, '#1d8f9b');
    fillGrad.addColorStop(1, '#8dffec');
  } else {
    fillGrad.addColorStop(0, '#8f3424');
    fillGrad.addColorStop(1, '#ff9b69');
  }
  ctx.fillStyle = fillGrad;
  roundRect(ctx, barX + 1, barY + 1, (barW - 2) * fraction, barH - 2, 2);
  ctx.fill();
  // segment ticks and the flip-cost line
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
  ctx.textAlign = 'left';
  ctx.fillStyle = game.gems < 1 ? 'rgba(255,170,140,0.72)' : 'rgba(170,210,225,0.62)';
  ctx.font = '8px "Courier New", monospace';
  ctx.fillText(game.gems < 1 ? 'LOCKED — MINE ONE GLOW GEM' : `PRESS F TO FLIP  (-${ENERGY.flipCost})`, 36, 239);
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(120,225,240,0.7)';
  ctx.fillText(game.gems < 1 ? 'NO FLIP YET' : 'FRUIT +46', 276, 239);

  // --- clock and seed ------------------------------------------------------------
  panel(ctx, VIEW.width - 258, 18, 236, 58);
  label(ctx, 'RUN TIME', VIEW.width - 244, 35, 'rgba(170,205,225,0.66)', 8);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#f2fbff';
  ctx.font = 'bold 22px "Courier New", monospace';
  ctx.fillText(timeText(game.time), VIEW.width - 36, 55);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(150,180,200,0.5)';
  ctx.font = '8px "Courier New", monospace';
  ctx.fillText(`SEED ${game.seed}`, VIEW.width - 244, 66);

  // --- portal compass + direction arrow ------------------------------------------
  if (game.portalOpen) {
    const px = game.portal.x;
    const py = game.portal.y + game.portal.height / 2;
    const dx = px - (p.x + p.width / 2);
    const dy = py - (p.y + p.height / 2);
    const dist = Math.round(Math.hypot(dx, dy) * 2);
    const screenX = px * TILE - game.camera.x;
    const onScreen = screenX > 40 && screenX < VIEW.width - 40;
    const panelX = VIEW.width / 2 - 116;
    panel(ctx, panelX, 18, 232, 46, 'rgba(130,255,235,0.7)');
    directionArrow(ctx, panelX + 20, 41, Math.atan2(dy, dx), 'rgba(126,243,255,0.95)');
    ctx.fillStyle = '#b9fff4';
    ctx.font = 'bold 11px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('PORTAL OPEN', VIEW.width / 2 + 8, 35);
    ctx.fillStyle = 'rgba(200,250,255,0.75)';
    ctx.font = '9px "Courier New", monospace';
    const vertical = dy < -2 ? 'ABOVE YOU' : dy > 2 ? 'BELOW YOU' : 'LEVEL WITH YOU';
    const dir = onScreen ? vertical : dx < 0 ? '◀ WEST' : 'EAST ▶';
    ctx.fillText(`${dir}  ·  ${dist} m`, VIEW.width / 2 + 8, 51);
    // edge arrow
    if (!onScreen) {
      const arrowX = dx < 0 ? 18 : VIEW.width - 18;
      const arrowY = VIEW.height / 2;
      ctx.save();
      ctx.translate(arrowX, arrowY);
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
    const need = GEM_TOTAL - game.gems;
    panel(ctx, VIEW.width / 2 - 120, 18, 240, 42, 'rgba(110,140,165,0.25)');
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(190,220,235,0.78)';
    ctx.font = 'bold 10px "Courier New", monospace';
    ctx.fillText('THE PORTAL IS DORMANT', VIEW.width / 2, 35);
    ctx.fillStyle = 'rgba(150,180,195,0.55)';
    ctx.font = '8px "Courier New", monospace';
    ctx.fillText(`${need} GEMS STILL BURIED`, VIEW.width / 2, 49);
  }

  // --- hotbar --------------------------------------------------------------------
  const slot = 58;
  const gap = 7;
  const total = HOTBAR.length * slot + (HOTBAR.length - 1) * gap;
  const startX = (VIEW.width - total) / 2;
  const y = VIEW.height - 78;
  const selected = BLOCKS[HOTBAR[game.hotbarIndex]];
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(220,245,255,0.75)';
  ctx.font = 'bold 10px "Courier New", monospace';
  ctx.fillText(`${selected.name.toUpperCase()}  ·  ${game.inventory[HOTBAR[game.hotbarIndex]] ?? 0} LEFT`, VIEW.width / 2, y - 11);
  for (let i = 0; i < HOTBAR.length; i += 1) {
    const id = HOTBAR[i];
    const def = BLOCKS[id];
    const x = startX + i * (slot + gap);
    const active = i === game.hotbarIndex;
    ctx.fillStyle = active ? 'rgba(17,44,52,0.92)' : 'rgba(7,12,22,0.72)';
    roundRect(ctx, x, y - (active ? 3 : 0), slot, slot, 6);
    ctx.fill();
    ctx.strokeStyle = active ? '#7ef3ff' : 'rgba(120,160,180,0.3)';
    ctx.lineWidth = active ? 2 : 1;
    roundRect(ctx, x + (active ? 1 : 0.5), y - (active ? 3 : 0) + 0.5, slot - (active ? 2 : 1), slot - 1, 6);
    ctx.stroke();
    drawBlockIcon(ctx, def, x + slot / 2, y - (active ? 3 : 0) + slot / 2 - 2, 26);
    ctx.fillStyle = active ? '#7ef3ff' : 'rgba(150,180,200,0.55)';
    ctx.font = 'bold 9px "Courier New", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(String(i + 1), x + 6, y - (active ? 3 : 0) + 12);
    ctx.textAlign = 'right';
    ctx.fillStyle = (game.inventory[id] ?? 0) > 0 ? '#f2fbff' : 'rgba(240,130,110,0.8)';
    ctx.font = 'bold 12px "Courier New", monospace';
    ctx.fillText(String(game.inventory[id] ?? 0), x + slot - 6, y - (active ? 3 : 0) + slot - 7);
  }

  // --- control hints -------------------------------------------------------------
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(160,190,210,0.4)';
  ctx.font = '8px "Courier New", monospace';
  ctx.fillText('A / D  MOVE   ·   SPACE  JUMP', 24, VIEW.height - 22);
  ctx.fillText('LMB  MINE   ·   RMB  BUILD   ·   1-6  SELECT', 24, VIEW.height - 10);
  ctx.textAlign = 'right';
  ctx.fillStyle = game.muted ? 'rgba(255,170,140,0.7)' : 'rgba(160,190,210,0.4)';
  ctx.fillText(game.muted ? 'MUTED [M]' : 'F  FLIP   ·   M  MUTE', VIEW.width - 24, VIEW.height - 22);
  ctx.fillStyle = 'rgba(160,190,210,0.4)';
  ctx.fillText('R  NEW SEED   ·   ESC  PAUSE', VIEW.width - 24, VIEW.height - 10);

  // --- target label near the aim -------------------------------------------------
  if (game.mode === 'play' && game.aim.inReach) {
    const id = game.aim.id;
    if (id !== 0) {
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
      ctx.fillStyle = def.decor
        ? '#9fe0a0'
        : def.gem
          ? '#9bffff'
          : id === LAVA
            ? '#ff9b69'
            : id === SPIKE
              ? '#d9c2ff'
              : 'rgba(220,240,250,0.8)';
      ctx.fillText(text, mx, my);
    }
  }

  // --- banner --------------------------------------------------------------------
  if (game.message.life > 0) {
    const alpha = Math.min(1, game.message.life * 1.4);
    ctx.save();
    ctx.globalAlpha = alpha;
    const cx = VIEW.width / 2;
    const yBase = 112;
    ctx.textAlign = 'center';
    ctx.font = 'bold 23px "Courier New", monospace';
    const w = Math.max(220, ctx.measureText(game.message.text).width + 64);
    ctx.fillStyle = 'rgba(5,10,18,0.72)';
    roundRect(ctx, cx - w / 2, yBase - 24, w, game.message.sub ? 48 : 32, 7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(126,243,255,0.3)';
    ctx.lineWidth = 1;
    roundRect(ctx, cx - w / 2 + 0.5, yBase - 23.5, w - 1, (game.message.sub ? 48 : 32) - 1, 7);
    ctx.stroke();
    ctx.fillStyle = '#b9fff4';
    ctx.fillText(game.message.text, cx, yBase);
    if (game.message.sub) {
      ctx.fillStyle = 'rgba(200,230,240,0.7)';
      ctx.font = '10px "Courier New", monospace';
      ctx.fillText(game.message.sub, cx, yBase + 17);
    }
    ctx.restore();
  }

  // --- low energy warning --------------------------------------------------------
  if (game.gems > 0 && p.energy < ENERGY.flipCost * 0.5) {
    const a = 0.28 + 0.22 * Math.sin(clock * 5);
    ctx.strokeStyle = `rgba(255,120,100,${a})`;
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, VIEW.width - 4, VIEW.height - 4);
  }
}

function drawGemIcon(ctx, x, y, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = color;
  ctx.fillRect(-size / 2, -size / 2, size, size);
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.fillRect(-size / 4, -size / 4, size / 3, size / 3);
  ctx.restore();
}

function drawBlockIcon(ctx, def, cx, cy, size) {
  const palette = def.palette ?? ['#555', '#666', '#777', '#444'];
  const half = size / 2;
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
  if (def.id === 8 || def.id === 9) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = def.id === 9 ? '#ffb9ff' : '#9bffff';
    ctx.fillRect(-4, -4, 8, 8);
    ctx.restore();
  }
  if (def.id === 2) {
    ctx.fillStyle = '#59aa4c';
    ctx.fillRect(cx - half, cy - half, size, 4);
  }
}

export { roundRect };
