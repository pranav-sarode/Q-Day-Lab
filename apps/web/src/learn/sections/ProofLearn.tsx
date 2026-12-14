import { useMemo, useState } from 'react';
import { type VectorCase, loadVectors, runVector } from '@qday/proof';
import { C, mono, seg } from '../anim';
import { chapterById, labHref } from '../chapters';
import type { FilmClip } from '../Film';
import { Challenge, LearnSection, Leveled, Predict, Quiz, RealVsToy, StoryCard } from '../kit';
import { type FilmSceneProps, Scene } from '../Scene';
import { ShowMe } from '../ShowMe';
import { Term } from '../Term';

/* ---------- 1. The answer key ---------- */

/** NIST's 240 cases in order: 75 key generations, 75 encapsulations, 30 decapsulations, 60 key checks. */
const GROUPS = [
  { name: 'key generation', count: 75, color: C.violet },
  { name: 'encapsulation', count: 75, color: C.cyan },
  { name: 'decapsulation', count: 30, color: C.gold },
  { name: 'key checks', count: 60, color: C.text2 },
];
const KIND_OF: string[] = GROUPS.flatMap((g) => Array.from({ length: g.count }, () => g.color));
const COLS = 24;
const CELL = 20;
const GAP = 3;
const PLANTED = 160;

function AnswerKeyScene({ time }: FilmSceneProps) {
  return (
    <Scene
      time={time}
      label="A grid of NIST's 240 test cases fills green one by one as our ML-KEM matches every expected output. Then one of NIST's answers is changed on purpose, and that one case turns red: the check catches it."
      duration={10}
      captions={[
        { at: 0, text: "NIST's answer key: 240 test cases, each with exact inputs and the exact outputs a correct ML-KEM must give." },
        { at: 0.8, text: 'Our ML-KEM runs every case in your browser and compares every output, byte for byte...' },
        { at: 4.6, text: '...240 of 240 match: key generation, encapsulation, decapsulation (tampered ciphertexts included) and the key checks.' },
        { at: 6.4, text: "Is the check real? Change one of NIST's expected answers on purpose..." },
        { at: 7.6, text: '...and exactly that case fails. 239 pass, 1 is caught.' },
      ]}
    >
      {(t) => {
        const done = t < 0.8 ? 0 : Math.min(240, Math.floor(((t - 0.8) / 3.6) * 240));
        const planted = t >= 6.4;
        const caught = t >= 7.6;
        return (
          <>
            {KIND_OF.map((color, i) => {
              const x = 44 + (i % COLS) * (CELL + GAP);
              const y = 44 + Math.floor(i / COLS) * (CELL + GAP);
              const passed = i < done;
              const isPlanted = planted && i === PLANTED;
              const fill = isPlanted ? (caught ? C.red : C.gold) : passed ? C.green : C.ink;
              return (
                <rect
                  key={i}
                  x={x}
                  y={y}
                  width={CELL}
                  height={CELL}
                  rx={2}
                  fill={fill}
                  opacity={passed || isPlanted ? (isPlanted ? 1 : 0.8) : 1}
                  stroke={isPlanted ? C.text : color}
                  strokeWidth={isPlanted ? 2 : 1.2}
                />
              );
            })}
            <text x={44} y={30} fill={caught ? C.red : done === 240 ? C.green : C.text2} style={mono} fontSize={15}>
              {caught ? 'passed 239 \u00b7 failed 1: the planted error' : `passed ${done} of 240`}
            </text>
            {GROUPS.map((g, i) => (
              <g key={g.name} transform={`translate(${[44, 214, 362, 508][i]} 300)`}>
                <rect width={12} height={12} y={-10} rx={2} fill="none" stroke={g.color} strokeWidth={1.5} />
                <text x={18} fill={C.text2} style={mono} fontSize={12}>
                  {g.name} {g.count}
                </text>
              </g>
            ))}
            <text x={44} y={334} fill={C.gold} style={mono} fontSize={13} opacity={seg(t, 6.4, 6.8)}>
              planted: one hex digit of NIST&apos;s expected decapsulation key changed
            </text>
          </>
        );
      }}
    </Scene>
  );
}

/* ---------- 2. Proof the vectors are NIST's ---------- */

