import { useEffect, useMemo, useRef, useState } from 'react';
import {
  type CrossCheck,
  type NativeInterop,
  type VectorCase,
  type VectorKind,
  type VectorResult,
  crossCheck,
  loadVectors,
  nativeInterop,
  runVector,
  verifyFiles,
} from '@qday/proof';
import { Instrument } from '../components/Instrument';
import { FilmLink } from '../learn/FilmLink';
import { PROOF_RUN, PROOF_SELECT, proofLive } from '../learn/live';
import type { Room } from '../rooms';

type Phase = 'idle' | 'hashing' | 'vectors' | 'cross' | 'done';
type FileCheck = Awaited<ReturnType<typeof verifyFiles>>[number];

const PARAMS = ['ML-KEM-512', 'ML-KEM-768', 'ML-KEM-1024'];

const SECTIONS: { kind: VectorKind; title: string; note: string; step: number }[] = [
  { kind: 'keyGen', title: 'Key generation', note: 'ek and dk from the seeds d, z', step: 1 },
  { kind: 'encapsulation', title: 'Encapsulation', note: 'ciphertext c and key K from ek, m', step: 2 },
  { kind: 'decapsulation', title: 'Decapsulation', note: 'K from dk, c; tampered c too', step: 3 },
  { kind: 'encapsulationKeyCheck', title: 'Encapsulation-key check', note: 'the modulus check on ek', step: 4 },
  { kind: 'decapsulationKeyCheck', title: 'Decapsulation-key check', note: 'the hash check on dk', step: 4 },
];

const stepOf = (kind: VectorKind) => SECTIONS.find((s) => s.kind === kind)?.step ?? 1;
const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
const short = (hex: string) => `${hex.slice(0, 8)}\u2026${hex.slice(-4)}`;

/** Change one of NIST's expected answers, so the run has to catch it: a hex digit, or a pass/fail verdict. */
function corrupt(vector: VectorCase): VectorCase {
  const data = { ...vector.data };
  const flip = (hex = '') => (hex[0] === '0' ? '1' : '0') + hex.slice(1);
  if (vector.kind === 'keyGen') data.ek = flip(data.ek);
  else if (vector.kind === 'encapsulation') data.c = flip(data.c);
  else if (vector.kind === 'decapsulation') data.k = flip(data.k);
  else data.testPassed = !data.testPassed;
  return { ...vector, data };
}

