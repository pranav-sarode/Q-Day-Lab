import { describe, expect, it } from 'vitest';
import { G, H, J, PRF, concat, xof } from '../src/hash';
import { Q } from '../src/params';
import { samplePolyCbd, sampleNtt } from '../src/sample';

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const EMPTY = new Uint8Array(0);
const SEED = Uint8Array.from({ length: 32 }, (_, i) => i);

describe('hash functions (FIPS 203, section 4.1)', () => {
  it('H is SHA3-256', () => {
    expect(hex(H(EMPTY))).toBe('a7ffc6f8bf1ed76651c14756a061d662f580ff4de43b49fa82d80a4b80f8434a');
  });

  it('G is SHA3-512, split into two 32-byte halves', () => {
    const [a, b] = G(EMPTY);
    expect(hex(a)).toBe('a69f73cca23a9ac5c8b567dc185a756e97c982164fe25859e0d1dcc1475c80a6');
    expect(hex(b)).toBe('15b2123af1f5f94c11e3e9402c3ac558f500199d95b6d3e301758586281dcd26');
  });

  it('J is SHAKE256 with 32 bytes of output', () => {
    expect(hex(J(EMPTY))).toBe('46b9dd2b0ba88d13233b3feb743eeb243fcd52ea62b81b82b50c27646ed5762f');
  });

  it('XOF is SHAKE128, and squeezing in pieces gives the same stream', () => {
    const expected = '7f9c2ba4e88f827d616045507605853ed73b8093f6efbc88eb1a6eacfa66ef26';
    expect(hex(xof(EMPTY)(32))).toBe(expected);
    const read = xof(EMPTY);
    expect(hex(concat(read(3), read(29)))).toBe(expected);
  });

  it('PRF_eta returns 64 * eta bytes of SHAKE256(s || b)', () => {
    const out = PRF(2, SEED, 0);
    expect(out.length).toBe(128);
    expect(hex(out.slice(0, 8))).toBe('a421bc5578446c87');
    expect(PRF(3, SEED, 0).length).toBe(192);
  });
});

describe('sampling (FIPS 203, Algorithms 7-8)', () => {
  it('SampleNTT matches an independent SHAKE128 implementation', () => {
    const a = sampleNtt(concat(SEED, Uint8Array.of(0, 0)));
    expect(Array.from(a.slice(0, 8))).toEqual([481, 1919, 1434, 2359, 327, 1066, 3001, 649]);
    expect(a.every((c) => c < Q)).toBe(true);
    expect(Array.from(sampleNtt(concat(SEED, Uint8Array.of(1, 0))).slice(0, 4))).toEqual([797, 993, 161, 6]);
  });

  it('SamplePolyCBD_2 turns bit patterns into small signed coefficients', () => {
    expect(Array.from(samplePolyCbd(2, new Uint8Array(128).fill(0x0c)).slice(0, 4))).toEqual([Q - 2, 0, Q - 2, 0]);
    expect(Array.from(samplePolyCbd(2, PRF(2, SEED, 0)).slice(0, 8))).toEqual([3328, 0, 1, 1, 3327, 1, 0, 0]);
  });

  it('SamplePolyCBD_3 stays within [-3, 3]', () => {
    const f = samplePolyCbd(3, PRF(3, SEED, 0));
    expect(Array.from(f.slice(0, 8))).toEqual([0, 2, 1, 1, 1, 0, 3, 0]);
    expect(f.every((c) => c <= 3 || c >= Q - 3)).toBe(true);
  });
});