import { type ReactNode, Suspense, lazy, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { RotateCcw } from 'lucide-react';
import { lll } from '@qday/lattice';
import { type OneQubitGate, blochVector, seededRandom, simulate, stateProbabilities } from '@qday/quantum';
import { Corners } from '../components/Instrument';
import { Term } from '../learn/Term';
import type { Bloch, BlochHandle } from '../spatial/BlochView';
import type { LatticeHandle, Vec3 } from '../spatial/LatticeView';
import { ArButton, VrButton } from '../spatial/Reach';
import { RoomGallery } from '../learn/RoomObject';
import type { Stage } from '../spatial/stage';

const LatticeView = lazy(() => import('../spatial/LatticeView'));

/** A short preview clip of AR or VR, with what it shows and an honest note on how it was made. */
function Preview({ src, poster, title, text, note }: { src: string; poster: string; title: string; text: string; note: string }) {
  return (
    <figure className="relative flex flex-col overflow-hidden rounded-[0.875rem] border border-line bg-surface/70">
      <video
        src={src}
        poster={poster}
        controls
        playsInline
        muted
        loop
        preload="none"
        aria-label={`${title}: a 30-second preview`}
        className="aspect-video w-full bg-ink object-contain"
      />
      <figcaption className="flex flex-col gap-2 border-t border-line p-5">
        <span className="font-display text-2xl leading-tight tracking-tight">{title}</span>
        <span className="text-sm leading-relaxed text-text-2">{text}</span>
        <span className="font-mono text-[11px] leading-relaxed text-text-3">{note}</span>
      </figcaption>
    </figure>
  );
}
const BlochView = lazy(() => import('../spatial/BlochView'));

/* ---------- The lattice: a long skewed basis, and what LLL makes of it ---------- */

// A short basis times an integer matrix of determinant 1 gives a long, skewed basis of the very same lattice.
const SKEWED: Vec3[] = [
  [5, 1, 5],
  [7, 3, 7],
  [13, 3, 14],
];
const RUN = lll(SKEWED);
const REDUCED = RUN.basis as Vec3[];
const det3 = (b: Vec3[]) =>
  Math.abs(
    b[0]![0] * (b[1]![1] * b[2]![2] - b[1]![2] * b[2]![1]) -
      b[0]![1] * (b[1]![0] * b[2]![2] - b[1]![2] * b[2]![0]) +
      b[0]![2] * (b[1]![0] * b[2]![1] - b[1]![1] * b[2]![0]),
  );
/** The shortest nonzero vector, by trying every combination of the short basis with coefficients up to 4. */
function shortestVector(b: Vec3[]): { v: Vec3; n2: number } {
  let best: Vec3 = b[0]!;
  let n2 = Infinity;
  for (let i = -4; i <= 4; i++)
    for (let j = -4; j <= 4; j++)
      for (let k = -4; k <= 4; k++) {
        if (!i && !j && !k) continue;
        const v: Vec3 = [0, 1, 2].map((c) => i * b[0]![c]! + j * b[1]![c]! + k * b[2]![c]!) as Vec3;
        const m = v[0] * v[0] + v[1] * v[1] + v[2] * v[2];
        if (m < n2) [best, n2] = [v, m];
      }
  return { v: best, n2 };
}
const SHORT = shortestVector(REDUCED);
const fmtV = (v: Vec3) => `(${v.map((x) => (x < 0 ? `\u2212${-x}` : String(x))).join(', ')})`;
const len = (v: Vec3) => Math.hypot(...v);

/* ---------- The qubit: gates as turns of the sphere ---------- */

const TURNS: Record<OneQubitGate, { axis: Bloch; angle: number; label: string; what: string }> = {
  h: { axis: [Math.SQRT1_2, 0, Math.SQRT1_2], angle: Math.PI, label: 'H', what: 'half a turn about the line between x and z' },
  x: { axis: [1, 0, 0], angle: Math.PI, label: 'X', what: 'half a turn about x' },
  y: { axis: [0, 1, 0], angle: Math.PI, label: 'Y', what: 'half a turn about y' },
  z: { axis: [0, 0, 1], angle: Math.PI, label: 'Z', what: 'half a turn about z' },
  s: { axis: [0, 0, 1], angle: Math.PI / 2, label: 'S', what: 'a quarter turn about z' },
  sdg: { axis: [0, 0, 1], angle: -Math.PI / 2, label: 'S\u2020', what: 'a quarter turn back about z' },
  t: { axis: [0, 0, 1], angle: Math.PI / 4, label: 'T', what: 'an eighth of a turn about z' },
  tdg: { axis: [0, 0, 1], angle: -Math.PI / 4, label: 'T\u2020', what: 'an eighth of a turn back about z' },
};
const GATE_ORDER: OneQubitGate[] = ['h', 'x', 'y', 'z', 's', 't', 'sdg', 'tdg'];

const clean = (v: number) => (Math.abs(v) < 5e-13 ? 0 : v);
function num(v: number) {
  const s = (Math.round(clean(v) * 1000) / 1000).toFixed(3).replace(/\.?0+$/, '');
  return s === '-0' ? '0' : s.replace('-', '\u2212');
}
function amp(re: number, im: number) {
  const r = clean(re);
  const i = clean(im);
  if (r === 0 && i === 0) return '0';
  if (i === 0) return num(r);
  if (r === 0) return `${num(i)}i`;
  return `${num(r)} ${i < 0 ? '\u2212' : '+'} ${num(Math.abs(i))}i`;
}

function Panel({ id, kicker, title, children }: { id: string; kicker: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="relative flex min-w-0 flex-col border border-line bg-surface/70">
      <Corners />
      <div className="px-5 pt-5">
        <p className="hud-label text-quantum-2">{kicker}</p>
        <h2 id={id} className="mt-2 font-display text-3xl leading-tight tracking-tight sm:text-4xl">
          {title}
        </h2>
      </div>
      {children}
    </section>
  );
}

function Stage3D({ children }: { children: ReactNode }) {
  return (
    <div className="relative mt-5 h-[22rem] border-y border-line bg-[radial-gradient(70%_70%_at_50%_45%,rgb(139_124_255/0.14),transparent_70%)] sm:h-[28rem]">
      <Suspense fallback={<p className="hud-label grid h-full place-items-center text-text-3 motion-safe:animate-pulse">Building the 3D scene&hellip;</p>}>
        {children}
      </Suspense>
      <p className="pointer-events-none absolute bottom-2 right-3 font-mono text-[10px] text-text-3">drag to turn &middot; scroll or pinch to zoom</p>
    </div>
  );
}

export default function SpatialPage() {
  const [reduced, setReduced] = useState(false);
  const [ball, setBall] = useState(false);
  const [latticeStage, setLatticeStage] = useState<Stage | null>(null);

  const [gates, setGates] = useState<OneQubitGate[]>([]);
  const [note, setNote] = useState('Start at |0\u27e9, the north pole. Press a gate.');
  const [blochStage, setBlochStage] = useState<Stage | null>(null);
  const bloch = useRef<BlochHandle | null>(null);
  const runs = useRef(0);

  const state = useMemo(() => simulate(1, gates.map((name) => ({ name, target: 0 }))), [gates]);
  const vec = blochVector(state, 0) as Bloch;
  const [p0, p1] = Array.from(stateProbabilities(state));

  function apply(gate: OneQubitGate) {
    const next = [...gates, gate].slice(-24);
    const after = blochVector(simulate(1, next.map((name) => ({ name, target: 0 }))), 0) as Bloch;
    bloch.current?.turn(vec, after, TURNS[gate]);
    setGates(next);
    setNote(`${TURNS[gate].label}: ${TURNS[gate].what}. The amber dashes are the axis it turns about.`);
  }
  function measure() {
    runs.current += 1;
    const one = seededRandom(Date.now() % 1e9)() < (p1 ?? 0);
    const chance = one ? (p1 ?? 0) : (p0 ?? 0);
    const pole: Bloch = one ? [0, 0, -1] : [0, 0, 1];
    bloch.current?.turn(vec, pole, null);
    setGates(one ? ['x'] : []);
    setNote(`Measured ${one ? 1 : 0}. It had a ${(100 * chance).toFixed(1).replace(/\.0$/, '')}% chance. The arrow snaps to that pole: measuring changes the state.`);
  }
  function reset() {
    bloch.current?.turn(vec, [0, 0, 1], null);
    setGates([]);
    setNote('Back to |0\u27e9.');
  }

  const basis = reduced ? REDUCED : SKEWED;

  return (
    <main data-qubits-quiet className="relative mx-auto w-full max-w-7xl flex-1 px-6 pb-28 pt-14">
      <p className="hud-label text-quantum-2">Spatial lab &middot; 3D, AR and VR</p>
      <h1 className="mt-4 font-display text-5xl leading-[1.02] tracking-tight motion-safe:animate-[rise-in_0.9s_cubic-bezier(0.2,0.8,0.2,1)_both] sm:text-6xl">
        Hold the maths in your hands.
      </h1>
      <p className="mt-5 max-w-3xl text-lg leading-relaxed text-text-2">
        Two ideas from the lab as objects you can turn: the <Term id="lattice">lattice</Term> that ML-KEM hides its secret in, and a{' '}
        <Term id="qubit">qubit</Term> on its Bloch sphere. Drag to spin them. On a phone, put them on your desk in AR; in a VR headset&apos;s
        browser, step inside.
      </p>

      <div className="mt-10 grid gap-8 xl:grid-cols-2">
        <Panel id="sp-lattice" kicker="A lattice you can hold" title="Two bases, one lattice">
          <p className="mt-3 px-5 text-sm leading-relaxed text-text-2">
            Every bright point is a whole-number mix of three arrows. A long, skewed set of arrows and a short one can make exactly the same
            points. Finding the short set is what a lattice attack does, and in three dimensions <Term id="lll">LLL</Term> does it instantly.
          </p>
          <Stage3D>
            <LatticeView
              skewed={SKEWED}
              reduced={REDUCED}
              showReduced={reduced}
              showBall={ball}
              shortest={Math.sqrt(SHORT.n2)}
              onReady={(h: LatticeHandle) => setLatticeStage(h.stage)}
            />
          </Stage3D>
          <div className="flex flex-col gap-4 p-5">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Which basis to show">
              <button
                type="button"
                aria-pressed={!reduced}
                onClick={() => setReduced(false)}
                className="hud-label rounded-full border border-line px-3.5 py-1.5 text-text-3 transition-colors hover:text-text aria-pressed:border-lattice/70 aria-pressed:bg-lattice/10 aria-pressed:text-lattice"
              >
                Long, skewed basis
              </button>
              <button
                type="button"
                aria-pressed={reduced}
                onClick={() => setReduced(true)}
                className="hud-label rounded-full border border-line px-3.5 py-1.5 text-text-3 transition-colors hover:text-text aria-pressed:border-quantum-2/70 aria-pressed:bg-quantum-2/10 aria-pressed:text-quantum-2"
              >
                Run LLL: short basis
              </button>
              <label className="ml-1 inline-flex cursor-pointer items-center gap-2 font-mono text-xs text-text-2">
                <input type="checkbox" checked={ball} onChange={(e) => setBall(e.target.checked)} className="accent-[var(--color-quantum-2)]" />
                Show the empty ball
              </label>
            </div>
            <dl className="grid grid-cols-[7.5rem_1fr] gap-x-3 gap-y-1.5 font-mono text-xs">
              {basis.map((b, i) => (
                <div key={i} className="contents">
                  <dt className="text-text-3">arrow {i + 1}</dt>
                  <dd className={reduced ? 'text-quantum-2' : 'text-lattice'}>
                    {fmtV(b)} &middot; length {len(b).toFixed(2)}
                  </dd>
                </div>
              ))}
              <dt className="text-text-3">cell volume</dt>
              <dd className="text-text">{det3(basis)} &middot; the same for both: one lattice</dd>
              <dt className="text-text-3">LLL here</dt>
              <dd className="text-text">
                {RUN.swaps} swaps, {RUN.reductions} subtractions &middot; computed in your browser
              </dd>
              <dt className="text-text-3">shortest</dt>
              <dd className="text-text">
                {fmtV(SHORT.v)} &middot; length &radic;{SHORT.n2} &asymp; {Math.sqrt(SHORT.n2).toFixed(3)}
              </dd>
            </dl>
            <p className="text-xs leading-relaxed text-text-3">
              The empty ball has the shortest vector as its radius: no lattice point but the centre is inside it. The shortest vector is checked
              by trying every mix of the short arrows with whole numbers up to &plusmn;4. ML-KEM-768 hides its secret in a lattice of 768
              dimensions, where no known method, classical or quantum, finds the short arrows in time (<Link to="/attack" className="text-quantum-2 underline decoration-quantum-2/40 underline-offset-4">Room 03</Link>{' '}
              shows where the attack runs out).
            </p>
            <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
              <ArButton model="lattice" title="Lattice" />
              <VrButton stage={latticeStage} />
            </div>
          </div>
        </Panel>

        <Panel id="sp-qubit" kicker="A qubit you can hold" title="Gates are turns of a sphere">
          <p className="mt-3 px-5 text-sm leading-relaxed text-text-2">
            One qubit&apos;s state is an arrow on a sphere: up is 0, down is 1, anywhere else a mix. Every gate turns the sphere. Press one and
            watch the arrow travel; the amber trail is its path.
          </p>
          <Stage3D>
            <BlochView
              state={vec}
              onReady={(h: BlochHandle) => {
                bloch.current = h;
                setBlochStage(h.stage);
              }}
            />
          </Stage3D>
          <div className="flex flex-col gap-4 p-5">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Gates">
              {GATE_ORDER.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => apply(g)}
                  aria-label={`${TURNS[g].label.replace('\u2020', ' dagger')}: ${TURNS[g].what}`}
                  title={TURNS[g].what}
                  className="flex h-9 min-w-10 items-center justify-center rounded-lg border border-line bg-ink/50 px-2 font-mono text-sm text-text transition-[transform,border-color] hover:-translate-y-0.5 hover:border-quantum-2/70 motion-reduce:transition-none"
                >
                  {TURNS[g].label}
                </button>
              ))}
              <button
                type="button"
                onClick={measure}
                className="hud-label ml-1 rounded-full border border-lattice/60 bg-lattice/10 px-3.5 py-2 text-lattice transition-colors hover:bg-lattice/20"
              >
                Measure
              </button>
              <button type="button" onClick={reset} aria-label="Reset to 0" className="rounded-full p-2 text-text-3 transition-colors hover:text-text">
                <RotateCcw className="size-4" aria-hidden="true" />
              </button>
            </div>
            <p className="min-h-10 text-sm leading-relaxed text-text-2" role="status" aria-live="polite">
              {note}
            </p>
            <dl className="grid grid-cols-[7.5rem_1fr] gap-x-3 gap-y-1.5 font-mono text-xs">
              <dt className="text-text-3">state</dt>
              <dd className="text-text">
                ({amp(state.re[0]!, state.im[0]!)})|0&#x27E9; + ({amp(state.re[1]!, state.im[1]!)})|1&#x27E9;
              </dd>
              <dt className="text-text-3">chance of 0, 1</dt>
              <dd className="text-text">
                {(100 * (p0 ?? 0)).toFixed(1)}% &middot; {(100 * (p1 ?? 0)).toFixed(1)}%
              </dd>
              <dt className="text-text-3">arrow</dt>
              <dd className="text-text">
                x {num(vec[0])} &middot; y {num(vec[1])} &middot; z {num(vec[2])}
              </dd>
              <dt className="text-text-3">gates so far</dt>
              <dd className="truncate text-text-2">{gates.length ? gates.map((g) => TURNS[g].label).join(' ') : '\u2014'}</dd>
            </dl>
            <p className="text-xs leading-relaxed text-text-3">
              The arrow comes from the same engine as the <Link to="/playground" className="text-quantum-2 underline decoration-quantum-2/40 underline-offset-4">qubit playground</Link>,
              which matches Qiskit to within 10<sup>&minus;12</sup>. Each gate&apos;s turn is exact: H is half a turn about the diagonal between x
              and z, which is why H then H brings you back.
            </p>
            <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
              <ArButton model="bloch" title="Bloch sphere" />
              <VrButton stage={blochStage} />
            </div>
          </div>
        </Panel>
      </div>
      <RoomGallery />
      <section aria-labelledby="sp-previews-title" className="mt-16">
        <p className="hud-label text-quantum-2">AR and VR &middot; before you try them</p>
        <h2 id="sp-previews-title" className="mt-3 font-display text-4xl leading-tight tracking-tight sm:text-5xl">
          What AR and VR look like
        </h2>
        <p className="mt-4 max-w-3xl text-lg leading-relaxed text-text-2">
          Two 30-second previews made from this site&apos;s own models: the lattice on a desk through a phone, and the Bloch sphere in a VR
          headset. They are rendered previews, not captures from a phone or a headset.
        </p>
        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          <Preview
            src="/films/ar-demo.mp4"
            poster="/films/preview/ar-demo.jpg"
            title="AR on a phone"
            text="On an iPhone or Android phone, tap View in AR. The camera finds your table, and the model stands on it at true size, 22 to 25 cm tall: walk around it, pinch to resize, lean in to look closer."
            note="Rendered preview of AR mode, not a capture from a device. 30 seconds, no sound."
          />
          <Preview
            src="/films/vr-demo.mp4"
            poster="/films/preview/vr-demo.jpg"
            title="VR in a headset"
            text="In a VR headset's browser, tap Enter VR. The model floats at chest height, about half a metre across and about a metre in front of you: walk around it and lean in."
            note="Rendered preview, not a capture from a headset. 30 seconds, no sound."
          />
        </div>
      </section>
    </main>
  );
}