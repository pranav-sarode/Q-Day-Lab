import { type CSSProperties, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Check, Copy, Eraser } from 'lucide-react';
import {
  type Gate,
  MAX_QUBITS,
  ONE_QUBIT_GATES,
  type OneQubitGate,
  type TwoQubitGate,
  blochVector,
  gateQubits,
  isTwoQubit,
  ket,
  qiskitCode,
  sampleCounts,
  seededRandom,
  simulate,
  stateProbabilities,
} from '@qday/quantum';
import { Corners } from '../components/Instrument';
import { type QiskitScript, QiskitSource } from '../learn/QiskitSource';
import { Term } from '../learn/Term';

const COLS = 8;
const CHECK_SCRIPT: QiskitScript = {
  path: 'quantum/playground_qiskit.py',
  note: "Asks Qiskit for the statevector and every qubit's Bloch vector of the five examples and 300 random circuits; a test runs the same circuits through this page's engine. Needs qiskit.",
  load: () => import('../../../../quantum/playground_qiskit.py?raw'),
};
const SHOTS = 1000;
type Placed = Gate & { col: number };
type Tool = OneQubitGate | TwoQubitGate | 'erase';

const GATES: Record<Tool, { label: string; name: string; what: string }> = {
  h: { label: 'H', name: 'Hadamard', what: 'turns 0 into an equal mix of 0 and 1, and the mix back into 0' },
  x: { label: 'X', name: 'X, the quantum NOT', what: 'swaps 0 and 1' },
  y: { label: 'Y', name: 'Y', what: 'swaps 0 and 1 and gives the result a phase of \u00b1i' },
  z: { label: 'Z', name: 'Z', what: 'flips the sign of the 1 part; the odds stay the same' },
  s: { label: 'S', name: 'S', what: 'turns the phase of the 1 part by a quarter turn' },
  sdg: { label: 'S\u2020', name: 'S dagger', what: 'undoes S: a quarter turn the other way' },
  t: { label: 'T', name: 'T', what: 'turns the phase of the 1 part by an eighth of a turn' },
  tdg: { label: 'T\u2020', name: 'T dagger', what: 'undoes T' },
  cx: { label: 'CX', name: 'controlled NOT', what: 'flips the second qubit when the first one is 1' },
  cz: { label: 'CZ', name: 'controlled Z', what: 'flips the sign when both qubits are 1' },
  swap: { label: 'SWAP', name: 'SWAP', what: 'swaps the two qubits' },
  erase: { label: 'Erase', name: 'eraser', what: 'removes a gate' },
};
const TOOLS: Tool[] = [...ONE_QUBIT_GATES, 'cx', 'cz', 'swap', 'erase'];
const isOne = (tool: Tool): tool is OneQubitGate => (ONE_QUBIT_GATES as readonly string[]).includes(tool);

const one = (name: OneQubitGate, target: number, col: number): Placed => ({ name, target, col });
const two = (name: TwoQubitGate, control: number, target: number, col: number): Placed => ({ name, control, target, col });

type PresetId = 'superposition' | 'bell' | 'ghz' | 'interference' | 'grover';
const PRESETS: Record<PresetId, { label: string; n: number; gates: Placed[]; note: string }> = {
  superposition: {
    label: 'Superposition',
    n: 1,
    gates: [one('h', 0, 0)],
    note: 'One H: the qubit is now 0 and 1 at once, each with a chance of 1/2. Its Bloch arrow lies flat, pointing along x.',
  },
  bell: {
    label: 'Bell pair',
    n: 2,
    gates: [one('h', 0, 0), two('cx', 0, 1, 1)],
    note: 'H, then CX. Measure both qubits: 00 or 11, never 01 or 10. Neither qubit has a direction of its own any more: both Bloch arrows shrink to nothing. That is entanglement.',
  },
  ghz: {
    label: 'GHZ, 3 qubits',
    n: 3,
    gates: [one('h', 0, 0), two('cx', 0, 1, 1), two('cx', 1, 2, 2)],
    note: 'Three qubits that come out all 0 or all 1, never a mix.',
  },
  interference: {
    label: 'Interference',
    n: 1,
    gates: [one('h', 0, 0), one('z', 0, 1), one('h', 0, 2)],
    note: 'H, Z, H gives 1 every time: the two paths to 0 cancel out. Drag the slider back to step 1 and 2 to watch it happen.',
  },
  grover: {
    label: 'Grover, 2 qubits',
    n: 2,
    gates: [
      one('h', 0, 0), one('h', 1, 0),
      two('cz', 0, 1, 1),
      one('h', 0, 2), one('h', 1, 2), one('x', 0, 3), one('x', 1, 3),
      two('cz', 0, 1, 4),
      one('x', 0, 5), one('x', 1, 5), one('h', 0, 6), one('h', 1, 6),
    ],
    note: "One step of Grover's search over 4 keys. CZ is the oracle: it marks 11. Steps 3 to 7 reflect about the average, and 11 comes out with certainty.",
  },
};

