import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router';
import { Atom, BookOpen, Box, Check, Menu, NotebookPen, Waves, X } from 'lucide-react';
import { CHAPTERS, chapterAt, roomHref } from './chapters';
import { LevelSwitch } from './level';
import { useProgress } from './progress';

/**
 * Below 768 px the header has no room for the level switch, so it lives here with the chapter list. The menu covers
 * the page under the header, locks the page scroll while open, and closes on Escape or on following a link.
 */
export function MobileMenu() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const { visited } = useProgress();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const current = chapterAt(pathname);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = 'hidden';
    panelRef.current?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    document.addEventListener('keydown', onKey);
    return () => {
      root.style.overflow = before;
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls="mobile-menu"
        aria-label={open ? 'Close menu' : 'Open menu'}
        onClick={() => setOpen((o) => !o)}
        className="flex size-8 shrink-0 items-center justify-center border border-line text-text-2 transition-colors hover:text-text md:hidden"
      >
        {open ? <X className="size-4" aria-hidden="true" /> : <Menu className="size-4" aria-hidden="true" />}
      </button>
      {open &&
        createPortal(
          <div
            id="mobile-menu"
            ref={panelRef}
            className="fixed inset-x-0 bottom-0 top-[var(--chrome-h)] z-[60] overflow-auto border-t border-line bg-ink/95 px-5 pb-12 pt-6 backdrop-blur-md md:hidden"
          >
            <p className="hud-label text-text-3">How much to explain</p>
            <div className="mt-3">
              <LevelSwitch compact />
            </div>

            <p className="hud-label mt-8 text-text-3">
              Chapters &middot; {visited.length} of {CHAPTERS.length} opened
            </p>
            <ol className="mt-3 border-t border-line">
              {CHAPTERS.map((chapter) => {
                const here = current?.id === chapter.id;
                const seen = visited.includes(chapter.id);
                return (
                  <li key={chapter.id} className="border-b border-line">
                    <Link
                      to={roomHref(chapter)}
                      aria-current={here ? 'page' : undefined}
                      onClick={() => setOpen(false)}
                      className={`grid grid-cols-[2.25rem_minmax(0,1fr)_1rem] items-baseline gap-3 py-4 ${here ? 'text-text' : 'text-text-2'}`}
                    >
                      <span className={`font-mono text-sm ${chapter.accent}`}>{chapter.code}</span>
                      <span>
                        <span className="block font-display text-2xl leading-tight tracking-tight">{chapter.name}</span>
                        <span className="mt-1 block text-sm leading-relaxed text-text-3">{chapter.question}</span>
                      </span>
                      {seen ? <Check className="size-4 self-center text-pass/80" aria-label="opened" /> : <span />}
                    </Link>
                  </li>
                );
              })}
            </ol>

            <Link
              to="/glossary"
              onClick={() => setOpen(false)}
              className="mt-8 flex items-center gap-3 border border-line px-4 py-3 text-text-2 hover:text-text"
            >
              <BookOpen className="size-4" aria-hidden="true" />
              <span className="font-display text-2xl tracking-tight">Glossary</span>
            </Link>
            <Link
              to="/notebook"
              onClick={() => setOpen(false)}
              className="mt-3 flex items-center gap-3 border border-line px-4 py-3 text-text-2 hover:text-text"
            >
              <NotebookPen className="size-4" aria-hidden="true" />
              <span className="font-display text-2xl tracking-tight">Lab notebook</span>
            </Link>
            <Link
              to="/playground"
              onClick={() => setOpen(false)}
              className="mt-3 flex items-center gap-3 border border-line px-4 py-3 text-text-2 hover:text-text"
            >
              <Atom className="size-4" aria-hidden="true" />
              <span className="font-display text-2xl tracking-tight">Qubit playground</span>
            </Link>
            <Link
              to="/spatial"
              onClick={() => setOpen(false)}
              className="mt-3 flex items-center gap-3 border border-line px-4 py-3 text-text-2 hover:text-text"
            >
              <Box className="size-4" aria-hidden="true" />
              <span className="font-display text-2xl tracking-tight">Spatial lab: 3D, AR, VR</span>
            </Link>
            <Link
              to="/versus"
              onClick={() => setOpen(false)}
              className="mt-3 flex items-center gap-3 border border-line px-4 py-3 text-text-2 hover:text-text"
            >
              <Waves className="size-4" aria-hidden="true" />
              <span className="font-display text-2xl tracking-tight">Shor vs noise, side by side</span>
            </Link>
          </div>,
          document.body,
        )}
    </>
  );
}