// Every tuning number VOXELFLIP uses, plus the block catalogue, in one file. A tile is both the
// simulation unit and the collision unit; TILE is only a paint scale. Gravity points along
// gravityDir: +1 down, -1 up, and "jump" always means away from the surface underfoot.
//
// Tiles come in three flavours here: solid bodies (collide, mine), hazards (touch, die), and
// decoration (walk through, never mine). Keeping the three apart in the table means the world,
// the physics and the renderer never have to special-case a block id of their own.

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
// Biome and fixture blocks added with the weather/crafting extension.
export const SNOW = 16;
export const ICE = 17;
export const MAGMA = 18;
export const TORCH = 19;
export const LADDER = 20;
export const LANTERN = 21;

/**
 * Build one block definition. `hardness` is the seconds a continuous left-click takes to break it
 * (Infinity means unbreakable), `palette` is [body, light, highlight, shadow], and the flags carry
 * the semantics: solid collides, gem is a win item, hazard kills, decor is scenery, placeable can
 * be put back down from the hotbar.
 */
function block(id, name, palette, options = {}) {
  return {
    id,
    name,
    palette,
    solid: options.solid ?? true,
    hardness: options.hardness ?? 0.4,
    drop: options.drop ?? id,
    placeable: options.placeable ?? false,
    gem: options.gem ?? false,
    hazard: options.hazard ?? false,
    decor: options.decor ?? false,
    fixture: options.fixture ?? false,
    climb: options.climb ?? false,
    light: options.light ?? 0,
    glow: options.glow ?? 0,
  };
}

export const BLOCKS = [
  block(AIR, 'Air', null, { solid: false, hardness: Infinity }),
  block(DIRT, 'Dirt', ['#6c4630', '#82563a', '#8e6040', '#543524'], { hardness: 0.32, placeable: true }),
  block(GRASS, 'Turf', ['#6c4630', '#82563a', '#8e6040', '#543524'], { hardness: 0.3, drop: DIRT }),
  block(STONE, 'Stone', ['#5a6270', '#69717f', '#78808d', '#464e5b'], { hardness: 0.78, placeable: true }),
  block(MOSS, 'Moss', ['#3c7051', '#4a815d', '#5b9669', '#2f5c42'], { hardness: 0.5, placeable: true }),
  block(BASALT, 'Basalt', ['#31343f', '#3e4252', '#4b4f60', '#262932'], { hardness: 1.05, placeable: true }),
  block(CRYSTAL, 'Crystal', ['#55bdd4', '#74d5e2', '#a2edf2', '#3893b0'], { hardness: 0.86, placeable: true }),
  block(AMBER, 'Amber', ['#c57732', '#e2953f', '#f6bc68', '#a15820'], { hardness: 0.74, placeable: true }),
  block(GLOW, 'Glow gem', ['#1a5560', '#2a8a95', '#43e0e0', '#9bffff'], { hardness: 1.1, gem: true }),
  block(RARE, 'Void gem', ['#472156', '#81388d', '#e264f0', '#ffb9ff'], { hardness: 1.3, gem: true }),
  block(LAVA, 'Lava', ['#c0391a', '#e9581f', '#ff8a32', '#8a240d'], { solid: false, hardness: Infinity, hazard: true }),
  block(SPIKE, 'Void spike', ['#271b3c', '#442e5c', '#b9a4e8', '#664c90'], { solid: false, hardness: Infinity, hazard: true }),
  block(FRUIT, 'Blue fruit', ['#154a78', '#2b87c1', '#74e3ff', '#0d3357'], { solid: false, hardness: Infinity }),
  block(BEDROCK, 'Voidstone', ['#161822', '#212431', '#2d3040', '#0f1118'], { hardness: Infinity }),
  block(FLOWER, 'Glow bloom', ['#2c7544', '#ff9de2', '#ffe58a', '#55b467'], { solid: false, hardness: Infinity, decor: true }),
  block(TALLGRASS, 'Thistle', ['#2c7544', '#61b658', '#8dd478', '#224c36'], { solid: false, hardness: Infinity, decor: true }),
  block(SNOW, 'Packed snow', ['#c8dcea', '#e2eef7', '#ffffff', '#a3bccd'], { hardness: 0.24, placeable: true }),
  block(ICE, 'Froststone', ['#7fb8cf', '#96cfe2', '#d6f6ff', '#588fa8'], { hardness: 0.62, placeable: true }),
  block(MAGMA, 'Magma', ['#7a2a17', '#b8481f', '#ffb15a', '#4d1a0e'], { hardness: 1.25, placeable: true, glow: 1 }),
  // Fixtures: non-solid, breakable things the robot stands near or under. Torches and lanterns
  // carry a light radius the renderer pays attention to; ladders let the boots grip a wall.
  block(TORCH, 'Torch', ['#3a2a1c', '#8a5a2c', '#ffc46a', '#241a12'], { solid: false, hardness: 0.14, fixture: true, light: 4.6 }),
  block(LADDER, 'Ladder', ['#6b4a2b', '#a8794a', '#d6aa74', '#422b18'], { solid: false, hardness: 0.18, fixture: true, climb: true }),
  block(LANTERN, 'Gem lantern', ['#1d3b44', '#2f8b93', '#a9ffff', '#132a30'], { solid: false, hardness: 0.22, fixture: true, light: 6.4 }),
];

