import { factorsFromPeriod, modPow, periodFromMeasurement, type PeriodResult } from './numbers';
import { runShor, type ShorRun } from './shor';

/** mulberry32: a small seeded PRNG, so a run of Shor's algorithm can be replayed exactly from its seed. */
export function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Measure the counting register: pick y with probability P[y] (inverse-CDF sampling). */
export function measure(P: Float64Array, random: () => number): number {
  const u = random();
  let acc = 0;
  for (let y = 0; y < P.length; y++) {
    acc += P[y];
    if (u < acc) return y;
  }
  for (let y = P.length - 1; y >= 0; y--) if (P[y] > 0) return y;
  return 0;
}

/** The exact chance that one measurement, run through periodFromMeasurement, recovers exactly r. */
export function successOdds(run: ShorRun, tryMultiples = false): number {
  let total = 0;
  for (let y = 0; y < run.M; y++) {
    if (run.probabilities[y] < 1e-15) continue;
    const p = periodFromMeasurement(y, run.t, run.N, run.a, tryMultiples);
    if (p.ok && p.r === run.r) total += run.probabilities[y];
  }
  return total;
}

/** Given any multiple m of the period (a^m = 1 mod N), find the period itself by checking the divisors of m. */
export function smallestPeriod(a: number, N: number, m: number): number {
  for (let d = 1; d <= m; d++) if (m % d === 0 && modPow(a, d, N) === 1) return d;
  return m;
}

export type Attempt = { y: number; period: PeriodResult; r?: number };

export type FactorRun =
  | { ok: true; factors: [number, number]; r: number; attempts: Attempt[] }
  | { ok: false; reason: string; attempts: Attempt[] };

/**
 * Shor's algorithm end to end. The circuit is simulated once, because every run of it has the same output
 * distribution. Then: measure, post-process, retry until a period comes out. A period that cannot give
 * factors (odd, or a^(r/2) = -1) ends the search: the fix is a different a.
 */
export function shorFactor(N: number, a: number, random: () => number, maxAttempts = 10): FactorRun {
  const run = runShor(N, a);
  const attempts: Attempt[] = [];
  for (let i = 0; i < maxAttempts; i++) {
    const y = measure(run.probabilities, random);
    const period = periodFromMeasurement(y, run.t, N, a, true);
    if (!period.ok) {
      attempts.push({ y, period });
      continue;
    }
    const r = smallestPeriod(a, N, period.r);
    attempts.push({ y, period, r });
    const f = factorsFromPeriod(N, a, r);
    if (f.ok) return { ok: true, factors: f.factors, r, attempts };
    return { ok: false, reason: f.reason, attempts };
  }
  return { ok: false, reason: `No usable period after ${maxAttempts} runs. Run again.`, attempts };
}