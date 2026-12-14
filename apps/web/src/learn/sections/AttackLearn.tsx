import { type ReactElement, useEffect, useMemo, useRef, useState } from 'react';
import type { AttackMessage, AttackRequest } from '../../workers/attack.worker';
import { C, clamp01, easeInOut, lerp, mono, seg } from '../anim';
import { chapterById, labHref } from '../chapters';
import type { FilmClip } from '../Film';
import { Challenge, LearnSection, Leveled, Predict, Quiz, RealVsToy, StoryCard } from '../kit';
import { type FilmSceneProps, Scene } from '../Scene';
import { ShowMe } from '../ShowMe';
import { Term } from '../Term';

/** A fixed pseudo-random shade for matrix cells, so the picture is the same every time. */
function shade(i: number, j: number) {
  let h = (i * 374761393 + j * 668265263) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return (h % 1000) / 1000;
}
const cellColor = (v: number) => `rgb(${Math.round(21 + 73 * v)}, ${Math.round(26 + 205 * v)}, ${Math.round(46 + 196 * v)})`;

/* ---------- 1. From noisy equations to a lattice ---------- */

/** The first 12 noise values of makeLwe(24, 1), the instance in the next picture and in the lab link. */
const NEEDLE = [-1, 1, 0, 0, 0, 1, 2, 2, -2, 2, 0, -1];
const M0 = { x: 352, y: 40, size: 245 };
const cell = M0.size / 49;

