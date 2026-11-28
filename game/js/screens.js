// Full-screen states: title, pause, victory and failure. All four are canvas paint over the game's
// own world, and each button's rectangle is tested by screenAction() so main.js can map a pointer
// click to a state change without knowing where anything is drawn.
import { GEM_TOTAL, SCORE, VIEW } from './config.js';
import { LOSS_TEXT } from './game.js';

const START_BUTTON = { x: VIEW.width / 2 - 160, y: 336, w: 320, h: 56 };
const NEW_WORLD_BUTTON = { x: VIEW.width / 2 - 122, y: 452, w: 244, h: 34 };
// The end screens share one row: 310 + 12 + 150 = 472, centred as a pair.
const END_PRIMARY = { x: VIEW.width / 2 - 236, y: 508, w: 310, h: 50 };
const END_SECONDARY = { x: VIEW.width / 2 + 86, y: 508, w: 150, h: 50 };
const END_PANEL = { x: VIEW.width / 2 - 350, y: 108, w: 700, h: 484 };
const PAUSE_RESUME = { x: VIEW.width / 2 - 290, y: 452, w: 190, h: 48 };
const PAUSE_RESTART = { x: VIEW.width / 2 - 80, y: 452, w: 170, h: 48 };
const PAUSE_MUTE = { x: VIEW.width / 2 + 110, y: 452, w: 180, h: 48 };

function within(rect, x, y) {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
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

function timeText(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(whole / 60)).padStart(2, '0')}:${String(whole % 60).padStart(2, '0')}`;
}

function button(ctx, rect, text, primary, clock) {
  const pulse = 0.5 + 0.5 * Math.sin(clock * 3);
  ctx.fillStyle = primary ? `rgba(18,58,66,${0.86 + pulse * 0.08})` : 'rgba(8,16,28,0.82)';
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 6);
  ctx.fill();
  ctx.strokeStyle = primary ? `rgba(126,243,255,${0.6 + pulse * 0.35})` : 'rgba(140,170,190,0.4)';
  ctx.lineWidth = primary ? 2 : 1;
  roundRect(ctx, rect.x + 1, rect.y + 1, rect.w - 2, rect.h - 2, 6);
  ctx.stroke();
  ctx.fillStyle = primary ? '#c9fff8' : 'rgba(210,230,240,0.78)';
  ctx.font = `bold ${primary ? 16 : 12}px "Courier New", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1);
  ctx.textBaseline = 'alphabetic';
}