export default function ProofRoom({ room }: { room: Room }) {
  const cases = useMemo(() => loadVectors(), []);
  const [phase, setPhase] = useState<Phase>('idle');
  const [results, setResults] = useState<(VectorResult | null)[]>(() => cases.map(() => null));
  const [cursor, setCursor] = useState(-1);
  const [selected, setSelected] = useState<number | null>(null);
  const [files, setFiles] = useState<FileCheck[] | null>(null);
  const [cross, setCross] = useState<CrossCheck[] | null>(null);
  const [native, setNative] = useState<NativeInterop | null>(null);
  const [computeMs, setComputeMs] = useState(0);
  const [live, setLive] = useState(true);
  const [tamper, setTamper] = useState(false);
  const [corrupted, setCorrupted] = useState<number | null>(null);
  const runId = useRef(0);

  async function run(pace: { live: boolean; tamper: boolean }) {
    const id = ++runId.current;
    const alive = () => runId.current === id;
    setResults(cases.map(() => null));
    setFiles(null);
    setCross(null);
    setNative(null);
    setSelected(null);
    setComputeMs(0);
    setCursor(0);
    setPhase('hashing');
    const fileChecks = await verifyFiles();
    if (!alive()) return;
    setFiles(fileChecks);

    const target = pace.tamper ? Math.floor(Math.random() * cases.length) : null;
    setCorrupted(target);
    const plan = cases.map((c, i) => (i === target ? corrupt(c) : c));
    const out: (VectorResult | null)[] = cases.map(() => null);
    let spent = 0;
    let i = 0;
    setPhase('vectors');
    while (i < plan.length) {
      await nextFrame();
      if (!alive()) return;
      const end = Math.min(plan.length, i + (pace.live ? 2 : plan.length));
      for (; i < end; i++) {
        const start = performance.now();
        out[i] = runVector(plan[i]!);
        spent += performance.now() - start;
      }
      setResults(out.slice());
      setCursor(i);
      setComputeMs(spent);
    }

    setPhase('cross');
    await nextFrame();
    const agreement = crossCheck(2);
    if (!alive()) return;
    setCross(agreement);
    const builtIn = await nativeInterop();
    if (!alive()) return;
    setNative(builtIn);
    setPhase('done');
    const firstFailure = out.findIndex((r) => r !== null && !r.passed);
    setSelected(firstFailure >= 0 ? firstFailure : null);
  }

  useEffect(() => {
    void run({ live: true, tamper: false });
    return () => {
      runId.current++;
    };
    // Run once on arrival; the button starts later runs.
  }, []);

  const busy = phase !== 'idle' && phase !== 'done';

  // The 3D wall further down the page draws these results as they come in, red included.
  useEffect(() => {
    proofLive.set({ results: results.map((r) => (r === null ? null : r.passed)), corrupted, cursor, running: busy, selected });
  }, [results, corrupted, cursor, busy, selected]);

  // Its buttons can start a run (with or without a broken answer) or pick a vector for the inspector.
  const runRef = useRef(run);
  runRef.current = run;
  useEffect(() => {
    const onRun = (event: Event) => {
      const broken = Boolean((event as CustomEvent<{ tamper: boolean }>).detail?.tamper);
      setTamper(broken);
      setLive(true);
      void runRef.current({ live: true, tamper: broken });
    };
    const onSelect = (event: Event) => setSelected((event as CustomEvent<number>).detail);
    window.addEventListener(PROOF_RUN, onRun);
    window.addEventListener(PROOF_SELECT, onSelect);
    return () => {
      window.removeEventListener(PROOF_RUN, onRun);
      window.removeEventListener(PROOF_SELECT, onSelect);
    };
  }, []);
  const done = results.filter((r) => r !== null);
  const passed = done.filter((r) => r.passed).length;
  const failed = done.length - passed;
  const activeStep =
    phase === 'cross' || phase === 'done' ? 5 : phase === 'vectors' && cases[cursor] ? stepOf(cases[cursor].kind) : 0;
  const focus = selected ?? (busy && cursor < cases.length ? cursor : null);

  return (
    <main className="flex flex-col lg:min-h-[calc(100dvh_-_var(--chrome-h))]">
      <Instrument
        steps={room.steps}
        edge={room.edge}
        activeStep={activeStep}
        controls={
          <Controls
            busy={busy}
            live={live}
            tamper={tamper}
            onLive={setLive}
            onTamper={setTamper}
            onRun={() => void run({ live, tamper })}
          />
        }
        stage={
          <div className="absolute inset-0 flex flex-col gap-4 overflow-auto p-6">
            <div>
              <p className={`hud-label ${room.accent}`}>Room {room.code}</p>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                <h1 className="font-display text-5xl tracking-tight">{room.name}</h1>
                <FilmLink />
              </div>
              <p className="mt-2 text-sm leading-relaxed text-text-2">
                Every test case NIST publishes for FIPS 203, run live against our ML-KEM. Green means every output matched
                NIST&rsquo;s answer exactly.
              </p>
            </div>
            <div className="flex flex-wrap gap-x-8 gap-y-4">
              {[SECTIONS.slice(0, 2), SECTIONS.slice(2)].map((column, c) => (
                <div key={column[0]!.kind} className={`flex flex-col gap-4 ${c === 1 ? 'w-56' : ''}`}>
                  {column.map((section) => (
                    <GridSection
                      key={section.kind}
                      section={section}
                      cases={cases}
                      results={results}
                      cursor={busy && phase === 'vectors' ? cursor : -1}
                      selected={selected}
                      onSelect={setSelected}
                    />
                  ))}
                </div>
              ))}
            </div>
            <Inspector
              vector={focus === null ? null : (cases[focus] ?? null)}
              result={focus === null ? null : (results[focus] ?? null)}
              corrupted={focus !== null && focus === corrupted}
            />
          </div>
        }
        readout={
          <Readout
            phase={phase}
            total={cases.length}
            passed={passed}
            failed={failed}
            computeMs={computeMs}
            files={files}
            cross={cross}
            native={native}
          />
        }
      />
    </main>
  );
}

