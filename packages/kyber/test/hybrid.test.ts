import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { describe, expect, it } from 'vitest';
import { SESSION_INFO, openWithKey, sealWithKey, sessionKey } from '../src/hybrid';
import { decaps, encaps, keyGen } from '../src/ml-kem';
import { ML_KEM_768 } from '../src/params';

const TEXT = 'Project Kestrel: the board approved the merger. Secret until 2050.';
/** A toy Diffie-Hellman shared secret, 4 bytes, as room 00 feeds it to the key derivation. */
const DH = Uint8Array.of(0x9c, 0x1f, 0x04, 0x7e);
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

describe('room 00: sealing a message with and without ML-KEM', () => {
  it('derives keys with HKDF-SHA-256, matching an independent implementation (noble)', async () => {
    const K = crypto.getRandomValues(new Uint8Array(32));
    const info = new TextEncoder().encode(SESSION_INFO);
    for (const parts of [[DH], [K, DH]]) {
      const ikm = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
      let o = 0;
      for (const p of parts) {
        ikm.set(p, o);
        o += p.length;
      }
      expect(hex(await sessionKey(...parts))).toBe(hex(hkdf(sha256, ikm, new Uint8Array(32), info, 32)));
    }
  });

  it('Diffie-Hellman only: the Diffie-Hellman secret alone opens the message', async () => {
    const sealed = await sealWithKey(await sessionKey(DH), TEXT);
    expect(sealed.nonce).toHaveLength(12);
    expect(sealed.ciphertext).toHaveLength(new TextEncoder().encode(TEXT).length + 16);
    expect(await openWithKey(await sessionKey(DH), sealed)).toBe(TEXT);
  });

  it('hybrid: Bob opens it, but the Diffie-Hellman secret without the ML-KEM secret does not', async () => {
    const bob = keyGen(ML_KEM_768);
    const { K, c } = encaps(ML_KEM_768, bob.ek);
    const sealed = await sealWithKey(await sessionKey(K, DH), TEXT);
    // Bob recovers K from the KEM ciphertext with his decapsulation key.
    expect(await openWithKey(await sessionKey(decaps(ML_KEM_768, bob.dk, c).K, DH), sealed)).toBe(TEXT);
    // An attacker who has the Diffie-Hellman secret, but not K.
    expect(await openWithKey(await sessionKey(DH), sealed)).toBeNull();
    expect(await openWithKey(await sessionKey(new Uint8Array(32), DH), sealed)).toBeNull();
    for (let t = 0; t < 5; t++) {
      const guess = crypto.getRandomValues(new Uint8Array(32));
      expect(await openWithKey(await sessionKey(guess, DH), sealed)).toBeNull();
    }
  });
});