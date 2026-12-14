import { gramSchmidt, lll, type LllOptions } from '@qday/lattice';
import { type LweInstance, makeLwe } from './lwe';
import { centered, invertMatrixMod, matVecMod, mod } from './modq';

export interface Embedding {
  /** Rows of the (m + 1)-dimensional basis: n rows (e_i, column i of C, 0), m - n rows (0, q e_j, 0), then (b, 1). */
  basis: number[][];
  /** A1^-1 mod q, the inverse of A's first n rows: it turns the first n samples, minus their noise, back into s. */
  a1Inverse: number[][];
}

/**
 * Kannan's embedding for the primal attack. Every A s mod q has the form (t, C t) with t = A1 s and C = A2 A1^-1,
 * so the first two blocks of rows span exactly the vectors A s + q z. Appending (b, 1) puts the noise in reach:
 * (b, 1) - (A s + q z, 0) = (e, 1), a vector of length about sqrt(m + 1), roughly ten times shorter than the
 * Gaussian heuristic predicts for a lattice of this volume. LLL's job is to find that needle.
 */
export function buildEmbedding(inst: LweInstance): Embedding {
  const { n, m, q, A, b } = inst;
  const a1Inverse = invertMatrixMod(A.slice(0, n), q);
  if (!a1Inverse) throw new RangeError('The first n samples must be independent mod q');
  const C = A.slice(n).map((row) =>
    Array.from({ length: n }, (_, j) => mod(row.reduce((s, x, l) => s + x * a1Inverse[l]![j]!, 0), q)),
  );
  const d = m + 1;
  const basis = Array.from({ length: d }, () => new Array<number>(d).fill(0));
  for (let i = 0; i < n; i++) {
    basis[i]![i] = 1;
    for (let j = 0; j < m - n; j++) basis[i]![n + j] = C[j]![i]!;
  }
  for (let j = 0; j < m - n; j++) basis[n + j]![n + j] = q;
  for (let i = 0; i < m; i++) basis[m]![i] = b[i]!;
  basis[m]![m] = 1;
  return { basis, a1Inverse };
}

export interface AttackResult {
  n: number;
  m: number;
  /** Dimension of the lattice LLL had to reduce: m + 1. */
  dimension: number;
  /** True when the attacker found a secret that leaves every sample within the noise bound. */
  success: boolean;
  /** The recovered secret and noise, or null when the attack failed. */
  secret: number[] | null;
  error: number[] | null;
  /** The reduced basis row that held (e, +-1); 0 means it was the shortest. -1 when no row did. */
  row: number;
  swaps: number;
  reductions: number;
  milliseconds: number;
  /** Squared Gram-Schmidt lengths before and after LLL, for the profile chart. */
  profileBefore: number[];
  profileAfter: number[];
}

/**
 * The primal attack on toy LWE: build the embedding, run LLL, then look for a reduced row (x, +-1) whose x is
 * small enough to be noise. Each candidate is checked the way a real attacker would, without peeking at the
 * hidden secret: s = A1^-1 (b1 - x1) mod q must leave every one of the m samples with |b - A s| <= eta.
 */
export function primalAttack(inst: LweInstance, options: LllOptions = {}): AttackResult {
  const { n, m, q, eta, A, b } = inst;
  const { basis, a1Inverse } = buildEmbedding(inst);
  const profileBefore = Array.from(gramSchmidt(basis).norms);
  const start = Date.now();
  const reduced = lll(basis, options);
  const base = {
    n,
    m,
    dimension: m + 1,
    swaps: reduced.swaps,
    reductions: reduced.reductions,
    milliseconds: Date.now() - start,
    profileBefore,
    profileAfter: reduced.norms,
  };
  for (let r = 0; r < reduced.basis.length; r++) {
    const row = reduced.basis[r]!;
    const sign = row[m]!;
    if (sign !== 1 && sign !== -1) continue;
    const x = row.slice(0, m).map((v) => v * sign);
    if (x.some((v) => Math.abs(v) > eta)) continue;
    const secret = matVecMod(a1Inverse, b.slice(0, n).map((v, i) => mod(v - x[i]!, q)), q);
    const residual = matVecMod(A, secret, q).map((v, i) => centered(b[i]! - v, q));
    if (residual.every((v) => Math.abs(v) <= eta)) return { ...base, success: true, secret, error: residual, row: r };
  }
  return { ...base, success: false, secret: null, error: null, row: -1 };
}

export interface SweepPoint {
  n: number;
  dimension: number;
  trials: number;
  /** Runs that recovered the planted secret exactly (checked against the hidden answer). */
  recovered: number;
  /** Median LLL time over the trials, in milliseconds. */
  medianMs: number;
}

/** Attack `trials` seeded instances (seed = 1000 n + trial) for each n, reporting each n as it finishes. */
export function sweep(ns: readonly number[], trials: number, onPoint?: (point: SweepPoint) => void): SweepPoint[] {
  return ns.map((n) => {
    let recovered = 0;
    const times: number[] = [];
    for (let t = 0; t < trials; t++) {
      const inst = makeLwe(n, 1000 * n + t);
      const result = primalAttack(inst);
      if (result.secret && result.secret.every((v, i) => v === inst.secret[i])) recovered++;
      times.push(result.milliseconds);
    }
    times.sort((x, y) => x - y);
    const point: SweepPoint = { n, dimension: 2 * n + 1, trials, recovered, medianMs: times[Math.floor(trials / 2)] ?? 0 };
    onPoint?.(point);
    return point;
  });
}