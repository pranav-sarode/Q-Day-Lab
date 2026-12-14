import { type MouseEvent, useMemo, useState } from 'react';
import { type Basis2, gaussReduce } from '@qday/lattice';
import { C, clamp01, easeInOut, lerp, mono, seg } from '../anim';
import { chapterById, labHref } from '../chapters';
import type { FilmClip } from '../Film';
import { Challenge, LearnSection, Leveled, Predict, Quiz, RealVsToy, StoryCard } from '../kit';
import { type FilmSceneProps, Scene } from '../Scene';
import { ShowMe } from '../ShowMe';
import { Term } from '../Term';

type V = [number, number];
const BAD: Basis2 = [
  [8, 14],
  [7, 11],
];
const GOOD: Basis2 = [
  [1, 3],
  [3, -1],
];
const len = (v: V) => Math.hypot(v[0], v[1]);
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1]];
const scale = (k: number, a: V): V => [k * a[0], k * a[1]];

/** Lattice points i*(1, 3) + j*(3, -1) inside |x| <= X, |y| <= Y. */
function latticePoints(X: number, Y: number): V[] {
  const out: V[] = [];
  for (let i = -30; i <= 30; i++) {
    for (let j = -30; j <= 30; j++) {
      const p = add(scale(i, GOOD[0]), scale(j, GOOD[1]));
      if (Math.abs(p[0]) <= X && Math.abs(p[1]) <= Y) out.push(p);
    }
  }
  return out;
}

/** An arrow from (x1, y1) to (x2, y2) in screen coordinates. */
function Arrow({ x1, y1, x2, y2, color, width = 3, opacity = 1 }: { x1: number; y1: number; x2: number; y2: number; color: string; width?: number; opacity?: number }) {
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const size = Math.hypot(x2 - x1, y2 - y1);
  if (size < 1) return null;
  const hx = x2 - 10 * Math.cos(ang);
  const hy = y2 - 10 * Math.sin(ang);
  return (
    <g opacity={opacity}>
      <line x1={x1} y1={y1} x2={hx} y2={hy} stroke={color} strokeWidth={width} strokeLinecap="round" />
      <path d={`M ${x2} ${y2} L ${hx - 5.5 * Math.sin(ang)} ${hy + 5.5 * Math.cos(ang)} L ${hx + 5.5 * Math.sin(ang)} ${hy - 5.5 * Math.cos(ang)} Z`} fill={color} />
    </g>
  );
}

/* ---------- 1. Same dots, different bases ---------- */

const O1 = { x: 320, y: 192, k: 12 };
const sx1 = (v: V) => O1.x + v[0] * O1.k;
const sy1 = (v: V) => O1.y - v[1] * O1.k;
const POINTS1 = latticePoints(25, 15);
const PATH: V[] = [
  [0, 0],
  [1, 3],
  [2, 6],
  [5, 5],
  [8, 4],
  [11, 3],
];

function BasesScene({ time }: FilmSceneProps) {
  return (
    <Scene
      time={time}
      label="A lattice of dots. Two short arrows, (1, 3) and (3, -1), reach every dot in whole steps; two long arrows, (8, 14) and (7, 11), reach exactly the same dots. Both parallelograms have area 10."
      duration={9.4}
      captions={[
        { at: 0, text: 'A lattice: an endless, regular pattern of dots.' },
        { at: 1.4, text: 'Two short arrows, the basis, reach every dot by whole steps: forwards or backwards, any number of times.' },
        { at: 3.2, text: 'For example 2 steps of one arrow and 3 of the other lands here.' },
        { at: 5.0, text: 'Two long, slanted arrows reach exactly the same dots. Same lattice, different basis.' },
        { at: 7.2, text: 'Both parallelograms have the same area, 10: the determinant, a fingerprint of the lattice.' },
      ]}
    >
      {(t) => {
        const good = seg(t, 1.4, 2.4);
        const pathOn = seg(t, 3.2, 3.5) * (1 - seg(t, 4.7, 5.0));
        const steps = clamp01((t - 3.3) / 1.2) * (PATH.length - 1);
        const bad = seg(t, 5.0, 6.0);
        const areas = seg(t, 7.2, 7.7);
        const g1 = GOOD[0] as V;
        const g2 = GOOD[1] as V;
        const b1 = BAD[0] as V;
        const b2 = BAD[1] as V;
        const quad = (a: V, b: V) => `M ${sx1([0, 0])} ${sy1([0, 0])} L ${sx1(a)} ${sy1(a)} L ${sx1(add(a, b))} ${sy1(add(a, b))} L ${sx1(b)} ${sy1(b)} Z`;
        return (
          <>
            {POINTS1.map((p) => {
              const appear = seg(t, len(p) * 0.04, len(p) * 0.04 + 0.4);
              return <circle key={`${p[0]},${p[1]}`} cx={sx1(p)} cy={sy1(p)} r={2.6} fill={C.text2} opacity={appear * 0.8} />;
            })}
            <circle cx={O1.x} cy={O1.y} r={4} fill={C.text} />
            <path d={quad(g1, g2)} fill={C.cyan} opacity={0.16 * good} />
            <Arrow x1={O1.x} y1={O1.y} x2={lerp(O1.x, sx1(g1), good)} y2={lerp(O1.y, sy1(g1), good)} color={C.cyan} opacity={good > 0 ? 1 : 0} />
            <Arrow x1={O1.x} y1={O1.y} x2={lerp(O1.x, sx1(g2), good)} y2={lerp(O1.y, sy1(g2), good)} color={C.cyan} opacity={good > 0 ? 1 : 0} />
            {/* Whole steps along the short arrows */}
            <g opacity={pathOn}>
              {PATH.slice(0, -1).map((p, i) => {
                const k = clamp01(steps - i);
                if (k <= 0) return null;
                const q = PATH[i + 1]!;
                return <line key={i} x1={sx1(p)} y1={sy1(p)} x2={lerp(sx1(p), sx1(q), k)} y2={lerp(sy1(p), sy1(q), k)} stroke={C.green} strokeWidth={2.5} />;
              })}
              <circle cx={sx1([11, 3])} cy={sy1([11, 3])} r={7} fill="none" stroke={C.green} strokeWidth={2} opacity={steps >= PATH.length - 1 ? 1 : 0} />
            </g>
            <path d={quad(b1, b2)} fill={C.gold} opacity={0.16 * bad} />
            <Arrow x1={O1.x} y1={O1.y} x2={lerp(O1.x, sx1(b1), bad)} y2={lerp(O1.y, sy1(b1), bad)} color={C.gold} opacity={bad > 0 ? 1 : 0} />
            <Arrow x1={O1.x} y1={O1.y} x2={lerp(O1.x, sx1(b2), bad)} y2={lerp(O1.y, sy1(b2), bad)} color={C.gold} opacity={bad > 0 ? 1 : 0} />
            <g opacity={good}>
              <rect x={24} y={22} width={176} height={52} rx={2} fill={C.ink} opacity={0.85} />
              <text x={34} y={44} fill={C.cyan} style={mono} fontSize={15}>
                (1, 3), (3, &minus;1)
              </text>
              <text x={34} y={64} fill={C.cyan} style={mono} fontSize={12} opacity={areas}>
                area 10
              </text>
            </g>
            <g opacity={bad}>
              <rect x={440} y={22} width={176} height={52} rx={2} fill={C.ink} opacity={0.85} />
              <text x={450} y={44} fill={C.gold} style={mono} fontSize={15}>
                (8, 14), (7, 11)
              </text>
              <text x={450} y={64} fill={C.gold} style={mono} fontSize={12} opacity={areas}>
                area 10
              </text>
            </g>
          </>
        );
      }}
    </Scene>
  );
}

