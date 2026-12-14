import { type CSSProperties, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { type AttackResult, type LweInstance, buildEmbedding, makeLwe } from '@qday/attack';
import { gramSchmidt } from '@qday/lattice';
import { Instrument } from '../components/Instrument';
import { FilmLink } from '../learn/FilmLink';
import { useLabQuery } from '../learn/labQuery';
import type { Room } from '../rooms';
import type { AttackMessage, AttackRequest } from '../workers/attack.worker';

type RGB = [number, number, number];

const INK: RGB = [14, 18, 32];
const WHITE: RGB = [237, 239, 247];
const RED: RGB = [255, 107, 107];
const fmt = (x: number) => x.toLocaleString('en-US');
const random = () => crypto.getRandomValues(new Uint32Array(1))[0]! / 4294967296;
/** Uniform values mod q as a dark-to-cyan ramp; small noise values by size (0, 1, 2), as in the Glass Box. */
const uniformRGB = (v: number, q: number): RGB => [21 + (73 * v) / q, 26 + (205 * v) / q, 46 + (196 * v) / q];
const smallRGB = (v: number): RGB => (v === 0 ? [21, 26, 46] : Math.abs(v) === 1 ? [58, 62, 112] : [139, 124, 255]);

const STEPS = [
  {
    title: 'Secret s',
    text: 'ML-KEM hides its secret behind noise, and so does this toy. Here: n secret numbers s, each uniform mod q = 3329, and m = 2n noise values e from the same noise distribution ML-KEM-768 uses, each between -2 and 2.',
  },
  {
    title: 'Publish b = As + e',
    text: 'Anyone may see a random m x n matrix A and b = As + e mod q. Without the noise, Gaussian elimination would give s at once. The noise is what makes this Learning With Errors.',
  },
  {
    title: 'Build the lattice',
    text: 'The attacker turns algebra into geometry: a lattice of dimension m + 1 that contains the short vector (e, 1). Its basis is an identity block, a dense block, q down a diagonal, and the row (b, 1).',
  },
  {
    title: 'Run LLL',
    text: 'LLL reduces the basis, swapping and subtracting rows until the Gram-Schmidt lengths fall in a smooth slope. The chart shows those lengths live while LLL runs in a background thread.',
  },
  {
    title: 'Recover s or fail',
    text: 'If a reduced row looks like noise (every entry between -2 and 2, last entry 1 or -1), it gives e, and e gives s. Each candidate is checked against all m equations; the hidden s is used only to confirm.',
  },
  {
    title: 'Where it stops',
    text: 'The same attack on bigger and bigger instances, three seeded instances for each n. LLL wins every time on small ones, then the success rate falls off a cliff. On the right, the real thing for scale.',
  },
];

/** The sweep: the same seeds as the engine's tested sweep(), so the cliff is the same on every run. */
const SWEEP_NS = [32, 40, 48, 56, 64, 72, 80, 88, 96];
const TRIALS = 3;
const FIPS_203 = 'https://nvlpubs.nist.gov/nistpubs/fips/nist.fips.203.pdf';
const KYBER_SPEC = 'https://www.pq-crystals.org/kyber/data/kyber-specification-round3-20210131.pdf';

/** RGBA pixels for a rows x cols grid, one pixel per entry. */
function paint(rows: number, cols: number, color: (i: number, j: number) => RGB) {
  const out = new Uint8ClampedArray(rows * cols * 4);
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const [r, g, b] = color(i, j);
      const k = (i * cols + j) * 4;
      out[k] = r;
      out[k + 1] = g;
      out[k + 2] = b;
      out[k + 3] = 255;
    }
  }
  return out;
}

type Run =
  | { key: string; status: 'idle' | 'stopped' }
  | { key: string; status: 'running'; started: number; swaps: number; ms: number; profile: number[] | null }
  | { key: string; status: 'done'; result: AttackResult }
  | { key: string; status: 'error'; message: string };

