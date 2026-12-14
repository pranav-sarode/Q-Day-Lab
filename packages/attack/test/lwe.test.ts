import { describe, expect, it } from 'vitest';
import { cbd, makeLwe, seededRandom } from '../src/lwe';
import { KYBER_Q, centered, invMod, invertMatrixMod, matVecMod, mod } from '../src/modq';

const identity = (n: number) => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));

/** A B mod q, written out independently of the code under test. */
function matMulMod(A: number[][], B: number[][], q: number): number[][] {
  return A.map((row) => B[0]!.map((_, j) => mod(row.reduce((s, x, l) => s + x * B[l]![j]!, 0), q)));
}

describe('arithmetic mod q', () => {
  it('inverts every nonzero residue mod 3329 and centres values into (-q/2, q/2]', () => {
    for (let a = 1; a < KYBER_Q; a++) expect(mod(a * invMod(a, KYBER_Q), KYBER_Q)).toBe(1);
    expect(() => invMod(0, KYBER_Q)).toThrow('no inverse');
    expect([0, 1, 1664, 1665, 3328, -1, 3334].map((a) => centered(a, KYBER_Q))).toEqual([0, 1, 1664, -1664, -1, -1, 5]);
  });

  it('inverts random matrices mod q and spots a singular one', () => {
    const r = seededRandom(1);
    for (let n = 1; n <= 8; n++) {
      const M = Array.from({ length: n }, () => Array.from({ length: n }, () => Math.floor(r() * KYBER_Q)));
      const inverse = invertMatrixMod(M, KYBER_Q);
      expect(inverse).not.toBeNull();
      expect(matMulMod(M, inverse!, KYBER_Q)).toEqual(identity(n));
    }
    expect(invertMatrixMod([[1, 2], [3331, 4]], KYBER_Q)).toBeNull();
  });
});

describe('toy LWE instances', () => {
  it('builds b = A s + e mod q with small noise, the same for the same seed', () => {
    const inst = makeLwe(12, 42);
    expect(inst).toEqual(makeLwe(12, 42));
    expect(makeLwe(12, 43).secret).not.toEqual(inst.secret);
    expect(inst.A).toHaveLength(24);
    expect(inst.A.flat().every((x) => x >= 0 && x < KYBER_Q)).toBe(true);
    expect(inst.secret.every((x) => x >= 0 && x < KYBER_Q)).toBe(true);
    expect(inst.error.every((x) => Math.abs(x) <= 2)).toBe(true);
    const As = matVecMod(inst.A, inst.secret, KYBER_Q);
    expect(inst.b).toEqual(As.map((v, i) => mod(v + inst.error[i]!, KYBER_Q)));
    expect(invertMatrixMod(inst.A.slice(0, 12), KYBER_Q)).not.toBeNull();
  });

  it('draws Kyber-style CBD noise: -2, -1, 0, 1, 2 in the ratio 1 : 4 : 6 : 4 : 1', () => {
    const r = seededRandom(2026);
    const counts = [0, 0, 0, 0, 0];
    for (let i = 0; i < 16000; i++) {
      const k = cbd(2, r) + 2;
      counts[k] = counts[k]! + 1;
    }
    const expected = [1000, 4000, 6000, 4000, 1000];
    counts.forEach((c, i) => expect(Math.abs(c - expected[i]!)).toBeLessThan(150));
  });
});