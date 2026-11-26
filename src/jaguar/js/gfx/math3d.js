// Tiny 4x4 row-major matrix + vector helpers. Row-major: m[r*4+c].
// Transform point p: x' = m0*x + m1*y + m2*z + m3, etc.

export function mat() {
  const m = new Float32Array(16);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
}

export function mul(a, b, out = new Float32Array(16)) {
  const r = out === a || out === b ? new Float32Array(16) : out;
  for (let i = 0; i < 4; i += 1) {
    const a0 = a[i * 4], a1 = a[i * 4 + 1], a2 = a[i * 4 + 2], a3 = a[i * 4 + 3];
    r[i * 4] = a0 * b[0] + a1 * b[4] + a2 * b[8] + a3 * b[12];
    r[i * 4 + 1] = a0 * b[1] + a1 * b[5] + a2 * b[9] + a3 * b[13];
    r[i * 4 + 2] = a0 * b[2] + a1 * b[6] + a2 * b[10] + a3 * b[14];
    r[i * 4 + 3] = a0 * b[3] + a1 * b[7] + a2 * b[11] + a3 * b[15];
  }
  if (r !== out) out.set(r);
  return out;
}

export function translation(x, y, z) {
  const m = mat();
  m[3] = x; m[7] = y; m[11] = z;
  return m;
}

export function scaling(x, y = x, z = x) {
  const m = mat();
  m[0] = x; m[5] = y; m[10] = z;
  return m;
}

export function rotX(a) {
  const m = mat(), c = Math.cos(a), s = Math.sin(a);
  m[5] = c; m[6] = -s; m[9] = s; m[10] = c;
  return m;
}

export function rotY(a) {
  const m = mat(), c = Math.cos(a), s = Math.sin(a);
  m[0] = c; m[2] = s; m[8] = -s; m[10] = c;
  return m;
}

export function rotZ(a) {
  const m = mat(), c = Math.cos(a), s = Math.sin(a);
  m[0] = c; m[1] = -s; m[4] = s; m[5] = c;
  return m;
}

// Compose left-to-right as written: chain(T, R, S) => T*R*S (S applied first to points).
export function chain(...ms) {
  let r = ms[0].slice();
  for (let i = 1; i < ms.length; i += 1) r = mul(r, ms[i]);
  return r;
}

// Common: translate, then yaw, then scale.
export function trs(x, y, z, yaw = 0, sx = 1, sy = sx, sz = sx) {
  return chain(translation(x, y, z), rotY(yaw), scaling(sx, sy, sz));
}

export function transformPoint(m, x, y, z) {
  return [
    m[0] * x + m[1] * y + m[2] * z + m[3],
    m[4] * x + m[5] * y + m[6] * z + m[7],
    m[8] * x + m[9] * y + m[10] * z + m[11],
  ];
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => t * t * (3 - 2 * t);
export const sat = (t) => clamp(t, 0, 1);
export function ramp(t, a, b) {
  return sat((t - a) / (b - a));
}

export function norm3(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

// Seeded PRNG (mulberry32). Everything "random" that matters goes through this
// so test runs can be reproduced with ?seed=.
export function makeRng(seed) {
  let a = seed >>> 0;
  const rng = () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  rng.range = (lo, hi) => lo + (hi - lo) * rng();
  rng.int = (lo, hi) => Math.floor(lo + (hi - lo + 1) * rng());
  rng.pick = (arr) => arr[Math.floor(rng() * arr.length)];
  rng.chance = (p) => rng() < p;
  return rng;
}

// Cheap deterministic hash noise for per-frame jitter that shouldn't consume the rng.
export function hash1(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}
