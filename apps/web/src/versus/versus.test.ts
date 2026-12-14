import { describe, expect, it } from 'vitest';
import { seededRandom } from '@qday/quantum';
import { EXTRA_EQUATIONS, SHOR_CASES, eliminate, lweInstance, readOnce, shorRun } from './math';

describe('Shor vs noise: the period side', () => {
  it.each(SHOR_CASES)('N = $N, a = $a: the QFT output sums to 1 and peaks at multiples of M/r', ({ N, a }) => {
    const run = shorRun(N, a);
    const total = run.probabilities.reduce((s, p) => s + p, 0);
    expect(total).toBeCloseTo(1, 9);
    const top = [...run.probabilities.keys()].sort((x, y) => run.probabilities[y]! - run.probabilities[x]!)[0]!;
    // The tallest peak lies within half a bin of some multiple of M/r.
    const k = Math.round((top * run.r) / run.M);
    expect(Math.abs(top - (k * run.M) / run.r)).toBeLessThanOrEqual(0.5);
  });

  it('a few measurements recover the period and the factors of 15, 21 and 35', () => {
    for (const { N, a } of SHOR_CASES) {
      const run = shorRun(N, a);
      const random = seededRandom(N);
      let factored: [number, number] | null = null;
      for (let i = 0; i < 12 && !factored; i++) {
        const reading = readOnce(run, random);
        if (reading.ok) {
          expect(reading.r % run.r === 0 || run.r % reading.r === 0).toBe(true);
          factored = reading.factors;
        }
      }
      expect(factored).not.toBeNull();
      expect(factored![0] * factored![1]).toBe(N);
    }
  });
});

describe('Shor vs noise: the noise side', () => {
  it.each([2, 4, 8, 16])('without noise, elimination finds the secret for n = %i and every check gives 0', (n) => {
    for (const seed of [1, 2, 3]) {
      const inst = lweInstance(n, 0, seed);
      const out = eliminate(inst);
      expect(out.guess).toEqual(inst.secret);
      expect(out.residuals).toEqual(new Array(EXTRA_EQUATIONS).fill(0));
    }
  });

  it.each([1, 2])('with noise of width %i, the same elimination is wrong and the checks fail', (eta) => {
    for (const n of [4, 8, 16]) {
      for (const seed of [1, 2, 3]) {
        const inst = lweInstance(n, eta, seed);
        if (inst.error.every((e) => e === 0)) continue;
        const out = eliminate(inst);
        expect(out.correct.every(Boolean)).toBe(false);
        expect(out.residuals.some((r) => Math.abs(r) > 2 * eta)).toBe(true);
      }
    }
  });

  it('noise changes only e: the same seed keeps the same matrix and secret', () => {
    const clean = lweInstance(8, 0, 7);
    const noisy = lweInstance(8, 2, 7);
    expect(noisy.A).toEqual(clean.A);
    expect(noisy.secret).toEqual(clean.secret);
  });
});