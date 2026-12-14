import { useSyncExternalStore } from 'react';
import { CHAPTERS, type ChapterId } from './chapters';

/**
 * The reader's progress through the book, kept in this browser only: the chapters they have opened, the furthest lab
 * step reached in each, the labs finished, and their best quiz score in each, which stamps the lab notebook. Stars,
 * XP and badges are all worked out from this (learn/game.ts), so there is nothing else to keep in step.
 */
export type QuizResult = { score: number; total: number; at: string };
export type Progress = {
  visited: ChapterId[];
  quizzes: Partial<Record<ChapterId, QuizResult>>;
  /** The furthest lab step reached in each chapter, counted from 0. */
  steps: Partial<Record<ChapterId, number>>;
  /** Chapters whose lab has been followed to its last step. */
  finished: ChapterId[];
  /** First answers to the "Predict first" questions, in the order they were given. */
  predictions: Prediction[];
  /** The hidden qubit of each room that has been found, and what it collapsed to. */
  qubits: { id: ChapterId; outcome: 0 | 1 }[];
};
export type Prediction = { key: string; right: boolean };

/** How many predictions in a row, up to the latest, were right. */
export function streakOf(list: Prediction[]): number {
  let n = 0;
  for (let i = list.length - 1; i >= 0 && list[i]!.right; i--) n++;
  return n;
}

const STORAGE_KEY = 'qday:progress';
const isChapterId = (value: unknown): value is ChapterId => CHAPTERS.some((c) => c.id === value);
const EMPTY: Progress = { visited: [], quizzes: {}, steps: {}, finished: [], predictions: [], qubits: [] };

function load(): Progress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { visited?: unknown; quizzes?: unknown; steps?: unknown; finished?: unknown; predictions?: unknown; qubits?: unknown };
      const visited = Array.isArray(parsed.visited) ? parsed.visited.filter(isChapterId) : [];
      const quizzes: Progress['quizzes'] = {};
      if (parsed.quizzes && typeof parsed.quizzes === 'object') {
        for (const [id, value] of Object.entries(parsed.quizzes as Record<string, unknown>)) {
          const r = value as Partial<QuizResult> | null;
          if (isChapterId(id) && r && typeof r.score === 'number' && typeof r.total === 'number' && typeof r.at === 'string') {
            quizzes[id] = { score: r.score, total: r.total, at: r.at };
          }
        }
      }
      const steps: Progress['steps'] = {};
      if (parsed.steps && typeof parsed.steps === 'object') {
        for (const [id, value] of Object.entries(parsed.steps as Record<string, unknown>)) {
          if (isChapterId(id) && typeof value === 'number' && Number.isInteger(value) && value >= 0) steps[id] = value;
        }
      }
      const finished = Array.isArray(parsed.finished) ? parsed.finished.filter(isChapterId) : [];
      const predictions = Array.isArray(parsed.predictions)
        ? (parsed.predictions as unknown[]).filter(
            (x): x is Prediction => !!x && typeof (x as Prediction).key === 'string' && typeof (x as Prediction).right === 'boolean',
          )
        : [];
      const qubits = Array.isArray(parsed.qubits)
        ? (parsed.qubits as unknown[]).filter(
            (x): x is { id: ChapterId; outcome: 0 | 1 } =>
              !!x && isChapterId((x as { id: unknown }).id) && [0, 1].includes((x as { outcome: number }).outcome),
          )
        : [];
      return { visited, quizzes, steps, finished, predictions, qubits };
    }
  } catch {
    // Unreadable or blocked storage: start fresh.
  }
  return EMPTY;
}

let state: Progress = typeof window === 'undefined' ? EMPTY : load();
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Progress still counts for this visit.
  }
}

function onStorage(event: StorageEvent) {
  if (event.key !== STORAGE_KEY) return;
  state = load();
  emit();
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) window.addEventListener('storage', onStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener('storage', onStorage);
  };
}

export function markVisited(id: ChapterId) {
  if (state.visited.includes(id)) return;
  state = { ...state, visited: [...state.visited, id] };
  save();
  emit();
}

/** Keeps the best score for the chapter; the first full attempt stamps the notebook. */
export function recordQuiz(id: ChapterId, score: number, total: number) {
  const best = state.quizzes[id];
  if (best && best.score >= score) return;
  state = { ...state, quizzes: { ...state.quizzes, [id]: { score, total, at: new Date().toISOString() } } };
  save();
  emit();
  if (score === total) window.dispatchEvent(new CustomEvent<ChapterId>('qday:perfect', { detail: id }));
}

/** The first answer to a "Predict first" question counts; later changes of mind do not. */
export function recordPrediction(key: string, right: boolean) {
  if (state.predictions.some((p) => p.key === key)) return;
  state = { ...state, predictions: [...state.predictions, { key, right }] };
  save();
  emit();
  window.dispatchEvent(new CustomEvent('qday:predicted', { detail: { right, streak: streakOf(state.predictions) } }));
}

/** A room's hidden qubit was measured. */
export function findQubit(id: ChapterId, outcome: 0 | 1) {
  if (state.qubits.some((q) => q.id === id)) return;
  state = { ...state, qubits: [...state.qubits, { id, outcome }] };
  save();
  emit();
  window.dispatchEvent(new CustomEvent('qday:qubit', { detail: { id, outcome, found: state.qubits.length } }));
}

/** The lab of a chapter is at step `index` of `total`. Keeps the furthest step; the last step finishes the lab. */
export function markStep(id: ChapterId, index: number, total: number) {
  const before = state.steps[id] ?? -1;
  const finishes = total > 0 && index >= total - 1 && !state.finished.includes(id);
  if (index <= before && !finishes) return;
  state = {
    ...state,
    steps: { ...state.steps, [id]: Math.max(before, index) },
    finished: finishes ? [...state.finished, id] : state.finished,
  };
  save();
  emit();
  if (finishes) window.dispatchEvent(new CustomEvent<ChapterId>('qday:finished', { detail: id }));
}

export function resetProgress() {
  state = EMPTY;
  save();
  emit();
}

export function useProgress(): Progress {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => state,
  );
}