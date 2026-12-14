import circuitUrl from '../assets/qiskit-shor-15-7.svg';
import hardware from '../data/qiskit-hardware.json';
import { type QiskitScript, QiskitSource } from '../learn/QiskitSource';

const SHOR_SCRIPTS: QiskitScript[] = [
  {
    path: 'quantum/shor15_circuit.py',
    note: 'Builds the 7-qubit circuit for N = 15, a = 7 by hand, checks it against the general construction in shor_qiskit.py, and draws it. Needs qiskit and matplotlib.',
    load: () => import('../../../../quantum/shor15_circuit.py?raw'),
  },
  {
    path: 'quantum/shor15_noise.py',
    note: 'Compiles the circuit and the decoy for IBM Kingston and runs each 4,096 times under its noise model in Qiskit Aer. Needs qiskit, qiskit-aer and qiskit-ibm-runtime.',
    load: () => import('../../../../quantum/shor15_noise.py?raw'),
  },
  {
    path: 'quantum/shor_qiskit.py',
    note: "Builds the lab's 41 circuits in Qiskit, each multiplication as one permutation gate, and writes their exact probabilities, which a test compares with the lab's engine. Needs qiskit.",
    load: () => import('../../../../quantum/shor_qiskit.py?raw'),
  },
];

const VIOLET = '#8B7CFF';
const CYAN = '#5EE7F2';
const MUTED = '#7C84A8';
const fmt = (n: number) => n.toLocaleString('en-US');
const pct = (p: number) => `${(100 * p).toFixed(1)}%`;
const date = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const peaks = new Set(hardware.peaks);
const circuit = (id: string) => hardware.circuits.find((c) => c.id === id)!;
const shares = (counts: number[]) => {
  const total = counts.reduce((s, c) => s + c, 0);
  return counts.map((c) => c / total);
};
const onPeaks = (p: number[]) => p.reduce((s, v, y) => s + (peaks.has(y) ? v : 0), 0);

/** 4.08e-12 as 4.1 x 10^-12; anything from 0.1% up as a percentage. */
function Chance({ p }: { p: number }) {
  if (p >= 0.001) return <>{pct(p)}</>;
  const e = Math.floor(Math.log10(p));
  return (
    <>
      {(p / 10 ** e).toFixed(1)} &times; 10<sup>&minus;{Math.abs(e)}</sup>
    </>
  );
}

type Series = { name: string; values: number[]; color: string };

