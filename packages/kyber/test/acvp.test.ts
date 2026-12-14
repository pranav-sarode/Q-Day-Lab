import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkDecapsulationKey, checkEncapsulationKey, decaps, encapsInternal, keyGenInternal } from '../src/ml-kem';
import { PARAM_SETS } from '../src/params';

// NIST ACVP vector set 42 (FIPS 203): the ML-KEM-keyGen-FIPS203 and ML-KEM-encapDecap-FIPS203
// internalProjection.json files, copied unchanged. The SHA-256 test below proves that.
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

const FILES = {
  keyGen: { name: 'ML-KEM-keyGen-FIPS203.json', sha256: '1708c2d54d17a53577cd56694c002ef7a6687baaf05d567a077fee770a56d713' },
  encapDecap: { name: 'ML-KEM-encapDecap-FIPS203.json', sha256: '42d4cf0816c9998fd43259ffd28773944be096a94dff2140346fa3f6de75f055' },
};

const raw = (name: string) => readFileSync(new URL(`./vectors/${name}`, import.meta.url));
const keyGenRaw = raw(FILES.keyGen.name);
const encapDecapRaw = raw(FILES.encapDecap.name);
const keyGenFile = JSON.parse(keyGenRaw.toString('utf8')) as AcvpFile;
const encapDecapFile = JSON.parse(encapDecapRaw.toString('utf8')) as AcvpFile;

const fromHex = (h: string) => Uint8Array.from(h.match(/../g) ?? [], (b) => parseInt(b, 16));
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const sha256 = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

function paramsFor(name: string) {
  const p = PARAM_SETS.find((s) => s.name === name);
  if (!p) throw new Error(`Unknown parameter set ${name}`);
  return p;
}

describe('NIST ACVP vector set 42 (FIPS 203)', () => {
  it("uses byte-identical copies of NIST's files", () => {
    expect(sha256(keyGenRaw)).toBe(FILES.keyGen.sha256);
    expect(sha256(encapDecapRaw)).toBe(FILES.encapDecap.sha256);
  });

  it('contains all 240 test cases', () => {
    const count = (f: AcvpFile) => f.testGroups.reduce((n, g) => n + g.tests.length, 0);
    expect(count(keyGenFile) + count(encapDecapFile)).toBe(240);
  });

  describe('keyGen', () => {
    for (const g of keyGenFile.testGroups) {
      const p = paramsFor(g.parameterSet);
      for (const t of g.tests) {
        it(`${g.parameterSet} tcId ${t.tcId}`, () => {
          const out = keyGenInternal(p, fromHex(t.d!), fromHex(t.z!));
          expect(hex(out.ek)).toBe(t.ek!.toLowerCase());
          expect(hex(out.dk)).toBe(t.dk!.toLowerCase());
        });
      }
    }
  });

  describe('encapDecap', () => {
    for (const g of encapDecapFile.testGroups) {
      const p = paramsFor(g.parameterSet);
      for (const t of g.tests) {
        const label = `${g.function} ${g.parameterSet} tcId ${t.tcId}${t.reason ? ` (${t.reason})` : ''}`;
        it(label, () => {
          switch (g.function) {
            case 'encapsulation': {
              const out = encapsInternal(p, fromHex(t.ek!), fromHex(t.m!));
              expect(hex(out.c)).toBe(t.c!.toLowerCase());
              expect(hex(out.K)).toBe(t.k!.toLowerCase());
              break;
            }
            case 'decapsulation': {
              const out = decaps(p, fromHex(t.dk!), fromHex(t.c!));
              expect(hex(out.K)).toBe(t.k!.toLowerCase());
              expect(out.accepted).toBe(t.testPassed);
              break;
            }
            case 'decapsulationKeyCheck':
              expect(checkDecapsulationKey(p, fromHex(t.dk!))).toBe(t.testPassed);
              break;
            case 'encapsulationKeyCheck':
              expect(checkEncapsulationKey(p, fromHex(t.ek!))).toBe(t.testPassed);
              break;
            default:
              throw new Error(`Unexpected ACVP function ${g.function}`);
          }
        });
      }
    }
  });
});