function EmbeddingScene({ time }: FilmSceneProps) {
  return (
    <Scene
      time={time}
      label="The public matrix A and vector b are rearranged into a 49 by 49 lattice basis with an identity block, a dense block, a diagonal of 3,329s and the row (b, 1). The lattice contains the short vector (e, 1), whose entries are between -2 and 2."
      duration={9.2}
      captions={[
        { at: 0, text: 'The attacker sees the public A and b: 48 noisy equations in 24 unknowns, mod 3,329.' },
        { at: 1.6, text: 'Rearranged, they become a lattice basis: an identity block, a dense block, 3,329 down a diagonal, and the row (b, 1).' },
        { at: 4.2, text: 'Somewhere in this lattice sits a very short vector: (e, 1), made of the noise itself.' },
        { at: 6.2, text: 'Every entry of e is between \u22122 and 2, so (e, 1) is about 7.6 long. The basis rows are thousands long. Find the needle, and e gives s.' },
      ]}
    >
      {(t) => {
        const pub = seg(t, 0.2, 0.9);
        const blocks = [seg(t, 1.6, 2.1), seg(t, 2.1, 2.6), seg(t, 2.6, 3.1), seg(t, 3.1, 3.6)];
        const needle = seg(t, 4.2, 4.8);
        const zoom = seg(t, 6.2, 6.8);
        const rows: ReactElement[] = [];
        // A: 48 x 24, drawn as 24 x 12 cells of 2 x 2 entries
        for (let i = 0; i < 24; i++) {
          for (let j = 0; j < 12; j++) {
            rows.push(<rect key={`a${i}-${j}`} x={40 + j * 7} y={60 + i * 7} width={6.4} height={6.4} fill={cellColor(shade(i, j))} />);
          }
          rows.push(<rect key={`b${i}`} x={136} y={60 + i * 7} width={6.4} height={6.4} fill={cellColor(shade(i, 99))} />);
        }
        return (
          <>
            <g opacity={pub}>
              <text x={40} y={46} fill={C.text2} style={mono} fontSize={14}>
                public A
              </text>
              <text x={132} y={46} fill={C.text2} style={mono} fontSize={14}>
                b
              </text>
              {rows}
              <text x={40} y={248} fill={C.text3} style={mono} fontSize={12}>
                48 &times; 24, mod 3,329
              </text>
            </g>
            <path d="M 196 160 H 300 M 290 152 L 300 160 L 290 168" fill="none" stroke={C.text3} strokeWidth={2} opacity={blocks[0]} />

            {/* The embedding basis: rows (I | C | 0), (0 | qI | 0), (b | 1) */}
            <rect x={M0.x} y={M0.y} width={M0.size} height={M0.size} fill={C.ink} stroke={C.line} opacity={blocks[0]} />
            <g opacity={blocks[0]}>
              {Array.from({ length: 24 }, (_, i) => (
                <rect key={i} x={M0.x + i * cell} y={M0.y + i * cell} width={cell} height={cell} fill={C.text} />
              ))}
              <text x={M0.x + 5 * cell} y={M0.y + 19 * cell} fill={C.text2} style={mono} fontSize={13}>
                I
              </text>
            </g>
            <g opacity={blocks[1]}>
              {Array.from({ length: 24 * 24 }, (_, k) => {
                const i = Math.floor(k / 24);
                const j = k % 24;
                return <rect key={k} x={M0.x + (24 + j) * cell} y={M0.y + i * cell} width={cell} height={cell} fill={cellColor(shade(i + 50, j))} />;
              })}
            </g>
            <g opacity={blocks[2]}>
              {Array.from({ length: 24 }, (_, i) => (
                <rect key={i} x={M0.x + (24 + i) * cell} y={M0.y + (24 + i) * cell} width={cell} height={cell} fill={C.gold} />
              ))}
              <text x={M0.x + 4} y={M0.y + 38 * cell} fill={C.gold} style={mono} fontSize={12}>
                3,329 on the diagonal
              </text>
            </g>
            <g opacity={blocks[3]}>
              {Array.from({ length: 48 }, (_, j) => (
                <rect key={j} x={M0.x + j * cell} y={M0.y + 48 * cell} width={cell} height={cell} fill={cellColor(shade(j, 99))} />
              ))}
              <rect x={M0.x + 48 * cell} y={M0.y + 48 * cell} width={cell} height={cell} fill={C.text} />
              <text x={M0.x + 4} y={M0.y + 47 * cell - 2} fill={C.text2} style={mono} fontSize={12}>
                last row: (b, 1)
              </text>
            </g>
            <text x={M0.x} y={M0.y - 10} fill={C.text2} style={mono} fontSize={13} opacity={blocks[0]}>
              lattice basis, 49 &times; 49
            </text>

            {/* The needle */}
            <g opacity={needle}>
              <rect x={M0.x} y={M0.y + M0.size + 14} width={M0.size} height={8} fill={C.green} opacity={0.85} />
              <text x={M0.x} y={M0.y + M0.size + 40} fill={C.green} style={mono} fontSize={13}>
                (e, 1): the needle
              </text>
            </g>
            <g opacity={zoom}>
              <rect x={24} y={262} width={312} height={78} rx={2} fill={C.ink} stroke={C.green} strokeWidth={1.2} />
              <text x={44} y={284} fill={C.text3} style={mono} fontSize={12}>
                e starts
              </text>
              {NEEDLE.map((v, i) => (
                <text key={i} x={52 + i * 24} y={310} textAnchor="middle" fill={v === 0 ? C.text3 : C.green} style={mono} fontSize={14}>
                  {v < 0 ? `\u2212${-v}` : v}
                </text>
              ))}
              <text x={44} y={332} fill={C.text2} style={mono} fontSize={12}>
                length of (e, 1): 7.6
              </text>
            </g>
          </>
        );
      }}
    </Scene>
  );
}

/* ---------- 2. LLL tidies the whole basis ---------- */

