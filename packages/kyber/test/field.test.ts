import { describe, expect, it } from 'vitest';
import { GAMMAS, INV128, ZETAS, bitRev7, mod, pow } from '../src/field';
import { ML_KEM_512, ML_KEM_768, ML_KEM_1024, Q, ZETA, sizes } from '../src/params';

describe('field Z_3329', () => {
  it('reduces into [0, q)', () => {
    expect(mod(-1)).toBe(Q - 1);
    expect(mod(Q)).toBe(0);
    expect(mod(2 * Q + 5)).toBe(5);
  });

  it('17 is a primitive 256th root of unity mod q', () => {
    expect(pow(ZETA, 128)).toBe(Q - 1);
    expect(pow(ZETA, 256)).toBe(1);
  });

  it('128^-1 mod q is 3303', () => {
    expect(INV128).toBe(3303);
    expect(mod(128 * INV128)).toBe(1);
  });

  it('BitRev7 reverses 7 bits', () => {
    expect(bitRev7(1)).toBe(64);
    expect(bitRev7(2)).toBe(32);
    expect(bitRev7(127)).toBe(127);
    for (let i = 0; i < 128; i++) expect(bitRev7(bitRev7(i))).toBe(i);
  });

  it('matches the first zetas in FIPS 203 Appendix A', () => {
    expect(ZETAS.slice(0, 8)).toEqual([1, 1729, 2580, 3289, 2642, 630, 1897, 848]);
    expect(ZETAS).toHaveLength(128);
  });

  it('matches the first gammas in FIPS 203 Appendix A', () => {
    expect(GAMMAS.slice(0, 4)).toEqual([17, 3312, 2761, 568]);
    expect(GAMMAS).toHaveLength(128);
  });
});

describe('parameter sets', () => {
  it('give the byte sizes in FIPS 203 Table 3', () => {
    expect(sizes(ML_KEM_512)).toEqual({ ek: 800, dk: 1632, ct: 768, ss: 32 });
    expect(sizes(ML_KEM_768)).toEqual({ ek: 1184, dk: 2400, ct: 1088, ss: 32 });
    expect(sizes(ML_KEM_1024)).toEqual({ ek: 1568, dk: 3168, ct: 1568, ss: 32 });
  });
});