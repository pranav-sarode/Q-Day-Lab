import { type KeyboardEvent, type PointerEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { type Basis2, det2, dot2, gaussReduce, norm2 } from '@qday/lattice';
import { Instrument } from '../components/Instrument';
import { FilmLink } from '../learn/FilmLink';
import { useLabQuery } from '../learn/labQuery';
import type { Room } from '../rooms';

type V = [number, number];

const GOLD = '#F5C26B';
const CYAN = '#5EE7F2';
const DOT = '#A7AECB';
/** Arrow tips stay inside -LIMIT .. LIMIT on both axes. */
const LIMIT = 20;
const EXAMPLE: Basis2 = [
  [8, 14],
  [7, 11],
];

const len = (v: V) => Math.sqrt(norm2(v));
const fix = (x: number, d = 3) => x.toFixed(d);
const vec = (v: V) => `(${v[0]}, ${v[1]})`;
const random = () => crypto.getRandomValues(new Uint32Array(1))[0]! / 4294967296;
const int = (lo: number, hi: number) => lo + Math.floor(random() * (hi - lo + 1));

type Frame =
  | { phase: 0; basis: Basis2 }
  | { phase: 1; basis: Basis2; before: Basis2; swapped: boolean; round: number }
  | { phase: 2; basis: Basis2; dot: number; nn: number; mu: number; round: number }
  | { phase: 3; basis: Basis2; before: Basis2; mu: number; round: number; stops: boolean }
  | { phase: 4; basis: Basis2 };

/** The engine's step trace, regrouped into the five phases on the rail: one Order, Project, Size-reduce per round. */
function framesOf(input: Basis2): Frame[] {
  const { steps } = gaussReduce(input);
  const frames: Frame[] = [{ phase: 0, basis: input }];
  let round = 1;
  let prev = input;
  steps.forEach((s, i) => {
    if (i === 0 && s.kind !== 'swap') frames.push({ phase: 1, basis: input, before: input, swapped: false, round });
    if (s.kind === 'swap') {
      if (i > 0) round += 1;
      frames.push({ phase: 1, basis: s.basis, before: prev, swapped: true, round });
    } else if (s.kind === 'project') {
      frames.push({ phase: 2, basis: s.basis, dot: dot2(s.basis[0], s.basis[1]), nn: norm2(s.basis[0]), mu: s.mu, round });
    } else if (s.kind === 'reduce') {
      frames.push({ phase: 3, basis: s.basis, before: prev, mu: s.mu, round, stops: steps[i + 1]?.kind === 'done' });
    } else {
      frames.push({ phase: 4, basis: s.basis });
    }
    prev = s.basis;
  });
  return frames;
}

/** A random lattice with a short basis, disguised by whole-number moves that keep the lattice (b2 += m b1, b1 += m b2). */
function randomSkewed(): Basis2 {
  for (let attempt = 0; attempt < 500; attempt++) {
    let b1: V = [int(-4, 4), int(-4, 4)];
    let b2: V = [int(-4, 4), int(-4, 4)];
    const d = Math.abs(det2([b1, b2]));
    if (d < 4 || d > 24) continue;
    for (let k = 0; k < 3; k++) {
      const m = int(1, 3) * (random() < 0.5 ? -1 : 1);
      if (k % 2 === 0) b2 = [b2[0] + m * b1[0], b2[1] + m * b1[1]];
      else b1 = [b1[0] + m * b2[0], b1[1] + m * b2[1]];
    }
    const big = Math.max(Math.abs(b1[0]), Math.abs(b1[1]), Math.abs(b2[0]), Math.abs(b2[1]));
    if (big > LIMIT || big < 9) continue;
    if (gaussReduce([b1, b2]).steps.length < 6) continue;
    return [b1, b2];
  }
  return EXAMPLE;
}

/** Every lattice point m b1 + n b2 inside the square -E .. E, found from the reduced basis (Cramer's rule bounds m and n). */
function pointsInView(reduced: Basis2, E: number): V[] {
  const [r1, r2] = reduced;
  const d = Math.abs(det2(reduced));
  const K1 = Math.ceil((E * Math.SQRT2 * len(r2)) / d);
  const K2 = Math.ceil((E * Math.SQRT2 * len(r1)) / d);
  const out: V[] = [];
  for (let m = -K1; m <= K1; m++) {
    for (let n = -K2; n <= K2; n++) {
      const x = m * r1[0] + n * r2[0];
      const y = m * r1[1] + n * r2[1];
      if (Math.abs(x) <= E && Math.abs(y) <= E) out.push([x, y]);
    }
  }
  return out;
}

/** The smallest nonzero |m b1 + n b2|^2 over |m|, |n| <= range: an independent check on the final answer. */
function bruteShortest(b: Basis2, range = 50): number {
  let best = Infinity;
  for (let m = -range; m <= range; m++) {
    for (let n = -range; n <= range; n++) {
      if (m === 0 && n === 0) continue;
      const x = m * b[0][0] + n * b[1][0];
      const y = m * b[0][1] + n * b[1][1];
      best = Math.min(best, x * x + y * y);
    }
  }
  return best;
}

/** How far out the view reaches for a frame: fixed while picking (so dragging never rescales), then fit to the vectors. */
function extentFor(frame: Frame): number {
  if (frame.phase === 0) return LIMIT + 1;
  const vs: V[] = [frame.basis[0], frame.basis[1]];
  if (frame.phase === 1 || frame.phase === 3) vs.push(frame.before[1]);
  const reach = Math.max(...vs.map((v) => Math.max(Math.abs(v[0]), Math.abs(v[1]))));
  if (frame.phase === 4) return Math.max(7, 3 * len(frame.basis[0]));
  return Math.max(7, 1.25 * reach + 1);
}

/** Ease a number toward its target, so the view zooms instead of jumping. */
function useEased(target: number, ms = 450) {
  const [value, setValue] = useState(target);
  const current = useRef(target);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      current.current = target;
      setValue(target);
      return;
    }
    const from = current.current;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      const v = from + (target - from) * (1 - (1 - t) ** 3);
      current.current = v;
      setValue(v);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return value;
}

