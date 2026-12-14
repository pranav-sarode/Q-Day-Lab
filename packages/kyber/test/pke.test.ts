import { describe, expect, it } from 'vitest';
import { PARAM_SETS, Q, sizes } from '../src/params';
import { kpkeDecrypt, kpkeEncrypt, kpkeKeyGen } from '../src/pke';
import { rng } from './helpers';

const randomBytes = (r: () => number, n: number) => Uint8Array.from({ length: n }, () => Math.floor(r() * 256));

describe('K-PKE (FIPS 203, Algorithms 13-15)', () => {
  for (const p of PARAM_SETS) {
    it(`${p.name}: decrypt(encrypt(m)) = m, with the expected sizes`, () => {
      const r = rng(p.k);
      for (let t = 0; t < 10; t++) {
        const { ek, dk } = kpkeKeyGen(p, randomBytes(r, 32));
        const m = randomBytes(r, 32);
        const { c } = kpkeEncrypt(p, ek, m, randomBytes(r, 32));
        expect(ek.length).toBe(sizes(p).ek);
        expect(dk.length).toBe(384 * p.k);
        expect(c.length).toBe(sizes(p).ct);
        expect(Array.from(kpkeDecrypt(p, dk, c).m)).toEqual(Array.from(m));
      }
    });
  }

  it('is deterministic: the same seeds give the same keys and ciphertext', () => {
    const p = PARAM_SETS[1];
    const d = new Uint8Array(32).fill(7);
    const a = kpkeKeyGen(p, d);
    const b = kpkeKeyGen(p, d);
    expect(Array.from(a.ek)).toEqual(Array.from(b.ek));
    const m = new Uint8Array(32).fill(1);
    const coins = new Uint8Array(32).fill(2);
    expect(Array.from(kpkeEncrypt(p, a.ek, m, coins).c)).toEqual(Array.from(kpkeEncrypt(p, b.ek, m, coins).c));
  });

  it('decrypts through noise: w differs from the encoded message, but by less than q/4', () => {
    const p = PARAM_SETS[1];
    const r = rng(42);
    const { ek, dk } = kpkeKeyGen(p, randomBytes(r, 32));
    const enc = kpkeEncrypt(p, ek, randomBytes(r, 32), randomBytes(r, 32));
    const dec = kpkeDecrypt(p, dk, enc.c);
    let worst = 0;
    for (let i = 0; i < 256; i++) {
      const diff = (((dec.trace.w[i] - enc.trace.mu[i]) % Q) + Q) % Q;
      worst = Math.max(worst, Math.min(diff, Q - diff));
    }
    expect(worst).toBeGreaterThan(0);
    expect(worst).toBeLessThan(Q / 4);
  });
});