const DIGEST_ABC = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
const DIGEST_ABD = 'a52d159f262b2c6ddb724a61840befc36eb30c88877a4030b65cbe86298449c9';
const PINNED = '42d4cf0816c9998fd43259ffd28773944be096a94dff2140346fa3f6de75f055';

function DigestRow({ x, y, digest, other, show, mark }: { x: number; y: number; digest: string; other?: string; show: number; mark: number }) {
  return (
    <g opacity={show}>
      {Array.from(digest).map((ch, i) => {
        const differs = other !== undefined && other[i] !== ch;
        return (
          <text key={i} x={x + (i % 32) * 17} y={y + Math.floor(i / 32) * 22} fill={differs && mark > 0.5 ? C.red : C.text} style={mono} fontSize={14}>
            {ch}
          </text>
        );
      })}
    </g>
  );
}

function HashScene({ time }: FilmSceneProps) {
  return (
    <Scene
      time={time}
      label="SHA-256 of 'abc' and of 'abd' differ in 58 of their 64 hex digits. The NIST vector files are pinned the same way: the page hashes them in the browser and compares with the stored digest."
      duration={9}
      captions={[
        { at: 0, text: 'A SHA-256 digest is a fingerprint: 64 hex digits computed from every byte of a file.' },
        { at: 1.6, text: 'Change one letter, abc to abd, and 58 of the 64 digits change. There is no way to edit a file and keep its fingerprint.' },
        { at: 4.4, text: "NIST's two vector files are pinned this way. Room 05 hashes them in your browser before using them..." },
        { at: 6.4, text: "...and compares with the stored digests. A match means these are NIST's bytes, unchanged." },
      ]}
    >
      {(t) => {
        const second = seg(t, 1.6, 2.2);
        const mark = seg(t, 2.4, 2.8);
        const file = seg(t, 4.4, 5.0);
        const check = seg(t, 6.4, 6.9);
        return (
          <>
            <text x={40} y={40} fill={C.text2} style={mono} fontSize={14}>
              SHA-256(&quot;abc&quot;)
            </text>
            <DigestRow x={40} y={64} digest={DIGEST_ABC} show={seg(t, 0.2, 0.8)} mark={0} />
            <text x={40} y={124} fill={C.text2} style={mono} fontSize={14} opacity={second}>
              SHA-256(&quot;abd&quot;)
            </text>
            <DigestRow x={40} y={148} digest={DIGEST_ABD} other={DIGEST_ABC} show={second} mark={mark} />
            <text x={40} y={200} fill={C.red} style={mono} fontSize={13} opacity={mark}>
              58 of 64 hex digits differ (122 of 256 bits)
            </text>
            <g opacity={file}>
              <rect x={40} y={226} width={240} height={44} rx={3} fill={C.ink} stroke={C.text3} />
              <text x={52} y={253} fill={C.text} style={mono} fontSize={12}>
                ML-KEM-encapDecap-FIPS203.json
              </text>
              <path d="M 286 248 H 316 M 308 242 L 316 248 L 308 254" fill="none" stroke={C.text3} strokeWidth={1.5} />
              <text x={324} y={244} fill={C.text2} style={mono} fontSize={12}>
                SHA-256 in your browser:
              </text>
              <text x={324} y={262} fill={C.text} style={mono} fontSize={12}>
                {PINNED.slice(0, 24)}&hellip;
              </text>
            </g>
            <g opacity={check}>
              <text x={324} y={290} fill={C.text3} style={mono} fontSize={12}>
                pinned in the code:
              </text>
              <text x={324} y={308} fill={C.text} style={mono} fontSize={12}>
                {PINNED.slice(0, 24)}&hellip;
              </text>
              <text x={324} y={334} fill={C.green} style={mono} fontSize={14}>
                match: NIST&apos;s bytes, unchanged
              </text>
            </g>
          </>
        );
      }}
    </Scene>
  );
}

/* ---------- 3. Three implementations, one answer ---------- */

function Impl({ x, y, title, note, color, show }: { x: number; y: number; title: string; note: string; color: string; show: number }) {
  return (
    <g opacity={show}>
      <rect x={x - 90} y={y - 30} width={180} height={60} rx={4} fill={C.surface} stroke={color} strokeWidth={1.8} />
      <text x={x} y={y - 4} textAnchor="middle" fill={color} style={mono} fontSize={15}>
        {title}
      </text>
      <text x={x} y={y + 16} textAnchor="middle" fill={C.text3} style={mono} fontSize={11}>
        {note}
      </text>
    </g>
  );
}