/** One worker per run: terminating it is the cancel button. */
function useAttack() {
  const worker = useRef<Worker | null>(null);
  const next = useRef(0);
  const [run, setRun] = useState<Run>({ key: '', status: 'idle' });

  function start(n: number, seed: number) {
    worker.current?.terminate();
    const w = new Worker(new URL('../workers/attack.worker.ts', import.meta.url), { type: 'module' });
    worker.current = w;
    const id = ++next.current;
    const key = `${n}:${seed}`;
    const started = performance.now();
    setRun({ key, status: 'running', started, swaps: 0, ms: 0, profile: null });
    w.onmessage = (event: MessageEvent<AttackMessage>) => {
      const msg = event.data;
      if (worker.current !== w || msg.id !== id) return;
      if (msg.kind === 'progress') {
        setRun({ key, status: 'running', started, swaps: msg.swaps, ms: msg.ms, profile: msg.profile });
      } else if (msg.kind === 'done' || msg.kind === 'error') {
        w.terminate();
        worker.current = null;
        setRun(msg.kind === 'done' ? { key, status: 'done', result: msg.result } : { key, status: 'error', message: msg.message });
      }
    };
    w.onerror = (event) => {
      if (worker.current !== w) return;
      w.terminate();
      worker.current = null;
      setRun({ key, status: 'error', message: event.message || 'The worker could not start' });
    };
    const request: AttackRequest = { id, kind: 'attack', n, seed };
    w.postMessage(request);
  }
  function cancel() {
    worker.current?.terminate();
    worker.current = null;
    setRun((r) => (r.status === 'running' ? { key: r.key, status: 'stopped' } : r));
  }
  useEffect(() => () => worker.current?.terminate(), []);
  return { run, start, cancel };
}

/** Seconds on the clock while a run is going, ticking even between progress messages. */
function useElapsed(run: Run | null) {
  const [now, setNow] = useState(() => performance.now());
  const running = run?.status === 'running';
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(performance.now()), 100);
    return () => clearInterval(timer);
  }, [running]);
  if (!run) return 0;
  if (run.status === 'running') return Math.max(run.ms, now - run.started) / 1000;
  if (run.status === 'done') return run.result.milliseconds / 1000;
  return 0;
}

type Trial = { recovered: boolean; ms: number };
type Sweep = { status: 'idle' | 'running' | 'done' | 'stopped' | 'error'; results: Record<number, Trial[]>; started: number; message?: string };

/** The whole sweep in one worker, reporting every trial as it finishes. */
function useSweep() {
  const worker = useRef<Worker | null>(null);
  const next = useRef(0);
  const [sweep, setSweep] = useState<Sweep>({ status: 'idle', results: {}, started: 0 });

  function start() {
    worker.current?.terminate();
    const w = new Worker(new URL('../workers/attack.worker.ts', import.meta.url), { type: 'module' });
    worker.current = w;
    const id = ++next.current;
    setSweep({ status: 'running', results: {}, started: performance.now() });
    w.onmessage = (event: MessageEvent<AttackMessage>) => {
      const msg = event.data;
      if (worker.current !== w || msg.id !== id) return;
      if (msg.kind === 'trial') {
        setSweep((s) => ({ ...s, results: { ...s.results, [msg.n]: [...(s.results[msg.n] ?? []), { recovered: msg.recovered, ms: msg.ms }] } }));
      } else if (msg.kind === 'swept' || msg.kind === 'error') {
        w.terminate();
        worker.current = null;
        setSweep((s) => (msg.kind === 'swept' ? { ...s, status: 'done' } : { ...s, status: 'error', message: msg.message }));
      }
    };
    w.onerror = (event) => {
      if (worker.current !== w) return;
      w.terminate();
      worker.current = null;
      setSweep((s) => ({ ...s, status: 'error', message: event.message || 'The worker could not start' }));
    };
    const request: AttackRequest = { id, kind: 'sweep', ns: SWEEP_NS, trials: TRIALS };
    w.postMessage(request);
  }
  function cancel() {
    worker.current?.terminate();
    worker.current = null;
    setSweep((s) => (s.status === 'running' ? { ...s, status: 'stopped' } : s));
  }
  useEffect(() => () => worker.current?.terminate(), []);
  return { sweep, start, cancel };
}

/** performance.now(), refreshed every 100 ms while active. */
function useNow(active: boolean) {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(performance.now()), 100);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}