/* ---------- 2. Find the shortest arrow ---------- */

const O2 = { x: 236, y: 196, k: 10 };
const sx2 = (v: V) => O2.x + v[0] * O2.k;
const sy2 = (v: V) => O2.y - v[1] * O2.k;
const POINTS2 = latticePoints(21, 18);
const TRIES: { m: number; n: number }[] = [
  { m: 0, n: 1 },
  { m: 1, n: 0 },
  { m: -1, n: 2 },
  { m: 2, n: -3 },
  { m: 3, n: -4 },
  { m: 1, n: -1 },
  { m: 4, n: -5 },
];
const tryVec = (m: number, n: number): V => add(scale(m, BAD[0] as V), scale(n, BAD[1] as V));

function ShortestScene({ time }: FilmSceneProps) {
  return (
    <Scene
      time={time}
      label="Knowing only the long arrows (8, 14) and (7, 11), whole-number combinations are tried one by one; their lengths shrink from 13 down to the square root of 10, the shortest arrow, (1, 3)."
      duration={10.4}
      captions={[
        { at: 0, text: 'Now you only get the long arrows. Find the shortest step that lands on a dot.' },
        { at: 1.0, text: 'Try whole-number mixes of the two arrows, m \u00d7 (8, 14) + n \u00d7 (7, 11), and measure each one...' },
        { at: 6.4, text: '1 \u00d7 (8, 14) \u2212 1 \u00d7 (7, 11) = (1, 3): length \u221a10, the shortest there is.' },
        { at: 8.2, text: 'Flat on a page you can just look. In hundreds of dimensions nobody knows a fast way: that is the Shortest Vector Problem.' },
      ]}
    >
      {(t) => {
        const shown = t < 1.0 ? 0 : Math.min(TRIES.length, Math.floor((t - 1.0) / 0.78) + 1);
        let best = Infinity;
        let bestIdx = -1;
        for (let i = 0; i < shown; i++) {
          const l = len(tryVec(TRIES[i]!.m, TRIES[i]!.n));
          if (l < best - 1e-9) {
            best = l;
            bestIdx = i;
          }
        }
        const current = shown > 0 ? TRIES[shown - 1]! : null;
        const cv = current ? tryVec(current.m, current.n) : null;
        const bv = bestIdx >= 0 ? tryVec(TRIES[bestIdx]!.m, TRIES[bestIdx]!.n) : null;
        const done = t >= 6.4;
        return (
          <>
            {POINTS2.map((p) => (
              <circle key={`${p[0]},${p[1]}`} cx={sx2(p)} cy={sy2(p)} r={2.4} fill={C.text2} opacity={0.75} />
            ))}
            <circle cx={O2.x} cy={O2.y} r={4} fill={C.text} />
            <Arrow x1={O2.x} y1={O2.y} x2={sx2(BAD[0] as V)} y2={sy2(BAD[0] as V)} color={C.gold} width={2} opacity={0.55} />
            <Arrow x1={O2.x} y1={O2.y} x2={sx2(BAD[1] as V)} y2={sy2(BAD[1] as V)} color={C.gold} width={2} opacity={0.55} />
            {cv && !done && <Arrow x1={O2.x} y1={O2.y} x2={sx2(cv)} y2={sy2(cv)} color={C.text} width={2.5} />}
            {bv && <Arrow x1={O2.x} y1={O2.y} x2={sx2(bv)} y2={sy2(bv)} color={done ? C.green : C.cyan} width={3.5} />}

            <rect x={446} y={20} width={180} height={300} rx={2} fill={C.ink} opacity={0.9} />
            <text x={458} y={44} fill={C.text3} style={mono} fontSize={12}>
              m, n
            </text>
            <text x={600} y={44} textAnchor="end" fill={C.text3} style={mono} fontSize={12}>
              length
            </text>
            {TRIES.slice(0, shown).map((tr, i) => {
              const l = len(tryVec(tr.m, tr.n));
              const isBest = i === bestIdx;
              return (
                <g key={i}>
                  <text x={458} y={76 + i * 32} fill={isBest ? (done ? C.green : C.cyan) : C.text2} style={mono} fontSize={15}>
                    {tr.m}, {tr.n}
                  </text>
                  <text x={600} y={76 + i * 32} textAnchor="end" fill={isBest ? (done ? C.green : C.cyan) : C.text2} style={mono} fontSize={15}>
                    {l.toFixed(2)}
                  </text>
                </g>
              );
            })}
            <text x={40} y={340} fill={done ? C.green : C.text2} style={mono} fontSize={16}>
              {bv ? `shortest so far: (${bv[0]}, ${bv[1]}), length ${best.toFixed(2)}` : 'shortest so far: none'}
            </text>
          </>
        );
      }}
    </Scene>
  );
}

