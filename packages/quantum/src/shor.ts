import { gcd, multiplicativeOrder } from './numbers';

/** Register sizes for factoring N: n work qubits hold a number mod N; t = 2n counting qubits give enough precision. */
export function registerSizes(N: number) {
  const n = Math.ceil(Math.log2(N));
  const t = 2 * n;
  const qubits = n + t;
  return { n, t, qubits, M: 2 ** t, amplitudes: 2 ** qubits, bytes: 2 ** qubits * 16 };
}

const tables = new Map<number, { cos: Float64Array; sin: Float64Array }>();

function twiddles(M: number) {
  let tw = tables.get(M);
  if (!tw) {
    const cos = new Float64Array(M / 2);
    const sin = new Float64Array(M / 2);
    for (let k = 0; k < M / 2; k++) {
      cos[k] = Math.cos((-2 * Math.PI * k) / M);
      sin[k] = Math.sin((-2 * Math.PI * k) / M);
    }
    tw = { cos, sin };
    tables.set(M, tw);
  }
  return tw;
}

/**
 * Inverse quantum Fourier transform on one register of M = 2^t amplitudes, in place:
 * |x> -> (1/sqrt(M)) sum_y exp(-2 pi i x y / M) |y>. Computed as a radix-2 FFT: O(M log M) instead of O(M^2).
 */
export function inverseQft(re: Float64Array, im: Float64Array): void {
  const M = re.length;
  for (let i = 1, j = 0; i < M; i++) {
    let bit = M >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
  }
  const { cos, sin } = twiddles(M);
  for (let len = 2; len <= M; len <<= 1) {
    const half = len >> 1;
    const step = M / len;
    for (let start = 0; start < M; start += len) {
      for (let k = 0; k < half; k++) {
        const wr = cos[k * step];
        const wi = sin[k * step];
        const p = start + k;
        const q = p + half;
        const br = re[q] * wr - im[q] * wi;
        const bi = re[q] * wi + im[q] * wr;
        re[q] = re[p] - br;
        im[q] = im[p] - bi;
        re[p] += br;
        im[p] += bi;
      }
    }
  }
  const scale = 1 / Math.sqrt(M);
  for (let i = 0; i < M; i++) {
    re[i] *= scale;
    im[i] *= scale;
  }
}

export type ShorRun = {
  N: number;
  a: number;
  n: number;
  t: number;
  M: number;
  /** The period, found classically and only reported for comparison. The simulation never uses it. */
  r: number;
  /** The work register after modular exponentiation: f(x) = a^x mod N for every x in the counting register. */
  workValues: Uint32Array;
  /** The distinct work values in order of first appearance: a^0, a^1, ... until they repeat. */
  orbit: number[];
  /** P(y): the chance of measuring y on the counting register after the inverse QFT. */
  probabilities: Float64Array;
};

/**
 * Exact simulation of Shor's period finding for N and a:
 * 1. Hadamards put the counting register in an even superposition of x = 0 .. M-1 (amplitude 1/sqrt(M) each).
 * 2. Modular exponentiation maps |x>|1> to |x>|a^x mod N>, applied as one permutation rather than gate by gate.
 * 3. The work register now holds one of r values, so the state splits into r slices. The inverse QFT acts on the
 *    counting register only, so each slice is transformed on its own.
 * 4. P(y) sums |amplitude|^2 over the slices. Only non-zero amplitudes are stored: r slices of M, not M * 2^n.
 */
export function runShor(N: number, a: number): ShorRun {
  if (gcd(a, N) !== 1) throw new Error(`gcd(${a}, ${N}) > 1 already gives a factor, so no quantum step is needed`);
  const { n, t, M } = registerSizes(N);
  const workValues = new Uint32Array(M);
  let value = 1;
  for (let x = 0; x < M; x++) {
    workValues[x] = value;
    value = (value * a) % N;
  }
  const orbit: number[] = [];
  const seen = new Set<number>();
  for (const w of workValues) {
    if (!seen.has(w)) {
      seen.add(w);
      orbit.push(w);
    }
  }
  const probabilities = new Float64Array(M);
  const re = new Float64Array(M);
  const im = new Float64Array(M);
  const amplitude = 1 / Math.sqrt(M);
  for (const w of orbit) {
    for (let x = 0; x < M; x++) {
      re[x] = workValues[x] === w ? amplitude : 0;
      im[x] = 0;
    }
    inverseQft(re, im);
    for (let y = 0; y < M; y++) probabilities[y] += re[y] * re[y] + im[y] * im[y];
  }
  return { N, a, n, t, M, r: multiplicativeOrder(a, N), workValues, orbit, probabilities };
}