const clean = (v: number) => (Math.abs(v) < 5e-13 ? 0 : v);
function num(v: number) {
  const s = (Math.round(v * 1000) / 1000).toFixed(3).replace(/\.?0+$/, '');
  return s === '-0' ? '0' : s.replace('-', '\u2212');
}
function amplitudeText(re: number, im: number) {
  const r = clean(re);
  const i = clean(im);
  if (r === 0 && i === 0) return '0';
  if (i === 0) return num(r);
  if (r === 0) return `${num(i)}i`;
  return `${num(r)} ${i < 0 ? '\u2212' : '+'} ${num(Math.abs(i))}i`;
}
const percent = (p: number) => (p < 5e-13 ? '0%' : `${(Math.round(p * 1000) / 10).toFixed(1).replace(/\.0$/, '')}%`);

/** A small clock hand for an amplitude's phase: pointing right is +, left is minus, up is +i. */
function PhaseDial({ re, im }: { re: number; im: number }) {
  if (Math.hypot(re, im) < 1e-9) return <span className="inline-block size-4" aria-hidden="true" />;
  const angle = Math.atan2(im, re);
  return (
    <svg viewBox="0 0 20 20" className="size-4 shrink-0" aria-hidden="true">
      <circle cx={10} cy={10} r={8} fill="none" stroke="var(--color-text-3)" strokeWidth={1.2} />
      <line x1={10} y1={10} x2={10 + 7 * Math.cos(angle)} y2={10 - 7 * Math.sin(angle)} stroke="var(--color-quantum)" strokeWidth={2} strokeLinecap="round" />
    </svg>
  );
}

/** One qubit's Bloch vector on a sphere: up is 0, down is 1. An arrow shorter than the radius means entangled. */
function Bloch({ q, v }: { q: number; v: [number, number, number] }) {
  const [x, y, z] = v.map(clean) as [number, number, number];
  const length = Math.hypot(x, y, z);
  const R = 44;
  const cx = 60;
  const cy = 56;
  // x comes out of the page (down and left), y points right, z points up.
  const P = (bx: number, by: number, bz: number) => [cx + R * (0.94 * by - 0.34 * bx), cy + R * (-0.94 * bz + 0.26 * bx)] as const;
  const equator = (front: boolean) => {
    const pts: string[] = [];
    for (let k = 0; k <= 48; k++) {
      const t = (Math.PI * 2 * k) / 48;
      if (Math.cos(t) >= 0 === front) {
        const [sx, sy] = P(Math.cos(t), Math.sin(t), 0);
        pts.push(`${sx.toFixed(1)},${sy.toFixed(1)}`);
      }
    }
    return pts.join(' ');
  };
  const [tx, ty] = P(x, y, z);
  const pure = length > 0.999;
  const color = pure ? 'var(--color-quantum-2)' : 'var(--color-lattice)';
  const words = `Qubit ${q}: Bloch vector x ${num(x)}, y ${num(y)}, z ${num(z)}${
    pure ? '' : length < 1e-6 ? ', no direction at all: fully entangled with the other qubits' : `, length ${num(length)}: entangled with the other qubits`
  }`;
  return (
    <figure className="flex flex-col items-center">
      <svg viewBox="0 0 120 116" className="w-28" role="img" aria-label={words}>
        <circle cx={cx} cy={cy} r={R} fill="none" stroke="var(--color-line)" strokeWidth={1.2} />
        <polyline points={equator(false)} fill="none" stroke="var(--color-line)" strokeWidth={1} strokeDasharray="3 3" />
        <polyline points={equator(true)} fill="none" stroke="var(--color-text-3)" strokeWidth={1} />
        <line x1={cx} y1={cy - R} x2={cx} y2={cy + R} stroke="var(--color-line)" strokeWidth={1} />
        <text x={cx} y={cy - R - 3} textAnchor="middle" fill="var(--color-text-3)" fontFamily="var(--font-mono)" fontSize={9}>
          |0&#x27E9;
        </text>
        <text x={cx} y={cy + R + 10} textAnchor="middle" fill="var(--color-text-3)" fontFamily="var(--font-mono)" fontSize={9}>
          |1&#x27E9;
        </text>
        <text x={P(1.25, 0, 0)[0]} y={P(1.25, 0, 0)[1] + 3} textAnchor="middle" fill="var(--color-text-3)" fontFamily="var(--font-mono)" fontSize={9}>
          x
        </text>
        <text x={P(0, 1.18, 0)[0]} y={P(0, 1.18, 0)[1] + 3} textAnchor="middle" fill="var(--color-text-3)" fontFamily="var(--font-mono)" fontSize={9}>
          y
        </text>
        {length < 1e-6 ? (
          <circle cx={cx} cy={cy} r={3.5} fill="none" stroke={color} strokeWidth={1.5} />
        ) : (
          <>
            <line x1={cx} y1={cy} x2={tx} y2={ty} stroke={color} strokeWidth={2.5} strokeLinecap="round" />
            <circle cx={tx} cy={ty} r={3.5} fill={color} />
          </>
        )}
      </svg>
      <figcaption className="text-center font-mono text-[11px] leading-snug text-text-3">
        <span className="text-text-2">q{q}</span> {pure ? '' : length < 1e-6 ? '\u00b7 entangled' : `\u00b7 length ${num(length)}`}
        <br />
        x {num(x)} &middot; y {num(y)} &middot; z {num(z)}
      </figcaption>
    </figure>
  );
}

