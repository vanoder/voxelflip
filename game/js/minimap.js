// A small survey map in the corner. The world is 200 x 96 tiles, so one tile fits in roughly one
// map pixel: the map is drawn straight from the grid, but only the cells the robot has actually
// been near. Fog is permanent per run, which makes the map a record of where you have been.
//
// The map also carries the two things a miner wants to find again: gem sites that have been seen
// (a mined gem disappears from the map) and the portal, once it is on the survey.
import { AIR, BEDROCK, BLOCKS, GEM_TOTAL, MINIMAP, TILE, VIEW } from './config.js';

/** One byte per tile: 0 unseen, 1 walked, 2 walked and currently lit by the survey radius. */
export function createExploration(width, height) {
  return { width, height, cells: new Uint8Array(width * height), revealed: 0 };
}

export function resetExploration(exploration) {
  exploration.cells.fill(0);
  exploration.revealed = 0;
}

/**
 * Reveal a disc around a tile. Called every simulation step from the player's column; a disc of
 * radius 9 costs about 250 writes, which is nothing next to the tile loop in the renderer.
 */
export function revealAround(game, tileX, tileY, radius = MINIMAP.reveal) {
  const map = game.exploration;
  if (!map) return;
  const r2 = radius * radius;
  for (let dy = -radius; dy <= radius; dy += 1) {
    const y = tileY + dy;
    if (y < 0 || y >= map.height) continue;
    for (let dx = -radius; dx <= radius; dx += 1) {
      if (dx * dx + dy * dy > r2) continue;
      const x = tileX + dx;
      if (x < 0 || x >= map.width) continue;
      const index = y * map.width + x;
      if (map.cells[index] === 0) {
        map.cells[index] = 1;
        map.revealed += 1;
      }
    }
  }
}

/** Which columns are on the survey, for the HUD's "mapped" percentage. */
export function exploredFraction(game) {
  const map = game.exploration;
  if (!map) return 0;
  return map.revealed / (map.width * map.height);
}

/** A tiny colour for a tile on the map: the biome palette, flattened. */
function tileColor(game, x, y) {
  const id = game.world.get(x, y);
  if (id === AIR) return null;
  if (id === BEDROCK) return '#1a1d26';
  const def = BLOCKS[id];
  if (!def) return null;
  if (def.gem) return def.id === 9 ? '#e264f0' : '#43e0e0';
  if (def.hazard) return def.id === 10 ? '#e9581f' : '#7d5fa8';
  if (def.light) return '#ffc46a';
  return def.palette ? def.palette[0] : '#454a58';
}

/**
 * Paint the survey. Two passes: the rock, then the marks (gems, portal, player, and the visible
 * window of the camera as a faint rectangle). The map never shows a tile the player has not seen.
 */
export function drawMinimap(ctx, game, clock) {
  const map = game.exploration;
  if (!map) return;
  const { x, y, w, h } = MINIMAP;
  const scaleX = w / map.width;
  const scaleY = h / map.height;

  ctx.save();
  ctx.fillStyle = 'rgba(5,11,20,0.8)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(120,200,220,0.3)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  for (let ty = 0; ty < map.height; ty += 1) {
    const py = y + ty * scaleY;
    for (let tx = 0; tx < map.width; tx += 1) {
      if (map.cells[ty * map.width + tx] === 0) continue;
      const color = tileColor(game, tx, ty);
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x + tx * scaleX, py, scaleX + 0.6, scaleY + 0.6);
    }
  }

  // A faint cool wash over the whole surveyed area so the rock reads as a map, not a screenshot.
  ctx.fillStyle = 'rgba(40,80,110,0.2)';
  ctx.fillRect(x, y, w, h);

  // Gems: only the ones inside the fog the robot has lifted, and only while they still exist.
  for (const gem of game.worldData.gems) {
    if (map.cells[gem.y * map.width + gem.x] === 0) continue;
    if (game.world.get(gem.x, gem.y) !== (gem.rare ? 9 : 8)) continue;
    const gx = x + gem.x * scaleX;
    const gy = y + gem.y * scaleY;
    ctx.fillStyle = gem.rare ? '#ffb9ff' : '#9bffff';
    ctx.fillRect(gx - 1, gy - 1, 2.6, 2.6);
  }

  // The portal, revealed when it wakes or when the robot has been near it.
  const portal = game.worldData.portal;
  const portalSeen =
    game.portalOpen || map.cells[Math.floor(portal.y) * map.width + Math.floor(portal.x)] !== 0;
  if (portalSeen) {
    const px = x + portal.x * scaleX;
    const py = y + portal.y * scaleY;
    const pulse = 0.5 + 0.5 * Math.sin(clock * 3);
    ctx.fillStyle = `rgba(126,243,255,${0.5 + pulse * 0.4})`;
    ctx.fillRect(px - 2, py - 2, 4, 5);
    ctx.strokeStyle = `rgba(200,255,255,${0.4 + pulse * 0.3})`;
    ctx.beginPath();
    ctx.arc(px, py, 4 + pulse * 2, 0, Math.PI * 2);
    ctx.stroke();
  }

  // The camera window and the robot's own arrow, so the map can be read against the screen.
  const p = game.player;
  const camX = x + (game.camera.x / TILE) * scaleX;
  const camY = y + (game.camera.y / TILE) * scaleY;
  ctx.strokeStyle = 'rgba(220,245,255,0.28)';
  ctx.strokeRect(camX, camY, (VIEW.width / TILE) * scaleX, (VIEW.height / TILE) * scaleY);

  const bobX = x + (p.x + p.width / 2) * scaleX;
  const bobY = y + (p.y + p.height / 2) * scaleY;
  ctx.fillStyle = p.gravityDir === -1 ? '#ffb9ff' : '#7ef3ff';
  ctx.beginPath();
  ctx.arc(bobX, bobY, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = p.gravityDir === -1 ? 'rgba(255,185,255,0.8)' : 'rgba(126,243,255,0.8)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(bobX, bobY);
  ctx.lineTo(bobX, bobY + p.gravityDir * 5);
  ctx.stroke();

  // Border, label and the legend dot for the portal.
  ctx.strokeStyle = 'rgba(126,243,255,0.28)';
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.restore();

  ctx.fillStyle = 'rgba(160,220,235,0.62)';
  ctx.font = '8px "Courier New", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('SURVEY MAP', x + 8, y + 11);
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(150,195,210,0.42)';
  ctx.fillText(`${GEM_TOTAL - game.gems} GEMS LEFT`, x + w - 8, y + 11);
  ctx.textAlign = 'left';

  const legendY = y + h + 11;
  const dots = [
    ['#43e0e0', 'GEM'],
    ['#ffc46a', 'LIGHT'],
    ['#7a3a1c', 'MAGMA'],
  ];
  let lx = x + 4;
  for (const [color, text] of dots) {
    ctx.fillStyle = color;
    ctx.fillRect(lx, legendY - 5, 4, 4);
    ctx.fillStyle = 'rgba(150,190,205,0.5)';
    ctx.fillText(text, lx + 7, legendY);
    lx += 56;
  }
}