function Root({ n }: { n: number }) {
  const r = Math.round(Math.sqrt(n));
  return r * r === n ? <>{r}</> : <>&radic;{n}</>;
}

/** Stage titles: the HUD label is uppercase, which would turn mu into a capital M, so mu keeps its case. */
const PHASE_TITLE: ReactNode[] = [
  <>Pick a basis</>,
  <>Order by length</>,
  <>
    Project <span className="normal-case">(&mu;)</span>
  </>,
  <>Size-reduce</>,
  <>Shortest vector</>,
];

const PHASE_TEXT = [
  'Two vectors with whole-number coordinates generate a lattice: every point m*b1 + n*b2 for whole numbers m and n. The same lattice has many bases, and a long, skewed one hides its short vectors.',
  'Gauss reduction keeps b1 the shorter of the two vectors. If b2 is shorter, the two swap places.',
  'Project b2 onto the line through b1. The ratio mu = <b1, b2> / <b1, b1> says how many copies of b1 fit into that shadow. Only whole copies stay in the lattice, so mu is rounded.',
  'Subtract round(mu) copies of b1 from b2. The pair still generates exactly the same lattice, so the parallelogram keeps its area while b2 gets shorter.',
  'When subtracting can no longer make b2 shorter than b1, stop. In two dimensions b1 is then a shortest nonzero vector of the lattice, guaranteed.',
];