function WitnessScene({ time }: FilmSceneProps) {
  const ours = { x: 320, y: 70 };
  const noble = { x: 130, y: 260 };
  const native = { x: 510, y: 260 };
  const link = (a: { x: number; y: number }, b: { x: number; y: number }, show: number, label: string) => (
    <g opacity={show}>
      <line x1={a.x} y1={a.y + 30} x2={b.x} y2={b.y - 30} stroke={C.green} strokeWidth={2} strokeDasharray="6 5" />
      <text x={b.x > a.x ? 600 : 40} y={138} textAnchor={b.x > a.x ? 'end' : 'start'} fill={C.green} style={mono} fontSize={12}>
        {label}
      </text>
    </g>
  );
  return (
    <Scene
      time={time}
      label="Our ML-KEM in the middle, noble's open-source implementation and the browser's built-in ML-KEM-768 on either side. From the same seeds they make identical keys, and each opens the others' ciphertexts to the same shared key."
      duration={9}
      captions={[
        { at: 0, text: 'Fixed vectors check fixed inputs. So we also ask independent witnesses, on fresh random inputs.' },
        { at: 1.4, text: "noble, an independent open-source implementation: same seeds, same keys, byte for byte, for all three parameter sets." },
        { at: 3.6, text: "Each side opens the other's ciphertexts to the same 32-byte shared key, in both directions." },
        { at: 5.6, text: "If your browser has ML-KEM-768 built into WebCrypto (Chrome uses Google's BoringSSL), it joins in the same way." },
      ]}
    >
      {(t) => (
        <>
          <Impl x={ours.x} y={ours.y} title="our ML-KEM" note="this project's code" color={C.violet} show={seg(t, 0.2, 0.6)} />
          <Impl x={noble.x} y={noble.y} title="noble" note="independent open source" color={C.cyan} show={seg(t, 1.4, 1.8)} />
          <Impl x={native.x} y={native.y} title="your browser" note="built-in ML-KEM-768" color={C.gold} show={seg(t, 5.6, 6.0)} />
          {link(ours, noble, seg(t, 1.8, 2.4), 'same keys')}
          <g opacity={seg(t, 3.6, 4.2)}>
            <text x={40} y={158} fill={C.green} style={mono} fontSize={12}>
              opens each other&apos;s
            </text>
            <text x={40} y={174} fill={C.green} style={mono} fontSize={12}>
              ciphertexts
            </text>
          </g>
          {link(ours, native, seg(t, 6.0, 6.6), 'same public key')}
          <g opacity={seg(t, 6.8, 7.4)}>
            <text x={600} y={158} textAnchor="end" fill={C.green} style={mono} fontSize={12}>
              keys agree
            </text>
            <text x={600} y={174} textAnchor="end" fill={C.green} style={mono} fontSize={12}>
              both ways
            </text>
          </g>
          <text x={320} y={340} textAnchor="middle" fill={C.text3} style={mono} fontSize={12} opacity={seg(t, 5.6, 6.0)}>
            the built-in check is ML-KEM-768 only
          </text>
        </>
      )}
    </Scene>
  );
}

/* ---------- 4. What this does not prove ---------- */

const CHECKS = [
  { ok: true, text: "matches all 240 of NIST's test vectors", at: 0.6 },
  { ok: true, text: 'agrees with independent open-source code', at: 1.6 },
  { ok: true, text: "agrees with your browser's built-in ML-KEM-768", at: 2.6 },
  { ok: false, text: 'same timing whatever the secret (side channels)', at: 4.2 },
  { ok: false, text: 'an official NIST validation certificate', at: 5.6 },
];

