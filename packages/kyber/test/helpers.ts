import { N, Q } from '../src/params';

/** mulberry32: a tiny seeded PRNG, so "random" tests use the same inputs on every run. */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 256 coefficients drawn uniformly from [0, bound). */
export const randomPoly = (r: () => number, bound: number = Q) =>
  Uint16Array.from({ length: N }, () => Math.floor(r() * bound));

/** The polynomial X^k. */
export function monomial(k: number) {
  const p = new Uint16Array(N);
  p[k] = 1;
  return p;
}