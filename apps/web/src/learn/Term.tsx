import {
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import { Corners } from '../components/Instrument';
import { chapterById, labHref } from './chapters';
import { GLOSSARY, type SeeIt, type Term as TermData, type TermId } from './glossary';
import { useLevel } from './level';
import { RichText } from './RichText';

export function seeHref(see: SeeIt): string {
  if (see.anchor) return `${chapterById(see.chapter).path}#${see.anchor}`;
  return labHref(see.chapter, see.step);
}

export function seeLabel(see: SeeIt): string {
  const chapter = chapterById(see.chapter);
  const where = chapter.kind === 'interlude' ? `Interlude \u00b7 ${chapter.name}` : `Room ${chapter.code} \u00b7 ${chapter.name}`;
  if (see.step) return `${where}, step ${String(see.step).padStart(2, '0')}`;
  if (see.anchor === 'mosca') return `${where}, Mosca's inequality`;
  if (see.anchor === 'clock') return `${where}, timeline`;
  return where;
}

function Block({ label, text, strong = false }: { label: string; text: string; strong?: boolean }) {
  return (
    <div>
      <p className="hud-label text-text-3">{label}</p>
      <p className={`mt-1 text-sm leading-relaxed ${strong ? 'text-text' : 'text-text-2'}`}>
        <RichText text={text} />
      </p>
    </div>
  );
}

/**
 * A term's explanation at the reader's level. Simple shows the everyday picture; Standard adds the precise version;
 * Expert leads with the precise version and the extra detail. Whatever the level hides is one click away.
 * Give it key={term.id} so the toggle resets when the term changes.
 */
export function TermBody({ term }: { term: TermData }) {
  const { level } = useLevel();
  const [more, setMore] = useState(false);
  const kid = <Block key="kid" label="Simply" text={term.kid} strong />;
  const precise = <Block key="precise" label="Precisely" text={term.precise} />;
  const expert = term.expert ? <Block key="expert" label="Deeper" text={term.expert} /> : null;

  let shown: ReactNode[];
  let hidden: ReactNode[];
  let moreLabel: string;
  if (level === 'simple') {
    shown = [kid];
    hidden = expert ? [precise, expert] : [precise];
    moreLabel = 'The precise version';
  } else if (level === 'standard') {
    shown = [kid, precise];
    hidden = expert ? [expert] : [];
    moreLabel = 'Go deeper';
  } else {
    shown = expert ? [precise, expert] : [precise];
    hidden = [kid];
    moreLabel = 'The everyday picture';
  }

  return (
    <div className="flex flex-col gap-3">
      {shown}
      {hidden.length > 0 && (
        <>
          <button
            type="button"
            aria-expanded={more}
            onClick={() => setMore((m) => !m)}
            className="hud-label self-start text-quantum-2 hover:text-text"
          >
            {more ? 'Show less' : `${moreLabel} +`}
          </button>
          {more && <div className="flex flex-col gap-3 border-t border-line pt-3">{hidden}</div>}
        </>
      )}
    </div>
  );
}

/** "See it in the lab" and related terms. In a pop-up, related terms open in place; on the glossary page, they jump. */
export function TermLinks({
  term,
  onRelated,
  relatedHref,
}: {
  term: TermData;
  onRelated?: (id: TermId) => void;
  relatedHref?: (id: TermId) => string;
}) {
  const chip = 'border border-line px-2 py-0.5 font-mono text-[11px] text-text-2 transition-colors hover:border-quantum-2/60 hover:text-text';
  return (
    <div className="flex flex-col gap-3">
      {term.see && (
        <Link
          to={seeHref(term.see)}
          className="group inline-flex items-center gap-2 self-start text-sm text-quantum-2 hover:text-text"
        >
          See it: {seeLabel(term.see)}
          <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>
      )}
      {term.related.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="hud-label mr-1 text-text-3">Related</span>
          {term.related.map((id) =>
            relatedHref ? (
              <a key={id} href={relatedHref(id)} className={chip}>
                {GLOSSARY[id].name}
              </a>
            ) : (
              <button key={id} type="button" onClick={() => onRelated?.(id)} className={chip}>
                {GLOSSARY[id].name}
              </button>
            ),
          )}
        </div>
      )}
    </div>
  );
}

type Placement = { left: number; width: number; top?: number; bottom?: number; maxHeight: number };