export default function AttackLab({ room }: { room: Room }) {
  const [n, setN] = useState(16);
  const [seed, setSeed] = useState(2026);
  const [step, setStep] = useState(0);
  // Links can open a step with a size and a seed, e.g. /attack?n=64&step=4#lab.
  useLabQuery(({ step: at, num }) => {
    const size = num('n');
    if (size !== undefined && size >= 8 && size <= 96 && size % 8 === 0) setN(size);
    const s = num('seed');
    if (s !== undefined && Number.isInteger(s) && s >= 0) setSeed(s);
    if (at !== undefined) setStep(Math.min(at, STEPS.length - 1));
  });
  const inst = useMemo(() => makeLwe(n, seed), [n, seed]);
  const basis = useMemo(() => buildEmbedding(inst).basis, [inst]);
  const before = useMemo(() => Array.from(gramSchmidt(basis).norms), [basis]);
  const { run, start, cancel } = useAttack();
  const { sweep, start: startSweep, cancel: cancelSweep } = useSweep();
  const now = useNow(sweep.status === 'running');
  const sweepSeconds = sweep.status === 'idle' ? 0 : (now - sweep.started) / 1000;
  const key = `${n}:${seed}`;
  const current = run.key === key ? run : null;
  const seconds = useElapsed(current);

  const d = inst.m + 1;
  const target = Math.sqrt(inst.error.reduce((s, e) => s + e * e, 0) + 1);
  const gh = Math.sqrt(d / (2 * Math.PI * Math.E)) * 2 ** (((inst.m - inst.n) * Math.log2(inst.q)) / d);

  // The LLL and result steps run this instance; an old run for another instance stops burning the CPU.
  useEffect(() => {
    if (step === 3 || step === 4) {
      if (run.key !== key) start(n, seed);
    } else if (run.key !== key && run.status === 'running') {
      cancel();
    }
  }, [step, key]);
  // The cliff step starts the sweep the first time it is opened.
  useEffect(() => {
    if (step === 5 && sweep.status === 'idle') startSweep();
  }, [step]);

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
                    i === step ? 'border-break/60 bg-elevated text-text' : 'border-line text-text-3 hover:text-text-2'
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
                className="hud-label border border-break/60 bg-break/10 px-2 py-2 text-break hover:bg-break/20"
              >
                Next
              </button>
            </div>
            <div className="flex flex-col gap-2 border-t border-line pt-4">
              <label htmlFor="attack-n" className="flex items-baseline justify-between font-mono text-xs text-text-2">
                <span>
                  n = <span className="text-text">{n}</span> secrets
                </span>
                <span className="text-text-3">dimension {d}</span>
              </label>
              <input
                id="attack-n"
                type="range"
                min={8}
                max={96}
                step={8}
                value={n}
                onChange={(e) => setN(Number(e.target.value))}
                className="accent-break"
              />
              <button
                type="button"
                onClick={() => setSeed(Math.floor(random() * 1e9))}
                className="hud-label border border-line px-3 py-2 text-text-2 hover:text-text"
              >
                New instance
              </button>
            </div>
            {step === 5 &&
              (sweep.status === 'running' ? (
                <button type="button" onClick={cancelSweep} className="hud-label border border-line px-3 py-2 text-text-2 hover:text-text">
                  Stop the sweep
                </button>
              ) : (
                <button
                  type="button"
                  onClick={startSweep}
                  className="hud-label border border-break/60 bg-break/10 px-3 py-2 text-break hover:bg-break/20"
                >
                  Run the sweep again
                </button>
              ))}
            {(step === 3 || step === 4) &&
              (current?.status === 'running' ? (
                <button type="button" onClick={cancel} className="hud-label border border-line px-3 py-2 text-text-2 hover:text-text">
                  Stop LLL
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => start(n, seed)}
                  className="hud-label border border-break/60 bg-break/10 px-3 py-2 text-break hover:bg-break/20"
                >
                  Run LLL again
                </button>
              ))}
            <p className="text-xs leading-relaxed text-text-3">
              Past n = 64 LLL takes seconds. It runs in a background thread, so the page stays responsive.
            </p>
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
              {step === 0 && <SecretView inst={inst} />}
              {step === 1 && <PublishView inst={inst} />}
              {step === 2 && <LatticeView inst={inst} basis={basis} target={target} gh={gh} />}
              {step === 3 && <LllView before={before} run={current} target={target} seconds={seconds} />}
              {step === 4 && <ResultView inst={inst} run={current} target={target} seconds={seconds} />}
              {step === 5 && <CliffView sweep={sweep} seconds={sweepSeconds} />}
            </div>
          </div>
        }
        readout={<Readout inst={inst} seed={seed} target={target} gh={gh} run={current} seconds={seconds} />}
      />
    </main>
  );
}

