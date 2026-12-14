import { useState } from 'react';

const KET = '\u27e9';

/** The three of us, each one basis state of the footer's qutrit, in the lab's three colours. */
const TEAM = [
  { name: 'Pranav', color: '#8B7CFF', angle: -90 },
  { name: 'Priyanka', color: '#F5C26B', angle: 30 },
  { name: 'Abhi', color: '#5EE7F2', angle: 150 },
] as const;

const C = 20;
const R = 13;
const POINTS = TEAM.map(({ angle }) => [C + R * Math.cos((angle * Math.PI) / 180), C + R * Math.sin((angle * Math.PI) / 180)] as const);

/**
 * A fair three-way measurement from the browser's cryptographic random numbers: 2^32 is one more than a multiple of
 * 3, so the single largest value is thrown away and each outcome is exactly equally likely.
 */
function measure(): number {
  const word = new Uint32Array(1);
  do crypto.getRandomValues(word);
  while (word[0] === 0xffffffff);
  return word[0]! % 3;
}

/**
 * The sign-off at the foot of every page: the three of us as a qutrit, a quantum state with three outcomes, in equal
 * superposition. Pointing at it (or tapping it) measures it: it collapses to one name, each with probability 1/3, and
 * returns to superposition when the pointer leaves. Still when motion is reduced.
 */
export function SiteFooter() {
  const [outcome, setOutcome] = useState<number | null>(null);
  const [last, setLast] = useState(0);
  const [said, setSaid] = useState('');
  const collapse = () => {
    const next = measure();
    setOutcome(next);
    setLast(next);
    return next;
  };
  const shown = TEAM[last]!;
  const measured = outcome !== null;
  return (
    <footer data-qubits-quiet className="relative px-5 pb-24 pt-9 md:pb-9">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-quantum/40 to-transparent"
      />
      <button
        type="button"
        onPointerEnter={(event) => {
          if (event.pointerType !== 'touch' && outcome === null) collapse();
        }}
        onPointerLeave={(event) => {
          if (event.pointerType !== 'touch') setOutcome(null);
        }}
        onFocus={() => {
          if (outcome === null) collapse();
        }}
        onBlur={() => setOutcome(null)}
        onClick={() => setSaid(`Measured: ${TEAM[collapse()]!.name}`)}
        className="mx-auto flex flex-wrap items-center justify-center gap-x-3 gap-y-2 rounded-2xl px-3 py-2"
      >
        <Qutrit outcome={outcome} />
        <span aria-hidden="true" className={`hud-label transition-colors duration-300 ${measured ? 'text-text-2' : 'text-text-3'}`}>
          Entangled by
        </span>
        <span aria-hidden="true" className="grid basis-full font-display text-[1.35rem] leading-none tracking-tight sm:basis-auto sm:text-[1.6rem]">
          <span
            className={`col-start-1 row-start-1 whitespace-nowrap transition-[opacity,filter] duration-300 ${measured ? 'opacity-0 blur-[3px]' : 'opacity-100'}`}
          >
            <span className="text-text-3">(</span>
            {TEAM.map((member, i) => (
              <span key={member.name}>
                {i > 0 && <span className="mx-1.5 text-text-3">+</span>}
                <span className="text-quantum-2/60">|</span>
                <span className="motion-safe:animate-[q-glow_2.4s_ease-in-out_infinite]" style={{ color: member.color, animationDelay: `${-0.8 * i}s` }}>
                  {member.name}
                </span>
                <span className="text-quantum-2/60">{KET}</span>
              </span>
            ))}
            <span className="text-text-3">)</span>
            <span className="ml-1 text-[0.7em] text-text-3">{'/\u221a3'}</span>
          </span>
          <span
            className={`col-start-1 row-start-1 justify-self-center whitespace-nowrap transition-[opacity,transform,filter] duration-300 motion-reduce:transition-none ${
              measured ? 'scale-100 opacity-100' : 'scale-110 opacity-0 blur-[3px]'
            }`}
          >
            <span className="text-quantum-2/70">|</span>
            <span style={{ color: shown.color, textShadow: `0 0 18px ${shown.color}99` }}>{shown.name}</span>
            <span className="text-quantum-2/70">{KET}</span>
          </span>
        </span>
        <span className="sr-only">Entangled by Pranav, Priyanka and Abhi. Measure who made it</span>
      </button>
      <p aria-hidden="true" className="mt-1.5 text-center font-mono text-[10px] tracking-[0.12em] text-text-3">
        {measured ? 'measured \u00b7 each name had probability 1/3' : 'a qutrit in superposition \u00b7 point at it, or tap, to measure'}
      </p>
      <span aria-live="polite" className="sr-only">
        {said}
      </span>
    </footer>
  );
}

/** Three basis states 120 degrees apart. In superposition all three glow in turn; measured, only one is left. */
function Qutrit({ outcome }: { outcome: number | null }) {
  const [still] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  return (
    <svg viewBox="0 0 40 40" className="size-10 shrink-0 overflow-visible" aria-hidden="true">
      <circle cx={C} cy={C} r={R + 3.5} fill="rgb(139 124 255 / 0.07)" stroke="rgb(167 174 203 / 0.45)" strokeWidth="1" />
      {TEAM.map((member, i) => {
        const [x, y] = POINTS[i]!;
        const on = outcome === i;
        return (
          <g key={member.name}>
            <line
              x1={C}
              y1={C}
              x2={x}
              y2={y}
              stroke={member.color}
              strokeWidth={on ? 2 : 1.3}
              strokeLinecap="round"
              opacity={outcome === null ? 0.6 : on ? 1 : 0.08}
            >
              {outcome === null && !still && (
                <animate attributeName="opacity" values="0.25;0.95;0.25" dur="2.4s" begin={`${-0.8 * i}s`} repeatCount="indefinite" />
              )}
            </line>
            <circle cx={x} cy={y} r={on ? 3 : 2.2} fill={member.color} opacity={outcome === null || on ? 1 : 0.25} />
            {on && <circle cx={x} cy={y} r="6.2" fill="none" stroke={member.color} strokeOpacity="0.55" strokeWidth="1" />}
          </g>
        );
      })}
      <circle cx={C} cy={C} r="1.6" fill="#EDEFF7" />
    </svg>
  );
}