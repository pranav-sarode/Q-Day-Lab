import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { registerSizes } from '../src/shor';

/** Written by quantum/shor15_circuit.py and quantum/shor15_noise.py; Shor Lab's step 07 shows them. */
type Shor15 = { N: number; a: number; qubits: number; counting: number; work: number; ideal: number[] };
type Circuit = { id: string; qubits: number; twoQubitGates: number; noErrorChance: number; ideal: number[]; counts: number[]; inPeaks: number };
type Textbook = { N: number; a: number; qubits: number; twoQubitGates: number; noErrorChance: number };
type Hardware = { shots: number; peaks: number[]; circuits: Circuit[]; textbook: Textbook[] };

const read = <T>(path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8')) as T;
const shor15 = read<Shor15>('../../../apps/web/src/data/qiskit-shor15.json');
const hardware = read<Hardware>('../../../apps/web/src/data/qiskit-hardware.json');
const TOLERANCE = 1e-12;

describe('Shor Lab step 07: the 7-qubit circuit for N = 15', () => {
  it('finds period 4: probability 1/4 on each of y = 0, 2, 4, 6 and nothing else', () => {
    expect([shor15.N, shor15.a, shor15.qubits]).toEqual([15, 7, shor15.counting + shor15.work]);
    const M = 2 ** shor15.counting;
    // 7 has order 4 mod 15, and 4 divides M = 8, so the peaks are exact: 1/4 at every multiple of M / 4.
    const expected = Array.from({ length: M }, (_, y) => (y % (M / 4) === 0 ? 1 / 4 : 0));
    shor15.ideal.forEach((p, y) => expect(Math.abs(p - expected[y]!)).toBeLessThan(TOLERANCE));
  });

  it('the decoy has the same ideal output, and every noisy run adds up', () => {
    expect(hardware.circuits.map((c) => c.id)).toEqual(['shor', 'decoy']);
    expect(hardware.peaks).toEqual([0, 2, 4, 6]);
    for (const c of hardware.circuits) {
      c.ideal.forEach((p, y) => expect(Math.abs(p - shor15.ideal[y]!)).toBeLessThan(TOLERANCE));
      expect(c.counts).toHaveLength(8);
      expect(c.counts.reduce((s, n) => s + n, 0)).toBe(hardware.shots);
      const onPeaks = hardware.peaks.reduce((s, y) => s + c.counts[y]!, 0) / hardware.shots;
      expect(c.inPeaks).toBeCloseTo(onPeaks, 4);
      expect(c.noErrorChance).toBeGreaterThan(0);
      expect(c.noErrorChance).toBeLessThanOrEqual(1);
    }
    expect(hardware.circuits[0]!.qubits).toBe(shor15.qubits);
  });

  it('the textbook circuits are the ones the lab simulates, and cost more the bigger they get', () => {
    expect(hardware.textbook.map((t) => [t.N, t.a])).toEqual([
      [15, 7],
      [21, 2],
    ]);
    for (const t of hardware.textbook) expect(t.qubits).toBe(registerSizes(t.N).qubits);
    const [seven] = hardware.circuits;
    const [n15, n21] = hardware.textbook;
    expect(seven!.twoQubitGates).toBeLessThan(n15!.twoQubitGates);
    expect(n15!.twoQubitGates).toBeLessThan(n21!.twoQubitGates);
    expect(seven!.noErrorChance).toBeGreaterThan(n15!.noErrorChance);
    expect(n15!.noErrorChance).toBeGreaterThan(n21!.noErrorChance);
  });
});