/** A grid of values, one canvas pixel per entry, scaled up without smoothing. */
function Heat({ rows, cols, rgba, style, label }: { rows: number; cols: number; rgba: Uint8ClampedArray; style: CSSProperties; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(cols, rows);
    img.data.set(rgba);
    ctx.putImageData(img, 0, 0);
  }, [rows, cols, rgba]);
  return <canvas ref={ref} width={cols} height={rows} style={style} className="border border-line [image-rendering:pixelated]" role="img" aria-label={label} />;
}

function Part({ name, tag, hidden, children }: { name: ReactNode; tag: string; hidden?: boolean; children: ReactNode }) {
  return (
    <figure className="flex flex-col items-center gap-2">
      {children}
      <figcaption className="flex flex-col items-center leading-tight">
        <span className="font-display text-2xl italic text-text">{name}</span>
        <span className={`font-mono text-[10px] ${hidden ? 'text-break' : 'text-text-3'}`}>{tag}</span>
      </figcaption>
    </figure>
  );
}

const Op = ({ children }: { children: ReactNode }) => <span className="pb-12 font-display text-4xl text-text-3">{children}</span>;

function SecretView({ inst }: { inst: LweInstance }) {
  const cols = 16;
  const sRows = Math.ceil(inst.n / cols);
  const eRows = Math.ceil(inst.m / cols);
  const art = useMemo(
    () => ({
      s: paint(sRows, cols, (i, j) => (i * cols + j < inst.n ? uniformRGB(inst.secret[i * cols + j]!, inst.q) : INK)),
      e: paint(eRows, cols, (i, j) => (i * cols + j < inst.m ? smallRGB(inst.error[i * cols + j]!) : INK)),
    }),
    [inst, sRows, eRows],
  );
  return (
    <div className="flex flex-wrap items-start gap-x-12 gap-y-8">
      <div className="flex flex-col gap-3">
        <Part name="s" tag={`hidden: ${inst.n} values, uniform mod ${inst.q}`} hidden>
          <Heat rows={sRows} cols={cols} rgba={art.s} style={{ width: cols * 14, height: sRows * 14 }} label="The secret s" />
        </Part>
        <p className="max-w-64 font-mono text-[11px] text-text-2">s = ({inst.secret.slice(0, 5).join(', ')}, &hellip;)</p>
      </div>
      <div className="flex flex-col gap-3">
        <Part name="e" tag={`hidden: ${inst.m} values, each in -${inst.eta} .. ${inst.eta}`} hidden>
          <Heat rows={eRows} cols={cols} rgba={art.e} style={{ width: cols * 14, height: eRows * 14 }} label="The noise e" />
        </Part>
        <p className="max-w-64 font-mono text-[11px] text-text-2">e = ({inst.error.slice(0, 10).join(', ')}, &hellip;)</p>
      </div>
    </div>
  );
}

function PublishView({ inst }: { inst: LweInstance }) {
  const H = 220;
  const short = (H * inst.n) / inst.m;
  const art = useMemo(
    () => ({
      A: paint(inst.m, inst.n, (i, j) => uniformRGB(inst.A[i]![j]!, inst.q)),
      s: paint(inst.n, 1, (i) => uniformRGB(inst.secret[i]!, inst.q)),
      e: paint(inst.m, 1, (i) => smallRGB(inst.error[i]!)),
      b: paint(inst.m, 1, (i) => uniformRGB(inst.b[i]!, inst.q)),
    }),
    [inst],
  );
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-6">
      <Part name="A" tag={`public, ${inst.m} x ${inst.n}`}>
        <Heat rows={inst.m} cols={inst.n} rgba={art.A} style={{ width: short, height: H }} label="The public matrix A" />
      </Part>
      <Op>&middot;</Op>
      <Part name="s" tag="hidden" hidden>
        <Heat rows={inst.n} cols={1} rgba={art.s} style={{ width: 14, height: short }} label="The secret s" />
      </Part>
      <Op>+</Op>
      <Part name="e" tag="hidden" hidden>
        <Heat rows={inst.m} cols={1} rgba={art.e} style={{ width: 14, height: H }} label="The noise e" />
      </Part>
      <Op>=</Op>
      <Part name="b" tag="public">
        <Heat rows={inst.m} cols={1} rgba={art.b} style={{ width: 14, height: H }} label="The public vector b" />
      </Part>
      <div className="flex max-w-56 flex-col gap-2 pl-4 font-mono text-[11px] leading-relaxed text-text-2">
        <p>mod {inst.q}</p>
        <p className="text-text-3">
          The attacker sees A and b only: {fmt(inst.m * (inst.n + 1))} numbers that look uniformly random.
        </p>
      </div>
    </div>
  );
}

