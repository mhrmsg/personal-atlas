// Seeded, smooth terrain. The same elevation function places paths, trees and pins.
export function seededRandom(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let n = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    n = (n + Math.imul(n ^ (n >>> 7), 61 | n)) ^ n;
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}
const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const hash = (x: number, y: number) => {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
};
export function noise(x: number, y: number) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    fx = x - ix,
    fy = y - iy;
  const u = fx * fx * (3 - 2 * fx),
    v = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy),
    b = hash(ix + 1, iy),
    c = hash(ix, iy + 1),
    d = hash(ix + 1, iy + 1);
  return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
}
export function elevation(x: number, z: number) {
  const radius = Math.sqrt((x / 5.9) ** 2 + (z / 4.8) ** 2);
  const coast =
    radius + Math.sin(x * 1.3 + z * 0.4) * 0.045 + Math.cos(z * 1.5) * 0.045;
  const edge = 1 - smoothstep(0.64, 1, coast);
  const peakA = 1.95 * Math.exp(-((x + 0.8) ** 2 / 7 + (z + 1.1) ** 2 / 3.2));
  const peakB = 1.3 * Math.exp(-((x - 2.3) ** 2 / 3.5 + (z + 0.7) ** 2 / 4));
  const peakC = 0.95 * Math.exp(-((x + 2.9) ** 2 / 2.2 + (z - 1.4) ** 2 / 3));
  const ridges =
    noise(x * 0.9 + 8, z * 0.9) * 0.33 + noise(x * 2.3, z * 2.3) * 0.1;
  return edge * (0.14 + peakA + peakB + peakC + ridges) - 0.035;
}
