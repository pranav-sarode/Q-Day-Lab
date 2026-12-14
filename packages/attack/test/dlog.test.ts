import { describe, expect, it } from 'vitest';
import { TOY_G, TOY_P, babyStepGiantStep, mulMod, powMod, u32be } from '../src/dlog';

/** A small seeded generator (mulberry32), so every run checks the same numbers. */
function seeded(seed: number) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function isPrime(n: number): boolean {
  if (n < 2) return false;
  if (n % 2 === 0) return n === 2;
  for (let d = 3; d * d <= n; d += 2) if (n % d === 0) return false;
  return true;
}

const big = (n: number) => BigInt(n);
function bigPow(b: bigint, e: bigint, m: bigint): bigint {
  let r = 1n;
  let x = b % m;
  let k = e;
  while (k > 0n) {
    if (k & 1n) r = (r * x) % m;
    x = (x * x) % m;
    k >>= 1n;
  }
  return r;
}

describe('room 00: the toy Diffie-Hellman group', () => {
  it('p is a 32-bit safe prime and g = 5 generates the whole group', () => {
    expect(TOY_P).toBeLessThan(2 ** 32);
    expect(TOY_P).toBeGreaterThan(2 ** 31);
    expect(isPrime(TOY_P)).toBe(true);
    expect(isPrime((TOY_P - 1) / 2)).toBe(true);
    // The order of g divides p - 1 = 2q, so it is p - 1 unless g^2 = 1 or g^q = 1.
    expect(powMod(TOY_G, 2, TOY_P)).not.toBe(1);
    expect(powMod(TOY_G, (TOY_P - 1) / 2, TOY_P)).not.toBe(1);
    expect(powMod(TOY_G, TOY_P - 1, TOY_P)).toBe(1);
  });

  it('mulMod and powMod agree with BigInt arithmetic', () => {
    const rand = seeded(1);
    for (let t = 0; t < 2000; t++) {
      const a = Math.floor(rand() * TOY_P);
      const b = Math.floor(rand() * TOY_P);
      expect(big(mulMod(a, b, TOY_P))).toBe((big(a) * big(b)) % big(TOY_P));
      expect(big(powMod(a, b, TOY_P))).toBe(bigPow(big(a), big(b), big(TOY_P)));
    }
    expect([...u32be(0x0a0b0c0d)]).toEqual([10, 11, 12, 13]);
    expect([...u32be(TOY_P - 1)]).toEqual([0xff, 0xff, 0xff, 0x2e]);
  });
});

describe('room 00: baby-step giant-step', () => {
  it('finds every discrete log in a small group, and reports none outside it', () => {
    const p = 1019; // 1019 = 2 * 509 + 1, a safe prime; 2 is a primitive root.
    expect(powMod(2, 2, p)).not.toBe(1);
    expect(powMod(2, 509, p)).not.toBe(1);
    for (let x = 0; x < p - 1; x++) {
      expect(babyStepGiantStep(2, powMod(2, x, p), p).x).toBe(x);
    }
    expect(babyStepGiantStep(2, 0, p).x).toBeNull();
  });

  it('recovers random exponents in the 32-bit toy group in at most 2 * 65,536 steps', () => {
    const rand = seeded(7);
    for (let t = 0; t < 5; t++) {
      const x = 2 + Math.floor(rand() * (TOY_P - 3));
      const result = babyStepGiantStep(TOY_G, powMod(TOY_G, x, TOY_P), TOY_P);
      expect(result.m).toBe(65536);
      expect(result.x).toBe(x);
      expect(result.i! * result.m + result.j!).toBe(x);
      expect(result.steps).toBeLessThanOrEqual(2 * 65536);
    }
  });

  it('breaks a whole toy key exchange from the public values alone', () => {
    const rand = seeded(42);
    const a = 2 + Math.floor(rand() * (TOY_P - 3));
    const b = 2 + Math.floor(rand() * (TOY_P - 3));
    const A = powMod(TOY_G, a, TOY_P);
    const B = powMod(TOY_G, b, TOY_P);
    const shared = powMod(B, a, TOY_P);
    expect(powMod(A, b, TOY_P)).toBe(shared);
    // The attacker sees p, g, A and B, and nothing else.
    const found = babyStepGiantStep(TOY_G, A, TOY_P).x!;
    expect(powMod(B, found, TOY_P)).toBe(shared);
  });
});