/* ---------- 3. Gauss reduction, step by step ---------- */

const GAUSS = gaussReduce(BAD).steps;
const O3 = { x: 170, y: 268, k: 11 };
const sx3 = (v: V) => O3.x + v[0] * O3.k;
const sy3 = (v: V) => O3.y - v[1] * O3.k;
const GSTART = 0.8;
const GSTEP = 1.35;

function GaussScene({ time }: FilmSceneProps) {
  return (
    <Scene
      time={time}
      label="Gauss reduction of the basis (8, 14), (7, 11): order by length, project to get mu, subtract the rounded mu, and repeat, ending with (1, 3) and (3, -1), the shortest vectors."
      duration={GSTART + GSTEP * GAUSS.length + 1.2}
      captions={[
        { at: 0, text: 'Start from the long arrows (8, 14) and (7, 11).' },
        { at: GSTART, text: 'Put the shorter arrow first.' },
        { at: GSTART + GSTEP, text: 'Project the long arrow onto the short one: \u03bc = 1.24 short arrows long. Round it: 1.' },
        { at: GSTART + 2 * GSTEP, text: 'Subtract 1 copy: (8, 14) \u2212 (7, 11) = (1, 3). Much shorter.' },
        { at: GSTART + 3 * GSTEP, text: 'Swap, project again: \u03bc = 4.' },
        { at: GSTART + 5 * GSTEP, text: '(7, 11) \u2212 4 \u00d7 (1, 3) = (3, \u22121). Now \u03bc rounds to 0, so nothing more can shrink.' },
        { at: GSTART + 6 * GSTEP, text: 'Done: (1, 3) is a shortest vector, length \u221a10. In two dimensions Gauss reduction finds it exactly.' },
      ]}
    >
      {(t) => {
        const at = Math.min(GAUSS.length - 1, Math.max(-1, Math.floor((t - GSTART) / GSTEP)));
        const k = at < 0 ? 0 : easeInOut(clamp01((t - GSTART - at * GSTEP) / 0.9));
        const prev: Basis2 = at <= 0 ? BAD : GAUSS[at - 1]!.basis;
        const step = at >= 0 ? GAUSS[at]! : null;
        const now: Basis2 = step ? step.basis : BAD;
        // Arrows move smoothly from the previous basis to this step's basis (a swap just relabels).
        const swap = step?.kind === 'swap';
        const a1: V = swap ? (now[0] as V) : [lerp(prev[0][0], now[0][0], k), lerp(prev[0][1], now[0][1], k)];
        const a2: V = swap ? (now[1] as V) : [lerp(prev[1][0], now[1][0], k), lerp(prev[1][1], now[1][1], k)];
        const projecting = step?.kind === 'project' ? step : null;
        const ratio = projecting ? (projecting as { ratio: number }).ratio : 0;
        const done = step?.kind === 'done';
        const lines: string[] = [];
        if (at >= 0) lines.push('order by length');
        if (at >= 1) lines.push('\u03bc = 1.24, round to 1');
        if (at >= 2) lines.push('b2 \u2212 1\u00b7b1 = (1, 3)');
        if (at >= 3) lines.push('swap: shorter first');
        if (at >= 4) lines.push('\u03bc = 4.00, round to 4');
        if (at >= 5) lines.push('b2 \u2212 4\u00b7b1 = (3, \u22121)');
        if (at >= 6) lines.push('\u03bc rounds to 0: stop');
        const tip = scale(ratio, a1);
        return (
          <>
            <line x1={O3.x - 140} y1={O3.y} x2={O3.x + 200} y2={O3.y} stroke={C.line} />
            <line x1={O3.x} y1={O3.y + 60} x2={O3.x} y2={O3.y - 250} stroke={C.line} />
            {projecting && (
              <g opacity={k}>
                <line x1={O3.x} y1={O3.y} x2={sx3(tip)} y2={sy3(tip)} stroke={C.violet} strokeWidth={2} strokeDasharray="5 5" />
                <line x1={sx3(a2)} y1={sy3(a2)} x2={sx3(tip)} y2={sy3(tip)} stroke={C.violet} strokeWidth={1} strokeDasharray="3 4" />
                <circle cx={sx3(tip)} cy={sy3(tip)} r={3.5} fill={C.violet} />
                <text x={sx3(tip) - 12} y={sy3(tip) + 4} textAnchor="end" fill={C.violet} style={mono} fontSize={14}>
                  &mu; = {ratio.toFixed(2)}
                </text>
              </g>
            )}
            <Arrow x1={O3.x} y1={O3.y} x2={sx3(a2)} y2={sy3(a2)} color={done ? C.green : C.gold} />
            <Arrow x1={O3.x} y1={O3.y} x2={sx3(a1)} y2={sy3(a1)} color={done ? C.green : C.cyan} />
            <text x={sx3(a1) + 8} y={sy3(a1) - 4} fill={done ? C.green : C.cyan} style={mono} fontSize={14}>
              b1
            </text>
            <text x={sx3(a2) + 10} y={sy3(a2) + 12} fill={done ? C.green : C.gold} style={mono} fontSize={14}>
              b2
            </text>
            <rect x={392} y={20} width={234} height={320} rx={2} fill={C.ink} opacity={0.9} />
            <text x={406} y={46} fill={done ? C.green : C.cyan} style={mono} fontSize={15}>
              b1 = ({Math.round(a1[0])}, {Math.round(a1[1])})
            </text>
            <text x={406} y={70} fill={done ? C.green : C.gold} style={mono} fontSize={15}>
              b2 = ({Math.round(a2[0])}, {Math.round(a2[1])})
            </text>
            <line x1={406} y1={84} x2={612} y2={84} stroke={C.line} />
            {lines.map((line, i) => (
              <text key={i} x={406} y={108 + i * 26} fill={i === lines.length - 1 ? C.text : C.text3} style={mono} fontSize={13}>
                {line}
              </text>
            ))}
            <g opacity={done ? seg(t, GSTART + 6 * GSTEP, GSTART + 6 * GSTEP + 0.4) : 0}>
              <text x={406} y={304} fill={C.green} style={mono} fontSize={15}>
                shortest: (1, 3)
              </text>
              <text x={406} y={326} fill={C.green} style={mono} fontSize={15}>
                length &radic;10
              </text>
            </g>
          </>
        );
      }}
    </Scene>
  );
}

