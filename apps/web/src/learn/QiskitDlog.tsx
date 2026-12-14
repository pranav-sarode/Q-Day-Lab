import circuitUrl from '../assets/qiskit-dlog.svg';
import { Corners } from '../components/Instrument';
import dlog from '../data/qiskit-dlog.json';
import { type QiskitScript, QiskitSource } from './QiskitSource';
import { Term } from './Term';

const SCRIPT: QiskitScript = {
  path: 'quantum/shor_dlog_qiskit.py',
  note: 'Builds this circuit, asks Qiskit for its exact output, runs 4,096 shots on Qiskit Aer, compiles it for IBM Kingston and draws it. Needs qiskit, qiskit-aer, qiskit-ibm-runtime and matplotlib.',
  load: () => import('../../../../quantum/shor_dlog_qiskit.py?raw'),
};

const fmt = (n: number) => n.toLocaleString('en-US');
const date = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const solve = (c: number, d: number) => Array.from({ length: dlog.order }, (_, x) => x).filter((x) => (c * x - d) % dlog.order === 0);

const rows = dlog.counts
  .map(([c, d, n]) => ({ c: c!, d: d!, n: n!, xs: solve(c!, d!) }))
  .sort((p, q) => q.n - p.n || p.c - q.c);
const most = Math.max(...rows.map((r) => r.n));
const named = rows.filter((r) => r.xs.length === 1);
const share = named.reduce((s, r) => s + r.n, 0) / dlog.shots;
const answers = [...new Set(named.map((r) => r.xs[0]!))];

/** 1.05e-17 as "about 10^-17"; from 0.1% up as a percentage. */
function Chance({ p }: { p: number }) {
  if (p >= 0.001) return <>{(100 * p).toFixed(1)}%</>;
  if (p <= 0) return <>effectively zero</>;
  return (
    <>
      about 10<sup>&minus;{Math.abs(Math.round(Math.log10(p)))}</sup>
    </>
  );
}

