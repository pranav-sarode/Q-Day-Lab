import { describe, expect, it } from 'vitest';
import { groverProbabilities, groverStages, groverSuccess, optimalSteps } from '../src/grover';

describe("Grover's search", () => {
  it('starts as a blind guess: every key has probability 1/N', () => {
    for (const n of [3, 4, 5]) {
      const p = groverProbabilities(n, 0, 0);
      for (const v of p) expect(v).toBeCloseTo(1 / 2 ** n, 15);
    }
  });

  it('matches the closed form sin^2((2k + 1) theta) for every key, step count and size', () => {
    for (const n of [1, 2, 3, 4, 5, 6]) {
      for (let key = 0; key < 2 ** n; key++) {
        for (let k = 0; k <= optimalSteps(n) + 3; k++) {
          const p = groverProbabilities(n, key, k);
          expect(Math.abs(p[key]! - groverSuccess(n, k))).toBeLessThan(1e-12);
          // Every other key shares what is left equally, and the total stays 1.
          const rest = (1 - p[key]!) / (2 ** n - 1);
          p.forEach((v, i) => i !== key && expect(Math.abs(v - rest)).toBeLessThan(1e-12));
          expect(Math.abs(p.reduce((s, v) => s + v, 0) - 1)).toBeLessThan(1e-12);
        }
      }
    }
  });

  it('peaks at about (pi / 4) sqrt(N) steps: 2 steps for 8 keys, 3 for 16, 4 for 32', () => {
    expect([3, 4, 5].map(optimalSteps)).toEqual([2, 3, 4]);
    expect(groverSuccess(3, 2)).toBeCloseTo(0.9453, 4);
    expect(groverSuccess(4, 3)).toBeCloseTo(0.9613, 4);
    expect(groverSuccess(5, 4)).toBeCloseTo(0.9992, 4);
    // One step past the peak it falls again: Grover has to stop at the right time.
    expect(groverSuccess(3, 3)).toBeLessThan(groverSuccess(3, 2));
  });

  it('records each half-step: the oracle flips one sign, the diffusion reflects about the mean', () => {
    const stages = groverStages(3, 5, 2);
    expect(stages.map((s) => `${s.phase}${s.step}`)).toEqual(['start0', 'oracle1', 'diffuse1', 'oracle2', 'diffuse2']);
    const [start, oracle, diffuse] = stages;
    oracle!.amplitudes.forEach((v, i) => expect(v).toBe(i === 5 ? -start!.amplitudes[i]! : start!.amplitudes[i]!));
    const mean = oracle!.amplitudes.reduce((s, v) => s + v, 0) / 8;
    diffuse!.amplitudes.forEach((v, i) => expect(v).toBeCloseTo(2 * mean - oracle!.amplitudes[i]!, 15));
  });

  it('rejects impossible inputs', () => {
    expect(() => groverStages(3, 8, 1)).toThrow(RangeError);
    expect(() => groverStages(0, 0, 1)).toThrow(RangeError);
    expect(() => groverStages(3, 1, -1)).toThrow(RangeError);
    expect(() => groverStages(3, 1.5, 1)).toThrow(RangeError);
  });
});