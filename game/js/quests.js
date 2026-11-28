// Three chained quests with HUD tracker and rewards.
import { COAL, GEM, STONE, WOOD } from './config.js';

export const QUESTS = [
  {
    id: 'first_gem',
    title: 'Crystal Awakening',
    desc: 'Mine your first glow gem',
    target: 1,
    progress: (game) => game.run.gemsMined,
    reward: { [WOOD]: 6, [STONE]: 10 },
    rewardText: '+6 wood, +10 stone',
  },
  {
    id: 'deep_survey',
    title: 'Into the Deep',
    desc: 'Reach depth 55',
    target: 1,
    progress: (game) => (game.run.maxDepth >= 55 ? 1 : 0),
    reward: { [GEM]: 1, [COAL]: 4 },
    rewardText: '+1 gem, +4 coal',
  },
  {
    id: 'flip_master',
    title: 'Flip the World',
    desc: 'Flip gravity 3 times',
    target: 3,
    progress: (game) => game.run.flips,
    reward: { [GEM]: 2 },
    rewardText: '+2 gems',
  },
];

export function createQuests() {
  const state = { index: 0, completed: [], justDone: null };
  function reset() { state.index = 0; state.completed.length = 0; state.justDone = null; }
  function update(game) {
    if (state.index >= QUESTS.length) return null;
    const q = QUESTS[state.index];
    if (q.progress(game) >= q.target) {
      state.completed.push(q.id);
      state.index += 1;
      state.justDone = q;
      for (const [id, n] of Object.entries(q.reward)) game.run.inv[Number(id)] = (game.run.inv[Number(id)] || 0) + n;
      return q;
    }
    return null;
  }
  function current() { return state.index < QUESTS.length ? QUESTS[state.index] : null; }
  return { state, update, current, reset };
}