function dim(ctx, alpha) {
  ctx.fillStyle = `rgba(3,6,14,${alpha})`;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

function gemIcon(ctx, x, y, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = color;
  ctx.fillRect(-size / 2, -size / 2, size, size);
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.fillRect(-size / 4, -size / 4, size / 3, size / 3);
  ctx.restore();
}

export function screenAction(game, x, y) {
  if (game.mode === 'title') return within(NEW_WORLD_BUTTON, x, y) ? 'newWorld' : 'start';
  if (game.mode === 'paused') {
    if (within(PAUSE_RESTART, x, y)) return 'restart';
    if (within(PAUSE_MUTE, x, y)) return 'mute';
    return 'resume';
  }
  if (game.mode === 'won' || game.mode === 'lost') {
    if (within(END_PRIMARY, x, y)) return 'restart';
    if (within(END_SECONDARY, x, y)) return 'newWorld';
    return null;
  }
  return null;
}

export function drawScreen(ctx, game, clock) {
  if (game.mode === 'title') drawTitle(ctx, game, clock);
  else if (game.mode === 'paused') drawPause(ctx, game, clock);
  else if (game.mode === 'won') drawWin(ctx, game, clock);
  else if (game.mode === 'lost') drawLose(ctx, game, clock);
}

// ------------------------------------------------------------------ title
function drawTitle(ctx, game, clock) {
  const wash = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  wash.addColorStop(0, 'rgba(4,7,18,0.72)');
  wash.addColorStop(0.46, 'rgba(4,8,20,0.34)');
  wash.addColorStop(1, 'rgba(3,6,14,0.86)');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  drawTitleBackdrop(ctx, clock);

  // A slow halo behind the wordmark puts the title in light instead of on a flat overlay.
  const halo = ctx.createRadialGradient(VIEW.width / 2, 206, 20, VIEW.width / 2, 206, 330);
  halo.addColorStop(0, `rgba(88,220,244,${0.16 + 0.05 * Math.sin(clock * 0.9)})`);
  halo.addColorStop(0.55, 'rgba(120,90,220,0.09)');
  halo.addColorStop(1, 'rgba(120,220,255,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 60, VIEW.width, 300);

  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(160,235,245,0.66)';
  ctx.font = '11px "Courier New", monospace';
  ctx.fillText('A 2 D   V O X E L   S A N D B O X   W I T H   A   T W I S T', VIEW.width / 2, 136);

  // Wordmark: two offset colour passes, a clean face, and an occasional torn slice.
  const logoY = 226;
  ctx.font = 'bold 104px "Courier New", monospace';
  ctx.fillStyle = 'rgba(255,80,180,0.55)';
  ctx.fillText('VOXELFLIP', VIEW.width / 2 - 4, logoY + 3);
  ctx.fillStyle = 'rgba(80,240,255,0.6)';
  ctx.fillText('VOXELFLIP', VIEW.width / 2 + 4, logoY - 3);
  ctx.fillStyle = '#eefcff';
  ctx.fillText('VOXELFLIP', VIEW.width / 2, logoY);
  if (Math.sin(clock * 1.4) > 0.965) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, logoY - 52, VIEW.width, 22);
    ctx.clip();
    ctx.fillStyle = 'rgba(255,120,210,0.7)';
    ctx.fillText('VOXELFLIP', VIEW.width / 2 + 15, logoY);
    ctx.restore();
  }

  const ruleW = 268;
  const rule = ctx.createLinearGradient(VIEW.width / 2 - ruleW / 2, 0, VIEW.width / 2 + ruleW / 2, 0);
  rule.addColorStop(0, 'rgba(126,243,255,0)');
  rule.addColorStop(0.5, `rgba(126,243,255,${0.5 + 0.2 * Math.sin(clock * 2)})`);
  rule.addColorStop(1, 'rgba(126,243,255,0)');
  ctx.fillStyle = rule;
  ctx.fillRect(VIEW.width / 2 - ruleW / 2, 248, ruleW, 1);
  gemIcon(ctx, VIEW.width / 2, 248, 10, '#9bffff');

  ctx.fillStyle = 'rgba(126,243,255,0.9)';
  ctx.font = 'bold 15px "Courier New", monospace';
  ctx.fillText('MINE THE FLOOR.  FLIP THE SKY.', VIEW.width / 2, 278);
  ctx.fillStyle = 'rgba(205,225,235,0.62)';
  ctx.font = '11px "Courier New", monospace';
  ctx.fillText('Collect 12 glow gems, survive the ceiling, and reach the portal.', VIEW.width / 2, 306);

  const beat = 0.5 + 0.5 * Math.sin(clock * 3);
  ctx.fillStyle = `rgba(126,243,255,${0.2 + beat * 0.15})`;
  ctx.font = 'bold 9px "Courier New", monospace';
  ctx.fillText('THE GLOW GEMS ARE YOUR ONLY KEY', VIEW.width / 2, 324);

  button(ctx, START_BUTTON, 'CLICK TO START', true, clock);
  ctx.fillStyle = `rgba(180,235,245,${0.45 + beat * 0.3})`;
  ctx.font = '9px "Courier New", monospace';
  ctx.fillText('LEFT CLICK ANYWHERE  ·  OR PRESS F IN A RUN TO FLIP', VIEW.width / 2, 408);

  ctx.fillStyle = 'rgba(130,175,200,0.5)';
  ctx.font = '8px "Courier New", monospace';
  ctx.fillText('WORLD SEED', VIEW.width / 2, 428);
  ctx.fillStyle = 'rgba(198,248,255,0.88)';
  ctx.font = 'bold 13px "Courier New", monospace';
  ctx.fillText(String(game.seed).padStart(10, '0'), VIEW.width / 2, 444);

  button(ctx, NEW_WORLD_BUTTON, 'NEW WORLD  [N]', false, clock);
  ctx.fillStyle = 'rgba(150,195,215,0.42)';
  ctx.font = '8px "Courier New", monospace';
  ctx.fillText('NEW WORLD ROLLS A FRESH SEED — OR CLICK THE BUTTON', VIEW.width / 2, 498);

  // Four instruction cards.
  const sx = 168;
  const sy = 532;
  const sw = VIEW.width - sx * 2;
  ctx.fillStyle = 'rgba(5,10,20,0.7)';
  roundRect(ctx, sx, sy, sw, 136, 9);
  ctx.fill();
  ctx.strokeStyle = 'rgba(110,180,200,0.24)';
  ctx.stroke();

  const cards = [
    ['MOVE', 'A  D  or  ←  →', 'WALK BOB + COYOTE JUMP'],
    ['MINE / BUILD', 'LMB  /  RMB', '1—8 SELECT · WHEEL CYCLES'],
    ['THE TWIST', 'F  FLIP GRAVITY', '34 CHARGE · FRUIT REFILLS'],
    ['THE GOAL', '12 GEMS → PORTAL', 'FALL UP TO THE CEILING ISLE'],
  ];
  const cardW = sw / 4;
  cards.forEach(([title, keys, note], i) => {
    const cx = sx + cardW * (i + 0.5);
    if (i > 0) {
      ctx.strokeStyle = 'rgba(110,180,200,0.16)';
      ctx.beginPath();
      ctx.moveTo(sx + cardW * i, sy + 18);
      ctx.lineTo(sx + cardW * i, sy + 118);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(126,243,255,0.62)';
    ctx.font = 'bold 9px "Courier New", monospace';
    ctx.fillText(title, cx, sy + 30);
    ctx.fillStyle = '#e8fbff';
    ctx.font = 'bold 13px "Courier New", monospace';
    ctx.fillText(keys, cx, sy + 58);
    ctx.fillStyle = 'rgba(175,200,215,0.45)';
    ctx.font = '8px "Courier New", monospace';
    ctx.fillText(note, cx, sy + 80);
  });
  ctx.fillStyle = 'rgba(140,185,205,0.38)';
  ctx.font = '8px "Courier New", monospace';
  ctx.fillText('C  CRAFT TORCHES, LADDERS AND LANTERNS  ·  WEATHER, CAVE BATS, SURVEY MAP  ·  NO FILES, NO NETWORK', VIEW.width / 2, sy + 116);

  // Scanlines and corner brackets: the frame the title sits in.
  ctx.save();
  ctx.fillStyle = 'rgba(120,200,220,0.045)';
  for (let y = 0; y < VIEW.height; y += 4) ctx.fillRect(0, y, VIEW.width, 1);
  ctx.restore();

  ctx.strokeStyle = 'rgba(126,243,255,0.28)';
  ctx.lineWidth = 2;
  const corner = 26;
  const edge = 18;
  ctx.beginPath();
  ctx.moveTo(edge, edge + corner);
  ctx.lineTo(edge, edge);
  ctx.lineTo(edge + corner, edge);
  ctx.moveTo(VIEW.width - edge - corner, edge);
  ctx.lineTo(VIEW.width - edge, edge);
  ctx.lineTo(VIEW.width - edge, edge + corner);
  ctx.moveTo(edge, VIEW.height - edge - corner);
  ctx.lineTo(edge, VIEW.height - edge);
  ctx.lineTo(edge + corner, VIEW.height - edge);
  ctx.moveTo(VIEW.width - edge - corner, VIEW.height - edge);
  ctx.lineTo(VIEW.width - edge, VIEW.height - edge);
  ctx.lineTo(VIEW.width - edge, VIEW.height - edge - corner);
  ctx.stroke();
}

/**
 * The animated background layer: a slow fan of light turning behind the logo, two drifting bands
 * of dust, and a scatter of rising gem motes. It is all procedural and tied to the title clock, so
 * the screen is never still.
 */
function drawTitleBackdrop(ctx, clock) {
  // A slowly rotating fan of light, low alpha, anchored behind the wordmark.
  ctx.save();
  ctx.translate(VIEW.width / 2, 210);
  ctx.globalAlpha = 0.055;
  for (let i = 0; i < 9; i += 1) {
    const angle = clock * 0.06 + (i / 9) * Math.PI * 2;
    ctx.fillStyle = i % 2 ? '#7ef3ff' : '#b48cff';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(angle) * 760, Math.sin(angle) * 760);
    ctx.lineTo(Math.cos(angle + 0.16) * 760, Math.sin(angle + 0.16) * 760);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Two dust bands scrolling in opposite directions, giving the flat wash some depth.
  for (let band = 0; band < 2; band += 1) {
    const span = VIEW.width + 200;
    const speed = band === 0 ? 9 : -14;
    const yBase = 150 + band * 300;
    ctx.fillStyle = band === 0 ? 'rgba(120,220,255,0.05)' : 'rgba(200,140,255,0.04)';
    for (let i = 0; i < 26; i += 1) {
      const x = ((((i * 211 + clock * speed) % span) + span) % span) - 100;
      const y = yBase + Math.sin(clock * 0.4 + i) * 26 + (i % 5) * 9;
      const w = 20 + (i % 7) * 14;
      ctx.fillRect(x, y, w, 1.5);
    }
  }

  // Rising motes: gem-shaped, turning, fading in and out on their own phase.
  for (let i = 0; i < 16; i += 1) {
    const x = (i * 173 + Math.sin(clock * 0.6 + i) * 22) % VIEW.width;
    const y = 90 + ((i * 97 - clock * 22) % (VIEW.height - 120) + (VIEW.height - 120)) % (VIEW.height - 120);
    const size = 2 + (i % 3);
    const alpha = 0.16 + 0.22 * (0.5 + 0.5 * Math.sin(clock * 2 + i));
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4 + clock * 0.3 * (i % 2 ? 1 : -1));
    ctx.fillStyle = i % 4 === 0 ? `rgba(255,185,255,${alpha})` : `rgba(155,255,255,${alpha})`;
    ctx.fillRect(-size, -size, size * 2, size * 2);
    ctx.restore();
  }
}

