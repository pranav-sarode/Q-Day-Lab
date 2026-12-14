import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
  type ShorRun,
  continuedFraction,
  factorsFromPeriod,
  gcd,
  measure,
  modPow,
  periodFromMeasurement,
  registerSizes,
  runShor,
  smallestPeriod,
  successOdds,
} from '@qday/quantum';
import { HardwareReadout, HardwareView } from '../components/HardwareView';
import { Instrument } from '../components/Instrument';
import { FilmLink } from '../learn/FilmLink';
import { useLabQuery } from '../learn/labQuery';
import type { Room } from '../rooms';

const NS = [15, 21, 35];
const DEFAULT_A: Record<number, number> = { 15: 7, 21: 2, 35: 2 };
const VIOLET = '#8B7CFF';
const CYAN = '#5EE7F2';

const uniform = () => crypto.getRandomValues(new Uint32Array(1))[0]! / 4294967296;
const fmt = (n: number) => n.toLocaleString('en-US');
const pct = (p: number) => `${(100 * p).toFixed(1)}%`;
const keyOf = (N: number, a: number) => `${N}:${a}`;
/** Up to 12 colours, evenly spaced in hue, starting from the room's violet. */
const hue = (i: number, r: number) => `hsl(${Math.round(250 + (360 * i) / r) % 360}, 72%, 66%)`;
const bytes = (b: number) => (b >= 2 ** 20 ? `${fmt(b / 2 ** 20)} MB` : `${fmt(b / 1024)} KB`);

type Prediction = { guess: number | null; r: number };
type Processed = { period: ReturnType<typeof periodFromMeasurement>; r: number | null };

/** What one measured y gives after the classical post-processing: continued fraction, multiples, smallest period. */
function postProcess(run: ShorRun, y: number): Processed {
  const period = periodFromMeasurement(y, run.t, run.N, run.a, true);
  return { period, r: period.ok ? smallestPeriod(run.a, run.N, period.r) : null };
}

/** The exact chance that one run of this page's pipeline finds r. */
function pipelineOdds(run: ShorRun): number {
  let total = 0;
  for (let y = 0; y < run.M; y++) {
    if (run.probabilities[y] < 1e-15) continue;
    if (postProcess(run, y).r === run.r) total += run.probabilities[y];
  }
  return total;
}

const STEPS = [
  {
    title: 'Superpose',
    text: 'Hadamard gates put the t counting qubits into an equal superposition of every x from 0 to M - 1, each with amplitude 1/sqrt(M). The n work qubits start at 1. Nothing has been computed yet.',
  },
  {
    title: 'Modular exponentiation',
    text: 'One reversible circuit writes f(x) = a^x mod N into the work register, for every x in the superposition. f repeats with some period r, so the state splits into interleaved slices, one per value of f. The colours show the slices.',
  },
  {
    title: 'Inverse QFT',
    text: 'The inverse quantum Fourier transform acts on the counting register. Inside each slice the x values sit exactly r apart, so their phases cancel everywhere except near multiples of M/r. The period becomes peaks.',
  },
  {
    title: 'Measure',
    text: 'Reading the counting register returns one y, with probability P(y). Usually it lands near a peak. Measuring ends the superposition, so every new y needs a fresh run of the whole circuit.',
  },
  {
    title: 'Continued fractions',
    text: 'Classical from here on. y/M is close to s/r for some s. Its continued fraction lists the best small fractions near it; the last one with a denominator q below N is the candidate, kept only if a^q mod N = 1. If s and r share a factor, q comes out too small, so 2q, 3q and 4q are tried too.',
  },
  {
    title: 'Factors',
    text: 'If r is even, a^r - 1 = (a^(r/2) - 1)(a^(r/2) + 1) is a multiple of N. Unless a^(r/2) = -1 mod N, N divides neither bracket on its own, so gcd(a^(r/2) - 1, N) and gcd(a^(r/2) + 1, N) are factors. Otherwise, pick another a.',
  },
  {
    title: 'Real chips',
    text: 'Everything so far was exact and free of noise. Real chips are small and noisy, so this is the version they can run: N = 15, a = 7 cut to 7 qubits, using shortcuts that only work for 15. Qiskit draws it, compiles it for an IBM chip, and simulates it under the noise measured on that chip.',
  },
];

