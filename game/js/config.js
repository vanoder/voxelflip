// VOXELFLIP's tuning and vocabulary in one place. A tile is the unit of length in simulation and
// collision; TILE only enters when painting. Gravity normal is +1 (down), flipped is -1 (up).
//
// Two kinds of tile live here: bodies and decoration. Decoration (flowers, tall grass) shares the
// grid but never blocks a body and can never be mined, so it is pure scenery that the generator can
// sprinkle on any turf without changing how the level reads or plays.
export const STEP = 1 / 60;
export const VIEW = { width: 1280, height: 720 };
export const TILE = 24;

export const WORLD = { width: 200, height: 96, surface: 30 };

export const AIR = 0;
export const DIRT = 1;
export const GRASS = 2;
export const STONE = 3;
export const MOSS = 4;
export const BASALT = 5;
export const CRYSTAL = 6;
export const AMBER = 7;
export const GLOW = 8;
export const RARE = 9;
export const LAVA = 10;
export const SPIKE = 11;
export const FRUIT = 12;
export const BEDROCK = 13;
export const FLOWER = 14;
export const TALLGRASS = 15;

/**
 * Every tile kind: its name, base colours, whether it stops the body, how long it takes to mine,
 * what it leaves in the pack, and whether it glows in the dark. `placeable` tiles fill the six-slot
 * hotbar; gem tiles are the win condition and are never carried as building material. Decorations
 * are marked `decor` so the renderer knows to draw them as sprites over their own column and the
 * simulation knows to walk straight through them.
 */
export const BLOCKS = [
  { id: AIR, name: 'Air', solid: false, mine: 0, palette: null },
  { id: DIRT, name: 'Dirt', solid: true, mine: 0.34, placeable: true, palette: ['#6b4426', '#7d512e', '#825a34', '#5b3a21'] },
  { id: GRASS, name: 'Turf', solid: true, mine: 0.32, drops: DIRT, palette: ['#6b4426', '#7d512e', '#825a34', '#5b3a21'] },
  { id: STONE, name: 'Stone', solid: true, mine: 0.62, placeable: true, palette: ['#5c6472', '#6b7382', '#79808e', '#4d5563'] },
  { id: MOSS, name: 'Moss', solid: true, mine: 0.46, placeable: true, palette: ['#3e7250', '#4b825c', '#5b9568', '#336044'] },
  { id: BASALT, name: 'Basalt', solid: true, mine: 0.9, placeable: true, palette: ['#353846', '#414557', '#4c5063', '#2b2e3a'] },
  { id: CRYSTAL, name: 'Crystal', solid: true, mine: 0.8, placeable: true, palette: ['#58bfd6', '#77d6e4', '#a4eef4', '#3b96b4'] },
  { id: AMBER, name: 'Amber', solid: true, mine: 0.7, placeable: true, palette: ['#c8792e', '#e59843', '#f6bd6b', '#a55a20'] },
  { id: GLOW, name: 'Glow gem', solid: true, mine: 1.05, gem: true, palette: ['#1d5963', '#2b8d98', '#43e0e0', '#9bffff'] },
  { id: RARE, name: 'Void gem', solid: true, mine: 1.25, gem: true, palette: ['#4b235c', '#873a93', '#e264f0', '#ffb9ff'] },
  { id: LAVA, name: 'Lava', solid: false, mine: 0, hazard: true, palette: ['#c93a14', '#ea5a1e', '#ff8a32', '#8d250d'] },
  { id: SPIKE, name: 'Void spike', solid: false, mine: 0, hazard: true, palette: ['#291c3f', '#46315f', '#b9a4e8', '#6a4f94'] },
  { id: FRUIT, name: 'Blue fruit', solid: false, mine: 0, palette: ['#174d7d', '#2d8ac4', '#74e3ff', '#0e3559'] },
  { id: BEDROCK, name: 'Voidstone', solid: true, mine: Infinity, palette: ['#181a24', '#232633', '#2e3141', '#11131b'] },
  { id: FLOWER, name: 'Glow bloom', solid: false, mine: 0, decor: true, palette: ['#2f7a46', '#ff9de2', '#ffe58a', '#57b86a'] },
  { id: TALLGRASS, name: 'Thistle', solid: false, mine: 0, decor: true, palette: ['#2f7a46', '#63b85a', '#8fd67a', '#244f38'] },
];

/** The six blocks the hotbar can place, numbered 1 to 6. */
export const HOTBAR = [DIRT, STONE, MOSS, BASALT, CRYSTAL, AMBER];

/** Tiles that paint a sprite instead of a solid square. */
export const DECOR = new Set([FLOWER, TALLGRASS]);

export const GEM_TOTAL = 12;
export const GROUND_GEMS = 8;
export const CEILING_GEMS = 4;

export const PLAYER = {
  width: 0.74,
  height: 1.58,
  speed: 6.2,
  accel: 56,
  friction: 42,
  jump: 12.4,
  gravity: 31,
  maxFall: 22,
  reach: 5.4,
  // The two forgiveness windows that separate a stiff platformer from a good one. Coyote time
  // keeps a jump alive for a moment after leaving a ledge; the buffer remembers a jump pressed
  // just before landing. Both work in either gravity because physics.js measures "ground" by
  // gravityDir, not by the screen's down.
  coyote: 0.1,
  jumpBuffer: 0.15,
};

export const ENERGY = {
  max: 100,
  flipCost: 34,
  regen: 2.2,
  regenDelay: 1.4,
  fruit: 46,
};

export const DAY_LENGTH = 150;
export const SCORE = { perGem: 100, timeBase: 900, timeRate: 4 };

/** Deep crystal caverns: the band the generator keeps open for its densest ore. */
export const CAVERN = { topFromBottom: 40, floorFromBottom: 12 };

export const SEED_KEY = 'voxelflip-seed';
export const BEST_KEY = 'voxelflip-best';