/* ---------- 4. 768 dimensions ---------- */

const COSTS = [
  { label: 'a billion operations a second since the Big Bang', bits: 88, color: C.gold, from: 1.4 },
  { label: 'best known attack on ML-KEM-768, quantum (estimated)', bits: 165, color: C.violet, from: 4.6 },
  { label: 'best known attack on ML-KEM-768 (estimated)', bits: 182, color: C.cyan, from: 3.0 },
];

function DimensionScene({ time }: FilmSceneProps) {
  return (
    <Scene
      time={time}
      label="Bars measured in powers of two: a billion operations a second since the Big Bang is about 2 to the 88; the best known attack on ML-KEM-768 is estimated at about 2 to the 182, or 2 to the 165 with a quantum computer."
      duration={8.4}
      captions={[
        { at: 0, text: "In two dimensions the shortest arrow is easy. ML-KEM-768's lattice has 768 dimensions." },
        { at: 1.4, text: 'For scale: a billion operations a second since the Big Bang is about 2^88.' },
        { at: 3.0, text: 'The best known attack on ML-KEM-768 is estimated at about 2^182 operations.' },
        { at: 4.6, text: "A quantum computer helps only a little: about 2^165 by the same estimates. There's no period for Shor's algorithm to find." },
        { at: 6.4, text: 'More dimensions, harder search: ML-KEM comes in 512, 768 and 1,024 dimensions.' },
      ]}
    >
      {(t) => (
        <>
          <text x={40} y={44} fill={C.text2} style={mono} fontSize={15}>
            work, in powers of 2
          </text>
          {[...COSTS].sort((a, b) => a.from - b.from).map((c) => {
            const row = c.bits === 88 ? 0 : c.bits === 182 ? 1 : 2;
            const y = 86 + row * 76;
            const grow = seg(t, c.from, c.from + 1.0);
            return (
              <g key={c.label} opacity={grow > 0 ? 1 : 0}>
                <text x={40} y={y} fill={C.text2} style={mono} fontSize={13}>
                  {c.label}
                </text>
                <rect x={40} y={y + 10} width={c.bits * 2.6 * grow} height={22} fill={c.color} opacity={0.8} />
                <text x={48 + c.bits * 2.6 * grow} y={y + 27} fill={C.text} style={mono} fontSize={14} opacity={seg(t, c.from + 0.8, c.from + 1.1)}>
                  2
                  <tspan dy={-7} fontSize={10}>
                    {c.bits}
                  </tspan>
                </text>
              </g>
            );
          })}
          <g opacity={seg(t, 6.4, 6.8)}>
            {['512', '768', '1,024'].map((d, i) => (
              <g key={d}>
                <rect x={40 + i * 130} y={306} width={118} height={34} rx={2} fill={C.ink} stroke={i === 1 ? C.cyan : C.line} strokeWidth={i === 1 ? 2 : 1} />
                <text x={99 + i * 130} y={328} textAnchor="middle" fill={i === 1 ? C.cyan : C.text2} style={mono} fontSize={13}>
                  {d} dims
                </text>
              </g>
            ))}
          </g>
        </>
      )}
    </Scene>
  );
}

