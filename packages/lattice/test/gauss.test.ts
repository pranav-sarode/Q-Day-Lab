import { describe, expect, it } from 'vitest';
import { type Basis2, type Vec2, det2, dot2, gaussReduce, norm2 } from '../src/gauss';

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomBasis(r: () => number, bound: number): Basis2 {
  for (;;) {
    const v = () => Math.floor(r() * (2 * bound + 1)) - bound;
    const b: Basis2 = [
      [v(), v()],
      [v(), v()],
    ];
    if (det2(b) !== 0) return b;
  }
}

/** The shortest nonzero vector, by trying every m * b1 + n * b2 with |m|, |n| <= range. */
function bruteShortest(b: Basis2, range: number): number {
  let best = Infinity;
  for (let m = -range; m <= range; m++) {
    for (let n = -range; n <= range; n++) {
      if (m === 0 && n === 0) continue;
      const v: Vec2 = [m * b[0][0] + n * b[1][0], m * b[0][1] + n * b[1][1]];
      best = Math.min(best, norm2(v));
    }
  }
  return best;
}

describe('Lagrange-Gauss reduction', () => {
  it('reduces (4, 18), (7, 29) to (1, -3), (-3, -1) in three subtractions', () => {
    const { basis, steps } = gaussReduce([
      [4, 18],
      [7, 29],
    ]);
    expect(basis).toEqual([
      [1, -3],
      [-3, -1],
    ]);
    expect(steps.map((s) => s.kind)).toEqual(['project', 'reduce', 'swap', 'project', 'reduce', 'swap', 'project', 'reduce', 'done']);
    expect(steps.filter((s) => s.kind === 'reduce').map((s) => (s.kind === 'reduce' ? s.mu : 0))).toEqual([2, -3, 2]);
    expect(Math.abs(det2(basis))).toBe(10);
  });

  it('reduces (17, 34), (4, 9) to (1, -2), (7, 3), keeping the determinant 17', () => {
    const { basis } = gaussReduce([
      [17, 34],
      [4, 9],
    ]);
    expect(basis).toEqual([
      [1, -2],
      [7, 3],
    ]);
    expect(det2(basis)).toBe(17);
  });

  it('meets the textbook conditions and keeps |det| on 200 random bases', () => {
    const r = rng(5);
    for (let t = 0; t < 200; t++) {
      const input = randomBasis(r, 30);
      const [b1, b2] = gaussReduce(input).basis;
      expect(norm2(b1)).toBeLessThanOrEqual(norm2(b2));
      expect(2 * Math.abs(dot2(b1, b2))).toBeLessThanOrEqual(norm2(b1));
      expect(Math.abs(det2([b1, b2]))).toBe(Math.abs(det2(input)));
    }
  });

  it('finds a truly shortest vector (checked by brute force on 50 random lattices)', () => {
    const r = rng(6);
    for (let t = 0; t < 50; t++) {
      const input = randomBasis(r, 20);
      expect(norm2(gaussReduce(input).basis[0])).toBe(bruteShortest(input, 40));
    }
  });

  it('stops at once on a basis that is already reduced', () => {
    const { basis, steps } = gaussReduce([
      [1, 0],
      [0, 1],
    ]);
    expect(steps.map((s) => s.kind)).toEqual(['project', 'done']);
    expect(basis).toEqual([
      [1, 0],
      [0, 1],
    ]);
  });
});