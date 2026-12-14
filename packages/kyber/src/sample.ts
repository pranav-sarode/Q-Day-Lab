import { bytesToBits } from './encode';
import { mod, type Poly } from './field';
import { xof } from './hash';
import { N, Q } from './params';

/**
 * Algorithm 7, SampleNTT: read SHAKE128(seed) three bytes at a time, split each read into two 12-bit
 * candidates, and keep those below q. The result is a polynomial already in the NTT domain.
 */
export function sampleNtt(seed: Uint8Array): Poly {
  const read = xof(seed);
  const a = new Uint16Array(N);
  let j = 0;
  while (j < N) {
    const c = read(3);
    const d1 = c[0] + 256 * (c[1] & 15);
    const d2 = (c[1] >> 4) + 16 * c[2];
    if (d1 < Q) a[j++] = d1;
    if (d2 < Q && j < N) a[j++] = d2;
  }
  return a;
}

/** Algorithm 8, SamplePolyCBD_eta: coefficient i = (sum of eta bits) - (next eta bits), so it lies in [-eta, eta]. */
export function samplePolyCbd(eta: number, bytes: Uint8Array): Poly {
  if (bytes.length !== 64 * eta) throw new Error(`SamplePolyCBD_${eta} needs ${64 * eta} bytes, got ${bytes.length}`);
  const bits = bytesToBits(bytes);
  const f = new Uint16Array(N);
  for (let i = 0; i < N; i++) {
    let x = 0;
    let y = 0;
    for (let k = 0; k < eta; k++) {
      x += bits[2 * i * eta + k];
      y += bits[2 * i * eta + eta + k];
    }
    f[i] = mod(x - y);
  }
  return f;
}