function GateMark({ gate, q }: { gate: Placed; q: number }) {
  if (!isTwoQubit(gate)) {
    return (
      <span className="flex size-[calc(var(--cell)_-_8px)] items-center justify-center border border-quantum-2/70 bg-surface font-mono text-[length:calc(var(--cell)_*_0.34)] text-text">
        {GATES[gate.name].label}
      </span>
    );
  }
  if (gate.name === 'swap') return <span className="font-mono text-xl leading-none text-text">&times;</span>;
  if (gate.name === 'cx' && q === gate.target) {
    return (
      <span className="relative flex size-6 items-center justify-center rounded-full border-2 border-text bg-ink" aria-hidden="true">
        <span className="absolute h-0.5 w-4 bg-text" />
        <span className="absolute h-4 w-0.5 bg-text" />
      </span>
    );
  }
  return <span className="size-3 rounded-full bg-text" />;
}

function describe(gate: Placed | undefined, q: number) {
  if (!gate) return 'empty';
  if (!isTwoQubit(gate)) return GATES[gate.name].label.replace('\u2020', ' dagger');
  if (gate.name === 'cx') return q === gate.control ? `control of CX, target q${gate.target}` : `target of CX, control q${gate.control}`;
  const other = q === gate.control ? gate.target : gate.control;
  return `${gate.name === 'cz' ? 'CZ' : 'SWAP'} with q${other}`;
}

