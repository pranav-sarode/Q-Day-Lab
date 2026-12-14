import { ML_KEM_768, decaps, encaps, keyGenInternal } from '@qday/kyber';

type Algorithm = { name: string };

/**
 * The Web Crypto calls ML-KEM needs, from the WICG draft "Modern Algorithms in the Web Cryptography API".
 * TypeScript's DOM types do not include them yet, so they are typed here; keys stay opaque.
 */
interface KemSubtle {
  importKey(format: 'raw-seed', keyData: Uint8Array, algorithm: Algorithm, extractable: boolean, usages: string[]): Promise<unknown>;
  exportKey(format: 'raw-public', key: unknown): Promise<ArrayBuffer>;
  getPublicKey(privateKey: unknown, usages: string[]): Promise<unknown>;
  encapsulateBits(algorithm: Algorithm, publicKey: unknown): Promise<{ ciphertext: ArrayBuffer; sharedKey: ArrayBuffer }>;
  decapsulateBits(algorithm: Algorithm, privateKey: unknown, ciphertext: Uint8Array): Promise<ArrayBuffer>;
}

const ALGORITHM: Algorithm = { name: 'ML-KEM-768' };
const METHODS = ['importKey', 'exportKey', 'getPublicKey', 'encapsulateBits', 'decapsulateBits'];

export interface NativeCheck {
  label: string;
  ok: boolean;
}

export interface NativeInterop {
  /** False when this runtime has no built-in ML-KEM-768: then nothing ran, and nothing is claimed. */
  supported: boolean;
  checks: NativeCheck[];
  /** What the runtime said when it refused or failed. */
  error?: string;
}

const equal = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);
const describe = (error: unknown) => (error instanceof Error ? `${error.name}: ${error.message}` : String(error));

/**
 * Feature E: our ML-KEM-768 against the runtime's built-in one (in Chrome, Google's BoringSSL; in Node, OpenSSL).
 * Both start from the same 64-byte seed d || z. Then:
 * 1. both derive the same public key, byte for byte;
 * 2. the built-in one encapsulates and ours decapsulates to the same 32-byte key;
 * 3. ours encapsulates and the built-in one decapsulates to the same key.
 */
export async function nativeInterop(
  seed: Uint8Array = crypto.getRandomValues(new Uint8Array(64)),
  runtime: unknown = globalThis.crypto?.subtle,
): Promise<NativeInterop> {
  const api = runtime as Record<string, unknown> | undefined;
  if (!api || !METHODS.every((m) => typeof api[m] === 'function')) return { supported: false, checks: [] };
  const subtle = runtime as KemSubtle;
  let privateKey: unknown;
  try {
    privateKey = await subtle.importKey('raw-seed', seed, ALGORITHM, false, ['decapsulateBits']);
  } catch (error) {
    return { supported: false, checks: [], error: describe(error) };
  }
  const checks: NativeCheck[] = [];
  try {
    const ours = keyGenInternal(ML_KEM_768, seed.subarray(0, 32), seed.subarray(32, 64));
    const publicKey = await subtle.getPublicKey(privateKey, ['encapsulateBits']);
    const theirEk = new Uint8Array(await subtle.exportKey('raw-public', publicKey));
    checks.push({ label: 'same public key from the same seed', ok: equal(ours.ek, theirEk) });
    const sent = await subtle.encapsulateBits(ALGORITHM, publicKey);
    const opened = decaps(ML_KEM_768, ours.dk, new Uint8Array(sent.ciphertext));
    checks.push({ label: 'built-in encapsulates, ours decapsulates', ok: equal(opened.K, new Uint8Array(sent.sharedKey)) });
    const mine = encaps(ML_KEM_768, ours.ek);
    const theirs = new Uint8Array(await subtle.decapsulateBits(ALGORITHM, privateKey, mine.c));
    checks.push({ label: 'ours encapsulates, built-in decapsulates', ok: equal(theirs, mine.K) });
  } catch (error) {
    return { supported: true, checks: [...checks, { label: describe(error), ok: false }], error: describe(error) };
  }
  return { supported: true, checks };
}