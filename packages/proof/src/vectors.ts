import {
  PARAM_SETS,
  checkDecapsulationKey,
  checkEncapsulationKey,
  decaps,
  encapsInternal,
  keyGenInternal,
} from '@qday/kyber';
import encapDecapText from '../../kyber/test/vectors/ML-KEM-encapDecap-FIPS203.json?raw';
import keyGenText from '../../kyber/test/vectors/ML-KEM-keyGen-FIPS203.json?raw';

/**
 * NIST's ML-KEM test vectors: ACVP vector set 42 (FIPS 203), the internalProjection.json files from NIST's
 * ACVP-Server repository, copied unchanged. The SHA-256 digests pin these exact bytes.
 */
export const VECTOR_FILES = [
  {
    name: 'ML-KEM-keyGen-FIPS203.json',
    sha256: '1708c2d54d17a53577cd56694c002ef7a6687baaf05d567a077fee770a56d713',
    text: keyGenText,
  },
  {
    name: 'ML-KEM-encapDecap-FIPS203.json',
    sha256: '42d4cf0816c9998fd43259ffd28773944be096a94dff2140346fa3f6de75f055',
    text: encapDecapText,
  },
];

type AcvpTest = {
  tcId: number;
  d?: string;
  z?: string;
  ek?: string;
  dk?: string;
  m?: string;
  c?: string;
  k?: string;
  testPassed?: boolean;
  reason?: string;
};
type AcvpGroup = { tgId: number; parameterSet: string; function?: string; tests: AcvpTest[] };
type AcvpFile = { vsId: number; testGroups: AcvpGroup[] };

export type VectorKind = 'keyGen' | 'encapsulation' | 'decapsulation' | 'encapsulationKeyCheck' | 'decapsulationKeyCheck';
const KINDS: readonly VectorKind[] = ['keyGen', 'encapsulation', 'decapsulation', 'encapsulationKeyCheck', 'decapsulationKeyCheck'];

/** One NIST test case: what it exercises, and NIST's published inputs and expected outputs (hex). */
export interface VectorCase {
  kind: VectorKind;
  parameterSet: string;
  tcId: number;
  /** NIST's label on validation cases, such as "modified ciphertext". */
  reason?: string;
  data: AcvpTest;
}

export interface VectorCheck {
  /** What was compared: ek, dk, c, K, accepted, or the input check's verdict. */
  label: string;
  ok: boolean;
}

export interface VectorResult extends VectorCase {
  passed: boolean;
  checks: VectorCheck[];
}

const fromHex = (h = '') => Uint8Array.from(h.match(/../g) ?? [], (b) => parseInt(b, 16));
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

/** All test cases from both files, in NIST's order. */
export function loadVectors(): VectorCase[] {
  const cases: VectorCase[] = [];
  for (const file of VECTOR_FILES) {
    const parsed = JSON.parse(file.text) as AcvpFile;
    for (const group of parsed.testGroups) {
      const kind = (group.function ?? 'keyGen') as VectorKind;
      if (!KINDS.includes(kind)) throw new Error(`Unexpected ACVP function ${group.function}`);
      for (const t of group.tests) cases.push({ kind, parameterSet: group.parameterSet, tcId: t.tcId, reason: t.reason, data: t });
    }
  }
  return cases;
}

/** Run one case through our ML-KEM and compare every output with NIST's expected value. */
export function runVector(vector: VectorCase): VectorResult {
  const t = vector.data;
  const checks: VectorCheck[] = [];
  const same = (label: string, actual: Uint8Array, expected?: string) =>
    checks.push({ label, ok: hex(actual) === (expected ?? '').toLowerCase() });
  const verdict = (label: string, actual: boolean, expected?: boolean) => checks.push({ label, ok: actual === expected });
  try {
    const p = PARAM_SETS.find((s) => s.name === vector.parameterSet);
    if (!p) throw new Error(`Unknown parameter set ${vector.parameterSet}`);
    switch (vector.kind) {
      case 'keyGen': {
        const out = keyGenInternal(p, fromHex(t.d), fromHex(t.z));
        same('ek', out.ek, t.ek);
        same('dk', out.dk, t.dk);
        break;
      }
      case 'encapsulation': {
        const out = encapsInternal(p, fromHex(t.ek), fromHex(t.m));
        same('c', out.c, t.c);
        same('K', out.K, t.k);
        break;
      }
      case 'decapsulation': {
        const out = decaps(p, fromHex(t.dk), fromHex(t.c));
        same('K', out.K, t.k);
        verdict('accepted', out.accepted, t.testPassed);
        break;
      }
      case 'encapsulationKeyCheck':
        verdict('modulus check', checkEncapsulationKey(p, fromHex(t.ek)), t.testPassed);
        break;
      case 'decapsulationKeyCheck':
        verdict('hash check', checkDecapsulationKey(p, fromHex(t.dk)), t.testPassed);
        break;
    }
  } catch (error) {
    checks.push({ label: `threw: ${error instanceof Error ? error.message : String(error)}`, ok: false });
  }
  return { ...vector, passed: checks.length > 0 && checks.every((c) => c.ok), checks };
}

/** SHA-256 of a text, as lowercase hex, computed by the runtime's own Web Crypto (the browser's, or Node's). */
export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return hex(new Uint8Array(digest));
}

/** Hash both files now and compare with the pinned digests: proof that these are NIST's bytes, unchanged. */
export async function verifyFiles() {
  return Promise.all(
    VECTOR_FILES.map(async (f) => {
      const actual = await sha256Hex(f.text);
      return { name: f.name, expected: f.sha256, actual, ok: actual === f.sha256 };
    }),
  );
}