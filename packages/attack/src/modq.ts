/** Arithmetic modulo a prime q. With Kyber's q = 3329 every product stays below 2^24, so doubles are exact. */

export const KYBER_Q = 3329;

/** a mod q, in [0, q). */
export const mod = (a: number, q: number) => ((a % q) + q) % q;

/** a mod q as the representative closest to zero, in (-q/2, q/2]. */
export function centered(a: number, q: number): number {
  const r = mod(a, q);
  return r > q / 2 ? r - q : r;
}

/** The inverse of a mod q by the extended Euclidean algorithm; throws when a has none. */
export function invMod(a: number, q: number): number {
  let [r0, r1] = [mod(a, q), q];
  let [s0, s1] = [1, 0];
  while (r1 !== 0) {
    const t = Math.floor(r0 / r1);
    [r0, r1] = [r1, r0 - t * r1];
    [s0, s1] = [s1, s0 - t * s1];
  }
  if (r0 !== 1) throw new RangeError(`${a} has no inverse mod ${q}`);
  return mod(s0, q);
}

/** M v mod q, for a matrix given as rows. */
export function matVecMod(M: readonly (readonly number[])[], v: readonly number[], q: number): number[] {
  return M.map((row) => {
    let s = 0;
    for (let j = 0; j < v.length; j++) s += row[j]! * v[j]!;
    return mod(s, q);
  });
}

/** The inverse of a square matrix mod a prime q by Gauss-Jordan elimination, or null when it is singular. */
export function invertMatrixMod(a: readonly (readonly number[])[], q: number): number[][] | null {
  const n = a.length;
  const m = a.map((row, i) => [...row.map((x) => mod(x, q)), ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < n; c++) {
    let p = c;
    while (p < n && m[p]![c] === 0) p++;
    if (p === n) return null;
    [m[c], m[p]] = [m[p]!, m[c]!];
    const pivot = m[c]!;
    const inv = invMod(pivot[c]!, q);
    for (let j = 0; j < 2 * n; j++) pivot[j] = (pivot[j]! * inv) % q;
    for (let r = 0; r < n; r++) {
      const row = m[r]!;
      const f = row[c]!;
      if (r === c || f === 0) continue;
      for (let j = 0; j < 2 * n; j++) row[j] = mod(row[j]! - f * pivot[j]!, q);
    }
  }
  return m.map((row) => row.slice(n));
}