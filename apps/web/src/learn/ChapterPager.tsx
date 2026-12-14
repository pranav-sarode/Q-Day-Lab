import { Link } from 'react-router';
import { ArrowLeft, ArrowRight, BookOpen } from 'lucide-react';
import { Corners } from '../components/Instrument';
import { CHAPTERS, type Chapter, roomHref } from './chapters';
import { useProgress } from './progress';

const where = (chapter: Chapter) => (chapter.kind === 'interlude' ? `Interlude \u00b7 ${chapter.name}` : `Room ${chapter.code}`);

const card =
  'group relative flex flex-col gap-2 border border-line bg-surface/70 p-5 transition-colors hover:border-text-3 hover:bg-elevated focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-quantum-2';

/** Previous and next chapter, the reader's progress, and a reminder of the keyboard shortcuts. */
export function ChapterPager({ chapter }: { chapter: Chapter }) {
  const { visited } = useProgress();
  const at = CHAPTERS.findIndex((c) => c.id === chapter.id);
  const prev = at > 0 ? CHAPTERS[at - 1] : undefined;
  const next = at < CHAPTERS.length - 1 ? CHAPTERS[at + 1] : undefined;

  return (
    <nav aria-label="Previous and next chapter" data-qubits-quiet className="relative mx-auto w-full max-w-6xl px-6 pb-20 pt-16">
      <div className="grid gap-3 md:grid-cols-2">
        {prev ? (
          <Link to={roomHref(prev)} className={card}>
            <Corners />
            <span className="hud-label inline-flex items-center gap-2 text-text-3">
              <ArrowLeft className="size-3.5 transition-transform group-hover:-translate-x-0.5" aria-hidden="true" />
              Previous &middot; {where(prev)}
            </span>
            <span className={`font-display text-3xl tracking-tight ${prev.accent}`}>{prev.name}</span>
            <span className="text-sm leading-relaxed text-text-2">{prev.question}</span>
          </Link>
        ) : (
          <span aria-hidden="true" className="hidden md:block" />
        )}
        {next ? (
          <Link to={roomHref(next)} className={`${card} md:items-end md:text-right`}>
            <Corners />
            <span className="hud-label inline-flex items-center gap-2 text-text-3">
              Next &middot; {where(next)}
              <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </span>
            <span className={`font-display text-3xl tracking-tight ${next.accent}`}>{next.name}</span>
            <span className="text-sm leading-relaxed text-text-2">{next.question}</span>
          </Link>
        ) : (
          <Link to="/glossary" className={`${card} md:items-end md:text-right`}>
            <Corners />
            <span className="hud-label inline-flex items-center gap-2 text-text-3">
              End of the book &middot; Glossary
              <BookOpen className="size-3.5" aria-hidden="true" />
            </span>
            <span className="font-display text-3xl tracking-tight text-quantum-2">Every word in the lab</span>
            <span className="text-sm leading-relaxed text-text-2">All the terms from every chapter, in plain words and precise ones.</span>
          </Link>
        )}
      </div>

      <div className="mt-8 flex items-center gap-1.5" role="img" aria-label={`${visited.length} of ${CHAPTERS.length} chapters opened`}>
        {CHAPTERS.map((c) => {
          const seen = visited.includes(c.id);
          return (
            <span
              key={c.id}
              title={`${where(c)}: ${c.name}${seen ? ', opened' : ''}`}
              className={`h-1 flex-1 ${seen ? c.dot : 'bg-line'} ${c.id === chapter.id ? 'outline outline-1 outline-offset-2 outline-text-3' : ''}`}
            />
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 font-mono text-[11px] text-text-3">
        <p>
          {visited.length} of {CHAPTERS.length} chapters opened
        </p>
        <p className="hidden md:block">
          Keyboard: <kbd className="text-text-2">[</kbd> and <kbd className="text-text-2">]</kbd> move between chapters,{' '}
          <kbd className="text-text-2">?</kbd> lists every shortcut
        </p>
      </div>
    </nav>
  );
}