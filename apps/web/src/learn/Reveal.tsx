import { type ReactNode, type RefObject, useEffect, useRef, useState } from 'react';

/**
 * True once the element has scrolled into view (or while it is in view, with once = false). Without
 * IntersectionObserver everything counts as visible, so nothing stays hidden.
 *
 * One-time reveals also get a backstop: a slow check that marks the element seen once it is on screen, in case the
 * observer's report is ever missed (seen in a busy or backgrounded window). Content can't stay invisible on screen.
 */
export function useInView<T extends Element>({
  once = true,
  rootMargin = '0px 0px -12% 0px',
  threshold = 0,
}: { once?: boolean; rootMargin?: string; threshold?: number } = {}): [RefObject<T | null>, boolean] {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(() => typeof IntersectionObserver === 'undefined');
  const done = once && inView;

  useEffect(() => {
    const el = ref.current;
    if (!el || done || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        if (entry.isIntersecting) {
          setInView(true);
          if (once) observer.disconnect();
        } else if (!once) {
          setInView(false);
        }
      },
      { rootMargin, threshold },
    );
    observer.observe(el);
    const backstop = once
      ? window.setInterval(() => {
          if (onScreen(el, rootMargin)) setInView(true);
        }, 700)
      : 0;
    return () => {
      observer.disconnect();
      window.clearInterval(backstop);
    };
  }, [once, rootMargin, threshold, done]);

  return [ref, inView];
}

/** Whether any part of the element is inside the window, with the observer's top and bottom margins applied. */
function onScreen(el: Element, rootMargin: string) {
  const box = el.getBoundingClientRect();
  if (box.width === 0 && box.height === 0) return false;
  const parts = rootMargin.trim().split(/\s+/);
  const top = parts[0] ?? '0px';
  const bottom = parts.length >= 3 ? (parts[2] ?? top) : top;
  const px = (v: string) => (v.endsWith('%') ? (parseFloat(v) / 100) * window.innerHeight : parseFloat(v) || 0);
  return box.bottom > -px(top) && box.top < window.innerHeight + px(bottom) && box.right > 0 && box.left < window.innerWidth;
}

/** Fades and lifts its content into place the first time it scrolls into view. Reduced motion: no movement. */
export function Reveal({ children, delay = 0, className = '' }: { children: ReactNode; delay?: number; className?: string }) {
  const [ref, seen] = useInView<HTMLDivElement>();
  return (
    <div
      ref={ref}
      style={{ transitionDelay: seen ? `${delay}ms` : '0ms' }}
      className={`transition-[opacity,translate] duration-700 ease-out motion-reduce:translate-y-0 motion-reduce:opacity-100 motion-reduce:transition-none ${
        seen ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0'
      } ${className}`}
    >
      {children}
    </div>
  );
}