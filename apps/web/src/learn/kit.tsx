import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Check, ChevronDown, ExternalLink, Play, RotateCcw, Sparkles, Stamp, X } from 'lucide-react';
import { Corners } from '../components/Instrument';
import type { Chapter } from './chapters';
import { Backdrop } from './Backdrop';
import { type FilmClip, FilmPlayer, clock, filmLength } from './Film';
import { VOICE } from './narration';
import { LEVELS, useLevel } from './level';
import { recordPrediction, recordQuiz, streakOf, useProgress } from './progress';
import { Reveal } from './Reveal';
import { RoomObject } from './RoomObject';
import { RichText } from './RichText';

const where = (chapter: Chapter) => (chapter.kind === 'interlude' ? `Interlude \u00b7 ${chapter.name}` : `Room ${chapter.code}`);

/** The "Understand it" part of a chapter: the chapter's question, then story cards, checks and sources. */
export function LearnSection({ chapter, intro, children, film }: { chapter: Chapter; intro: ReactNode; children: ReactNode; film?: FilmClip[] }) {
  const { level } = useLevel();
  const label = LEVELS.find((l) => l.id === level)?.label ?? 'Standard';
  const [params, setParams] = useSearchParams();
  const filmParam = params.get('film');
  const [watching, setWatching] = useState(false);
  // ?film=1 opens the film straight away; ?film=export is the frame-by-frame mode used to make the MP4s.
  useEffect(() => {
    if (film && film.length > 0 && filmParam && filmParam !== '0') setWatching(true);
  }, [film, filmParam]);
  const length = film ? clock(filmLength(chapter, film)) : '';
  const voiced = Boolean(VOICE[chapter.id]);
  return (
    <section
      id="understand"
      aria-labelledby={`${chapter.id}-understand`}
      data-qubits-quiet
      className="relative isolate mx-auto w-full max-w-6xl scroll-mt-[var(--chrome-h)] px-6 pt-24"
    >
      {film && film.length > 0 ? (
        <div className="lg:hidden">
          <Backdrop id={chapter.id} />
        </div>
      ) : (
        <Backdrop id={chapter.id} />
      )}
      <div className={film && film.length > 0 ? 'grid items-end gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)] lg:gap-12' : ''}>
        <div>
          <p className={`hud-label ${chapter.accent}`}>{where(chapter)} &middot; Understand it</p>
          <h2 id={`${chapter.id}-understand`} className="mt-3 max-w-4xl font-display text-4xl leading-[1.04] tracking-tight sm:text-5xl lg:text-6xl">
            {chapter.question}
          </h2>
          <div className="mt-6 max-w-2xl text-lg leading-relaxed text-text-2">{intro}</div>
          <p className="mt-4 font-mono text-[11px] text-text-3">Explaining at the {label} level. Change it from Level, at the top.</p>
        </div>
        {film && film.length > 0 && (
          <FilmCard chapter={chapter} scenes={film.length} length={length} voiced={voiced} onPlay={() => setWatching(true)} />
        )}
      </div>
      <RoomObject chapterId={chapter.id} />
      <div className="mt-6">{children}</div>
      {watching && film && (
        <FilmPlayer
          chapter={chapter}
          clips={film}
          exportMode={filmParam === 'export'}
          onClose={() => {
            setWatching(false);
            if (filmParam) {
              setParams(
                (prev) => {
                  prev.delete('film');
                  return prev;
                },
                { replace: true },
              );
            }
          }}
        />
      )}
    </section>
  );
}

/**
 * The way into a chapter's film: a card with a silent loop of three of its scenes (public/films/preview, cut from the
 * film's MP4), its length, a Recommended tag and a frosted play button. The loop only plays while the card is on
 * screen; with reduced motion it stays a still picture.
 */
