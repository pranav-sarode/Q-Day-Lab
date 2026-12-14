import { describe, expect, it } from 'vitest';
import { N, Q } from '../src/params';
import { multiplyNtts, ntt, nttInverse, polyAdd, schoolbookMultiply } from '../src/ntt';
import { monomial, randomPoly, rng } from './helpers';

describe('NTT (FIPS 203, Algorithms 9-12)', () => {
  it('NTT^-1 undoes NTT', () => {
    const r = rng(1);
    for (let t = 0; t < 20; t++) {
      const f = randomPoly(r);
      expect(Array.from(nttInverse(ntt(f)))).toEqual(Array.from(f));
    }
  });

  it('maps the constant 1 to (1, 0) in every pair', () => {
    const expected = Array.from({ length: N }, (_, i) => (i % 2 === 0 ? 1 : 0));
    expect(Array.from(ntt(monomial(0)))).toEqual(expected);
  });

  it('is linear: NTT(f + g) = NTT(f) + NTT(g)', () => {
    const r = rng(2);
    const f = randomPoly(r);
    const g = randomPoly(r);
    expect(Array.from(ntt(polyAdd(f, g)))).toEqual(Array.from(polyAdd(ntt(f), ntt(g))));
  });

  it('MultiplyNTTs matches schoolbook multiplication in R_q', () => {
    const r = rng(3);
    for (let t = 0; t < 20; t++) {
      const f = randomPoly(r);
      const g = randomPoly(r);
      const fast = nttInverse(multiplyNtts(ntt(f), ntt(g)));
      expect(Array.from(fast)).toEqual(Array.from(schoolbookMultiply(f, g)));
    }
  });

  it('wraps X^256 to -1: X^128 times X^128 = -1', () => {
    const x128 = monomial(128);
    const product = nttInverse(multiplyNtts(ntt(x128), ntt(x128)));
    expect(product[0]).toBe(Q - 1);
    expect(Array.from(product.subarray(1)).every((c) => c === 0)).toBe(true);
  });
});