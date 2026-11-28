// The overlay screens: title with an animated sky, pause, the crafting menu, and the win and lose
// cards. Each draws over the live world so the game stays visible behind.
import { BLOCKS, GEM, GOAL_GEMS, HOTBAR } from './config.js';
import { RECIPES, canCraft } from './crafting.js';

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

function scrim(g, alpha = 0.55) {
  g.fillStyle = `rgba(4,8,16,${alpha})`;
  g.fillRect(0, 0, 1280, 720);
}

export function formatTime(seconds) {
  const s = Math.floor(seconds);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function createScreens() {
  function drawTitle(g, game, best, time) {
    // a soft dark wash so the copy stays readable over the world
    const grd = g.createLinearGradient(0, 0, 0, 660);
    grd.addColorStop(0, 'rgba(4,8,16,0.5)');
    grd.addColorStop(0.46, 'rgba(4,8,16,0.32)');
    grd.addColorStop(1, 'rgba(4,8,16,0.16)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 1280, 720);

    g.textAlign = 'center';
    // the name, with an upside-down echo above it: the twist in the logo
    g.save();
    g.translate(640, 156);
    g.font = `900 88px ${FONT}`;
    g.save();
    g.scale(1, -0.3);
    g.fillStyle = 'rgba(125,243,255,0.12)';
    g.fillText('VOXELFLIP', 0, -8);
    g.restore();
    g.fillStyle = 'rgba(125,243,255,0.3)';
    g.fillText('VOXELFLIP', 2, 4);
    g.fillStyle = '#f4fdff';
    g.fillText('VOXELFLIP', 0, 0);
    g.strokeStyle = 'rgba(125,243,255,0.45)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(-300, 26);
    g.lineTo(300, 26);
    g.stroke();
    g.restore();

    g.fillStyle = 'rgba(212,240,250,0.92)';
    g.font = `600 21px ${FONT}`;
    g.fillText('A gravity-flip mining sandbox on the ceiling of the world', 640, 224);
    g.fillStyle = 'rgba(160,200,225,0.78)';
    g.font = `14px ${FONT}`;
    g.fillText('Mine 12 glow gems. Every gem charges your flip. Press F to fall up.', 640, 248);

    // controls card
    g.fillStyle = 'rgba(8,14,24,0.78)';
    roundRect(g, 300, 276, 680, 168, 12); g.fill();
    g.strokeStyle = 'rgba(125,243,255,0.22)';
    g.lineWidth = 1;
    roundRect(g, 300.5, 276.5, 679, 167, 12); g.stroke();
    const rows = [
      ['A / D', 'walk'],
      ['SPACE', 'jump (hold for height)'],
      ['W / S  ·  LMB / RMB', 'mine  ·  place the hotbar block'],
      ['1 – 8  ·  wheel', 'dirt, stone, wood, ice, torch, ladder, lantern, gem'],
      ['F', 'flip gravity — 28 energy, refills on the ground'],
      ['C  ·  M  ·  V  ·  ESC', 'craft  ·  survey map  ·  vignette  ·  pause'],
    ];
    rows.forEach(([key, text], i) => {
      const y = 306 + i * 23;
      g.textAlign = 'right';
      g.fillStyle = '#7df3ff';
      g.font = `bold 12px ${FONT}`;
      g.fillText(key, 590, y + 4);
      g.textAlign = 'left';
      g.fillStyle = 'rgba(215,232,245,0.88)';
      g.font = `12px ${FONT}`;
      g.fillText(text, 608, y + 4);
    });

    // the mission
    g.textAlign = 'center';
    g.fillStyle = 'rgba(255,214,120,0.92)';
    g.font = `600 16px ${FONT}`;
    g.fillText('The dormant portal hangs on the inverted island. Only a flip reaches it.', 640, 484);
    g.fillStyle = 'rgba(190,215,230,0.72)';
    g.font = `13px ${FONT}`;
    g.fillText('Bats and the magmacrab drain your energy. Lava and void spikes end the run.', 640, 508);

    const pulse = 0.65 + Math.sin(time * 3) * 0.35;
    g.fillStyle = `rgba(125,243,255,${pulse})`;
    g.font = `bold 23px ${FONT}`;
    g.fillText('PRESS SPACE OR CLICK TO DIVE IN', 640, 566);

    if (best > 0) {
      g.fillStyle = 'rgba(200,220,240,0.65)';
      g.font = `13px ${FONT}`;
      g.fillText(`Best escape ${formatTime(best)}`, 640, 600);
    }
    g.fillStyle = 'rgba(160,185,205,0.55)';
    g.font = `11px ${FONT}`;
    g.fillText('seed ' + game.world.seed + '   ·   a fresh world every run with R', 640, 632);
  }

  function drawPause(g, game) {
    scrim(g, 0.6);
    g.textAlign = 'center';
    g.fillStyle = '#ffffff';
    g.font = `bold 54px ${FONT}`;
    g.fillText('PAUSED', 640, 320);
    g.fillStyle = 'rgba(180,210,230,0.8)';
    g.font = `16px ${FONT}`;
    g.fillText('ESC or P to keep digging  ·  R for a fresh seed', 640, 362);
    g.fillStyle = 'rgba(140,170,195,0.6)';
    g.font = `13px ${FONT}`;
    g.fillText(`gems ${game.run.gemsMined}/${GOAL_GEMS}   ·   flips ${game.run.flips}   ·   depth ${game.run.maxDepth}m`, 640, 392);
  }

  function drawCraft(g, game, time) {
    scrim(g, 0.62);
    const w = 620, h = 420;
    const x = 640 - w / 2, y = 720 / 2 - h / 2;
    g.fillStyle = 'rgba(10,16,26,0.95)';
    roundRect(g, x, y, w, h, 14); g.fill();
    g.strokeStyle = 'rgba(125,243,255,0.35)';
    g.lineWidth = 2;
    roundRect(g, x + 1, y + 1, w - 2, h - 2, 14); g.stroke();

    g.textAlign = 'left';
    g.fillStyle = '#7df3ff';
    g.font = `bold 12px ${FONT}`;
    g.fillText('ROBOT WORKBENCH', x + 28, y + 38);
    g.fillStyle = '#ffffff';
    g.font = `bold 30px ${FONT}`;
    g.fillText('Crafting', x + 28, y + 72);

    RECIPES.forEach((r, i) => {
      const ry = y + 100 + i * 92;
      const ok = canCraft(game.run.inv, r);
      g.fillStyle = ok ? 'rgba(30,52,64,0.9)' : 'rgba(22,28,38,0.8)';
      roundRect(g, x + 22, ry, w - 44, 78, 10); g.fill();
      g.strokeStyle = ok ? 'rgba(125,243,255,0.5)' : 'rgba(90,110,130,0.28)';
      g.lineWidth = 1.5;
      roundRect(g, x + 22, ry, w - 44, 78, 10); g.stroke();

      // block swatch
      g.fillStyle = BLOCKS[r.result].color || '#666';
      g.fillRect(x + 40, ry + 18, 40, 40);
      g.strokeStyle = 'rgba(0,0,0,0.35)';
      g.strokeRect(x + 40.5, ry + 18.5, 39, 39);

      g.fillStyle = ok ? '#ffffff' : 'rgba(190,205,220,0.55)';
      g.font = `bold 19px ${FONT}`;
      g.fillText(`${i + 1}.  ${r.name}  ×${r.count}`, x + 98, ry + 30);
      const need = Object.entries(r.needs)
        .map(([id, n]) => `${n} ${BLOCKS[Number(id)].name.toLowerCase()} (${game.run.inv[Number(id)] || 0})`)
        .join('  +  ');
      g.fillStyle = ok ? 'rgba(150,235,200,0.9)' : 'rgba(190,160,160,0.65)';
      g.font = `12px ${FONT}`;
      g.fillText(need, x + 98, ry + 52);
      g.fillStyle = ok ? 'rgba(125,243,255,0.8)' : 'rgba(150,165,180,0.35)';
      g.font = `bold 11px ${FONT}`;
      g.textAlign = 'right';
      g.fillText(ok ? 'PRESS ' + (i + 1) + ' TO CRAFT' : 'NEED MORE', x + w - 44, ry + 48);
      g.textAlign = 'left';
    });

    g.fillStyle = 'rgba(170,195,215,0.6)';
    g.font = `12px ${FONT}`;
    g.fillText('C or ESC to close   ·   torches and lanterns light the caves', x + 28, y + h - 22);
  }

  function drawWin(g, game, best, time) {
    scrim(g, 0.5);
    const pulse = 0.6 + Math.sin(time * 2.4) * 0.4;
    g.textAlign = 'center';
    const grd = g.createRadialGradient(640, 230, 20, 640, 230, 360);
    grd.addColorStop(0, `rgba(125,243,255,${0.16 + pulse * 0.1})`);
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 1280, 720);

    g.fillStyle = '#d8b6ff';
    g.font = `bold 14px ${FONT}`;
    g.fillText('THE PORTAL WAKES', 640, 236);
    g.fillStyle = '#ffffff';
    g.font = `900 72px ${FONT}`;
    g.fillText('THROUGH THE FLIP', 640, 306);

    g.fillStyle = 'rgba(125,243,255,0.9)';
    g.font = `600 20px ${FONT}`;
    g.fillText(`You carried all ${GOAL_GEMS} glow gems to the inverted island.`, 640, 344);

    g.fillStyle = 'rgba(8,14,24,0.82)';
    roundRect(g, 420, 372, 440, 96, 12); g.fill();
    g.strokeStyle = 'rgba(125,243,255,0.25)';
    g.lineWidth = 1;
    roundRect(g, 420.5, 372.5, 439, 95, 12); g.stroke();
    const stats = [
      ['TIME', formatTime(game.run.time)],
      ['BLOCKS MINED', String(game.run.dug)],
      ['FLIPS', String(game.run.flips)],
      ['DEPTH', `${game.run.maxDepth}m`],
    ];
    stats.forEach(([k, v], i) => {
      const sx = 462 + i * 108;
      g.fillStyle = 'rgba(160,190,210,0.65)';
      g.font = `bold 9px ${FONT}`;
      g.fillText(k, sx, 398);
      g.fillStyle = '#ffffff';
      g.font = `bold 20px ${FONT}`;
      g.fillText(v, sx, 426);
    });

    g.fillStyle = 'rgba(255,214,120,0.9)';
    g.font = `600 15px ${FONT}`;
    g.fillText('Every gem you mined was a step further from the floor you started on.', 640, 502);
    g.fillStyle = `rgba(125,243,255,${pulse})`;
    g.font = `bold 22px ${FONT}`;
    g.fillText('PRESS SPACE FOR A FRESH SEED', 640, 556);
    if (best > 0) {
      g.fillStyle = 'rgba(200,220,240,0.55)';
      g.font = `13px ${FONT}`;
      g.fillText(`best escape ${formatTime(best)}`, 640, 590);
    }
  }

  function drawLose(g, game, reason, best, time) {
    scrim(g, 0.66);
    g.textAlign = 'center';
    g.fillStyle = '#ff8a6a';
    g.font = `bold 14px ${FONT}`;
    g.fillText('RUN OVER', 640, 228);
    g.fillStyle = '#ffffff';
    g.font = `900 60px ${FONT}`;
    g.fillText(reason, 640, 292);
    g.fillStyle = 'rgba(190,215,235,0.8)';
    g.font = `17px ${FONT}`;
    g.fillText(`You banked ${game.run.gemsMined} of ${GOAL_GEMS} glow gems.`, 640, 334);

    g.fillStyle = 'rgba(8,14,24,0.75)';
    roundRect(g, 500, 360, 280, 54, 10); g.fill();
    g.fillStyle = 'rgba(200,220,240,0.8)';
    g.font = `bold 15px ${FONT}`;
    g.fillText(`${formatTime(game.run.time)}   ·   ${game.run.maxDepth}m deep   ·   ${game.run.flips} flips`, 640, 393);

    const tip = game.run.deathTip || 'The energy bar is the gate: gems charge it, the ground refills it.';
    g.fillStyle = 'rgba(255,214,120,0.85)';
    g.font = `14px ${FONT}`;
    g.fillText(tip, 640, 450);
    const pulse = 0.6 + Math.sin(time * 3) * 0.4;
    g.fillStyle = `rgba(125,243,255,${pulse})`;
    g.font = `bold 22px ${FONT}`;
    g.fillText('PRESS SPACE TO DIVE INTO A NEW WORLD', 640, 520);
    g.fillStyle = 'rgba(160,185,205,0.5)';
    g.font = `12px ${FONT}`;
    g.fillText('R also reshuffles the seed', 640, 552);
  }

  return { drawTitle, drawPause, drawCraft, drawWin, drawLose, formatTime };
}
