import { KYBER_Q, invertMatrixMod, mod } from './modq';

/** Seeded uniform numbers in [0, 1): the same mulberry32 generator as @qday/quantum, so every run replays exactly. */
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

/** Centred binomial noise, Kyber's error distribution: eta coin flips minus eta coin flips, so it lies in [-eta, eta]. */
export function cbd(eta: number, random: () => number): number {
  let x = 0;
  for (let i = 0; i < eta; i++) x += (random() < 0.5 ? 1 : 0) - (random() < 0.5 ? 1 : 0);
  return x;
}

export interface LweInstance {
  n: number;
  m: number;
  q: number;
  eta: number;
  /** Public: an m x n matrix of uniform values mod q, one row per sample. */
  A: number[][];
  /** Public: b = A s + e mod q. */
  b: number[];
  /** Hidden: the secret s, n uniform values mod q. */
  secret: number[];
  /** Hidden: the noise e, m values drawn from CBD(eta). */
  error: number[];
}

export interface LweOptions {
  /** Number of samples (noisy equations). Default 2n. */
  m?: number;
  /** A prime modulus. Default Kyber's 3329. */
  q?: number;
  /** Noise width. Default 2, as in Kyber-768 and Kyber-1024. */
  eta?: number;
}

/**
 * A toy search-LWE instance with Kyber's modulus and Kyber-style noise: n unknowns, m noisy equations. A is
 * redrawn in the rare case (about 1 in q) that its first n rows are singular mod q, so the attack's change of
 * basis always exists. Same seed, same instance.
 */
export function makeLwe(n: number, seed: number, options: LweOptions = {}): LweInstance {
  const m = options.m ?? 2 * n;
  const q = options.q ?? KYBER_Q;
  const eta = options.eta ?? 2;
  if (!(Number.isInteger(n) && Number.isInteger(m) && n >= 1 && m >= n)) throw new RangeError('Need whole numbers m >= n >= 1');
  const random = seededRandom(seed);
  const uniform = () => Math.floor(random() * q);
  let A: number[][];
  do {
    A = Array.from({ length: m }, () => Array.from({ length: n }, uniform));
  } while (!invertMatrixMod(A.slice(0, n), q));
  const secret = Array.from({ length: n }, uniform);
  const error = Array.from({ length: m }, () => cbd(eta, random));
  const b = A.map((row, i) => mod(row.reduce((s, x, j) => s + x * secret[j]!, error[i]!), q));
  return { n, m, q, eta, A, b, secret, error };
}