// ------------------------------------------------------------------ pause
function drawPause(ctx, game, clock) {
  dim(ctx, 0.62);
  const x = VIEW.width / 2 - 330;
  const y = 210;
  const w = 660;
  const h = 340;
  ctx.fillStyle = 'rgba(7,13,24,0.92)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(126,243,255,0.35)';
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#dffcff';
  ctx.font = 'bold 38px "Courier New", monospace';
  ctx.fillText('PAUSED', VIEW.width / 2, y + 66);
  ctx.fillStyle = 'rgba(160,215,230,0.6)';
  ctx.font = '10px "Courier New", monospace';
  ctx.fillText('THE WORLD HOLDS ITS BREATH', VIEW.width / 2, y + 90);

  const rows = [
    ['SEED', String(game.seed)],
    ['GEMS', `${game.gems} / ${GEM_TOTAL}`],
    ['TIME', timeText(game.time)],
    ['GRAVITY', game.player.gravityDir === -1 ? 'FLIPPED — FALLING UP' : 'NORMAL — FALLING DOWN'],
  ];
  rows.forEach(([key, value], i) => {
    const ry = y + 126 + i * 26;
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(140,180,200,0.5)';
    ctx.font = '9px "Courier New", monospace';
    ctx.fillText(key, x + 70, ry);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(230,248,255,0.82)';
    ctx.font = 'bold 11px "Courier New", monospace';
    ctx.fillText(value, x + w - 70, ry);
  });

  button(ctx, PAUSE_RESUME, 'RESUME [ESC]', true, clock);
  button(ctx, PAUSE_RESTART, 'NEW SEED [R]', false, clock);
  button(ctx, PAUSE_MUTE, game.muted ? 'SOUND OFF [M]' : 'SOUND ON [M]', false, clock);
}

