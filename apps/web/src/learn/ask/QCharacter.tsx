import { useEffect, useId, useRef, useState } from 'react';

export type QMood = 'idle' | 'talk' | 'think' | 'happy' | 'surprised';

// The electron's orbit: an ellipse (semi-axes 29 and 10) tilted by -20 degrees round the middle of the 64 x 64 box,
// drawn from one end of its long axis to the other and back.
const ORBIT = 'M 4.75 41.92 A 29 10 -20 1 1 59.25 22.08 A 29 10 -20 1 1 4.75 41.92';

/**
 * Q, the lab's guide: a qubit with a face. A glowing sphere with the tail of a Q, an electron on a tilted orbit, and
 * eyes that blink and follow the cursor. Original artwork, drawn here in SVG. Still when motion is reduced.
 */
export function QCharacter({
  size = 56,
  mood = 'idle',
  look = true,
  className = '',
}: {
  size?: number;
  mood?: QMood;
  look?: boolean;
  className?: string;
}) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const ref = useRef<SVGSVGElement>(null);
  const [eye, setEye] = useState({ x: 0, y: 0 });
  const [still] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  // The pupils turn towards the cursor, a little more the further away it is.
  useEffect(() => {
    if (!look || still) return;
    let raf = 0;
    let px = 0;
    let py = 0;
    const update = () => {
      raf = 0;
      const el = ref.current;
      if (!el) return;
      const box = el.getBoundingClientRect();
      const dx = px - (box.left + box.width / 2);
      const dy = py - (box.top + box.height / 2);
      const d = Math.hypot(dx, dy) || 1;
      const k = Math.min(1, d / 260);
      setEye({ x: (dx / d) * 1.7 * k, y: (dy / d) * 1.4 * k });
    };
    const onMove = (event: PointerEvent) => {
      px = event.clientX;
      py = event.clientY;
      if (!raf) raf = requestAnimationFrame(update);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [look, still]);

  const e = mood === 'think' ? { x: 1.1, y: -1.5 } : eye;
  const wide = mood === 'surprised';
  const live = still ? '' : 'q-char-live';

  return (
    <svg
      ref={ref}
      viewBox="0 0 64 64"
      width={size}
      height={size}
      overflow="visible"
      aria-hidden="true"
      className={`q-char overflow-visible ${live} ${className}`}
      data-mood={mood}
    >
      <defs>
        <radialGradient id={`qb${id}`} cx="0.36" cy="0.3" r="0.78">
          <stop offset="0" stopColor="#D9D3FF" />
          <stop offset="0.42" stopColor="#8B7CFF" />
          <stop offset="1" stopColor="#33288A" />
        </radialGradient>
        <linearGradient id={`qt${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8B7CFF" />
          <stop offset="1" stopColor="#5EE7F2" />
        </linearGradient>
        <radialGradient id={`qg${id}`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#8B7CFF" stopOpacity="0.55" />
          <stop offset="1" stopColor="#8B7CFF" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="30" cy="30" r="30" fill={`url(#qg${id})`} className="q-glow" />
      <g className="q-bob">
        <path d={ORBIT} fill="none" stroke="#5EE7F2" strokeOpacity="0.4" strokeWidth="1.2" />
        <path d="M 42.5 42.5 L 52 52" stroke={`url(#qt${id})`} strokeWidth="6.5" strokeLinecap="round" />
        <circle cx="30" cy="30" r="20" fill={`url(#qb${id})`} />
        <circle cx="30" cy="30" r="20" fill="none" stroke="#5EE7F2" strokeOpacity="0.6" strokeWidth="1.4" />
        <ellipse cx="22.5" cy="19.5" rx="6" ry="3.2" fill="#FFFFFF" opacity="0.28" transform="rotate(-28 22.5 19.5)" />
        <g className="q-eyes">
          <ellipse cx="23.2" cy="28.5" rx={wide ? 4.8 : 4.3} ry={wide ? 6 : 5.1} fill="#F6F7FF" />
          <ellipse cx="36.8" cy="28.5" rx={wide ? 4.8 : 4.3} ry={wide ? 6 : 5.1} fill="#F6F7FF" />
          <circle cx={23.2 + e.x} cy={29 + e.y} r={wide ? 1.9 : 2.3} fill="#0B0D18" />
          <circle cx={36.8 + e.x} cy={29 + e.y} r={wide ? 1.9 : 2.3} fill="#0B0D18" />
          <circle cx={24 + e.x} cy={28.1 + e.y} r="0.75" fill="#FFFFFF" />
          <circle cx={37.6 + e.x} cy={28.1 + e.y} r="0.75" fill="#FFFFFF" />
        </g>
        {mood === 'surprised' ? (
          <ellipse cx="30" cy="38.4" rx="2" ry="2.5" fill="#0B0D18" />
        ) : mood === 'happy' ? (
          <path d="M 25 36.5 Q 30 41.5 35 36.5" fill="none" stroke="#0B0D18" strokeWidth="1.9" strokeLinecap="round" />
        ) : mood === 'talk' ? (
          <ellipse className="q-talk" cx="30" cy="38" rx="2.7" ry="1.9" fill="#0B0D18" />
        ) : mood === 'think' ? (
          <path d="M 26.5 38.4 Q 30 37.2 33.5 38.4" fill="none" stroke="#0B0D18" strokeWidth="1.7" strokeLinecap="round" />
        ) : (
          <path d="M 26.2 37.2 Q 30 40 33.8 37.2" fill="none" stroke="#0B0D18" strokeWidth="1.7" strokeLinecap="round" />
        )}
        <circle r="2.6" fill="#5EE7F2" cx={still ? 59.25 : 0} cy={still ? 22.08 : 0}>
          {!still && <animateMotion dur={mood === 'think' ? '1.6s' : '4.8s'} repeatCount="indefinite" path={ORBIT} />}
        </circle>
      </g>
    </svg>
  );
}