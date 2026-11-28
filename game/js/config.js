// VoxelFlip tuning: world size, blocks, player body, gravity flip energy, biomes.
export const STEP = 1 / 60;
export const VIEW = { width: 1280, height: 720 };
export const TILE = 32;
export const WORLD = { width: 200, height: 96, surface: 24 };
export const GOAL_GEMS = 12;
export const SEED_DEFAULT = 7;

export const AIR = 0;
export const GRASS = 1;
export const DIRT = 2;
export const STONE = 3;
export const WOOD = 4;
export const ICE = 5;
export const TORCH = 6;
export const LADDER = 7;
export const GEM_LANTERN = 8;
export const GEM = 9;
export const LAVA = 10;
export const BEDROCK = 11;
export const PORTAL = 12;
export const VOID_SPIKE = 13;
export const COAL = 14;
export const SNOW = 15;
export const GLOW_ORE = 16;
export const LEAF = 17;

export const BLOCKS = [
  { name: 'Air', color: null, solid: false, loose: false, light: 0 },
  { name: 'Grass', color: '#4e9a3a', solid: true, loose: false, light: 0 },
  { name: 'Dirt', color: '#7a5230', solid: true, loose: false, light: 0 },
  { name: 'Stone', color: '#7b7f87', solid: true, loose: false, light: 0 },
  { name: 'Wood', color: '#8b5a2b', solid: true, loose: false, light: 0 },
  { name: 'Ice', color: '#9fd8f0', solid: true, loose: false, light: 0 },
  { name: 'Torch', color: '#ff9a3c', solid: false, loose: false, light: 9 },
  { name: 'Ladder', color: '#c9a24a', solid: false, loose: false, light: 0 },
  { name: 'Gem Lantern', color: '#6cf0ff', solid: false, loose: false, light: 12 },
  { name: 'Glow Gem', color: '#43f0ff', solid: true, loose: false, light: 6 },
  { name: 'Lava', color: '#e2541c', solid: false, loose: false, light: 4 },
  { name: 'Bedrock', color: '#2c2d33', solid: true, loose: false, light: 0 },
  { name: 'Portal', color: '#b06cff', solid: false, loose: false, light: 10 },
  { name: 'Void Spike', color: '#2a1a3a', solid: true, loose: false, light: 0 },
  { name: 'Coal', color: '#2b2b2b', solid: true, loose: false, light: 0 },
  { name: 'Snow', color: '#eaf4ff', solid: true, loose: true, light: 0 },
  { name: 'Glow Ore', color: '#2a6b7a', solid: true, loose: false, light: 2 },
  { name: 'Leaves', color: '#3f7d35', solid: false, loose: false, light: 0 },
];

export const HOTBAR = [DIRT, STONE, WOOD, ICE, TORCH, LADDER, GEM_LANTERN, GEM];

export const PLAYER = {
  width: 0.72, height: 1.65, speed: 5.6, jump: 11.2, gravity: 30, reach: 5.2,
  maxEnergy: 100, flipCost: 28, flipDrain: 14, regen: 9,
};

export const BIOME = { FOREST: 0, ICE: 1, MAGMA: 2 };

export const KEYS = {
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  jump: ['Space'],
  mine: 0,
  place: 2,
};

export const STORAGE_KEY = 'voxelflip-best';
