import { useId, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDown, Play, Sparkles } from 'lucide-react';

/*
 * A room's way to its own film. Beside the room's title: an arrow in a ring. Pressing it scrolls down to the film card
 * in "Understand it". The ring is a progress ring: it fills as the page scrolls from the room towards the card and
 * empties again on the way back up. Once the title has scrolled away above, a small copy follows in the bottom-left
 * corner, until you scroll past the card; when the card is reached its ring is full and the arrow turns into a play
 * button that starts the film.
 */

type Snapshot = { progress: number; above: boolean; past: boolean; ready: boolean };
const listeners = new Set<() => void>();
let snapshot: Snapshot = { progress: 0, above: false, past: false, ready: false };
let frame = 0;

const filmCard = () => document.querySelector<HTMLElement>('[data-film-card]');
const headerHeight = () => document.querySelector('header')?.getBoundingClientRect().height ?? 0;

/** The scroll position that puts the card in the middle of the space below the sticky header. */
function goal(card: HTMLElement) {
  const box = card.getBoundingClientRect();
  const top = headerHeight();
  const room = window.innerHeight - top;
  return Math.max(1, box.top + window.scrollY - top - Math.max(16, (room - box.height) / 2));
}

const filmLink = () => document.querySelector<HTMLElement>('[data-film-link]');

/** Where the ring starts filling: the scroll position at which the room's own link sits halfway down the window. */
function start(link: HTMLElement | null) {
  if (!link) return 0;
  return Math.max(0, link.getBoundingClientRect().top + window.scrollY - window.innerHeight / 2);
}

function update() {
  frame = 0;
  const card = filmCard();
  const link = filmLink();
  let next: Snapshot = { progress: 0, above: false, past: false, ready: false };
  if (card) {
    const end = goal(card);
    const from = Math.min(start(link), end - 1);
    const raw = (window.scrollY - from) / (end - from);
    next = {
      progress: Math.round(Math.min(1, Math.max(0, raw)) * 500) / 500,
      // The corner copy only follows once the room's own link has gone up under the header, not while it is below.
      above: link ? link.getBoundingClientRect().bottom < headerHeight() : true,
      past: window.scrollY > end + card.offsetHeight + window.innerHeight * 0.35,
      ready: true,
    };
  }
  if (
    next.progress !== snapshot.progress ||
    next.above !== snapshot.above ||
    next.past !== snapshot.past ||
    next.ready !== snapshot.ready
  ) {
    snapshot = next;
    listeners.forEach((listener) => listener());
  }
}

const schedule = () => {
  if (!frame) frame = requestAnimationFrame(update);
};

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
  }
  schedule();
  // The card's section loads a moment after the room and grows as its pictures arrive, so look again shortly.
  const timers = [300, 1200, 3000].map((ms) => window.setTimeout(schedule, ms));
  return () => {
    timers.forEach((id) => window.clearTimeout(id));
    listeners.delete(listener);
    if (listeners.size === 0) {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    }
  };
}

const read = () => snapshot;

/** Scrolls the film card into the middle of the window, then puts focus on it (Enter plays it) and makes it glow. */
function goToFilm() {
  const card = filmCard();
  if (!card) return;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const target = goal(card);
  let done = false;
  const arrive = () => {
    if (done) return;
    done = true;
    window.removeEventListener('scrollend', arrive);
    card.focus({ preventScroll: true });
    if (!still) {
      card.animate([{ boxShadow: '0 0 0 0 rgb(94 231 242 / 0.75)' }, { boxShadow: '0 0 0 22px rgb(94 231 242 / 0)' }], {
        duration: 1100,
        easing: 'ease-out',
      });
    }
  };
  if (Math.abs(window.scrollY - target) < 4) return arrive();
  window.scrollTo({ top: target, behavior: still ? 'auto' : 'smooth' });
  if (still) return arrive();
  window.addEventListener('scrollend', arrive);
  window.setTimeout(arrive, 1800);
}

export function FilmLink() {
  const { progress, above, past, ready } = useSyncExternalStore(subscribe, read);
  const arrived = progress >= 0.98;
  const dock = ready && above && !past;
  return (
    <>
      <button
        type="button"
        data-film-link
        onClick={goToFilm}
        className="group inline-flex shrink-0 items-center gap-3 rounded-full py-1 pl-1 pr-1 text-text-2 transition-colors hover:text-text"
      >
        <Ring progress={progress} arrived={false} />
        <span className="hud-label">Watch the film</span>
        <span className="inline-flex items-center gap-1 rounded-full border border-quantum-2/40 bg-quantum-2/10 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.14em] text-quantum-2">
          <Sparkles className="size-3" aria-hidden="true" />
          Recommended
        </span>
      </button>
      {createPortal(
        <button
          type="button"
          inert={!dock}
          onClick={() => (arrived ? filmCard()?.click() : goToFilm())}
          className={`group fixed bottom-4 left-4 z-[58] inline-flex items-center gap-2.5 rounded-full border border-line/80 bg-surface/85 py-1 pl-1 pr-4 text-text shadow-[0_18px_44px_-18px_rgb(94_231_242/0.6)] backdrop-blur-md transition-[opacity,transform] duration-300 motion-reduce:transition-none ${
            dock ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-3 opacity-0'
          }`}
        >
          <Ring progress={progress} arrived={arrived} />
          <span className="hud-label">{arrived ? 'Play the film' : 'To the film'}</span>
        </button>,
        document.body,
      )}
    </>
  );
}

/** The arrow (or, once the card is reached, a play sign) inside a ring that fills with the scroll. */
function Ring({ progress, arrived }: { progress: number; arrived: boolean }) {
  const id = `film-ring-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const r = 18;
  const around = 2 * Math.PI * r;
  return (
    <span className="relative grid size-10 shrink-0 place-items-center rounded-full bg-white/[0.07] backdrop-blur-md transition-colors duration-300 group-hover:bg-white/[0.14]">
      <svg viewBox="0 0 40 40" className="absolute inset-0 size-full -rotate-90 overflow-visible" aria-hidden="true">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#8B7CFF" />
            <stop offset="1" stopColor="#5EE7F2" />
          </linearGradient>
        </defs>
        <circle cx="20" cy="20" r={r} fill="none" stroke="rgb(167 174 203 / 0.28)" strokeWidth="1.5" />
        <circle
          cx="20"
          cy="20"
          r={r}
          fill="none"
          stroke={`url(#${id})`}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeDasharray={around}
          strokeDashoffset={around * (1 - progress)}
          opacity={progress > 0.004 ? 1 : 0}
          style={arrived ? { filter: 'drop-shadow(0 0 4px rgb(94 231 242 / 0.8))' } : undefined}
        />
      </svg>
      {arrived ? (
        <Play className="relative size-4 translate-x-px fill-current text-text" aria-hidden="true" />
      ) : (
        <ArrowDown
          className="relative size-4 text-text transition-transform duration-300 group-hover:translate-y-0.5 motion-reduce:transition-none"
          aria-hidden="true"
        />
      )}
    </span>
  );
}