function FilmCard({ chapter, scenes, length, voiced, onPlay }: { chapter: Chapter; scenes: number; length: string; voiced: boolean; onPlay: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [still] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const video = videoRef.current;
    if (!video || still) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) void video.play().catch(() => {});
        else video.pause();
      },
      { threshold: 0.3 },
    );
    io.observe(video);
    return () => io.disconnect();
  }, [still]);
  return (
    <button
      type="button"
      onClick={onPlay}
      data-film-card
      className="glow-ring group relative block w-full rounded-2xl text-left shadow-[0_28px_70px_-30px_rgb(94_231_242/0.65)] transition-transform duration-300 hover:-translate-y-1 motion-reduce:transition-none"
    >
      <span className="relative block aspect-video overflow-hidden rounded-2xl border border-quantum-2/35 bg-ink">
        <video
          ref={videoRef}
          src={`/films/preview/${chapter.id}.mp4`}
          poster={`/films/preview/${chapter.id}.jpg`}
          muted
          loop
          playsInline
          preload="metadata"
          aria-hidden="true"
          tabIndex={-1}
          className="absolute inset-0 size-full object-cover opacity-80 transition-[transform,opacity] duration-700 group-hover:scale-[1.04] group-hover:opacity-100 motion-reduce:transition-none"
        />
        <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-ink via-ink/20 to-ink/5" />
        <span className="absolute inset-x-4 bottom-3 flex flex-col gap-1.5">
          <span className="font-display text-2xl leading-none text-text">Watch it as a film</span>
          <span className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-text-2">
            {scenes} scenes{voiced ? ' \u00b7 narrated \u00b7 subtitles' : ''}
          </span>
        </span>
        <span className="absolute right-3 top-3 rounded-full border border-line bg-ink/80 px-2 py-0.5 font-mono text-[11px] text-text backdrop-blur-sm">
          <span className="sr-only">, </span>
          {length}
        </span>
        <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full border border-quantum-2/45 bg-ink/70 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.14em] text-quantum-2 backdrop-blur-sm">
          <span className="sr-only">, </span>
          <Sparkles className="size-3" aria-hidden="true" />
          Recommended
        </span>
        <span
          aria-hidden="true"
          className="absolute left-1/2 top-[42%] grid size-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-white/40 bg-white/15 text-white shadow-[0_10px_30px_-10px_rgb(0_0_0/0.7),inset_0_1px_0_rgb(255_255_255/0.35)] backdrop-blur-md transition-[transform,background-color] duration-300 group-hover:scale-110 group-hover:bg-white/25 motion-reduce:transition-none"
        >
          <span className="absolute -inset-px rounded-full border border-white/30 motion-safe:animate-[halo_2.4s_ease-out_infinite]" />
          <Play className="size-5 translate-x-0.5 fill-current" />
        </span>
      </span>
    </button>
  );
}

/** One idea: an animation and the explanation beside it, with links into the live lab. */
export function StoryCard({
  index,
  kicker,
  title,
  figure,
  children,
  actions,
  flip = false,
}: {
  index: number;
  kicker: string;
  title: string;
  figure: ReactNode;
  children: ReactNode;
  actions?: ReactNode;
  flip?: boolean;
}) {
  return (
    <Reveal>
      <article className="grid gap-8 border-t border-line py-12 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-12">
        <div className={flip ? 'lg:order-2' : ''}>{figure}</div>
        <div className="flex flex-col gap-4">
          <p className="hud-label text-text-3">
            {String(index).padStart(2, '0')} &middot; {kicker}
          </p>
          <h3 className="font-display text-3xl leading-tight tracking-tight sm:text-4xl">{title}</h3>
          <div className="flex flex-col gap-3 text-base leading-relaxed text-text-2">{children}</div>
          {actions && <div className="flex flex-wrap gap-2 pt-2">{actions}</div>}
        </div>
      </article>
    </Reveal>
  );
}

/** Text at the reader's level: Simple, Standard, or Standard plus the Expert detail. */
export function Leveled({ simple, standard, expert }: { simple: ReactNode; standard: ReactNode; expert?: ReactNode }) {
  const { level } = useLevel();
  if (level === 'simple') return <>{simple}</>;
  if (level === 'standard') return <>{standard}</>;
  return (
    <>
      {standard}
      {expert}
    </>
  );
}

type Option = { id: string; text: string };

