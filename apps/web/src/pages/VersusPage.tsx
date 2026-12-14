import { type ReactNode, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Dices, RotateCcw, Waves } from 'lucide-react';
import { KYBER_Q } from '@qday/attack';
import { Corners } from '../components/Instrument';
import { Term } from '../learn/Term';
import { COSTS, EXTRA_EQUATIONS, NOISE, type Reading, SHOR_CASES, eliminate, lweInstance, readOnce, shorRun } from '../versus/math';

const fmt = (x: number) => x.toLocaleString('en');
const minus = (x: number) => (x < 0 ? `\u2212${-x}` : String(x));

function Panel({ id, kicker, title, tone, children }: { id: string; kicker: string; title: string; tone: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="relative flex min-w-0 flex-col border border-line bg-surface/70">
      <Corners />
      <div className="px-5 pt-5">
        <p className={`hud-label ${tone}`}>{kicker}</p>
        <h2 id={id} className="mt-2 font-display text-3xl leading-tight tracking-tight sm:text-4xl">
          {title}
        </h2>
      </div>
      {children}
    </section>
  );
}

function Toggle({ on, onClick, children, tone = 'quantum-2' }: { on: boolean; onClick: () => void; children: ReactNode; tone?: 'quantum-2' | 'lattice' }) {
  const active = tone === 'lattice' ? 'aria-pressed:border-lattice/70 aria-pressed:bg-lattice/10 aria-pressed:text-lattice' : 'aria-pressed:border-quantum-2/70 aria-pressed:bg-quantum-2/10 aria-pressed:text-quantum-2';
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`hud-label rounded-full border border-line px-3.5 py-1.5 text-text-3 transition-colors hover:text-text ${active}`}
    >
      {children}
    </button>
  );
}

/* ---------- The period: Shor's algorithm on a^x mod N ---------- */

const ORBIT = ['#5EE7F2', '#8B7CFF', '#F5C26B', '#5EE3A1', '#FF6B6B', '#C7BFFF', '#7DD3FC', '#FDBA74', '#86EFAC', '#F9A8D4', '#A5B4FC', '#FDE68A'];

