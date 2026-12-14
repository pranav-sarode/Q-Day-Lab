import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Play, Sparkles, X } from 'lucide-react';

/** Opens the walkthrough from anywhere: the landing page's button, Q, or the w key. */
export const openWalkthrough = () => window.dispatchEvent(new Event('qday:walkthrough'));

/**
 * The walkthrough is being re-recorded as a longer demo of the whole site. Until the new video is in public/films,
 * every way into it (the landing card, the w key, Q) is off; turning this on brings them all back.
 */
export const WALKTHROUGH_ON = false;

/**
 * The landing page's way into the walkthrough: a small card like the chapters' film cards, with a silent loop from the
 * walkthrough (still with reduced motion), a frosted play button and a Recommended tag.
 */
export function WalkthroughButton({ className = '' }: { className?: string }) {
  const [still] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  return (
    <button
      type="button"
      onClick={openWalkthrough}
      className={`glow-ring group relative flex items-center gap-3 rounded-xl bg-surface/70 p-1.5 pr-4 text-left shadow-[0_18px_44px_-22px_rgb(94_231_242/0.7)] backdrop-blur-sm transition-transform duration-300 hover:-translate-y-0.5 motion-reduce:transition-none ${className}`}
    >
      <span className="relative block aspect-video w-28 shrink-0 overflow-hidden rounded-lg border border-quantum-2/30 bg-ink">
        <video
          src="/films/preview/walkthrough.mp4"
          poster="/films/preview/walkthrough.jpg"
          muted
          loop
          playsInline
          autoPlay={!still}
          preload="metadata"
          aria-hidden="true"
          tabIndex={-1}
          className="size-full object-cover opacity-85 transition-opacity duration-500 group-hover:opacity-100"
        />
        <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-ink/55 to-transparent" />
        <span
          aria-hidden="true"
          className="absolute left-1/2 top-1/2 grid size-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-white/40 bg-white/15 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.35)] backdrop-blur-md transition-[transform,background-color] duration-300 group-hover:scale-110 group-hover:bg-white/25 motion-reduce:transition-none"
        >
          <Play className="size-3.5 translate-x-px fill-current" />
        </span>
      </span>
      <span className="flex flex-col gap-1">
        <span className="inline-flex w-fit items-center gap-1 rounded-full border border-quantum-2/45 bg-quantum-2/10 px-1.5 py-px font-mono text-[9.5px] uppercase tracking-[0.14em] text-quantum-2">
          <Sparkles className="size-2.5" aria-hidden="true" />
          Recommended
        </span>
        <span className="font-mono text-[11px] uppercase leading-tight tracking-[0.12em] text-text">Watch the 2-minute walkthrough</span>
        <span className="font-mono text-[10px] text-text-3">
          <span className="sr-only">, </span>Narrated &middot; subtitles
        </span>
      </span>
    </button>
  );
}

/**
 * The 2-minute narrated walkthrough of the whole lab (public/films/walkthrough.mp4, recorded from this site), in a
 * player over the page, with English subtitles under the player's CC button. Esc, the close button or a click outside
 * closes it.
 */
export function Walkthrough() {
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const back = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const show = () => {
      back.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setOpen(true);
    };
    window.addEventListener('qday:walkthrough', show);
    return () => window.removeEventListener('qday:walkthrough', show);
  }, []);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      setOpen(false);
    };
    document.addEventListener('keydown', onKey, true);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = overflow;
      back.current?.focus();
    };
  }, [open]);

  if (!open) return null;
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="walkthrough-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) setOpen(false);
      }}
      className="fixed inset-0 z-[92] flex flex-col items-center justify-center bg-ink/95 p-4 backdrop-blur-md motion-safe:animate-[page-in_0.3s_ease-out_both] sm:p-8"
    >
      <div className="flex w-[min(64rem,100%,calc((100dvh-9rem)*16/9))] items-center justify-between gap-4 pb-3">
        <p id="walkthrough-title" className="hud-label text-quantum-2">
          Q-Day Lab &middot; the 2-minute walkthrough
        </p>
        <button
          ref={closeRef}
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Close the walkthrough"
          className="flex size-9 items-center justify-center rounded-full border border-line text-text-2 transition-colors hover:border-text-3 hover:text-text"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
      <video
        className="aspect-video w-[min(64rem,100%,calc((100dvh-9rem)*16/9))] rounded-2xl border border-line bg-black shadow-[0_30px_90px_-30px_rgb(139_124_255/0.6)]"
        controls
        autoPlay
        playsInline
        preload="metadata"
        src="/films/walkthrough.mp4"
      >
        <track kind="subtitles" srcLang="en" label="English" src="/films/walkthrough.vtt" />
      </video>
      <p className="mt-3 w-[min(64rem,100%,calc((100dvh-9rem)*16/9))] text-center text-xs text-text-3">
        Recorded from this site. The voice is Kokoro, an open-source voice model; subtitles are under the player&apos;s CC button.
      </p>
    </div>,
    document.body,
  );
}