import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';
import type { SealedMessage } from './messenger';

/**
 * Feature G: who sent it. ML-KEM keeps the message secret, but anyone can encapsulate to Bob's public key, so on its
 * own it cannot say who the sender was. Alice signs everything she puts on the wire with ML-DSA-65 (FIPS 204), and
 * Bob checks the signature against Alice's public key before he trusts the message. The signatures come from noble
 * (@noble/post-quantum), not from this project's own code. Bob still has to know Alice's real public key; in practice
 * a certificate tells him.
 */

/** ML-DSA-65 sizes in bytes (FIPS 204, Table 2). */
export const DSA_SIZES = { publicKey: 1952, secretKey: 4032, signature: 3309 } as const;

/** FIPS 204 lets the signer bind a context string, so a signature made here means nothing anywhere else. */
export const SIGNATURE_CONTEXT = new TextEncoder().encode('Q-Day Lab messenger');

export interface SigningKeys {
  publicKey: Uint8Array;
  secretKey: Uint8Array;
}

export interface SignedMessage extends SealedMessage {
  /** ML-DSA-65 signature over the transcript of everything above. */
  signature: Uint8Array;
}

/** A fresh ML-DSA-65 key pair, or a fixed one from a 32-byte seed. */
export function signingKeys(seed?: Uint8Array): SigningKeys {
  return ml_dsa65.keygen(seed);
}

/** Everything Bob receives, as one byte string: each field with a 4-byte length in front, so no field can bleed into the next. */
export function transcript(m: SealedMessage): Uint8Array {
  const parts = [m.kemCiphertext, m.nonce, m.ciphertext];
  const out = new Uint8Array(parts.reduce((n, p) => n + 4 + p.length, 0));
  const view = new DataView(out.buffer);
  let at = 0;
  for (const p of parts) {
    view.setUint32(at, p.length);
    out.set(p, at + 4);
    at += 4 + p.length;
  }
  return out;
}

/** Alice: sign the sealed message with her secret key. */
export function signMessage(sealed: SealedMessage, keys: SigningKeys): SignedMessage {
  return { ...sealed, signature: ml_dsa65.sign(transcript(sealed), keys.secretKey, { context: SIGNATURE_CONTEXT }) };
}

/** Bob: true only if this exact message was signed by the holder of the secret key behind `publicKey`. */
export function verifySender(message: SignedMessage, publicKey: Uint8Array): boolean {
  try {
    return ml_dsa65.verify(message.signature, transcript(message), publicKey, { context: SIGNATURE_CONTEXT });
  } catch {
    return false;
  }
}