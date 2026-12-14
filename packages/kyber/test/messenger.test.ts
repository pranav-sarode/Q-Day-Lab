import { describe, expect, it } from 'vitest';
import { flipBit, openMessage, sealMessage } from '../src/messenger';
import { keyGen } from '../src/ml-kem';
import { ML_KEM_768, PARAM_SETS, sizes } from '../src/params';

// "Namaste, Q-Day" with a lock emoji, written as escapes to keep the source ASCII.
const TEXT = '\u0928\u092e\u0938\u094d\u0924\u0947, Q-Day \ud83d\udd10';
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

describe('feature B: ML-KEM + AES-256-GCM messenger', () => {
  it('delivers the message for all three parameter sets, with the same key on both sides', async () => {
    for (const p of PARAM_SETS) {
      const bob = keyGen(p);
      const { sealed, key } = await sealMessage(p, bob.ek, TEXT);
      expect(sealed.kemCiphertext).toHaveLength(sizes(p).ct);
      expect(sealed.ciphertext).toHaveLength(new TextEncoder().encode(TEXT).length + 16);
      const opened = await openMessage(p, bob.dk, sealed);
      expect(opened).toEqual({ text: TEXT, key, accepted: true });
    }
  });

  it('one flipped bit in the KEM ciphertext: implicit rejection gives Bob an unrelated key, so nothing decrypts', async () => {
    const bob = keyGen(ML_KEM_768);
    const { sealed, key } = await sealMessage(ML_KEM_768, bob.ek, TEXT);
    const opened = await openMessage(ML_KEM_768, bob.dk, { ...sealed, kemCiphertext: flipBit(sealed.kemCiphertext, 1234) });
    expect(opened.accepted).toBe(false);
    expect(hex(opened.key)).not.toBe(hex(key));
    expect(opened.text).toBeNull();
  });

  it('one flipped bit in the message or its nonce: same key, but AES-GCM refuses to decrypt', async () => {
    const bob = keyGen(ML_KEM_768);
    const { sealed, key } = await sealMessage(ML_KEM_768, bob.ek, TEXT);
    for (const tampered of [
      { ...sealed, ciphertext: flipBit(sealed.ciphertext, 3) },
      { ...sealed, ciphertext: flipBit(sealed.ciphertext, sealed.ciphertext.length * 8 - 1) },
      { ...sealed, nonce: flipBit(sealed.nonce, 0) },
    ]) {
      const opened = await openMessage(ML_KEM_768, bob.dk, tampered);
      expect(opened.accepted).toBe(true);
      expect(hex(opened.key)).toBe(hex(key));
      expect(opened.text).toBeNull();
    }
  });

  it('flipBit changes exactly one bit and leaves the input alone', () => {
    const input = new Uint8Array([0b1010_0000, 0xff]);
    expect(Array.from(flipBit(input, 0))).toEqual([0b1010_0001, 0xff]);
    expect(Array.from(flipBit(input, 15))).toEqual([0b1010_0000, 0x7f]);
    expect(Array.from(input)).toEqual([0b1010_0000, 0xff]);
  });
});