function TermCard({ id, titleId, onClose }: { id: TermId; titleId: string; onClose: () => void }) {
  const [trail, setTrail] = useState<TermId[]>([id]);
  const shown = trail[trail.length - 1]!;
  const term = GLOSSARY[shown];
  const previous = trail.length > 1 ? GLOSSARY[trail[trail.length - 2]!] : null;

  return (
    <>
      <Corners />
      <div className="flex items-start justify-between gap-3">
        {previous ? (
          <button
            type="button"
            onClick={() => setTrail((t) => t.slice(0, -1))}
            className="hud-label inline-flex items-center gap-1.5 text-text-3 hover:text-text"
          >
            <ArrowLeft className="size-3" aria-hidden="true" />
            {previous.name}
          </button>
        ) : (
          <p className="hud-label text-text-3">{term.category}</p>
        )}
        <button type="button" onClick={onClose} aria-label="Close" className="-m-1 p-1 text-text-3 hover:text-text">
          <X className="size-3.5" aria-hidden="true" />
        </button>
      </div>
      <h3 id={titleId} className="mt-1 font-display text-2xl leading-tight tracking-tight text-text">
        {term.name}
      </h3>
      {term.long && <p className="font-mono text-[11px] text-text-3">{term.long}</p>}
      <div className="mt-3">
        <TermBody key={term.id} term={term} />
      </div>
      <div className="mt-4 border-t border-line pt-3">
        <TermLinks term={term} onRelated={(next) => setTrail((t) => [...t, next])} />
        <Link to={`/glossary#term-${term.id}`} className="hud-label mt-3 inline-block text-text-3 hover:text-text">
          Open in the glossary
        </Link>
      </div>
    </>
  );
}

/**
 * An underlined word that opens a short explanation. Mouse: hover to peek, click to pin. Touch and keyboard: tap or
 * press Enter. Escape or a click elsewhere closes it, and focus returns to the word.
 */
export function Term({ id, children }: { id: TermId; children?: ReactNode }) {
  const term = GLOSSARY[id];
  const [mode, setMode] = useState<'hover' | 'pinned' | null>(null);
  const [byKeyboard, setByKeyboard] = useState(false);
  const [place, setPlace] = useState<Placement | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const cardId = useId();
  const titleId = useId();
  const location = useLocation();

  const clearTimer = () => {
    if (timer.current !== undefined) window.clearTimeout(timer.current);
    timer.current = undefined;
  };

  const close = useCallback((returnFocus: boolean) => {
    setMode(null);
    if (returnFocus) triggerRef.current?.focus();
  }, []);

  // Following a link out of the card closes it.
  useEffect(() => {
    setMode(null);
  }, [location.pathname, location.search, location.hash]);

  useEffect(() => () => clearTimer(), []);

  useEffect(() => {
    if (!mode) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') close(true);
    }
    function onDown(event: PointerEvent) {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || cardRef.current?.contains(target)) return;
      setMode(null);
    }
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [mode, close]);

  useLayoutEffect(() => {
    if (!mode) {
      setPlace(null);
      return;
    }
    function measure() {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      if (rect.bottom < 0 || rect.top > vh) {
        setMode(null);
        return;
      }
      const margin = 12;
      const width = Math.min(352, vw - 2 * margin);
      const left = Math.min(Math.max(rect.left + rect.width / 2 - width / 2, margin), vw - width - margin);
      const below = vh - rect.bottom - margin;
      const above = rect.top - margin;
      if (below >= 300 || below >= above) setPlace({ left, width, top: rect.bottom + 8, maxHeight: below - 8 });
      else setPlace({ left, width, bottom: vh - rect.top + 8, maxHeight: above - 8 });
    }
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [mode]);

  useEffect(() => {
    if (mode === 'pinned' && byKeyboard && place) cardRef.current?.focus();
  }, [mode, byKeyboard, place]);

  function onPointerEnter(event: ReactPointerEvent) {
    if (event.pointerType !== 'mouse') return;
    clearTimer();
    timer.current = window.setTimeout(() => setMode((m) => m ?? 'hover'), 140);
  }

  function onPointerLeave(event: ReactPointerEvent) {
    if (event.pointerType !== 'mouse') return;
    clearTimer();
    timer.current = window.setTimeout(() => setMode((m) => (m === 'hover' ? null : m)), 200);
  }

  function onClick(event: ReactMouseEvent) {
    clearTimer();
    setByKeyboard(event.detail === 0);
    setMode((m) => (m === 'pinned' ? null : 'pinned'));
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={mode !== null}
        aria-controls={mode ? cardId : undefined}
        onClick={onClick}
        onPointerEnter={onPointerEnter}
        onPointerLeave={onPointerLeave}
        className="inline cursor-help text-left underline decoration-text-3/70 decoration-dotted decoration-1 underline-offset-[3px] transition-colors hover:decoration-quantum-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-quantum-2 aria-expanded:text-text aria-expanded:decoration-quantum-2"
      >
        {children ?? term.name}
      </button>
      {mode &&
        place &&
        createPortal(
          <div
            ref={cardRef}
            id={cardId}
            role="dialog"
            aria-modal="false"
            aria-labelledby={titleId}
            tabIndex={-1}
            onPointerEnter={(e) => e.pointerType === 'mouse' && clearTimer()}
            onPointerLeave={onPointerLeave}
            style={{ left: place.left, width: place.width, top: place.top, bottom: place.bottom, maxHeight: place.maxHeight }}
            className="fixed z-[70] overflow-auto border border-line bg-surface/95 p-4 text-left font-sans normal-case tracking-normal shadow-[0_24px_64px_-24px_rgb(0_0_0/0.9)] outline-none backdrop-blur-md motion-safe:animate-[term-in_140ms_ease-out]"
          >
            <TermCard id={id} titleId={titleId} onClose={() => close(true)} />
          </div>,
          document.body,
        )}
    </>
  );
}