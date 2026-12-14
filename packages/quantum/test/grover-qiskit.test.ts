import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { groverProbabilities, optimalSteps } from '../src/grover';

/** Written by quantum/grover_qiskit.py: Qiskit's exact output for every Grover case the website offers. */
type Case = { n: number; key: number; steps: number; probabilities: number[] };
type Run = { steps: number; ideal: number[]; counts: number[]; onKey: number; twoQubitGates: number; noErrorChance: number };
type Hardware = { qubits: number; key: number; shots: number; runs: Run[] };

const read = <T>(path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8')) as T;
const reference = read<{ qiskit: string; cases: Case[] }>('./fixtures/qiskit-grover.json');
const hardware = read<Hardware>('../../../apps/web/src/data/qiskit-grover.json');
const TOLERANCE = 1e-12;

describe("Grover's search against Qiskit", () => {
  it('covers 8, 16 and 32 keys, every secret key, and up to two steps past the best', () => {
    const expected = [3, 4, 5].flatMap((n) =>
      Array.from({ length: 2 ** n }, (_, key) => Array.from({ length: optimalSteps(n) + 3 }, (_, steps) => `${n}/${key}/${steps}`)).flat(),
    );
    expect(reference.cases.map((c) => `${c.n}/${c.key}/${c.steps}`)).toEqual(expected);
  });

  it("gives Qiskit's exact probabilities for every key, in every case", () => {
    let worst = 0;
    for (const c of reference.cases) {
      const p = groverProbabilities(c.n, c.key, c.steps);
      expect(c.probabilities).toHaveLength(p.length);
      p.forEach((v, i) => (worst = Math.max(worst, Math.abs(v - c.probabilities[i]!))));
    }
    expect(worst).toBeLessThan(TOLERANCE);
  });

  it('the runs under IBM noise add up, and find the key far more often than guessing', () => {
    expect([hardware.qubits, hardware.key]).toEqual([3, 0b101]);
    expect(hardware.runs.map((r) => r.steps)).toEqual([1, 2, 3]);
    for (const r of hardware.runs) {
      const ideal = groverProbabilities(hardware.qubits, hardware.key, r.steps);
      r.ideal.forEach((v, i) => expect(Math.abs(v - ideal[i]!)).toBeLessThan(TOLERANCE));
      expect(r.counts.reduce((s, n) => s + n, 0)).toBe(hardware.shots);
      expect(r.onKey).toBeCloseTo(r.counts[hardware.key]! / hardware.shots, 4);
      expect(r.onKey).toBeGreaterThan(1 / 8);
    }
  });
});