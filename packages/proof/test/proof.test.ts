import { describe, expect, it } from 'vitest';
import { crossCheck } from '../src/crosscheck';
import { loadVectors, runVector, verifyFiles } from '../src/vectors';

/** Deterministic bytes, so the cross-check test replays exactly. */
function seeded(seed: number): (n: number) => Uint8Array {
  let s = seed >>> 0;
  return (n) =>
    Uint8Array.from({ length: n }, () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s >>> 24;
    });
}

describe('Proof Room engine', () => {
  it("loads NIST's 240 cases: 75 keyGen, 75 encapsulation, 30 decapsulation and 60 key checks", () => {
    const cases = loadVectors();
    expect(cases).toHaveLength(240);
    const count = (kind: string) => cases.filter((c) => c.kind === kind).length;
    expect(['keyGen', 'encapsulation', 'decapsulation', 'encapsulationKeyCheck', 'decapsulationKeyCheck'].map(count)).toEqual([
      75, 75, 30, 30, 30,
    ]);
    expect(['ML-KEM-512', 'ML-KEM-768', 'ML-KEM-1024'].map((n) => cases.filter((c) => c.parameterSet === n).length)).toEqual([
      80, 80, 80,
    ]);
  });

  it('passes all 240, comparing every output NIST publishes', () => {
    const results = loadVectors().map(runVector);
    expect(results.filter((r) => !r.passed)).toEqual([]);
    expect(results.reduce((n, r) => n + r.checks.length, 0)).toBe(75 * 2 + 75 * 2 + 30 * 2 + 60);
  });

  it("matches the pinned SHA-256 of NIST's files, hashed by the runtime's own Web Crypto", async () => {
    expect((await verifyFiles()).map((f) => f.ok)).toEqual([true, true]);
  });

  it('catches tampering: one changed hex digit or one flipped verdict fails the case', () => {
    const cases = loadVectors();
    const keyGen = cases.find((c) => c.kind === 'keyGen')!;
    const ek = keyGen.data.ek!;
    const changed = (ek[0] === '0' ? '1' : '0') + ek.slice(1);
    const tampered = runVector({ ...keyGen, data: { ...keyGen.data, ek: changed } });
    expect(tampered.passed).toBe(false);
    expect(tampered.checks).toEqual([
      { label: 'ek', ok: false },
      { label: 'dk', ok: true },
    ]);
    const check = cases.find((c) => c.kind === 'encapsulationKeyCheck')!;
    expect(runVector({ ...check, data: { ...check.data, testPassed: !check.data.testPassed } }).passed).toBe(false);
  });

  it('agrees byte for byte with noble, an independent implementation, in both directions', () => {
    const results = crossCheck(2, seeded(7));
    expect(results).toHaveLength(3 * 2 * 3);
    expect(results.filter((r) => !r.ok)).toEqual([]);
  });
});