function PeriodPanel() {
  const [pick, setPick] = useState(0);
  const [readings, setReadings] = useState<Reading[]>([]);
  const { N, a } = SHOR_CASES[pick]!;
  const run = useMemo(() => shorRun(N, a), [N, a]);
  const shown = 24;
  const values = Array.from(run.workValues.slice(0, shown));
  const W = 600;
  const H = 170;
  const max = Math.max(...run.probabilities);
  const path = useMemo(() => {
    let d = `M0 ${H}`;
    run.probabilities.forEach((p, y) => {
      const x = ((y + 0.5) / run.M) * W;
      d += ` L${x.toFixed(2)} ${(H - (p / max) * (H - 8)).toFixed(2)}`;
    });
    return `${d} L${W} ${H}`;
  }, [run, max]);
  const last = readings[readings.length - 1];

  function choose(i: number) {
    setPick(i);
    setReadings([]);
  }

  return (
    <Panel id="vs-period" kicker="Room 01's target" title="RSA hides a period" tone="text-quantum-2">
      <p className="mt-3 px-5 text-sm leading-relaxed text-text-2">
        Factoring N comes down to finding the period r of a<sup>x</sup> mod N: the values repeat every r steps. A quantum computer
        holds every x at once, and the <Term id="qft">quantum Fourier transform</Term> turns the repetition into sharp peaks.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2 px-5" role="group" aria-label="Which number to factor">
        {SHOR_CASES.map((c, i) => (
          <Toggle key={c.N} on={i === pick} onClick={() => choose(i)}>
            N = {c.N}, a = {c.a}
          </Toggle>
        ))}
      </div>
      <div className="mt-4 px-5">
        <p className="font-mono text-[11px] text-text-3">
          {a}
          <sup>x</sup> mod {N} for x = 0, 1, 2, &hellip; : the colours repeat every r = {run.r} steps
        </p>
        <ol aria-label={`The first ${shown} values: ${values.join(', ')}`} className="mt-2 flex flex-wrap gap-1">
          {values.map((v, x) => (
            <li
              key={x}
              aria-hidden="true"
              className="grid h-7 w-8 place-items-center rounded font-mono text-[11px] text-ink"
              style={{ background: ORBIT[run.orbit.indexOf(v) % ORBIT.length] }}
            >
              {v}
            </li>
          ))}
        </ol>
      </div>
      <figure className="mt-5 border-y border-line bg-[radial-gradient(70%_80%_at_50%_100%,rgb(94_231_242/0.10),transparent_70%)] px-5 py-4">
        <svg
          viewBox={`0 0 ${W} ${H + 18}`}
          role="img"
          aria-label={`The chance of each result y from 0 to ${run.M - 1} after the quantum Fourier transform: ${run.r} sharp peaks, at multiples of ${run.M} / ${run.r}.`}
          className="h-auto w-full"
        >
          {Array.from({ length: run.r }, (_, k) => (
            <line key={k} x1={(k / run.r) * W} x2={(k / run.r) * W} y1={0} y2={H} stroke="currentColor" className="text-line" strokeDasharray="3 4" />
          ))}
          <path d={path} fill="rgb(94 231 242 / 0.18)" stroke="#5EE7F2" strokeWidth={1.4} strokeLinejoin="round" />
          {readings.map((r, i) => (
            <path key={i} d={`M${((r.y + 0.5) / run.M) * W} ${H + 3} l-5 9 h10 z`} fill={i === readings.length - 1 ? '#F5C26B' : '#7C84A8'} />
          ))}
          <text x={0} y={H + 16} className="fill-text-3 font-mono text-[10px]">
            y = 0
          </text>
          <text x={W} y={H + 16} textAnchor="end" className="fill-text-3 font-mono text-[10px]">
            {run.M - 1}
          </text>
        </svg>
        <figcaption className="mt-1 font-mono text-[11px] text-text-3">
          After the QFT: the chance of each result, computed exactly on {run.t} counting qubits. Dashed lines: multiples of M/r ={' '}
          {fmt(run.M)}/{run.r}.
        </figcaption>
      </figure>
      <div className="flex flex-col gap-3 p-5">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setReadings((all) => [...all.slice(-5), readOnce(run, Math.random)])}
            className="hud-label inline-flex items-center gap-2 rounded-full border border-quantum-2/70 bg-quantum-2/10 px-4 py-2 text-quantum-2 transition-colors hover:bg-quantum-2/20"
          >
            <Waves className="size-3.5" aria-hidden="true" />
            Measure once
          </button>
          {readings.length > 0 && (
            <button type="button" onClick={() => setReadings([])} className="hud-label inline-flex items-center gap-1.5 text-text-3 hover:text-text">
              <RotateCcw className="size-3" aria-hidden="true" />
              Clear
            </button>
          )}
        </div>
        <p className="min-h-12 text-sm leading-relaxed text-text" aria-live="polite">
          {!last
            ? 'Press Measure: one run of the circuit gives one y, most likely near a peak.'
            : last.ok
              ? `Measured y = ${fmt(last.y)}. ${last.fraction} ${last.factors ? `Then gcd(${a}^${last.r / 2} \u00b1 1, ${N}) gives ${N} = ${last.factors[0]} \u00d7 ${last.factors[1]}.` : last.note}`
              : `Measured y = ${fmt(last.y)}. ${last.note}`}
        </p>
      </div>
    </Panel>
  );
}

/* ---------- The noise: Gaussian elimination on LWE ---------- */

const SIZES = [2, 4, 8, 16];

