import type { Poly } from './field';
import { N, Q } from './params';

/** Algorithm 3, BitsToBytes: bit i goes into byte floor(i / 8) at position i mod 8, least significant bit first. */
export function bitsToBytes(bits: Uint8Array): Uint8Array {
  const bytes = new Uint8Array(bits.length >> 3);
  for (let i = 0; i < bits.length; i++) bytes[i >> 3] |= bits[i] << (i & 7);
  return bytes;
}

/** Algorithm 4, BytesToBits: the inverse of BitsToBytes. */
export function bytesToBits(bytes: Uint8Array): Uint8Array {
  const bits = new Uint8Array(bytes.length * 8);
  for (let i = 0; i < bits.length; i++) bits[i] = (bytes[i >> 3] >> (i & 7)) & 1;
  return bits;
}

/** Algorithm 5, ByteEncode_d: pack 256 d-bit integers into 32d bytes. */
export function byteEncode(d: number, f: Poly): Uint8Array {
  const bits = new Uint8Array(N * d);
  for (let i = 0; i < N; i++) {
    let a = f[i];
    for (let j = 0; j < d; j++) {
      bits[i * d + j] = a & 1;
      a >>= 1;
    }
  }
  return bitsToBytes(bits);
}

/** Algorithm 6, ByteDecode_d: unpack 32d bytes into 256 integers mod 2^d, or mod q when d = 12. */
export function byteDecode(d: number, bytes: Uint8Array): Poly {
  if (bytes.length !== 32 * d) throw new Error(`ByteDecode_${d} needs ${32 * d} bytes, got ${bytes.length}`);
  const bits = bytesToBits(bytes);
  const m = d < 12 ? 1 << d : Q;
  const f = new Uint16Array(N);
  for (let i = 0; i < N; i++) {
    let v = 0;
    for (let j = 0; j < d; j++) v += bits[i * d + j] << j;
    f[i] = v % m;
  }
  return f;
}

/** Compress_d(x) = round((2^d / q) * x) mod 2^d (FIPS 203, eq. 4.7), computed with integers only. */
export function compress(d: number, x: number): number {
  return Math.floor((x * (1 << (d + 1)) + Q) / (2 * Q)) & ((1 << d) - 1);
}

/** Decompress_d(y) = round((q / 2^d) * y) (FIPS 203, eq. 4.8), computed with integers only. */
export function decompress(d: number, y: number): number {
  return Math.floor((Q * y + (1 << (d - 1))) / (1 << d));
}

export const compressPoly = (d: number, f: Poly): Poly => f.map((x) => compress(d, x));
export const decompressPoly = (d: number, f: Poly): Poly => f.map((y) => decompress(d, y));