function LimitsScene({ time }: FilmSceneProps) {
  return (
    <Scene
      time={time}
      label="A checklist: matches NIST's 240 vectors, agrees with independent code, agrees with the browser's built-in ML-KEM-768, all ticked; not claimed: constant-time behaviour against side channels, and an official NIST validation certificate."
      duration={8}
      captions={[
        { at: 0, text: 'What the checks prove: the maths is right.' },
        { at: 4.2, text: "What they don't: real-world code must also take the same time whatever the secret, so nothing leaks through timing. This teaching code doesn't claim that." },
        { at: 5.6, text: 'And passing the vectors here is not an official validation: NIST issues those after an accredited lab runs the tests.' },
      ]}
    >
      {(t) => (
        <>
          {CHECKS.map((c, i) => {
            const y = 70 + i * 54;
            const show = seg(t, c.at, c.at + 0.4);
            return (
              <g key={c.text} opacity={show}>
                <rect x={40} y={y - 22} width={34} height={34} rx={3} fill={C.ink} stroke={c.ok ? C.green : C.gold} strokeWidth={2} />
                {c.ok ? (
                  <path d={`M ${48} ${y - 5} L ${55} ${y + 2} L ${67} ${y - 12}`} fill="none" stroke={C.green} strokeWidth={3} strokeLinecap="round" />
                ) : (
                  <path d={`M ${49} ${y - 13} L ${65} ${y + 3} M ${65} ${y - 13} L ${49} ${y + 3}`} stroke={C.gold} strokeWidth={3} strokeLinecap="round" />
                )}
                <text x={90} y={y + 1} fill={c.ok ? C.text : C.gold} style={mono} fontSize={16}>
                  {c.text}
                </text>
                {!c.ok && (
                  <text x={90} y={y + 20} fill={C.text3} style={mono} fontSize={12}>
                    not claimed
                  </text>
                )}
              </g>
            );
          })}
        </>
      )}
    </Scene>
  );
}

/* ---------- Break it yourself: change NIST's answer by one digit ---------- */

const HEX = '0123456789abcdef';

function OneDigit() {
  const base = useMemo(() => {
    const all = loadVectors();
    return all.find((c) => c.kind === 'encapsulation' && c.parameterSet === 'ML-KEM-768') ?? all[0]!;
  }, []);
  const original = (base.data.k ?? '').toLowerCase();
  const [k, setK] = useState(original);
  const result = useMemo(() => {
    const vector: VectorCase = { ...base, data: { ...base.data, k } };
    return runVector(vector);
  }, [base, k]);
  const changed = Array.from(k).findIndex((ch, i) => ch !== original[i]);

  function bump(i: number) {
    setK((cur) => {
      const next = HEX[(HEX.indexOf(cur[i]!) + 1) % 16]!;
      return cur.slice(0, i) + next + cur.slice(i + 1);
    });
  }

  return (
    <Challenge title="Change NIST's answer by one digit">
      <p>
        This is NIST&apos;s ML-KEM-768 encapsulation test {base.tcId}: given a public key and a message, the shared key K must come out
        as below. Click any digit to change NIST&apos;s expected answer, and our code runs the test again.
      </p>
      <div className="flex flex-wrap gap-0.5 font-mono text-sm" role="group" aria-label="NIST's expected shared key, one button per hex digit">
        {Array.from(k).map((ch, i) => (
          <button
            key={i}
            type="button"
            onClick={() => bump(i)}
            aria-label={`Digit ${i + 1}: ${ch}`}
            className={`w-5 border py-1 text-center transition-colors ${ch !== original[i] ? 'border-break/70 bg-break/15 text-break' : 'border-line text-text-2 hover:border-text-3 hover:text-text'}`}
          >
            {ch}
          </button>
        ))}
      </div>
      <div aria-live="polite" className="flex flex-wrap items-center gap-4 text-sm">
        <span className={result.passed ? 'text-pass' : 'text-break'}>
          {result.passed ? 'Test passes: our K matches every digit.' : `Test fails: our K differs from the edited answer at digit ${changed + 1}.`}
        </span>
        <span className="font-mono text-xs text-text-3">{result.checks.map((c) => `${c.label} ${c.ok ? 'ok' : 'differs'}`).join(' \u00b7 ')}</span>
        {k !== original && (
          <button
            type="button"
            onClick={() => setK(original)}
            className="hud-label border border-line px-3 py-1.5 text-text-2 transition-colors hover:border-text-3 hover:text-text"
          >
            Restore NIST&apos;s answer
          </button>
        )}
      </div>
    </Challenge>
  );
}

/* ---------- The film: every scene above, back to back ---------- */

