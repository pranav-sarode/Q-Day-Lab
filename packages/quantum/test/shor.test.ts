import { describe, expect, it } from 'vitest';
import { multiplicativeOrder } from '../src/numbers';
import { inverseQft, registerSizes, runShor } from '../src/shor';

/** P(y) from the closed form: each slice is a comb with spacing r, so only its length L changes the sum. */
function closedForm(N: number, a: number): Float64Array {
  const { M } = registerSizes(N);
  const r = multiplicativeOrder(a, N);
  const P = new Float64Array(M);
  for (let y = 0; y < M; y++) {
    let total = 0;
    for (let x0 = 0; x0 < r; x0++) {
      const L = Math.ceil((M - x0) / r);
      let re = 0;
      let im = 0;
      for (let j = 0; j < L; j++) {
        const angle = (-2 * Math.PI * ((r * y * j) % M)) / M;
        re += Math.cos(angle);
        im += Math.sin(angle);
      }
      total += re * re + im * im;
    }
    P[y] = total / (M * M);
  }
  return P;
}

describe('Shor period finding, simulated exactly', () => {
  it('sizes the registers: 12, 15, 18 and 21 qubits', () => {
    expect(registerSizes(15)).toMatchObject({ n: 4, t: 8, qubits: 12, M: 256 });
    expect(registerSizes(21)).toMatchObject({ n: 5, t: 10, qubits: 15, M: 1024 });
    expect(registerSizes(35)).toMatchObject({ qubits: 18, bytes: 4 * 2 ** 20 });
    expect(registerSizes(77)).toMatchObject({ qubits: 21, bytes: 32 * 2 ** 20 });
  });

  it('keeps the state normalized: the probabilities sum to 1', () => {
    for (const [N, a] of [
      [15, 7],
      [21, 2],
    ]) {
      const total = runShor(N, a).probabilities.reduce((s, p) => s + p, 0);
      expect(Math.abs(total - 1)).toBeLessThan(1e-12);
    }
  });

  it('N = 15, a = 7: four equal peaks of 1/4 at 0, 64, 128 and 192', () => {
    const P = runShor(15, 7).probabilities;
    for (let y = 0; y < 256; y++) {
      const expected = y % 64 === 0 ? 0.25 : 0;
      expect(Math.abs(P[y] - expected)).toBeLessThan(1e-12);
    }
  });

  it('N = 21, a = 2: matches the closed-form probabilities', () => {
    const P = runShor(21, 2).probabilities;
    const Q = closedForm(21, 2);
    let worst = 0;
    for (let y = 0; y < P.length; y++) worst = Math.max(worst, Math.abs(P[y] - Q[y]));
    expect(worst).toBeLessThan(1e-12);
  });

  it('N = 21, a = 2: the six most likely outcomes sit next to multiples of 1024 / 6', () => {
    const P = runShor(21, 2).probabilities;
    const top = Array.from(P.keys())
      .sort((i, j) => P[j] - P[i])
      .slice(0, 6)
      .sort((i, j) => i - j);
    expect(top).toEqual([0, 171, 341, 512, 683, 853]);
  });

  it('finds the orbit by simulation, and its length is the classical period', () => {
    expect(runShor(21, 2).orbit).toEqual([1, 2, 4, 8, 16, 11]);
    expect(runShor(35, 2).orbit.length).toBe(multiplicativeOrder(2, 35));
  });

  it('inverse QFT turns a basis state into an even spread with the textbook phases', () => {
    const M = 64;
    const re = new Float64Array(M);
    const im = new Float64Array(M);
    re[3] = 1;
    inverseQft(re, im);
    for (let y = 0; y < M; y++) {
      const angle = (-2 * Math.PI * 3 * y) / M;
      expect(Math.abs(re[y] - Math.cos(angle) / 8)).toBeLessThan(1e-12);
      expect(Math.abs(im[y] - Math.sin(angle) / 8)).toBeLessThan(1e-12);
    }
  });
});