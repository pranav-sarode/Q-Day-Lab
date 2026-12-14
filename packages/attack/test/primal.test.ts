import { describe, expect, it } from 'vitest';
import { makeLwe, seededRandom } from '../src/lwe';
import { buildEmbedding, primalAttack, sweep } from '../src/primal';

describe('primal attack: Kannan embedding + LLL', () => {
  it('really plants (e, 1) in the lattice', () => {
    // (e, 1) = (b, 1) - (x, 0) with x = b - e. (x, 0) is a lattice vector when
    // x = sum of x_i * (row i) + sum of z_j * (q row j) for whole numbers z_j.
    const inst = makeLwe(10, 7);
    const { n, m, q } = inst;
    const { basis } = buildEmbedding(inst);
    expect(basis).toHaveLength(m + 1);
    const x = inst.b.map((v, i) => v - inst.error[i]!);
    for (let j = 0; j < m - n; j++) {
      let s = 0;
      for (let i = 0; i < n; i++) s += x[i]! * basis[i]![n + j]!;
      expect(Number.isInteger((x[n + j]! - s) / q)).toBe(true);
    }
  });

  it('recovers the exact secret and noise for n = 8, 16, 24 and 40 (lattices up to dimension 81)', () => {
    for (const n of [8, 16, 24, 40]) {
      for (let t = 0; t < 3; t++) {
        const inst = makeLwe(n, 100 * n + t);
        const result = primalAttack(inst);
        expect(result.dimension).toBe(2 * n + 1);
        expect(result.success).toBe(true);
        expect(result.secret).toEqual(inst.secret);
        expect(result.error).toEqual(inst.error);
        expect(result.row).toBe(0);
      }
    }
  });

  it('finds nothing when b is pure noise, so there is no secret to recover', () => {
    const r = seededRandom(5);
    const inst = makeLwe(16, 3);
    const result = primalAttack({ ...inst, b: inst.b.map(() => Math.floor(r() * inst.q)) });
    expect(result.success).toBe(false);
    expect(result.secret).toBeNull();
    expect(result.row).toBe(-1);
  });

  it('flattens the Gram-Schmidt profile, with the needle as a deep dip at the front', () => {
    const inst = makeLwe(24, 1);
    let calls = 0;
    const result = primalAttack(inst, {
      progressEvery: 1000,
      onProgress: (p) => {
        calls++;
        expect(p.norms).toHaveLength(49);
      },
    });
    expect(calls).toBe(Math.floor(result.swaps / 1000));
    const before = result.profileBefore;
    const after = result.profileAfter;
    expect(Math.max(...after)).toBeLessThan(Math.max(...before));
    expect(Math.min(...after)).toBeGreaterThan(Math.min(...before));
    expect(after[0]! * 16).toBeLessThan(after[1]!);
  });

  it('sweeps n and counts exact recoveries against the hidden answer', () => {
    const seen: number[] = [];
    const points = sweep([8, 12], 2, (p) => seen.push(p.n));
    expect(seen).toEqual([8, 12]);
    expect(points.map((p) => [p.dimension, p.trials, p.recovered])).toEqual([
      [17, 2, 2],
      [25, 2, 2],
    ]);
  });
});