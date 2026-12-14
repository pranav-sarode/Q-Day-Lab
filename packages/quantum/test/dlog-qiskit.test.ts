import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { modPow } from '../src/numbers';

/** Written by quantum/shor_dlog_qiskit.py: Shor's discrete-log circuit for 3^x = 7 (mod 17), run in Qiskit. */
type Dlog = {
  p: number;
  g: number;
  h: number;
  order: number;
  qubits: number;
  multipliers: { a: number[]; b: number[] };
  exact: [number, number, number][];
  shots: number;
  counts: [number, number, number][];
  check: { bruteForce: number };
  kingston: { twoQubitGates: number; depth: number; noErrorChance: number };
};
const data = JSON.parse(readFileSync(new URL('../../../apps/web/src/data/qiskit-dlog.json', import.meta.url), 'utf8')) as Dlog;

/** Every x with c*x = d (mod order). */
const solve = (c: number, d: number, order: number) => Array.from({ length: order }, (_, x) => x).filter((x) => (c * x - d) % order === 0);
const inverse = (c: number, m: number) => Array.from({ length: m }, (_, k) => k).find((k) => (c * k) % m === 1)!;

describe("Shor's discrete log in Qiskit, at toy size", () => {
  const x = Array.from({ length: data.order }, (_, k) => k).find((k) => modPow(data.g, k, data.p) === data.h)!;

  it('asks a fair puzzle: 3 generates all 16 numbers mod 17, so exactly one x works', () => {
    expect([data.p, data.g, data.h, data.order, data.qubits]).toEqual([17, 3, 7, 16, 13]);
    const powers = new Set(Array.from({ length: 16 }, (_, k) => modPow(3, k, 17)));
    expect(powers.size).toBe(16);
    expect(x).toBe(11);
    expect(data.check.bruteForce).toBe(x);
  });

  it('multiplies by the right powers: 3^(2^j) and 7^(2^j) mod 17', () => {
    expect(data.multipliers.a).toEqual([0, 1, 2, 3].map((j) => modPow(3, 2 ** j, 17)));
    expect(data.multipliers.b).toEqual([0, 1, 2, 3].map((j) => modPow(7, 2 ** j, 17)));
  });

  it("Qiskit's exact output: 16 outcomes, each 1/16, every one with d = c*x (mod 16)", () => {
    expect(data.exact).toHaveLength(16);
    for (const [c, d, p] of data.exact) {
      expect((c * x - d) % 16).toBe(0);
      expect(p).toBeCloseTo(1 / 16, 10);
    }
    expect(new Set(data.exact.map(([c]) => c)).size).toBe(16);
  });

  it('4,096 shots on Aer: all obey the equation, and every odd c names x outright', () => {
    expect(data.counts.reduce((s, [, , n]) => s + n, 0)).toBe(data.shots);
    for (const [c, d] of data.counts) expect((c * x - d) % 16).toBe(0);
    const odd = data.counts.filter(([c]) => c % 2 === 1);
    for (const [c, d] of odd) {
      expect(solve(c, d, 16)).toEqual([x]);
      expect((d * inverse(c, 16)) % 16).toBe(x);
    }
    const share = odd.reduce((s, [, , n]) => s + n, 0) / data.shots;
    expect(Math.abs(share - 0.5)).toBeLessThan(0.03);
  });

  it('records the size of the compiled circuit on IBM Kingston', () => {
    expect(data.kingston.twoQubitGates).toBeGreaterThan(1000);
    expect(data.kingston.noErrorChance).toBeGreaterThanOrEqual(0);
    expect(data.kingston.noErrorChance).toBeLessThan(0.01);
  });
});