// ------------------------------------------------------------------ win
function drawWin(ctx, game, clock) {
  dim(ctx, 0.62);
  const { x, y, w, h } = END_PANEL;
  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, 'rgba(10,30,38,0.95)');
  grad.addColorStop(1, 'rgba(5,12,22,0.96)');
  ctx.fillStyle = grad;
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = `rgba(126,255,235,${0.45 + 0.2 * Math.sin(clock * 2.5)})`;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.save();
  ctx.globalAlpha = 0.16;
  ctx.translate(VIEW.width / 2, y + 76);
  for (let i = 0; i < 11; i += 1) {
    ctx.rotate(Math.PI / 11 + Math.sin(clock * 0.2) * 0.01);
    ctx.fillStyle = i % 2 ? '#7ef3ff' : '#b9fff4';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-32, 260);
    ctx.lineTo(18, 260);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#b9fff4';
  ctx.font = 'bold 12px "Courier New", monospace';
  ctx.fillText('DIMENSIONAL TRANSIT COMPLETE', VIEW.width / 2, y + 42);
  ctx.fillStyle = '#f2fffd';
  ctx.font = 'bold 48px "Courier New", monospace';
  ctx.fillText('PORTAL REACHED', VIEW.width / 2, y + 92);
  ctx.fillStyle = 'rgba(180,230,240,0.65)';
  ctx.font = '11px "Courier New", monospace';
  ctx.fillText(
    `SEED ${game.seed}  ·  ${timeText(game.time)}  ·  ${game.stats.flips} FLIPS  ·  ${game.stats.fruit} FRUIT EATEN`,
    VIEW.width / 2,
    y + 118,
  );

  gemIcon(ctx, VIEW.width / 2 - 54, y + 160, 16, '#9bffff');
  gemIcon(ctx, VIEW.width / 2, y + 154, 20, '#ffb9ff');
  gemIcon(ctx, VIEW.width / 2 + 56, y + 160, 16, '#9bffff');

  const leftX = x + 94;
  const rightX = x + w - 94;
  const rows = [
    ['GEMS', `${game.gems} × ${SCORE.perGem}`, game.gems * SCORE.perGem],
    ['TIME BONUS', `${timeText(game.time)} on the clock`, game.timeBonus],
    ['FRUIT / FLIPS', 'survival tally', null],
  ];
  rows.forEach(([key, detail, value], i) => {
    const ry = y + 210 + i * 38;
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(155,205,220,0.62)';
    ctx.font = 'bold 10px "Courier New", monospace';
    ctx.fillText(key, leftX, ry);
    ctx.fillStyle = 'rgba(130,170,185,0.42)';
    ctx.font = '8px "Courier New", monospace';
    ctx.fillText(detail, leftX, ry + 13);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(240,255,255,0.9)';
    ctx.font = 'bold 17px "Courier New", monospace';
    ctx.fillText(value === null ? `${game.stats.fruit} / ${game.stats.flips}` : `+${value}`, rightX, ry);
  });

  ctx.strokeStyle = 'rgba(126,243,255,0.25)';
  ctx.beginPath();
  ctx.moveTo(leftX, y + 330);
  ctx.lineTo(rightX, y + 330);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#b9fff4';
  ctx.font = 'bold 13px "Courier New", monospace';
  ctx.fillText('FINAL SCORE', leftX, y + 366);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 33px "Courier New", monospace';
  ctx.fillText(String(game.score), rightX, y + 371);

  button(ctx, END_PRIMARY, 'PLAY AGAIN  [R]', true, clock);
  button(ctx, END_SECONDARY, 'NEW WORLD [N]', false, clock);
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(150,190,205,0.4)';
  ctx.font = '8px "Courier New", monospace';
  ctx.fillText('A NEW SEED IS ROLLED FOR EVERY RETRY', VIEW.width / 2, y + h - 18);
}

