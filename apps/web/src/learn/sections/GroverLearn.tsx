import { useMemo, useState } from 'react';
import { groverStages, groverSuccess } from '@qday/quantum';
import { C, clamp01, easeInOut, lerp, mono, seg } from '../anim';
import { chapterById, labHref } from '../chapters';
import type { FilmClip } from '../Film';
import { Challenge, LearnSection, Leveled, Predict, Quiz, RealVsToy, StoryCard } from '../kit';
import { type FilmSceneProps, Scene } from '../Scene';
import { ShowMe } from '../ShowMe';
import { Term } from '../Term';

const bits = (v: number, n: number) => v.toString(2).padStart(n, '0');

/** A number with a raised exponent, for SVG text: base^exp, then any text that follows on the normal line. */
function Pow({ base, exp, rest }: { base: string; exp: string; rest?: string }) {
  return (
    <>
      {base}
      <tspan dy={-7} fontSize="0.7em">
        {exp}
      </tspan>
      {rest && <tspan dy={7}>{rest}</tspan>}
    </>
  );
}

/* ---------- 1. Guessing, one key at a time ---------- */

const SECRET32 = 21;
const TWO_256 = '115,792,089,237,316,195,423,570,985,008,687,907,853,269,984,665,640,564,039,457,584,007,913,129,639,936';
const TWO_256_LINES = [0, 9, 18].map((i) => TWO_256.split(',').slice(i, i + 9).join(',') + (i < 18 ? ',' : ''));

function GuessScene({ time }: FilmSceneProps) {
  return (
    <Scene
      time={time}
      label="32 keys are tried one by one until the secret key is found on try 22. Then the number of AES-256 keys, 2 to the 256, is written out in full: a 78-digit number."
      duration={10.5}
      captions={[
        { at: 0, text: 'With no shortcut, finding a key means trying keys one by one. Here there are 32.' },
        { at: 0.6, text: 'Try one, check it, move on...' },
        { at: 4.0, text: 'Found on try 22. On average a search takes half the keys: 16 tries for 32.' },
        { at: 4.7, text: 'AES-256 has 2^256 keys. Written out in full, that is this number.' },
        { at: 7.0, text: 'A trillion tries a second since the Big Bang would cover about 4 \u00d7 10^29 of them: a 4 \u00d7 10^\u221248 sliver.' },
      ]}
    >
      {(t) => {
        const tried = t < 0.6 ? 0 : Math.min(SECRET32 + 1, Math.floor((t - 0.6) / 0.16) + 1);
        const found = tried === SECRET32 + 1;
        const grid = 1 - seg(t, 4.4, 4.8);
        const big = seg(t, 4.7, 5.2);
        return (
          <>
            <g opacity={grid}>
              {Array.from({ length: 32 }, (_, i) => {
                const col = i % 8;
                const row = Math.floor(i / 8);
                const x = 40 + col * 70;
                const y = 40 + row * 62;
                const done = i < tried;
                const isKey = i === SECRET32;
                const current = i === tried - 1 && !found;
                const stroke = isKey && found ? C.green : current ? C.text : done ? C.line : C.text3;
                return (
                  <g key={i}>
                    <rect x={x} y={y} width={60} height={46} rx={3} fill={current ? C.elevated : C.ink} stroke={stroke} strokeWidth={isKey && found ? 2.5 : 1.2} opacity={done && !isKey ? 0.45 : 1} />
                    <text x={x + 30} y={y + 29} textAnchor="middle" fill={isKey && found ? C.green : C.text2} style={mono} fontSize={13} opacity={done && !isKey ? 0.5 : 1}>
                      {bits(i, 5)}
                    </text>
                  </g>
                );
              })}
              <text x={40} y={322} fill={found ? C.green : C.text2} style={mono} fontSize={18}>
                tries: {tried}
                {found ? '  found it' : ''}
              </text>
            </g>
            <g opacity={big}>
              <text x={40} y={60} fill={C.text2} style={mono} fontSize={16}>
                AES-256 keys: <Pow base="2" exp="256" rest=" =" />
              </text>
              {TWO_256_LINES.map((line, i) => (
                <text key={i} x={40} y={104 + i * 34} fill={C.text} style={mono} fontSize={17}>
                  {line}
                </text>
              ))}
            </g>
            <g opacity={seg(t, 7.0, 7.4)}>
              <text x={40} y={256} fill={C.text2} style={mono} fontSize={15}>
                a trillion tries a second since the Big Bang: about 4 &times; <Pow base="10" exp="29" />
              </text>
              <text x={40} y={292} fill={C.red} style={mono} fontSize={15}>
                share of the keys searched: about 4 &times; <Pow base="10" exp={'\u221248'} />
              </text>
            </g>
          </>
        );
      }}
    </Scene>
  );
}