/** Squared Gram-Schmidt lengths before and after LLL, from primalAttack(makeLwe(24, 1)): the run the lab link opens. */
const BEFORE = [
  76528546, 34267310.29, 46508898.21, 32414620.59, 24292724.77, 26363023.52, 22259291.26, 15999058.36, 18485111.11, 10524678.12, 9336465.57,
  13772812.94, 9276184.07, 9185853.56, 6584166.68, 8203589.21, 7476814.77, 5703380.61, 3817074.63, 839256.82, 4036083.53, 5783559.9,
  1913465.99, 353346.59, 14.42, 64.77, 3.32, 2.34, 2.71, 5.32, 3.1, 0.97, 0.88, 1.3, 1.54, 0.67, 0.68, 0.51, 0.77, 0.53, 0.66, 0.53, 0.76,
  0.36, 0.57, 0.35, 0.49, 0.11, 1,
];
const AFTER = [
  58, 12352.34, 13169.96, 14363.51, 14102.33, 13227.53, 12820.39, 11046.08, 9637.43, 8584.98, 8161.54, 6635.34, 8541.58, 7515.1, 5735.39,
  4961.54, 5062.16, 5001.26, 4376.38, 4062.04, 3588.49, 3566.36, 4229.51, 3258.16, 3132.63, 2962.7, 2741.51, 2457.19, 2524.71, 2196.16,
  2416.76, 1944.84, 1771.23, 1569.71, 1375.94, 1708.19, 1581.79, 1339.83, 1251.49, 1073.83, 1054.67, 1091.93, 1002.96, 820.44, 901.7,
  766.38, 666.82, 633.55, 603.61,
];
const SWAPS = 16562;
const log2len = (squared: number) => 0.5 * Math.log2(squared);
const BASE = 300;
const UNIT = 17;
const barY = (v: number) => BASE - (v + 2) * UNIT;

function ProfileScene({ time }: FilmSceneProps) {
  return (
    <Scene
      time={time}
      label="Bars show the length of each of the 49 Gram-Schmidt vectors on a log scale. Before LLL: a cliff of 24 long rows then 25 tiny ones. After 16,562 swaps: a gentle slope with one deep dip at the front, the planted short vector (e, 1)."
      duration={9.4}
      captions={[
        { at: 0, text: 'Each bar is one row of the basis, measured the way LLL sees it (its Gram\u2013Schmidt length, on a log scale).' },
        { at: 1.4, text: 'Before: a cliff. 24 rows thousands long, then 25 almost nothing. No short vector in sight.' },
        { at: 2.8, text: 'LLL subtracts and swaps neighbouring rows, again and again...' },
        { at: 6.0, text: '...16,562 swaps later the lengths fall in a gentle slope, with one deep dip at the very front.' },
        { at: 7.4, text: 'That dip is the needle, (e, 1): length 7.6, while every other row is longer than 24. The secret follows.' },
      ]}
    >
      {(t) => {
        const morph = easeInOut(clamp01((t - 2.8) / 3.0));
        const swaps = Math.round(SWAPS * morph);
        const dip = seg(t, 7.4, 7.9);
        return (
          <>
            <text x={40} y={30} fill={C.text3} style={mono} fontSize={12}>
              length of each row (log scale)
            </text>
            <line x1={36} y1={BASE} x2={608} y2={BASE} stroke={C.line} />
            {[0, 4, 8, 12].map((v) => (
              <g key={v}>
                <line x1={32} y1={barY(v)} x2={608} y2={barY(v)} stroke={C.line} strokeDasharray="2 6" opacity={0.6} />
                <text x={28} y={barY(v) + 4} textAnchor="end" fill={C.text3} style={mono} fontSize={10}>
                  2
                  <tspan dy={-5} fontSize={8}>
                    {v}
                  </tspan>
                </text>
              </g>
            ))}
            {BEFORE.map((b, i) => {
              const v = lerp(log2len(b), log2len(AFTER[i]!), morph);
              const top = barY(v);
              const isNeedle = i === 0 && morph > 0.95;
              return (
                <rect
                  key={i}
                  x={40 + i * 11.6}
                  y={Math.min(top, BASE)}
                  width={9.6}
                  height={Math.abs(BASE - top)}
                  fill={isNeedle ? C.green : morph > 0.5 ? C.cyan : C.gold}
                  opacity={isNeedle ? 1 : 0.8}
                />
              );
            })}
            <text x={600} y={30} textAnchor="end" fill={morph > 0 ? C.text : C.text3} style={mono} fontSize={15}>
              swaps: {swaps.toLocaleString('en-US')}
            </text>
            <g opacity={dip}>
              <path d={`M 45 ${barY(log2len(AFTER[0]!)) - 8} L 45 ${barY(9)} L 118 ${barY(9)}`} fill="none" stroke={C.green} strokeWidth={1.5} />
              <text x={124} y={barY(9) + 5} fill={C.green} style={mono} fontSize={14}>
                the needle (e, 1): length 7.6
              </text>
            </g>
            <text x={40} y={326} fill={C.text3} style={mono} fontSize={12}>
              row 1
            </text>
            <text x={608} y={326} textAnchor="end" fill={C.text3} style={mono} fontSize={12}>
              row 49
            </text>
          </>
        );
      }}
    </Scene>
  );
}

