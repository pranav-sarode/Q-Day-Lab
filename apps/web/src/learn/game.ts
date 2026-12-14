import { CHAPTERS, type Chapter, type ChapterId } from './chapters';
import type { Progress } from './progress';

/**
 * The game layer, worked out from the reader's progress (progress.ts) and nothing else: a status and up to three
 * stars per room, XP, a rank and a badge for each finished room.
 *
 * Stars: one for following the lab to its last step (for the Grover interlude, which has no lab steps, for opening
 * it), one for taking the room's quiz, one for getting every answer right.
 */

export const BADGES: Record<ChapterId, { name: string; text: string }> = {
  threat: { name: 'Harvest Spotter', text: 'Data sent today can be recorded and opened on Q-Day.' },
  shor: { name: 'Period Finder', text: "Shor's algorithm turns a hidden period into factors." },
  grover: { name: 'Square-Root Searcher', text: 'Grover only halves the exponent, so AES-256 stands.' },
  lattice: { name: 'Basis Shortener', text: 'A good basis finds the shortest vector; a bad one hides it.' },
  attack: { name: 'Cliff Finder', text: 'The lattice attack wins on toy sizes, then stops.' },
  kyber: { name: 'Glass Box Engineer', text: 'ML-KEM-768, step by step, from key generation to the shared key.' },
  proof: { name: 'Vector Verifier', text: "Our ML-KEM against all 240 of NIST's test vectors." },
};

export type Status = 'new' | 'open' | 'done';

export function statusOf(p: Progress, id: ChapterId): Status {
  if (p.finished.includes(id) || p.quizzes[id]) return 'done';
  return p.visited.includes(id) ? 'open' : 'new';
}

export function starsOf(p: Progress, id: ChapterId): number {
  let stars = p.finished.includes(id) || (id === 'grover' && p.visited.includes(id)) ? 1 : 0;
  const quiz = p.quizzes[id];
  if (quiz) stars += quiz.score === quiz.total ? 2 : 1;
  return stars;
}

/**
 * XP: 10 for opening a room, 5 for each lab step reached, 50 for finishing a lab, 15 per right quiz answer and 25 for
 * a perfect quiz, 10 per right prediction (20 from the third right in a row: the streak doubles it), and 20 for each
 * hidden qubit found.
 */
export function xpOf(p: Progress): number {
  let xp = 10 * p.visited.length + 50 * p.finished.length + 20 * p.qubits.length;
  let run = 0;
  for (const guess of p.predictions) {
    run = guess.right ? run + 1 : 0;
    if (guess.right) xp += run >= 3 ? 20 : 10;
  }
  for (const step of Object.values(p.steps)) xp += 5 * ((step ?? -1) + 1);
  for (const quiz of Object.values(p.quizzes)) if (quiz) xp += 15 * quiz.score + (quiz.score === quiz.total ? 25 : 0);
  return xp;
}

export const RANKS = [
  { min: 0, name: 'Quantum Apprentice' },
  { min: 300, name: 'Cryptanalyst' },
  { min: 700, name: 'Quantum-Safe Architect' },
] as const;

export function rankOf(xp: number) {
  let rank: (typeof RANKS)[number] = RANKS[0];
  for (const r of RANKS) if (xp >= r.min) rank = r;
  const next = RANKS.find((r) => r.min > xp);
  return { name: rank.name, next: next ? { name: next.name, at: next.min } : null };
}

export const roomsDone = (p: Progress) => CHAPTERS.filter((c) => statusOf(p, c.id) === 'done').length;

export const chapterLabel = (c: Chapter) => (c.kind === 'interlude' ? `Interlude \u00b7 ${c.name}` : `Room ${c.code} \u00b7 ${c.name}`);

/** Where "Next" goes after a room: the next chapter, and after the last one the side-by-side page. */
export function nextAfter(id: ChapterId): { to: string; label: string } {
  const at = CHAPTERS.findIndex((c) => c.id === id);
  const next = CHAPTERS[at + 1];
  return next ? { to: next.path, label: chapterLabel(next) } : { to: '/versus', label: 'Shor vs noise, side by side' };
}