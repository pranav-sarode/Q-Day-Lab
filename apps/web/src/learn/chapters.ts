import { ROOMS, type Room } from '../rooms';

/**
 * The site as a book: Room 00 to Room 05, with Grover as an interlude between Shor (which breaks public keys) and the
 * lattice rooms (which replace them). Navigation, progress and every "show me" link go through this list.
 */
export type ChapterId = 'threat' | 'shor' | 'grover' | 'lattice' | 'attack' | 'kyber' | 'proof';

export type Chapter = {
  id: ChapterId;
  code: string;
  kind: 'room' | 'interlude';
  path: string;
  name: string;
  status: string;
  tagline: string;
  /** The one question the chapter answers, in plain words. */
  question: string;
  accent: string;
  dot: string;
};

function fromRoom(id: ChapterId, code: string, question: string): Chapter {
  const room: Room | undefined = ROOMS.find((r) => r.code === code);
  if (!room) throw new Error(`No room ${code}`);
  return {
    id,
    code,
    kind: 'room',
    path: `/${room.slug}`,
    name: room.name,
    status: room.status,
    tagline: room.tagline,
    question,
    accent: room.accent,
    dot: room.dot,
  };
}

export const CHAPTERS: Chapter[] = [
  fromRoom('threat', '00', 'Can data sent today be read once a quantum computer exists?'),
  fromRoom('shor', '01', 'How would a quantum computer break RSA and Diffie-Hellman?'),
  {
    id: 'grover',
    code: 'G',
    kind: 'interlude',
    path: '/grover',
    name: 'Grover',
    status: 'Interlude \u00b7 amplitude amplification',
    tagline: 'Why Q-Day goes after the key exchange and leaves AES-256 standing.',
    question: 'Why does AES survive a quantum computer?',
    accent: 'text-quantum-2',
    dot: 'bg-quantum-2',
  },
  fromRoom('lattice', '02', 'What kind of maths replaces factoring and discrete logarithms?'),
  fromRoom('attack', '03', 'Can a lattice attack break a toy key, and where does it stop?'),
  fromRoom('kyber', '04', 'What happens inside ML-KEM-768, step by step?'),
  fromRoom('proof', '05', 'How do we know our ML-KEM is correct?'),
];

export function chapterById(id: ChapterId): Chapter {
  const chapter = CHAPTERS.find((c) => c.id === id);
  if (!chapter) throw new Error(`No chapter ${id}`);
  return chapter;
}

export function chapterAt(pathname: string): Chapter | undefined {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return CHAPTERS.find((c) => c.path === path);
}

/** Where a link to a room goes. Room 00 shares the home page with the hero, so its links open its lab, not the hero. */
export const roomHref = (c: Chapter) => (c.path === '/' ? '/#lab' : c.path);

/** A link into a chapter's lab, at a step (numbered from 1, as on screen) with optional settings. */
export function labHref(id: ChapterId, step?: number, params: Record<string, string | number> = {}): string {
  const query = new URLSearchParams();
  if (step !== undefined) query.set('step', String(step));
  for (const [key, value] of Object.entries(params)) query.set(key, String(value));
  const search = query.toString();
  return `${chapterById(id).path}${search ? `?${search}` : ''}#lab`;
}