function LatticeView({ inst, basis, target, gh }: { inst: LweInstance; basis: number[][]; target: number; gh: number }) {
  const d = inst.m + 1;
  const art = useMemo(
    () =>
      paint(d, d, (i, j) => {
        const v = basis[i]![j]!;
        if (v === 0) return INK;
        if (v === 1) return WHITE;
        if (v === inst.q) return RED;
        return uniformRGB(v, inst.q);
      }),
    [basis, d, inst.q],
  );
  return (
    <div className="flex flex-wrap items-center gap-x-10 gap-y-6">
      <Part name="B" tag={`${d} x ${d} basis, one row per vector`}>
        <Heat rows={d} cols={d} rgba={art} style={{ width: 240, height: 240 }} label="The embedding lattice basis" />
      </Part>
      <div className="flex max-w-sm flex-col gap-2 font-mono text-xs leading-relaxed">
        <p className="text-text-2">
          <span className="text-text">rows 1 &hellip; {inst.n}</span>: a 1 on the diagonal, then a dense block C = A2 A1<sup>&minus;1</sup>
        </p>
        <p className="text-text-2">
          <span className="text-break">rows {inst.n + 1} &hellip; {inst.m}</span>: q = {inst.q} on the diagonal
        </p>
        <p className="text-text-2">
          <span className="text-text">last row</span>: (b, 1)
        </p>
        <p className="mt-2 text-text">
          Hidden inside: (e, 1), length &radic;(|e|&sup2; + 1) = {target.toFixed(2)}
        </p>
        <p className="text-text-2">
          A typical shortest vector of a lattice this size would be about {gh.toFixed(1)} long (Gaussian heuristic). The noise
          vector is {(gh / target).toFixed(1)}&times; shorter: the needle LLL has to find.
        </p>
      </div>
    </div>
  );
}