export default function LatticeLab({ room }: { room: Room }) {
  const [input, setInput] = useState<Basis2>(EXAMPLE);
  const [index, setIndex] = useState(0);
  const frames = useMemo(() => framesOf(input), [input]);
  // Links can open a step, e.g. /lattice?step=4#lab jumps to the first size reduction.
  useLabQuery(({ step: at }) => {
    if (at === undefined) return;
    const first = frames.findIndex((f) => f.phase >= at);
    setIndex(first >= 0 ? first : frames.length - 1);
  });
  const frame = frames[Math.min(index, frames.length - 1)]!;
  const reduced = frames[frames.length - 1]!.basis;
  const E = useEased(extentFor(frame));
  const points = useMemo(() => pointsInView(reduced, E), [reduced, E]);
  const brute = useMemo(() => (frame.phase === 4 ? bruteShortest(input) : null), [frame.phase, input]);
  const mus = frames.flatMap((f) => (f.phase === 2 ? [f.mu] : []));
  const rounds = mus.length;

  function choose(next: Basis2) {
    setInput(next);
    setIndex(0);
  }

  return (
    <main className="flex flex-col lg:min-h-[calc(100dvh_-_var(--chrome-h))]">
      <Instrument
        steps={room.steps}
        edge={room.edge}
        activeStep={frame.phase}
        controls={
          <div className="flex flex-col gap-3 text-sm">
            <div className="flex flex-col gap-1.5">
              <p className="hud-label text-text-3">
                Frame {index + 1} of {frames.length}
              </p>
              <div className="flex flex-wrap gap-1">
                {frames.map((f, k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setIndex(k)}
                    aria-current={k === index ? 'step' : undefined}
                    aria-label={`Frame ${k + 1}: ${room.steps[f.phase]}`}
                    title={room.steps[f.phase]}
                    className={`h-7 min-w-7 border px-1 font-mono text-[11px] ${
                      k === index ? 'border-lattice/60 bg-lattice/10 text-text' : 'border-line text-text-3 hover:text-text-2'
                    }`}
                  >
                    {k + 1}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setIndex(Math.max(0, index - 1))}
                className="hud-label border border-line px-2 py-2 text-text-2 hover:text-text"
              >
                Back
              </button>
              <button
                type="button"
                onClick={() => setIndex(Math.min(frames.length - 1, index + 1))}
                className="hud-label border border-lattice/60 bg-lattice/10 px-2 py-2 text-lattice hover:bg-lattice/20"
              >
                Next
              </button>
            </div>
            <button
              type="button"
              onClick={() => setIndex(frames.length - 1)}
              className="hud-label border border-line px-3 py-2 text-text-2 hover:text-text"
            >
              Run to the end
            </button>
            <div className="flex flex-col gap-2 border-t border-line pt-4">
              <p className="hud-label text-text-3">Basis</p>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => choose(EXAMPLE)}
                  className="border border-line px-2 py-1.5 font-mono text-xs text-text-2 hover:text-text"
                >
                  Example
                </button>
                <button
                  type="button"
                  onClick={() => choose(randomSkewed())}
                  className="border border-line px-2 py-1.5 font-mono text-xs text-text-2 hover:text-text"
                >
                  Random
                </button>
              </div>
              <p className="text-xs leading-relaxed text-text-3">
                On frame 1, drag the arrow tips, or click one and use the arrow keys.
              </p>
            </div>
            <p className="text-xs leading-relaxed text-text-3">Computed live in your browser.</p>
          </div>
        }
        stage={
          <div className="absolute inset-0 flex flex-col gap-4 overflow-auto p-6">
            <div>
              <p className={`hud-label ${room.accent}`}>Room {room.code}</p>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                <h1 className="font-display text-5xl tracking-tight">{room.name}</h1>
                <FilmLink />
              </div>
            </div>
            <div className="max-w-3xl">
              <p className="hud-label text-text">
                {PHASE_TITLE[frame.phase]}
                {'round' in frame && <> &middot; round {frame.round}</>}
              </p>
              <p className="mt-2 text-sm leading-relaxed text-text-2">{PHASE_TEXT[frame.phase]}</p>
            </div>
            <div className="flex flex-1 flex-wrap items-center gap-x-8 gap-y-6">
              <Plane frame={frame} E={E} points={points} onMove={frame.phase === 0 ? choose : undefined} />
              <Explain frame={frame} rounds={rounds} />
            </div>
          </div>
        }
        readout={<Readout frame={frame} input={input} index={index} total={frames.length} mus={mus} brute={brute} />}
      />
    </main>
  );
}