/* ---------- 3. Where it stops ---------- */

/** The lab's seeded sweep: 3 instances per n (seed 1000 n + trial), the same on every machine. */
const SWEEP = [
  { n: 32, won: 3 },
  { n: 40, won: 3 },
  { n: 48, won: 3 },
  { n: 56, won: 3 },
  { n: 64, won: 3 },
  { n: 72, won: 2 },
  { n: 80, won: 1 },
  { n: 88, won: 0 },
  { n: 96, won: 0 },
];

function CliffScene({ time }: FilmSceneProps) {
  return (
    <Scene
      time={time}
      label="Bar chart of the lab's sweep: LLL recovers the secret in 3 of 3 instances for n from 32 to 64, 2 of 3 at 72, 1 of 3 at 80 and none at 88 and 96. ML-KEM-768, with 768 unknowns, is far off the right of the chart."
      duration={9}
      captions={[
        { at: 0, text: 'The same attack on bigger and bigger toys: 3 fixed instances for each number of unknowns n.' },
        { at: 1.0, text: 'Up to n = 64, LLL recovers the secret every time.' },
        { at: 4.4, text: 'Then a cliff: 2 of 3 at n = 72, 1 of 3 at 80, none at 88 or 96.' },
        { at: 6.6, text: 'ML-KEM-768 has 768 unknowns per key, eight times the edge of this chart, and its attack is far harder still.' },
      ]}
    >
      {(t) => (
        <>
          <text x={40} y={34} fill={C.text3} style={mono} fontSize={12}>
            secrets recovered, out of 3
          </text>
          <line x1={40} y1={280} x2={500} y2={280} stroke={C.line} />
          {SWEEP.map((p, i) => {
            const x = 52 + i * 50;
            const show = seg(t, 1.0 + i * 0.42, 1.3 + i * 0.42);
            const h = (p.won / 3) * 200;
            const color = p.won === 3 ? C.green : p.won === 0 ? C.red : C.gold;
            return (
              <g key={p.n} opacity={show}>
                <rect x={x} y={280 - h} width={34} height={h} fill={color} opacity={0.8} />
                {p.won === 0 && <rect x={x} y={276} width={34} height={4} fill={C.red} />}
                <text x={x + 17} y={272 - h} textAnchor="middle" fill={C.text} style={mono} fontSize={13}>
                  {p.won}/3
                </text>
                <text x={x + 17} y={300} textAnchor="middle" fill={C.text2} style={mono} fontSize={13}>
                  {p.n}
                </text>
              </g>
            );
          })}
          <text x={270} y={328} textAnchor="middle" fill={C.text3} style={mono} fontSize={12}>
            unknowns n (lattice dimension 2n + 1)
          </text>
          <g opacity={seg(t, 6.6, 7.1)}>
            <line x1={520} y1={60} x2={520} y2={280} stroke={C.line} strokeDasharray="4 6" />
            <path d="M 532 170 H 600 M 590 162 L 600 170 L 590 178" fill="none" stroke={C.cyan} strokeWidth={2} />
            <text x={566} y={146} textAnchor="middle" fill={C.cyan} style={mono} fontSize={13}>
              ML-KEM-768
            </text>
            <text x={566} y={200} textAnchor="middle" fill={C.cyan} style={mono} fontSize={13}>
              768
            </text>
            <text x={566} y={216} textAnchor="middle" fill={C.text3} style={mono} fontSize={11}>
              unknowns
            </text>
          </g>
        </>
      )}
    </Scene>
  );
}

/* ---------- 4. Stronger tools, steeper wall ---------- */

const bx = (beta: number) => 70 + (beta / 700) * 530;
const by = (bits: number) => 320 - (bits / 220) * 280;

