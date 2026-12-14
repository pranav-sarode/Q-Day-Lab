import { describe, expect, it } from 'vitest';
import { nativeInterop } from '../src/webcrypto';

// Node has shipped ML-KEM in Web Crypto (on OpenSSL 3.5) since v24.7, so on this project's Node 26 the
// interop check must really run. It is skipped only on an older Node.
const [major, minor] = process.versions.node.split('.').map(Number);
const nodeHasMlKem = major > 24 || (major === 24 && minor >= 7);

const ALL_OK = [
  { label: 'same public key from the same seed', ok: true },
  { label: 'built-in encapsulates, ours decapsulates', ok: true },
  { label: 'ours encapsulates, built-in decapsulates', ok: true },
];

describe("feature E: interop with the runtime's built-in ML-KEM-768", () => {
  it.runIf(nodeHasMlKem)("agrees with Node's built-in ML-KEM-768 (OpenSSL) from a fixed and a random seed", async () => {
    for (const seed of [new Uint8Array(64).fill(7), crypto.getRandomValues(new Uint8Array(64))]) {
      const result = await nativeInterop(seed);
      expect(result.supported).toBe(true);
      expect(result.checks).toEqual(ALL_OK);
    }
  });

  it('says "not supported", instead of failing, when the runtime has no ML-KEM', async () => {
    expect(await nativeInterop(new Uint8Array(64), {})).toEqual({ supported: false, checks: [] });
    const refuses = {
      importKey: () => Promise.reject(new Error('Unrecognized algorithm name')),
      exportKey: () => {},
      getPublicKey: () => {},
      encapsulateBits: () => {},
      decapsulateBits: () => {},
    };
    const result = await nativeInterop(new Uint8Array(64), refuses);
    expect(result.supported).toBe(false);
    expect(result.error).toContain('Unrecognized algorithm name');
  });
});