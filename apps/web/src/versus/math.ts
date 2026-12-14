import { centered, invertMatrixMod, makeLwe, matVecMod, type LweInstance } from '@qday/attack';
import { factorsFromPeriod, measure, periodFromMeasurement, runShor, type ShorRun } from '@qday/quantum';

/**
 * The two halves of the comparison, computed for real:
 *
 * - Shor: the exact chance of each counting-register result y after the inverse QFT, for a^x mod N (from
 *   @qday/quantum, the simulator behind Room 01). The peaks sit at multiples of M/r.
 * - LWE: a toy instance with ML-KEM's modulus q = 3329 and its noise shape (from @qday/attack, the code behind
 *   Room 03), solved by Gaussian elimination on the first n equations and checked on the rest. Without noise the
 *   guess is the secret and every check gives 0; with noise the guess is wrong and the checks look random.
 */

export const SHOR_CASES = [
  { N: 15, a: 7 },
  { N: 21, a: 2 },
  { N: 35, a: 2 },
] as const;

const shorCache = new Map<number, ShorRun>();
export function shorRun(N: number, a: number): ShorRun {
  let run = shorCache.get(N * 1000 + a);
  if (!run) {
    run = runShor(N, a);
    shorCache.set(N * 1000 + a, run);
  }
  return run;
}

export type Reading =
  | { y: number; ok: true; r: number; fraction: string; factors: [number, number] | null; note: string }
  | { y: number; ok: false; note: string };

/** One measurement of the counting register, then Shor's classical finish: continued fractions, then gcds. */
export function readOnce(run: ShorRun, random: () => number): Reading {
  const y = measure(run.probabilities, random);
  const period = periodFromMeasurement(y, run.t, run.N, run.a, true);
  if (!period.ok) return { y, ok: false, note: period.reason };
  const last = period.convergents.filter((c) => c.q < run.N).pop()!;
  const found = factorsFromPeriod(run.N, run.a, period.r);
  const close = `${y}/${run.M} \u2248 ${last.s}/${last.q}`;
  return {
    y,
    ok: true,
    r: period.r,
    fraction:
      period.r === last.q
        ? `${close}, so r = ${period.r}.`
        : `${close}. ${last.q} is not the period, but its multiple ${period.r} is: ${run.a}^${period.r} mod ${run.N} = 1, so r = ${period.r}.`,
    factors: found.ok ? found.factors : null,
    note: found.ok ? '' : found.reason,
  };
}

/** The noise settings, as ML-KEM's centred binomial width eta. */
export const NOISE = [
  { eta: 0, label: 'No noise', range: 'e = 0', words: 'zero' },
  { eta: 1, label: 'Noise \u00b11', range: 'e between \u22121 and 1', words: 'between \u22121 and 1' },
  { eta: 2, label: 'ML-KEM noise', range: 'e between \u22122 and 2', words: 'between \u22122 and 2' },
] as const;

export const EXTRA_EQUATIONS = 8;

export function lweInstance(n: number, eta: number, seed: number): LweInstance {
  // Same seed, same A and secret whatever the noise: makeLwe draws them before the errors.
  return makeLwe(n, seed, { m: n + EXTRA_EQUATIONS, eta });
}

export type Elimination = {
  /** What Gaussian elimination on the first n equations says the secret is. */
  guess: number[];
  /** Which coordinates of the guess are right. */
  correct: boolean[];
  /** The leftover equations checked against the guess: b - a.guess, centred mod q. All 0 means it fits. */
  residuals: number[];
  /** Multiplications and subtractions in the elimination, counted as it runs: about n^3. */
  operations: number;
};

export function eliminate(inst: LweInstance): Elimination {
  const { n, q, A, b, secret } = inst;
  const inverse = invertMatrixMod(A.slice(0, n), q);
  if (!inverse) throw new Error('makeLwe keeps the first n rows invertible');
  const guess = matVecMod(inverse, b.slice(0, n), q);
  const residuals = A.slice(n).map((row, i) => centered(b[n + i]! - row.reduce((s, x, j) => s + x * guess[j]!, 0), q));
  return {
    guess,
    correct: guess.map((g, i) => g === secret[i]),
    residuals,
    // Gauss-Jordan on an n x 2n block: n pivots, each touching n rows of 2n entries, plus the final n x n product.
    operations: 2 * n ** 3 + n * n,
  };
}

/** log2 of the attacks' costs, for the bar chart. Estimates are labelled as such where they are shown. */
export const COSTS = {
  rsaClassical: 112,
  mlkemClassical: 182,
  mlkemQuantum: 165,
  noiseOff768: Math.log2(2 * 768 ** 3 + 768 * 768),
} as const;