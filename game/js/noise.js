// Seeded value noise and fBm for VoxelFlip world generation.
export function createNoise(seed) {
  const perm = new Uint8Array(512);
  let s = seed | 0;
  function rnd() { s = (s * 1664525 + 1013904223) | 0; return (s >>> 0) / 4294967296; }
  for (let i = 0; i < 256; i += 1) perm[i] = i;
  for (let i = 255; i > 0; i -= 1) {
    const j = Math.floor(rnd() * (i + 1));
    const t = perm[i]; perm[i] = perm[j]; perm[j] = t;
  }
  for (let i = 0; i < 256; i += 1) perm[i + 256] = perm[i];

  function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function grad(hash, x, y) {
    const h = hash & 3;
    const u = h < 2 ? x : y;
    const v = h < 2 ? y : x;
    return ((h & 1) ? -u : u) + ((h & 2) ? -2 * v : 2 * v);
  }

  function noise2(x, y) {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    x -= Math.floor(x); y -= Math.floor(y);
    const u = fade(x), v = fade(y);
    const a = perm[X] + Y, b = perm[X + 1] + Y;
    return lerp(
      lerp(grad(perm[a], x, y), grad(perm[b], x - 1, y), u),
      lerp(grad(perm[a + 1], x, y - 1), grad(perm[b + 1], x - 1, y - 1), u),
      v
    );
  }

  function fbm(x, y, octaves = 4, lac = 2, gain = 0.5) {
    let v = 0, amp = 1, freq = 1, max = 0;
    for (let i = 0; i < octaves; i += 1) {
      v += noise2(x * freq, y * freq) * amp;
      max += amp;
      amp *= gain; freq *= lac;
    }
    return v / max;
  }

  function noise1(x) { return noise2(x, 0); }

  return { noise2, fbm, noise1 };
}