/** Gram-Schmidt lengths log2 |b*_i| along the basis: before LLL (dashed), live or after (red), and the needle's length (cyan). */
function Profile({ before, live, target }: { before: number[]; live: number[] | null; target: number }) {
  const W = 720;
  const H = 210;
  const pad = { l: 46, r: 10, t: 10, b: 24 };
  const d = before.length;
  const logs = (B: number[]) => B.map((b) => 0.5 * Math.log2(b));
  const all = [...logs(before), ...(live ? logs(live) : []), Math.log2(target)];
  const lo = Math.floor(Math.min(...all)) - 0.5;
  const hi = Math.ceil(Math.max(...all)) + 0.5;
  const x = (i: number) => pad.l + (i / Math.max(1, d - 1)) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b);
  const path = (B: number[]) =>
    logs(B)
      .map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`)
      .join('');
  const ticks: number[] = [];
  for (let k = Math.ceil(lo); k <= Math.floor(hi); k += 2) ticks.push(k);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Gram-Schmidt lengths of the basis, before and during LLL">
      {ticks.map((k) => (
        <g key={k}>
          <line x1={pad.l} y1={y(k)} x2={W - pad.r} y2={y(k)} stroke="#232A45" strokeWidth={1} />
          <text x={pad.l - 6} y={y(k)} textAnchor="end" dominantBaseline="middle" className="fill-text-3 font-mono text-[10px]">
            {fmt(2 ** k)}
          </text>
        </g>
      ))}
      <line x1={pad.l} y1={y(Math.log2(target))} x2={W - pad.r} y2={y(Math.log2(target))} stroke="#5EE7F2" strokeWidth={1.2} strokeDasharray="5 4" />
      <path d={path(before)} fill="none" stroke="#7C84A8" strokeWidth={1.2} strokeDasharray="3 3" />
      {live && <path d={path(live)} fill="none" stroke="#FF6B6B" strokeWidth={2} />}
      <text x={pad.l} y={H - 6} className="fill-text-3 font-mono text-[10px]">
        row 1
      </text>
      <text x={W - pad.r} y={H - 6} textAnchor="end" className="fill-text-3 font-mono text-[10px]">
        row {d}
      </text>
    </svg>
  );
}

function LllView({ before, run, target, seconds }: { before: number[]; run: Run | null; target: number; seconds: number }) {
  const live = run?.status === 'running' ? run.profile : run?.status === 'done' ? run.result.profileAfter : null;
  return (
    <div className="flex w-full flex-col gap-3">
      <div className="flex flex-wrap gap-x-5 gap-y-1 font-mono text-[11px] text-text-3">
        <span>|b*_i| on a log scale</span>
        <span className="text-text-2">- - before LLL</span>
        <span className="text-break">&mdash; {run?.status === 'done' ? 'after LLL' : 'during LLL'}</span>
        <span className="text-quantum-2">- - the needle |(e, 1)| = {target.toFixed(2)}</span>
      </div>
      <Profile before={before} live={live} target={target} />
      <p className="font-mono text-xs text-text-2">
        {run?.status === 'running' && (
          <span className="motion-safe:animate-pulse">
            LLL running in a background thread: {fmt(run.swaps)} swaps, {seconds.toFixed(1)} s
          </span>
        )}
        {run?.status === 'done' && (
          <>
            Done: {fmt(run.result.swaps)} swaps, {fmt(run.result.reductions)} row reductions, {seconds.toFixed(2)} s. The shortest row is now{' '}
            {Math.sqrt(run.result.profileAfter[0]!).toFixed(2)} long.
          </>
        )}
        {run?.status === 'stopped' && <>Stopped. Run it again from the controls.</>}
        {run?.status === 'error' && <span className="text-break">Error: {run.message}</span>}
      </p>
    </div>
  );
}

function ResultView({ inst, run, target, seconds }: { inst: LweInstance; run: Run | null; target: number; seconds: number }) {
  if (!run || run.status !== 'done') {
    return (
      <p className="font-mono text-xs text-text-2">
        {run?.status === 'running' ? (
          <span className="motion-safe:animate-pulse">
            LLL is still running: {fmt(run.swaps)} swaps, {seconds.toFixed(1)} s&hellip;
          </span>
        ) : (
          'No finished run for this instance yet. Run LLL from the controls.'
        )}
      </p>
    );
  }
  const r = run.result;
  if (!r.success || !r.secret) {
    return (
      <div className="flex max-w-xl flex-col gap-3">
        <p className="font-display text-5xl tracking-tight text-break">Attack failed</p>
        <p className="font-mono text-xs leading-relaxed text-text-2">
          No reduced row looks like noise. LLL&apos;s shortest row is {Math.sqrt(r.profileAfter[0]!).toFixed(2)} long, but the needle
          (e, 1) is only {target.toFixed(2)}: in dimension {r.dimension}, LLL no longer gets close enough to see it.
        </p>
        <p className="font-mono text-xs text-text-3">
          {fmt(r.swaps)} swaps in {seconds.toFixed(2)} s, and the secret stays hidden.
        </p>
      </div>
    );
  }
  const matches = r.secret.filter((v, i) => v === inst.secret[i]).length;
  return (
    <div className="flex max-w-2xl flex-col gap-3">
      <p className="font-display text-5xl tracking-tight text-pass">Secret recovered</p>
      <p className="font-mono text-xs leading-relaxed text-text-2">
        Row {r.row + 1} of the reduced basis is (e, &plusmn;1). Then s = A1<sup>&minus;1</sup>(b1 &minus; e1) mod q, checked against all{' '}
        {inst.m} equations: every residual lies within &plusmn;{inst.eta}.
      </p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 font-mono text-[11px]">
        <dt className="text-text-3">recovered s</dt>
        <dd className="truncate text-text">({r.secret.slice(0, 8).join(', ')}, &hellip;)</dd>
        <dt className="text-text-3">hidden s</dt>
        <dd className="truncate text-text-2">({inst.secret.slice(0, 8).join(', ')}, &hellip;)</dd>
      </dl>
      <p className={`font-mono text-xs ${matches === inst.n ? 'text-pass' : 'text-break'}`}>
        {matches === inst.n ? <>&#10003;</> : <>&#10007;</>} {matches} of {inst.n} values match the hidden secret. {fmt(r.swaps)} swaps,{' '}
        {seconds.toFixed(2)} s.
      </p>
    </div>
  );
}

/** Success rate against n, filled in trial by trial, beside ML-KEM-768's real sizes with their sources. */
function CliffView({ sweep, seconds }: { sweep: Sweep; seconds: number }) {
  const trialsOf = (n: number) => sweep.results[n] ?? [];
  const winsOf = (n: number) => trialsOf(n).filter((t) => t.recovered).length;
  const complete = SWEEP_NS.filter((n) => trialsOf(n).length === TRIALS);
  const always = complete.filter((n) => winsOf(n) === TRIALS);
  const never = complete.filter((n) => winsOf(n) === 0);
  const lastAlways = always.length > 0 ? Math.max(...always) : null;
  const firstNever = never.length > 0 ? Math.min(...never) : null;
  const pending = SWEEP_NS.find((n) => trialsOf(n).length < TRIALS);
  const link = 'underline decoration-text-3/50 underline-offset-2 hover:text-text';
  return (
    <div className="flex w-full flex-wrap items-start gap-x-8 gap-y-6">
      <div className="flex min-w-0 flex-[3] basis-96 flex-col gap-3">
        <div className="flex items-end gap-1.5">
          {SWEEP_NS.map((n) => {
            const trials = trialsOf(n);
            const wins = winsOf(n);
            const rate = trials.length > 0 ? wins / trials.length : 0;
            const times = trials.map((t) => t.ms).sort((x, y) => x - y);
            const median = times.length > 0 ? times[Math.floor(times.length / 2)]! : null;
            return (
              <div key={n} className="flex min-w-0 flex-1 flex-col items-center gap-1 font-mono text-[10px]">
                <span className={trials.length === 0 ? 'text-transparent' : wins === trials.length ? 'text-pass' : wins === 0 ? 'text-break' : 'text-lattice'}>
                  {wins}/{trials.length}
                </span>
                <div className="relative h-32 w-full border border-line bg-ink/60">
                  {trials.length > 0 && (
                    <>
                      <div className="absolute inset-x-0 top-0 bg-break/25" style={{ height: `${(1 - rate) * 100}%` }} />
                      <div className="absolute inset-x-0 bottom-0 bg-pass/70" style={{ height: `${rate * 100}%` }} />
                    </>
                  )}
                </div>
                <div className="flex gap-0.5" aria-label={`${wins} of ${trials.length} recovered`}>
                  {Array.from({ length: TRIALS }, (_, t) => (
                    <span
                      key={t}
                      className={`size-1.5 ${
                        t < trials.length
                          ? trials[t]!.recovered
                            ? 'bg-pass'
                            : 'bg-break'
                          : sweep.status === 'running' && n === pending && t === trials.length
                            ? 'bg-text-2 motion-safe:animate-pulse'
                            : 'bg-line'
                      }`}
                    />
                  ))}
                </div>
                <span className="text-text">n {n}</span>
                <span className="text-text-3">d {2 * n + 1}</span>
                <span className="text-text-3">{median === null ? <>&nbsp;</> : median < 1000 ? `${Math.round(median)} ms` : `${(median / 1000).toFixed(1)} s`}</span>
              </div>
            );
          })}
        </div>
        <p className="font-mono text-xs leading-relaxed text-text-2">
          {sweep.status === 'running' && pending !== undefined && (
            <span className="motion-safe:animate-pulse">
              Attacking n = {pending}, instance {trialsOf(pending).length + 1} of {TRIALS} &middot; {seconds.toFixed(1)} s
            </span>
          )}
          {sweep.status === 'done' && (
            <>
              {lastAlways !== null && (
                <>
                  Recovered every time up to n = {lastAlways} (lattice dimension {2 * lastAlways + 1}).{' '}
                </>
              )}
              {firstNever !== null && (
                <>
                  Never from n = {firstNever} (dimension {2 * firstNever + 1}).{' '}
                </>
              )}
              Seeded instances: run it again and the cliff lands in the same place.
            </>
          )}
          {sweep.status === 'stopped' && 'Stopped. Run it again from the controls.'}
          {sweep.status === 'error' && <span className="text-break">Error: {sweep.message}</span>}
        </p>
      </div>
      <aside className="flex min-w-0 flex-[2] basis-72 flex-col gap-2 border-l border-line pl-6 font-mono text-[11px] leading-relaxed">
        <p className="hud-label text-text-3">ML-KEM-768, for scale</p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
          <dt className="text-text-3">secret</dt>
          <dd className="text-text">3 &times; 256 = 768 numbers mod 3329</dd>
          <dt className="text-text-3">noise</dt>
          <dd className="text-text">CBD(2), in both s and e</dd>
          <dt className="text-text-3">attack</dt>
          <dd className="text-text">BKZ with block size 625</dd>
          <dt className="text-text-3">cost</dt>
          <dd className="text-text">
            2<sup>182</sup> classical, 2<sup>165</sup> quantum
          </dd>
          <dt className="text-text-3">category</dt>
          <dd className="text-text">NIST security category 3</dd>
        </dl>
        <p className="text-text-2">
          LLL is BKZ at its weakest, block size 2.
          {firstNever !== null && (
            <>
              {' '}
              Here it fails from n = {firstNever}; ML-KEM-768&apos;s secret is {(768 / firstNever).toFixed(1)}&times; longer and calls for
              block size 625.
            </>
          )}
        </p>
        <p className="text-text-3">
          Block size and costs: the primal-attack estimates (core-SVP) for Kyber768, which has ML-KEM-768&apos;s lattice parameters, in the{' '}
          <a href={KYBER_SPEC} target="_blank" rel="noreferrer" className={link}>
            CRYSTALS-Kyber round-3 specification
          </a>
          , Table 4. Secret, noise and category:{' '}
          <a href={FIPS_203} target="_blank" rel="noreferrer" className={link}>
            FIPS 203
          </a>
          , Table 2 and section 3.2.
        </p>
      </aside>
    </div>
  );
}

function Readout(props: { inst: LweInstance; seed: number; target: number; gh: number; run: Run | null; seconds: number }) {
  const { inst, seed, target, gh, run, seconds } = props;
  return (
    <div className="flex flex-col gap-4 text-sm">
      <section>
        <p className="hud-label text-text-3">Instance &middot; seed {seed}</p>
        <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-xs">
          <dt className="text-text-3">secrets n</dt>
          <dd className="text-text">{inst.n}</dd>
          <dt className="text-text-3">equations m</dt>
          <dd className="text-text">{inst.m}</dd>
          <dt className="text-text-3">modulus q</dt>
          <dd className="text-text">{inst.q}</dd>
          <dt className="text-text-3">noise</dt>
          <dd className="text-text">
            CBD({inst.eta}), &plusmn;{inst.eta}
          </dd>
          <dt className="text-text-3">lattice dim</dt>
          <dd className="text-text">{inst.m + 1}</dd>
        </dl>
      </section>

      <section>
        <p className="hud-label text-text-3">Needle and haystack</p>
        <p className="mt-2 font-display text-4xl leading-none tracking-tight text-text">{(gh / target).toFixed(1)}&times;</p>
        <p className="mt-1 font-mono text-xs text-text-2">shorter than a typical shortest vector</p>
        <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-xs">
          <dt className="text-text-3">|(e, 1)|</dt>
          <dd className="text-quantum-2">{target.toFixed(2)}</dd>
          <dt className="text-text-3">heuristic</dt>
          <dd className="text-text">{gh.toFixed(1)}</dd>
        </dl>
      </section>

      <section>
        <p className="hud-label text-text-3">LLL</p>
        <p className="mt-2 font-mono text-xs text-text">
          {!run && 'not run for this instance'}
          {run?.status === 'running' && (
            <>
              running: {fmt(run.swaps)} swaps, {seconds.toFixed(1)} s
            </>
          )}
          {run?.status === 'done' && (
            <span className={run.result.success ? 'text-pass' : 'text-break'}>
              {run.result.success ? <>&#10003; secret recovered</> : <>&#10007; attack failed</>} in {seconds.toFixed(2)} s
            </span>
          )}
          {run?.status === 'stopped' && 'stopped'}
          {run?.status === 'idle' && 'not run for this instance'}
          {run?.status === 'error' && <span className="text-break">error</span>}
        </p>
        <p className="mt-1 text-[11px] leading-relaxed text-text-3">Try n = 64, then 88.</p>
      </section>

      <p className="border-t border-line pt-3 text-[11px] leading-relaxed text-text-3">
        Toy LWE: ML-KEM&apos;s modulus and noise, but n stays below 100 and there is no module structure. The attack stops working far
        below ML-KEM-768&apos;s size.
      </p>
    </div>
  );
}