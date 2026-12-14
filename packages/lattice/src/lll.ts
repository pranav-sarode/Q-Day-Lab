/**
 * LLL lattice reduction (Lenstra, Lenstra and Lovasz, 1982) in its textbook floating-point form: the basis
 * stays exact integers, while the Gram-Schmidt data (mu and the squared lengths B) are doubles updated in
 * place after every step (Cohen, A Course in Computational Algebraic Number Theory, Algorithm 2.6.3).
 * Rows are basis vectors.
 */

/** Doubles hold every integer up to 2^53 exactly; past that the integer basis would silently go wrong. */
const SAFE = Number.MAX_SAFE_INTEGER;

/**
 * Float noise must not decide exact ties. Exact arithmetic leaves |mu| = 1/2 alone, rounds a half-integer mu up
 * and does not swap when the Lovasz test is an equality, so all three checks allow this slack.
 */
const TIE = 1e-9;

export interface GramSchmidt {
  /** mu[i][j] = <b_i, b*_j> / B_j for j < i; entries with j >= i are 0. */
  mu: Float64Array[];
  /** B_i = |b*_i|^2, the squared lengths of the Gram-Schmidt vectors. */
  norms: Float64Array;
}

function dot(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i]! * b[i]!;
  return s;
}

/**
 * Gram-Schmidt data of a basis by modified Gram-Schmidt: project each vector off the earlier b*_j one at a time,
 * mu[i][j] = <v, b*_j> / B_j, then B_i = |v|^2. This stays accurate on q-ary lattices, where the B_i span
 * eight or more orders of magnitude; the shortcut through the Gram matrix <b_i, b_j> does not.
 */
export function gramSchmidt(basis: readonly ArrayLike<number>[]): GramSchmidt {
  const d = basis.length;
  const mu = Array.from({ length: d }, () => new Float64Array(d));
  const norms = new Float64Array(d);
  const star: Float64Array[] = [];
  for (let i = 0; i < d; i++) {
    const v = Float64Array.from(basis[i]!);
    const length = dot(v, v);
    const mui = mu[i]!;
    for (let j = 0; j < i; j++) {
      const sj = star[j]!;
      const m = dot(v, sj) / norms[j]!;
      mui[j] = m;
      for (let x = 0; x < v.length; x++) v[x] = v[x]! - m * sj[x]!;
    }
    const s = dot(v, v);
    if (!(s > 1e-20 * length)) throw new RangeError('The basis vectors must be linearly independent');
    norms[i] = s;
    star.push(v);
  }
  return { mu, norms };
}

/** True when the basis is size-reduced (every |mu| <= 1/2) and meets the Lovasz condition for delta, up to eps. */
export function isLllReduced(basis: readonly ArrayLike<number>[], delta = 0.99, eps = 1e-6): boolean {
  const { mu, norms } = gramSchmidt(basis);
  for (let i = 1; i < basis.length; i++) {
    const mui = mu[i]!;
    for (let j = 0; j < i; j++) if (Math.abs(mui[j]!) > 0.5 + eps) return false;
    const m = mui[i - 1]!;
    if (norms[i]! < (delta - m * m) * norms[i - 1]! * (1 - eps)) return false;
  }
  return true;
}

export interface LllOptions {
  /** Lovasz parameter in (1/4, 1]: closer to 1 gives a better basis and costs more swaps. Default 0.99. */
  delta?: number;
  /** Called every `progressEvery` swaps (default 1000) with live counters, for a progress bar or worker message. */
  onProgress?: (progress: LllProgress) => void;
  progressEvery?: number;
  /** Stop after this many swaps and mark the result incomplete. Default: no limit. */
  maxSwaps?: number;
}

export interface LllProgress {
  swaps: number;
  reductions: number;
  /** The row being worked on (1 <= k < dimension). */
  k: number;
  /** Live squared Gram-Schmidt lengths: read them, do not change them, and copy them to keep them. */
  norms: Float64Array;
}

