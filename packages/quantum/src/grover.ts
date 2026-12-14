/**
 * Grover's search, exactly, on n qubits: N = 2^n possible keys, one of them secret.
 *
 * Every amplitude stays real, so the state is just N numbers. It starts uniform, 1/sqrt(N) each. One Grover step is
 * the oracle, which flips the sign of the secret key's amplitude, then the diffusion, which reflects every amplitude
 * about their mean (a -> 2 * mean - a). After k steps the secret key has probability sin^2((2k + 1) theta), with
 * sin(theta) = 1/sqrt(N), so it climbs to nearly 1 after about (pi / 4) sqrt(N) steps and then falls again.
 */

export type GroverPhase = 'start' | 'oracle' | 'diffuse';
export type GroverStage = { step: number; phase: GroverPhase; amplitudes: Float64Array };

function check(n: number, key: number, steps: number) {
  if (!Number.isInteger(n) || n < 1 || n > 16) throw new RangeError(`n must be an integer from 1 to 16, got ${n}`);
  if (!Number.isInteger(key) || key < 0 || key >= 2 ** n) throw new RangeError(`key must be in [0, ${2 ** n}), got ${key}`);
  if (!Number.isInteger(steps) || steps < 0) throw new RangeError(`steps must be a non-negative integer, got ${steps}`);
}

/** The state after every half-step: the start, then the oracle and the diffusion of each step in turn. */
export function groverStages(n: number, key: number, steps: number): GroverStage[] {
  check(n, key, steps);
  const N = 2 ** n;
  const a = new Float64Array(N).fill(1 / Math.sqrt(N));
  const stages: GroverStage[] = [{ step: 0, phase: 'start', amplitudes: a.slice() }];
  for (let step = 1; step <= steps; step++) {
    a[key] = -a[key]!;
    stages.push({ step, phase: 'oracle', amplitudes: a.slice() });
    let mean = 0;
    for (let i = 0; i < N; i++) mean += a[i]!;
    mean /= N;
    for (let i = 0; i < N; i++) a[i] = 2 * mean - a[i]!;
    stages.push({ step, phase: 'diffuse', amplitudes: a.slice() });
  }
  return stages;
}

/** The probability of measuring each key after the given number of whole steps. */
export function groverProbabilities(n: number, key: number, steps: number): Float64Array {
  const stages = groverStages(n, key, steps);
  return stages[stages.length - 1]!.amplitudes.map((v) => v * v);
}

/** The secret key's probability after k steps, from the closed form sin^2((2k + 1) theta). */
export function groverSuccess(n: number, steps: number): number {
  const theta = Math.asin(1 / Math.sqrt(2 ** n));
  return Math.sin((2 * steps + 1) * theta) ** 2;
}

/** The number of steps that gives the best chance: floor(pi / (4 theta)), about (pi / 4) sqrt(N). */
export function optimalSteps(n: number): number {
  return Math.floor(Math.PI / (4 * Math.asin(1 / Math.sqrt(2 ** n))));
}