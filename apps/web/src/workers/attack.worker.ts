/**
 * Runs the primal attack off the main thread, so LLL can take seconds without freezing the page. One request per
 * worker: the page terminates the worker to cancel and starts a fresh one for the next run.
 */
import { type AttackResult, makeLwe, primalAttack } from '@qday/attack';

export type AttackRequest =
  | { id: number; kind: 'attack'; n: number; seed: number }
  | { id: number; kind: 'sweep'; ns: number[]; trials: number };

export type AttackMessage =
  | { id: number; kind: 'progress'; swaps: number; reductions: number; ms: number; profile: number[] }
  | { id: number; kind: 'done'; result: AttackResult }
  | { id: number; kind: 'trial'; n: number; trial: number; recovered: boolean; ms: number }
  | { id: number; kind: 'swept' }
  | { id: number; kind: 'error'; message: string };

function post(message: AttackMessage) {
  self.postMessage(message);
}

self.onmessage = (event: MessageEvent<AttackRequest>) => {
  const request = event.data;
  const { id } = request;
  try {
    if (request.kind === 'sweep') {
      // The same instances as the engine's tested sweep(): seed 1000 n + trial, success checked against the planted secret.
      for (const n of request.ns) {
        for (let trial = 0; trial < request.trials; trial++) {
          const instance = makeLwe(n, 1000 * n + trial);
          const result = primalAttack(instance);
          const recovered = result.secret !== null && result.secret.every((v, i) => v === instance.secret[i]);
          post({ id, kind: 'trial', n, trial, recovered, ms: result.milliseconds });
        }
      }
      post({ id, kind: 'swept' });
      return;
    }
    const start = performance.now();
    const instance = makeLwe(request.n, request.seed);
    const result = primalAttack(instance, {
      progressEvery: 250,
      onProgress: (p) =>
        post({ id, kind: 'progress', swaps: p.swaps, reductions: p.reductions, ms: performance.now() - start, profile: Array.from(p.norms) }),
    });
    post({ id, kind: 'done', result });
  } catch (error) {
    post({ id, kind: 'error', message: error instanceof Error ? error.message : String(error) });
  }
};