/** The plane, y up: lattice points, the basis arrows and their parallelogram, plus what the current phase adds. */
function Plane({ frame, E, points, onMove }: { frame: Frame; E: number; points: V[]; onMove?: (b: Basis2) => void }) {
  const svg = useRef<SVGSVGElement>(null);
  const [dragging, setDragging] = useState<0 | 1 | null>(null);
  const u = E / 160;
  const [b1, b2] = frame.basis;
  const X = (v: V) => v[0];
  const Y = (v: V) => -v[1];

  function place(which: 0 | 1, v: V) {
    if (!onMove) return;
    if (Math.abs(v[0]) > LIMIT || Math.abs(v[1]) > LIMIT) return;
    const next: Basis2 = which === 0 ? [v, b2] : [b1, v];
    if (det2(next) === 0) return;
    if (next[which][0] === frame.basis[which][0] && next[which][1] === frame.basis[which][1]) return;
    onMove(next);
  }
  function pointer(e: PointerEvent<SVGCircleElement>) {
    if (dragging === null || !svg.current) return;
    const m = svg.current.getScreenCTM();
    if (!m) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    place(dragging, [Math.round(p.x), Math.round(-p.y)]);
  }
  function key(which: 0 | 1, e: KeyboardEvent<SVGCircleElement>) {
    const v = frame.basis[which];
    const moves: Record<string, V> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
    const d = moves[e.key];
    if (!d) return;
    e.preventDefault();
    place(which, [v[0] + d[0], v[1] + d[1]]);
  }

  const arrow = (v: V, color: string, width: number, dashed = false, from: V = [0, 0], opacity = 1) => {
    const dx = v[0] - from[0];
    const dy = v[1] - from[1];
    const l = Math.hypot(dx, dy) || 1;
    const ux = dx / l;
    const uy = dy / l;
    const h = 9 * u;
    const w = 4.5 * u;
    const bx = v[0] - h * ux;
    const by = v[1] - h * uy;
    const head = `${v[0]},${-v[1]} ${bx - w * uy},${-(by + w * ux)} ${bx + w * uy},${-(by - w * ux)}`;
    return (
      <g opacity={opacity}>
        <line
          x1={from[0]}
          y1={-from[1]}
          x2={bx}
          y2={-by}
          stroke={color}
          strokeWidth={width * u}
          strokeDasharray={dashed ? `${4 * u} ${3 * u}` : undefined}
        />
        <polygon points={head} fill={color} />
      </g>
    );
  };
  /** A label past the tip, pushed to one side (side = 1 or -1) so two nearly parallel vectors keep their labels apart. */
  const label = (v: V, text: string, color: string, side: number) => {
    const l = len(v) || 1;
    const ux = v[0] / l;
    const uy = v[1] / l;
    return (
      <text
        x={v[0] + (ux * 12 - side * uy * 12) * u}
        y={-(v[1] + (uy * 12 + side * ux * 12) * u)}
        fill={color}
        fontSize={11 * u}
        textAnchor="middle"
        dominantBaseline="middle"
        className="font-mono"
      >
        {text}
      </text>
    );
  };

  const corner: V = [b1[0] + b2[0], b1[1] + b2[1]];
  return (
    <svg
      ref={svg}
      viewBox={`${-E} ${-E} ${2 * E} ${2 * E}`}
      className="size-[min(clamp(16rem,44vh,26rem),calc(100vw-4rem))] shrink-0 touch-none select-none border border-line/60 bg-ink/60"
      role="group"
      aria-label={`Lattice with basis b1 = ${vec(b1)} and b2 = ${vec(b2)}`}
    >
      <line x1={-E} y1={0} x2={E} y2={0} stroke="#232A45" strokeWidth={u} />
      <line x1={0} y1={-E} x2={0} y2={E} stroke="#232A45" strokeWidth={u} />
      <polygon
        points={`0,0 ${X(b1)},${Y(b1)} ${X(corner)},${Y(corner)} ${X(b2)},${Y(b2)}`}
        fill={GOLD}
        fillOpacity={0.08}
        stroke={GOLD}
        strokeOpacity={0.35}
        strokeWidth={u}
      />

      {frame.phase === 2 && <ProjectOverlay frame={frame} E={E} u={u} />}
      {frame.phase === 4 && (
        <circle cx={0} cy={0} r={len(b1)} fill={GOLD} fillOpacity={0.05} stroke={GOLD} strokeWidth={1.2 * u} strokeDasharray={`${5 * u} ${4 * u}`} />
      )}

      {points.map(([x, y]) => (
        <circle key={`${x},${y}`} cx={x} cy={-y} r={2.2 * u} fill={DOT} fillOpacity={0.75} />
      ))}
      <circle cx={0} cy={0} r={3.2 * u} fill="#EDEFF7" />

      {frame.phase === 3 && (
        <>
          {arrow(frame.before[1], CYAN, 1.5, true, [0, 0], 0.45)}
          {arrow(b2, GOLD, 1.5, true, frame.before[1], 0.9)}
          {label(frame.before[1], 'old b2', CYAN, -1)}
        </>
      )}
      {arrow(b2, CYAN, 2.2)}
      {arrow(b1, GOLD, 2.2)}
      {label(b1, 'b1', GOLD, 1)}
      {label(b2, 'b2', CYAN, -1)}

      {onMove &&
        ([0, 1] as const).map((which) => {
          const v = frame.basis[which];
          return (
            <circle
              key={which}
              cx={v[0]}
              cy={-v[1]}
              r={8 * u}
              fill={which === 0 ? GOLD : CYAN}
              fillOpacity={dragging === which ? 0.35 : 0.15}
              stroke={which === 0 ? GOLD : CYAN}
              strokeWidth={1.2 * u}
              tabIndex={0}
              role="button"
              aria-label={`Tip of b${which + 1} at ${vec(v)}. Drag it, or use the arrow keys.`}
              className="cursor-grab outline-none focus-visible:stroke-[#EDEFF7]"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                setDragging(which);
              }}
              onPointerMove={pointer}
              onPointerUp={() => setDragging(null)}
              onPointerCancel={() => setDragging(null)}
              onKeyDown={(e) => key(which, e)}
            />
          );
        })}
    </svg>
  );
}

