import { useState } from 'react';
import { Link } from 'react-router';
import { ArrowRight, BookOpen, Clapperboard, FlaskConical } from 'lucide-react';
import { Corners } from '../components/Instrument';
import { CHAPTERS, type Chapter } from '../learn/chapters';
import { resetProgress, useProgress } from '../learn/progress';
import { Constellation } from '../learn/Constellation';

const where = (chapter: Chapter) => (chapter.kind === 'interlude' ? `Interlude \u00b7 ${chapter.name}` : `Room ${chapter.code}`);
const colorOf: Record<string, string> = {
  'text-quantum': 'var(--color-quantum)',
  'text-quantum-2': 'var(--color-quantum-2)',
  'text-lattice': 'var(--color-lattice)',
  'text-pass': 'var(--color-pass)',
  'text-break': 'var(--color-break)',
};

/** A rubber stamp for a finished chapter quiz: the chapter's code and the best score, a little crooked. */
function Stamp({ chapter, score, total }: { chapter: Chapter; score: number; total: number }) {
  const color = colorOf[chapter.accent] ?? 'var(--color-pass)';
  return (
    <svg viewBox="0 0 120 120" className="size-24 shrink-0" role="img" aria-label={`Stamped: ${score} of ${total} in the quiz`}>
      <g transform="rotate(-12 60 60)" fill="none" stroke={color} opacity={0.9}>
        <circle cx={60} cy={60} r={50} strokeWidth={4} />
        <circle cx={60} cy={60} r={42} strokeWidth={1.5} strokeDasharray="3 4" />
        <text x={60} y={56} textAnchor="middle" fill={color} stroke="none" fontFamily="var(--font-mono)" fontSize={22}>
          {chapter.code}
        </text>
        <text x={60} y={78} textAnchor="middle" fill={color} stroke="none" fontFamily="var(--font-mono)" fontSize={12}>
          {score}/{total} &middot; DONE
        </text>
      </g>
    </svg>
  );
}

function EmptyStamp() {
  return (
    <svg viewBox="0 0 120 120" className="size-24 shrink-0" aria-hidden="true">
      <circle cx={60} cy={60} r={50} fill="none" stroke="var(--color-line)" strokeWidth={2} strokeDasharray="6 6" />
      <text x={60} y={66} textAnchor="middle" fill="var(--color-text-3)" fontFamily="var(--font-mono)" fontSize={12}>
        quiz
      </text>
    </svg>
  );
}