/** Guess before you look: a question, a few answers, then the reason and a link to see it happen. */
export function Predict({
  question,
  options,
  answer,
  explain,
  show,
}: {
  question: string;
  options: Option[];
  answer: string;
  explain: ReactNode;
  show?: ReactNode;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const groupId = useId();
  const right = picked === answer;
  const { predictions } = useProgress();
  // A streak shows only when this prediction is the latest one counted, and it is part of a run.
  const latest = predictions[predictions.length - 1];
  const streak = latest?.key === question && latest.right ? streakOf(predictions) : 0;
  return (
    <Reveal>
      <div className="relative my-12 border border-quantum-2/40 bg-quantum-2/[0.04] p-6 sm:p-8">
        <Corners />
        <p className="hud-label text-quantum-2">Predict first</p>
        <p id={groupId} className="mt-3 max-w-3xl font-display text-2xl leading-snug tracking-tight sm:text-3xl">
          {question}
        </p>
        <div role="group" aria-labelledby={groupId} className="mt-5 grid gap-2 md:grid-cols-3">
          {options.map((o) => {
            const chosen = picked === o.id;
            const tone = !picked
              ? 'border-line text-text-2 hover:border-text-3 hover:text-text'
              : o.id === answer
                ? 'border-pass/70 bg-pass/10 text-text'
                : chosen
                  ? 'border-break/70 bg-break/10 text-text'
                  : 'border-line text-text-3';
            return (
              <button
                key={o.id}
                type="button"
                aria-pressed={chosen}
                onClick={() => {
                  if (!picked) recordPrediction(question, o.id === answer);
                  setPicked(o.id);
                }}
                className={`border px-4 py-3 text-left text-sm leading-relaxed transition-colors ${tone}`}
              >
                <RichText text={o.text} />
              </button>
            );
          })}
        </div>
        {picked && (
          <div aria-live="polite" className="mt-5 flex flex-col gap-3 border-t border-line pt-5 text-base leading-relaxed text-text-2">
            <p className={`hud-label flex flex-wrap items-center gap-3 ${right ? 'text-pass' : 'text-break'}`}>
              {right ? 'You called it' : 'Not quite'}
              {streak >= 2 && (
                <span
                  key={streak}
                  className="inline-flex items-center gap-1 rounded-full border border-lattice/60 bg-lattice/10 px-2.5 py-0.5 text-lattice motion-safe:animate-[streak-pop_0.7s_cubic-bezier(0.2,0.8,0.2,1)]"
                >
                  Streak {streak}
                  {streak >= 3 ? ' \u00b7 \u00d72 XP' : ''}
                </span>
              )}
            </p>
            {explain}
            {show && <div className="pt-1">{show}</div>}
          </div>
        )}
      </div>
    </Reveal>
  );
}

/** The "break it yourself" box. */
export function Challenge({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Reveal>
      <div className="relative my-12 border border-break/40 bg-break/[0.04] p-6 sm:p-8">
        <Corners />
        <p className="hud-label text-break">Break it yourself</p>
        <h3 className="mt-3 font-display text-2xl tracking-tight sm:text-3xl">{title}</h3>
        <div className="mt-4 flex flex-col gap-4 text-base leading-relaxed text-text-2">{children}</div>
      </div>
    </Reveal>
  );
}

export type QuizQuestion = { q: string; options: string[]; answer: number; why: string };

/** Three questions with instant feedback, folded away until opened. Finishing stamps the chapter in the lab notebook. */
export function Quiz({ chapter, questions }: { chapter: Chapter; questions: QuizQuestion[] }) {
  const [answers, setAnswers] = useState<(number | null)[]>(() => questions.map(() => null));
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const { quizzes } = useProgress();
  const done = answers.every((a) => a !== null);
  const score = answers.filter((a, i) => a === questions[i]!.answer).length;
  const best = quizzes[chapter.id];

  useEffect(() => {
    if (done) recordQuiz(chapter.id, score, questions.length);
  }, [done, score, chapter.id, questions.length]);

  return (
    <Reveal>
      <div className={`relative my-12 border bg-surface/70 transition-colors ${open ? 'border-line p-6 sm:p-8' : 'border-line/80 px-5 py-4 hover:border-text-3/60'}`}>
        <Corners />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((o) => !o)}
            className="group -mx-2 -my-1.5 flex min-w-0 flex-1 items-center gap-3 rounded-lg px-2 py-1.5 text-left"
          >
            <span className="hud-label text-text-2 transition-colors group-hover:text-text">Check yourself &middot; {questions.length} questions</span>
            {!open && <span className="hidden truncate text-sm text-text-3 sm:inline">Open them when you&apos;re ready</span>}
            <ChevronDown
              className={`ml-auto size-4 shrink-0 text-text-3 transition-transform duration-300 group-hover:text-text motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>
          {best && (
            <p className="hud-label inline-flex items-center gap-1.5 text-pass">
              <Stamp className="size-3.5" aria-hidden="true" />
              Stamped &middot; best {best.score} of {best.total}
            </p>
          )}
        </div>
        <div id={panelId} hidden={!open}>
        <ol className="mt-6 flex flex-col gap-8">
          {questions.map((question, qi) => {
            const chosen = answers[qi];
            return (
              <li key={question.q}>
                <fieldset>
                  <legend className="font-display text-2xl leading-snug tracking-tight">
                    <span className="mr-2 font-mono text-sm text-text-3">{qi + 1}.</span>
                    <RichText text={question.q} />
                  </legend>
                  <div className="mt-3 grid gap-2">
                    {question.options.map((option, oi) => {
                      const isAnswer = oi === question.answer;
                      const isChosen = chosen === oi;
                      const tone =
                        chosen === null
                          ? 'border-line text-text-2 hover:border-text-3 hover:text-text'
                          : isAnswer
                            ? 'border-pass/70 bg-pass/10 text-text'
                            : isChosen
                              ? 'border-break/70 bg-break/10 text-text'
                              : 'border-line text-text-3';
                      return (
                        <button
                          key={option}
                          type="button"
                          aria-disabled={chosen !== null}
                          aria-pressed={isChosen}
                          onClick={() => {
                            if (chosen === null) setAnswers((a) => a.map((v, i) => (i === qi ? oi : v)));
                          }}
                          className={`flex items-start gap-3 border px-4 py-2.5 text-left text-sm leading-relaxed transition-colors aria-disabled:cursor-default ${tone}`}
                        >
                          <span aria-hidden="true" className="mt-0.5 w-4 shrink-0">
                            {chosen !== null && isAnswer && <Check className="size-4 text-pass" />}
                            {chosen !== null && isChosen && !isAnswer && <X className="size-4 text-break" />}
                          </span>
                          <span>
                            <RichText text={option} />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {chosen !== null && (
                    <p aria-live="polite" className="mt-3 text-sm leading-relaxed text-text-2">
                      <span className={chosen === question.answer ? 'text-pass' : 'text-break'}>
                        {chosen === question.answer ? 'Right. ' : 'Not quite. '}
                      </span>
                      <RichText text={question.why} />
                    </p>
                  )}
                </fieldset>
              </li>
            );
          })}
        </ol>
        {done && (
          <div aria-live="polite" className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5">
            <p className="text-base text-text">
              {score} of {questions.length} right.{' '}
              <span className="text-text-2">
                {score === questions.length ? 'Stamped in your lab notebook.' : 'Your best score is stamped in your lab notebook.'}
              </span>
            </p>
            <button
              type="button"
              onClick={() => setAnswers(questions.map(() => null))}
              className="hud-label inline-flex items-center gap-2 border border-line px-3 py-2 text-text-2 hover:border-text-3 hover:text-text"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Try again
            </button>
          </div>
        )}
        </div>
      </div>
    </Reveal>
  );
}

export type Source = { label: string; href: string };

/** What is shrunk on purpose, what runs at full size, and where the facts come from. */
export function RealVsToy({
  toy,
  full,
  sources,
  toyLabel = 'Toy, on purpose',
  fullLabel = 'Full size',
}: {
  toy: ReactNode[];
  full: ReactNode[];
  sources: Source[];
  toyLabel?: string;
  fullLabel?: string;
}) {
  return (
    <Reveal>
      <div className="my-12 grid gap-3 md:grid-cols-2">
        <div className="relative border border-lattice/40 bg-lattice/[0.04] p-6">
          <Corners />
          <p className="hud-label text-lattice">{toyLabel}</p>
          <ul className="mt-4 flex flex-col gap-3 text-sm leading-relaxed text-text-2">
            {toy.map((item, i) => (
              <li key={i} className="border-l border-lattice/40 pl-3">
                {item}
              </li>
            ))}
          </ul>
        </div>
        <div className="relative border border-pass/40 bg-pass/[0.04] p-6">
          <Corners />
          <p className="hud-label text-pass">{fullLabel}</p>
          <ul className="mt-4 flex flex-col gap-3 text-sm leading-relaxed text-text-2">
            {full.map((item, i) => (
              <li key={i} className="border-l border-pass/40 pl-3">
                {item}
              </li>
            ))}
          </ul>
        </div>
        {sources.length > 0 && (
          <p className="flex flex-wrap gap-x-5 gap-y-1.5 font-mono text-[11px] text-text-3 md:col-span-2">
            <span>Sources:</span>
            {sources.map((s) => (
              <a
                key={s.href}
                href={s.href}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-quantum-2 underline decoration-quantum-2/40 underline-offset-2 hover:text-text"
              >
                {s.label}
                <ExternalLink className="size-3" aria-hidden="true" />
              </a>
            ))}
          </p>
        )}
      </div>
    </Reveal>
  );
}