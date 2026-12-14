import { concat } from './hash';

/**
 * Room 00: one message sealed two ways, the way a TLS connection seals it.
 *
 * - Diffie-Hellman only: the AES-256-GCM key comes from a Diffie-Hellman shared secret alone.
 * - Hybrid: the key comes from an ML-KEM shared secret and the same Diffie-Hellman secret, fed together into one key
 *   derivation, like the X25519 + ML-KEM-768 hybrid Chrome uses. Learning the Diffie-Hellman secret alone is then
 *   not enough to derive the key.
 *
 * The key derivation is HKDF-SHA-256 (RFC 5869) with a zero salt; encryption is AES-256-GCM. Both come from the
 * browser's own Web Crypto.
 */
export const SESSION_INFO = 'Q-Day Lab room 00 session key';

export interface Sealed {
  /** A fresh 12-byte AES-GCM nonce. */
  nonce: Uint8Array;
  /** The AES-256-GCM ciphertext, with its 16-byte authentication tag at the end. */
  ciphertext: Uint8Array;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** The copies give Web Crypto plain ArrayBuffer-backed views. */
const aesKey = (key: Uint8Array) =>
  crypto.subtle.importKey('raw', new Uint8Array(key), { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);

/** HKDF-SHA-256 over the secrets, concatenated in the order given: a 32-byte AES-256 key. */
export async function sessionKey(...secrets: Uint8Array[]): Promise<Uint8Array> {
  const ikm = await crypto.subtle.importKey('raw', new Uint8Array(concat(...secrets)), 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: encoder.encode(SESSION_INFO) },
    ikm,
    256,
  );
  return new Uint8Array(bits);
}

/** Encrypt the text under a 32-byte key with a fresh random nonce. */
export async function sealWithKey(key: Uint8Array, text: string): Promise<Sealed> {
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, await aesKey(key), encoder.encode(text)),
  );
  return { nonce, ciphertext };
}

/** The text, or null when AES-GCM's authentication tag rejects the key or the bytes. */
export async function openWithKey(key: Uint8Array, sealed: Sealed): Promise<string | null> {
  try {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: new Uint8Array(sealed.nonce) },
      await aesKey(key),
      new Uint8Array(sealed.ciphertext),
    );
    return decoder.decode(plain);
  } catch {
    return null;
  }
}