function Chart({ title, sub, series }: { title: string; sub: string; series: Series[] }) {
  const top = Math.max(0.3, ...series.flatMap((s) => s.values));
  return (
    <figure className="flex flex-col gap-2 border border-line bg-surface/60 p-3">
      <figcaption>
        <p className="hud-label text-text">{title}</p>
        <p className="mt-0.5 text-[11px] text-text-3">{sub}</p>
      </figcaption>
      <div
        role="img"
        aria-label={`${title}: ${series.map((s) => `${s.name}, ${pct(onPeaks(s.values))} on 0, 2, 4, 6`).join('; ')}`}
        className="flex h-20 items-end gap-1 border-b border-line"
      >
        {series[0]!.values.map((_, y) => (
          <div key={y} className="flex h-full flex-1 items-end gap-px">
            {series.map((s) => (
              <div
                key={s.name}
                title={`${s.name}, y = ${y}: ${pct(s.values[y]!)}`}
                className="flex-1"
                style={{
                  height: `${Math.max(1.5, (100 * s.values[y]!) / top)}%`,
                  background: peaks.has(y) ? s.color : MUTED,
                  opacity: peaks.has(y) ? 1 : 0.5,
                }}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="flex gap-1 font-mono text-[10px] text-text-3">
        {series[0]!.values.map((_, y) => (
          <span key={y} className={`flex-1 text-center ${peaks.has(y) ? 'text-text-2' : ''}`}>
            {y}
          </span>
        ))}
      </div>
      <dl className="flex flex-col gap-0.5 font-mono text-[11px]">
        {series.map((s) => (
          <div key={s.name} className="flex justify-between gap-2">
            <dt className="flex items-center gap-1.5 text-text-3">
              <span aria-hidden="true" className="inline-block size-2" style={{ background: s.color }} />
              {s.name}
            </dt>
            <dd className="text-text">{pct(onPeaks(s.values))}</dd>
          </div>
        ))}
      </dl>
    </figure>
  );
}

/** Step 07 of Shor Lab: the 7-qubit circuit for N = 15 that real chips can run, its noisy output, and the decoy. */
export function HardwareView() {
  const shor = circuit('shor');
  const decoy = circuit('decoy');
  const noisy = (id: string): Series[] => [{ name: 'noise model', values: shares(circuit(id).counts), color: VIOLET }];

  return (
    <div className="flex w-full flex-col gap-4 @container">
      <figure className="flex flex-col gap-2">
        <img
          src={circuitUrl}
          alt="Qiskit drawing of the 7-qubit circuit: Hadamards on three counting qubits, five controlled swaps and four controlled NOTs on four work qubits, an inverse QFT, then three measurements."
          className="w-full max-w-[44rem] border border-line"
        />
        <figcaption className="max-w-[44rem] text-xs leading-relaxed text-text-3">
          Drawn by Qiskit. 3 counting qubits, 4 work qubits. Because 16 = 1 (mod 15), multiplying by 7 is a rotation of the
          four work bits followed by flipping all four, and multiplying by 7<sup>2</sup> = 4 is a rotation by two. The third
          multiplication, by 7<sup>4</sup> mod 15 = 1, needs no gates. These shortcuts exist only for 15; the lab above runs
          the textbook version, with 12 qubits.
          <QiskitSource files={SHOR_SCRIPTS} title="the scripts behind this step" />
        </figcaption>
      </figure>

      <div className="grid gap-3 @2xl:grid-cols-3">
        <Chart title="Ideal" sub="Qiskit statevector, exact" series={[{ name: 'Shor = decoy', values: shor.ideal, color: CYAN }]} />
        <Chart title="Shor" sub={`${fmt(shor.twoQubitGates)} two-qubit gates on the chip`} series={noisy('shor')} />
        <Chart title="Decoy" sub={`no multiplication, ${fmt(decoy.twoQubitGates)} two-qubit gates`} series={noisy('decoy')} />
      </div>
      <p className="max-w-3xl text-[11px] leading-relaxed text-text-3">
        Noise model: {hardware.backend.chip}, a {hardware.backend.qubits}-qubit IBM Heron processor, from its calibration of{' '}
        {date(hardware.backend.calibrated)} as shipped with Qiskit, simulated with Qiskit Aer, {fmt(hardware.shots)} shots per
        circuit. A chip that output pure noise would still land on 0, 2, 4, 6 half the time.
      </p>

      <div className="max-w-3xl border border-break/50 bg-break/5 p-4 text-sm leading-relaxed text-text-2">
        <p className="hud-label text-break">The trap</p>
        <p className="mt-2">
          For N = 15 the period of every a is 1, 2 or 4, a power of two. Then even a circuit that multiplies nothing has the
          same ideal output: the decoy only copies two counting qubits into the work register. Under the same noise it lands
          on 0, 2, 4, 6 {pct(decoy.inPeaks)} of the time, against {pct(shor.inPeaks)} for Shor. So peaks from Shor on 15 do
          not show that a quantum computer factored anything.{' '}
          <a href="https://doi.org/10.1038/nature12290" target="_blank" rel="noreferrer" className="text-text underline decoration-text-3 underline-offset-2 hover:decoration-text">
            Smolin, Smith and Vargo
          </a>{' '}
          made the general point in Nature in 2013: with enough shortcuts, any number can be &ldquo;factored&rdquo; by a
          circuit no harder than flipping coins. An honest test needs a period that is not a power of two, such as N = 21
          with a = 2, period 6. The lab runs it exactly; the Readout shows what it would take on this chip.
        </p>
      </div>
    </div>
  );
}

/** Readout section for step 07: the 7-qubit circuit next to the textbook circuits, all compiled for the same chip. */
export function HardwareReadout() {
  const shor = circuit('shor');
  const rows = [
    { name: '7-qubit', qubits: shor.qubits, gates: shor.twoQubitGates, chance: shor.noErrorChance },
    ...hardware.textbook.map((t) => ({ name: `N = ${t.N}`, qubits: t.qubits, gates: t.twoQubitGates, chance: t.noErrorChance })),
  ];
  return (
    <section>
      <p className="hud-label text-text-3">On {hardware.backend.chip}</p>
      <table className="mt-2 w-full font-mono text-xs">
        <thead>
          <tr className="text-[11px] text-text-3">
            <th className="pb-1 text-left font-normal">
              <span className="sr-only">Circuit</span>
            </th>
            <th className="pb-1 text-right font-normal">qubits</th>
            <th className="pb-1 text-right font-normal">2q gates</th>
            <th className="pb-1 text-right font-normal">no error</th>
          </tr>
        </thead>
        <tbody className="text-text">
          {rows.map((r) => (
            <tr key={r.name}>
              <td className="py-0.5 pr-2 text-text-3">{r.name}</td>
              <td className="py-0.5 text-right">{r.qubits}</td>
              <td className="py-0.5 text-right">{fmt(r.gates)}</td>
              <td className="py-0.5 text-right">
                <Chance p={r.chance} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-[11px] leading-relaxed text-text-3">
        N = 15 and 21 are the textbook circuits this lab simulates, compiled by Qiskit for the chip. &ldquo;No error&rdquo; is
        the chance that one run gets through every gate and readout without an error, from the calibration&rsquo;s error rates.
        It ignores decoherence while qubits wait, so it is optimistic. Hand-built arithmetic circuits would need fewer gates.
      </p>
    </section>
  );
}