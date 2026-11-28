// The workbench. Everything the robot mines can be pressed into three fittings: a torch (warm light
// for the caves), a ladder (a wall you can climb instead of a wall you must dig) and a gem lantern
// (a colder, stronger light for the deep). The recipe book is fixed, the costs are small, and the
// ingredients are exactly the blocks the pickaxe already drops.
//
// The menu is a panel, not a mode: opening it freezes the run for as long as it is open, and the
// same panel is painted by hud.js through drawCrafting() so a staged screenshot can show it.
import { AMBER, BLOCKS, CRYSTAL, DIRT, LADDER, LANTERN, MOSS, STONE, TORCH, VIEW } from './config.js';
import { pushToast } from './toasts.js';

/**
 * One recipe. `cost` keys are block ids and the values are how many of that block are consumed;
 * `out`/`count` are what lands in the pack. `hint` is the line under the name in the panel.
 */
export const RECIPES = [
  {
    id: 'torch',
    name: 'TORCH',
    out: TORCH,
    count: 3,
    cost: { [AMBER]: 1, [DIRT]: 1 },
    hint: 'warm light on a wall or floor — the caves stop being blind',
  },
  {
    id: 'ladder',
    name: 'LADDER',
    out: LADDER,
    count: 4,
    cost: { [STONE]: 2, [MOSS]: 1 },
    hint: 'place on a wall and hold SPACE to climb past it',
  },
  {
    id: 'lantern',
    name: 'GEM LANTERN',
    out: LANTERN,
    count: 1,
    cost: { [CRYSTAL]: 2, [AMBER]: 1 },
    hint: 'a wide, steady light — the deep cavern shows its floor',
  },
];

export const CRAFT_PANEL = { x: VIEW.width / 2 - 272, y: 178, w: 544, h: 324 };
const ROW_TOP = CRAFT_PANEL.y + 70;
const ROW_H = 62;
const ROW_GAP = 8;

/** Fresh per-run menu state, kept beside the inventory. */
export function createCrafting() {
  return { open: false, index: 0, made: {}, openedAt: 0 };
}

export function resetCrafting(crafting) {
  crafting.open = false;
  crafting.index = 0;
  crafting.made = {};
  crafting.openedAt = 0;
}

export function toggleCrafting(game) {
  game.crafting.open = !game.crafting.open;
  game.crafting.openedAt = game.time;
  game.sound(game.crafting.open ? 'click' : 'deny');
  if (game.crafting.open && !game.milestones.craftSeen) {
    game.milestones.craftSeen = true;
  }
}

/** Can the pack pay for this recipe right now? */
export function canCraft(game, recipe) {
  if (!recipe) return false;
  return Object.entries(recipe.cost).every(([id, need]) => (game.inventory[Number(id)] ?? 0) >= need);
}

/** The shortfall, as a plain list, for the red text in the panel. */
export function missingFor(game, recipe) {
  const missing = [];
  for (const [id, need] of Object.entries(recipe.cost)) {
    const have = game.inventory[Number(id)] ?? 0;
    if (have < need) missing.push({ id: Number(id), need, have });
  }
  return missing;
}

/**
 * Spend the ingredients and add the product. Returns true when something was made. The milestone
 * toasts live here rather than in game.js because only crafting knows a torch was the first one.
 */
export function craftRecipe(game, recipe) {
  if (!recipe || !canCraft(game, recipe)) {
    game.sound('deny');
    return false;
  }
  for (const [id, need] of Object.entries(recipe.cost)) {
    game.inventory[Number(id)] = (game.inventory[Number(id)] ?? 0) - need;
  }
  game.inventory[recipe.out] = (game.inventory[recipe.out] ?? 0) + recipe.count;
  game.crafting.made[recipe.id] = (game.crafting.made[recipe.id] ?? 0) + 1;
  game.stats.crafted = (game.stats.crafted ?? 0) + 1;
  game.sound('craft');
  game.shake = Math.max(game.shake, 0.08);

  if (recipe.out === TORCH && !game.milestones.torch) {
    game.milestones.torch = true;
    pushToast(game, 'FIRST TORCH', `${recipe.count} torches — place one in a cave`, 'torch');
  } else if (recipe.out === LANTERN && !game.milestones.lantern) {
    game.milestones.lantern = true;
    pushToast(game, 'GEM LANTERN', 'wide light, for the magma deep', 'lantern');
  }
  return true;
}