export default function ShorLab({ room }: { room: Room }) {
  const [N, setN] = useState(15);
  const [a, setA] = useState(7);
  const [step, setStep] = useState(0);
  const [predictions, setPredictions] = useState<Record<string, Prediction>>({});
  const [shots, setShots] = useState<Record<string, number[]>>({});

  const run = useMemo(() => runShor(N, a), [N, a]);
  const odds = useMemo(() => ({ last: successOdds(run), full: pipelineOdds(run) }), [run]);
  const coprimes = useMemo(() => Array.from({ length: N - 2 }, (_, i) => i + 2).filter((v) => gcd(v, N) === 1), [N]);
  const slot = useMemo(() => new Map(run.orbit.map((w, i) => [w, i])), [run]);
  const colors = useMemo(
    () => ({
      flat: new Array<string>(run.M).fill(VIOLET),
      slices: Array.from(run.workValues, (w) => hue(slot.get(w) ?? 0, run.r)),
    }),
    [run, slot],
  );
  const colorOf = (w: number) => hue(slot.get(w) ?? 0, run.r);

  const key = keyOf(N, a);
  const prediction = predictions[key];
  const history = useMemo(() => shots[key] ?? [], [shots, key]);
  const y = history.length > 0 ? history[history.length - 1]! : null;
  const result = useMemo(() => (y === null ? null : postProcess(run, y)), [run, y]);
  const wins = useMemo(() => history.filter((s) => postProcess(run, s).r === run.r).length, [run, history]);
  // The factoring step uses the latest run that gave a period, the way Shor retries until one does.
  const good = useMemo(() => {
    for (let i = history.length - 1; i >= 0; i--) {
      const r = postProcess(run, history[i]!).r;
      if (r !== null) return { y: history[i]!, r, run: i + 1 };
    }
    return null;
  }, [run, history]);
  const answered = Object.values(predictions).filter((p) => p.guess !== null);
  const right = answered.filter((p) => p.guess === p.r).length;

  /** A new N or a. Past the reveal, a pair with no prediction yet goes back to the prediction, unless a button jumps on purpose. */
  function choose(nextN: number, nextA: number, jumpTo?: number) {
    setN(nextN);
    setA(nextA);
    if (jumpTo !== undefined) setStep(jumpTo);
    else if (step > 2 && !(keyOf(nextN, nextA) in predictions)) setStep(2);
  }
  function shoot() {
    const next = measure(run.probabilities, uniform);
    setShots((s) => ({ ...s, [key]: [...(s[key] ?? []), next] }));
  }
  function predict(guess: number | null) {
    setPredictions((p) => ({ ...p, [key]: { guess, r: run.r } }));
  }

  // Links can open the lab on N, a and a step, e.g. /shor?N=21&a=2&step=4#lab.
  useLabQuery(({ step: at, num }) => {
    const askedN = num('N');
    const askedA = num('a');
    const nextN = askedN !== undefined && askedN in DEFAULT_A ? askedN : N;
    const validA = askedA !== undefined && Number.isInteger(askedA) && askedA >= 2 && askedA < nextN && gcd(askedA, nextN) === 1;
    const nextA = validA ? askedA : nextN === N ? a : DEFAULT_A[nextN]!;
    const jump = at !== undefined ? Math.min(at, STEPS.length - 1) : undefined;
    if (nextN !== N || nextA !== a) choose(nextN, nextA, jump);
    else if (jump !== undefined) setStep(jump);
  });

  // Once the peaks are on screen, an unanswered prediction counts as skipped.
  useEffect(() => {
    if (step > 2) setPredictions((p) => (key in p ? p : { ...p, [key]: { guess: null, r: run.r } }));
  }, [step, key, run]);
  // The measuring steps always have a run to show; the factoring step keeps running (at most 10 times) until one gives a period.
  useEffect(() => {
    if (step < 3) return;
    setShots((s) => {
      const list = s[key] ?? [];
      const ready = step === 5 ? list.some((v) => postProcess(run, v).r !== null) : list.length > 0;
      if (ready) return s;
      const added: number[] = [];
      do added.push(measure(run.probabilities, uniform));
      while (step === 5 && postProcess(run, added[added.length - 1]!).r === null && added.length < 10);
      return { ...s, [key]: [...list, ...added] };
    });
  }, [step, key, run]);

  return (
    <main className="flex flex-col lg:min-h-[calc(100dvh_-_var(--chrome-h))]">
      <Instrument
        steps={room.steps}
        edge={room.edge}
        activeStep={step}
        controls={
          <div className="flex flex-col gap-3 text-sm">
            <div className="flex flex-col gap-1">
              {STEPS.map((s, i) => (
                <button
                  key={s.title}
                  type="button"
                  onClick={() => setStep(i)}
                  aria-current={i === step ? 'step' : undefined}
                  className={`flex items-center gap-3 border px-3 py-1.5 text-left ${
                    i === step ? 'border-quantum/60 bg-elevated text-text' : 'border-line text-text-3 hover:text-text-2'
                  }`}
                >
                  <span className="hud-label">{String(i + 1).padStart(2, '0')}</span>
                  {s.title}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setStep(Math.max(0, step - 1))} className="hud-label border border-line px-2 py-2 text-text-2 hover:text-text">
                Back
              </button>
              <button
                type="button"
                onClick={() => setStep(Math.min(STEPS.length - 1, step + 1))}
                className="hud-label border border-quantum/60 bg-quantum/10 px-2 py-2 text-quantum hover:bg-quantum/20"
              >
                Next
              </button>
            </div>
            <div className="grid grid-cols-[1.5rem_1fr] items-center gap-x-2 gap-y-2 border-t border-line pt-4">
              <span className="font-display text-xl italic text-text-2">N</span>
              <div className="grid grid-cols-3 gap-1">
                {NS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => choose(n, DEFAULT_A[n]!)}
                    aria-pressed={n === N}
                    className={`border px-2 py-1 font-mono text-xs ${
                      n === N ? 'border-quantum/60 bg-quantum/10 text-text' : 'border-line text-text-3 hover:text-text-2'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <label htmlFor="shor-a" className="font-display text-xl italic text-text-2">
                a
              </label>
              <select
                id="shor-a"
                value={a}
                onChange={(e) => choose(N, Number(e.target.value))}
                className="border border-line bg-ink px-2 py-1 font-mono text-xs text-text outline-none focus:border-quantum/60"
              >
                {coprimes.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <p className="hud-label text-text-3">Watch it fail</p>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  [21, 4],
                  [15, 14],
                ].map(([n, v]) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => choose(n!, v!, 5)}
                    className="border border-line px-2 py-1 font-mono text-xs text-text-3 hover:border-break/60 hover:text-text-2"
                  >
                    {n}, a = {v}
                  </button>
                ))}
              </div>
            </div>
            {step > 2 && step < 6 && (
              <button type="button" onClick={shoot} className="hud-label border border-quantum-2/60 bg-quantum-2/10 px-3 py-2 text-quantum-2 hover:bg-quantum-2/20">
                Run again
              </button>
            )}
            <p className="text-xs leading-relaxed text-text-3">{step === 6 ? 'This step comes from Qiskit, run ahead of time.' : 'Computed live in your browser.'}</p>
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
                Step {step + 1} of {STEPS.length} &middot; {STEPS[step]!.title}
              </p>
              <p className="mt-2 text-sm leading-relaxed text-text-2">{STEPS[step]!.text}</p>
            </div>
            <div className="flex flex-1 items-center">
              {step === 0 && <SuperposeView run={run} colors={colors.flat} />}
              {step === 1 && <ModExpView run={run} colors={colors.slices} colorOf={colorOf} />}
              {step === 2 && <QftView run={run} prediction={prediction} onPredict={predict} />}
              {step === 3 && y !== null && <MeasureView run={run} history={history} y={y} />}
              {step === 4 && y !== null && result && <FractionView run={run} y={y} result={result} onMeasure={shoot} />}
              {step === 6 && <HardwareView />}
              {step === 5 && y !== null && (
                <FactorsView
                  run={run}
                  good={good}
                  runs={history.length}
                  onMeasure={shoot}
                  betterA={DEFAULT_A[N]!}
                  onTryA={() => choose(N, DEFAULT_A[N]!, 5)}
                />
              )}
            </div>
          </div>
        }
        readout={
          <Readout
            run={run}
            revealed={prediction !== undefined}
            odds={odds}
            runs={history.length}
            wins={wins}
            right={right}
            answered={answered.length}
            step={step}
          />
        }
      />
    </main>
  );
}

/** The counting register as a sqrt(M) x sqrt(M) square of cells, x = 0, 1, 2, ... row by row, drawn at device resolution. */
function RegisterGrid({ colors }: { colors: string[] }) {
  const side = Math.round(Math.sqrt(colors.length));
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const cell = Math.max(2, Math.floor((256 * (window.devicePixelRatio || 1)) / side));
    const gap = cell >= 12 ? 2 : 1;
    canvas.width = cell * side;
    canvas.height = cell * side;
    ctx.fillStyle = '#07080D';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (let x = 0; x < colors.length; x++) {
      ctx.fillStyle = colors[x]!;
      ctx.fillRect((x % side) * cell, Math.floor(x / side) * cell, cell - gap, cell - gap);
    }
  }, [colors, side]);
  return (
    <figure className="flex shrink-0 flex-col gap-2">
      <canvas ref={ref} className="size-64" role="img" aria-label={`Counting register, ${colors.length} values of x`} />
      <figcaption className="font-mono text-[10px] text-text-3">
        x = 0 &hellip; {fmt(colors.length - 1)}, row by row
      </figcaption>
    </figure>
  );
}

function SuperposeView({ run, colors }: { run: ShorRun; colors: string[] }) {
  const root = Math.round(Math.sqrt(run.M));
  return (
    <div className="flex flex-wrap items-center gap-x-10 gap-y-6">
      <RegisterGrid colors={colors} />
      <div className="flex flex-col gap-5">
        <p className="font-display text-3xl text-text">
          (1/{root}) &Sigma;<sub className="text-base">x</sub> |x&#10217; |1&#10217;
        </p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 font-mono text-xs">
          <dt className="text-text-3">counting qubits</dt>
          <dd className="text-text">t = {run.t}, one Hadamard each</dd>
          <dt className="text-text-3">values of x</dt>
          <dd className="text-text">
            M = 2<sup>{run.t}</sup> = {fmt(run.M)}
          </dd>
          <dt className="text-text-3">each amplitude</dt>
          <dd className="text-text">1/&radic;M = 1/{root}</dd>
          <dt className="text-text-3">work qubits</dt>
          <dd className="text-text">n = {run.n}, set to 1</dd>
        </dl>
      </div>
    </div>
  );
}

function ModExpView({ run, colors, colorOf }: { run: ShorRun; colors: string[]; colorOf: (w: number) => string }) {
  const root = Math.round(Math.sqrt(run.M));
  const first = Array.from(run.workValues.subarray(0, 16));
  return (
    <div className="flex flex-wrap items-center gap-x-10 gap-y-6">
      <RegisterGrid colors={colors} />
      <div className="flex max-w-md flex-col gap-5">
        <p className="font-display text-3xl text-text">
          (1/{root}) &Sigma;<sub className="text-base">x</sub> |x&#10217; |{run.a}
          <sup className="text-base">x</sup> mod {run.N}&#10217;
        </p>
        <div className="grid grid-cols-[auto_repeat(16,minmax(0,1fr))] gap-x-1.5 gap-y-1 font-mono text-[11px]">
          <span className="pr-2 text-text-3">x</span>
          {first.map((_, x) => (
            <span key={`x${x}`} className="text-center text-text-3">
              {x}
            </span>
          ))}
          <span className="pr-2 text-text-3">f(x)</span>
          {first.map((w, x) => (
            <span key={`f${x}`} className="text-center" style={{ color: colorOf(w) }}>
              {w}
            </span>
          ))}
        </div>
        <div className="flex flex-col gap-2">
          <p className="font-mono text-xs text-text-2">
            f(x) = {run.a}
            <sup>x</sup> mod {run.N} cycles through these values, then starts again:
          </p>
          <div className="flex flex-wrap gap-1.5">
            {run.orbit.map((w) => (
              <span key={w} className="flex items-center gap-1.5 border border-line px-2 py-0.5 font-mono text-xs text-text">
                <span className="size-2" style={{ backgroundColor: colorOf(w) }} />
                {w}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** P(y) as bars, with dashed guides at the ideal peaks k * M / r and, optionally, the measured y. */
function Histogram({ run, marked }: { run: ShorRun; marked: number | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const top = useMemo(() => run.probabilities.reduce((m, p) => Math.max(m, p), 0), [run]);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const observer = new ResizeObserver(() => {
      const dpr = window.devicePixelRatio || 1;
      setSize({ w: Math.round(canvas.clientWidth * dpr), h: Math.round(canvas.clientHeight * dpr) });
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || size.w === 0 || size.h === 0) return;
    canvas.width = size.w;
    canvas.height = size.h;
    const { w, h } = size;
    const dpr = window.devicePixelRatio || 1;
    const { M, probabilities: P } = run;
    const room = h - 8 * dpr;
    const xOf = (y: number) => ((y + 0.5) / M) * w;

    ctx.strokeStyle = 'rgba(124, 132, 168, 0.5)';
    ctx.lineWidth = Math.max(1, Math.round(dpr));
    ctx.setLineDash([3 * dpr, 4 * dpr]);
    for (let k = 0; k < run.r; k++) {
      const x = Math.round(xOf((k * M) / run.r)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    ctx.fillStyle = VIOLET;
    const per = w / M;
    if (per >= 3) {
      for (let y = 0; y < M; y++) {
        if (P[y] < 1e-6 * top) continue;
        const bh = Math.max(1, (P[y] / top) * room);
        ctx.fillRect(Math.round(y * per), h - bh, Math.max(1, Math.round(per) - 1), bh);
      }
    } else {
      for (let px = 0; px < w; px++) {
        const from = Math.floor((px * M) / w);
        const to = Math.max(from + 1, Math.floor(((px + 1) * M) / w));
        let peak = 0;
        for (let y = from; y < to; y++) peak = Math.max(peak, P[y]);
        if (peak < 1e-6 * top) continue;
        const bh = Math.max(1, (peak / top) * room);
        ctx.fillRect(px, h - bh, 1, bh);
      }
    }
    ctx.fillStyle = '#232A45';
    ctx.fillRect(0, h - 1, w, 1);

    if (marked !== null) {
      const x = Math.round(xOf(marked));
      const lw = Math.max(1, Math.round(1.5 * dpr));
      ctx.fillStyle = CYAN;
      ctx.fillRect(x - Math.floor(lw / 2), 0, lw, h);
      ctx.beginPath();
      ctx.moveTo(x - 6 * dpr, 0);
      ctx.lineTo(x + 6 * dpr, 0);
      ctx.lineTo(x, 8 * dpr);
      ctx.closePath();
      ctx.fill();
    }
  }, [run, marked, size, top]);

  const peaks = Array.from({ length: run.r }, (_, k) => (k * run.M) / run.r);
  return (
    <figure className="flex w-full flex-col gap-1">
      <div className="flex items-baseline justify-between font-mono text-[10px] text-text-3">
        <span>P(y), tallest bar {pct(top)}</span>
        <span>dashed: y = k &times; M/r</span>
      </div>
      <canvas ref={ref} className="h-44 w-full" role="img" aria-label="Chance of measuring each outcome y" />
      <div className="relative h-4 font-mono text-[10px] text-text-3">
        {peaks.map((p, k) => (
          <span
            key={k}
            className={`absolute ${k === 0 ? '' : '-translate-x-1/2'}`}
            style={{ left: `${((p + 0.5) / run.M) * 100}%` }}
          >
            {Math.round(p)}
          </span>
        ))}
      </div>
    </figure>
  );
}

function QftView(props: { run: ShorRun; prediction: Prediction | undefined; onPredict: (guess: number | null) => void }) {
  const { run, prediction, onPredict } = props;
  if (!prediction) {
    return (
      <div className="flex max-w-xl flex-col gap-4 border border-quantum/40 bg-surface/70 p-5">
        <p className="hud-label text-quantum">Predict, then reveal</p>
        <p className="text-sm leading-relaxed text-text-2">
          The inverse QFT turns the repeating colours into peaks in P(y), the chance of measuring each y. Before you look: how
          many peaks will there be?
        </p>
        <div className="flex flex-wrap gap-1.5">
          {Array.from({ length: 12 }, (_, i) => i + 1).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => onPredict(g)}
              className="size-9 border border-line font-mono text-sm text-text-2 hover:border-quantum/60 hover:text-text"
            >
              {g}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => onPredict(null)} className="self-start font-mono text-xs text-text-3 hover:text-text-2">
          Skip and reveal &rarr;
        </button>
      </div>
    );
  }
  const spacing = run.M / run.r;
  return (
    <div className="flex w-full flex-col gap-3">
      <Histogram run={run} marked={null} />
      <p className="font-mono text-xs text-text-2">
        {run.r} peaks, {Number.isInteger(spacing) ? spacing : spacing.toFixed(1)} apart: y &asymp; k &times; {fmt(run.M)}/{run.r}
      </p>
      {prediction.guess !== null && (
        <p className={`font-mono text-xs ${prediction.guess === run.r ? 'text-pass' : 'text-break'}`}>
          {prediction.guess === run.r ? (
            <>&#10003; You said {prediction.guess}: right. One peak for each value that f(x) cycles through.</>
          ) : (
            <>
              &#10007; You said {prediction.guess}. There are {run.r}: one peak for each value that f(x) cycles through.
            </>
          )}
        </p>
      )}
    </div>
  );
}

function MeasureView({ run, history, y }: { run: ShorRun; history: number[]; y: number }) {
  const recent = history.slice(-12);
  return (
    <div className="flex w-full flex-col gap-3">
      <Histogram run={run} marked={y} />
      <p className="font-mono text-xs text-text">
        this run measured y = <span className="text-quantum-2">{fmt(y)}</span>, so y/M = {fmt(y)}/{fmt(run.M)} &asymp;{' '}
        {(y / run.M).toFixed(4)}
        <span className="text-text-3"> &middot; P(y) = {pct(run.probabilities[y])}</span>
      </p>
      {history.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
          <span className="text-text-3">{history.length} runs:</span>
          {recent.map((s, i) => (
            <span
              key={i}
              className={`border px-1.5 py-0.5 ${i === recent.length - 1 ? 'border-quantum-2/60 text-text' : 'border-line text-text-3'}`}
            >
              {s}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function FractionView({ run, y, result, onMeasure }: { run: ShorRun; y: number; result: Processed; onMeasure: () => void }) {
  const terms = continuedFraction(y, run.M);
  const { period, r } = result;
  const cs = period.convergents;
  const candidate = period.candidate;
  const chosen = candidate === undefined ? -1 : cs.reduce((last, c, i) => (c.q < run.N ? i : last), -1);
  const tried = candidate === undefined ? [] : Array.from({ length: period.ok ? period.r / candidate : 4 }, (_, i) => i + 1);
  return (
    <div className="flex flex-col gap-4">
      <p className="font-display text-3xl text-text">
        {fmt(y)}/{fmt(run.M)} = [{terms[0]}
        {terms.length > 1 ? `; ${terms.slice(1).join(', ')}` : ''}]
      </p>
      <div>
        <p className="hud-label text-text-3">Convergents s/q</p>
        <div className="mt-2 flex flex-wrap gap-1.5 font-mono text-xs">
          {cs.map((c, i) => (
            <span
              key={i}
              className={`border px-2 py-0.5 ${
                i === chosen ? 'border-quantum-2/60 text-text' : c.q < run.N ? 'border-line text-text-2' : 'border-line/60 text-text-3/60'
              }`}
            >
              {c.s}/{c.q}
            </span>
          ))}
        </div>
        <p className="mt-1.5 font-mono text-[11px] text-text-3">The last one with q below N = {run.N} is the candidate.</p>
      </div>
      {tried.length > 0 && (
        <ul className="flex flex-col gap-1 font-mono text-xs">
          {tried.map((m) => {
            const value = modPow(run.a, m * candidate!, run.N);
            return (
              <li key={m} className={value === 1 ? 'text-text' : 'text-text-3'}>
                <span className={value === 1 ? 'text-pass' : 'text-break'}>{value === 1 ? <>&#10003;</> : <>&#10007;</>}</span>{' '}
                {m === 1 ? 'q' : `${m}q`} = {m * candidate!}: {run.a}
                <sup>{m * candidate!}</sup> mod {run.N} = {value}
              </li>
            );
          })}
        </ul>
      )}
      {period.ok && r !== null ? (
        <p className="font-mono text-sm text-pass">
          r = {r}
          {r !== period.r && (
            <span className="text-text-2">
              {' '}
              ({period.r} works, but the smallest exponent that does is {r})
            </span>
          )}
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <p className="font-mono text-xs text-break">{period.ok ? '' : period.reason}</p>
          <button
            type="button"
            onClick={onMeasure}
            className="hud-label border border-quantum-2/60 bg-quantum-2/10 px-3 py-1.5 text-quantum-2 hover:bg-quantum-2/20"
          >
            Run again
          </button>
        </div>
      )}
    </div>
  );
}

function Check({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <li className={ok ? 'text-text' : 'text-break'}>
      <span className={ok ? 'text-pass' : 'text-break'}>{ok ? <>&#10003;</> : <>&#10007;</>}</span> {children}
    </li>
  );
}

function FactorsView(props: {
  run: ShorRun;
  good: { y: number; r: number; run: number } | null;
  runs: number;
  onMeasure: () => void;
  betterA: number;
  onTryA: () => void;
}) {
  const { run, good, runs, onMeasure, betterA, onTryA } = props;
  if (good === null) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="font-mono text-xs text-break">
          None of the {runs} {runs === 1 ? 'run' : 'runs'} so far gave the period.
        </p>
        <button
          type="button"
          onClick={onMeasure}
          className="hud-label border border-quantum-2/60 bg-quantum-2/10 px-3 py-1.5 text-quantum-2 hover:bg-quantum-2/20"
        >
          Run again
        </button>
      </div>
    );
  }
  const { r } = good;
  const f = factorsFromPeriod(run.N, run.a, r);
  const even = r % 2 === 0;
  const half = even ? modPow(run.a, r / 2, run.N) : null;
  return (
    <div className="flex flex-col gap-5">
      <ul className="flex flex-col gap-1.5 font-mono text-xs">
        <li className="text-text-3">
          period from run {good.run} of {runs} (y = {fmt(good.y)})
        </li>
        <Check ok={even}>
          r = {r} is {even ? 'even' : 'odd'}
        </Check>
        {half !== null && (
          <Check ok={half !== run.N - 1}>
            {run.a}
            <sup>{r / 2}</sup> mod {run.N} = {half}
            {half === run.N - 1 ? <>, which is &minus;1 mod {run.N}</> : <>, not &minus;1 (that would be {run.N - 1})</>}
          </Check>
        )}
        {f.ok && half !== null && (
          <>
            <li className="text-text">
              gcd({half} &minus; 1, {run.N}) = {gcd(half - 1, run.N)}
            </li>
            <li className="text-text">
              gcd({half} + 1, {run.N}) = {gcd(half + 1, run.N)}
            </li>
          </>
        )}
      </ul>
      {f.ok ? (
        <p className="font-display text-6xl tracking-tight text-text">
          {run.N} = {f.factors[0]} &times; {f.factors[1]}
        </p>
      ) : (
        <div className="flex flex-col items-start gap-3">
          <p className="max-w-lg text-sm leading-relaxed text-break">
            No factors from a = {run.a}. Shor&apos;s fix is simply to pick another a and run again.
          </p>
          <button
            type="button"
            onClick={onTryA}
            className="hud-label border border-quantum/60 bg-quantum/10 px-3 py-1.5 text-quantum hover:bg-quantum/20"
          >
            Try a = {betterA}
          </button>
        </div>
      )}
    </div>
  );
}

function Readout(props: {
  run: ShorRun;
  revealed: boolean;
  odds: { last: number; full: number };
  runs: number;
  wins: number;
  right: number;
  answered: number;
  step: number;
}) {
  const { run, revealed, odds, runs, wins, right, answered, step } = props;
  const sizes = registerSizes(run.N);
  return (
    <div className="flex flex-col gap-4 text-sm">
      <section>
        <p className="hud-label text-text-3">Registers &middot; N = {run.N}</p>
        <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-xs">
          <dt className="text-text-3">work qubits</dt>
          <dd className="text-text">n = {run.n}</dd>
          <dt className="text-text-3">counting qubits</dt>
          <dd className="text-text">t = {run.t}</dd>
          <dt className="text-text-3">total</dt>
          <dd className="text-text">{sizes.qubits} qubits</dd>
          <dt className="text-text-3">outcomes y</dt>
          <dd className="text-text">M = {fmt(run.M)}</dd>
        </dl>
      </section>

      <section>
        <p className="hud-label text-text-3">Full state vector</p>
        <p className="mt-2 font-display text-4xl leading-none tracking-tight text-text">{bytes(sizes.bytes)}</p>
        <p className="mt-1 font-mono text-xs text-text-2">{fmt(sizes.amplitudes)} amplitudes, 16 bytes each</p>
        <p className="mt-2 text-[11px] leading-relaxed text-text-3">
          Each extra bit of N adds 3 qubits and multiplies this by 8. RSA-2048 in this layout: 6,144 qubits, 2<sup>6144</sup> amplitudes.
        </p>
      </section>

      <section>
        <p className="hud-label text-text-3">Period &middot; a = {run.a}</p>
        {revealed ? (
          <div className="mt-2 flex flex-col gap-0.5 font-mono text-xs">
            <p className="text-text">
              r = {run.r}{' '}
              <span className="text-text-3">
                (check: {run.a}
                <sup>{run.r}</sup> mod {run.N} = 1)
              </span>
            </p>
            <p className="text-text-2">one run finds r: {pct(odds.full)}</p>
            <p className="text-[11px] text-text-3">last convergent alone: {pct(odds.last)}</p>
          </div>
        ) : (
          <p className="mt-2 font-mono text-xs text-text-3">revealed at the inverse QFT</p>
        )}
        {runs > 0 && (
          <p className="mt-1 font-mono text-xs text-text-2">
            {runs} {runs === 1 ? 'run' : 'runs'} so far, {wins} gave r
          </p>
        )}
      </section>

      {answered > 0 && (
        <section>
          <p className="hud-label text-text-3">Your predictions</p>
          <p className="mt-2 font-mono text-xs text-text">
            {right} of {answered} right
          </p>
        </section>
      )}

      {step === 6 && <HardwareReadout />}

      <p className="border-t border-line pt-3 text-[11px] leading-relaxed text-text-3">
        Exact amplitudes on a classical computer, with no noise. Modular exponentiation is applied as one permutation of the
        state, not built from gates. Qiskit gives the same probabilities for all 41 circuits here, to within 10<sup>&minus;12</sup> (checked by a test).
      </p>
    </div>
  );
}