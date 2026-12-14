import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Play } from 'lucide-react';

/**
 * A button-like link from an explanation into the live lab, already set up: the room, the step and the settings come
 * from the address (see labHref and useLabQuery).
 */
export function ShowMe({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="group inline-flex items-center gap-2 border border-quantum-2/50 bg-quantum-2/10 px-3 py-1.5 font-mono text-xs tracking-[0.04em] text-quantum-2 transition-colors hover:bg-quantum-2/20 hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-quantum-2"
    >
      <Play className="size-3 fill-current transition-transform group-hover:scale-110" aria-hidden="true" />
      {children}
    </Link>
  );
}