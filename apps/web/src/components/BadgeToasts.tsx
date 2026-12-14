import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Award } from 'lucide-react';
import { CHAPTERS, type ChapterId } from '../learn/chapters';
import { BADGES, chapterLabel } from '../learn/game';

type Toast = { id: number; title: string; text: string };

let next = 1;

/**
 * Badge moments as a small card at the bottom centre, clear of Ask Q (right) and the film dock (left): finishing a
 * room's lab, a perfect quiz, or finding a room's hidden qubit. One at a time for about five seconds; several at once (the judge's tour finishes
 * rooms quickly) become one card. Nothing shows while a dialog such as the tour or a film is open.
 */
export function BadgeToasts() {
  const [queue, setQueue] = useState<Toast[]>([]);
  const [shown, setShown] = useState<Toast | null>(null);

  useEffect(() => {
    const room = (id: ChapterId) => CHAPTERS.find((c) => c.id === id)!;
    const onFinished = (event: Event) => {
      const id = (event as CustomEvent<ChapterId>).detail;
      const badge = BADGES[id];
      setQueue((q) => [...q, { id: next++, title: `Badge: ${badge.name}`, text: `${chapterLabel(room(id))} complete. ${badge.text}` }]);
    };
    const onPerfect = (event: Event) => {
      const id = (event as CustomEvent<ChapterId>).detail;
      setQueue((q) => [...q, { id: next++, title: 'Perfect score', text: `Every answer right in ${chapterLabel(room(id))}.` }]);
    };
    const onQubit = (event: Event) => {
      const { outcome, found } = (event as CustomEvent<{ outcome: 0 | 1; found: number }>).detail;
      setQueue((q) => [
        ...q,
        { id: next++, title: 'Hidden qubit found', text: `It collapsed to |${outcome}\u27e9. ${found} of ${CHAPTERS.length} rooms' qubits found.` },
      ]);
    };
    window.addEventListener('qday:finished', onFinished);
    window.addEventListener('qday:perfect', onPerfect);
    window.addEventListener('qday:qubit', onQubit);
    return () => {
      window.removeEventListener('qday:finished', onFinished);
      window.removeEventListener('qday:perfect', onPerfect);
      window.removeEventListener('qday:qubit', onQubit);
    };
  }, []);

  useEffect(() => {
    if (shown || queue.length === 0) return;
    let timer = 0;
    const tick = () => {
      if (document.querySelector('[role="dialog"]')) {
        timer = window.setTimeout(tick, 700);
        return;
      }
      setShown(
        queue.length === 1
          ? queue[0]!
          : { id: next++, title: `${queue.length} new badges`, text: queue.map((t) => t.title.replace(/^Badge: /, '')).join(' \u00b7 ') },
      );
      setQueue([]);
    };
    timer = window.setTimeout(tick, 400);
    return () => window.clearTimeout(timer);
  }, [queue, shown]);

  useEffect(() => {
    if (!shown) return;
    const timer = window.setTimeout(() => setShown(null), 5200);
    return () => window.clearTimeout(timer);
  }, [shown]);

  return createPortal(
    <div aria-live="polite" className="pointer-events-none fixed bottom-20 left-1/2 z-[70] w-[min(24rem,calc(100vw-2rem))] -translate-x-1/2 sm:bottom-5">
      {shown && (
        <div
          key={shown.id}
          role="status"
          className="flex items-start gap-3 rounded-2xl border border-lattice/50 bg-surface/95 p-3.5 shadow-[0_22px_60px_-22px_rgb(245_194_107/0.75)] backdrop-blur-md motion-safe:animate-[toast-in_0.45s_cubic-bezier(0.2,0.8,0.2,1)_both]"
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-full border border-lattice/50 bg-lattice/10 text-lattice">
            <Award className="size-4" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block font-mono text-[11px] uppercase tracking-[0.14em] text-lattice">{shown.title}</span>
            <span className="mt-0.5 block text-sm leading-snug text-text">{shown.text}</span>
          </span>
        </div>
      )}
    </div>,
    document.body,
  );
}