/* ---------- 5. A little noise hides everything ---------- */

const ROWS = [
  { a: [3, 8], exact: 1, noisy: 2, e: '+1' },
  { a: [10, 2], exact: 4, noisy: 3, e: '\u22121' },
  { a: [6, 13], exact: 3, noisy: 4, e: '+1' },
];

function NoiseScene({ time }: FilmSceneProps) {
  return (
    <Scene
      time={time}
      label="Three equations mod 17 hide the secret (5, 11). Without noise, solving two of them gives (5, 11) and the third checks out. With an error of plus or minus 1 added to each, the same method gives (9, 16), and the third equation fails."
      duration={12}
      captions={[
        { at: 0, text: 'Three equations, worked on a 17-hour clock, hide a secret pair s = (s1, s2).' },
        { at: 1.6, text: 'Solve the first two with school algebra: s = (5, 11). The third equation checks out.' },
        { at: 4.6, text: 'Now add a tiny error, +1 or \u22121, to each answer.' },
        { at: 6.4, text: 'The same algebra now gives (9, 16): completely wrong, and the third equation no longer fits.' },
        { at: 9.0, text: 'Recovering s from noisy equations is Learning With Errors. ML-KEM uses 768 unknowns modulo 3,329.' },
      ]}
    >
      {(t) => {
        const noise = seg(t, 4.6, 5.2);
        const exactSolved = seg(t, 1.6, 2.1) * (1 - seg(t, 4.4, 4.7));
        const noisySolved = seg(t, 6.4, 6.9);
        return (
          <>
            <text x={40} y={40} fill={C.text2} style={mono} fontSize={16}>
              secret s = ({t >= 9.6 ? '5, 11' : '?, ?'}), everything mod 17
            </text>
            {ROWS.map((r, i) => {
              const y = 92 + i * 40;
              const shown = seg(t, 0.3 + i * 0.3, 0.6 + i * 0.3);
              const value = noise > 0.5 ? r.noisy : r.exact;
              return (
                <g key={i} opacity={shown}>
                  <text x={40} y={y} fill={C.text} style={mono} fontSize={19}>
                    {r.a[0]}&middot;s1 + {r.a[1]}&middot;s2 =
                  </text>
                  <text x={262} y={y} fill={noise > 0.5 ? C.red : C.text} style={mono} fontSize={19}>
                    {value}
                  </text>
                  <text x={292} y={y - 2} fill={C.red} style={mono} fontSize={13} opacity={noise}>
                    ({r.e})
                  </text>
                </g>
              );
            })}
            <g opacity={exactSolved}>
              <text x={360} y={92} fill={C.green} style={mono} fontSize={17}>
                solve the first two:
              </text>
              <text x={360} y={124} fill={C.green} style={mono} fontSize={19}>
                s = (5, 11)
              </text>
              <text x={360} y={164} fill={C.green} style={mono} fontSize={14}>
                third: 6&middot;5 + 13&middot;11 = 3, fits
              </text>
            </g>
            <g opacity={noisySolved}>
              <text x={360} y={92} fill={C.red} style={mono} fontSize={17}>
                same algebra:
              </text>
              <text x={360} y={124} fill={C.red} style={mono} fontSize={19}>
                s = (9, 16)
              </text>
              <text x={360} y={164} fill={C.red} style={mono} fontSize={14}>
                third: 6&middot;9 + 13&middot;16 = 7, not 4
              </text>
            </g>
            <g opacity={seg(t, 9.0, 9.5)}>
              <rect x={40} y={226} width={560} height={96} rx={2} fill={C.ink} stroke={C.line} />
              <text x={56} y={256} fill={C.text} style={mono} fontSize={15}>
                Learning With Errors, in ML-KEM-768:
              </text>
              <text x={56} y={284} fill={C.text2} style={mono} fontSize={14}>
                768 unknowns, modulo 3,329
              </text>
              <text x={56} y={308} fill={C.text2} style={mono} fontSize={14}>
                every error between &minus;2 and 2
              </text>
            </g>
          </>
        );
      }}
    </Scene>
  );
}

/* ---------- Break it yourself: find the shortest arrow ---------- */

const PK = 13;
const PLOT = 12;
/** Half the plot width: room for the long arrow (8, 14). */
const HALF = 15 * PK + 10;
const PICK_POINTS = latticePoints(PLOT, PLOT).filter((p) => p[0] !== 0 || p[1] !== 0);
const DET = BAD[0][0] * BAD[1][1] - BAD[0][1] * BAD[1][0];
/** m and n with p = m (8, 14) + n (7, 11). */
const coeffs = (p: V): V => [(p[0] * BAD[1][1] - p[1] * BAD[1][0]) / DET, (BAD[0][0] * p[1] - BAD[0][1] * p[0]) / DET];
/** A point with real minus signs. */
const pt = (p: V) => `(${p.map((v) => (v < 0 ? `\u2212${-v}` : `${v}`)).join(', ')})`;
/** A coefficient with a real minus sign: '-2' at the start, '- 2' or '+ 2' after it. */
const signed = (v: number, first: boolean) => (first ? (v < 0 ? `\u2212${-v}` : `${v}`) : v < 0 ? `\u2212 ${-v}` : `+ ${v}`);

