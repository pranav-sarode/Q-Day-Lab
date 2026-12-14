import { ml_kem1024, ml_kem512, ml_kem768 } from '@noble/post-quantum/ml-kem.js';
import { PARAM_SETS, concat, decapsInternal, encapsInternal, keyGenInternal } from '@qday/kyber';

const NOBLE = { 'ML-KEM-512': ml_kem512, 'ML-KEM-768': ml_kem768, 'ML-KEM-1024': ml_kem1024 } as const;

export interface CrossCheck {
  parameterSet: string;
  round: number;
  /** "same keys", "noble encaps, our decaps" or "our encaps, noble decaps". */
  label: string;
  ok: boolean;
}

const equal = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * Our ML-KEM against noble's (@noble/post-quantum), an independent open-source implementation, on the same
 * random inputs. Keys must match byte for byte, and each side must open the other's ciphertexts to the same key.
 */
export function crossCheck(
  rounds: number,
  random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n)),
): CrossCheck[] {
  const results: CrossCheck[] = [];
  for (const p of PARAM_SETS) {
    const noble = NOBLE[p.name as keyof typeof NOBLE];
    for (let round = 0; round < rounds; round++) {
      const d = random(32);
      const z = random(32);
      const ours = keyGenInternal(p, d, z);
      const theirs = noble.keygen(concat(d, z));
      const add = (label: string, ok: boolean) => results.push({ parameterSet: p.name, round, label, ok });
      add('same keys', equal(ours.ek, theirs.publicKey) && equal(ours.dk, theirs.secretKey));
      const sent = noble.encapsulate(ours.ek, random(32));
      add('noble encaps, our decaps', equal(decapsInternal(p, ours.dk, sent.cipherText).K, sent.sharedSecret));
      const m = random(32);
      const mine = encapsInternal(p, ours.ek, m);
      add(
        'our encaps, noble decaps',
        equal(noble.decapsulate(mine.c, theirs.secretKey), mine.K) && equal(noble.encapsulate(ours.ek, m).cipherText, mine.c),
      );
    }
  }
  return results;
}