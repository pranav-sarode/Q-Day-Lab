/** Greatest common divisor (Euclid). */
export function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) [x, y] = [y, x % y];
  return x;
}

/** base^exp mod m by square-and-multiply (exact while m stays below 2^26). */
export function modPow(base: number, exp: number, m: number): number {
  let result = 1 % m;
  let b = base % m;
  let e = exp;
  while (e > 0) {
    if (e % 2 === 1) result = (result * b) % m;
    b = (b * b) % m;
    e = Math.floor(e / 2);
  }
  return result;
}

/** The period (order) of a mod N: the smallest r > 0 with a^r = 1 (mod N). Classical brute force, used as the reference answer. */
export function multiplicativeOrder(a: number, N: number): number {
  if (gcd(a, N) !== 1) throw new Error(`${a} and ${N} share a factor, so ${a} has no period mod ${N}`);
  let x = a % N;
  let r = 1;
  while (x !== 1) {
    x = (x * a) % N;
    r++;
  }
  return r;
}

/** Continued fraction terms of num / den. */
export function continuedFraction(num: number, den: number): number[] {
  const terms: number[] = [];
  let p = num;
  let q = den;
  while (q !== 0) {
    terms.push(Math.floor(p / q));
    [p, q] = [q, p % q];
  }
  return terms;
}

export type Convergent = { s: number; q: number };

/** The convergents s / q of a continued fraction. */
export function convergents(terms: number[]): Convergent[] {
  const out: Convergent[] = [];
  let [s2, s1] = [0, 1];
  let [q2, q1] = [1, 0];
  for (const a of terms) {
    const s = a * s1 + s2;
    const q = a * q1 + q2;
    out.push({ s, q });
    [s2, s1] = [s1, s];
    [q2, q1] = [q1, q];
  }
  return out;
}

export type PeriodResult =
  | { ok: true; r: number; candidate: number; convergents: Convergent[] }
  | { ok: false; reason: string; candidate?: number; convergents: Convergent[] };

/**
 * Classical post-processing (Nielsen & Chuang, section 5.3.1): expand y / 2^t as a continued fraction,
 * take the last convergent s / q with q < N, and accept q if a^q = 1 (mod N). With tryMultiples, also
 * try 2q, 3q and 4q, because s and r can share a factor, which leaves q a divisor of r.
 */
export function periodFromMeasurement(y: number, t: number, N: number, a: number, tryMultiples = false): PeriodResult {
  const cs = convergents(continuedFraction(y, 2 ** t));
  if (y === 0) return { ok: false, reason: 'Measured 0, which says nothing about r. Run again.', convergents: cs };
  const usable = cs.filter((c) => c.q < N);
  const candidate = usable[usable.length - 1].q;
  for (const m of tryMultiples ? [1, 2, 3, 4] : [1]) {
    if (modPow(a, m * candidate, N) === 1) return { ok: true, r: m * candidate, candidate, convergents: cs };
  }
  return {
    ok: false,
    reason: `${a}^${candidate} mod ${N} is not 1, so ${candidate} is not the period. Run again.`,
    candidate,
    convergents: cs,
  };
}

export type FactorResult =
  | { ok: true; factors: [number, number]; half: number }
  | { ok: false; reason: string; half?: number };

/** Shor's classical finish: if r is even and a^(r/2) is not -1 mod N, then gcd(a^(r/2) - 1, N) and gcd(a^(r/2) + 1, N) are factors. */
export function factorsFromPeriod(N: number, a: number, r: number): FactorResult {
  if (r % 2 !== 0) return { ok: false, reason: `The period r = ${r} is odd. Pick another a.` };
  const half = modPow(a, r / 2, N);
  if (half === N - 1) return { ok: false, reason: `${a}^${r / 2} = -1 (mod ${N}), which gives only trivial factors. Pick another a.`, half };
  const p = gcd(half - 1, N);
  const q = gcd(half + 1, N);
  if (p === 1 || q === 1 || p === N || q === N) return { ok: false, reason: 'Only trivial factors came out. Pick another a.', half };
  return { ok: true, factors: [Math.min(p, q), Math.max(p, q)], half };
}