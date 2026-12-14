import { useMemo, useState } from 'react';
import { groverStages, groverSuccess, optimalSteps } from '@qday/quantum';
import circuitUrl from '../assets/qiskit-grover.svg';
import hardware from '../data/qiskit-grover.json';
import { Corners } from './Instrument';
import { FilmLink } from '../learn/FilmLink';
import { useLabQuery } from '../learn/labQuery';
import { type QiskitScript, QiskitSource } from '../learn/QiskitSource';

const GROVER_SCRIPT: QiskitScript = {
  path: 'quantum/grover_qiskit.py',
  note: "Writes Qiskit's exact probabilities for every case this lab offers, draws the circuit, and runs it under IBM Kingston's noise model in Qiskit Aer. Needs qiskit, qiskit-aer, qiskit-ibm-runtime and matplotlib.",
  load: () => import('../../../../quantum/grover_qiskit.py?raw'),
};

const SIZES = [3, 4, 5];
const CYAN = '#5EE7F2';
const VIOLET = '#8B7CFF';
const link = 'text-quantum-2 underline decoration-quantum-2/40 underline-offset-2 hover:text-text';
const pct = (p: number) => `${(100 * p).toFixed(1)}%`;
const uniform = () => crypto.getRandomValues(new Uint32Array(1))[0]! / 4294967296;
const bits = (v: number, n: number) => v.toString(2).padStart(n, '0');
const date = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

const TEXT = {
  start: 'Hadamard gates spread the state evenly over every key: amplitude 1/sqrt(N) each. Measuring now is a blind guess.',
  oracle:
    'The oracle recognises the secret key and flips the sign of its amplitude. Nothing you could measure has changed yet, because probabilities are amplitudes squared.',
  diffuse:
    'The diffusion reflects every amplitude about their mean, the dashed line. The flipped key lands far above it; every other key drops a little.',
  past: 'Past the best number of steps the state rotates away again, so Grover has to stop at the right time.',
};

/** (pi / 4) 2^(bits / 2) Grover steps, as a power of two. */
const groverExponent = (keyBits: number) => keyBits / 2 + Math.log2(Math.PI / 4);