function BkzScene({ time }: FilmSceneProps) {
  const draw = (k: number, slope: number) => {
    const pts: string[] = [];
    const end = 700 * k;
    for (let beta = 0; beta <= end; beta += 10) pts.push(`${bx(beta).toFixed(1)},${by(slope * beta).toFixed(1)}`);
    return pts.join(' ');
  };
  return (
    <Scene
      time={time}
      label="A line chart of attack cost against BKZ block size: about 2 to the 0.292 beta operations classically and 2 to the 0.265 beta with a quantum computer. ML-KEM-768 needs a block size around 620: about 2 to the 182, or 2 to the 165 with a quantum computer, far above a billion operations a second since the Big Bang, about 2 to the 88."
      duration={8.6}
      captions={[
        { at: 0, text: 'Stronger tools exist. BKZ tidies a basis in blocks of \u03b2 dimensions; bigger blocks find shorter vectors.' },
        { at: 1.4, text: 'But each block costs about 2^{0.292\u03b2} operations with the best known method, sieving.' },
        { at: 3.4, text: "To expose ML-KEM-768's needle, \u03b2 must be about 620: around 2^182 operations." },
        { at: 5.0, text: 'A quantum computer lowers the slope to about 0.265\u03b2: still around 2^165.' },
        { at: 6.6, text: 'The gold line: a billion operations a second since the Big Bang, about 2^88.' },
      ]}
    >
      {(t) => {
        const classical = seg(t, 1.4, 3.2);
        const quantum = seg(t, 5.0, 6.2);
        return (
          <>
            <line x1={70} y1={320} x2={600} y2={320} stroke={C.line} />
            <line x1={70} y1={320} x2={70} y2={36} stroke={C.line} />
            {[0, 200, 400].map((b) => (
              <text key={b} x={bx(b)} y={340} textAnchor="middle" fill={C.text3} style={mono} fontSize={12}>
                {b}
              </text>
            ))}
            <text x={600} y={340} textAnchor="end" fill={C.text3} style={mono} fontSize={12}>
              block size &beta;
            </text>
            {[0, 50, 100, 150, 200].map((v) => (
              <text key={v} x={62} y={by(v) + 4} textAnchor="end" fill={C.text3} style={mono} fontSize={11}>
                2
                <tspan dy={-5} fontSize={8}>
                  {v}
                </tspan>
              </text>
            ))}
            <g opacity={seg(t, 6.6, 7.0)}>
              <line x1={70} y1={by(88)} x2={600} y2={by(88)} stroke={C.gold} strokeDasharray="6 5" strokeWidth={1.5} />
              <text x={596} y={by(88) + 18} textAnchor="end" fill={C.gold} style={mono} fontSize={12}>
                a billion ops a second since the Big Bang
              </text>
            </g>
            {classical > 0 && <polyline points={draw(classical, 0.292)} fill="none" stroke={C.cyan} strokeWidth={2.5} />}
            {quantum > 0 && <polyline points={draw(quantum, 0.265)} fill="none" stroke={C.violet} strokeWidth={2} strokeDasharray="7 5" />}
            <g opacity={seg(t, 0.4, 0.9)}>
              <circle cx={bx(2)} cy={by(0.6)} r={5} fill={C.text} />
              <text x={bx(2) + 10} y={by(0.6) - 14} fill={C.text2} style={mono} fontSize={12}>
                LLL
              </text>
            </g>
            <g opacity={seg(t, 3.4, 3.9)}>
              <line x1={bx(623)} y1={320} x2={bx(623)} y2={by(182)} stroke={C.cyan} strokeDasharray="3 4" />
              <circle cx={bx(623)} cy={by(182)} r={6} fill={C.cyan} />
              <text x={90} y={62} fill={C.cyan} style={mono} fontSize={13}>
                ML-KEM-768, &beta; &asymp; 620: about 2
                <tspan dy={-6} fontSize={10}>
                  182
                </tspan>
              </text>
            </g>
            <g opacity={seg(t, 5.8, 6.3)}>
              <circle cx={bx(623)} cy={by(165)} r={5} fill={C.violet} />
              <text x={90} y={86} fill={C.violet} style={mono} fontSize={13}>
                with a quantum computer: about 2
                <tspan dy={-6} fontSize={10}>
                  165
                </tspan>
              </text>
            </g>
          </>
        );
      }}
    </Scene>
  );
}

