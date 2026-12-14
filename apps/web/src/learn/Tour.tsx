import { type CSSProperties, useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import { RichText } from './RichText';

type Stop = {
  /** Where the stop lives: a path with any query and hash, as a link would carry it. */
  to: string;
  /** What to light up: a CSS selector, tried until it appears. */
  target: string;
  title: string;
  text: string;
};

/**
 * The judge's tour: a dozen stops across every chapter, about two minutes. Start it from the landing page, with the
 * t key, or with a link ending in ?tour=1 (?tour=5 starts at stop 5). The dim layer lets clicks through, so every
 * stop can be tried on the spot.
 */
export const TOUR: Stop[] = [
  {
    to: '/',
    target: 'main h1',
    title: 'Welcome to Q-Day Lab',
    text: 'Two minutes, every room. Use Next, or press Esc to leave any time. Everything you will see runs in your browser.',
  },
  {
    to: '/',
    target: 'main button.cursor-help',
    title: 'Underlined words explain themselves',
    text: 'Hover or tap any dotted word for a short card, as simple or as precise as you like. 126 terms, all in the glossary.',
  },
  {
    to: '/',
    target: '[data-tour="level"]',
    title: 'Pick your level',
    text: 'Open the Level menu: Simple, Standard or Expert. Word cards and every "Understand it" section change with it.',
  },
  {
    to: '/?step=1#lab',
    target: '#lab',
    title: 'Room 00 \u00b7 The threat',
    text: 'One message sealed two ways: lane 1 with Diffie-Hellman alone, lane 2 also with ML-KEM-768. Real AES-256-GCM boxes.',
  },
  {
    to: '/?step=4#lab',
    target: '#lab',
    title: 'Q-Day, at toy size',
    text: 'A 32-bit Diffie-Hellman key falls to baby-step giant-step in milliseconds, standing in for Shor. Lane 1 opens; lane 2 stays sealed.',
  },
  {
    to: '/#understand',
    target: '#understand',
    title: 'Every chapter explains itself',
    text: 'Animations you can pause and scrub, a film of the whole chapter, a prediction, a break-it-yourself challenge and a 3-question quiz that stamps your notebook.',
  },
  {
    to: '/shor?step=4&N=15&a=7#lab',
    target: '#lab',
    title: 'Room 01 \u00b7 Shor Lab',
    text: 'Period finding on a statevector simulator: predict the peaks, measure, and watch 15 become 3 \u00d7 5.',
  },
  {
    to: '/grover?keys=16&key=5&steps=3#lab',
    target: '#lab',
    title: 'Interlude \u00b7 Grover',
    text: 'Amplitude amplification, round by round. A square-root speed-up still leaves AES-256 about 2^128 steps.',
  },
  {
    to: '/lattice?step=1#lab',
    target: '#lab',
    title: 'Room 02 \u00b7 Lattice Lab',
    text: 'Drag the basis arrows. In 2D, Gauss reduction finds the shortest vector exactly; in 768 dimensions nobody can.',
  },
  {
    to: '/attack?step=6#lab',
    target: '#lab',
    title: 'Room 03 \u00b7 Attack Lab',
    text: 'A real LLL attack breaks toy LWE up to n = 64, then falls off a cliff. ML-KEM-768 sits far beyond it.',
  },
  {
    to: '/versus',
    target: 'section[aria-labelledby=vs-noise]',
    title: 'Shor vs noise',
    text: 'Track 4 in one screen: the QFT finds the period that hides RSA, while a little noise turns elimination into garbage. Switch the noise off and on.',
  },
  {
    to: '/kyber?step=3#lab',
    target: '#lab',
    title: 'Room 04 \u00b7 Kyber Glass Box',
    text: 'Real ML-KEM-768, step by step. Flip a bit of the ciphertext and watch implicit rejection hand back a random key.',
  },
  {
    to: '/proof#lab',
    target: '#lab',
    title: 'Room 05 \u00b7 Proof Room',
    text: "All 240 of NIST's ACVP test vectors, run in your browser, plus cross-checks with independent code.",
  },
  {
    to: '/spatial',
    target: 'section[aria-labelledby=sp-lattice]',
    title: 'Spatial lab',
    text: 'A lattice and a qubit in 3D: spin them, run LLL, turn the qubit with gates. On a phone, put them on your desk in AR; in a headset, step inside.',
  },
  {
    to: '/playground?preset=bell',
    target: 'section[aria-labelledby=pg-build]',
    title: 'Qubit playground',
    text: 'Build your own circuit on up to four qubits and watch every amplitude and Bloch sphere change. The engine matches Qiskit to within 10^-12, and the circuit comes out as a Qiskit program.',
  },
  {
    to: '/notebook',
    target: 'main h1',
    title: 'Your lab notebook',
    text: 'Opened chapters and quiz stamps, kept in this browser. That is the tour: [ and ] turn the pages, ? lists every shortcut, and Q, bottom right, answers questions and takes you anywhere.',
  },
];

type Rect = { top: number; left: number; width: number; height: number };

function visibleRect(el: Element): Rect | null {
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  return { top: r.top, left: r.left, width: r.width, height: r.height };
}

export function Tour() {
  const navigate = useNavigate();
  const location = useLocation();
  const [index, setIndex] = useState<number | null>(null);
  const [rect, setRect] = useState<Rect | null>(null);
  const [found, setFound] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const titleId = useId();

  // ?tour=1 (or any stop number) starts the tour.
  useEffect(() => {
    const raw = new URLSearchParams(location.search).get('tour');
    if (raw === null) return;
    const n = Number.parseInt(raw, 10);
    setIndex(Number.isFinite(n) && n >= 1 && n <= TOUR.length ? n - 1 : 0);
  }, [location.search]);

  const stop = index === null ? null : TOUR[index]!;

  // Go to the stop's page, then wait for its target to appear.
  useEffect(() => {
    if (!stop) return;
    setFound(false);
    setRect(null);
    navigate(stop.to);
    let tries = 0;
    let timer = 0;
    const look = () => {
      const el = document.querySelector(stop.target);
      if (el && visibleRect(el)) {
        setFound(true);
        return;
      }
      if (++tries < 80) timer = window.setTimeout(look, 50);
      else setFound(true);
    };
    timer = window.setTimeout(look, 60);
    return () => window.clearTimeout(timer);
  }, [stop, navigate]);

  // Follow the target as the page scrolls and resizes.
  useEffect(() => {
    if (!stop || !found) return;
    let raf = 0;
    const tick = () => {
      const el = document.querySelector(stop.target);
      setRect(el ? visibleRect(el) : null);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    titleRef.current?.focus();
    return () => cancelAnimationFrame(raf);
  }, [stop, found]);

  const close = useCallback(() => setIndex(null), []);
  const go = useCallback((delta: number) => {
    setIndex((i) => {
      if (i === null) return i;
      const next = i + delta;
      return next < 0 ? 0 : next >= TOUR.length ? null : next;
    });
  }, []);

  useEffect(() => {
    if (index === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, close]);

  if (!stop || index === null) return null;

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const narrow = vw < 640;
  const pad = 8;
  const ring = rect && {
    top: Math.max(4, rect.top - pad),
    left: Math.max(4, rect.left - pad),
    width: Math.min(vw - 8, rect.width + 2 * pad),
    height: Math.min(vh - 8, rect.height + 2 * pad),
  };
  // The card sits below the target if there is room, above it if not, and in the corner when the target fills the screen.
  const cardW = Math.min(380, vw - 32);
  let cardStyle: CSSProperties;
  if (narrow || !ring || ring.height > vh * 0.55) {
    cardStyle = narrow ? { left: 16, right: 16, bottom: 16 } : { right: 24, bottom: 24, width: cardW };
  } else {
    const below = ring.top + ring.height + 12;
    const top = below + 220 < vh ? below : Math.max(12, ring.top - 232);
    const left = Math.min(Math.max(16, ring.left), vw - cardW - 16);
    cardStyle = { top, left, width: cardW };
  }

  return createPortal(
    <>
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[80]">
        {ring ? (
          <div
            className="absolute rounded-sm border-2 border-quantum-2 transition-[top,left,width,height] duration-300 ease-out motion-reduce:transition-none"
            style={{ ...ring, boxShadow: '0 0 0 9999px rgb(7 8 13 / 0.62)' }}
          />
        ) : (
          <div className="absolute inset-0 bg-ink/60" />
        )}
      </div>
      <div
        role="dialog"
        aria-modal="false"
        aria-labelledby={titleId}
        className="fixed z-[85] border border-quantum-2/60 bg-surface/95 p-5 shadow-[0_24px_64px_-24px_rgb(0_0_0/0.9)] backdrop-blur-md"
        style={cardStyle}
      >
        <div className="flex items-center justify-between gap-3">
          <p className="hud-label text-quantum-2">
            Tour &middot; {index + 1} of {TOUR.length}
          </p>
          <button
            type="button"
            onClick={close}
            aria-label="Leave the tour"
            className="flex size-7 items-center justify-center text-text-3 hover:text-text"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
        <h2 id={titleId} ref={titleRef} tabIndex={-1} className="mt-2 font-display text-2xl leading-tight tracking-tight outline-none">
          {stop.title}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-text-2">
          <RichText text={stop.text} />
        </p>
        <div className="mt-4 flex items-center justify-end gap-3 sm:justify-between">
          <div className="hidden min-w-0 flex-1 flex-wrap gap-1 sm:flex" aria-hidden="true">
            {TOUR.map((_, i) => (
              <span key={i} className={`h-1 w-1.5 rounded-full ${i <= index ? 'bg-quantum-2' : 'bg-line'}`} />
            ))}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => go(-1)}
              disabled={index === 0}
              className="hud-label inline-flex items-center gap-1.5 border border-line px-3 py-2 text-text-2 hover:border-text-3 hover:text-text disabled:opacity-40"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              Back
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              className="hud-label inline-flex items-center gap-1.5 border border-quantum-2/60 bg-quantum-2/10 px-3 py-2 text-quantum-2 hover:bg-quantum-2/20"
            >
              {index === TOUR.length - 1 ? 'Finish' : 'Next'}
              {index < TOUR.length - 1 && <ArrowRight className="size-3.5" aria-hidden="true" />}
            </button>
          </div>
        </div>
      </div>
    </>,
    document.body,
  );
}