export function Grover() {
  const [n, setN] = useState(3);
  const [key, setKey] = useState(0b101);
  const [stage, setStage] = useState(0);
  // Links can set the keys, the secret and the steps taken, e.g. /grover?keys=16&key=5&steps=3#lab.
  useLabQuery(({ num }) => {
    const keys = num('keys');
    const size = keys !== undefined && SIZES.includes(Math.log2(keys)) ? Math.log2(keys) : n;
    const secret = num('key');
    const validKey = secret !== undefined && Number.isInteger(secret) && secret >= 0 && secret < 2 ** size;
    setN(size);
    setKey(validKey ? secret : key % 2 ** size);
    const steps = num('steps');
    setStage(steps !== undefined && Number.isInteger(steps) && steps >= 0 ? 2 * Math.min(steps, optimalSteps(size) + 2) : 0);
  });
  // Shots taken at the current size, key and stage; any change starts a fresh tally.
  const [tally, setTally] = useState<{ sig: string; counts: number[]; last: number }>({ sig: '', counts: [], last: -1 });
  const N = 2 ** n;
  const best = optimalSteps(n);
  const maxSteps = best + 2;
  const stages = useMemo(() => groverStages(n, key, maxSteps), [n, key, maxSteps]);
  const now = stages[Math.min(stage, stages.length - 1)]!;
  const amplitudes = now.amplitudes;
  const mean = amplitudes.reduce((s, v) => s + v, 0) / N;
  const found = amplitudes[key]! ** 2;
  const atHardware = n === hardware.qubits && key === hardware.key;
  const text = now.phase === 'diffuse' && now.step > best ? TEXT.past : TEXT[now.phase];
  const label = now.phase === 'start' ? 'Start' : `Step ${now.step} \u00b7 ${now.phase === 'oracle' ? 'oracle' : 'diffusion'}`;
  const sig = `${n}:${key}:${stage}`;
  const counts = tally.sig === sig ? tally.counts : new Array<number>(N).fill(0);
  const shots = counts.reduce((s, c) => s + c, 0);
  const last = tally.sig === sig ? tally.last : -1;

  /** Measure the register: each shot lands on key i with probability amplitude_i squared. */
  function shoot(times: number) {
    const next = [...counts];
    let pick = 0;
    for (let t = 0; t < times; t++) {
      let u = uniform();
      pick = N - 1;
      for (let i = 0; i < N; i++) {
        u -= amplitudes[i]! ** 2;
        if (u < 0) {
          pick = i;
          break;
        }
      }
      next[pick] = (next[pick] ?? 0) + 1;
    }
    setTally({ sig, counts: next, last: pick });
  }

  function pickSize(next: number) {
    setN(next);
    setKey((k) => k % 2 ** next);
    setStage(0);
  }
  function pickKey(next: number) {
    setKey(next);
    setStage(0);
  }

  return (
    <section id="grover" aria-labelledby="grover-title" className="relative mx-auto max-w-6xl scroll-mt-[var(--chrome-h)] px-6 pb-24">
      <div className="relative border border-line bg-surface/80 p-6">
        <Corners />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="hud-label text-quantum-2">Interlude &middot; The other quantum algorithm</p>
          <FilmLink />
        </div>
        <h1 id="grover-title" className="mt-2 font-display text-4xl tracking-tight">
          Why Q-Day goes after the key exchange, not AES
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-text-2">
          The traffic in Room 00 is encrypted with AES-256, and the attacker never touches it: Shor breaks the key exchange
          instead. Against AES itself a quantum computer only has Grover&apos;s algorithm, which finds one key among N in about
          (&pi;/4)&radic;N steps. Here it is on a toy key, then at real key sizes.
        </p>

        <div className="mt-6 grid gap-4 lg:grid-cols-[15rem_minmax(0,1fr)_17rem]">
          {/* Controls */}
          <div className="flex flex-col gap-4 text-sm">
            <div>
              <p className="hud-label text-text-3">Keys</p>
              <div className="mt-2 grid grid-cols-3 gap-1">
                {SIZES.map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => pickSize(size)}
                    aria-pressed={size === n}
                    className={`border px-2 py-1 font-mono text-xs ${
                      size === n ? 'border-quantum/60 bg-quantum/10 text-text' : 'border-line text-text-3 hover:text-text-2'
                    }`}
                  >
                    {2 ** size}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label htmlFor="grover-key" className="hud-label text-text-3">
                Secret key
              </label>
              <select
                id="grover-key"
                value={key}
                onChange={(e) => pickKey(Number(e.target.value))}
                className="mt-2 w-full border border-line bg-ink px-2 py-1 font-mono text-xs text-text outline-none focus:border-quantum/60"
              >
                {Array.from({ length: N }, (_, v) => (
                  <option key={v} value={v}>
                    {bits(v, n)} ({v})
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[11px] text-text-3">Or click a bar.</p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setStage(Math.max(0, stage - 1))}
                className="hud-label border border-line px-2 py-2 text-text-2 hover:text-text"
              >
                Back
              </button>
              <button
                type="button"
                onClick={() => setStage(Math.min(stages.length - 1, stage + 1))}
                className="hud-label border border-quantum/60 bg-quantum/10 px-2 py-2 text-quantum hover:bg-quantum/20"
              >
                Next
              </button>
              <button
                type="button"
                onClick={() => setStage(2 * best)}
                className="hud-label col-span-2 border border-quantum-2/60 bg-quantum-2/10 px-2 py-2 text-quantum-2 hover:bg-quantum-2/20"
              >
                Jump to {best} steps, the best
              </button>
            </div>
            <p className="text-xs leading-relaxed text-text-3">
              Computed live in your browser. Qiskit&apos;s grover_operator gives the same probabilities for every key and step
              count here, to within 10<sup>&minus;12</sup> (checked by a test).
            </p>
          </div>

          {/* Stage */}
          <div className="flex min-w-0 flex-col gap-3 border border-line bg-ink p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="hud-label text-text">{label}</p>
              <p className="font-mono text-xs text-text-3">
                {stage + 1} / {stages.length}
              </p>
            </div>
            <p className="min-h-[3.75rem] text-sm leading-relaxed text-text-2">{text}</p>
            <div
              role="group"
              aria-label={`Amplitudes of all ${N} keys. Secret key ${bits(key, n)} has probability ${pct(found)}.`}
              className="relative h-52 border-y border-line"
            >
              <div aria-hidden="true" className="absolute inset-x-0 top-1/2 border-t border-line" />
              <div
                aria-hidden="true"
                className="absolute inset-x-0 border-t border-dashed border-text-3 transition-[top] duration-500"
                style={{ top: `${50 - 50 * mean}%` }}
              />
              <div className="absolute inset-0 flex gap-px px-1">
                {Array.from(amplitudes, (a, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => pickKey(i)}
                    title={`${bits(i, n)}: amplitude ${a.toFixed(3)}, probability ${pct(a * a)}`}
                    aria-label={`Make ${bits(i, n)} the secret key`}
                    className="relative h-full flex-1 cursor-pointer"
                  >
                    <span
                      className="absolute inset-x-0 top-1/2 h-1/2 origin-top transition-transform duration-500"
                      style={{ transform: `scaleY(${-a})`, background: i === key ? CYAN : VIOLET, opacity: i === key ? 1 : 0.7 }}
                    />
                  </button>
                ))}
              </div>
            </div>
            <div className="flex gap-px px-1 font-mono text-[10px] text-text-3">
              {Array.from({ length: N }, (_, i) => (
                <span
                  key={i}
                  className={`flex-1 truncate text-center ${i === key ? 'text-quantum-2' : ''} ${i === last ? 'underline decoration-2 underline-offset-2' : ''}`}
                >
                  {N <= 16 ? bits(i, n) : i % 8 === 0 || i === key || i === last ? i : ''}
                </span>
              ))}
            </div>
            {shots > 0 && N <= 16 && (
              <div aria-label="Shots per key" className="-mt-2 flex gap-px px-1 font-mono text-[10px]">
                {counts.map((c, i) => (
                  <span key={i} className={`flex-1 text-center ${i === key ? 'text-quantum-2' : 'text-text-3'}`}>
                    {c > 0 ? c : ''}
                  </span>
                ))}
              </div>
            )}
            <div className="flex flex-wrap items-end justify-between gap-3 border-t border-line pt-3">
              <div>
                <p className="hud-label text-text-3">Chance of reading the secret key</p>
                <p className="mt-1 font-display text-5xl leading-none tracking-tight text-text">{pct(found)}</p>
              </div>
              <div className="flex flex-col items-end gap-2">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => shoot(1)}
                    className="hud-label border border-line px-3 py-1.5 text-text-2 hover:text-text"
                  >
                    Measure
                  </button>
                  <button
                    type="button"
                    onClick={() => shoot(20)}
                    className="hud-label border border-quantum-2/60 bg-quantum-2/10 px-3 py-1.5 text-quantum-2 hover:bg-quantum-2/20"
                  >
                    Measure &times;20
                  </button>
                </div>
                <p aria-live="polite" className="font-mono text-xs text-text-2">
                  {shots === 0 ? (
                    <>guessing: {pct(1 / N)} &middot; mean amplitude: dashed</>
                  ) : (
                    <>
                      secret key in {counts[key]} of {shots} {shots === 1 ? 'shot' : 'shots'} &middot; last: {bits(last, n)}
                      {last === key ? ', the secret' : ''}
                    </>
                  )}
                </p>
              </div>
            </div>
          </div>

          {/* Readout */}
          <div className="flex flex-col gap-4 text-sm">
            <section>
              <p className="hud-label text-text-3">By number of steps &middot; {N} keys</p>
              <table className="mt-2 w-full font-mono text-xs">
                <tbody>
                  {Array.from({ length: maxSteps + 1 }, (_, k) => (
                    <tr key={k} className={k === now.step && now.phase !== 'oracle' ? 'text-text' : 'text-text-3'}>
                      <td className="py-0.5">
                        {k} {k === 1 ? 'step' : 'steps'}
                      </td>
                      <td className="py-0.5 text-right">{pct(groverSuccess(n, k))}</td>
                      <td className="py-0.5 pl-2 text-right text-quantum-2">{k === best ? 'best' : ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section>
              <p className="hud-label text-text-3">On {hardware.backend.chip}</p>
              <table className="mt-2 w-full font-mono text-xs">
                <thead>
                  <tr className="text-[11px] text-text-3">
                    <th className="pb-1 text-left font-normal">8 keys</th>
                    <th className="pb-1 text-right font-normal">ideal</th>
                    <th className="pb-1 text-right font-normal">noise model</th>
                  </tr>
                </thead>
                <tbody className="text-text">
                  {hardware.runs.map((r) => (
                    <tr key={r.steps}>
                      <td className="py-0.5 text-text-3">
                        {r.steps} {r.steps === 1 ? 'step' : 'steps'}
                      </td>
                      <td className="py-0.5 text-right">{pct(r.ideal[hardware.key]!)}</td>
                      <td className="py-0.5 text-right">{pct(r.onKey)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-2 text-[11px] leading-relaxed text-text-3">
                Secret {bits(hardware.key, hardware.qubits)}, {hardware.shots.toLocaleString('en-US')} shots each, under the noise
                model of IBM&apos;s {hardware.backend.chip} (calibration of {date(hardware.backend.calibrated)}) in Qiskit Aer.
                Guessing finds the key 12.5% of the time, and the oracle&apos;s sign flip is invisible on its own, so landing on{' '}
                {bits(hardware.key, hardware.qubits)} this often takes interference. Unlike Shor on 15, noise alone cannot fake it.
              </p>
              {!atHardware && (
                <button
                  type="button"
                  onClick={() => {
                    setN(hardware.qubits);
                    setKey(hardware.key);
                    setStage(2 * optimalSteps(hardware.qubits));
                  }}
                  className="hud-label mt-2 border border-line px-2 py-1.5 text-text-2 hover:text-text"
                >
                  Use these settings
                </button>
              )}
            </section>
          </div>
        </div>

        <div className="mt-6 grid gap-6 border-t border-line pt-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <figure className="flex flex-col gap-2">
            <img
              src={circuitUrl}
              alt="Qiskit drawing of Grover's search on 3 qubits: Hadamards, then an oracle box for key 101 and a diffuser box, twice, then three measurements."
              className="w-full border border-line"
            />
            <figcaption className="text-xs leading-relaxed text-text-3">
              Drawn by Qiskit: 3 qubits, secret 101, 2 steps. Each oracle box flips the sign of 101; each diffuser reflects
              about the mean. This circuit gives the same probabilities as Qiskit&apos;s grover_operator.
              <QiskitSource files={[GROVER_SCRIPT]} title="the script behind this panel" />
            </figcaption>
          </figure>

          <div className="flex flex-col gap-3 text-sm leading-relaxed text-text-2">
            <p className="hud-label text-text-3">At real key sizes</p>
            <table className="w-full font-mono text-xs">
              <thead>
                <tr className="text-[11px] text-text-3">
                  <th className="pb-1 text-left font-normal">
                    <span className="sr-only">Key size</span>
                  </th>
                  <th className="pb-1 text-right font-normal">keys</th>
                  <th className="pb-1 text-right font-normal">Grover steps</th>
                </tr>
              </thead>
              <tbody className="text-text">
                {[
                  { name: 'This toy', keyBits: 3 },
                  { name: 'AES-128', keyBits: 128 },
                  { name: 'AES-192', keyBits: 192 },
                  { name: 'AES-256', keyBits: 256 },
                ].map((row) => (
                  <tr key={row.name}>
                    <td className="py-0.5 text-text-3">{row.name}</td>
                    <td className="py-0.5 text-right">
                      2<sup>{row.keyBits}</sup>
                    </td>
                    <td className="py-0.5 text-right">
                      {row.keyBits === 3 ? (
                        optimalSteps(3)
                      ) : (
                        <>
                          about 2<sup>{groverExponent(row.keyBits).toFixed(1)}</sup>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p>
              Grover&apos;s steps have to run one after another to get its full speedup, and each step against AES is a whole AES
              circuit, not one gate. NIST&apos;s call for proposals takes about 2<sup>40</sup> gates in a row as what
              envisioned quantum computers might manage in a year. So NIST expects AES-128 to &ldquo;remain secure for decades to
              come&rdquo;, and says applications can keep using AES with 128-, 192- or 256-bit keys.
            </p>
            <p>
              The same attack is NIST&apos;s yardstick for post-quantum security: category 1 means at least as hard as key search
              on AES-128, category 3 on AES-192, category 5 on AES-256. ML-KEM-768, in Rooms 00, 04 and 05, is category 3.
            </p>
            <p className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px]">
              <a href="https://csrc.nist.gov/projects/post-quantum-cryptography/faqs" target="_blank" rel="noreferrer" className={link}>
                NIST PQC FAQ
              </a>
              <a
                href="https://csrc.nist.gov/projects/post-quantum-cryptography/post-quantum-cryptography-standardization/evaluation-criteria/security-(evaluation-criteria)"
                target="_blank"
                rel="noreferrer"
                className={link}
              >
                NIST call for proposals
              </a>
              <a href="https://nvlpubs.nist.gov/nistpubs/fips/nist.fips.203.pdf" target="_blank" rel="noreferrer" className={link}>
                FIPS 203
              </a>
              <a href="https://arxiv.org/abs/quant-ph/9605043" target="_blank" rel="noreferrer" className={link}>
                Grover 1996
              </a>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}