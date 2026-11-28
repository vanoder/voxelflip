// The quest chain: three small goals that teach the loop in order, then a clean slate. One quest is
// active at a time, the completed ones stay ticked in the tracker, and finishing one pays out blocks
// so the next step is easier than the last.
//
// This module only reads the run. It watches the gem counter, the crafting book and the player's
// depth, and the moment one of them reaches the target it pays the reward, plays the fanfare and
// moves the pointer to the next rung. Nothing here mines, places or moves the robot.
import { AMBER, BLOCKS, CRYSTAL, LANTERN, MOSS, STONE } from './config.js';
import { pushToast } from './toasts.js';

/**
 * The chain, top to bottom. `target` is compared against `progressOf`, and `reward` is a flat list
 * of block ids and counts so the tracker can name them in the same order every time.
 */
export const QUESTS = [
  {
    id: 'gems',
    title: 'SPARK COLLECTOR',
    line: 'Mine 3 glow gems',
    hint: 'glow gems sit in the walls of the caves, not on the turf',
    target: 3,
    progress: (game) => game.gems,
    reward: [
      { id: STONE, count: 8 },
      { id: CRYSTAL, count: 6 },
    ],
  },
  {
    id: 'torch',
    title: 'MAKE LIGHT',
    line: 'Craft a torch at the bench',
    hint: 'C opens the bench — a torch costs one amber and one dirt',
    target: 1,
    progress: (game) => game.crafting?.made?.torch ?? 0,
    reward: [
      { id: AMBER, count: 4 },
      { id: LANTERN, count: 1 },
    ],
  },
  {
    id: 'deep',
    title: 'GO UNDER',
    line: 'Reach depth 40 m',
    hint: 'dig straight down, or follow a cave mouth — the deep pays best',
    target: 40,
    progress: (game) => Math.max(0, depthMeters(game)),
    reward: [
      { id: STONE, count: 12 },
      { id: MOSS, count: 6 },
      { id: LANTERN, count: 2 },
    ],
  },
];

/** How deep the boots are under the local surface column, in the HUD's metres. */
export function depthMeters(game) {
  const p = game.player;
  const data = game.worldData;
  if (!p || !data) return 0;
  const column = Math.max(0, Math.min(data.surface.length - 1, Math.floor(p.x + p.width / 2)));
  return Math.round((p.y + p.height - data.surface[column]) * 2);
}

/** Fresh per-run chain state. `pulse` and `banner` are presentation clocks, nothing else. */
export function createQuests() {
  return { index: 0, done: [], pulse: 0, banner: 0, cleared: false };
}

export function resetQuests(quests) {
  quests.index = 0;
  quests.done = [];
  quests.pulse = 0;
  quests.banner = 0;
  quests.cleared = false;
}

export function activeQuest(quests) {
  return QUESTS[quests.index] ?? null;
}

/** Reward text for the tracker and the toast: "+8 STONE · +6 CRYSTAL". */
export function rewardText(quest) {
  return quest.reward.map((entry) => `+${entry.count} ${BLOCKS[entry.id].name.toUpperCase()}`).join('  ·  ');
}

function payReward(game, quest) {
  for (const entry of quest.reward) {
    game.inventory[entry.id] = (game.inventory[entry.id] ?? 0) + entry.count;
  }
  game.stats.bonusBlocks = (game.stats.bonusBlocks ?? 0) + quest.reward.reduce((sum, entry) => sum + entry.count, 0);
}

/**
 * Advance the chain if the active quest is met. `dt` only drives the presentation clocks, so a
 * paused run never loses progress and a fast one never skips a beat.
 */
export function updateQuests(game, dt) {
  const quests = game.quests;
  if (!quests) return;
  quests.pulse = Math.max(0, quests.pulse - dt);
  quests.banner = Math.max(0, quests.banner - dt);
  if (quests.cleared) return;

  const quest = activeQuest(quests);
  if (!quest) return;

  const current = Math.min(quest.target, quest.progress(game) ?? 0);
  if (current < quest.target) return;

  quests.done.push(quest.id);
  quests.index += 1;
  quests.pulse = 1;
  quests.banner = 5.5;
  payReward(game, quest);

  const last = quests.index >= QUESTS.length;
  if (last) quests.cleared = true;
  game.sound('quest');
  game.shake = Math.max(game.shake, 0.3);
  game.message = {
    text: last ? 'QUEST CHAIN CLEARED' : 'QUEST COMPLETE',
    sub: `${quest.title} — ${rewardText(quest)}`,
    life: 5,
  };
  pushToast(game, 'QUEST COMPLETE', `${quest.title} · ${rewardText(quest)}`, 'quest');
  if (last) pushToast(game, 'CHAIN CLEARED', 'all three quests done — the portal still wants twelve gems', 'quest');
}