function ShortestHunt() {
  const [picked, setPicked] = useState<V | null>(null);
  const [best, setBest] = useState<V | null>(null);
  const [m, setM] = useState('1');
  const [n, setN] = useState('0');
  const [asked, setAsked] = useState(false);

  function choose(p: V) {
    setPicked(p);
    if (!best || len(p) < len(best) - 1e-9) setBest(p);
  }

  function onPlotClick(event: MouseEvent<SVGSVGElement>) {
    const svg = event.currentTarget;
    const box = svg.getBoundingClientRect();
    const ux = ((event.clientX - box.left) / box.width) * (2 * HALF) - HALF;
    const uy = -(((event.clientY - box.top) / box.height) * (2 * HALF) - HALF);
    let nearest: V | null = null;
    let d = Infinity;
    for (const p of PICK_POINTS) {
      const dd = Math.hypot(p[0] * PK - ux, p[1] * PK - uy);
      if (dd < d) {
        d = dd;
        nearest = p;
      }
    }
    if (nearest && d < PK * 0.9) choose(nearest);
  }

  function tryCoefficients() {
    const mm = Number.parseInt(m, 10);
    const nn = Number.parseInt(n, 10);
    if (!Number.isFinite(mm) || !Number.isFinite(nn) || (mm === 0 && nn === 0)) return;
    choose(add(scale(mm, BAD[0] as V), scale(nn, BAD[1] as V)));
  }

  const c = picked ? coeffs(picked) : null;
  const view = `${-HALF} ${-HALF} ${2 * HALF} ${2 * HALF}`;

  return (
    <Challenge title="Find the shortest arrow yourself">
      <p>
        The gold arrows are the long basis (8, 14) and (7, 11). Click the dot you think is closest to the centre, or type whole numbers m
        and n to try m &times; (8, 14) + n &times; (7, 11).
      </p>
      <div className="grid gap-6 md:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <svg
          viewBox={view}
          role="img"
          aria-label="Lattice dots around the centre, with the long basis arrows. Click a dot to measure it."
          onClick={onPlotClick}
          className="w-full cursor-crosshair border border-line bg-ink/70"
        >
          {PICK_POINTS.map((p) => (
            <circle key={`${p[0]},${p[1]}`} cx={p[0] * PK} cy={-p[1] * PK} r={3.2} fill={C.text2} />
          ))}
          <circle cx={0} cy={0} r={4.5} fill={C.text} />
          <Arrow x1={0} y1={0} x2={8 * PK} y2={-14 * PK} color={C.gold} width={2} opacity={0.6} />
          <Arrow x1={0} y1={0} x2={7 * PK} y2={-11 * PK} color={C.gold} width={2} opacity={0.6} />
          {best && <Arrow x1={0} y1={0} x2={best[0] * PK} y2={-best[1] * PK} color={C.cyan} width={3} />}
          {picked && (picked[0] !== best?.[0] || picked[1] !== best?.[1]) && (
            <Arrow x1={0} y1={0} x2={picked[0] * PK} y2={-picked[1] * PK} color={C.text} width={2} />
          )}
          {asked && (
            <>
              <Arrow x1={0} y1={0} x2={1 * PK} y2={-3 * PK} color={C.green} width={3.5} />
              <Arrow x1={0} y1={0} x2={3 * PK} y2={1 * PK} color={C.green} width={3.5} />
            </>
          )}
        </svg>
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 font-mono text-xs text-text-3">
              m
              <input
                inputMode="numeric"
                value={m}
                onChange={(e) => setM(e.target.value)}
                className="w-16 border border-line bg-ink px-2 py-1.5 text-sm text-text"
              />
            </label>
            <label className="flex flex-col gap-1 font-mono text-xs text-text-3">
              n
              <input
                inputMode="numeric"
                value={n}
                onChange={(e) => setN(e.target.value)}
                className="w-16 border border-line bg-ink px-2 py-1.5 text-sm text-text"
              />
            </label>
            <button
              type="button"
              onClick={tryCoefficients}
              className="hud-label border border-line px-3 py-2 text-text-2 transition-colors hover:border-text-3 hover:text-text"
            >
              Try m, n
            </button>
          </div>
          <div aria-live="polite" className="flex flex-col gap-1 font-mono text-sm">
            {picked && c ? (
              <>
                <p className="text-text">
                  {pt(picked)} = {signed(c[0], true)} &times; (8, 14) {signed(c[1], false)} &times; (7, 11)
                </p>
                <p className="text-text-2">length {len(picked).toFixed(3)}</p>
              </>
            ) : (
              <p className="text-text-3">Nothing measured yet.</p>
            )}
            {best && <p className="text-quantum-2">your shortest: {pt(best)}, length {len(best).toFixed(3)}</p>}
          </div>
          <div>
            <button
              type="button"
              onClick={() => setAsked(true)}
              className="hud-label border border-break/60 bg-break/10 px-3 py-2 text-break transition-colors hover:bg-break/20"
            >
              Ask Gauss
            </button>
            {asked && (
              <p aria-live="polite" className="mt-3 text-sm leading-relaxed text-text-2">
                Gauss reduction finds (1, 3) and (3, &minus;1), both of length &radic;10 &asymp; 3.162, in two rounds, and in two
                dimensions that is provably the shortest.{' '}
                {best && Math.abs(len(best) - Math.sqrt(10)) < 1e-9 ? 'You found it too.' : 'Nothing shorter exists.'} In 768
                dimensions there is no picture to click and no known fast recipe.
              </p>
            )}
          </div>
        </div>
      </div>
    </Challenge>
  );
}