/* ---------- Break it yourself: attack at the edge ---------- */

const EDGE_NS = [64, 72, 80, 88];
type Run = { n: number; seed: number; success: boolean; seconds: number };

function EdgeRun() {
  const [n, setN] = useState(72);
  const [runs, setRuns] = useState<Run[]>([]);
  const [running, setRunning] = useState(false);
  const worker = useRef<Worker | null>(null);

  useEffect(
    () => () => {
      worker.current?.terminate();
    },
    [],
  );

  function run() {
    if (running) return;
    const seed = crypto.getRandomValues(new Uint32Array(1))[0]!;
    const w = new Worker(new URL('../../workers/attack.worker.ts', import.meta.url), { type: 'module' });
    worker.current = w;
    setRunning(true);
    w.onmessage = (event: MessageEvent<AttackMessage>) => {
      const message = event.data;
      if (message.kind === 'done') {
        const r = message.result;
        setRuns((all) => [{ n, seed, success: r.success, seconds: r.milliseconds / 1000 }, ...all].slice(0, 12));
        setRunning(false);
        w.terminate();
        worker.current = null;
      } else if (message.kind === 'error') {
        setRunning(false);
        w.terminate();
        worker.current = null;
      }
    };
    const request: AttackRequest = { id: 1, kind: 'attack', n, seed };
    w.postMessage(request);
  }

  const tally = EDGE_NS.map((size) => {
    const mine = runs.filter((r) => r.n === size);
    return { size, won: mine.filter((r) => r.success).length, total: mine.length };
  });

  return (
    <Challenge title="Attack right at the edge">
      <p>
        In the lab&apos;s fixed sweep, LLL wins 3 of 3 at n = 64, 2 of 3 at 72, 1 of 3 at 80 and none at 88. Try fresh random
        instances near the cliff and see how your luck holds. Each run is the full primal attack, in a background thread.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <div role="radiogroup" aria-label="Number of unknowns n" className="flex gap-1">
          {EDGE_NS.map((size) => (
            <button
              key={size}
              type="button"
              role="radio"
              aria-checked={n === size}
              onClick={() => setN(size)}
              className={`border px-3 py-2 font-mono text-xs transition-colors ${n === size ? 'border-break/70 bg-break/15 text-text' : 'border-line text-text-2 hover:border-text-3'}`}
            >
              n = {size}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={run}
          disabled={running}
          className="hud-label border border-break/60 bg-break/10 px-3 py-2 text-break transition-colors hover:bg-break/20 disabled:opacity-40"
        >
          {running ? 'LLL is running\u2026' : 'Attack a random instance'}
        </button>
      </div>
      <div aria-live="polite" className="grid gap-x-6 gap-y-1 font-mono text-sm sm:grid-cols-4">
        {tally.map((row) => (
          <p key={row.size}>
            <span className="text-text-3">n = {row.size}: </span>
            <span className="text-text">{row.total ? `${row.won} of ${row.total}` : '\u2014'}</span>
          </p>
        ))}
      </div>
      {runs.length > 0 && (
        <ul className="flex flex-col gap-1 font-mono text-xs text-text-2">
          {runs.map((r, i) => (
            <li key={`${r.seed}-${i}`}>
              <span className={r.success ? 'text-pass' : 'text-break'}>{r.success ? 'secret recovered' : 'attack failed'}</span>
              {` \u00b7 n = ${r.n} \u00b7 seed ${r.seed} \u00b7 ${r.seconds.toFixed(2)} s`}
            </li>
          ))}
        </ul>
      )}
    </Challenge>
  );
}

/* ---------- The film: every scene above, back to back ---------- */

export const FILM: FilmClip[] = [
  { title: 'Noisy equations become a lattice', duration: 9.2, Scene: EmbeddingScene },
  { title: 'LLL tidies the whole basis', duration: 9.4, Scene: ProfileScene },
  { title: 'Where it stops', duration: 9, Scene: CliffScene },
  { title: 'Stronger tools, steeper wall', duration: 8.6, Scene: BkzScene },
];

/* ---------- The section ---------- */

export default function AttackLearn() {
  const chapter = chapterById('attack');
  const questions = useMemo(
    () => [
      {
        q: "In the primal attack, what is the 'needle' that LLL has to find?",
        options: ['The short vector (e, 1), made of the noise', 'The secret key, written as a lattice point', 'The longest vector in the basis'],
        answer: 0,
        why: 'Every entry of e is between \u22122 and 2, so (e, 1) is far shorter than anything else in the lattice. Once e is known, s follows by algebra.',
      },
      {
        q: 'Why does the attack fail at n = 88 even with unlimited time?',
        options: [
          'LLL stops when its basis is reduced, and the needle is no longer short enough to come out',
          'The background thread runs out of memory',
          'The noise gets bigger as n grows',
        ],
        answer: 0,
        why: 'The noise stays between \u22122 and 2. What changes is the dimension: LLL\u2019s guarantee weakens with every dimension, and past the cliff the needle hides inside it.',
      },
      {
        q: 'Roughly how much work is the best known attack on ML-KEM-768 estimated to need?',
        options: ['About 2^182 operations, or 2^165 with a quantum computer', 'About 2^64 operations', 'A few hours on a supercomputer'],
        answer: 0,
        why: 'These are the published core-SVP estimates: BKZ with blocks of about 620 dimensions, each costing about 2^0.292\u03b2.',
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
          Room 03 attacked toy versions of ML-KEM&apos;s problem and won, until it didn&apos;t. Here is how the attack works, what LLL
          does, where it stops and how far that is from the real thing.
        </p>
      }
    >
      <StoryCard
        index={1}
        kicker="The attack's idea"
        title="Noisy equations become a lattice"
        figure={<EmbeddingScene />}
        actions={<ShowMe to={labHref('attack', 3, { n: 24, seed: 1 })}>Build this lattice in step 03</ShowMe>}
      >
        <Leveled
          simple={
            <p>
              The attacker stacks the public numbers into a big grid of arrows. Hidden in it is one unusually short arrow, made of the
              noise. Find that arrow and the secret falls out.
            </p>
          }
          standard={
            <p>
              This is the <Term id="primal-attack">primal attack</Term>, with <Term id="kannan">Kannan&apos;s embedding</Term>. From
              A and b it builds a lattice of dimension m + 1 that contains the vector (e, 1). Every entry of e lies between &minus;2
              and 2, so (e, 1) is about 7.6 long here, against basis rows thousands long. Find it, and e gives s by ordinary algebra.
            </p>
          }
          expert={
            <p>
              Here n = 24, m = 48 and q = 3,329: a 49-dimensional lattice of determinant 3,329<sup>24</sup>. The Gaussian heuristic
              puts a typical shortest vector of such a lattice near length 90, so the needle is about twelve times shorter than
              expected. That gap is what LLL exploits.
            </p>
          }
        />
      </StoryCard>

      <StoryCard
        index={2}
        kicker="The tool"
        title="LLL tidies the whole basis"
        figure={<ProfileScene />}
        actions={<ShowMe to={labHref('attack', 4, { n: 24, seed: 1 })}>Watch LLL run in step 04</ShowMe>}
        flip
      >
        <Leveled
          simple={
            <p>
              LLL is the many-dimensional version of Room 02&apos;s tidying recipe. It keeps subtracting and swapping arrows until
              they are as short and square as it can make them. If the hidden arrow is short enough, it comes out first.
            </p>
          }
          standard={
            <p>
              <Term id="lll">LLL</Term> size-reduces and swaps neighbouring rows until their Gram&ndash;Schmidt lengths fall in a
              gentle slope. Before: a cliff of long rows, then tiny ones. After 16,562 swaps: a smooth slope with one deep dip at the
              front. The dip is the needle, (e, 1).
            </p>
          }
          expert={
            <p>
              In practice LLL reaches vectors about 1.02<sup>d</sup> times longer than the volume would suggest (its root Hermite
              factor). The needle has to sit below that slope, and as the dimension d grows, it stops doing so.
            </p>
          }
        />
      </StoryCard>

      <StoryCard
        index={3}
        kicker="The cliff"
        title="Where it stops"
        figure={<CliffScene />}
        actions={<ShowMe to={labHref('attack', 6)}>Run the sweep in step 06</ShowMe>}
      >
        <Leveled
          simple={
            <p>
              On small toys LLL wins every time. Make the toy a bit bigger and it starts failing, then never wins. Real ML-KEM sits far
              beyond that edge.
            </p>
          }
          standard={
            <p>
              The lab&apos;s sweep runs the same attack on three fixed instances for each size. LLL recovers the secret in all of
              them up to n = 64, in 2 of 3 at n = 72, 1 of 3 at 80 and none at 88 or 96. An ML-KEM-768 key has 768 unknowns.
            </p>
          }
          expert={
            <p>
              Extra running time doesn&apos;t help: LLL stops once its basis is reduced. Going further needs BKZ, whose cost grows
              exponentially with its block size.
            </p>
          }
        />
      </StoryCard>

      <StoryCard
        index={4}
        kicker="The real estimate"
        title="Stronger tools, steeper wall"
        figure={<BkzScene />}
        actions={<ShowMe to={labHref('kyber', 1)}>Next: inside ML-KEM-768</ShowMe>}
        flip
      >
        <Leveled
          simple={
            <p>
              Better tools exist, but their cost explodes as they try harder. Breaking ML-KEM-768 with them is estimated to take far
              more computing than exists, with or without a quantum computer.
            </p>
          }
          standard={
            <p>
              <Term id="bkz">BKZ</Term> reduces the basis in blocks of &beta; dimensions. Bigger blocks find shorter vectors, at about
              2<sup>0.292&beta;</sup> operations per block with today&apos;s best sieving. Exposing ML-KEM-768&apos;s secret needs
              &beta; around 620: about 2<sup>182</sup> operations, or about 2<sup>165</sup> with a quantum computer.
            </p>
          }
          expert={
            <p>
              These core-SVP estimates count a single sieving call and ignore its memory, so they deliberately err in the
              attacker&apos;s favour.
            </p>
          }
        />
      </StoryCard>

      <Predict
        question="LLL recovered the secret in all 3 runs at n = 64. What happens at n = 96?"
        options={[
          { id: 'slower', text: 'It still wins, it just takes longer' },
          { id: 'fails', text: 'It fails every time: the needle is out of reach' },
          { id: 'half', text: 'It wins about half the time' },
        ]}
        answer="fails"
        explain={
          <p>
            In the lab&apos;s sweep LLL wins 0 of 3 at both n = 88 and n = 96. It finishes in seconds and stops: its basis is
            reduced, and the needle simply isn&apos;t in it. More time doesn&apos;t help; only stronger and exponentially more
            expensive tools like BKZ would.
          </p>
        }
        show={<ShowMe to={labHref('attack', 6)}>See the cliff in step 06</ShowMe>}
      />

      <EdgeRun />

      <Quiz chapter={chapter} questions={questions} />

      <RealVsToy
        toy={[
          <>Plain LWE with up to 96 unknowns and twice as many equations. An ML-KEM-768 key is module-LWE with 768 unknowns.</>,
          <>LLL only. The published estimates assume BKZ with sieving, which this lab doesn&apos;t run.</>,
        ]}
        full={[
          <>The same modulus as ML-KEM, q = 3,329, and the same noise as ML-KEM-768: every value between &minus;2 and 2.</>,
          <>The real primal attack with Kannan&apos;s embedding. Each candidate is checked against all m equations, as a real attacker would.</>,
        ]}
        sources={[
          { label: 'Kyber round 3 specification', href: 'https://www.pq-crystals.org/kyber/data/kyber-specification-round3-20210131.pdf' },
          { label: 'Lattice estimator', href: 'https://github.com/malb/lattice-estimator' },
          { label: 'FIPS 203 (ML-KEM)', href: 'https://nvlpubs.nist.gov/nistpubs/fips/nist.fips.203.pdf' },
        ]}
      />
    </LearnSection>
  );
}