/**
 * The qubit playground's engine: a gate-by-gate statevector simulator for 1 to 4 qubits.
 *
 * Amplitudes are exact complex numbers, kept in two Float64Arrays. Qubit q is bit q of the basis-state index, the
 * order Qiskit uses, so for two qubits the state |q1 q0> = |10> is index 2. Every gate has exactly Qiskit's matrix,
 * global phase included, so these amplitudes can be compared with Qiskit's Statevector number for number:
 * quantum/playground_qiskit.py writes Qiskit's answers for random circuits, and
 * packages/quantum/test/circuit-qiskit.test.ts checks this engine against them.
 */

export const MAX_QUBITS = 4;

export type OneQubitGate = 'h' | 'x' | 'y' | 'z' | 's' | 'sdg' | 't' | 'tdg';
export type TwoQubitGate = 'cx' | 'cz' | 'swap';
/** For cx the first qubit is the control. cz and swap treat their two qubits the same way. */
export type Gate = { name: OneQubitGate; target: number } | { name: TwoQubitGate; control: number; target: number };

export type State = { n: number; re: Float64Array; im: Float64Array };

export const ONE_QUBIT_GATES: readonly OneQubitGate[] = ['h', 'x', 'y', 'z', 's', 'sdg', 't', 'tdg'];
export const TWO_QUBIT_GATES: readonly TwoQubitGate[] = ['cx', 'cz', 'swap'];

export const isTwoQubit = (gate: Gate): gate is { name: TwoQubitGate; control: number; target: number } =>
  gate.name === 'cx' || gate.name === 'cz' || gate.name === 'swap';

/** The qubits a gate acts on. */
export const gateQubits = (gate: Gate): number[] => (isTwoQubit(gate) ? [gate.control, gate.target] : [gate.target]);

const R = Math.SQRT1_2;
/** [[a, b], [c, d]] as [a.re, a.im, b.re, b.im, c.re, c.im, d.re, d.im]: Qiskit's matrices. */
const MATRICES: Record<OneQubitGate, readonly number[]> = {
  h: [R, 0, R, 0, R, 0, -R, 0],
  x: [0, 0, 1, 0, 1, 0, 0, 0],
  y: [0, 0, 0, -1, 0, 1, 0, 0],
  z: [1, 0, 0, 0, 0, 0, -1, 0],
  s: [1, 0, 0, 0, 0, 0, 0, 1],
  sdg: [1, 0, 0, 0, 0, 0, 0, -1],
  t: [1, 0, 0, 0, 0, 0, R, R],
  tdg: [1, 0, 0, 0, 0, 0, R, -R],
};

/** |00...0>. */
export function zeroState(n: number): State {
  if (!Number.isInteger(n) || n < 1 || n > MAX_QUBITS) throw new RangeError(`1 to ${MAX_QUBITS} qubits, not ${n}`);
  const re = new Float64Array(2 ** n);
  re[0] = 1;
  return { n, re, im: new Float64Array(2 ** n) };
}

function check(state: State, gate: Gate) {
  const qubits = gateQubits(gate);
  for (const q of qubits) if (!Number.isInteger(q) || q < 0 || q >= state.n) throw new RangeError(`no qubit ${q} in a ${state.n}-qubit state`);
  if (qubits.length === 2 && qubits[0] === qubits[1]) throw new RangeError(`${gate.name} needs two different qubits`);
}

/** Apply one gate in place. */
export function applyGate(state: State, gate: Gate): void {
  check(state, gate);
  const { re, im } = state;
  const size = re.length;
  if (gate.name === 'cx') {
    const c = 1 << gate.control;
    const t = 1 << gate.target;
    for (let i = 0; i < size; i++) {
      if (i & c && !(i & t)) {
        const j = i | t;
        [re[i], re[j]] = [re[j]!, re[i]!];
        [im[i], im[j]] = [im[j]!, im[i]!];
      }
    }
    return;
  }
  if (gate.name === 'cz') {
    const both = (1 << gate.control) | (1 << gate.target);
    for (let i = 0; i < size; i++) {
      if ((i & both) === both) {
        re[i] = -re[i]!;
        im[i] = -im[i]!;
      }
    }
    return;
  }
  if (gate.name === 'swap') {
    const a = 1 << gate.control;
    const b = 1 << gate.target;
    for (let i = 0; i < size; i++) {
      if (i & a && !(i & b)) {
        const j = (i & ~a) | b;
        [re[i], re[j]] = [re[j]!, re[i]!];
        [im[i], im[j]] = [im[j]!, im[i]!];
      }
    }
    return;
  }
  const [ar, ai, br, bi, cr, ci, dr, di] = MATRICES[gate.name] as [number, number, number, number, number, number, number, number];
  const t = 1 << gate.target;
  for (let i = 0; i < size; i++) {
    if (i & t) continue;
    const j = i | t;
    const xr = re[i]!;
    const xi = im[i]!;
    const yr = re[j]!;
    const yi = im[j]!;
    re[i] = ar * xr - ai * xi + br * yr - bi * yi;
    im[i] = ar * xi + ai * xr + br * yi + bi * yr;
    re[j] = cr * xr - ci * xi + dr * yr - di * yi;
    im[j] = cr * xi + ci * xr + dr * yi + di * yr;
  }
}