export interface LllResult {
  /** The reduced basis, as integer rows. */
  basis: number[][];
  /** Squared Gram-Schmidt lengths of the returned basis (the profile the Attack Lab plots). */
  norms: number[];
  /** Times rows k-1 and k were exchanged because the Lovasz condition failed. */
  swaps: number;
  /** Row operations b_k -= r * b_j made by size reduction. */
  reductions: number;
  /** False when maxSwaps stopped the run before the basis was fully reduced. */
  complete: boolean;
}

export function lll(input: readonly (readonly number[])[], options: LllOptions = {}): LllResult {
  const delta = options.delta ?? 0.99;
  if (!(delta > 0.25 && delta <= 1)) throw new RangeError('delta must be in (1/4, 1]');
  const every = options.progressEvery ?? 1000;
  const maxSwaps = options.maxSwaps ?? Infinity;
  const d = input.length;
  const n = d > 0 ? input[0]!.length : 0;
  const b = input.map((row) => {
    if (row.length !== n) throw new RangeError('All basis vectors must have the same length');
    if (!row.every(Number.isSafeInteger)) throw new RangeError('LLL needs integer entries');
    return Float64Array.from(row);
  });
  const { mu, norms } = gramSchmidt(b);
  let swaps = 0;
  let reductions = 0;
  const finish = (complete: boolean): LllResult => ({
    basis: b.map((row) => Array.from(row)),
    norms: Array.from(norms),
    swaps,
    reductions,
    complete,
  });

  let k = 1;
  while (k < d) {
    // Size reduction: make |mu[k][j]| <= 1/2 for every j < k by subtracting whole multiples of earlier rows.
    const bk = b[k]!;
    const muk = mu[k]!;
    for (let j = k - 1; j >= 0; j--) {
      if (Math.abs(muk[j]!) <= 0.5 + TIE) continue;
      const r = Math.floor(muk[j]! + 0.5 + TIE);
      const bj = b[j]!;
      for (let i = 0; i < n; i++) {
        const p = r * bj[i]!;
        const v = bk[i]! - p;
        if (!(Math.abs(p) <= SAFE && Math.abs(v) <= SAFE)) throw new RangeError('LLL entries outgrew exact doubles');
        bk[i] = v;
      }
      const muj = mu[j]!;
      for (let i = 0; i < j; i++) muk[i] = muk[i]! - r * muj[i]!;
      muk[j] = muk[j]! - r;
      reductions++;
    }

    // Lovasz condition: is b*_k long enough next to b*_(k-1)? Then move on.
    const m = muk[k - 1]!;
    const prev = norms[k - 1]!;
    if (norms[k]! >= (delta - m * m) * prev * (1 - TIE)) {
      k++;
      continue;
    }

    // Otherwise swap rows k-1 and k and update the Gram-Schmidt data in place (Cohen 2.6.3, step SWAP).
    const bNew = norms[k]! + m * m * prev;
    const mNew = (m * prev) / bNew;
    norms[k] = (prev * norms[k]!) / bNew;
    norms[k - 1] = bNew;
    b[k] = b[k - 1]!;
    b[k - 1] = bk;
    const mup = mu[k - 1]!;
    for (let j = 0; j < k - 1; j++) {
      const t = mup[j]!;
      mup[j] = muk[j]!;
      muk[j] = t;
    }
    muk[k - 1] = mNew;
    for (let i = k + 1; i < d; i++) {
      const mui = mu[i]!;
      const t = mui[k]!;
      mui[k] = mui[k - 1]! - m * t;
      mui[k - 1] = t + mNew * mui[k]!;
    }
    swaps++;
    if (options.onProgress && swaps % every === 0) options.onProgress({ swaps, reductions, k, norms });
    if (swaps >= maxSwaps) return finish(false);
    k = Math.max(k - 1, 1);
  }
  return finish(true);
}