/* ---------- 2. Amplitude amplification ---------- */

const KEY16 = 5;
const STAGES = groverStages(4, KEY16, 3);
const stageAt = (s: number) => 0.8 + 1.3 * s;
const BASE_Y = 196;
const SCALE = 140;

function AmplifyScene({ time }: FilmSceneProps) {
  return (
    <Scene
      time={time}
      label="Sixteen bars show the amplitude of each key. Three times, the oracle flips the secret key's bar below zero and the diffusion reflects every bar about the average; the key's bar grows until it would be measured 96 percent of the time."
      duration={10}
      captions={[
        { at: 0, text: '16 keys, all equally likely. Each amplitude is 1/4, so measuring now is a blind 1-in-16 guess.' },
        { at: 0.8, text: 'The oracle recognises the key and flips the sign of its amplitude. The odds stay the same: they are amplitudes squared.' },
        { at: 2.1, text: 'The diffusion reflects every amplitude about the average, the dashed line. The key shoots up; the rest drop a little.' },
        { at: 3.4, text: 'Flip and reflect again: the chance of the key goes from 47% to 91%...' },
        { at: 6.0, text: '...and after a third round, 96%.' },
        { at: 8.6, text: 'About (\u03c0/4)\u00b7\u221a16 \u2248 3 rounds, against 8.5 guesses on average for a classical search.' },
      ]}
    >
      {(t) => {
        let s = 0;
        while (s < STAGES.length - 1 && t >= stageAt(s + 1)) s++;
        const next = Math.min(STAGES.length - 1, s + 1);
        const k = s === STAGES.length - 1 ? 0 : easeInOut(clamp01((t - stageAt(s)) / 0.8));
        const from = STAGES[s]!.amplitudes;
        const to = STAGES[next]!.amplitudes;
        const amp = Array.from(from, (v, i) => lerp(v, to[i]!, k));
        const target = STAGES[next]!;
        const reflecting = target.phase === 'diffuse' && s !== next;
        const mean = from.reduce((sum, v) => sum + v, 0) / from.length;
        // The readout shows only real states: the odds before a step until it is half done, then the odds after it.
        // (The bars sweep through in-between heights only to show the motion; no in-between state is ever measured.)
        const chance = (k < 0.5 ? from[KEY16]! : to[KEY16]!) ** 2;
        const label = STAGES[s]!.phase === 'start' && k < 0.5 ? 'start' : `round ${target.step} \u00b7 ${target.phase === 'oracle' ? 'oracle' : 'diffusion'}`;
        return (
          <>
            <text x={40} y={36} fill={C.text2} style={mono} fontSize={15}>
              {label}
            </text>
            <text x={600} y={36} textAnchor="end" fill={chance > 0.5 ? C.green : C.text} style={mono} fontSize={18}>
              chance of the key: {Math.round(chance * 100)}%
            </text>
            <line x1={56} y1={BASE_Y} x2={590} y2={BASE_Y} stroke={C.text3} />
            <text x={50} y={BASE_Y + 4} textAnchor="end" fill={C.text3} style={mono} fontSize={11}>
              0
            </text>
            {amp.map((v, i) => {
              const x = 66 + i * 32;
              const h = v * SCALE;
              const isKey = i === KEY16;
              return (
                <g key={i}>
                  <rect x={x} y={h >= 0 ? BASE_Y - h : BASE_Y} width={22} height={Math.abs(h)} fill={isKey ? C.cyan : C.violet} opacity={isKey ? 1 : 0.75} />
                  <text x={x + 11} y={338} textAnchor="middle" fill={isKey ? C.cyan : C.text3} style={mono} fontSize={10}>
                    {bits(i, 4)}
                  </text>
                </g>
              );
            })}
            {reflecting && (
              <g opacity={Math.sin(Math.PI * k)}>
                <line x1={56} y1={BASE_Y - mean * SCALE} x2={590} y2={BASE_Y - mean * SCALE} stroke={C.gold} strokeWidth={1.5} strokeDasharray="6 5" />
                <text x={594} y={BASE_Y - mean * SCALE + 4} fill={C.gold} style={mono} fontSize={11}>
                  avg
                </text>
              </g>
            )}
          </>
        );
      }}
    </Scene>
  );
}