export default function NotebookPage() {
  const { visited, quizzes } = useProgress();
  const [confirming, setConfirming] = useState(false);
  const stamped = CHAPTERS.filter((c) => quizzes[c.id]).length;
  const next = CHAPTERS.find((c) => !quizzes[c.id]);
  const complete = stamped === CHAPTERS.length;

  return (
    <main data-qubits-quiet className="relative mx-auto w-full max-w-6xl flex-1 px-6 pb-28 pt-14">
      <p className="hud-label text-quantum-2">Lab notebook</p>
      <h1 className="mt-4 font-display text-5xl leading-[1.02] tracking-tight sm:text-6xl">Your progress</h1>
      <p className="mt-5 max-w-2xl text-lg leading-relaxed text-text-2">
        Kept in this browser only, never sent anywhere. Opening a chapter marks it; finishing its &ldquo;Check yourself&rdquo; quiz
        stamps it.
      </p>

      <div className="mt-10">
        <Constellation title="Your constellation" />
      </div>

      <div className="mt-8 flex flex-wrap items-center gap-x-8 gap-y-3 font-mono text-sm">
        <p>
          <span className="text-text-3">opened </span>
          <span className="text-text">
            {visited.length} of {CHAPTERS.length}
          </span>
        </p>
        <p>
          <span className="text-text-3">stamped </span>
          <span className={complete ? 'text-pass' : 'text-text'}>
            {stamped} of {CHAPTERS.length}
          </span>
        </p>
        <div className="flex gap-1.5" role="img" aria-label={`${stamped} of ${CHAPTERS.length} chapters stamped`}>
          {CHAPTERS.map((c) => (
            <span key={c.id} className={`h-1.5 w-8 rounded-full ${quizzes[c.id] ? c.dot : visited.includes(c.id) ? 'bg-text-3' : 'bg-line'}`} />
          ))}
        </div>
      </div>

      {complete && (
        <div className="relative mt-10 border border-pass/50 bg-pass/[0.06] p-6">
          <Corners />
          <p className="hud-label text-pass">Notebook complete</p>
          <p className="mt-3 max-w-3xl font-display text-3xl leading-snug tracking-tight">
            All seven chapters stamped. You&apos;ve watched Shor&apos;s algorithm factor, Grover stall against AES-256, a lattice attack
            hit its wall, and real ML-KEM-768 pass NIST&apos;s tests.
          </p>
        </div>
      )}

      <ol className="mt-10 grid gap-3 md:grid-cols-2">
        {CHAPTERS.map((chapter) => {
          const quiz = quizzes[chapter.id];
          const opened = visited.includes(chapter.id);
          const base = chapter.path === '/' ? '/' : chapter.path;
          return (
            <li key={chapter.id} className="relative flex items-center gap-5 border border-line bg-surface/70 p-5">
              <Corners />
              {quiz ? <Stamp chapter={chapter} score={quiz.score} total={quiz.total} /> : <EmptyStamp />}
              <div className="flex min-w-0 flex-col gap-1.5">
                <p className="hud-label text-text-3">
                  {where(chapter)} &middot;{' '}
                  <span className={quiz ? 'text-pass' : opened ? 'text-text-2' : 'text-text-3'}>
                    {quiz ? 'stamped' : opened ? 'opened' : 'not opened yet'}
                  </span>
                </p>
                <p className={`font-display text-3xl tracking-tight ${chapter.accent}`}>{chapter.name}</p>
                <p className="text-sm leading-relaxed text-text-2">{chapter.question}</p>
                <div className="mt-1 flex flex-wrap gap-2">
                  <Link
                    to={`${base}#lab`}
                    className="inline-flex items-center gap-1.5 border border-line px-2.5 py-1 font-mono text-xs text-text-2 transition-colors hover:border-text-3 hover:text-text"
                  >
                    <FlaskConical className="size-3.5" aria-hidden="true" />
                    Lab
                  </Link>
                  <Link
                    to={`${base}#understand`}
                    className="inline-flex items-center gap-1.5 border border-line px-2.5 py-1 font-mono text-xs text-text-2 transition-colors hover:border-text-3 hover:text-text"
                  >
                    <BookOpen className="size-3.5" aria-hidden="true" />
                    Understand it{quiz ? '' : ' and the quiz'}
                  </Link>
                  <Link
                    to={`${base}?film=1#understand`}
                    className="inline-flex items-center gap-1.5 border border-line px-2.5 py-1 font-mono text-xs text-text-2 transition-colors hover:border-text-3 hover:text-text"
                  >
                    <Clapperboard className="size-3.5" aria-hidden="true" />
                    Film
                  </Link>
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6">
        {next ? (
          <Link
            to={`${next.path === '/' ? '/' : next.path}#understand`}
            className="hud-label inline-flex items-center gap-2 border border-quantum-2/60 bg-quantum-2/10 px-4 py-2.5 text-quantum-2 transition-colors hover:bg-quantum-2/20"
          >
            Next to stamp: {next.name}
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        ) : (
          <span />
        )}
        {confirming ? (
          <div className="flex items-center gap-2" role="group" aria-label="Clear the notebook?">
            <span className="text-sm text-text-2">Clear every mark and stamp?</span>
            <button
              type="button"
              onClick={() => {
                resetProgress();
                setConfirming(false);
              }}
              className="hud-label border border-break/60 bg-break/10 px-3 py-2 text-break hover:bg-break/20"
            >
              Yes, clear it
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="hud-label border border-line px-3 py-2 text-text-2 hover:border-text-3 hover:text-text"
            >
              Keep it
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="hud-label border border-line px-3 py-2 text-text-3 hover:border-text-3 hover:text-text"
          >
            Clear my notebook
          </button>
        )}
      </div>
    </main>
  );
}