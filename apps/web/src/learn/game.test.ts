import { describe, expect, it } from 'vitest';
import { CHAPTERS } from './chapters';
import { BADGES, nextAfter, rankOf, roomsDone, starsOf, statusOf, xpOf } from './game';
import type { Progress } from './progress';

const empty: Progress = { visited: [], quizzes: {}, steps: {}, finished: [], predictions: [], qubits: [] };
const at = '2026-12-14T12:00:00.000Z';

describe('the game layer', () => {
  it('starts every room new, with no stars and no XP', () => {
    for (const c of CHAPTERS) {
      expect(statusOf(empty, c.id)).toBe('new');
      expect(starsOf(empty, c.id)).toBe(0);
    }
    expect(xpOf(empty)).toBe(0);
    expect(rankOf(0).name).toBe('Quantum Apprentice');
  });

  it('gives a star for the end of the lab, one for the quiz and one for a perfect quiz', () => {
    const p: Progress = {
      ...empty,
      visited: ['shor', 'lattice'],
      steps: { shor: 6, lattice: 2 },
      finished: ['shor'],
      quizzes: { shor: { score: 3, total: 3, at }, lattice: { score: 2, total: 3, at } },
    };
    expect(starsOf(p, 'shor')).toBe(3);
    expect(starsOf(p, 'lattice')).toBe(1);
    expect(statusOf(p, 'lattice')).toBe('done');
    expect(statusOf(p, 'kyber')).toBe('new');
    expect(roomsDone(p)).toBe(2);
    // 2 rooms opened, 7 + 3 steps, 1 lab finished, 5 right answers, 1 perfect quiz.
    expect(xpOf(p)).toBe(20 + 50 + 50 + 75 + 25);
  });

  it('the interlude, which has no lab steps, earns its first star by being opened', () => {
    expect(starsOf({ ...empty, visited: ['grover'] }, 'grover')).toBe(1);
  });

  it('a streak of right predictions doubles their XP from the third in a row, and hidden qubits add 20 each', () => {
    const guesses = [true, true, true, true, false, true].map((right, i) => ({ key: `q${i}`, right }));
    expect(xpOf({ ...empty, predictions: guesses })).toBe(10 + 10 + 20 + 20 + 0 + 10);
    expect(xpOf({ ...empty, qubits: [{ id: 'shor', outcome: 1 }] })).toBe(20);
  });

  it('ranks rise with XP and say how far the next one is', () => {
    expect(rankOf(299)).toEqual({ name: 'Quantum Apprentice', next: { name: 'Cryptanalyst', at: 300 } });
    expect(rankOf(300).name).toBe('Cryptanalyst');
    expect(rankOf(5000)).toEqual({ name: 'Quantum-Safe Architect', next: null });
  });

  it('every chapter has a badge, and Next walks the book to the side-by-side page', () => {
    for (const c of CHAPTERS) expect(BADGES[c.id].name.length).toBeGreaterThan(0);
    expect(nextAfter('threat').to).toBe(CHAPTERS[1]!.path);
    expect(nextAfter('proof').to).toBe('/versus');
  });
});