/* ---------- 3. A square root is not enough ---------- */

const BAR_X = 150;
const W = (bitsOfWork: number) => bitsOfWork * 1.6;

function HalvingScene({ time }: FilmSceneProps) {
  const rows = [
    { name: 'AES-128', keyBits: 128, y: 70 },
    { name: 'AES-256', keyBits: 256, y: 186 },
  ];
  return (
    <Scene
      time={time}
      label="Bars on a scale of powers of two: AES-128 needs 2 to the 128 guesses classically and about 2 to the 64 Grover steps; AES-256 needs 2 to the 256 and about 2 to the 128, the same as AES-128 against classical computers."
      duration={8.6}
      captions={[
        { at: 0, text: "Grover's algorithm searches N keys in about \u221aN steps. Measured in powers of two, that halves the bar." },
        { at: 1.6, text: 'AES-128: 2^128 keys, so about 2^64 Grover steps.' },
        { at: 3.0, text: 'AES-256: 2^256 keys, so about 2^128 Grover steps.' },
        { at: 4.6, text: "AES-256 against a quantum computer is as hard as AES-128 against today's computers: out of reach." },
        { at: 6.4, text: 'And the steps run one after another. Splitting the search over k machines only speeds it up by \u221ak.' },
      ]}
    >
      {(t) => (
        <>
          {rows.map((r, i) => {
            const grow = seg(t, 0.4 + i * 0.3, 1.4 + i * 0.3);
            const half = seg(t, i === 0 ? 1.6 : 3.0, i === 0 ? 2.6 : 4.0);
            const full = W(r.keyBits * grow);
            const quantum = W((r.keyBits / 2) * half);
            return (
              <g key={r.name}>
                <text x={40} y={r.y} fill={C.text} style={mono} fontSize={16}>
                  {r.name}
                </text>
                <text x={40} y={r.y + 31} fill={C.text3} style={mono} fontSize={12}>
                  classical
                </text>
                <rect x={BAR_X} y={r.y + 16} width={full} height={20} fill={C.gold} opacity={0.75} />
                <text x={BAR_X + full + 8} y={r.y + 31} fill={C.text} style={mono} fontSize={14} opacity={seg(t, 1.2 + i * 0.3, 1.5 + i * 0.3)}>
                  <Pow base="2" exp={String(r.keyBits)} />
                </text>
                <text x={40} y={r.y + 63} fill={C.text3} style={mono} fontSize={12} opacity={half > 0 ? 1 : 0.3}>
                  Grover
                </text>
                <rect x={BAR_X} y={r.y + 48} width={quantum} height={20} fill={C.violet} opacity={0.85} />
                <text x={BAR_X + quantum + 8} y={r.y + 63} fill={C.text} style={mono} fontSize={14} opacity={seg(t, i === 0 ? 2.4 : 3.8, i === 0 ? 2.7 : 4.1)}>
                  about <Pow base="2" exp={String(r.keyBits / 2)} />
                </text>
              </g>
            );
          })}
          {/* AES-256 under Grover takes the same work as AES-128 today */}
          <g opacity={seg(t, 4.6, 5.1)}>
            <line x1={BAR_X + W(128)} y1={84} x2={BAR_X + W(128)} y2={256} stroke={C.green} strokeWidth={1.5} strokeDasharray="5 5" />
            <text x={BAR_X + W(128) + 8} y={164} fill={C.green} style={mono} fontSize={13}>
              same work
            </text>
          </g>
          <text x={40} y={318} fill={C.text2} style={mono} fontSize={14} opacity={seg(t, 6.4, 6.8)}>
            k machines in parallel: only &radic;k times faster
          </text>
        </>
      )}
    </Scene>
  );
}