// ------------------------------------------------------------------ lose
function drawLose(ctx, game, clock) {
  dim(ctx, 0.66);
  const { x, y, w, h } = END_PANEL;
  ctx.fillStyle = 'rgba(20,10,20,0.94)';
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = game.reason === 'lava' ? 'rgba(255,120,60,0.55)' : 'rgba(190,150,255,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.save();
  ctx.globalAlpha = 0.1;
  ctx.fillStyle = game.reason === 'lava' ? '#ff8a32' : '#b9a4e8';
  for (let i = 0; i < 7; i += 1) {
    ctx.beginPath();
    ctx.moveTo(x + 40 + i * 100, y + h);
    ctx.lineTo(x + 110 + i * 100, y + 150);
    ctx.lineTo(x + 160 + i * 100, y + h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const loss = LOSS_TEXT[game.reason] ?? LOSS_TEXT.lava;
  ctx.textAlign = 'center';
  ctx.fillStyle = game.reason === 'lava' ? '#ffa06a' : '#d8c2ff';
  ctx.font = 'bold 11px "Courier New", monospace';
  ctx.fillText('RUN TERMINATED', VIEW.width / 2, y + 46);
  ctx.fillStyle = '#fff1ea';
  ctx.font = 'bold 46px "Courier New", monospace';
  ctx.fillText(loss.title, VIEW.width / 2, y + 98);
  ctx.fillStyle = 'rgba(230,205,225,0.7)';
  ctx.font = '12px "Courier New", monospace';
  ctx.fillText(loss.line, VIEW.width / 2, y + 130);
  ctx.fillStyle = 'rgba(180,155,180,0.55)';
  ctx.font = '9px "Courier New", monospace';
  ctx.fillText(loss.hint, VIEW.width / 2, y + 150);

  const leftX = x + 110;
  const rightX = x + w - 110;
  const rows = [
    ['GEMS SAVED', `${game.gems} / ${GEM_TOTAL}`],
    ['DEEP GEMS', `${game.stats.deepGems}`],
    ['VOID GEMS', `${game.rareGems}`],
    ['BLOCKS MINED', `${game.stats.mined}`],
    ['BLOCKS PLACED', `${game.stats.placed}`],
    ['RUN TIME', timeText(game.time)],
  ];
  rows.forEach(([key, value], i) => {
    const ry = y + 190 + i * 25;
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(180,150,175,0.55)';
    ctx.font = '9px "Courier New", monospace';
    ctx.fillText(key, leftX, ry);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(250,235,245,0.86)';
    ctx.font = 'bold 11px "Courier New", monospace';
    ctx.fillText(value, rightX, ry);
  });

  ctx.strokeStyle = 'rgba(200,150,220,0.22)';
  ctx.beginPath();
  ctx.moveTo(leftX, y + 338);
  ctx.lineTo(rightX, y + 338);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,200,225,0.85)';
  ctx.font = 'bold 15px "Courier New", monospace';
  ctx.fillText(`SCORE ${game.score}`, VIEW.width / 2, y + 368);
  ctx.fillStyle = 'rgba(200,170,200,0.5)';
  ctx.font = '8px "Courier New", monospace';
  ctx.fillText(`SEED ${game.seed}  ·  ${game.gems} OF ${GEM_TOTAL} GEMS RECOVERED`, VIEW.width / 2, y + 382);

  button(ctx, END_PRIMARY, 'TRY AGAIN  [R]', true, clock);
  button(ctx, END_SECONDARY, 'NEW WORLD [N]', false, clock);
  ctx.fillStyle = 'rgba(190,160,190,0.42)';
  ctx.font = '8px "Courier New", monospace';
  ctx.fillText('THE CEILING IS NOT SAFE', VIEW.width / 2, y + h - 18);
}