function GridSection(props: {
  section: (typeof SECTIONS)[number];
  cases: VectorCase[];
  results: (VectorResult | null)[];
  cursor: number;
  selected: number | null;
  onSelect: (index: number) => void;
}) {
  const { section, cases, results, cursor, selected, onSelect } = props;
  return (
    <section>
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h2 className="hud-label text-text">{section.title}</h2>
        <span className="font-mono text-[11px] text-text-3">{section.note}</span>
      </div>
      <div className="mt-1.5 flex flex-col gap-1">
        {PARAMS.map((param) => (
          <div key={param} className="flex items-center gap-3">
            <span className="w-10 shrink-0 font-mono text-[11px] text-text-3">{param.slice(7)}</span>
            <div className="flex gap-1">
              {cases.map((c, i) =>
                c.kind === section.kind && c.parameterSet === param ? (
                  <Cell
                    key={i}
                    vector={c}
                    result={results[i] ?? null}
                    running={i === cursor}
                    selected={i === selected}
                    onSelect={() => onSelect(i)}
                  />
                ) : null,
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function Cell(props: {
  vector: VectorCase;
  result: VectorResult | null;
  running: boolean;
  selected: boolean;
  onSelect: () => void;
}) {
  const { vector, result, running, selected, onSelect } = props;
  const state = result === null ? (running ? 'border-quantum-2 bg-quantum-2/40' : 'border-line') : result.passed ? 'border-pass bg-pass/85' : 'border-break bg-break';
  const verdict = result === null ? 'not run yet' : result.passed ? 'passed' : 'FAILED';
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-label={`${vector.parameterSet} ${vector.kind} test ${vector.tcId}: ${verdict}`}
      title={`tcId ${vector.tcId} \u00b7 ${vector.parameterSet} \u00b7 ${verdict}`}
      className={`size-3 border transition-colors duration-300 ${state} ${selected ? 'outline outline-1 outline-offset-2 outline-text' : ''}`}
    />
  );
}

function Inspector(props: { vector: VectorCase | null; result: VectorResult | null; corrupted: boolean }) {
  const { vector, result, corrupted } = props;
  return (
    <div className="mt-auto border-t border-line pt-3 font-mono text-xs text-text-2">
      {vector ? (
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <span className="hud-label text-text-3">Case</span>
          <span className="text-text">
            tcId {vector.tcId} &middot; {vector.parameterSet} &middot; {vector.kind}
          </span>
          {vector.reason && <span className="text-text-3">NIST: &ldquo;{vector.reason}&rdquo;</span>}
          {result ? (
            result.checks.map((check) => (
              <span key={check.label} className={check.ok ? 'text-pass' : 'text-break'}>
                {check.label} {check.ok ? '\u2713' : '\u2717'}
              </span>
            ))
          ) : (
            <span className="text-text-3">running&hellip;</span>
          )}
          {corrupted && <span className="text-break">this answer was changed on purpose, so it must fail</span>}
        </div>
      ) : (
        <span className="text-text-3">Click any square to see what it checked.</span>
      )}
      <p className="mt-2 text-[11px] text-text-3">
        Not a FIPS 140-3 validation &middot; a teaching implementation, not hardened against side channels.
      </p>
    </div>
  );
}

function Controls(props: {
  busy: boolean;
  live: boolean;
  tamper: boolean;
  onLive: (live: boolean) => void;
  onTamper: (tamper: boolean) => void;
  onRun: () => void;
}) {
  const { busy, live, tamper, onLive, onTamper, onRun } = props;
  return (
    <div className="flex flex-col gap-5 text-sm">
      <button
        type="button"
        onClick={onRun}
        disabled={busy}
        className="hud-label border border-pass/60 bg-pass/10 px-3 py-2.5 text-pass transition-colors hover:bg-pass/20 disabled:cursor-wait disabled:opacity-50"
      >
        {busy ? 'Running\u2026' : 'Run all 240 again'}
      </button>

      <fieldset className="flex flex-col gap-2">
        <legend className="hud-label mb-2 text-text-3">Pace</legend>
        <div className="grid grid-cols-2 border border-line">
          {[true, false].map((value) => (
            <button
              key={String(value)}
              type="button"
              onClick={() => onLive(value)}
              aria-pressed={live === value}
              className={`hud-label px-2 py-1.5 ${live === value ? 'bg-elevated text-text' : 'text-text-3 hover:text-text-2'}`}
            >
              {value ? 'Live' : 'Instant'}
            </button>
          ))}
        </div>
      </fieldset>

      <label className="flex cursor-pointer items-start gap-3">
        <input type="checkbox" checked={tamper} onChange={(e) => onTamper(e.target.checked)} className="mt-0.5 accent-break" />
        <span>
          <span className="block text-text">Change one of NIST&rsquo;s answers</span>
          <span className="mt-1 block text-xs leading-relaxed text-text-3">
            One wrong hex digit (or flipped verdict) in the next run. A real checker turns that square red.
          </span>
        </span>
      </label>

      <div className="flex flex-col gap-2 text-xs text-text-3">
        <p className="hud-label">Legend</p>
        <p className="flex items-center gap-2">
          <span className="size-3 border border-pass bg-pass/85" /> every output matched NIST
        </p>
        <p className="flex items-center gap-2">
          <span className="size-3 border border-break bg-break" /> an output differed
        </p>
        <p className="flex items-center gap-2">
          <span className="size-3 border border-line" /> not run yet
        </p>
      </div>

      <p className="text-xs leading-relaxed text-text-3">
        Source: NIST ACVP vector set 42 (FIPS 203), from NIST&rsquo;s ACVP-Server repository, unchanged.
      </p>
    </div>
  );
}

function Readout(props: {
  phase: Phase;
  total: number;
  passed: number;
  failed: number;
  computeMs: number;
  files: FileCheck[] | null;
  cross: CrossCheck[] | null;
  native: NativeInterop | null;
}) {
  const { phase, total, passed, failed, computeMs, files, cross, native } = props;
  const agree = cross?.filter((c) => c.ok).length ?? 0;
  const nativeAgree = native?.checks.filter((c) => c.ok).length ?? 0;
  return (
    <div className="flex flex-col gap-4 text-sm">
      <section>
        <p className="hud-label text-text-3">NIST vectors</p>
        <p className="mt-2 font-display text-5xl leading-none tracking-tight">
          <span className={failed > 0 ? 'text-break' : 'text-text'}>{passed}</span>
          <span className="text-text-3">/{total}</span>
        </p>
        {failed > 0 && <p className="mt-2 font-mono text-xs text-break">{failed} failed</p>}
        <p className="mt-2 font-mono text-xs text-text-2">{computeMs.toFixed(0)} ms compute, in this browser</p>
      </section>

      <section>
        <p className="hud-label text-text-3">Files &middot; SHA-256 now</p>
        {files ? (
          <ul className="mt-2 flex flex-col gap-2 font-mono text-xs">
            {files.map((f) => (
              <li key={f.name}>
                <span className="block text-text-2">{f.name.replace('ML-KEM-', '').replace('-FIPS203.json', '')}</span>
                <span className={f.ok ? 'text-pass' : 'text-break'}>
                  {short(f.actual)} {f.ok ? '\u2713 unchanged' : '\u2717 differs'}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 font-mono text-xs text-text-3">hashing&hellip;</p>
        )}
      </section>

      <section>
        <p className="hud-label text-text-3">Independent implementation</p>
        {cross ? (
          <>
            <p className="mt-2 font-mono text-xs">
              <span className={agree === cross.length ? 'text-pass' : 'text-break'}>
                {agree}/{cross.length} agree
              </span>{' '}
              <span className="text-text-2">with noble (@noble/post-quantum)</span>
            </p>
            <p className="mt-1 text-xs leading-relaxed text-text-3">
              Same keys, byte for byte, and each opens the other&rsquo;s ciphertexts.
            </p>
          </>
        ) : (
          <p className="mt-2 font-mono text-xs text-text-3">{phase === 'cross' ? 'checking\u2026' : 'after the vectors'}</p>
        )}
      </section>

      <section>
        <p className="hud-label text-text-3">Built into this browser</p>
        {native === null ? (
          <p className="mt-2 font-mono text-xs text-text-3">{phase === 'cross' ? 'checking\u2026' : 'after the vectors'}</p>
        ) : native.supported ? (
          <>
            <p className="mt-2 font-mono text-xs">
              <span className={nativeAgree === native.checks.length ? 'text-pass' : 'text-break'}>
                {nativeAgree}/{native.checks.length} agree
              </span>{' '}
              <span className="text-text-2">with its own ML-KEM-768</span>
            </p>
            <ul className="mt-1 flex flex-col gap-0.5 text-xs text-text-3">
              {native.checks.map((c) => (
                <li key={c.label} className={c.ok ? '' : 'text-break'}>
                  {c.ok ? '\u2713' : '\u2717'} {c.label}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="mt-2 text-xs leading-relaxed text-text-3">
            This browser has no built-in ML-KEM-768 yet (Chrome 155 and later do), so there is nothing to compare
            against here, and nothing is claimed.
          </p>
        )}
      </section>

    </div>
  );
}