/** The projection of b2 onto the line through b1, the whole multiples of b1 along it, and the nearest one. */
function ProjectOverlay({ frame, E, u }: { frame: Extract<Frame, { phase: 2 }>; E: number; u: number }) {
  const [b1, b2] = frame.basis;
  const l = len(b1);
  const dir: V = [b1[0] / l, b1[1] / l];
  const reach = 3 * E;
  const t = frame.dot / frame.nn;
  const foot: V = [t * b1[0], t * b1[1]];
  const ticks: number[] = [];
  const most = Math.ceil((E * Math.SQRT2) / l);
  for (let k = -most; k <= most; k++) ticks.push(k);
  return (
    <g>
      <line
        x1={-reach * dir[0]}
        y1={reach * dir[1]}
        x2={reach * dir[0]}
        y2={-reach * dir[1]}
        stroke={GOLD}
        strokeOpacity={0.35}
        strokeWidth={u}
        strokeDasharray={`${3 * u} ${3 * u}`}
      />
      {ticks.map((k) => (
        <circle key={k} cx={k * b1[0]} cy={-k * b1[1]} r={2.6 * u} fill="none" stroke={GOLD} strokeOpacity={0.6} strokeWidth={u} />
      ))}
      <line x1={b2[0]} y1={-b2[1]} x2={foot[0]} y2={-foot[1]} stroke={CYAN} strokeOpacity={0.7} strokeWidth={u} strokeDasharray={`${2 * u} ${2 * u}`} />
      <circle cx={foot[0]} cy={-foot[1]} r={3 * u} fill={CYAN} />
      <circle cx={frame.mu * b1[0]} cy={-frame.mu * b1[1]} r={5 * u} fill="none" stroke={GOLD} strokeWidth={1.5 * u} />
    </g>
  );
}

function Line({ children, tone = 'text-text' }: { children: ReactNode; tone?: string }) {
  return <p className={tone}>{children}</p>;
}

function Explain({ frame, rounds }: { frame: Frame; rounds: number }) {
  const [b1, b2] = frame.basis;
  return (
    <div className="flex min-w-0 max-w-sm flex-1 basis-64 flex-col gap-2 font-mono text-xs leading-relaxed">
      {frame.phase === 0 && (
        <>
          <Line>
            b1 = {vec(b1)}, b2 = {vec(b2)}
          </Line>
          <Line tone="text-text-2">Every dot is m&middot;b1 + n&middot;b2 for whole numbers m and n.</Line>
          <Line tone="text-text-2">
            The shaded parallelogram has area |det| = {Math.abs(det2(frame.basis))}: one lattice point per{' '}
            {Math.abs(det2(frame.basis))} square units.
          </Line>
          <Line tone="text-text-3">Drag the tips; they snap to whole numbers.</Line>
        </>
      )}
      {frame.phase === 1 && (
        <>
          <Line tone="text-text-2">
            |b1|&sup2; = {norm2(frame.before[0])}, |b2|&sup2; = {norm2(frame.before[1])}
          </Line>
          {frame.swapped ? (
            <Line>
              b2 is shorter, so they swap: b1 = {vec(b1)}, b2 = {vec(b2)}.
            </Line>
          ) : (
            <Line>b1 is already the shorter one. No swap.</Line>
          )}
        </>
      )}
      {frame.phase === 2 && (
        <>
          <Line tone="text-text-2">
            &mu; = &#10216;b1, b2&#10217; / &#10216;b1, b1&#10217;
          </Line>
          <Line>
            &nbsp;&nbsp;= {frame.dot} / {frame.nn} &asymp; {fix(frame.dot / frame.nn)}
          </Line>
          <Line>
            nearest whole number: <span className="text-lattice">{frame.mu}</span>
          </Line>
          {frame.mu === 0 ? (
            <Line tone="text-text-2">It rounds to 0: no whole multiple of b1 makes b2 shorter. Stop.</Line>
          ) : (
            <Line tone="text-text-3">Cyan dot: b2&apos;s shadow on the line. Gold ring: {frame.mu}&middot;b1.</Line>
          )}
        </>
      )}
      {frame.phase === 3 && (
        <>
          <Line>
            b2 &minus; {frame.mu}&middot;b1 = {vec(frame.before[1])} &minus; {frame.mu}&middot;{vec(b1)} = {vec(b2)}
          </Line>
          <Line tone="text-text-2">
            |b2|&sup2;: {norm2(frame.before[1])} &rarr; {norm2(b2)}
          </Line>
          <Line tone="text-text-2">
            {frame.stops ? 'b2 is no longer shorter than b1, so Gauss stops here.' : 'b2 is now shorter than b1, so the next round swaps them.'}
          </Line>
          <Line tone="text-text-3">Same lattice: |det| is still {Math.abs(det2(frame.basis))}.</Line>
        </>
      )}
      {frame.phase === 4 && (
        <>
          <Line>
            b1 = {vec(b1)} is a shortest nonzero vector: length <Root n={norm2(b1)} />
            {Number.isInteger(len(b1)) ? '' : <> &asymp; {fix(len(b1))}</>}.
          </Line>
          <Line tone="text-text-2">No lattice point lies strictly inside the circle except 0.</Line>
          <Line tone="text-text-2">
            Done in {rounds} {rounds === 1 ? 'round' : 'rounds'}. Final basis b1 = {vec(b1)}, b2 = {vec(b2)}.
          </Line>
          <Line tone="text-text-3">
            In two dimensions this is exact. In hundreds of dimensions no fast way to find the shortest vector is known, and
            lattice cryptography such as ML-KEM relies on that.
          </Line>
        </>
      )}
    </div>
  );
}