/** The six-slot build bar; slot N places HOTBAR[N - 1]. */
export const HOTBAR = [DIRT, STONE, MOSS, CRYSTAL, AMBER, TORCH, LADDER, LANTERN];

/** Tiles drawn as a sprite over their cell instead of a filled square. */
export const DECOR = new Set([FLOWER, TALLGRASS]);

export const GEM_TOTAL = 12;
export const GROUND_GEMS = 8;
export const CEILING_GEMS = 4;
export const DEEP_GEMS = 3;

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
  // Two forgiveness windows shared by both gravities: a jump pressed just after leaving a ledge
  // still fires, and one pressed just before landing waits for the surface to arrive.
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

/** The deep band the generator keeps open for its crystal cavern, counted up from the floor. */
export const CAVERN = { topFromBottom: 40, floorFromBottom: 12 };

export const SEED_KEY = 'voxelflip-seed';

/**
 * The three shallow-to-deep regions worldgen paints. The id is stored per column so the renderer,
 * the mob spawner and the minimap agree on where a tile came from.
 */
export const BIOME = { forest: 0, ice: 1, magma: 2 };
export const BIOME_NAMES = ['FOREST', 'ICY CAVES', 'MAGMA DEEP'];
/** Depth, counted up from the world floor, where the magma layer begins. */
export const MAGMA_BAND = 34;

/**
 * Weather turns over on a fixed beat. Every kind lasts `cycle` seconds and the last `fade` seconds
 * of it dissolve into the next one, so the tint and the particles never snap.
 */
export const WEATHER = {
  cycle: 90,
  fade: 10,
  order: ['clear', 'rain', 'snow', 'clear', 'snow', 'rain'],
  tint: {
    clear: { color: '#ffbf7a', alpha: 0.015, sky: 0 },
    rain: { color: '#24365e', alpha: 0.14, sky: 0.34 },
    snow: { color: '#a8c8e8', alpha: 0.09, sky: 0.2 },
  },
  rain: { drops: 150, speed: 900, slant: 0.34 },
  snow: { flakes: 110, speed: 120, drift: 0.55 },
};

/** The cave fauna. Bats are airborne and drain energy; magmacrabs sit deep and lob fire. */
export const MOBS = {
  bats: 9,
  crabs: 3,
  batSpeed: 1.7,
  batDrain: 7,
  batKnockback: 3.4,
  crabCooldown: 3.4,
  fireSpeed: 5.2,
  fireLife: 1.5,
  fireDrain: 11,
  touchCooldown: 1.1,
};

/** Crafting is a small fixed recipe book; nothing here is randomised. */
export const CRAFT = {
  climbSpeed: 6.4,
  ladderGrip: 0.86,
  torchLight: 4.6,
  lanternLight: 6.4,
};

export const MINIMAP = { x: VIEW.width - 250, y: VIEW.height - 232, w: 226, h: 110, reveal: 9 };
