import { CHAPTERS, type Chapter, chapterAt, roomHref } from '../chapters';

/** Everywhere Q can take you, in the order of the book, with the words people use for each place. */
export type Place = { id: string; label: string; short: string; to: string; code: string; accent: string; words: string[] };

const WORDS: Record<string, string[]> = {
  threat: ['threat', 'room 0', 'room 00', 'room zero', 'home', 'start', 'beginning', 'landing', 'harvest', 'hndl', 'first room'],
  shor: ['shor', 'shors', 'room 1', 'room 01', 'room one', 'factoring', 'rsa', 'period'],
  grover: ['grover', 'grovers', 'aes', 'interlude', 'search'],
  lattice: ['lattice', 'lattices', 'room 2', 'room 02', 'room two', 'gauss', 'shortest vector'],
  attack: ['attack', 'room 3', 'room 03', 'room three', 'lll', 'lwe attack', 'break'],
  kyber: ['kyber', 'glass box', 'glassbox', 'room 4', 'room 04', 'room four', 'ml-kem', 'mlkem', 'ml kem', 'encapsulation'],
  proof: ['proof', 'room 5', 'room 05', 'room five', 'test vectors', 'vectors', 'nist', 'acvp'],
};

export const PLACES: Place[] = [
  ...CHAPTERS.map((c: Chapter) => ({
    id: c.id,
    label: c.kind === 'interlude' ? `Interlude \u00b7 ${c.name}` : `Room ${c.code} \u00b7 ${c.name}`,
    short: c.name,
    to: roomHref(c),
    code: c.code,
    accent: c.accent,
    words: WORDS[c.id] ?? [c.id],
  })),
  {
    id: 'playground',
    label: 'Qubit playground',
    short: 'Playground',
    to: '/playground',
    code: 'Q',
    accent: 'text-quantum-2',
    words: ['playground', 'circuit', 'circuits', 'gates', 'build a circuit', 'qiskit'],
  },
  {
    id: 'spatial',
    label: 'Spatial lab \u00b7 3D, AR, VR',
    short: 'Spatial lab',
    to: '/spatial',
    code: '3D',
    accent: 'text-lattice',
    words: ['spatial', '3d', 'three d', 'ar', 'vr', 'augmented reality', 'virtual reality', 'headset', 'bloch sphere', 'bloch'],
  },
  {
    id: 'versus',
    label: 'Shor vs noise \u00b7 side by side',
    short: 'Shor vs noise',
    to: '/versus',
    code: 'VS',
    accent: 'text-quantum-2',
    words: ['versus', 'vs', 'shor vs noise', 'shor vs lattice', 'shor vs lwe', 'compare', 'comparison', 'side by side', 'period and noise', 'track 4'],
  },
  { id: 'glossary', label: 'Glossary', short: 'Glossary', to: '/glossary', code: 'Aa', accent: 'text-text-2', words: ['glossary', 'dictionary', 'words', 'terms'] },
  { id: 'notebook', label: 'Lab notebook', short: 'Notebook', to: '/notebook', code: 'NB', accent: 'text-text-2', words: ['notebook', 'my progress', 'progress', 'stamps'] },
];

/** The reading order used for "next" and "back". */
const ORDER = ['threat', 'shor', 'grover', 'lattice', 'attack', 'versus', 'kyber', 'proof', 'playground', 'spatial'];

export function placeAt(pathname: string): Place | undefined {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return PLACES.find((p) => p.to === path);
}

export function stepFrom(pathname: string, dir: 1 | -1): Place | undefined {
  const here = placeAt(pathname);
  const at = here ? ORDER.indexOf(here.id) : -1;
  const next = at < 0 ? (dir > 0 ? 0 : -1) : at + dir;
  return next >= 0 && next < ORDER.length ? PLACES.find((p) => p.id === ORDER[next]) : undefined;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The place named in some text: the longest matching word wins, so "lattice attack" goes to the Attack Lab. */
export function findPlace(text: string): Place | undefined {
  const t = ` ${text.toLowerCase().replace(/[\u2019']/g, '').replace(/[^a-z0-9- ]+/g, ' ')} `;
  let best: Place | undefined;
  let bestLen = 0;
  for (const place of PLACES) {
    for (const word of place.words) {
      if (word.length > bestLen && new RegExp(`(^|[^a-z0-9])${escape(word)}([^a-z0-9]|$)`).test(t)) {
        best = place;
        bestLen = word.length;
      }
    }
  }
  return best;
}

export type NavIntent =
  | { kind: 'place'; place: Place }
  | { kind: 'next' }
  | { kind: 'previous' }
  | { kind: 'tour' }
  | { kind: 'film' }
  | { kind: 'map' }
  | { kind: 'walkthrough' }
  | { kind: 'where' };

const GO = /^(?:please\s+|can you\s+|could you\s+)?(?:take me to|take me|go to|go|open|show me|bring me to|navigate to|jump to|lets go to|let us go to|i want to go to|i want to see|how do i get to|where is|wheres|visit)\s+(?:the\s+)?(.+)$/;

/** Navigation requests Q understands without a model: places, next and back, the tour, this room's film, the map. */
export function navIntent(text: string): NavIntent | null {
  const t = text
    .trim()
    .toLowerCase()
    .replace(/[\u2019']/g, '')
    .replace(/[.!?]+$/, '')
    .trim();
  if (!t) return null;
  if (/^(start|take|begin|do|give me|show me)( me)?( on)? (the |a )?(guided |quick |2-minute |two-minute )?tour$|^tour$/.test(t)) return { kind: 'tour' };
  if (/^(next|next room|next chapter|go next|whats next|where next|what next|continue|keep going|onwards?|next page)$/.test(t)) return { kind: 'next' };
  if (/^(back|go back|previous|previous room|previous chapter|last room|previous page)$/.test(t)) return { kind: 'previous' };
  if (/^(play|watch|show|start|open)( me)? (the |this )?(rooms |chapters )?(film|movie|video)( for this (room|chapter|page))?$/.test(t)) return { kind: 'film' };
  if (/(walk ?through|video tour|intro video|overview video|demo video|full video|whole video|2-minute video|two-minute video)/.test(t)) return { kind: 'walkthrough' };
  if (/^(map|menu|rooms|all rooms|places|where can i go|what can i do here|show me around|list (the )?rooms|show (me )?(all )?(the )?rooms|help me navigate|navigate)$/.test(t)) return { kind: 'map' };
  if (/^(where am i|what is this page|what page is this)$/.test(t)) return { kind: 'where' };
  const m = GO.exec(t);
  if (m) {
    const place = findPlace(m[1]!);
    if (place) return { kind: 'place', place };
  }
  return null;
}

/** The chapter on a page, for "play the film". */
export const chapterOf = chapterAt;