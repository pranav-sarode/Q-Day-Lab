import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Sparkles } from 'lucide-react';
import { CHAPTERS } from '../learn/chapters';
import { rankOf, roomsDone, xpOf } from '../learn/game';
import { useProgress } from '../learn/progress';

/**
 * XP and rank in the header, worked out from the reader's progress. When XP grows, a small "+N" floats up from the
 * chip (not with reduced motion). It opens the lab notebook.
 */
export function XpChip() {
  const progress = useProgress();
  const xp = xpOf(progress);
  const rank = rankOf(xp);
  const done = roomsDone(progress);
  const before = useRef(xp);
  const [gain, setGain] = useState<{ n: number; key: number } | null>(null);

  useEffect(() => {
    if (xp > before.current) setGain({ n: xp - before.current, key: Date.now() });
    before.current = xp;
  }, [xp]);

  useEffect(() => {
    if (!gain) return;
    const timer = window.setTimeout(() => setGain(null), 1400);
    return () => window.clearTimeout(timer);
  }, [gain]);

  const title = `${rank.name} \u00b7 ${done} of ${CHAPTERS.length} rooms done \u00b7 ${progress.qubits.length} hidden qubits found \u00b7 ${xp} XP${rank.next ? ` \u00b7 ${rank.next.at - xp} XP to ${rank.next.name}` : ''}`;
  return (
    <Link
      to="/notebook"
      title={title}
      className="group relative hidden h-8 items-center gap-1.5 rounded-full px-2.5 font-mono text-[11px] tracking-[0.08em] text-text-2 transition-colors hover:bg-elevated hover:text-text xl:flex"
    >
      <Sparkles className="size-3.5 text-lattice" aria-hidden="true" />
      <span className="text-text">XP {xp}</span>
      <span className="sr-only text-text-3 2xl:not-sr-only">&middot; {rank.name}</span>
      <span className="sr-only">
        , {done} of {CHAPTERS.length} rooms done. Open the lab notebook.
      </span>
      {gain && (
        <span
          key={gain.key}
          aria-hidden="true"
          className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 font-mono text-[11px] font-semibold text-pass motion-safe:animate-[xp-float_1.3s_ease-out_forwards] motion-reduce:hidden"
        >
          +{gain.n}
        </span>
      )}
    </Link>
  );
}