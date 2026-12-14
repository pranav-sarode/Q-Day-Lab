import type { ChapterId } from '../chapters';
import { TERMS, type Term } from '../glossary';
import { FAQS, type Faq } from './knowledge';

/**
 * A small keyword search over the checked answers and the glossary, so most questions are answered instantly and
 * offline. Each document's words carry weights (its title counts most), scaled by how rare each word is.
 */
const STOP = new Set(
  'a an the is are was were be been being do does did of to in on for with and or but if then than that this these those it its as at by from what which who whom how why when where can could would should will shall may might must i you we they he she me my your our their about into over under again more most some any each other such only own same so very just also not no yes there here please tell explain mean means meaning define definition'.split(
    ' ',
  ),
);

/** Words people use for the same thing. */
const SYNONYMS: Record<string, string> = {
  kyber: 'ml-kem',
  mlkem: 'ml-kem',
  dilithium: 'ml-dsa',
  mldsa: 'ml-dsa',
  sphincs: 'slh-dsa',
  qday: 'q-day',
  quantum: 'quantum',
  qubits: 'qubit',
  lattices: 'lattice',
  factorise: 'factoring',
  factorize: 'factoring',
  factor: 'factoring',
  factors: 'factoring',
  dh: 'diffie-hellman',
  diffie: 'diffie-hellman',
  hellman: 'diffie-hellman',
  ecc: 'elliptic',
  ecdh: 'elliptic',
  rsa2048: 'rsa-2048',
  resistant: 'secure',
  hndl: 'harvest',
  shors: 'shor',
  grovers: 'grover',
  sha256: 'sha-256',
};

const GENERIC = new Set(['work', 'use', 'safe', 'secure', 'good', 'bad', 'help', 'thing', 'stuff', 'happen', 'mean']);

function stem(word: string): string {
  if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
  return word;
}

export function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/['\u2019]s\b/g, '')
    .replace(/[^a-z0-9\-\s]/g, ' ')
    .split(/\s+/)
    .map((w) => w.replace(/^-+|-+$/g, ''))
    .filter((w) => w.length > 0 && !STOP.has(w))
    .map((w) => SYNONYMS[w] ?? w)
    .map(stem);
}

type Doc = { kind: 'faq'; faq: Faq; weights: Map<string, number> } | { kind: 'term'; term: Term; weights: Map<string, number>; name: string };

function addAll(weights: Map<string, number>, text: string, w: number) {
  for (const t of tokens(text)) weights.set(t, (weights.get(t) ?? 0) + w);
}

let index: { docs: Doc[]; idf: Map<string, number> } | null = null;

function build() {
  const docs: Doc[] = [];
  for (const faq of FAQS) {
    const weights = new Map<string, number>();
    addAll(weights, faq.q, 3);
    addAll(weights, faq.keys, 2);
    addAll(weights, faq.a, 0.4);
    docs.push({ kind: 'faq', faq, weights });
  }
  for (const term of TERMS) {
    const weights = new Map<string, number>();
    addAll(weights, `${term.name} ${term.long ?? ''}`, 4);
    for (const t of tokens(term.id.replace(/-/g, ' '))) if (!weights.has(t)) weights.set(t, 4);
    addAll(weights, `${term.kid} ${term.precise}`, 0.35);
    docs.push({ kind: 'term', term, weights, name: term.name.toLowerCase() });
  }
  const df = new Map<string, number>();
  for (const d of docs) for (const t of d.weights.keys()) df.set(t, (df.get(t) ?? 0) + 1);
  const idf = new Map<string, number>();
  for (const [t, n] of df) idf.set(t, Math.log(1 + docs.length / n));
  return { docs, idf };
}

export type Hit = { doc: Doc; score: number };

/** The best matches for a question, best first. A small bonus favours answers about the chapter being read. */
export function search(question: string, chapter?: ChapterId, limit = 5): Hit[] {
  index ??= build();
  const q = tokens(question);
  if (q.length === 0) return [];
  const lower = ` ${question.toLowerCase()} `;
  // Too vague to answer without a model: "is it safe?", "how does it work?".
  if (q.every((t) => GENERIC.has(t))) return [];
  const asksWhy = /^\s*(why|how|when|where|does|do|is|are|can|should|will)\b/i.test(question);
  const definitional = !asksWhy && (q.length <= 2 || /^\s*(what('s| is| are)|define|explain|meaning of)\b/i.test(question));
  const hits: Hit[] = [];
  for (const doc of index.docs) {
    let score = 0;
    for (const t of q) {
      const w = doc.weights.get(t);
      if (w) score += w * (index.idf.get(t) ?? 1) * (GENERIC.has(t) ? 0.2 : 1);
    }
    if (score === 0) continue;
    // Asking about a term by its exact name ("what is LLL") should land on that term.
    if (definitional && doc.kind === 'term' && doc.name.length > 2 && lower.includes(` ${doc.name} `)) score *= 1.6;
    // Checked answers are written for people's actual questions, so they win close calls.
    if (doc.kind === 'faq') score *= chapter && doc.faq.chapter === chapter ? 1.3 : 1.15;
    // The very question a checked answer was written for.
    if (doc.kind === 'faq' && tokens(doc.faq.q).join(' ') === q.join(' ')) score *= 1.6;
    hits.push({ doc, score: score / Math.sqrt(q.length) });
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, limit);
}

/** A match good enough to answer with directly, without a model. */
export const CONFIDENT = 6;