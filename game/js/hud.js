// The heads-up display: gem goal, flip energy bar, depth meter with an arrow, the 8-slot hotbar,
// the quest tracker and a hint line.
import { BLOCKS, GEM, GOAL_GEMS, HOTBAR, PLAYER, TILE, VIEW, WORLD } from './config.js';

export function createHud() {
  const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

  function roundRect(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  function drawGemGoal(g, game) {
    const x = 24, y = 22, w = 236, h = 52;
    g.fillStyle = 'rgba(8,14,24,0.72)';
    roundRect(g, x, y, w, h, 8); g.fill();
    // a little diamond gem icon
    g.save();
    g.translate(x + 28, y + 26);
    g.rotate(Math.PI / 4);
    g.fillStyle = '#43f0ff';
    g.fillRect(-9, -9, 18, 18);
    g.strokeStyle = '#c8fbff';
    g.lineWidth = 2;
    g.strokeRect(-9, -9, 18, 18);
    g.restore();
    g.fillStyle = '#ffffff';
    g.font = `bold 24px ${FONT}`;
    g.textAlign = 'left';
    g.fillText(`${game.run.gemsMined}`, x + 52, y + 34);
    g.fillStyle = 'rgba(190,215,235,0.85)';
    g.font = `14px ${FONT}`;
    g.fillText(`/ ${GOAL_GEMS} glow gems`, x + 82, y + 33);
    g.fillStyle = 'rgba(200,235,245,0.55)';
    g.font = `10px ${FONT}`;
    g.fillText('FEED THE DORMANT PORTAL', x + 52, y + 46);
  }

  function drawEnergy(g, game, x, y) {
    const w = 214, h = 18;
    const pct = Math.max(0, Math.min(1, game.run.energy / PLAYER.maxEnergy));
    g.fillStyle = 'rgba(8,14,24,0.72)';
    roundRect(g, x - 8, y - 20, w + 16, h + 42, 8); g.fill();
    g.fillStyle = 'rgba(210,230,245,0.85)';
    g.font = `11px ${FONT}`;
    g.textAlign = 'left';
    g.fillText('FLIP ENERGY', x, y - 7);
    g.fillStyle = 'rgba(255,255,255,0.12)';
    roundRect(g, x, y, w, h, 5); g.fill();
    const grad = g.createLinearGradient(x, y, x + w, y);
    grad.addColorStop(0, '#38d6c0');
    grad.addColorStop(1, '#8affc1');
    g.fillStyle = grad;
    roundRect(g, x, y, Math.max(2, w * pct), h, 5); g.fill();
    g.strokeStyle = 'rgba(140,255,210,0.45)';
    g.lineWidth = 1;
    roundRect(g, x + 0.5, y + 0.5, w - 1, h - 1, 5); g.stroke();
    g.fillStyle = pct >= 0.28 ? 'rgba(220,255,240,0.9)' : 'rgba(255,180,140,0.9)';
    g.font = `bold 10px ${FONT}`;
    g.textAlign = 'right';
    g.fillText(pct >= 0.28 ? 'F  FLIP READY' : 'F  LOW CHARGE — MINE A GEM', x + w, y + h + 16);
  }

  /** Depth meter: a vertical strip with the surface, the player arrow and the void bottom. */
  function drawDepth(g, game, x, y) {
    const w = 52, h = 236;
    g.fillStyle = 'rgba(8,14,24,0.72)';
    roundRect(g, x - 8, y - 34, w + 16, h + 64, 8); g.fill();
    g.fillStyle = 'rgba(210,230,245,0.8)';
    g.font = `bold 10px ${FONT}`;
    g.textAlign = 'center';
    g.fillText('DEPTH', x + w / 2, y - 16);
    g.fillStyle = 'rgba(160,200,225,0.55)';
    g.font = `9px ${FONT}`;
    g.fillText('SKY', x + w / 2, y + 9);
    const bar = g.createLinearGradient(0, y, 0, y + h);
    bar.addColorStop(0, 'rgba(120,180,220,0.5)');
    bar.addColorStop(0.4, 'rgba(90,160,200,0.4)');
    bar.addColorStop(0.72, 'rgba(120,200,220,0.4)');
    bar.addColorStop(1, 'rgba(230,90,40,0.6)');
    g.fillStyle = bar;
    g.fillRect(x + w / 2 - 4, y, 8, h);
    const b = game.player.body;
    const depth = Math.max(0, b.y / WORLD.height);
    const ay = y + depth * h;
    g.fillStyle = '#ffe066';
    g.beginPath();
    g.moveTo(x + w / 2 - 11, ay);
    g.lineTo(x + w / 2 - 4, ay - 6);
    g.lineTo(x + w / 2 - 4, ay + 6);
    g.closePath();
    g.fill();
    g.fillStyle = '#ffffff';
    g.font = `bold 12px ${FONT}`;
    g.textAlign = 'center';
    g.fillText(`${Math.max(0, Math.round(b.y - (game.world.surface[Math.floor(b.x)] ?? WORLD.surface)))}m`, x + w / 2, y + h + 34);
    g.fillStyle = 'rgba(180,200,220,0.5)';
    g.font = `8px ${FONT}`;
    g.textAlign = 'center';
    g.fillText('VOID', x + w / 2, y + h - 6);
  }

  function drawHotbar(g, game) {
    const n = HOTBAR.length;
    const box = 54, gap = 6;
    const total = n * box + (n - 1) * gap;
    const x0 = VIEW.width / 2 - total / 2;
    const y = VIEW.height - box - 18;
    for (let i = 0; i < n; i += 1) {
      const id = HOTBAR[i];
      const x = x0 + i * (box + gap);
      const sel = i === game.run.slot;
      g.fillStyle = sel ? 'rgba(30,50,70,0.95)' : 'rgba(10,16,26,0.82)';
      roundRect(g, x, y, box, box, 7); g.fill();
      g.strokeStyle = sel ? '#7df3ff' : 'rgba(120,150,180,0.4)';
      g.lineWidth = sel ? 2.5 : 1.5;
      roundRect(g, x + 0.5, y + 0.5, box - 1, box - 1, 7); g.stroke();
      const color = BLOCKS[id].color || '#666';
      g.fillStyle = color;
      g.fillRect(x + 14, y + 10, box - 28, box - 28);
      g.strokeStyle = 'rgba(0,0,0,0.35)';
      g.lineWidth = 1;
      g.strokeRect(x + 14.5, y + 10.5, box - 29, box - 29);
      if (id === GEM) {
        g.fillStyle = 'rgba(255,255,255,0.5)';
        g.fillRect(x + 20, y + 16, 5, 5);
      }
      const count = game.run.inv[id] || 0;
      g.fillStyle = count > 0 ? '#ffffff' : 'rgba(160,175,190,0.45)';
      g.font = `bold 12px ${FONT}`;
      g.textAlign = 'right';
      g.fillText(String(count), x + box - 6, y + box - 5);
      g.fillStyle = 'rgba(180,205,225,0.65)';
      g.font = `9px ${FONT}`;
      g.textAlign = 'left';
      g.fillText(String(i + 1), x + 5, y + 12);
    }
    g.fillStyle = 'rgba(180,200,220,0.55)';
    g.font = `11px ${FONT}`;
    g.textAlign = 'center';
    const cur = BLOCKS[HOTBAR[game.run.slot]].name;
    g.fillText(`${cur}   ·   LMB mine  ·  RMB place  ·  C craft  ·  scroll to pick`, VIEW.width / 2, y - 8);
  }

  function drawQuests(g, game) {
    const qx = VIEW.width - 300, qy = 100;
    g.fillStyle = 'rgba(8,14,24,0.66)';
    roundRect(g, qx, qy, 278, 94, 8); g.fill();
    g.strokeStyle = 'rgba(120,200,230,0.25)';
    g.lineWidth = 1;
    roundRect(g, qx + 0.5, qy + 0.5, 277, 93, 8); g.stroke();
    g.fillStyle = 'rgba(125,243,255,0.9)';
    g.font = `bold 10px ${FONT}`;
    g.textAlign = 'left';
    g.fillText('QUESTS', qx + 14, qy + 18);
    const list = game.questRows ? game.questRows() : [];
    let y = qy + 36;
    for (const item of list) {
      const done = item.done;
      g.fillStyle = done ? 'rgba(120,255,180,0.65)' : 'rgba(230,240,250,0.92)';
      g.font = `${done ? '' : 'bold '}12px ${FONT}`;
      g.fillText(`${done ? '✓' : '▸'} ${item.title}`, qx + 14, y);
      g.fillStyle = done ? 'rgba(120,255,180,0.4)' : 'rgba(175,200,220,0.7)';
      g.font = `11px ${FONT}`;
      g.fillText(item.desc, qx + 26, y + 14);
      y += 29;
      if (y > qy + 84) break;
    }
  }

  function drawHints(g, game) {
    g.fillStyle = 'rgba(8,14,24,0.6)';
    roundRect(g, 18, VIEW.height - 68, 268, 50, 8); g.fill();
    g.fillStyle = 'rgba(210,230,245,0.85)';
    g.font = `11px ${FONT}`;
    g.textAlign = 'left';
    g.fillText('A/D move   SPACE jump   F flip gravity', 30, VIEW.height - 47);
    g.fillStyle = 'rgba(170,195,215,0.6)';
    g.fillText('V vignette   M map   ESC pause   R restart', 30, VIEW.height - 30);
  }

  function draw(g, game) {
    drawGemGoal(g, game);
    drawEnergy(g, game, 24, 122);
    drawDepth(g, game, 22, 200);
    drawQuests(g, game);
    drawHotbar(g, game);
    drawHints(g, game);
  }

  return { draw, FONT, roundRect };
}