function Readout(props: { frame: Frame; input: Basis2; index: number; total: number; mus: number[]; brute: number | null }) {
  const { frame, input, index, total, mus, brute } = props;
  const [b1, b2] = frame.basis;
  const d = Math.abs(det2(frame.basis));
  const cos = dot2(b1, b2) / (len(b1) * len(b2));
  const angle = (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
  const skew = (len(b1) * len(b2)) / d;
  return (
    <div className="flex flex-col gap-4 text-sm">
      <section>
        <p className="hud-label text-text-3">
          Basis &middot; frame {index + 1} of {total}
        </p>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 font-mono text-xs">
          <dt className="text-lattice">b1</dt>
          <dd className="text-text">
            {vec(b1)} <span className="text-text-3">&middot; |b1|&sup2; = {norm2(b1)}</span>
          </dd>
          <dt className="text-quantum-2">b2</dt>
          <dd className="text-text">
            {vec(b2)} <span className="text-text-3">&middot; |b2|&sup2; = {norm2(b2)}</span>
          </dd>
        </dl>
      </section>

      <section>
        <p className="hud-label text-text-3">Lattice</p>
        <p className="mt-2 font-display text-4xl leading-none tracking-tight text-text">|det| = {d}</p>
        <p className="mt-1 font-mono text-xs text-pass">
          &#10003; same as frame 1 ({Math.abs(det2(input))}): same lattice
        </p>
      </section>

      <section>
        <p className="hud-label text-text-3">Shape</p>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 font-mono text-xs">
          <dt className="text-text-3">angle b1, b2</dt>
          <dd className="text-text">{angle.toFixed(1)}&deg;</dd>
          <dt className="text-text-3">skew</dt>
          <dd className="text-text">{skew.toFixed(3)}</dd>
        </dl>
        <p className="mt-1 text-[11px] leading-relaxed text-text-3">
          Skew is |b1||b2| / |det|: 1 means square corners. A Gauss-reduced basis always has skew at most 2/&radic;3 &asymp; 1.155.
        </p>
      </section>

      <section>
        <p className="hud-label text-text-3">Rounds</p>
        <p className="mt-2 font-mono text-xs text-text">
          {mus.length} {mus.length === 1 ? 'round' : 'rounds'}, &mu; = {mus.join(', ')}
        </p>
        {frame.phase === 4 && brute !== null && (
          <p className={`mt-1 font-mono text-xs ${brute === norm2(b1) ? 'text-pass' : 'text-break'}`}>
            {brute === norm2(b1) ? <>&#10003;</> : <>&#10007;</>} brute force over |m|, |n| &le; 50: shortest |v|&sup2; = {brute}
          </p>
        )}
      </section>

      <p className="border-t border-line pt-3 text-[11px] leading-relaxed text-text-3">
        Exact whole-number arithmetic from the tested engine; only lengths and angles are rounded for display.
      </p>
    </div>
  );
}