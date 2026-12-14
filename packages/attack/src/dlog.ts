/**
 * Room 00's toy Diffie-Hellman, and the classical attack that breaks it at this size.
 *
 * The group is the integers mod a 32-bit safe prime p, with generator g = 5. Real key exchanges use groups of about
 * 2^252 elements (X25519); this one is shrunk until a laptop can solve its discrete logarithm, so that baby-step
 * giant-step can stand in for Shor's algorithm. Every number here is below 2^32, so plain doubles are exact.
 */

/** The largest safe prime below 2^32: p = 2^32 - 209, and (p - 1) / 2 is prime too. */
export const TOY_P = 4294967087;
/** A primitive root mod TOY_P: g^2 and g^((p - 1) / 2) are both not 1, so g has order p - 1. */
export const TOY_G = 5;

/** a * b mod p for p < 2^32. Splitting b into 16-bit halves keeps every intermediate below 2^49, so doubles stay exact. */
export function mulMod(a: number, b: number, p: number): number {
  const hi = Math.floor(b / 65536);
  const lo = b % 65536;
  return ((((a * hi) % p) * 65536) + a * lo) % p;
}

/** base^e mod p by square-and-multiply, for p < 2^32. */
export function powMod(base: number, e: number, p: number): number {
  let result = 1 % p;
  let b = base % p;
  let k = e;
  while (k > 0) {
    if (k % 2 === 1) result = mulMod(result, b, p);
    b = mulMod(b, b, p);
    k = Math.floor(k / 2);
  }
  return result;
}

/** A number below 2^32 as 4 big-endian bytes: how the toy shared secret enters the key derivation. */
export function u32be(n: number): Uint8Array {
  return Uint8Array.of(Math.floor(n / 2 ** 24) % 256, Math.floor(n / 2 ** 16) % 256, Math.floor(n / 2 ** 8) % 256, n % 256);
}

export interface DlogResult {
  /** The x in [0, order) with g^x = h mod p, or null when there is none. */
  x: number | null;
  /** The table size m = ceil(sqrt(order)): the baby steps are g^j for j < m. */
  m: number;
  /** The giant step that hit the table: x = i m + j. */
  i: number | null;
  j: number | null;
  /** Multiplications done: m baby steps plus the giant steps taken. */
  steps: number;
  milliseconds: number;
}

/**
 * Baby-step giant-step (Shanks): write x = i m + j with m = ceil(sqrt(order)). Store g^j for every j < m, then walk
 * h, h g^-m, h g^-2m, ... until one lands in the table. At most 2m multiplications: about 2^17 here. For a group of
 * 2^252 elements, like X25519's, the table alone would need 2^126 entries; at that size only a large quantum computer
 * running Shor's algorithm could find x.
 */
export function babyStepGiantStep(g: number, h: number, p: number, order = p - 1): DlogResult {
  const start = performance.now();
  const m = Math.ceil(Math.sqrt(order));
  const table = new Map<number, number>();
  let e = 1;
  for (let j = 0; j < m; j++) {
    if (!table.has(e)) table.set(e, j);
    e = mulMod(e, g, p);
  }
  // g^-m = g^(order - m), because g^order = 1.
  const stride = powMod(g, (order - (m % order)) % order, p);
  let y = h % p;
  for (let i = 0; i < m; i++) {
    const j = table.get(y);
    if (j !== undefined) {
      return { x: (i * m + j) % order, m, i, j, steps: m + i + 1, milliseconds: performance.now() - start };
    }
    y = mulMod(y, stride, p);
  }
  return { x: null, m, i: null, j: null, steps: 2 * m, milliseconds: performance.now() - start };
}