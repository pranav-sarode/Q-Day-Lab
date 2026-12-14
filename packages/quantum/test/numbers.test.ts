import { describe, expect, it } from 'vitest';
import {
  continuedFraction,
  convergents,
  factorsFromPeriod,
  gcd,
  modPow,
  multiplicativeOrder,
  periodFromMeasurement,
} from '../src/numbers';

describe('the classical side of Shor', () => {
  it('finds the period of every preset', () => {
    expect(multiplicativeOrder(7, 15)).toBe(4);
    expect(multiplicativeOrder(2, 15)).toBe(4);
    expect(multiplicativeOrder(2, 21)).toBe(6);
    expect(multiplicativeOrder(2, 35)).toBe(12);
    expect(multiplicativeOrder(2, 77)).toBe(30);
    expect(modPow(2, 15, 77)).toBe(43);
  });

  it('turns an even period into the factors', () => {
    expect(factorsFromPeriod(15, 7, 4)).toMatchObject({ ok: true, factors: [3, 5] });
    expect(factorsFromPeriod(21, 2, 6)).toMatchObject({ ok: true, factors: [3, 7] });
    expect(factorsFromPeriod(35, 2, 12)).toMatchObject({ ok: true, factors: [5, 7] });
    expect(factorsFromPeriod(77, 2, 30)).toMatchObject({ ok: true, factors: [7, 11] });
  });

  it('reports the two classic failures: an odd period, and a^(r/2) = -1', () => {
    expect(multiplicativeOrder(4, 21)).toBe(3);
    expect(factorsFromPeriod(21, 4, 3).ok).toBe(false);
    expect(multiplicativeOrder(14, 15)).toBe(2);
    expect(factorsFromPeriod(15, 14, 2)).toMatchObject({ ok: false, half: 14 });
  });

  it('expands continued fractions into convergents', () => {
    expect(continuedFraction(192, 256)).toEqual([0, 1, 3]);
    expect(convergents([0, 1, 3]).map((c) => `${c.s}/${c.q}`)).toEqual(['0/1', '1/1', '3/4']);
  });

  it('recovers r from good measurements and explains bad ones', () => {
    expect(periodFromMeasurement(64, 8, 15, 7)).toMatchObject({ ok: true, r: 4 });
    expect(periodFromMeasurement(192, 8, 15, 7)).toMatchObject({ ok: true, r: 4 });
    expect(periodFromMeasurement(128, 8, 15, 7)).toMatchObject({ ok: false, candidate: 2 });
    expect(periodFromMeasurement(128, 8, 15, 7, true)).toMatchObject({ ok: true, r: 4 });
    expect(periodFromMeasurement(0, 8, 15, 7).ok).toBe(false);
  });

  it('refuses an a that shares a factor with N', () => {
    expect(gcd(6, 15)).toBe(3);
    expect(() => multiplicativeOrder(6, 15)).toThrow();
  });
});