export default function PlaygroundPage() {
  const [params] = useSearchParams();
  const asked = params.get('preset') as PresetId | null;
  const start = asked && asked in PRESETS ? asked : 'bell';
  const [n, setN] = useState(PRESETS[start].n);
  const [placed, setPlaced] = useState<Placed[]>(PRESETS[start].gates);
  const [preset, setPreset] = useState<PresetId | null>(start);
  const [tool, setTool] = useState<Tool>('h');
  const [pending, setPending] = useState<{ col: number; q: number } | null>(null);
  const [upTo, setUpTo] = useState(COLS);
  const [shots, setShots] = useState<{ counts: number[]; run: number; upTo: number } | null>(null);
  const [runs, setRuns] = useState(0);
  const [status, setStatus] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && pending) {
        setPending(null);
        setStatus('Cancelled.');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pending]);

  const ordered = useMemo(() => [...placed].sort((a, b) => a.col - b.col), [placed]);
  const state = useMemo(() => simulate(n, ordered.filter((g) => g.col < upTo)), [n, ordered, upTo]);
  const probabilities = useMemo(() => stateProbabilities(state), [state]);
  const blochs = useMemo(() => Array.from({ length: n }, (_, q) => blochVector(state, q)), [state, n]);
  const code = useMemo(() => qiskitCode(n, ordered, SHOTS), [n, ordered]);
  const lastCol = placed.reduce((m, g) => Math.max(m, g.col), -1);

  const changed = (next: Placed[], message: string) => {
    setPlaced(next);
    setPreset(null);
    setShots(null);
    setStatus(message);
  };
  const occupant = (q: number, col: number) => placed.find((g) => g.col === col && gateQubits(g).includes(q));
  const without = (list: Placed[], q: number, col: number) => list.filter((g) => !(g.col === col && gateQubits(g).includes(q)));

  function loadPreset(id: PresetId) {
    setN(PRESETS[id].n);
    setPlaced(PRESETS[id].gates);
    setPreset(id);
    setPending(null);
    setShots(null);
    setUpTo(COLS);
    setStatus(`Loaded ${PRESETS[id].label}.`);
  }

  function changeQubits(next: number) {
    setN(next);
    setPending(null);
    const kept = placed.filter((g) => gateQubits(g).every((q) => q < next));
    changed(kept, `${next} qubit${next > 1 ? 's' : ''}.${kept.length < placed.length ? ' Gates on removed qubits are gone.' : ''}`);
  }

  function clickCell(q: number, col: number) {
    const here = occupant(q, col);
    if (tool === 'erase') {
      setPending(null);
      if (here) changed(without(placed, q, col), `Removed ${describe(here, q).split(',')[0]} from step ${col + 1}.`);
      return;
    }
    if (isOne(tool)) {
      setPending(null);
      changed([...without(placed, q, col), one(tool, q, col)], `${GATES[tool].label.replace('\u2020', ' dagger')} on q${q}, step ${col + 1}.`);
      return;
    }
    if (n < 2) {
      setStatus('Two-qubit gates need two qubits: add a qubit first.');
      return;
    }
    if (!pending || pending.col !== col) {
      setPending({ col, q });
      setStatus(`${GATES[tool].label} in step ${col + 1}: now pick the second qubit${tool === 'cx' ? ', the target' : ''}.`);
      return;
    }
    if (pending.q === q) {
      setPending(null);
      setStatus('Cancelled.');
      return;
    }
    const first = pending.q;
    setPending(null);
    changed([...without(without(placed, first, col), q, col), two(tool, first, q, col)], `${GATES[tool].label} on q${first} and q${q}, step ${col + 1}.`);
  }

  function measure() {
    const run = runs + 1;
    setRuns(run);
    setShots({ counts: sampleCounts(probabilities, SHOTS, seededRandom(run * 7919)), run, upTo });
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setStatus('Copying was blocked by the browser: select the code and copy it by hand.');
    }
  }

  const tip = GATES[tool];
  const gridStyle = { '--label': '2rem' } as CSSProperties;
  const at = (col: number) => `calc(var(--label) + var(--cell) * ${col})`;

  return (
    <main data-qubits-quiet className="relative mx-auto w-full max-w-6xl flex-1 px-6 pb-28 pt-14">
      <p className="hud-label text-quantum-2">Qubit playground</p>
      <h1 className="mt-4 font-display text-5xl leading-[1.02] tracking-tight sm:text-6xl">Build a circuit. Watch the state.</h1>
      <p className="mt-5 max-w-3xl text-lg leading-relaxed text-text-2">
        Up to four <Term id="qubit">qubits</Term> and eleven <Term id="gate">gates</Term>. After every step the page computes the exact{' '}
        <Term id="statevector">statevector</Term> in your browser: every <Term id="amplitude">amplitude</Term>, phase included. The engine gives{' '}
        <Term id="qiskit">Qiskit</Term>&apos;s answers to within 10<sup>&minus;12</sup>, checked by a test on 305 circuits.
      </p>

      <div className="mt-8 flex flex-wrap items-center gap-2" role="group" aria-label="Example circuits">
        <span className="hud-label mr-1 text-text-3">Try</span>
        {(Object.keys(PRESETS) as PresetId[]).map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={preset === id}
            onClick={() => loadPreset(id)}
            className="border border-line px-3 py-1.5 font-mono text-xs text-text-2 transition-colors hover:border-text-3 hover:text-text aria-pressed:border-quantum-2/70 aria-pressed:bg-quantum-2/10 aria-pressed:text-quantum-2"
          >
            {PRESETS[id].label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            setPending(null);
            setUpTo(COLS);
            changed([], 'Cleared. Every qubit starts at 0.');
          }}
          className="border border-line px-3 py-1.5 font-mono text-xs text-text-3 transition-colors hover:border-text-3 hover:text-text"
        >
          Clear
        </button>
      </div>
      <p className="mt-3 min-h-12 max-w-3xl text-sm leading-relaxed text-text-2">{preset ? PRESETS[preset].note : 'Your own circuit.'}</p>

      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section aria-labelledby="pg-build" className="relative min-w-0 border border-line bg-surface/70 p-5">
          <Corners />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="pg-build" className="hud-label text-text-2">
              The circuit
            </h2>
            <div className="flex items-center gap-1.5" role="group" aria-label="Number of qubits">
              <span className="mr-1 font-mono text-xs text-text-3">qubits</span>
              {Array.from({ length: MAX_QUBITS }, (_, i) => i + 1).map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={n === k}
                  aria-label={`${k} qubit${k > 1 ? 's' : ''}`}
                  onClick={() => changeQubits(k)}
                  className="size-8 border border-line font-mono text-xs text-text-2 hover:text-text aria-pressed:border-quantum-2/70 aria-pressed:bg-quantum-2/10 aria-pressed:text-quantum-2"
                >
                  {k}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="Gate to place">
            {TOOLS.map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={tool === t}
                aria-label={`${GATES[t].label.replace('\u2020', ' dagger')}, ${GATES[t].name}: ${GATES[t].what}`}
                title={`${GATES[t].name}: ${GATES[t].what}`}
                onClick={() => {
                  setTool(t);
                  setPending(null);
                }}
                className={`flex h-9 min-w-9 items-center justify-center gap-1 border px-2 font-mono text-sm transition-colors aria-pressed:border-quantum-2 aria-pressed:bg-quantum-2/15 aria-pressed:text-quantum-2 ${
                  t === 'erase' ? 'border-line text-text-3 hover:text-text' : 'border-line text-text hover:border-text-3'
                }`}
              >
                {t === 'erase' ? <Eraser className="size-4" aria-hidden="true" /> : GATES[t].label}
              </button>
            ))}
          </div>
          <p className="mt-3 min-h-10 text-xs leading-relaxed text-text-3">
            <span className="text-text-2">{tip.label}</span> &middot; {tip.name}: {tip.what}.{' '}
            {tool === 'erase'
              ? 'Click a gate to remove it.'
              : isOne(tool)
                ? 'Click a spot on the circuit to place it.'
                : tool === 'cx'
                  ? 'Click the control qubit, then the target, in the same step.'
                  : 'Click one qubit, then the other, in the same step.'}
          </p>

          <div className="mt-4 overflow-x-auto pb-2">
            <div
              className="relative [--cell:28px] min-[400px]:[--cell:34px] sm:[--cell:44px]"
              style={{ ...gridStyle, width: `calc(var(--label) + var(--cell) * ${COLS})`, height: `calc(var(--cell) * ${n + 1})` }}
            >
              {Array.from({ length: COLS }, (_, col) => (
                <button
                  key={`h${col}`}
                  type="button"
                  onClick={() => setUpTo(col + 1)}
                  aria-label={`Show the state after step ${col + 1}`}
                  className={`absolute top-0 flex items-center justify-center font-mono text-[10px] transition-colors hover:text-text ${col < upTo ? 'text-text-2' : 'text-text-3'}`}
                  style={{ left: at(col), width: 'var(--cell)', height: 'var(--cell)' }}
                >
                  {col + 1}
                </button>
              ))}
              {Array.from({ length: n }, (_, q) => (
                <div key={`w${q}`} aria-hidden="true">
                  <span
                    className="absolute left-0 flex items-center font-mono text-xs text-text-2"
                    style={{ top: `calc(var(--cell) * ${q + 1})`, height: 'var(--cell)' }}
                  >
                    q{q}
                  </span>
                  <span className="absolute h-px bg-text-3/60" style={{ left: 'var(--label)', right: 0, top: `calc(var(--cell) * ${q + 1.5})` }} />
                </div>
              ))}
              {placed.flatMap((g) => (isTwoQubit(g) ? [g] : [])).map((g) => {
                const top = Math.min(g.control, g.target);
                const span = Math.abs(g.control - g.target);
                return (
                  <span
                    key={`v${g.col}-${g.control}-${g.target}`}
                    aria-hidden="true"
                    className={`absolute w-0.5 bg-text ${g.col < upTo ? '' : 'opacity-35'}`}
                    style={{ left: `calc(${at(g.col)} + var(--cell) / 2 - 1px)`, top: `calc(var(--cell) * ${top + 1.5})`, height: `calc(var(--cell) * ${span})` }}
                  />
                );
              })}
              {Array.from({ length: n }, (_, q) =>
                Array.from({ length: COLS }, (_, col) => {
                  const here = occupant(q, col);
                  const waiting = pending && pending.col === col && pending.q === q;
                  return (
                    <button
                      key={`c${q}-${col}`}
                      type="button"
                      onClick={() => clickCell(q, col)}
                      aria-label={`q${q}, step ${col + 1}: ${describe(here, q)}${waiting ? ', picked first' : ''}`}
                      className={`absolute flex items-center justify-center transition-opacity hover:bg-elevated/70 focus-visible:z-10 ${
                        waiting ? 'outline-2 outline-dashed outline-quantum-2' : ''
                      } ${col < upTo ? '' : 'opacity-35'}`}
                      style={{ left: at(col), top: `calc(var(--cell) * ${q + 1})`, width: 'var(--cell)', height: 'var(--cell)' }}
                    >
                      {here && <GateMark gate={here} q={q} />}
                    </button>
                  );
                }),
              )}
            </div>
          </div>

          <label className="mt-3 block">
            <span className="flex flex-wrap items-baseline justify-between gap-x-3 font-mono text-xs text-text-3">
              <span className="whitespace-nowrap">
                showing the state after <span className="text-text">{upTo === 0 ? 'no gates (the start)' : `step ${upTo}`}</span>
              </span>
              <span className="whitespace-nowrap">{lastCol < 0 ? 'no gates yet' : `${lastCol + 1} step${lastCol > 0 ? 's' : ''} used`}</span>
            </span>
            <input
              type="range"
              min={0}
              max={COLS}
              step={1}
              value={upTo}
              onChange={(e) => setUpTo(Number(e.target.value))}
              aria-valuetext={upTo === 0 ? 'the start, before any gate' : `after step ${upTo} of ${COLS}`}
              className="mt-2 w-full accent-[var(--color-quantum-2)]"
            />
          </label>
          <p className="mt-2 min-h-5 font-mono text-[11px] text-quantum-2" role="status" aria-live="polite">
            {status}
          </p>

          <h3 className="hud-label mt-5 border-t border-line pt-5 text-text-2">Each qubit on its own</h3>
          <div className="mt-3 flex flex-wrap justify-around gap-2">
            {blochs.map((v, q) => (
              <Bloch key={q} q={q} v={v} />
            ))}
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-text-3">
            The Bloch sphere: up is 0, down is 1, the equator is an even mix. When qubits are{' '}
            <Term id="entanglement">entangled</Term>, a qubit has no full direction of its own and its arrow shrinks, in gold.
          </p>
        </section>

        <section aria-labelledby="pg-state" className="relative min-w-0 border border-line bg-surface/70 p-5">
          <Corners />
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 id="pg-state" className="hud-label text-text-2">
              The state {upTo === 0 ? 'at the start' : `after step ${upTo}`}
            </h2>
            <p className="font-mono text-[11px] text-text-3">read q{n - 1}&hellip;q0, as Qiskit does</p>
          </div>
          <table className="mt-4 w-full border-collapse font-mono text-xs">
            <caption className="sr-only">
              For each result of measuring every qubit: its chance, its amplitude{shots ? ', and how often it came up in the last run' : ''}.
            </caption>
            <thead className="text-left text-[10px] uppercase tracking-wider text-text-3">
              <tr>
                <th scope="col" className="pb-2 pr-3 font-normal">
                  result
                </th>
                <th scope="col" className="pb-2 font-normal">
                  chance
                </th>
                <th scope="col" className="pb-2 text-right font-normal">
                  amplitude
                </th>
              </tr>
            </thead>
            <tbody>
              {Array.from(probabilities, (p, i) => (
                <tr key={i} className="border-t border-line/60">
                  <th scope="row" className="py-1.5 pr-3 text-left font-normal text-text-2">
                    |{ket(i, n)}&#x27E9;
                  </th>
                  <td className="w-full py-1.5 pr-3">
                    <div className="flex items-center gap-2">
                      <div className="h-2.5 flex-1 bg-line/40">
                        <div className="h-full bg-quantum-2 transition-[width] duration-300" style={{ width: `${(p * 100).toFixed(2)}%` }} />
                      </div>
                      <span className={`w-12 text-right ${p > 5e-13 ? 'text-text' : 'text-text-3'}`}>{percent(p)}</span>
                    </div>
                    {shots && (
                      <div className="mt-1 flex items-center gap-2">
                        <div className="h-1.5 flex-1 bg-line/30">
                          <div className="h-full bg-lattice" style={{ width: `${((shots.counts[i] ?? 0) / SHOTS) * 100}%` }} />
                        </div>
                        <span className="w-12 text-right text-lattice">{shots.counts[i] ?? 0}</span>
                      </div>
                    )}
                  </td>
                  <td className="py-1.5 text-right">
                    <span className="inline-flex items-center justify-end gap-2 whitespace-nowrap text-text-2">
                      {amplitudeText(state.re[i]!, state.im[i]!)}
                      <PhaseDial re={state.re[i]!} im={state.im[i]!} />
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-[11px] leading-relaxed text-text-3">
            Chance = |amplitude|<sup>2</sup>. 0.707 is 1/&radic;2. The little dial is the phase: right is +, left is &minus;, up is +i. Phases never
            change the odds on their own, but they decide what cancels later: that is <Term id="interference">interference</Term>.
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-line pt-4">
            <button
              type="button"
              onClick={measure}
              className="hud-label border border-lattice/70 bg-lattice/10 px-3 py-2 text-lattice transition-colors hover:bg-lattice/20"
            >
              Measure {SHOTS.toLocaleString('en-US')} times
            </button>
            <p className="font-mono text-[11px] text-text-3" aria-live="polite">
              {shots
                ? `Run ${shots.run}: ${SHOTS.toLocaleString('en-US')} shots of the state ${shots.upTo === 0 ? 'at the start' : `after step ${shots.upTo}`}, in gold above.`
                : 'Each shot gives one result, at random, with the chances above.'}
            </p>
          </div>

        </section>
      </div>

      <section aria-labelledby="pg-qiskit" className="relative mt-8 border border-line bg-surface/70 p-5">
        <Corners />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="pg-qiskit" className="hud-label text-quantum-2">
            Qiskit inside &middot; this circuit as a Qiskit program
          </h2>
          <button
            type="button"
            onClick={copy}
            className="hud-label inline-flex items-center gap-2 border border-line px-3 py-1.5 text-text-2 transition-colors hover:border-text-3 hover:text-text"
          >
            {copied ? <Check className="size-3.5 text-pass" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
            {copied ? 'Copied' : 'Copy the code'}
          </button>
        </div>
        <pre className="mt-4 overflow-x-auto border border-line bg-ink p-4 font-mono text-xs leading-relaxed text-text-2" tabIndex={0} aria-label="Qiskit code for this circuit">
          <code>{code}</code>
        </pre>
        <p className="mt-3 max-w-4xl text-xs leading-relaxed text-text-3">
          Paste it into Python with Qiskit and Qiskit Aer installed: it builds the whole circuit, prints the exact chances, then measures it{' '}
          {SHOTS.toLocaleString('en-US')} times. How this page was checked: quantum/playground_qiskit.py asked Qiskit for the statevector and every
          qubit&apos;s Bloch vector of the five examples above and 300 random circuits on 1 to 4 qubits; packages/quantum/test/circuit-qiskit.test.ts
          runs the same circuits through this page&apos;s engine and finds the same numbers, phases included, to within 10<sup>&minus;12</sup>.
        </p>
        <QiskitSource files={[CHECK_SCRIPT]} title="the script that checks this page" />
      </section>
    </main>
  );
}