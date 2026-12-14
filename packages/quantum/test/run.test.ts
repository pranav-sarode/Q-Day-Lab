import { describe, expect, it } from 'vitest';
import { periodFromMeasurement } from '../src/numbers';
import { measure, seededRandom, shorFactor, smallestPeriod, successOdds } from '../src/run';
import { runShor } from '../src/shor';

describe('measuring and finishing Shor', () => {
  it('gives the exact odds that one run finds r (last-convergent rule)', () => {
    expect(successOdds(runShor(15, 7))).toBeCloseTo(0.5, 6);
    expect(successOdds(runShor(15, 7), true)).toBeCloseTo(0.75, 6);
    expect(successOdds(runShor(21, 2))).toBeCloseTo(0.3266, 4);
    expect(successOdds(runShor(21, 2), true)).toBeCloseTo(0.82344, 4);
    expect(successOdds(runShor(35, 2))).toBeCloseTo(0.3275, 4);
    expect(successOdds(runShor(35, 2), true)).toBeCloseTo(0.82554, 4);
  });

  it('samples measurements at the right frequencies', () => {
    const run = runShor(21, 2);
    const random = seededRandom(2026);
    const trials = 4000;
    let wins = 0;
    for (let i = 0; i < trials; i++) {
      const y = measure(run.probabilities, random);
      const p = periodFromMeasurement(y, run.t, 21, 2);
      if (p.ok && p.r === 6) wins++;
    }
    expect(Math.abs(wins / trials - 0.3266)).toBeLessThan(0.03);
  });

  it('shrinks a multiple of the period to the period', () => {
    expect(smallestPeriod(2, 21, 12)).toBe(6);
    expect(smallestPeriod(7, 15, 4)).toBe(4);
  });

  it('factors 15 and 21 end to end', () => {
    expect(shorFactor(15, 7, seededRandom(1))).toMatchObject({ ok: true, factors: [3, 5], r: 4 });
    expect(shorFactor(21, 2, seededRandom(2))).toMatchObject({ ok: true, factors: [3, 7], r: 6 });
  });

  it('stops with a reason when the period cannot give factors', () => {
    const odd = shorFactor(21, 4, seededRandom(3), 40);
    expect(odd.ok).toBe(false);
    if (!odd.ok) expect(odd.reason).toContain('odd');
    const minusOne = shorFactor(15, 14, seededRandom(4), 40);
    expect(minusOne.ok).toBe(false);
    if (!minusOne.ok) expect(minusOne.reason).toContain('-1');
  });
});