/** Row hit-testing, shared by main.js clicks and the panel's own hover state. */
export function recipeAt(game, x, y) {
  if (!game.crafting.open) return -1;
  const { x: px, w } = CRAFT_PANEL;
  if (x < px || x > px + w) return -1;
  for (let i = 0; i < RECIPES.length; i += 1) {
    const top = ROW_TOP + i * (ROW_H + ROW_GAP);
    if (y >= top && y <= top + ROW_H) return i;
  }
  return -1;
}

/** A pointer click while the bench is open: craft that row. Returns true if it was consumed. */
export function craftingAction(game, x, y) {
  if (!game.crafting.open) return false;
  const index = recipeAt(game, x, y);
  if (index < 0) return true;
  craftRecipe(game, RECIPES[index]);
  return true;
}

/** The number keys 1..3 select and craft a row while the menu is open. */
export function craftBySlot(game, slot) {
  if (slot < 0 || slot >= RECIPES.length) return false;
  craftRecipe(game, RECIPES[slot]);
  return true;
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

function swatch(ctx, id, cx, cy, size) {
  const def = BLOCKS[id];
  const palette = def?.palette ?? ['#555', '#666', '#777', '#444'];
  const half = size / 2;
  ctx.fillStyle = palette[1] ?? palette[0];
  ctx.fillRect(cx - half, cy - half, size, size);
  ctx.fillStyle = palette[2] ?? palette[0];
  ctx.fillRect(cx - half, cy - half, size, 2);
  ctx.fillRect(cx - half, cy - half, 2, size);
  ctx.fillStyle = palette[3] ?? palette[0];
  ctx.fillRect(cx - half, cy + half - 2, size, 2);
  ctx.fillRect(cx + half - 2, cy - half, 2, size);
}

function productIcon(ctx, id, cx, cy) {
  if (id === TORCH) {
    ctx.strokeStyle = '#8a5a2c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy + 9);
    ctx.lineTo(cx, cy - 2);
    ctx.stroke();
    ctx.fillStyle = '#ffc46a';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 13);
    ctx.quadraticCurveTo(cx + 6, cy - 6, cx, cy - 1);
    ctx.quadraticCurveTo(cx - 6, cy - 6, cx, cy - 13);
    ctx.fill();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.arc(cx, cy - 6, 2.2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  if (id === LADDER) {
    ctx.strokeStyle = '#a8794a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx - 6, cy - 11);
    ctx.lineTo(cx - 6, cy + 11);
    ctx.moveTo(cx + 6, cy - 11);
    ctx.lineTo(cx + 6, cy + 11);
    ctx.stroke();
    ctx.lineWidth = 2;
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.moveTo(cx - 6, cy + i * 7);
      ctx.lineTo(cx + 6, cy + i * 7);
      ctx.stroke();
    }
    return;
  }
  // Lantern: a faceted glass box with a gem inside and a hook above it.
  ctx.strokeStyle = '#9fb4c4';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 12);
  ctx.lineTo(cx, cy - 8);
  ctx.stroke();
  ctx.fillStyle = '#1d3b44';
  roundRect(ctx, cx - 8, cy - 8, 16, 17, 3);
  ctx.fill();
  ctx.strokeStyle = '#7ef3ff';
  ctx.lineWidth = 1;
  roundRect(ctx, cx - 8, cy - 8, 16, 17, 3);
  ctx.stroke();
  ctx.save();
  ctx.translate(cx, cy + 1);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#a9ffff';
  ctx.fillRect(-4, -4, 8, 8);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-1.5, -1.5, 3, 3);
  ctx.restore();
  ctx.fillStyle = 'rgba(126,243,255,0.16)';
  ctx.beginPath();
  ctx.arc(cx, cy + 1, 15, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Paint the bench. `mouse` is optional so the shot runner (which has no pointer) can call it; when
 * it is present the row under the cursor is lit up.
 */
export function drawCrafting(ctx, game, clock, mouse = null) {
  if (!game.crafting.open) return;
  const { x, y, w, h } = CRAFT_PANEL;
  const hover = mouse ? recipeAt(game, mouse.x, mouse.y) : -1;

  ctx.save();
  ctx.fillStyle = 'rgba(3,6,14,0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, 'rgba(10,24,34,0.97)');
  grad.addColorStop(1, 'rgba(5,12,22,0.97)');
  ctx.fillStyle = grad;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = `rgba(126,243,255,${0.38 + 0.12 * Math.sin(clock * 2.4)})`;
  ctx.lineWidth = 1.5;
  roundRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 10);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#dffcff';
  ctx.font = 'bold 19px "Courier New", monospace';
  ctx.fillText('CRAFTING BENCH', x + 22, y + 32);
  ctx.fillStyle = 'rgba(150,200,215,0.55)';
  ctx.font = '9px "Courier New", monospace';
  ctx.fillText('PRESS 1—3 TO MAKE  ·  C OR ESC TO CLOSE', x + 22, y + 50);
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(126,243,255,0.6)';
  ctx.fillText(`TORCHES ${game.inventory[TORCH] ?? 0}  ·  LADDERS ${game.inventory[LADDER] ?? 0}  ·  LANTERNS ${game.inventory[LANTERN] ?? 0}`, x + w - 22, y + 50);

  for (let i = 0; i < RECIPES.length; i += 1) {
    const recipe = RECIPES[i];
    const rowY = ROW_TOP + i * (ROW_H + ROW_GAP);
    const ready = canCraft(game, recipe);
    const active = hover === i || game.crafting.index === i;

    ctx.fillStyle = ready ? (active ? 'rgba(18,52,54,0.95)' : 'rgba(12,30,38,0.9)') : 'rgba(20,16,22,0.85)';
    roundRect(ctx, x + 18, rowY, w - 36, ROW_H, 7);
    ctx.fill();
    ctx.strokeStyle = ready ? (active ? 'rgba(126,243,255,0.85)' : 'rgba(110,190,200,0.35)') : 'rgba(180,110,120,0.3)';
    ctx.lineWidth = active ? 2 : 1;
    roundRect(ctx, x + 18.5, rowY + 0.5, w - 37, ROW_H - 1, 7);
    ctx.stroke();

    ctx.fillStyle = ready ? '#7ef3ff' : 'rgba(190,130,140,0.65)';
    ctx.font = 'bold 10px "Courier New", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(String(i + 1), x + 30, rowY + 20);

    productIcon(ctx, recipe.out, x + 58, rowY + ROW_H / 2);

    ctx.fillStyle = ready ? '#eafcff' : 'rgba(225,205,215,0.72)';
    ctx.font = 'bold 14px "Courier New", monospace';
    ctx.fillText(recipe.name, x + 82, rowY + 24);
    ctx.fillStyle = 'rgba(160,195,210,0.55)';
    ctx.font = '8px "Courier New", monospace';
    ctx.fillText(recipe.hint, x + 82, rowY + 38);

    // Costs, as a swatch and a have/need pair so an empty pack is obvious at a glance.
    let cx = x + 82;
    const cy = rowY + 50;
    for (const [id, need] of Object.entries(recipe.cost)) {
      const have = game.inventory[Number(id)] ?? 0;
      swatch(ctx, Number(id), cx + 5, cy, 11);
      ctx.font = 'bold 10px "Courier New", monospace';
      ctx.fillStyle = have >= need ? 'rgba(160,240,210,0.9)' : 'rgba(255,150,140,0.95)';
      const haveText = String(have);
      ctx.fillText(haveText, cx + 15, cy + 3);
      const width = ctx.measureText(haveText).width;
      ctx.fillStyle = 'rgba(140,170,185,0.55)';
      ctx.font = '8px "Courier New", monospace';
      ctx.fillText(`/${need}`, cx + 16 + width, cy + 3);
      cx += 56;
    }

    ctx.textAlign = 'right';
    ctx.fillStyle = ready ? '#9bffff' : 'rgba(170,150,160,0.5)';
    ctx.font = 'bold 12px "Courier New", monospace';
    ctx.fillText(`+${recipe.count}`, x + w - 34, rowY + 30);
    ctx.fillStyle = 'rgba(150,190,205,0.45)';
    ctx.font = '8px "Courier New", monospace';
    ctx.fillText('TO PACK', x + w - 34, rowY + 44);
  }

  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(150,190,205,0.42)';
  ctx.font = '8px "Courier New", monospace';
  ctx.fillText('THE BENCH IS FROZEN TIME — NOTHING BITES WHILE IT IS OPEN', x + 22, y + h - 14);
  ctx.restore();
}
