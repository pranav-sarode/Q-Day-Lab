import { describe, expect, it } from 'vitest';
import { flipBit, openMessage, sealMessage } from '../src/messenger';
import { keyGen } from '../src/ml-kem';
import { ML_KEM_768 } from '../src/params';
import { DSA_SIZES, type SignedMessage, signMessage, signingKeys, transcript, verifySender } from '../src/signature';

const P = ML_KEM_768;

describe('feature G: ML-DSA-65 signatures on the messenger', () => {
  it('has the FIPS 204 sizes for ML-DSA-65', async () => {
    const alice = signingKeys();
    expect(alice.publicKey).toHaveLength(DSA_SIZES.publicKey);
    expect(alice.secretKey).toHaveLength(DSA_SIZES.secretKey);
    const bob = keyGen(P);
    const signed = signMessage((await sealMessage(P, bob.ek, 'hi')).sealed, alice);
    expect(signed.signature).toHaveLength(DSA_SIZES.signature);
  });

  it("Alice's signed message verifies under her public key, and Bob still decrypts it", async () => {
    const alice = signingKeys();
    const bob = keyGen(P);
    const { sealed } = await sealMessage(P, bob.ek, 'Meet at the lab at 9.');
    const signed = signMessage(sealed, alice);
    expect(verifySender(signed, alice.publicKey)).toBe(true);
    expect((await openMessage(P, bob.dk, signed)).text).toBe('Meet at the lab at 9.');
  });

  it('one flipped bit anywhere, in c, the nonce, the message or the signature, breaks the signature', async () => {
    const alice = signingKeys();
    const bob = keyGen(P);
    const signed = signMessage((await sealMessage(P, bob.ek, 'Meet at the lab at 9.')).sealed, alice);
    const tampered: SignedMessage[] = [
      { ...signed, kemCiphertext: flipBit(signed.kemCiphertext, 1234) },
      { ...signed, nonce: flipBit(signed.nonce, 0) },
      { ...signed, ciphertext: flipBit(signed.ciphertext, 3) },
      { ...signed, signature: flipBit(signed.signature, 100) },
      { ...signed, signature: flipBit(signed.signature, signed.signature.length * 8 - 1) },
    ];
    for (const t of tampered) expect(verifySender(t, alice.publicKey)).toBe(false);
  });

  it("Mallory can encrypt to Bob too, and her message decrypts fine, but it does not verify as Alice's", async () => {
    const alice = signingKeys();
    const mallory = signingKeys();
    const bob = keyGen(P);
    const fake = signMessage((await sealMessage(P, bob.ek, 'Change of plan: send me the keys.')).sealed, mallory);
    // ML-KEM alone cannot tell: Bob decrypts it without complaint.
    expect((await openMessage(P, bob.dk, fake)).text).toBe('Change of plan: send me the keys.');
    // The signature can: it is Mallory's, not Alice's.
    expect(verifySender(fake, alice.publicKey)).toBe(false);
    expect(verifySender(fake, mallory.publicKey)).toBe(true);
  });

  it("Mallory cannot reuse Alice's real signature on a message of her own", async () => {
    const alice = signingKeys();
    const bob = keyGen(P);
    const real = signMessage((await sealMessage(P, bob.ek, 'Meet at the lab at 9.')).sealed, alice);
    const { sealed } = await sealMessage(P, bob.ek, 'Meet at the lab at 9.');
    expect(verifySender({ ...sealed, signature: real.signature }, alice.publicKey)).toBe(false);
  });

  it('the transcript length-prefixes every field, and the same seed gives the same keys', () => {
    const t = transcript({ kemCiphertext: new Uint8Array([1, 2]), nonce: new Uint8Array([3]), ciphertext: new Uint8Array([]) });
    expect(Array.from(t)).toEqual([0, 0, 0, 2, 1, 2, 0, 0, 0, 1, 3, 0, 0, 0, 0]);
    const seed = new Uint8Array(32).fill(7);
    expect(Array.from(signingKeys(seed).publicKey)).toEqual(Array.from(signingKeys(seed).publicKey));
  });
});