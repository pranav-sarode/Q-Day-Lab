import { ml_kem1024, ml_kem512, ml_kem768 } from '@noble/post-quantum/ml-kem.js';
import { describe, expect, it } from 'vitest';
import { J, concat } from '../src/hash';
import {
  checkDecapsulationKey,
  checkEncapsulationKey,
  decaps,
  decapsInternal,
  encaps,
  encapsInternal,
  keyGen,
  keyGenInternal,
} from '../src/ml-kem';
import { ML_KEM_768, PARAM_SETS, sizes } from '../src/params';
import { rng } from './helpers';

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const randomBytes = (r: () => number, n: number) => Uint8Array.from({ length: n }, () => Math.floor(r() * 256));
const NOBLE = { 'ML-KEM-512': ml_kem512, 'ML-KEM-768': ml_kem768, 'ML-KEM-1024': ml_kem1024 } as const;

describe('ML-KEM (FIPS 203, Algorithms 16-21)', () => {
  for (const p of PARAM_SETS) {
    it(`${p.name}: both sides agree on the shared secret`, () => {
      for (let t = 0; t < 5; t++) {
        const { ek, dk } = keyGen(p);
        const { K, c } = encaps(p, ek);
        const out = decaps(p, dk, c);
        expect(ek.length).toBe(sizes(p).ek);
        expect(dk.length).toBe(sizes(p).dk);
        expect(c.length).toBe(sizes(p).ct);
        expect(K.length).toBe(32);
        expect(out.accepted).toBe(true);
        expect(hex(out.K)).toBe(hex(K));
      }
    });

    it(`${p.name}: byte-for-byte equal to @noble/post-quantum`, () => {
      const r = rng(100 + p.k);
      const noble = NOBLE[p.name];
      for (let t = 0; t < 5; t++) {
        const d = randomBytes(r, 32);
        const z = randomBytes(r, 32);
        const m = randomBytes(r, 32);
        const ours = keyGenInternal(p, d, z);
        const theirs = noble.keygen(concat(d, z));
        expect(hex(ours.ek)).toBe(hex(theirs.publicKey));
        expect(hex(ours.dk)).toBe(hex(theirs.secretKey));
        const enc = encapsInternal(p, ours.ek, m);
        const ref = noble.encapsulate(ours.ek.slice(), m.slice());
        expect(hex(enc.c)).toBe(hex(ref.cipherText));
        expect(hex(enc.K)).toBe(hex(ref.sharedSecret));
        expect(hex(noble.decapsulate(enc.c.slice(), ours.dk.slice()))).toBe(hex(enc.K));
      }
    });
  }

  it('implicit rejection: a flipped ciphertext bit gives K-bar = J(z || c), without throwing', () => {
    const p = ML_KEM_768;
    const r = rng(7);
    const z = randomBytes(r, 32);
    const { ek, dk } = keyGenInternal(p, randomBytes(r, 32), z);
    const { K, c } = encapsInternal(p, ek, randomBytes(r, 32));
    const tampered = c.slice();
    tampered[100] ^= 1;
    const out = decapsInternal(p, dk, tampered);
    expect(out.accepted).toBe(false);
    expect(hex(out.K)).not.toBe(hex(K));
    expect(hex(out.K)).toBe(hex(J(concat(z, tampered))));
  });

  it('input checks reject a coefficient >= q, a corrupted H(ek) and a short ciphertext', () => {
    const p = ML_KEM_768;
    const r = rng(8);
    const { ek, dk } = keyGenInternal(p, randomBytes(r, 32), randomBytes(r, 32));
    expect(checkEncapsulationKey(p, ek)).toBe(true);
    expect(checkDecapsulationKey(p, dk)).toBe(true);

    const badEk = ek.slice();
    badEk[0] = 0xff;
    badEk[1] |= 0x0f;
    expect(checkEncapsulationKey(p, badEk)).toBe(false);
    expect(() => encaps(p, badEk)).toThrow();

    const badDk = dk.slice();
    badDk[768 * p.k + 32] ^= 1;
    expect(checkDecapsulationKey(p, badDk)).toBe(false);

    const { c } = encapsInternal(p, ek, randomBytes(r, 32));
    expect(() => decaps(p, badDk, c)).toThrow();
    expect(() => decaps(p, dk, c.subarray(1))).toThrow();
  });
});