/** Run gates from |00...0>, in order. */
export function simulate(n: number, gates: readonly Gate[]): State {
  const state = zeroState(n);
  for (const gate of gates) applyGate(state, gate);
  return state;
}

/** The chance of each basis state when every qubit is measured: |amplitude|^2. */
export function stateProbabilities(state: State): Float64Array {
  return state.re.map((r, i) => r * r + state.im[i]! * state.im[i]!);
}

/**
 * The Bloch vector (x, y, z) of one qubit: the expectation values of X, Y and Z in its reduced state. Length 1 means
 * the qubit has a direction of its own; shorter means it is entangled with the others (the whole state is pure).
 */
export function blochVector(state: State, qubit: number): [number, number, number] {
  if (!Number.isInteger(qubit) || qubit < 0 || qubit >= state.n) throw new RangeError(`no qubit ${qubit}`);
  const { re, im } = state;
  const bit = 1 << qubit;
  let p0 = 0;
  let p1 = 0;
  let cr = 0; // rho_01 = sum over the other qubits of a_i * conj(a_j), with j = i with this qubit set to 1
  let ci = 0;
  for (let i = 0; i < re.length; i++) {
    if (i & bit) {
      p1 += re[i]! * re[i]! + im[i]! * im[i]!;
      continue;
    }
    const j = i | bit;
    p0 += re[i]! * re[i]! + im[i]! * im[i]!;
    cr += re[i]! * re[j]! + im[i]! * im[j]!;
    ci += im[i]! * re[j]! - re[i]! * im[j]!;
  }
  return [2 * cr, -2 * ci, p0 - p1];
}

/** Basis-state label in Qiskit's order: qubit 0 is the rightmost bit. */
export const ket = (index: number, n: number) => index.toString(2).padStart(n, '0');

/** Measure every qubit `shots` times: counts per basis state, drawn by inverse-CDF sampling. */
export function sampleCounts(probabilities: ArrayLike<number>, shots: number, random: () => number): number[] {
  const counts = new Array<number>(probabilities.length).fill(0);
  for (let s = 0; s < shots; s++) {
    const u = random();
    let acc = 0;
    let hit = -1;
    for (let i = 0; i < probabilities.length; i++) {
      acc += probabilities[i]!;
      if (u < acc) {
        hit = i;
        break;
      }
    }
    if (hit < 0) for (let i = probabilities.length - 1; i >= 0; i--) if (probabilities[i]! > 0) {
      hit = i;
      break;
    }
    counts[Math.max(0, hit)]!++;
  }
  return counts;
}

/** The same circuit as a Qiskit program: build it, print the exact state, then measure it on Qiskit Aer. */
export function qiskitCode(n: number, gates: readonly Gate[], shots = 1000): string {
  const lines = gates.map((g) => (isTwoQubit(g) ? `qc.${g.name}(${g.control}, ${g.target})` : `qc.${g.name}(${g.target})`));
  return [
    'from qiskit import QuantumCircuit',
    'from qiskit.quantum_info import Statevector',
    'from qiskit_aer import AerSimulator',
    '',
    `qc = QuantumCircuit(${n})`,
    ...(lines.length > 0 ? lines : ['# no gates yet: the state stays |' + '0'.repeat(n) + '>']),
    '',
    'state = Statevector(qc)',
    `print(state.probabilities_dict())  # keys read q${n - 1}...q0, like this page`,
    '',
    `# Measure every qubit, ${shots.toLocaleString('en-US')} times, on Qiskit Aer's simulator:`,
    'qc.measure_all()',
    `print(AerSimulator().run(qc, shots=${shots}).result().get_counts())`,
  ].join('\n');
}