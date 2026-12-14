import { decaps, encaps } from './ml-kem';
import type { ParamSet } from './params';

/**
 * Feature B: a quantum-safe messenger, the way ML-KEM is used in practice. Alice encapsulates to Bob's public
 * key and gets a shared 32-byte key K; K becomes an AES-256-GCM key (the browser's own Web Crypto) that encrypts
 * the message. Bob decapsulates to get the same K and decrypts. Flip one bit anywhere and it fails: a changed KEM
 * ciphertext makes Bob's ML-KEM return a different, unrelated key (implicit rejection), and a changed message
 * fails AES-GCM's authentication tag.
 */
export interface SealedMessage {
  /** The ML-KEM ciphertext c: only the holder of dk can turn it back into K. */
  kemCiphertext: Uint8Array;
  /** A fresh 12-byte AES-GCM nonce. */
  nonce: Uint8Array;
  /** The AES-256-GCM ciphertext, with its 16-byte authentication tag at the end. */
  ciphertext: Uint8Array;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** K as a Web Crypto AES-256-GCM key. The copy gives Web Crypto a plain ArrayBuffer-backed view. */
const aesKey = (K: Uint8Array) => crypto.subtle.importKey('raw', new Uint8Array(K), { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);

/** Alice: encapsulate to Bob's encapsulation key, then encrypt the text under the shared key K. */
export async function sealMessage(p: ParamSet, ek: Uint8Array, text: string): Promise<{ sealed: SealedMessage; key: Uint8Array }> {
  const { K, c } = encaps(p, ek);
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, await aesKey(K), encoder.encode(text)),
  );
  return { sealed: { kemCiphertext: c, nonce, ciphertext }, key: K };
}

/**
 * Bob: decapsulate to recover K, then decrypt. `accepted` is false when ML-KEM's re-encryption check rejected the
 * KEM ciphertext; `text` is null when AES-GCM rejects the message (wrong key, or any changed bit).
 */
export async function openMessage(
  p: ParamSet,
  dk: Uint8Array,
  sealed: SealedMessage,
): Promise<{ text: string | null; key: Uint8Array; accepted: boolean }> {
  const { K, accepted } = decaps(p, dk, sealed.kemCiphertext);
  try {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: new Uint8Array(sealed.nonce) },
      await aesKey(K),
      new Uint8Array(sealed.ciphertext),
    );
    return { text: decoder.decode(plain), key: K, accepted };
  } catch {
    return { text: null, key: K, accepted };
  }
}

/** A copy of the bytes with one bit flipped, for the tamper demo. Bit 0 is the lowest bit of byte 0. */
export function flipBit(bytes: Uint8Array, bit: number): Uint8Array {
  const out = Uint8Array.from(bytes);
  out[bit >> 3] ^= 1 << (bit & 7);
  return out;
}