import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { gcd } from '../src/numbers';
import { runShor } from '../src/shor';

/** Written by quantum/shor_qiskit.py: Qiskit's exact output for every circuit Shor Lab offers. */
type QiskitCircuit = { N: number; a: number; n: number; t: number; qubits: number; probabilities: number[] };
const reference = JSON.parse(readFileSync(new URL('./fixtures/qiskit-shor.json', import.meta.url), 'utf8')) as {
  qiskit: string;
  circuits: QiskitCircuit[];
};

/** The fixture rounds to 13 decimal places, so anything past 1e-12 is a real disagreement. */
const TOLERANCE = 1e-12;

describe('Shor Lab against Qiskit', () => {
  it('covers every N and a the lab offers: 41 circuits', () => {
    const offered = [15, 21, 35].flatMap((N) =>
      Array.from({ length: N - 2 }, (_, i) => i + 2)
        .filter((a) => gcd(a, N) === 1)
        .map((a) => `${N}/${a}`),
    );
    expect(offered).toHaveLength(41);
    expect(reference.circuits.map((c) => `${c.N}/${c.a}`)).toEqual(offered);
  });

  it("gives Qiskit's exact probabilities for every outcome of every circuit", () => {
    let worst = 0;
    for (const c of reference.circuits) {
      const run = runShor(c.N, c.a);
      expect([run.n, run.t, run.n + run.t]).toEqual([c.n, c.t, c.qubits]);
      expect(c.probabilities).toHaveLength(run.M);
      for (let y = 0; y < run.M; y++) worst = Math.max(worst, Math.abs(run.probabilities[y]! - c.probabilities[y]!));
    }
    expect(worst).toBeLessThan(TOLERANCE);
  });
});