/* ---------- The film: every scene above, back to back ---------- */

export const FILM: FilmClip[] = [
  { title: 'One grid, many disguises', duration: 9.4, Scene: BasesScene },
  { title: 'Find the shortest arrow', duration: 10.4, Scene: ShortestScene },
  { title: 'Tidying a basis, step by step', duration: GSTART + GSTEP * GAUSS.length + 1.2, Scene: GaussScene },
  { title: '768 dimensions', duration: 8.4, Scene: DimensionScene },
  { title: 'A little noise hides everything', duration: 12, Scene: NoiseScene },
];

/* ---------- The section ---------- */

export default function LatticeLearn() {
  const chapter = chapterById('lattice');
  const questions = useMemo(
    () => [
      {
        q: 'What is a lattice?',
        options: [
          'Every point you can reach with whole-number steps along a few basis vectors',
          'A grid of qubits inside a quantum computer',
          'A kind of hash function',
        ],
        answer: 0,
        why: 'Two basis vectors in 2D, 768 in ML-KEM: the lattice is every whole-number combination of them.',
      },
      {
        q: 'Why does a long, skewed basis help hide a secret?',
        options: [
          'Its long arrows make the short lattice vectors hard to find',
          'It changes which points are in the lattice',
          'It encrypts the points',
        ],
        answer: 0,
        why: 'Every basis gives the same points. A bad basis just makes the shortest vector hard to find, and in high dimensions no fast method is known.',
      },
      {
        q: "Why doesn't Shor's algorithm break lattice problems?",
        options: [
          'They have no hidden period for it to find, and no other fast quantum method is known',
          'Lattices are too big to fit on a quantum computer',
          "Shor's algorithm only works in two dimensions",
        ],
        answer: 0,
        why: 'Shor finds periods. The best known quantum lattice attacks only shave the exponent: about 2^165 instead of 2^182 for ML-KEM-768, by published estimates.',
      },
    ],
    [],
  );

  return (
    <LearnSection
      chapter={chapter}
      film={FILM}
      intro={
        <p>
          ML-KEM&apos;s security rests on a different kind of maths: lattices. Here is what they are, which problem is hard, how the 2D
          version is solved, and why noise and dimension put it out of reach.
        </p>
      }
    >
      <StoryCard
        index={1}
        kicker="The new lock"
        title="One grid, many disguises"
        figure={<BasesScene />}
        actions={<ShowMe to={labHref('lattice', 1)}>Pick a basis in step 01</ShowMe>}
      >
        <Leveled
          simple={
            <p>
              Picture an endless pattern of dots, all reachable by whole steps along two arrows. Many different pairs of arrows make
              exactly the same dots: some short and tidy, some long and slanted.
            </p>
          }
          standard={
            <p>
              A <Term id="lattice">lattice</Term> is every point m&middot;b1 + n&middot;b2 with whole numbers m and n. The pair (b1,
              b2) is a <Term id="basis">basis</Term>, and every lattice has infinitely many. Short, nearly square bases are easy to
              work with; long, skewed ones hide the structure. Every basis spans the same area: the determinant, 10 here.
            </p>
          }
          expert={
            <p>
              Two bases give the same lattice exactly when one is the other times a whole-number matrix of determinant &plusmn;1. An
              ML-KEM public key hides an unusually short vector, built from the secret and the noise, in a lattice that is only ever
              shown through a bad basis.
            </p>
          }
        />
      </StoryCard>

      <StoryCard
        index={2}
        kicker="The hard problem"
        title="Find the shortest arrow"
        figure={<ShortestScene />}
        actions={<ShowMe to={labHref('lattice', 5)}>See the shortest vector in step 05</ShowMe>}
        flip
      >
        <Leveled
          simple={
            <p>
              Given only the long, slanted arrows, find the shortest step that lands on a dot. On a flat page you can spot it. In
              hundreds of dimensions, nobody knows a fast way.
            </p>
          }
          standard={
            <p>
              That&apos;s the <Term id="svp">Shortest Vector Problem</Term>. With only a bad basis, the obvious approach is to try
              combinations, and the number worth trying grows exponentially with the dimension. Its close relatives, like finding
              the lattice point nearest a given spot, are what lattice cryptography rests on.
            </p>
          }
          expert={
            <p>
              The best known algorithms, sieving and enumeration inside <Term id="bkz">BKZ</Term>, take time exponential in the
              dimension. Quantum versions only shave the exponent.
            </p>
          }
        />
      </StoryCard>

      <StoryCard
        index={3}
        kicker="In two dimensions"
        title="Tidying a basis, step by step"
        figure={<GaussScene />}
        actions={<ShowMe to={labHref('lattice', 3)}>Watch &mu; in step 03</ShowMe>}
      >
        <Leveled
          simple={
            <p>
              On a flat page there&apos;s a simple recipe: keep taking the short arrow away from the long one until neither can get
              shorter. What&apos;s left is the shortest arrow.
            </p>
          }
          standard={
            <p>
              <Term id="gauss-reduction">Gauss reduction</Term> orders the two vectors by length, projects the longer onto the shorter
              to get &mu;, rounds &mu; to a whole number and subtracts that many copies, then repeats until &mu; rounds to 0. In 2D it
              finds the shortest vector, exactly: here (1, 3), length &radic;10, after two rounds.
            </p>
          }
          expert={
            <p>
              <Term id="lll">LLL</Term> runs the same idea in n dimensions with a looser stopping rule. It finishes in polynomial
              time but only promises a vector within a factor of about 2<sup>(n&minus;1)/2</sup> of the shortest: far too loose at
              ML-KEM&apos;s sizes.
            </p>
          }
        />
      </StoryCard>

      <StoryCard
        index={4}
        kicker="Why it scales"
        title="768 dimensions"
        figure={<DimensionScene />}
        actions={<ShowMe to={labHref('attack', 1)}>Attack a small one in Room 03</ShowMe>}
        flip
      >
        <Leveled
          simple={
            <p>
              Every extra dimension makes the hunt harder. ML-KEM-768 hides its secret in 768 of them, and the best known attacks
              would need far more computing than exists, quantum or not.
            </p>
          }
          standard={
            <p>
              ML-KEM-768 works in a lattice of dimension 768 (3 &times; 256). The best known attack is estimated at about 2
              <sup>182</sup> operations, and about 2<sup>165</sup> with a quantum computer. Lattice problems have no hidden period,
              so <Term id="shor">Shor&apos;s algorithm</Term> doesn&apos;t apply.
            </p>
          }
          expert={
            <p>
              These &ldquo;core-SVP&rdquo; figures count only the main sieving step, so they are deliberately conservative.
              ML-KEM-512 and ML-KEM-1024 use dimensions 512 and 1,024, for categories 1 and 5.
            </p>
          }
        />
      </StoryCard>

      <StoryCard
        index={5}
        kicker="The problem ML-KEM uses"
        title="A little noise hides everything"
        figure={<NoiseScene />}
        actions={<ShowMe to={labHref('attack', 2)}>See b = As + e in Room 03</ShowMe>}
      >
        <Leveled
          simple={
            <p>
              Simple equations are easy to solve. Add a tiny random error to each and the same school method gives a completely
              wrong answer. Undoing the noise turns out to be a lattice problem.
            </p>
          }
          standard={
            <p>
              Without noise, b = A&middot;s mod q falls to Gaussian elimination. With small noise e, b = A&middot;s + e, elimination
              blows the errors up: here it returns (9, 16) instead of (5, 11). Recovering s is{' '}
              <Term id="lwe">Learning With Errors</Term>, and solving it means finding a short vector in a lattice built from A and b.
            </p>
          }
          expert={
            <p>
              ML-KEM uses <Term id="mlwe">module-LWE</Term>: a 3 &times; 3 matrix of polynomials with 256 coefficients modulo{' '}
              <Term id="q-3329">3,329</Term>, with noise from a <Term id="cbd">centred binomial distribution</Term> between &minus;2
              and 2.
            </p>
          }
        />
      </StoryCard>

      <Predict
        question="(1, 0) and (0, 1) make the ordinary square grid. Do the arrows (8, 3) and (5, 2) make the same grid?"
        options={[
          { id: 'same', text: 'Yes, exactly the same points' },
          { id: 'sparser', text: 'No, a stretched grid with fewer points' },
          { id: 'none', text: "No, they don't make a grid at all" },
        ]}
        answer="same"
        explain={
          <p>
            8 &times; 2 &minus; 3 &times; 5 = 1. With determinant &plusmn;1, both pairs reach exactly the same points: (1, 0) = 2
            &times; (8, 3) &minus; 3 &times; (5, 2) and (0, 1) = &minus;5 &times; (8, 3) + 8 &times; (5, 2). Same lattice, worse
            basis.
          </p>
        }
        show={<ShowMe to={labHref('lattice', 1)}>Try your own basis in step 01</ShowMe>}
      />

      <ShortestHunt />

      <Quiz chapter={chapter} questions={questions} />

      <RealVsToy
        toy={[
          <>Two dimensions and small whole numbers, so you can see every point. ML-KEM-768 works in 768 dimensions, modulo 3,329.</>,
          <>The noisy equations have 2 unknowns mod 17. ML-KEM-768&apos;s have 768 unknowns mod 3,329, with every error between &minus;2 and 2.</>,
        ]}
        full={[
          <>The geometry is exact: bases, determinants and Gauss reduction behave here as at any size.</>,
          <>The security figures (about 2<sup>182</sup>, or 2<sup>165</sup> with a quantum computer) are published estimates for ML-KEM-768, not measured here.</>,
        ]}
        sources={[
          { label: 'Kyber round 3 specification', href: 'https://www.pq-crystals.org/kyber/data/kyber-specification-round3-20210131.pdf' },
          { label: 'Peikert, A Decade of Lattice Cryptography', href: 'https://eprint.iacr.org/2015/939' },
          { label: 'FIPS 203 (ML-KEM)', href: 'https://nvlpubs.nist.gov/nistpubs/fips/nist.fips.203.pdf' },
        ]}
      />
    </LearnSection>
  );
}