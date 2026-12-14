import { describe, expect, it } from 'vitest';
import { Q } from '../src/params';
import { bitsToBytes, byteDecode, byteEncode, bytesToBits, compress, decompress } from '../src/encode';
import { randomPoly, rng } from './helpers';

const D_VALUES = [1, 4, 5, 10, 11];

describe('bit packing (FIPS 203, Algorithms 3-4)', () => {
  it('packs bits least significant first', () => {
    const bits = new Uint8Array(16);
    bits[0] = 1;
    bits[9] = 1;
    expect(Array.from(bitsToBytes(bits))).toEqual([1, 2]);
    expect(Array.from(bytesToBits(Uint8Array.from([1, 2])))).toEqual(Array.from(bits));
  });
});

describe('ByteEncode / ByteDecode (Algorithms 5-6)', () => {
  it('round-trips every d used by ML-KEM', () => {
    const r = rng(4);
    for (const d of [...D_VALUES, 12]) {
      const f = randomPoly(r, d < 12 ? 2 ** d : Q);
      const bytes = byteEncode(d, f);
      expect(bytes.length).toBe(32 * d);
      expect(Array.from(byteDecode(d, bytes))).toEqual(Array.from(f));
    }
  });

  it('ByteDecode_12 reduces mod q', () => {
    const bytes = new Uint8Array(384);
    bytes[0] = 0xff;
    bytes[1] = 0x0f;
    expect(byteDecode(12, bytes)[0]).toBe(4095 % Q);
  });
});

describe('Compress / Decompress (eq. 4.7-4.8)', () => {
  it('Compress_1 rounds to the nearer of 0 and q/2', () => {
    expect([0, 832, 833, 2496, 2497].map((x) => compress(1, x))).toEqual([0, 0, 1, 1, 0]);
    expect(decompress(1, 1)).toBe(1665);
  });

  it('keeps the round-trip error within round(q / 2^(d+1))', () => {
    for (const d of D_VALUES) {
      let worst = 0;
      for (let x = 0; x < Q; x++) {
        const diff = (((decompress(d, compress(d, x)) - x) % Q) + Q) % Q;
        worst = Math.max(worst, Math.min(diff, Q - diff));
      }
      expect(worst).toBeLessThanOrEqual(Math.round(Q / 2 ** (d + 1)));
    }
  });

  it('Decompress then Compress gives back the input', () => {
    for (const d of D_VALUES) {
      const wrong: number[] = [];
      for (let y = 0; y < 2 ** d; y++) if (compress(d, decompress(d, y)) !== y) wrong.push(y);
      expect(wrong).toEqual([]);
    }
  });
});