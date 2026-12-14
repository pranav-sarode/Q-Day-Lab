import { sha3_256, sha3_512, shake128, shake256 } from '@noble/hashes/sha3.js';

/** Join byte arrays end to end. */
export function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

/** H(s) = SHA3-256(s), 32 bytes (FIPS 203, eq. 4.4). */
export const H = (s: Uint8Array): Uint8Array => sha3_256(s);

/** J(s) = SHAKE256(s, 8 * 32), 32 bytes (FIPS 203, eq. 4.4). Used for implicit rejection. */
export const J = (s: Uint8Array): Uint8Array => shake256(s, { dkLen: 32 });

/** G(c) = SHA3-512(c), returned as two 32-byte halves (FIPS 203, eq. 4.5). */
export function G(c: Uint8Array): [Uint8Array, Uint8Array] {
  const out = sha3_512(c);
  return [out.slice(0, 32), out.slice(32, 64)];
}

/** PRF_eta(s, b) = SHAKE256(s || b, 8 * 64 * eta), 64 * eta bytes (FIPS 203, eq. 4.3). */
export const PRF = (eta: number, s: Uint8Array, b: number): Uint8Array =>
  shake256(concat(s, Uint8Array.of(b)), { dkLen: 64 * eta });

/** XOF = SHAKE128 (FIPS 203, section 4.1): absorb a seed once, then squeeze any number of bytes, in order. */
export function xof(seed: Uint8Array): (n: number) => Uint8Array {
  const state = shake128.create();
  state.update(seed);
  return (n) => state.xof(n);
}