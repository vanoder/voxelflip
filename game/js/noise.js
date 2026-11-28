// Deterministic randomness. Everything the world generator touches -- terrain, caves, the ceiling
// island, ore -- comes from these functions and a seed, never from Math.random or the clock, so the
// same number always rebuilds the same island.
//
// Three layers: a small seeded stream for decisions in sequence, an integer hash for per-tile
// texture, and value/fBm/ridged noise for shapes that should look continuous.

/** Mulberry32. 32 bits of state, plenty for a single 200x96 world. */
export function mulberry32(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stable pseudo-random number in [0, 1) for an integer coordinate pair. */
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

/** FNV-1a over a short string, so a seed can be a word as well as a number. */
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

/** Bilinear-interpolated value noise in [0, 1]. */
export function valueNoise2(x, y, seed) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = smoothstep(x - x0);
  const fy = smoothstep(y - y0);
  const top = lerp(hash01(x0, y0, seed), hash01(x0 + 1, y0, seed), fx);
  const bottom = lerp(hash01(x0, y0 + 1, seed), hash01(x0 + 1, y0 + 1, seed), fx);
  return lerp(top, bottom, fy);
}

/** Layered value noise, normalised back into [0, 1]. */
export function fbm2(x, y, seed, octaves = 4, persistence = 0.5, lacunarity = 2) {
  let sum = 0;
  let weight = 0;
  let amplitude = 1;
  let px = x;
  let py = y;
  for (let i = 0; i < octaves; i += 1) {
    sum += valueNoise2(px, py, (seed + i * 1013) >>> 0) * amplitude;
    weight += amplitude;
    amplitude *= persistence;
    px *= lacunarity;
    py *= lacunarity;
  }
  return sum / weight;
}

/** A one-dimensional skyline: fBm sampled along a thin horizontal band. */
export function fbm1(x, seed, octaves = 4) {
  return fbm2(x, 17.31, seed, octaves);
}

/**
 * Ridged multifractal: fold value noise around its midpoint and square the result, which turns
 * smooth blobs into sharp crests. Mountains and torn cave ceilings both use it.
 */
export function ridged2(x, y, seed, octaves = 4) {
  let sum = 0;
  let weight = 0;
  let amplitude = 1;
  let px = x;
  let py = y;
  for (let i = 0; i < octaves; i += 1) {
    const folded = 1 - Math.abs(valueNoise2(px, py, (seed + i * 719) >>> 0) * 2 - 1);
    sum += folded * folded * amplitude;
    weight += amplitude;
    amplitude *= 0.55;
    px *= 2.03;
    py *= 2.03;
  }
  return sum / weight;
}

/** True with probability p, decided by the coordinate so it never flickers between frames. */
export function chance(x, y, seed, p) {
  return hash01(x, y, seed) < p;
}

/** A random element of an array, driven by a seeded stream. */
export function pick(random, values) {
  return values[Math.min(values.length - 1, Math.floor(random() * values.length))];
}