function NoisePanel() {
  const [n, setN] = useState(4);
  const [eta, setEta] = useState(0);
  const [seed, setSeed] = useState(2026);
  const inst = useMemo(() => lweInstance(n, eta, seed), [n, eta, seed]);
  const out = useMemo(() => eliminate(inst), [inst]);
  const wrong = out.correct.filter((c) => !c).length;
  const worst = Math.max(...out.residuals.map(Math.abs));
  const W = 600;
  const H = 150;
  const half = KYBER_Q / 2;
  const rows = inst.A.slice(0, 3);
  const short = (row: number[]) => (row.length <= 3 ? row.join(', ') : `${row.slice(0, 3).join(', ')}, \u2026`);

  return (
    <Panel id="vs-noise" kicker="Rooms 02 to 04: ML-KEM's problem" title="LWE hides a secret under noise" tone="text-lattice">
      <p className="mt-3 px-5 text-sm leading-relaxed text-text-2">
        <Term id="lwe">Learning With Errors</Term>: public equations b = A&middot;s + e mod {fmt(KYBER_Q)}, ML-KEM&apos;s modulus. The secret s
        is hidden, and so is the small noise e. Switch the noise off and on, and solve them the schoolbook way.
      </p>
      <div className="mt-4 flex flex-col gap-2.5 px-5">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Noise">
          {NOISE.map((o) => (
            <Toggle key={o.eta} tone="lattice" on={o.eta === eta} onClick={() => setEta(o.eta)}>
              {o.label}
            </Toggle>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Unknowns">
          <span className="font-mono text-[11px] text-text-3">unknowns n</span>
          {SIZES.map((s) => (
            <Toggle key={s} tone="lattice" on={s === n} onClick={() => setN(s)}>
              {s}
            </Toggle>
          ))}
          <button
            type="button"
            onClick={() => setSeed((s) => s + 1)}
            className="hud-label ml-1 inline-flex items-center gap-1.5 text-text-3 hover:text-text"
          >
            <Dices className="size-3.5" aria-hidden="true" />
            New secret
          </button>
        </div>
      </div>
      <div className="mt-4 overflow-x-auto px-5">
        <table className="w-full min-w-[22rem] font-mono text-[11px]">
          <caption className="sr-only">The first three of the {n + EXTRA_EQUATIONS} public equations</caption>
          <thead className="text-left text-text-3">
            <tr>
              <th scope="col" className="pb-1 font-normal">a (public)</th>
              <th scope="col" className="pb-1 font-normal">e (hidden)</th>
              <th scope="col" className="pb-1 font-normal">b (public)</th>
            </tr>
          </thead>
          <tbody className="text-text-2">
            {rows.map((row, i) => (
              <tr key={i}>
                <td className="py-0.5 pr-3">({short(row)})</td>
                <td className={`py-0.5 pr-3 ${inst.error[i] ? 'text-lattice' : 'text-text-3'}`}>{minus(inst.error[i]!)}</td>
                <td className="py-0.5">{inst.b[i]}</td>
              </tr>
            ))}
            <tr>
              <td colSpan={3} className="pt-0.5 text-text-3">
                and {n + EXTRA_EQUATIONS - 3} more equations, {NOISE[eta]!.range}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div className="mt-4 grid gap-2 px-5 font-mono text-[11px]">
        <div className="flex flex-wrap items-center gap-1">
          <span className="w-24 shrink-0 text-text-3">secret s</span>
          {inst.secret.map((v, i) => (
            <span key={i} className="rounded border border-line px-1.5 py-0.5 text-text-2">
              {v}
            </span>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <span className="w-24 shrink-0 text-text-3">elimination</span>
          {out.guess.map((v, i) => (
            <span
              key={i}
              className={`rounded border px-1.5 py-0.5 ${out.correct[i] ? 'border-pass/50 bg-pass/10 text-pass' : 'border-break/50 bg-break/10 text-break'}`}
            >
              {v}
              <span className="sr-only">{out.correct[i] ? ', right' : ', wrong'}</span>
            </span>
          ))}
        </div>
      </div>
      <figure className="mt-5 border-y border-line bg-[radial-gradient(70%_80%_at_50%_100%,rgb(245_194_107/0.10),transparent_70%)] px-5 py-4">
        <svg
          viewBox={`0 0 ${W} ${H + 16}`}
          role="img"
          aria-label={
            eta === 0
              ? `All ${EXTRA_EQUATIONS} leftover equations check out exactly: every miss is 0.`
              : `The ${EXTRA_EQUATIONS} leftover equations miss by ${out.residuals.map(minus).join(', ')}, out of a possible range of plus or minus ${Math.floor(half)}.`
          }
          className="h-auto w-full"
        >
          <line x1={0} x2={W} y1={H / 2} y2={H / 2} stroke="currentColor" className="text-line" />
          {out.residuals.map((r, i) => {
            const x = ((i + 0.5) / EXTRA_EQUATIONS) * W;
            const h = (Math.abs(r) / half) * (H / 2 - 6);
            const y = r >= 0 ? H / 2 - h : H / 2;
            return r === 0 ? (
              <circle key={i} cx={x} cy={H / 2} r={5} fill="#5EE3A1" />
            ) : (
              <rect key={i} x={x - 14} y={y} width={28} height={Math.max(h, 1.5)} rx={3} fill="#FF6B6B" opacity={0.85} />
            );
          })}
          <text x={0} y={12} className="fill-text-3 font-mono text-[10px]">
            +{fmt(Math.floor(half))}
          </text>
          <text x={0} y={H - 2} className="fill-text-3 font-mono text-[10px]">
            &minus;{fmt(Math.floor(half))}
          </text>
          <text x={W} y={H + 14} textAnchor="end" className="fill-text-3 font-mono text-[10px]">
            {EXTRA_EQUATIONS} leftover equations, checked against the elimination&apos;s answer
          </text>
        </svg>
      </figure>
      <div className="flex flex-col gap-2 p-5">
        <p className="text-sm leading-relaxed text-text" aria-live="polite">
          {eta === 0
            ? `No noise: elimination found the secret in about ${fmt(out.operations)} multiply-and-subtract steps, and all ${EXTRA_EQUATIONS} leftover equations check out exactly. No quantum computer needed.`
            : wrong === 0
              ? 'This draw of noise happened to cancel out. Press New secret.'
              : `With noise only ${NOISE[eta]!.words}: ${wrong} of ${n} numbers are wrong, and the leftover equations miss by up to ${fmt(worst)}. Elimination multiplied the tiny errors into numbers that look random.`}
        </p>
        <p className="text-xs leading-relaxed text-text-3">
          What is left for an attacker is a search for a short vector in a lattice. Room 03&apos;s attack wins on toy secrets up to 64 unknowns,
          then stops; ML-KEM-768 has 768.
        </p>
      </div>
    </Panel>
  );
}

/* ---------- Side by side ---------- */

const BARS = [
  { label: 'ML-KEM-768 with the noise taken out: elimination', bits: COSTS.noiseOff768, color: '#5EE3A1', note: 'counted' },
  { label: 'RSA-2048 on classical computers', bits: COSTS.rsaClassical, color: '#8B7CFF', note: "NIST's security strength" },
  { label: 'ML-KEM-768 with a quantum computer', bits: COSTS.mlkemQuantum, color: '#F5C26B', note: 'estimate' },
  { label: 'ML-KEM-768 on classical computers', bits: COSTS.mlkemClassical, color: '#F5C26B', note: 'estimate' },
];

function SideBySide() {
  return (
    <section aria-labelledby="vs-side" className="relative mt-8 border border-line bg-surface/70 p-5">
      <Corners />
      <p className="hud-label text-quantum-2">Side by side</p>
      <h2 id="vs-side" className="mt-2 font-display text-3xl leading-tight tracking-tight sm:text-4xl">
        Why one falls and the other holds
      </h2>
      <div className="mt-5 overflow-x-auto">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead className="font-mono text-[11px] uppercase tracking-[0.12em] text-text-3">
            <tr>
              <th scope="col" className="w-48 pb-2 font-normal">
                <span className="sr-only">What is compared</span>
              </th>
              <th scope="col" className="pb-2 font-normal text-quantum-2">RSA and Diffie-Hellman</th>
              <th scope="col" className="pb-2 font-normal text-lattice">ML-KEM (LWE)</th>
            </tr>
          </thead>
          <tbody className="align-top text-text-2 [&_td]:border-t [&_td]:border-line [&_td]:py-2.5 [&_td]:pr-4 [&_th]:border-t [&_th]:border-line [&_th]:py-2.5 [&_th]:pr-4">
            <tr>
              <th scope="row" className="font-normal text-text-3">What hides the secret</th>
              <td>An exact period: a<sup>x</sup> mod N repeats every r steps.</td>
              <td>Small random noise on linear equations, from &minus;2 to 2 in ML-KEM.</td>
            </tr>
            <tr>
              <th scope="row" className="font-normal text-text-3">What a quantum computer does</th>
              <td>The QFT turns the repetition into peaks; a few measurements give r, and r gives the factors.</td>
              <td>No period is known to look for: the noise breaks the exact structure. Known quantum methods speed up the lattice search only a little.</td>
            </tr>
            <tr>
              <th scope="row" className="font-normal text-text-3">Best known attack</th>
              <td>
                Shor&apos;s algorithm, in polynomial time. RSA-2048: under a week with under a million noisy qubits (Gidney, May 2025, an
                estimate).
              </td>
              <td>Lattice reduction and sieving: about 2<sup>182</sup> operations, or about 2<sup>165</sup> with a quantum computer (estimates).</td>
            </tr>
            <tr>
              <th scope="row" className="font-normal text-text-3">Take away the hard part</th>
              <td>Nothing to take away: the period is the structure.</td>
              <td>Without the noise, elimination solves it in about 2<sup>{Math.round(COSTS.noiseOff768)}</sup> steps, on a laptop.</td>
            </tr>
          </tbody>
        </table>
      </div>
      <figure className="mt-6">
        <figcaption className="font-mono text-[11px] uppercase tracking-[0.12em] text-text-3">The cost of recovering the secret, as a power of two</figcaption>
        <ul className="mt-3 grid gap-2.5">
          {BARS.map((b) => (
            <li key={b.label} className="grid gap-1 sm:grid-cols-[16rem_minmax(0,1fr)] sm:items-center sm:gap-4">
              <span className="text-sm text-text-2">{b.label}</span>
              <span className="flex items-center gap-3">
                <span className="h-5 shrink-0 rounded" style={{ width: `${(b.bits / 200) * 70}%`, background: b.color, opacity: 0.85 }} aria-hidden="true" />
                <span className="shrink-0 font-mono text-sm text-text">
                  2<sup>{Math.round(b.bits)}</sup>
                </span>
                <span className="font-mono text-[11px] text-text-3">{b.note}</span>
              </span>
            </li>
          ))}
          <li className="grid gap-1 sm:grid-cols-[16rem_minmax(0,1fr)] sm:items-center sm:gap-4">
            <span className="text-sm text-text-2">RSA-2048 with a quantum computer</span>
            <span className="font-mono text-[11px] text-quantum-2">no bar: Shor&apos;s algorithm runs in polynomial time</span>
          </li>
        </ul>
        <p className="mt-3 text-xs leading-relaxed text-text-3">
          Bar length is the exponent: 2<sup>182</sup> is about 10<sup>55</sup>. The first bar counts elimination&apos;s steps for 768
          unknowns, the way the panel above counts them. The ML-KEM numbers are the published core-SVP estimates; the RSA number is
          NIST&apos;s security strength for 2048-bit keys.
        </p>
      </figure>
      <p className="mt-6 max-w-4xl text-lg leading-relaxed text-text">
        A quantum computer is a period finder. RSA and Diffie-Hellman hide their secrets in a period, so they fall. Learning With Errors hides
        its secret under noise, and no fast quantum method is known for it. That is why ML-KEM replaces them.
      </p>
      <p className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
        <Link to="/shor#lab" className="text-quantum-2 underline decoration-quantum-2/40 underline-offset-4">
          Room 01: run Shor&apos;s algorithm step by step
        </Link>
        <Link to="/lattice#lab" className="text-lattice underline decoration-lattice/40 underline-offset-4">
          Room 02: the shortest vector, on a grid you drag
        </Link>
        <Link to="/attack#lab" className="text-lattice underline decoration-lattice/40 underline-offset-4">
          Room 03: watch the lattice attack run out
        </Link>
        <Link to="/kyber#lab" className="text-lattice underline decoration-lattice/40 underline-offset-4">
          Room 04: the noise inside ML-KEM-768
        </Link>
      </p>
    </section>
  );
}

export default function VersusPage() {
  return (
    <main className="relative mx-auto w-full max-w-7xl flex-1 px-6 pb-28 pt-14">
      <p className="hud-label text-quantum-2">Shor vs noise &middot; side by side</p>
      <h1 className="mt-4 max-w-5xl font-display text-5xl leading-[1.02] tracking-tight motion-safe:animate-[rise-in_0.9s_cubic-bezier(0.2,0.8,0.2,1)_both] sm:text-6xl">
        A period falls to a quantum computer. Noise doesn&apos;t.
      </h1>
      <p className="mt-5 max-w-3xl text-lg leading-relaxed text-text-2">
        <Term id="shor">Shor&apos;s algorithm</Term> breaks RSA and Diffie-Hellman because both hide their secret in an exact period, and the
        quantum Fourier transform finds periods. <Term id="ml-kem">ML-KEM</Term> hides its secret under small random noise instead. Both
        sides below are computed live in your browser.
      </p>
      <div className="mt-10 grid gap-8 xl:grid-cols-2">
        <PeriodPanel />
        <NoisePanel />
      </div>
      <SideBySide />
    </main>
  );
}