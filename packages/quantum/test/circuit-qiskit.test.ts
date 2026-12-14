import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type Gate, blochVector, qiskitCode, sampleCounts, simulate, stateProbabilities } from '../src/circuit';
import { seededRandom } from '../src/run';

/** Written by quantum/playground_qiskit.py: Qiskit's exact statevectors and Bloch vectors for the playground's circuits. */
type Case = { name: string; n: number; gates: Gate[]; re: number[]; im: number[]; bloch: [number, number, number][] };
const reference = JSON.parse(readFileSync(new URL('./fixtures/qiskit-circuits.json', import.meta.url), 'utf8')) as {
  qiskit: string;
  cases: Case[];
};
const TOLERANCE = 1e-12;

describe('the qubit playground against Qiskit', () => {
  it('covers the five presets and 300 random circuits on 1 to 4 qubits', () => {
    expect(reference.cases.slice(0, 5).map((c) => c.name)).toEqual(['superposition', 'bell', 'ghz', 'interference', 'grover-2']);
    expect(reference.cases).toHaveLength(305);
    for (const n of [1, 2, 3, 4]) expect(reference.cases.filter((c) => c.n === n).length).toBeGreaterThan(50);
    const names = new Set(reference.cases.flatMap((c) => c.gates.map((g) => g.name)));
    expect([...names].sort()).toEqual(['cx', 'cz', 'h', 's', 'sdg', 'swap', 't', 'tdg', 'x', 'y', 'z']);
  });

  it("gives Qiskit's exact amplitudes, phases included, for every circuit", () => {
    let worst = 0;
    for (const c of reference.cases) {
      const state = simulate(c.n, c.gates);
      expect(state.re).toHaveLength(c.re.length);
      for (let i = 0; i < c.re.length; i++) {
        worst = Math.max(worst, Math.abs(state.re[i]! - c.re[i]!), Math.abs(state.im[i]! - c.im[i]!));
      }
    }
    expect(worst).toBeLessThan(TOLERANCE);
  });

  it("gives the Bloch vectors of Qiskit's reduced states, for every qubit of every circuit", () => {
    let worst = 0;
    for (const c of reference.cases) {
      const state = simulate(c.n, c.gates);
      c.bloch.forEach((expected, q) => blochVector(state, q).forEach((v, k) => (worst = Math.max(worst, Math.abs(v - expected[k]!)))));
    }
    expect(worst).toBeLessThan(TOLERANCE);
  });

  it('the presets do what the page says', () => {
    const p = (name: string) => {
      const c = reference.cases.find((x) => x.name === name)!;
      return Array.from(stateProbabilities(simulate(c.n, c.gates)), (v) => Math.round(v * 1e9) / 1e9);
    };
    expect(p('superposition')).toEqual([0.5, 0.5]);
    expect(p('bell')).toEqual([0.5, 0, 0, 0.5]);
    expect(p('ghz')).toEqual([0.5, 0, 0, 0, 0, 0, 0, 0.5]);
    expect(p('interference')).toEqual([0, 1]);
    expect(p('grover-2')).toEqual([0, 0, 0, 1]);
    const bell = reference.cases.find((x) => x.name === 'bell')!;
    // Entangled: each qubit of a Bell pair alone has no direction at all.
    for (const q of [0, 1]) for (const v of blochVector(simulate(2, bell.gates), q)) expect(Math.abs(v)).toBeLessThan(1e-12);
  });
});

describe('measuring and the Qiskit program', () => {
  it('sampling adds up and tracks the probabilities', () => {
    const counts = sampleCounts([0.5, 0, 0, 0.5], 10000, seededRandom(7));
    expect(counts.reduce((s, n) => s + n, 0)).toBe(10000);
    expect(counts[1]! + counts[2]!).toBe(0);
    expect(Math.abs(counts[0]! - 5000)).toBeLessThan(250);
  });

  it('writes the circuit as Qiskit code', () => {
    const code = qiskitCode(2, [
      { name: 'h', target: 0 },
      { name: 'cx', control: 0, target: 1 },
    ]);
    expect(code).toContain('qc = QuantumCircuit(2)\nqc.h(0)\nqc.cx(0, 1)\n');
    expect(code).toContain('AerSimulator().run(qc, shots=1000)');
  });

  it('rejects impossible gates', () => {
    expect(() => simulate(5, [])).toThrow();
    expect(() => simulate(2, [{ name: 'x', target: 2 }])).toThrow();
    expect(() => simulate(2, [{ name: 'cx', control: 1, target: 1 }])).toThrow();
  });
});