import { useEffect } from 'react';

/**
 * Feeds the cursor position to the framed panel under it, as --mx and --my, for the soft light drawn in styles.css.
 * One passive listener for the whole page, at most one update a frame, and only for a real pointer.
 */
export function useSpotlight() {
  useEffect(() => {
    if (!window.matchMedia('(pointer: fine)').matches) return;
    if (typeof CSS === 'undefined' || !CSS.supports('selector(:has(a))')) return;
    let raf = 0;
    let last: PointerEvent | null = null;
    const apply = () => {
      raf = 0;
      const event = last;
      if (!event || !(event.target instanceof Element)) return;
      const panel = event.target.closest<HTMLElement>(':has(> [data-corners])');
      if (!panel) return;
      const box = panel.getBoundingClientRect();
      panel.style.setProperty('--mx', `${event.clientX - box.left}px`);
      panel.style.setProperty('--my', `${event.clientY - box.top}px`);
    };
    const onMove = (event: PointerEvent) => {
      last = event;
      if (!raf) raf = requestAnimationFrame(apply);
    };
    document.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      document.removeEventListener('pointermove', onMove);
      cancelAnimationFrame(raf);
    };
  }, []);
}