/** Shor's algorithm for a discrete logarithm, the attack on Diffie-Hellman and elliptic curves, as a 13-qubit Qiskit circuit. */
export function QiskitDlog() {
  return (
    <section aria-labelledby="dlog-qiskit" className="relative mt-12 border border-line bg-surface/70 p-5 sm:p-7">
      <Corners />
      <p className="hud-label text-quantum-2">Qiskit inside &middot; toy size</p>
      <h3 id="dlog-qiskit" className="mt-3 font-display text-3xl leading-tight tracking-tight sm:text-4xl">
        Shor&apos;s discrete log, run in Qiskit
      </h3>
      <p className="mt-3 max-w-3xl text-base leading-relaxed text-text-2">
        The attack on <Term id="diffie-hellman">Diffie-Hellman</Term> and elliptic-curve keys, on a group small enough to simulate exactly. The puzzle:
        find x with 3<sup>x</sup> &equiv; 7 (mod 17). Nothing in the circuit is told x.
      </p>

      <figure className="mt-6">
        <div className="overflow-x-auto border border-line bg-[#0E1220]">
          <img
            src={circuitUrl}
            alt="Qiskit drawing of the 13-qubit discrete-log circuit: Hadamards on registers a and b, an X that sets the work register w to 1, eight controlled multiplication boxes (times 3, 9, 13 and 16 mod 17 controlled by a; times 7, 15, 4 and 16 mod 17 controlled by b), an inverse QFT on a and on b, then eight measurements into c and d."
            className="w-full min-w-[720px]"
          />
        </div>
        <figcaption className="mt-2 max-w-4xl text-xs leading-relaxed text-text-3">
          <span className="sm:hidden">Scroll sideways to see the whole circuit. </span>
          Drawn by Qiskit: {dlog.qubits} qubits. a and b (4 qubits each) start in all 256 pairs at once. w (5 qubits) starts at 1 and
          becomes 3<sup>a</sup> &middot; 7<sup>b</sup> mod 17 through eight controlled multiplications: by 3, 9, 13 and 16 (3 squared again and
          again, mod 17), one for each bit of a, and by 7, 15, 4 and 16 for the bits of b. An inverse{' '}
          <Term id="qft">quantum Fourier transform</Term> on a and on b, then measuring them, gives two numbers, c and d.
        </figcaption>
      </figure>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <table className="w-full border-collapse font-mono text-xs">
            <caption className="hud-label mb-3 text-left text-text-2">
              What came out of {fmt(dlog.shots)} shots on Qiskit Aer
            </caption>
            <thead className="text-left text-[10px] uppercase tracking-wider text-text-3">
              <tr>
                <th scope="col" className="pb-2 pr-2 font-normal">
                  c
                </th>
                <th scope="col" className="pb-2 pr-3 font-normal">
                  d
                </th>
                <th scope="col" className="pb-2 pr-3 font-normal">
                  shots
                </th>
                <th scope="col" className="pb-2 font-normal">
                  so x is
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={`${r.c}-${r.d}`} className="border-t border-line/60">
                  <td className="py-1 pr-2 text-text">{r.c}</td>
                  <td className="py-1 pr-3 text-text">{r.d}</td>
                  <td className="w-2/5 py-1 pr-3">
                    <span className="flex items-center gap-2">
                      <span className="h-2 flex-1 bg-line/40">
                        <span className={`block h-full ${r.xs.length === 1 ? 'bg-pass' : 'bg-text-3'}`} style={{ width: `${(100 * r.n) / most}%` }} />
                      </span>
                      <span className="w-8 text-right text-text-2">{r.n}</span>
                    </span>
                  </td>
                  <td className={`py-1 ${r.xs.length === 1 ? 'text-pass' : 'text-text-3'}`}>
                    {r.xs.length === 1 ? `${r.xs[0]}` : r.xs.length === dlog.order ? 'anything: no clue' : `one of ${r.xs.join(', ')}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col gap-5 text-sm leading-relaxed text-text-2">
          <div>
            <p className="hud-label text-text-3">Why every shot is a clue</p>
            <p className="mt-2">
              Since 7 = 3<sup>x</sup>, the work register holds 3<sup>a + x&middot;b</sup>. Interference wipes out every pair except those
              with d = c &middot; x (mod 16). Qiskit&apos;s exact output has just {dlog.exact.length} possible outcomes, each with chance 1/16,
              and every one of them obeys that equation.
            </p>
          </div>
          <div>
            <p className="hud-label text-text-3">The answer</p>
            <p className="mt-2">
              When c is odd the equation has one solution, x = d &middot; c<sup>&minus;1</sup> (mod 16). {(100 * share).toFixed(1)}% of the
              shots had an odd c, and every one of them gave x = <span className="font-mono text-pass">{answers.join(', ')}</span>. Check: 3
              <sup>11</sup> = 177,147 = 17 &times; 10,420 + 7.
            </p>
          </div>
          <div>
            <p className="hud-label text-text-3">On a real chip</p>
            <p className="mt-2">
              Compiled for IBM Kingston (calibration of {date(dlog.kingston.calibrated)}), this toy needs {fmt(dlog.kingston.twoQubitGates)}{' '}
              two-qubit gates, {fmt(dlog.kingston.depth)} layers deep. The chance that one run gets through without a single gate or readout
              error, from that calibration&apos;s error rates: <Chance p={dlog.kingston.noErrorChance} />. Most of those gates come from
              Qiskit&apos;s general-purpose synthesis of the multiplication boxes; multipliers built by hand from adders would need far fewer.
            </p>
          </div>
          <p className="border border-break/50 bg-break/5 p-3 text-xs leading-relaxed text-text-2">
            <span className="hud-label text-break">Toy</span> The group has 16 elements; the one behind <Term id="x25519">X25519</Term> has
            about 2<sup>252</sup>. The multiplications are given to Qiskit as 32 &times; 32 permutation boxes, not built from adders, and the
            shots ran on a noise-free simulator. The superposition, the interference, the Fourier transforms and the classical finish are the real
            algorithm.
          </p>
        </div>
      </div>

      <QiskitSource files={[SCRIPT]} title="the script behind this panel" />
    </section>
  );
}