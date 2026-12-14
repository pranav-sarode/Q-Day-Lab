import { describe, expect, it } from 'vitest';
import { H, concat } from '../src/hash';
import { decapsInternal, encapsInternal, keyGenInternal } from '../src/ml-kem';
import { multiplyNtts, ntt, nttInverse, schoolbookMultiply } from '../src/ntt';
import { type OpCounts, countOps, readOps, resetOps, schoolbookEquivalent, totalMuls } from '../src/ops';
import { ML_KEM_768, PARAM_SETS } from '../src/params';
import { kpkeEncrypt, kpkeKeyGen } from '../src/pke';

const poly = (seed: number) => Uint16Array.from({ length: 256 }, (_, i) => (seed * 7919 + i * 104729) % 3329);
const bytes = (fill: number) => new Uint8Array(32).fill(fill);

/** An ML-KEM key pair and ciphertext built from K-PKE pieces: dk = dkPKE || ek || H(ek) || z (Algorithm 16). */
function material(p: (typeof PARAM_SETS)[number], seed: number) {
  const { ek, dk: dkPke } = kpkeKeyGen(p, bytes(seed));
  const dk = concat(dkPke, ek, H(ek), bytes(seed + 1));
  const { c } = kpkeEncrypt(p, ek, bytes(seed + 2), bytes(seed + 3));
  return { ek, dk, c };
}

describe('operation counter', () => {
  it('counts the multiplications inside each algorithm: 896, 1,152, 640 and 65,536', () => {
    const f = poly(1);
    const g = poly(2);
    expect(countOps(() => ntt(f)).ops).toMatchObject({ ntt: 1, nttMuls: 896 });
    expect(countOps(() => nttInverse(f)).ops).toMatchObject({ nttInverse: 1, nttInverseMuls: 1152 });
    expect(countOps(() => multiplyNtts(f, g)).ops).toMatchObject({ multiplyNtts: 1, baseCaseMuls: 640 });
    expect(countOps(() => schoolbookMultiply(f, g)).ops).toMatchObject({ schoolbook: 1, schoolbookMuls: 65536 });
  });

  it('multiplies two polynomials both ways with the same answer: 3,584 multiplications against 65,536', () => {
    const f = poly(3);
    const g = poly(4);
    const fast = countOps(() => nttInverse(multiplyNtts(ntt(f), ntt(g))));
    const slow = countOps(() => schoolbookMultiply(f, g));
    expect(fast.result).toEqual(slow.result);
    expect(totalMuls(fast.ops)).toBe(3584);
    expect(totalMuls(slow.ops)).toBe(65536);
    expect(schoolbookEquivalent(fast.ops)).toBe(65536);
  });

  it('measures ML-KEM-768: 11,136 / 14,976 / 20,736 multiplications against 589,824 / 786,432 / 983,040', () => {
    const p = ML_KEM_768;
    const { ek, dk, c } = material(p, 1);
    const keyGen = countOps(() => keyGenInternal(p, bytes(1), bytes(2))).ops;
    const encaps = countOps(() => encapsInternal(p, ek, bytes(3))).ops;
    const decaps = countOps(() => decapsInternal(p, dk, c)).ops;
    expect([keyGen, encaps, decaps].map(totalMuls)).toEqual([11136, 14976, 20736]);
    expect([keyGen, encaps, decaps].map(schoolbookEquivalent)).toEqual([589824, 786432, 983040]);
  });

  it('follows FIPS 203 call by call for all three parameter sets', () => {
    const calls = (o: OpCounts) => [o.ntt, o.multiplyNtts, o.nttInverse, o.schoolbook];
    for (const p of PARAM_SETS) {
      const k = p.k;
      const { ek, dk, c } = material(p, 5);
      // KeyGen: NTT(s) and NTT(e), then t = A s + e: 2k NTTs, k^2 products, no inverse.
      expect(calls(countOps(() => keyGenInternal(p, bytes(5), bytes(6))).ops)).toEqual([2 * k, k * k, 0, 0]);
      // Encaps is K-PKE.Encrypt: NTT(y), then u = A^T y (k^2 products, k inverses) and v = t^T y (k products, 1 inverse).
      expect(calls(countOps(() => encapsInternal(p, ek, bytes(7))).ops)).toEqual([k, k * k + k, k + 1, 0]);
      // Decaps is K-PKE.Decrypt (k NTTs, k products, 1 inverse) plus the re-encryption check.
      expect(calls(countOps(() => decapsInternal(p, dk, c)).ops)).toEqual([2 * k, k * k + 2 * k, k + 2, 0]);
    }
  });

  it('nests, takes snapshots and resets', () => {
    const f = poly(5);
    const outer = countOps(() => {
      ntt(f);
      return countOps(() => ntt(f)).ops.ntt;
    });
    expect(outer.result).toBe(1);
    expect(outer.ops.ntt).toBe(2);
    const snapshot = readOps();
    ntt(f);
    expect(readOps().ntt).toBe(snapshot.ntt + 1);
    resetOps();
    expect(totalMuls(readOps())).toBe(0);
  });
});