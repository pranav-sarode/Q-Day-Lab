import { Link } from 'react-router';
import { ArrowRight, Star } from 'lucide-react';
import type { Chapter } from './chapters';
import { BADGES, chapterLabel, nextAfter, rankOf, starsOf, xpOf } from './game';
import { useProgress } from './progress';

/**
 * The finish line of a room's lab, shown under the steps once the last step is reached: the stars so far, the room's
 * badge, XP and rank, the quiz for the stars still missing, and the way on.
 */
export function RoomComplete({ chapter }: { chapter: Chapter }) {
  const progress = useProgress();
  const stars = starsOf(progress, chapter.id);
  const quiz = progress.quizzes[chapter.id];
  const badge = BADGES[chapter.id];
  const next = nextAfter(chapter.id);
  const xp = xpOf(progress);
  const rank = rankOf(xp);
  const missing = 3 - stars;
  const titleId = `${chapter.id}-complete`;

  return (
    <section
      aria-labelledby={titleId}
      className="relative flex flex-col gap-4 overflow-hidden rounded-[0.875rem] border border-lattice/45 bg-[linear-gradient(115deg,rgb(245_194_107/0.12),transparent_55%)] p-4 motion-safe:animate-[rise-in_0.6s_cubic-bezier(0.2,0.8,0.2,1)_both] sm:flex-row sm:items-center lg:col-span-3"
    >
      <div className="flex shrink-0 gap-1" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <Star
            key={i}
            className={`size-7 ${i < stars ? 'fill-lattice text-lattice drop-shadow-[0_0_10px_rgb(245_194_107/0.7)]' : 'text-line'}`}
          />
        ))}
      </div>
      <div className="min-w-0 flex-1">
        <h3 id={titleId} className="font-display text-2xl leading-tight tracking-tight">
          {chapterLabel(chapter)} complete
        </h3>
        <p className="mt-1 text-sm leading-relaxed text-text-2">
          Badge: <span className="text-lattice">{badge.name}</span>. {badge.text}
        </p>
        <p className="mt-1 font-mono text-[11px] leading-relaxed text-text-3">
          {stars} of 3 stars: end of the lab, take the quiz, every answer right &middot;{' '}
          {quiz ? `quiz ${quiz.score} of ${quiz.total}` : 'quiz not taken yet'} &middot; XP {xp} &middot; {rank.name}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        {missing > 0 && (
          <Link
            to={{ hash: 'understand' }}
            className="hud-label inline-flex items-center rounded-full border border-line px-3.5 py-2 text-text-2 transition-colors hover:text-text"
          >
            {quiz ? 'Retake the quiz' : 'Take the quiz'} &middot; +{missing} star{missing > 1 ? 's' : ''}
          </Link>
        )}
        <Link
          to={next.to}
          className="hud-label inline-flex items-center gap-2 rounded-full border border-lattice/70 bg-lattice/10 px-4 py-2 text-lattice transition-colors hover:bg-lattice/20"
        >
          Next: {next.label}
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}