/* ---------- 4. The yardstick ---------- */

const LADDER = [
  { cat: 1, aes: 'AES-128', kem: 'ML-KEM-512' },
  { cat: 3, aes: 'AES-192', kem: 'ML-KEM-768' },
  { cat: 5, aes: 'AES-256', kem: 'ML-KEM-1024' },
];

function YardstickScene({ time }: FilmSceneProps) {
  return (
    <Scene
      time={time}
      label="NIST's security categories 1, 3 and 5 are defined by finding AES-128, AES-192 and AES-256 keys; ML-KEM-512, ML-KEM-768 and ML-KEM-1024 sit in those categories, and ML-KEM-768, used in this lab and in Chrome, is category 3."
      duration={7.2}
      captions={[
        { at: 0, text: 'NIST grades post-quantum locks against AES: how hard is it to find an AES key, even with Grover?' },
        { at: 1.0, text: 'Category 1: at least as hard as finding an AES-128 key.' },
        { at: 2.2, text: 'Category 3: AES-192. Category 5: AES-256.' },
        { at: 3.6, text: 'ML-KEM comes in three sizes, one for each of these categories.' },
        { at: 5.0, text: "ML-KEM-768, the one in this lab and in Chrome's X25519MLKEM768, is category 3." },
      ]}
    >
      {(t) => (
        <>
          <text x={60} y={40} fill={C.text3} style={mono} fontSize={13}>
            as hard as finding a key for
          </text>
          <text x={580} y={40} textAnchor="end" fill={C.text3} style={mono} fontSize={13}>
            post-quantum lock
          </text>
          {LADDER.map((row, i) => {
            const y = 80 + i * 90;
            const left = seg(t, 1.0 + i * 0.6, 1.4 + i * 0.6);
            const right = seg(t, 3.6 + i * 0.4, 4.0 + i * 0.4);
            const star = row.cat === 3 && t >= 5.0;
            return (
              <g key={row.cat}>
                <g opacity={left}>
                  <rect x={60} y={y} width={170} height={52} rx={3} fill={C.ink} stroke={C.gold} strokeWidth={1.5} />
                  <text x={145} y={y + 33} textAnchor="middle" fill={C.gold} style={mono} fontSize={18}>
                    {row.aes}
                  </text>
                  <text x={320} y={y + 32} textAnchor="middle" fill={C.text2} style={mono} fontSize={15}>
                    category {row.cat}
                  </text>
                </g>
                <g opacity={right}>
                  <line x1={232} y1={y + 26} x2={250} y2={y + 26} stroke={C.line} strokeWidth={2} />
                  <line x1={390} y1={y + 26} x2={408} y2={y + 26} stroke={C.line} strokeWidth={2} />
                  <rect x={410} y={y} width={170} height={52} rx={3} fill={star ? C.elevated : C.ink} stroke={C.cyan} strokeWidth={star ? 2.5 : 1.5} />
                  <text x={495} y={y + 33} textAnchor="middle" fill={C.cyan} style={mono} fontSize={17}>
                    {row.kem}
                  </text>
                </g>
                {row.cat === 3 && (
                  <text x={495} y={y + 74} textAnchor="middle" fill={C.green} style={mono} fontSize={12} opacity={seg(t, 5.0, 5.4)}>
                    this lab, and Chrome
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

/* ---------- Break it yourself: search the boxes ---------- */

const randomKey = () => crypto.getRandomValues(new Uint32Array(1))[0]! % 16;

function BoxSearch() {
  const [secret, setSecret] = useState(randomKey);
  const [opened, setOpened] = useState<number[]>([]);
  const found = opened.includes(secret);
  const [grover, setGrover] = useState<{ runs: number; hits: number } | null>(null);
  const p = groverSuccess(4, 3);

  function runGrover() {
    let hits = 0;
    const rolls = crypto.getRandomValues(new Uint32Array(100));
    for (const roll of rolls) if (roll / 4294967296 < p) hits++;
    setGrover({ runs: 100, hits });
  }

  return (
    <Challenge title="Beat Grover at finding a key">
      <p>One of these 16 boxes holds the key. Open them one at a time: each box you open is one question to the oracle.</p>
      <div className="grid max-w-md grid-cols-4 gap-2" role="group" aria-label="Sixteen boxes">
        {Array.from({ length: 16 }, (_, i) => {
          const isOpen = opened.includes(i);
          const isKey = isOpen && i === secret;
          return (
            <button
              key={i}
              type="button"
              aria-label={`Box ${bits(i, 4)}${isOpen ? (isKey ? ', the key' : ', empty') : ''}`}
              aria-disabled={isOpen || found}
              onClick={() => {
                if (!isOpen && !found) setOpened((o) => [...o, i]);
              }}
              className={`flex h-12 items-center justify-center border font-mono text-xs transition-colors ${
                isKey
                  ? 'border-pass/80 bg-pass/15 text-pass'
                  : isOpen
                    ? 'border-line text-text-3 opacity-50'
                    : 'border-line text-text-2 hover:border-text-3 hover:text-text'
              }`}
            >
              {isKey ? 'KEY' : bits(i, 4)}
            </button>
          );
        })}
      </div>
      <div aria-live="polite" className="flex flex-wrap items-center gap-4 text-sm">
        <span className="font-mono text-text-2">
          opened {opened.length} {opened.length === 1 ? 'box' : 'boxes'}
        </span>
        {found && <span className="text-pass">Found it. A classical search needs 8.5 tries on average.</span>}
        <button
          type="button"
          onClick={() => {
            setSecret(randomKey());
            setOpened([]);
          }}
          className="hud-label border border-line px-3 py-1.5 text-text-2 transition-colors hover:border-text-3 hover:text-text"
        >
          New boxes
        </button>
      </div>
      <div className="border-t border-line pt-4">
        <button
          type="button"
          onClick={runGrover}
          className="hud-label border border-break/60 bg-break/10 px-3 py-2 text-break transition-colors hover:bg-break/20"
        >
          Let Grover search 100 times
        </button>
        {grover && (
          <p aria-live="polite" className="mt-3 text-sm leading-relaxed text-text-2">
            Grover found the key <span className="text-text">{grover.hits} times out of {grover.runs}</span>, asking the oracle 3
            times per search and looking once. With 16 boxes that&apos;s 3 questions against 8.5. With 2<sup>256</sup> keys it&apos;s
            about 2<sup>128</sup> against 2<sup>255</sup>: a huge speed-up that still leaves an impossible number of steps.
          </p>
        )}
      </div>
    </Challenge>
  );
}

/* ---------- The film: every scene above, back to back ---------- */

export const FILM: FilmClip[] = [
  { title: 'Guessing a key, one at a time', duration: 10.5, Scene: GuessScene },
  { title: 'Turning up the right answer', duration: 10, Scene: AmplifyScene },
  { title: 'A square root is not enough', duration: 8.6, Scene: HalvingScene },
  { title: 'AES became the yardstick', duration: 7.2, Scene: YardstickScene },
];

/* ---------- The section ---------- */

export default function GroverLearn() {
  const chapter = chapterById('grover');
  const questions = useMemo(
    () => [
      {
        q: "What does the oracle do in Grover's algorithm?",
        options: ["It flips the sign of the right key's amplitude", 'It tells you which key is right when you ask it', 'It measures every key at once'],
        answer: 0,
        why: 'A sign flip changes nothing you could measure by itself. The diffusion step turns that hidden flip into a bigger amplitude.',
      },
      {
        q: 'About how many Grover steps does a 256-bit key need?',
        options: ['About 2^128', 'About 256', 'About 2^255'],
        answer: 0,
        why: 'Grover needs about (\u03c0/4)\u221aN steps. For N = 2^256 keys that is about 2^128, far beyond any computer.',
      },
      {
        q: 'Why is AES-256 considered safe against quantum computers?',
        options: [
          'Grover gives only a square-root speed-up, which leaves about 2^128 steps',
          'AES has a lattice problem inside it',
          'Quantum computers cannot run AES at all',
        ],
        answer: 0,
        why: "AES has no hidden period for Shor's algorithm, so Grover's generic search is the best known quantum attack, and it only halves the exponent.",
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
          Shor&apos;s algorithm breaks the key exchange. The cipher that protects the data afterwards, AES, faces only a weaker
          quantum attack: Grover&apos;s search. Here is how it works and why it isn&apos;t enough.
        </p>
      }
    >
      <StoryCard
        index={1}
        kicker="The problem"
        title="Guessing a key, one at a time"
        figure={<GuessScene />}
        actions={<ShowMe to={labHref('grover', undefined, { keys: 32 })}>Open the lab with 32 keys</ShowMe>}
      >
        <Leveled
          simple={
            <p>
              AES keys have no pattern to exploit. Without the key, the only way in is guessing, and AES-256 has a 78-digit number of
              keys.
            </p>
          }
          standard={
            <p>
              A <Term id="brute-force">brute-force</Term> search tries keys one at a time, and on average needs half of them.{' '}
              <Term id="aes">AES</Term>-256 has 2<sup>256</sup> keys, about 1.16 &times; 10<sup>77</sup>. Unlike RSA, AES has no
              hidden period for <Term id="shor">Shor&apos;s algorithm</Term> to find, so a quantum computer is left with a smarter
              kind of guessing.
            </p>
          }
          expert={
            <p>
              The best known quantum attack on AES is generic key search with <Term id="grover">Grover&apos;s algorithm</Term>.
              Structural attacks such as bicliques gain only about two bits.
            </p>
          }
        />
      </StoryCard>

      <StoryCard
        index={2}
        kicker="The quantum trick"
        title="Turning up the right answer"
        figure={<AmplifyScene />}
        actions={<ShowMe to={labHref('grover', undefined, { keys: 16, key: KEY16, steps: 3 })}>Watch the same 3 rounds in the lab</ShowMe>}
        flip
      >
        <Leveled
          simple={
            <p>
              A quantum computer can&apos;t check every key at once and read off the answer. Instead it repeats a two-move dance that
              makes the right key a little more likely each time, until measuring almost surely finds it.
            </p>
          }
          standard={
            <p>
              Every key starts with the same <Term id="amplitude">amplitude</Term>. The <Term id="oracle">oracle</Term> flips the
              sign of the right key&apos;s amplitude, then the <Term id="diffusion">diffusion</Term> reflects every amplitude about
              their average. Each round pushes the right key up: 6%, 47%, 91%, 96%. That&apos;s{' '}
              <Term id="amplitude-amplification">amplitude amplification</Term>.
            </p>
          }
          expert={
            <p>
              Geometrically, each round rotates the state by 2&theta; towards the key, with sin &theta; = 1/&radic;N. After about
              (&pi;/4)&radic;N rounds it points almost straight at it; more rounds rotate past it.
            </p>
          }
        />
      </StoryCard>

      <StoryCard
        index={3}
        kicker="The speed-up"
        title="A square root is not enough"
        figure={<HalvingScene />}
        actions={<ShowMe to={labHref('grover', undefined, { keys: 32, key: KEY16, steps: 4 })}>Try 32 keys in the lab</ShowMe>}
      >
        <Leveled
          simple={
            <p>
              Grover makes guessing much faster, but only by a square root. For AES-256 that still leaves a 39-digit number of
              steps, which no computer could ever finish.
            </p>
          }
          standard={
            <p>
              Grover needs about (&pi;/4)&middot;&radic;N steps, so a k-bit key costs about 2<sup>k/2</sup>: a{' '}
              <Term id="square-root">square-root</Term> speed-up. AES-128 drops to about 2<sup>64</sup> steps and AES-256 to about
              2<sup>128</sup>, as hard as breaking AES-128 on today&apos;s computers. The steps also run one after another:
              splitting the search over k machines speeds it up only &radic;k times.
            </p>
          }
          expert={
            <p>
              That&apos;s why the advice for long-lived data is simply to use 256-bit keys. NIST still accepts AES-128 for its lowest
              post-quantum category, partly because a 2<sup>64</sup>-step Grover search is one extremely deep circuit.
            </p>
          }
        />
      </StoryCard>

      <StoryCard
        index={4}
        kicker="Why it matters for PQC"
        title="AES became the yardstick"
        figure={<YardstickScene />}
        actions={<ShowMe to={labHref('lattice', 1)}>Next: the lattice problem</ShowMe>}
        flip
      >
        <Leveled
          simple={
            <p>
              Because AES survives, it became the ruler: new quantum-safe locks are graded by how hard they are compared with guessing
              an AES key.
            </p>
          }
          standard={
            <p>
              NIST&apos;s <Term id="security-category">security categories</Term> are defined by AES key search: category 1 is as
              hard as finding an AES-128 key, 3 an AES-192 key and 5 an AES-256 key, quantum attacks included.{' '}
              <Term id="ml-kem">ML-KEM</Term> comes in three sizes, one for each; <Term id="ml-kem-768">ML-KEM-768</Term>, used here
              and in Chrome, is category 3.
            </p>
          }
          expert={
            <p>
              Categories 2 and 4 are defined by SHA-256 and SHA-384 collision search instead. The lattice rooms show what
              ML-KEM&apos;s own hardness rests on.
            </p>
          }
        />
      </StoryCard>

      <Predict
        question="With 16 keys, rounds 1, 2 and 3 raise the chance of the right key to 47%, 91% and 96%. What does round 5 do?"
        options={[
          { id: 'rise', text: 'It keeps rising towards 100%' },
          { id: 'fall', text: 'It falls back, to about 13%' },
          { id: 'stay', text: 'It stays at 96%' },
        ]}
        answer="fall"
        explain={
          <p>
            Each round rotates the state by the same angle. After round 3 it is almost at the key, so rounds 4 and 5 carry it past:
            58%, then about 13%. Grover has to stop at the right step, which is why the lab marks the best one.
          </p>
        }
        show={<ShowMe to={labHref('grover', undefined, { keys: 16, key: KEY16, steps: 5 })}>See round 5 in the lab</ShowMe>}
      />

      <BoxSearch />

      <Quiz chapter={chapter} questions={questions} />

      <RealVsToy
        toy={[
          <>8, 16 or 32 keys instead of 2<sup>256</sup>. The oracle here simply knows the key; a real attack would have to run AES inside the quantum circuit at every step.</>,
          <>The 3-qubit run with noise is simulated with Qiskit Aer under IBM Kingston&apos;s noise model, not run on hardware.</>,
        ]}
        full={[
          <>The amplitudes are exact: the oracle, the diffusion and the overshoot past the best step are what the real algorithm does.</>,
          <>The step counts at real sizes, about (&pi;/4)&middot;2<sup>k/2</sup> for a k-bit key, are the real ones.</>,
        ]}
        sources={[
          { label: 'Grover, arXiv quant-ph/9605043', href: 'https://arxiv.org/abs/quant-ph/9605043' },
          { label: 'Zalka, arXiv quant-ph/9711070', href: 'https://arxiv.org/abs/quant-ph/9711070' },
          { label: 'FIPS 203 (ML-KEM)', href: 'https://nvlpubs.nist.gov/nistpubs/fips/nist.fips.203.pdf' },
        ]}
      />
    </LearnSection>
  );
}