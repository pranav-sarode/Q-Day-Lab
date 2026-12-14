import { useSyncExternalStore } from 'react';

/**
 * Live links between a room's lab and its 3D object further down the same page. The lab publishes what it has just
 * computed, the 3D object draws exactly that, and the 3D object's buttons ask the lab to act (run again, pick a
 * vector, change step). Nothing here is stored or sent anywhere: it lives as long as the page.
 */
function makeStore<T>(initial: T) {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set: (next: T) => {
      value = next;
      for (const listener of listeners) listener();
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

export type ProofLive = {
  /** One entry per NIST test vector, in loadVectors() order: true passed, false failed, null not run yet. */
  results: (boolean | null)[];
  /** The vector whose expected answer was changed on purpose for this run, if any. */
  corrupted: number | null;
  /** How many vectors have run so far. */
  cursor: number;
  running: boolean;
  selected: number | null;
};

export const proofLive = makeStore<ProofLive | null>(null);
export const useProofLive = () => useSyncExternalStore(proofLive.subscribe, proofLive.get, proofLive.get);

type Poly = Uint16Array;

export type KyberLive = {
  /** Key generation: the public matrix A and public key t (both as the lab shows them), the secret s, the noise e. */
  A: Poly[][];
  s: Poly[];
  e: Poly[];
  t: Poly[];
  /** Encapsulation: the ciphertext c = (u, v). */
  u: Poly[];
  v: Poly;
  /** The shared key: Alice's from encapsulation, Bob's from decapsulation (of the tampered c on the flip steps). */
  kAlice: Uint8Array;
  kBob: Uint8Array;
  accepted: boolean;
  /** The lab's step: 0 key generation, 1 encapsulation, 2 decapsulation, 3 flip a bit, 4 implicit rejection, 5 message. */
  step: number;
};

export const kyberLive = makeStore<KyberLive | null>(null);
export const useKyberLive = () => useSyncExternalStore(kyberLive.subscribe, kyberLive.get, kyberLive.get);

/** Requests from a 3D object to the lab above it. */
export const PROOF_RUN = 'qday:proof-run';
export const PROOF_SELECT = 'qday:proof-select';
export const KYBER_STEP = 'qday:kyber-step';
export const KYBER_NEW = 'qday:kyber-new';

export const askLab = {
  proofRun: (tamper: boolean) => window.dispatchEvent(new CustomEvent(PROOF_RUN, { detail: { tamper } })),
  proofSelect: (index: number) => window.dispatchEvent(new CustomEvent(PROOF_SELECT, { detail: index })),
  kyberStep: (step: number) => window.dispatchEvent(new CustomEvent(KYBER_STEP, { detail: step })),
  kyberNewKeys: () => window.dispatchEvent(new Event(KYBER_NEW)),
};

/** One line on the wall's state, for the wall itself and the card beside it. */
export function proofSummary(live: ProofLive | null): { text: string; bad: boolean } {
  if (!live) return { text: 'Waiting for the room above to run.', bad: false };
  const total = live.results.length;
  const passed = live.results.filter((r) => r === true).length;
  const failed = live.results.filter((r) => r === false).length;
  if (live.running) return { text: `Running: ${Math.min(live.cursor, total)} of ${total} checked so far.`, bad: failed > 0 };
  if (failed) return { text: `${passed} of ${total} passed, ${failed} failed.`, bad: true };
  if (passed === total) return { text: `${total} of ${total} passed.`, bad: false };
  return { text: `${passed} of ${total} passed so far.`, bad: false };
}

/** One line on the shared key, for the model and the card beside it. */
export function kyberSummary(live: KyberLive | null): { text: string; bad: boolean } {
  if (!live) return { text: 'Waiting for the lab above.', bad: false };
  const same = live.kAlice.filter((b, i) => b === live.kBob[i]).length;
  if (live.accepted) return { text: `Bob's K equals Alice's: all ${same} of 32 bytes match.`, bad: false };
  return { text: `Bob's check failed, so he returns a different key: ${same} of 32 bytes match (implicit rejection).`, bad: true };
}