import { describe, expect, it } from 'vitest';
import { type Basis2, gaussReduce, norm2 } from '../src/gauss';
import { isLllReduced, lll } from '../src/lll';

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

const randInt = (r: () => number, bound: number) => Math.floor(r() * (2 * bound + 1)) - bound;
const sq = (v: readonly number[]) => v.reduce((s, x) => s + x * x, 0);

/** Exact determinant with BigInt (Bareiss elimination), independent of the code under test. */
function detExact(rows: readonly (readonly number[])[]): bigint {
  const a = rows.map((row) => row.map((x) => BigInt(x)));
  const n = a.length;
  const zero = BigInt(0);
  let sign = BigInt(1);
  let prev = BigInt(1);
  for (let k = 0; k < n - 1; k++) {
    if (a[k]![k] === zero) {
      const p = a.findIndex((row, i) => i > k && row[k] !== zero);
      if (p < 0) return zero;
      [a[k], a[p]] = [a[p]!, a[k]!];
      sign = -sign;
    }
    for (let i = k + 1; i < n; i++) {
      for (let j = k + 1; j < n; j++) a[i]![j] = (a[i]![j]! * a[k]![k]! - a[i]![k]! * a[k]![j]!) / prev;
    }
    prev = a[k]![k]!;
  }
  return sign * a[n - 1]![n - 1]!;
}

const absBig = (x: bigint) => (x < BigInt(0) ? -x : x);

/** A basis of Z^n in disguise: the identity matrix after 4n random row operations row_i += c * row_j. */
function disguisedZn(n: number, r: () => number): number[][] {
  const rows: number[][] = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
  for (let t = 0; t < 4 * n; t++) {
    const i = Math.floor(r() * n);
    const j = (i + 1 + Math.floor(r() * (n - 1))) % n;
    const c = Math.floor(r() * 7) - 3 || 1;
    const ri = rows[i]!;
    const rj = rows[j]!;
    for (let x = 0; x < n; x++) ri[x] = ri[x]! + c * rj[x]!;
  }
  return rows;
}

describe('LLL reduction', () => {
  it('reduces the classic 3D example to (0, 1, 0), (1, 0, 1), (-1, 0, 2)', () => {
    const input = [
      [1, 1, 1],
      [-1, 0, 2],
      [3, 5, 6],
    ];
    for (const delta of [0.75, 0.99]) {
      const result = lll(input, { delta });
      expect(result.basis).toEqual([
        [0, 1, 0],
        [1, 0, 1],
        [-1, 0, 2],
      ]);
      expect(result.swaps).toBe(2);
      expect(result.complete).toBe(true);
    }
  });

  it('matches an exact rational-arithmetic LLL, row for row, on a 6x6 basis', () => {
    const result = lll([
      [10, -16, 34, 17, 35, -6],
      [-32, -2, -49, -3, 11, -15],
      [32, 8, 38, 26, -21, 21],
      [-50, 34, 29, -32, 6, -3],
      [-30, -7, -24, -43, 23, -25],
      [-41, 15, 37, -7, 37, 1],
    ]);
    expect(result.basis).toEqual([
      [2, 7, 3, 6, -8, 2],
      [1, -2, -12, -9, -2, 6],
      [-6, 15, 4, -8, 6, -7],
      [-8, 14, -10, 9, 4, -3],
      [11, 7, 8, -6, 19, 9],
      [-23, -5, 11, 3, 5, 31],
    ]);
    expect(result.swaps).toBe(14);
  });

  it('returns LLL-reduced integer bases with the same |det| (60 random bases, dimension 2 to 8)', () => {
    const r = rng(7);
    for (let t = 0; t < 60; t++) {
      const n = 2 + (t % 7);
      let input: number[][];
      do {
        input = Array.from({ length: n }, () => Array.from({ length: n }, () => randInt(r, 40)));
      } while (detExact(input) === BigInt(0));
      const { basis } = lll(input);
      expect(basis.flat().every(Number.isSafeInteger)).toBe(true);
      expect(isLllReduced(basis)).toBe(true);
      expect(absBig(detExact(basis))).toBe(absBig(detExact(input)));
    }
  });

  it('strips the disguise off Z^n: every reduced vector has length 1 (dimension 2 to 12)', () => {
    const r = rng(8);
    for (let n = 2; n <= 12; n++) {
      for (let t = 0; t < 3; t++) {
        const input = disguisedZn(n, r);
        expect(absBig(detExact(input))).toBe(BigInt(1));
        expect(lll(input).basis.map(sq)).toEqual(Array.from({ length: n }, () => 1));
      }
    }
  });

  it('agrees with Lagrange-Gauss on the shortest vector of 200 random 2D lattices', () => {
    const r = rng(9);
    for (let t = 0; t < 200; t++) {
      let input: Basis2;
      do {
        input = [
          [randInt(r, 30), randInt(r, 30)],
          [randInt(r, 30), randInt(r, 30)],
        ];
      } while (input[0][0] * input[1][1] === input[0][1] * input[1][0]);
      const out = lll(input).basis;
      expect(Math.min(sq(out[0]!), sq(out[1]!))).toBe(norm2(gaussReduce(input).basis[0]));
    }
  });

  it('reports progress and can stop early without breaking the lattice', () => {
    const input = disguisedZn(10, rng(10));
    const seen: number[] = [];
    const full = lll(input, { progressEvery: 1, onProgress: (p) => seen.push(p.swaps) });
    expect(full.swaps).toBeGreaterThan(3);
    expect(seen).toEqual(Array.from({ length: full.swaps }, (_, i) => i + 1));
    const cut = lll(input, { maxSwaps: 3 });
    expect(cut.complete).toBe(false);
    expect(cut.swaps).toBe(3);
    expect(absBig(detExact(cut.basis))).toBe(BigInt(1));
  });

  it('rejects dependent vectors, non-integers and a bad delta', () => {
    expect(() => lll([[1, 2], [2, 4]])).toThrow('linearly independent');
    expect(() => lll([[1, 0.5], [0, 1]])).toThrow('integer');
    expect(() => lll([[1, 0], [0, 1]], { delta: 0.2 })).toThrow('delta');
  });
});