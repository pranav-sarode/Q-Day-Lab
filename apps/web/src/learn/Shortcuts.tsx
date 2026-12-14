import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router';
import { Corners } from '../components/Instrument';
import { WALKTHROUGH_ON } from '../components/Walkthrough';
import { CHAPTERS, chapterAt, roomHref } from './chapters';

export function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || typeof el.tagName !== 'string') return false;
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable;
}

const KEYS: [string, string][] = [
  ['[', 'Previous chapter'],
  [']', 'Next chapter'],
  ['g', 'Open the glossary'],
  ['n', 'Open your lab notebook'],
  ['p', 'Open the qubit playground'],
  ['v', 'Open the spatial lab: 3D, AR and VR'],
  ['t', 'Start the guided tour'],
  ...(WALKTHROUGH_ON ? [['w', 'Watch the demo walkthrough video'] satisfies [string, string]] : []),
  ['q', 'Ask Q, your guide: questions, explanations, take me anywhere'],
  ['/', 'Search the glossary (on the glossary page)'],
  ['Enter', 'Open an underlined word you have tabbed to'],
  ['Esc', 'Close a word card, menu or this list'],
  ['?', 'Show this list'],
];

function HelpDialog({ onClose }: { onClose: () => void }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      } else if (event.key === 'Tab') {
        // One control inside: keep focus in the dialog.
        event.preventDefault();
        closeRef.current?.focus();
      }
    }
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      opener?.focus?.();
    };
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-ink/70 p-6 backdrop-blur-sm" onClick={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcuts-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md border border-line bg-surface p-6 outline-none motion-safe:animate-[term-in_140ms_ease-out]"
      >
        <Corners />
        <p className="hud-label text-quantum-2">Keyboard</p>
        <h2 id="shortcuts-title" className="mt-2 font-display text-3xl tracking-tight">
          Shortcuts
        </h2>
        <dl className="mt-5 grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-4 gap-y-2.5 text-sm">
          {KEYS.map(([key, what]) => (
            <div key={key} className="contents">
              <dt>
                <kbd className="border border-line bg-ink px-1.5 py-0.5 font-mono text-xs text-text">{key}</kbd>
              </dt>
              <dd className="text-text-2">{what}</dd>
            </div>
          ))}
        </dl>
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          className="hud-label mt-6 border border-line px-3 py-2 text-text-2 hover:border-text-3 hover:text-text"
        >
          Close
        </button>
      </div>
    </div>,
    document.body,
  );
}

/** [ and ] turn the pages, g opens the glossary, ? lists the shortcuts. Ignored while typing or with modifier keys. */
export function Shortcuts() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target)) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const current = chapterAt(pathname);
      const at = current ? CHAPTERS.findIndex((c) => c.id === current.id) : -1;
      if (event.key === ']') {
        const next = at < 0 ? CHAPTERS[0] : CHAPTERS[at + 1];
        if (next) navigate(roomHref(next));
      } else if (event.key === '[') {
        const prev = at > 0 ? CHAPTERS[at - 1] : undefined;
        if (prev) navigate(roomHref(prev));
      } else if (event.key === 'g') {
        navigate('/glossary');
      } else if (event.key === 'n') {
        navigate('/notebook');
      } else if (event.key === 'p') {
        navigate('/playground');
      } else if (event.key === 'v') {
        navigate('/spatial');
      } else if (event.key === 't') {
        navigate('/?tour=1');
      } else if (event.key === 'q') {
        window.dispatchEvent(new Event('qday:ask'));
      } else if (event.key === 'w' && WALKTHROUGH_ON) {
        window.dispatchEvent(new Event('qday:walkthrough'));
      } else if (event.key === '?') {
        setOpen(true);
      } else {
        return;
      }
      event.preventDefault();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [pathname, navigate]);

  return open ? <HelpDialog onClose={close} /> : null;
}