// ------------------------------------------------------------------ painting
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

function text(ctx, value, x, y, color, size = 9, align = 'left', bold = false) {
  ctx.fillStyle = color;
  ctx.font = `${bold ? 'bold ' : ''}${size}px "Courier New", monospace`;
  ctx.textAlign = align;
  ctx.fillText(value, x, y);
}

const PANEL = { x: 22, y: 258, w: 268, h: 118 };
const ROW_H = 30;

/**
 * The tracker is a fixed left-column panel, drawn in the same card language as the rest of the HUD.
 * It always shows all three rungs: done ones get a tick, the active one gets a progress bar, and the
 * locked ones stay dim so the whole chain is legible at a glance.
 */
export function drawQuestTracker(ctx, game, clock) {
  const quests = game.quests;
  if (!quests) return;
  const { x, y, w, h } = PANEL;
  const glow = 0.3 + 0.16 * Math.sin(clock * 3) + quests.pulse * 0.4;

  ctx.save();
  ctx.fillStyle = 'rgba(7,12,22,0.74)';
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = quests.cleared
    ? `rgba(255,214,130,${Math.min(1, glow + 0.25)})`
    : `rgba(126,243,255,${Math.min(1, glow)})`;
  ctx.lineWidth = 1;
  roundRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 8);
  ctx.stroke();

  text(ctx, 'QUEST CHAIN', x + 14, y + 17, 'rgba(160,235,245,0.75)', 9, 'left', true);
  text(
    ctx,
    quests.cleared ? 'CLEARED' : `${quests.done.length} / ${QUESTS.length}`,
    x + w - 14,
    y + 17,
    quests.cleared ? '#ffe6a3' : 'rgba(150,185,200,0.6)',
    9,
    'right',
  );

  for (let i = 0; i < QUESTS.length; i += 1) {
    const quest = QUESTS[i];
    const top = y + 24 + i * ROW_H;
    const done = quests.done.includes(quest.id);
    const active = !done && i === quests.index;
    const current = done ? quest.target : Math.min(quest.target, Math.max(0, quest.progress(game) ?? 0));

    if (active) {
      ctx.fillStyle = 'rgba(20,52,60,0.6)';
      roundRect(ctx, x + 8, top - 1, w - 16, ROW_H - 6, 5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(126,243,255,0.35)';
      ctx.lineWidth = 1;
      roundRect(ctx, x + 8.5, top - 0.5, w - 17, ROW_H - 7, 5);
      ctx.stroke();
    }

    // The mark: a tick for a finished rung, a lit diamond for the one in play, a dot for the rest.
    const markX = x + 20;
    const markY = top + 8;
    if (done) {
      ctx.strokeStyle = '#8dffcf';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(markX - 4, markY);
      ctx.lineTo(markX - 1, markY + 4);
      ctx.lineTo(markX + 5, markY - 4);
      ctx.stroke();
    } else {
      ctx.save();
      ctx.translate(markX, markY);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = active ? '#7ef3ff' : 'rgba(120,150,170,0.28)';
      ctx.fillRect(-3, -3, 6, 6);
      ctx.restore();
    }

    const titleColor = done ? 'rgba(150,220,200,0.75)' : active ? '#eafcff' : 'rgba(175,200,215,0.5)';
    text(ctx, quest.line.toUpperCase(), x + 34, top + 11, titleColor, 10, 'left', active);
    text(
      ctx,
      `${current} / ${quest.target}`,
      x + w - 14,
      top + 11,
      done ? 'rgba(141,255,207,0.8)' : active ? '#9bffff' : 'rgba(150,185,200,0.4)',
      9,
      'right',
    );

    if (active) {
      const barX = x + 34;
      const barY = top + 18;
      const barW = w - 48;
      ctx.fillStyle = 'rgba(4,8,16,0.85)';
      ctx.fillRect(barX, barY, barW, 3);
      ctx.fillStyle = 'rgba(126,243,255,0.85)';
      ctx.fillRect(barX, barY, barW * Math.min(1, current / quest.target), 3);
    }
  }

  // A finish line of text, only while the chain is done, so the panel never grows.
  if (quests.cleared) {
    text(ctx, 'BONUS BLOCKS PAID · KEEP DIGGING FOR GEMS', x + 14, y + h - 8, 'rgba(255,214,130,0.7)', 8);
  }
  ctx.restore();
}