export const FILM: FilmClip[] = [
  { title: '240 questions, 240 exact answers', duration: 10, Scene: AnswerKeyScene },
  { title: 'Proof the vectors are NIST\'s', duration: 9, Scene: HashScene },
  { title: 'Three implementations, one answer', duration: 9, Scene: WitnessScene },
  { title: 'What this does not prove', duration: 8, Scene: LimitsScene },
];

/* ---------- The section ---------- */

export default function ProofLearn() {
  const chapter = chapterById('proof');
  const questions = useMemo(
    () => [
      {
        q: "What does 'passes all 240 of NIST's ACVP test vectors' show?",
        options: [
          "Our code gives NIST's exact expected outputs on those 240 cases",
          'That NIST has certified our code',
          'That the code is safe against timing attacks',
        ],
        answer: 0,
        why: 'It shows correct outputs on NIST\u2019s cases, byte for byte. Certification and side-channel safety are separate claims we do not make.',
      },
      {
        q: "How does the page know the vector files weren't edited?",
        options: [
          'It recomputes their SHA-256 digests and compares them with pinned values',
          'It downloads them from NIST every time',
          'It trusts the file names',
        ],
        answer: 0,
        why: 'Any change to a file changes its digest completely, so a match means the bytes are exactly the ones that were pinned.',
      },
      {
        q: "Why also compare with noble and the browser's built-in ML-KEM?",
        options: [
          'Independent code agreeing on fresh random inputs catches mistakes fixed vectors might miss',
          'Because the test vectors are secret',
          'To make the page load faster',
        ],
        answer: 0,
        why: 'The vectors cover 240 chosen inputs. Byte-for-byte agreement with independent implementations on new random inputs widens the net.',
      },
    ],
    [],
  );

  return (
    <LearnSection
      chapter={chapter}
      film={FILM}
      intro={
        <p>
          Everything in this lab leans on our own ML-KEM code. Here is how you can tell it&apos;s right without taking our word for it:
          an answer key, proof that the answer key is genuine, independent witnesses, and an honest list of what isn&apos;t proven.
        </p>
      }
    >
      <StoryCard
        index={1}
        kicker="The answer key"
        title="240 questions, 240 exact answers"
        figure={<AnswerKeyScene />}
        actions={<ShowMe to={labHref('proof')}>Run all 240 in Room 05</ShowMe>}
      >
        <Leveled
          simple={
            <p>
              NIST, the US standards body, publishes an answer key: exact inputs and the exact outputs a correct ML-KEM must give. Our
              code gets every one right, byte for byte. And the check is no rubber stamp: plant one wrong answer and it gets caught.
            </p>
          }
          standard={
            <p>
              NIST&apos;s <Term id="acvp">ACVP</Term> <Term id="test-vector">test vectors</Term> for <Term id="fips">FIPS 203</Term>{' '}
              cover key generation, encapsulation, decapsulation (15 of the 30 with tampered ciphertexts) and the two key checks,
              for all three parameter sets. Room 05 runs all 240 through our ML-KEM in your browser and compares every output byte
              for byte. Its tamper switch changes one of NIST&apos;s answers, and the run catches it.
            </p>
          }
          expert={
            <p>
              Passing them here is not an official validation: NIST&apos;s CAVP issues those after an accredited lab runs the tests.
              So the claim is exactly this: it passes all 240 of NIST&apos;s ACVP test vectors.
            </p>
          }
        />
      </StoryCard>

      <StoryCard
        index={2}
        kicker="Trusting the answer key"
        title="Proof the vectors are NIST's"
        figure={<HashScene />}
        actions={<ShowMe to={labHref('proof')}>See the digests in Room 05</ShowMe>}
        flip
      >
        <Leveled
          simple={
            <p>
              How do we know nobody edited the answer key? Each file has a fingerprint. Change a single letter and the fingerprint
              changes completely. The page recomputes the fingerprints in your browser and checks them.
            </p>
          }
          standard={
            <p>
              The two vector files are NIST&apos;s, copied unchanged from its ACVP-Server repository. Their{' '}
              <Term id="sha-256">SHA-256</Term> digests are pinned in the code, and Room 05 hashes the files again with your
              browser&apos;s <Term id="webcrypto">WebCrypto</Term> before using them. Change one character and about half the bits of
              the digest flip.
            </p>
          }
          expert={
            <p>
              Pinning makes any edit visible: the recomputed digest would no longer match. Anyone can compare the pinned digests with
              the files in NIST&apos;s public repository.
            </p>
          }
        />
      </StoryCard>

      <StoryCard
        index={3}
        kicker="Independent witnesses"
        title="Three implementations, one answer"
        figure={<WitnessScene />}
        actions={<ShowMe to={labHref('proof', 6)}>See the cross-checks in step 06</ShowMe>}
      >
        <Leveled
          simple={
            <p>
              We also compare our code with two others, written by different people: an open-source library and the one built into
              your browser. They make the same keys, and each can open the others&apos; locked boxes.
            </p>
          }
          standard={
            <p>
              On fresh random inputs, our ML-KEM and noble&apos;s, an independent open-source implementation, must produce identical
              keys and open each other&apos;s ciphertexts to the same shared key, for all three parameter sets. If your browser has
              ML-KEM-768 built into WebCrypto, it joins in too: same public key from the same seed, ciphertexts opened both ways.
            </p>
          }
          expert={
            <p>
              Agreement with independent code catches mistakes the fixed vectors might miss on other inputs. noble is independent,
              widely used open source, not an official reference implementation.
            </p>
          }
        />
      </StoryCard>

      <StoryCard
        index={4}
        kicker="Honest limits"
        title="What this does not prove"
        figure={<LimitsScene />}
        actions={<ShowMe to="/glossary">Review every term in the glossary</ShowMe>}
        flip
      >
        <Leveled
          simple={
            <p>
              All these checks show the maths is right. They don&apos;t show the code is safe from spies who time how long it takes.
              That needs special care, which this teaching code doesn&apos;t claim.
            </p>
          }
          standard={
            <p>
              Correct outputs aren&apos;t the whole story. Production code must also take the same time whatever the secret, so
              nothing leaks through timing or power use. This is a teaching implementation and doesn&apos;t claim that. For real
              systems, use an audited library or your platform&apos;s built-in ML-KEM.
            </p>
          }
          expert={
            <p>
              Ours compares ciphertexts without an early exit but makes no stronger guarantee. Formal validation also covers how a
              module is built and run, not only its outputs.
            </p>
          }
        />
      </StoryCard>

      <Predict
        question="Suppose our code had a bug only in what Bob does with a tampered ciphertext. Would NIST's 240 vectors catch it?"
        options={[
          { id: 'yes', text: 'Yes: 15 decapsulation cases use tampered ciphertexts' },
          { id: 'no', text: 'No: test vectors only check valid inputs' },
          { id: 'crash', text: 'Only if the bug crashed the program' },
        ]}
        answer="yes"
        explain={
          <p>
            NIST labels 15 of the 30 decapsulation cases &ldquo;modified ciphertext&rdquo; and gives the exact K-bar Bob must return.
            A wrong implicit-rejection path produces a different key, and those cases fail.
          </p>
        }
        show={<ShowMe to={labHref('proof')}>See the decapsulation cases in Room 05</ShowMe>}
      />

      <OneDigit />

      <Quiz chapter={chapter} questions={questions} />

      <RealVsToy
        toyLabel="Not claimed"
        fullLabel="Checked in your browser"
        toy={[
          <>Constant-time behaviour. This is a teaching implementation, not one hardened against timing or power side channels.</>,
          <>An official NIST validation. Those come from accredited labs through NIST&apos;s CAVP and CMVP programmes.</>,
        ]}
        full={[
          <>All 240 of NIST&apos;s ACVP test vectors for ML-KEM-512, ML-KEM-768 and ML-KEM-1024, with the files&apos; SHA-256 digests checked first.</>,
          <>Byte-for-byte agreement with noble on fresh random inputs, and with your browser&apos;s built-in ML-KEM-768 where it has one.</>,
        ]}
        sources={[
          { label: "NIST's ACVP-Server repository", href: 'https://github.com/usnistgov/ACVP-Server' },
          { label: 'FIPS 203 (ML-KEM)', href: 'https://nvlpubs.nist.gov/nistpubs/fips/nist.fips.203.pdf' },
          { label: 'noble-post-quantum', href: 'https://github.com/paulmillr/noble-post-quantum' },
          { label: 'NIST CAVP', href: 'https://csrc.nist.gov/projects/cryptographic-algorithm-validation-program' },
        ]}
      />
    </LearnSection>
  );
}