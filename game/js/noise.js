// Deterministic randomness for VOXELFLIP: a small seeded generator, integer hashing for per-tile
// texture variation, and layered value noise used by the terrain, the inverted island and the deep
// crystal caverns. Nothing here touches Math.random or the clock, so a seed always replays exactly.

/** Mulberry32: 32 bits of state, fast, and good enough for a whole world. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer hash in [0, 1) from a coordinate pair. Stable across runs and engines. */
export function hash01(x, y, seed) {
  let h = seed >>> 0;
  h = Math.imul(h ^ (x | 0), 0x27d4eb2d);
  h ^= h >>> 15;
  h = Math.imul(h ^ (y | 0), 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** A seed from any short string, so "voxelflip" and "VOXELFLIP" are repeatable worlds too. */
export function seedFromText(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export const clamp = (value, low, high) => (value < low ? low : value > high ? high : value);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (t) => t * t * (3 - 2 * t);

export function valueNoise2(x, y, seed) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = smoothstep(x - x0);
  const ty = smoothstep(y - y0);
  const a = hash01(x0, y0, seed);
  const b = hash01(x0 + 1, y0, seed);
  const c = hash01(x0, y0 + 1, seed);
  const d = hash01(x0 + 1, y0 + 1, seed);
  return lerp(lerp(a, b, tx), lerp(c, d, tx), ty);
}

/** Fractal value noise in [0, 1]. */
export function fbm2(x, y, seed, octaves = 4, persistence = 0.5, lacunarity = 2) {
  let sum = 0;
  let amplitude = 1;
  let total = 0;
  let fx = x;
  let fy = y;
  for (let i = 0; i < octaves; i += 1) {
    sum += valueNoise2(fx, fy, (seed + i * 1013) >>> 0) * amplitude;
    total += amplitude;
    amplitude *= persistence;
    fx *= lacunarity;
    fy *= lacunarity;
  }
  return sum / total;
}

/** One-dimensional layered noise in [0, 1], for a skyline. */
export function fbm1(x, seed, octaves = 4) {
  return fbm2(x, 17.31, seed, octaves);
}

/**
 * Ridged multifractal noise: folds value noise at its midpoint so the crests become sharp ridges.
 * Used for the two far mountain bands and for the crystal cavern's jagged ceiling.
 */
export function ridged2(x, y, seed, octaves = 4) {
  let sum = 0;
  let amplitude = 1;
  let total = 0;
  let fx = x;
  let fy = y;
  for (let i = 0; i < octaves; i += 1) {
    const n = 1 - Math.abs(valueNoise2(fx, fy, (seed + i * 719) >>> 0) * 2 - 1);
    sum += n * n * amplitude;
    total += amplitude;
    amplitude *= 0.55;
    fx *= 2.03;
    fy *= 2.03;
  }
  return sum / total;
}

/** A seeded pick from an array. */
export function pick(random, values) {
  return values[Math.floor(random() * values.length) % values.length];
}

/** True with probability p, using a coordinate hash so the answer never flickers. */
export function chance(x, y, seed, p) {
  return hash01(x, y, seed) < p;
}
