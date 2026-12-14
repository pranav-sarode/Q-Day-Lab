import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Scrolling that follows the address: a new page starts at the top, and a #hash (like /shor?step=3#lab or /#mosca)
 * scrolls to that element, waiting up to 3 seconds for rooms that load lazily. Glossary entries (#term-...) are left
 * to the glossary page, which also clears its filters first.
 */
export function useHashScroll() {
  const { pathname, search, hash, key } = useLocation();
  const lastPath = useRef<string | null>(null);

  useEffect(() => {
    const samePage = lastPath.current === pathname;
    lastPath.current = pathname;
    if (!hash) {
      if (!samePage) window.scrollTo(0, 0);
      return;
    }
    const id = decodeURIComponent(hash.slice(1));
    if (id.startsWith('term-')) return;
    let tries = 0;
    let timer = 0;
    const attempt = () => {
      const target = document.getElementById(id);
      if (target) {
        target.scrollIntoView({ block: 'start', behavior: samePage && !reduceMotion() ? 'smooth' : 'auto' });
        return;
      }
      if (tries++ < 60) timer = window.setTimeout(attempt, 50);
    };
    attempt();
    return () => window.clearTimeout(timer);
  }, [pathname, search, hash, key]);
}