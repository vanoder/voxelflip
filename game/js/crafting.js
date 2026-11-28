import { COAL, DIRT, GEM, GEM_LANTERN, LADDER, STONE, TORCH, WOOD } from './config.js';

export const RECIPES = [
  { name: 'Torch', result: TORCH, needs: { [WOOD]: 1, [COAL]: 1 }, count: 4 },
  { name: 'Ladder', result: LADDER, needs: { [WOOD]: 2 }, count: 2 },
  { name: 'Gem Lantern', result: GEM_LANTERN, needs: { [GEM]: 1, [STONE]: 2 }, count: 1 },
];

export function canCraft(inv, recipe) {
  return Object.entries(recipe.needs).every(([id, n]) => (inv[Number(id)] || 0) >= n);
}

export function craft(inv, index) {
  const r = RECIPES[index];
  if (!r || !canCraft(inv, r)) return false;
  for (const [id, n] of Object.entries(r.needs)) inv[Number(id)] -= n;
  inv[r.result] = (inv[r.result] || 0) + r.count;
  return true;
}
