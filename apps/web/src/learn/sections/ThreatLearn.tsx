import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { TOY_G, TOY_P, powMod, u32be } from '@qday/attack';
import { type Sealed, openWithKey, sealWithKey, sessionKey } from '@qday/kyber';
import { C, clamp01, easeOut, lerp, mono, seg, window01 } from '../anim';
import { chapterById, labHref } from '../chapters';
import { Box, CopyTag, Key, Padlock, Person, Pot } from '../figures';
import type { FilmClip } from '../Film';
import { Challenge, LearnSection, Leveled, Predict, Quiz, RealVsToy, StoryCard } from '../kit';
import { type FilmSceneProps, Scene } from '../Scene';
import { ShowMe } from '../ShowMe';
import { Term } from '../Term';

/* ---------- 1. The magic padlock (a KEM) ---------- */

function PadlockScene({ time }: FilmSceneProps) {
  return (
    <Scene
      time={time}
      label="Bob sends Alice an open padlock; Alice locks a fresh key in a box with it; only Bob's private key opens the box, while Eve copies everything."
      duration={10.5}
      captions={[
        { at: 0, text: 'Bob makes a padlock that only his private key opens. The open padlock is his public key.' },
        { at: 1.5, text: 'He sends the open padlock. Eve copies it, but a padlock can only lock.' },
        { at: 3.6, text: "Alice makes a fresh random key and locks it in a box with Bob's padlock." },
        { at: 5.6, text: "The locked box crosses the wire. Eve copies that too, and can't open it." },
        { at: 7.6, text: "Only Bob's private key opens the box." },
        { at: 8.8, text: 'Now Alice and Bob share the same secret key and Eve has nothing useful. ML-KEM works like this.' },
      ]}
    >
      {(t) => {
        const ax = 92;
        const bx = 548;
        const wire = 205;
        const toAlice = seg(t, 1.5, 3.4);
        const lockAtBox = seg(t, 4.6, 5.2);
        const closed = seg(t, 5.0, 5.5);
        const toBob = seg(t, 5.6, 7.5);
        const unlock = seg(t, 8.0, 8.5);
        const boxX = lerp(ax + 78, bx - 78, toBob);
        const lockX = t < 4.6 ? lerp(bx - 78, ax + 78, toAlice) : boxX;
        const lockY = lerp(wire - 8, wire + 18, lockAtBox);
        const lockScale = lerp(1, 0.72, lockAtBox);
        const lockOpen = t < 5.0 ? 1 : t < 8.0 ? 1 - closed : unlock;
        const boxIn = seg(t, 3.6, 4.0);
        const keyDrop = seg(t, 4.0, 4.7);
        const lid = t < 8.2 ? 0 : seg(t, 8.2, 8.7);
        const keyOut = seg(t, 8.5, 9.2, easeOut);
        const privateKeyX = lerp(bx + 56, bx - 78 + 20, seg(t, 7.6, 8.1));
        const privateKeyY = lerp(244, wire + 24, seg(t, 7.6, 8.1));
        const done = seg(t, 9.0, 9.8);
        return (
          <>
            <line x1={150} y1={wire} x2={490} y2={wire} stroke={C.line} strokeWidth={2} strokeDasharray="6 8" />
            <Person x={ax} y={292} name="Alice" color={C.violet} />
            <Person x={bx} y={292} name="Bob" color={C.cyan} />
            <Person x={320} y={96} name="Eve" color={C.red} note="copies everything" />

            {/* Eve's copies */}
            <g opacity={seg(t, 2.4, 2.9)}>
              <Padlock x={196} y={110} open={1} color={C.cyan} scale={0.62} opacity={0.65} />
              <CopyTag x={196} y={146} />
            </g>
            <g opacity={seg(t, 6.4, 6.9)}>
              <Box x={444} y={112} color={C.violet} scale={0.62} opacity={0.65} />
              <Padlock x={444} y={124} open={0} color={C.cyan} scale={0.5} opacity={0.65} />
              <CopyTag x={444} y={150} />
            </g>

            {/* Bob's private key */}
            <Key x={privateKeyX} y={privateKeyY} color={C.cyan} opacity={t < 8.6 ? 1 : 1 - seg(t, 8.6, 9.0)} rotate={seg(t, 7.9, 8.3) * 90} />
            <text x={bx + 56} y={268} textAnchor="middle" fill={C.text3} style={mono} fontSize={13} opacity={1 - seg(t, 7.4, 7.8)}>
              private
            </text>

            {/* The box with Alice's fresh key */}
            <g opacity={boxIn}>
              <Box x={boxX} y={wire + 10} color={C.violet} lid={lid} />
            </g>
            <Key x={ax + 78} y={lerp(wire - 52, wire + 6, keyDrop)} color={C.violet} opacity={t < 3.6 ? 0 : 1 - seg(t, 4.5, 4.75)} />
            <Padlock x={lockX} y={lockY} open={lockOpen} color={C.cyan} scale={lockScale} />

            {/* The shared key, on both sides */}
            <Key x={lerp(bx - 78, bx, keyOut)} y={lerp(wire + 6, 226, keyOut)} color={C.violet} opacity={t < 8.5 ? 0 : 1} />
            <Key x={ax} y={226} color={C.violet} opacity={done} />
            <g opacity={done}>
              <text x={320} y={318} textAnchor="middle" fill={C.text} style={mono} fontSize={16}>
                Alice and Bob: the same key
              </text>
              <text x={320} y={342} textAnchor="middle" fill={C.red} style={mono} fontSize={14}>
                Eve: an open padlock and a locked box
              </text>
            </g>
          </>
        );
      }}
    </Scene>
  );
}

/* ---------- 2. Mixing paint (Diffie-Hellman) ---------- */

type Paint = { name: string; hex: string; secret: number };
const COMMON = '#F2C94C';
const ALICE_PAINTS: Paint[] = [
  { name: 'red', hex: '#E5484D', secret: 3 },
  { name: 'violet', hex: '#8B7CFF', secret: 6 },
  { name: 'teal', hex: '#2BB3A3', secret: 9 },
  { name: 'pink', hex: '#E0679E', secret: 13 },
];
const BOB_PAINTS: Paint[] = [
  { name: 'blue', hex: '#3E7BFA', secret: 4 },
  { name: 'green', hex: '#4CC38A', secret: 15 },
  { name: 'orange', hex: '#F08C3A', secret: 7 },
  { name: 'navy', hex: '#3A4BB0', secret: 18 },
];

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const hexOf = (c: number[]) => `#${c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('')}`;
/** Paint mixes darker than light: average in linear light, then dim a little per extra paint. */
function mix(hexes: string[], dim: number) {
  const lin = hexes.map((h) => rgb(h).map((v) => v ** 2.2));
  const avg = [0, 1, 2].map((i) => lin.reduce((s, c) => s + c[i]!, 0) / lin.length);
  return hexOf(avg.map((v) => (v * dim) ** (1 / 2.2)));
}
const blend = (from: string, to: string, k: number) => {
  const a = rgb(from);
  const b = rgb(to);
  return hexOf(a.map((v, i) => lerp(v, b[i]!, clamp01(k))));
};

function Swatches({ who, paints, value, onChange }: { who: string; paints: Paint[]; value: number; onChange: (i: number) => void }) {
  return (
    <div role="radiogroup" aria-label={`${who}'s secret colour`} className="flex items-center gap-2">
      <span className="hud-label w-14 text-text-3">{who}</span>
      {paints.map((p, i) => (
        <button
          key={p.name}
          type="button"
          role="radio"
          aria-checked={value === i}
          aria-label={p.name}
          title={p.name}
          onClick={() => onChange(i)}
          className={`size-7 rounded-full border-2 transition-transform ${value === i ? 'scale-110 border-text' : 'border-transparent hover:scale-105'}`}
          style={{ backgroundColor: p.hex }}
        />
      ))}
    </div>
  );
}

function PaintScene({ time }: FilmSceneProps) {
  const [ai, setAi] = useState(1);
  const [bi, setBi] = useState(1);
  const alice = ALICE_PAINTS[ai]!;
  const bob = BOB_PAINTS[bi]!;
  const A = mix([COMMON, alice.hex], 0.92);
  const B = mix([COMMON, bob.hex], 0.92);
  const s = mix([COMMON, alice.hex, bob.hex], 0.82);
  const eve = mix([A, B], 0.92);
  const p = 23;
  const g = 5;
  const nA = powMod(g, alice.secret, p);
  const nB = powMod(g, bob.secret, p);
  const nS = powMod(nB, alice.secret, p);

  return (
    <div className="flex flex-col gap-4">
      <Scene
      time={time}
        key={`${ai}-${bi}`}
        label="Alice and Bob each mix a secret colour into a public yellow, swap the mixtures in public, add their secret again and get the same brown; Eve's mix of the two public mixtures is a different colour."
        duration={8.2}
        captions={[
          { at: 0, text: 'Everyone knows the common paint. Alice and Bob each keep one secret colour.' },
          { at: 1.2, text: 'Each mixes their secret into the common paint.' },
          { at: 2.8, text: 'They swap the mixtures in public. Eve copies both.' },
          { at: 5.2, text: 'Each adds their own secret again: three paints, so the same colour on both sides.' },
          { at: 6.6, text: "Eve can only mix the two public mixtures. That isn't the same colour, and paint can't be un-mixed." },
        ]}
      >
        {(t) => {
          const L = 105;
          const R = 535;
          const mixIn = seg(t, 1.2, 2.6);
          const go1 = seg(t, 2.8, 4.0);
          const go2 = seg(t, 4.0, 5.2);
          const finalMix = seg(t, 5.2, 6.4);
          const eveMix = seg(t, 6.6, 7.6);
          // Alice's mixture takes the upper lane, Bob's the lower, so they never cross.
          const aX = t < 4 ? lerp(L, 320, go1) : lerp(320, R, go2);
          const aY = t < 4 ? lerp(200, 175, go1) : lerp(175, 300, go2);
          const bX = t < 4 ? lerp(R, 320, go1) : lerp(320, L, go2);
          const bY = t < 4 ? lerp(200, 262, go1) : lerp(262, 300, go2);
          const copies = seg(t, 3.6, 4.0) * (1 - eveMix);
          const pour1 = window01(t, 1.2, 2.8, 0.25);
          const pour2 = window01(t, 5.2, 6.6, 0.25);
          return (
            <>
              <text x={L} y={30} textAnchor="middle" fill={C.violet} style={mono} fontSize={16}>
                Alice
              </text>
              <text x={320} y={30} textAnchor="middle" fill={C.text3} style={mono} fontSize={16}>
                public: Eve sees it
              </text>
              <text x={R} y={30} textAnchor="middle" fill={C.cyan} style={mono} fontSize={16}>
                Bob
              </text>
              <line x1={210} y1={46} x2={210} y2={340} stroke={C.line} strokeDasharray="4 6" />
              <line x1={430} y1={46} x2={430} y2={340} stroke={C.line} strokeDasharray="4 6" />

              <Pot x={L} y={95} fill={alice.hex} label="secret" />
              <Pot x={320} y={95} fill={COMMON} label="common" />
              <Pot x={R} y={95} fill={bob.hex} label="secret" />

              <g stroke={C.text3} strokeWidth={1.5} strokeDasharray="3 5" opacity={pour1}>
                <line x1={L} y1={150} x2={L} y2={170} />
                <line x1={R} y1={150} x2={R} y2={170} />
                <line x1={292} y1={116} x2={136} y2={186} />
                <line x1={348} y1={116} x2={504} y2={186} />
              </g>
              {t < 5.2 && (
                <>
                  <Pot x={aX} y={aY} fill={blend(COMMON, A, mixIn)} opacity={seg(t, 1.0, 1.4)} />
                  <Pot x={bX} y={bY} fill={blend(COMMON, B, mixIn)} opacity={seg(t, 1.0, 1.4)} />
                </>
              )}

              {/* What Eve keeps: copies of both public mixtures */}
              <g opacity={copies}>
                <Pot x={320} y={lerp(175, 218, eveMix)} fill={A} />
                <Pot x={320} y={lerp(262, 218, eveMix)} fill={B} />
              </g>
              <g opacity={copies}>
                <CopyTag x={378} y={175} />
                <CopyTag x={378} y={262} />
              </g>

              <g stroke={C.text3} strokeWidth={1.5} strokeDasharray="3 5" opacity={pour2}>
                <line x1={L} y1={150} x2={L} y2={270} />
                <line x1={R} y1={150} x2={R} y2={270} />
              </g>
              {t >= 5.2 && (
                <>
                  <Pot x={L} y={300} fill={blend(B, s, finalMix)} />
                  <Pot x={R} y={300} fill={blend(A, s, finalMix)} />
                </>
              )}
              <g opacity={seg(t, 6.2, 6.6)}>
                <text x={L} y={350} textAnchor="middle" fill={C.green} style={mono} fontSize={14}>
                  same colour
                </text>
                <text x={R} y={350} textAnchor="middle" fill={C.green} style={mono} fontSize={14}>
                  same colour
                </text>
              </g>

              <Pot x={320} y={218} fill={eve} opacity={eveMix} />
              <text x={320} y={278} textAnchor="middle" fill={C.red} style={mono} fontSize={14} opacity={seg(t, 7.3, 7.7)}>
                Eve: a different colour
              </text>
              {/* Side by side, so the difference is easy to see */}
              <g opacity={seg(t, 7.6, 8.0)}>
                <rect x={264} y={296} width={54} height={28} fill={s} stroke={C.green} strokeWidth={1.5} />
                <rect x={322} y={296} width={54} height={28} fill={eve} stroke={C.red} strokeWidth={1.5} />
                <text x={291} y={344} textAnchor="middle" fill={C.green} style={mono} fontSize={12}>
                  shared
                </text>
                <text x={349} y={344} textAnchor="middle" fill={C.red} style={mono} fontSize={12}>
                  Eve
                </text>
              </g>
            </>
          );
        }}
      </Scene>
      {time === undefined && (
      <div className="flex flex-col gap-2 border border-line bg-surface/50 p-4">
        <p className="hud-label text-text-3">Pick the secret colours</p>
        <Swatches who="Alice" paints={ALICE_PAINTS} value={ai} onChange={setAi} />
        <Swatches who="Bob" paints={BOB_PAINTS} value={bi} onChange={setBi} />
        <Leveled
          simple={null}
          standard={
            <p className="mt-2 font-mono text-xs leading-relaxed text-text-2">
              The same game with numbers, on a 23-hour clock with g = 5: Alice&apos;s secret a = {alice.secret} gives A = {nA},
              Bob&apos;s secret b = {bob.secret} gives B = {nB}, and both compute s = {nS}.
            </p>
          }
          expert={
            <p className="mt-1 font-mono text-xs leading-relaxed text-text-3">
              B<sup>a</sup> mod 23 = {powMod(nB, alice.secret, p)} and A<sup>b</sup> mod 23 = {powMod(nA, bob.secret, p)}: both are 5
              <sup>ab</sup> mod 23. Computed live.
            </p>
          }
        />
      </div>
      )}
    </div>
  );
}

/* ---------- 3. Harvest now, decrypt later ---------- */

function HarvestScene({ time }: FilmSceneProps) {
  const yearX = (year: number) => 60 + ((year - 2026) * 520) / 14;
  return (
    <Scene
      time={time}
      label="Eve stores every recorded message for years; on Q-Day the boxes locked only with Diffie-Hellman open, while the hybrid boxes stay shut."
      duration={9.5}
      captions={[
        { at: 0, text: 'Every message Eve copies goes into storage. Today she can open none of them.' },
        { at: 3, text: "Storage is cheap and ciphertext doesn't age, so she keeps everything." },
        { at: 5, text: "Years pass. The secrets inside still matter: that's x in Mosca's inequality." },
        { at: 6, text: "Q-Day: a large quantum computer runs Shor's algorithm on the old key exchange." },
        { at: 7, text: 'Lane-1 boxes open: their key came from Diffie-Hellman alone. Lane-2 boxes stay shut: they also need K from ML-KEM.' },
      ]}
    >
      {(t) => {
        const year = t < 5 ? lerp(2026, 2033, clamp01(t / 5)) : lerp(2033, 2036, seg(t, 5, 6));
        const qday = seg(t, 6, 6.5);
        return (
          <>
            <rect x={130} y={52} width={380} height={196} fill="none" stroke={C.line} strokeDasharray="5 7" />
            <text x={142} y={74} fill={C.text3} style={mono} fontSize={14}>
              Eve&apos;s storage
            </text>
            <text x={122} y={128} textAnchor="end" fill={C.gold} style={mono} fontSize={13}>
              lane 1
            </text>
            <text x={122} y={206} textAnchor="end" fill={C.cyan} style={mono} fontSize={13}>
              lane 2
            </text>
            {Array.from({ length: 8 }, (_, i) => {
              const appear = seg(t, 0.4 + i * 0.55, 0.75 + i * 0.55);
              const x = 168 + i * 44;
              const opens = seg(t, 6.9 + i * 0.16, 7.2 + i * 0.16);
              const shake = t > 7 && t < 8.4 ? Math.sin(t * 40 + i) * 1.6 * (1 - seg(t, 8, 8.4)) : 0;
              return (
                <g key={i} opacity={appear}>
                  <Box x={x} y={120} color={opens > 0.5 ? C.red : C.gold} lid={opens} scale={0.62} />
                  <Padlock x={x} y={136} open={opens} color={opens > 0.5 ? C.red : C.gold} scale={0.42} />
                  <g transform={`translate(${shake} 0)`}>
                    <Box x={x} y={198} color={C.cyan} scale={0.62} />
                    <Padlock x={x - 8} y={214} color={opens > 0.5 ? C.red : C.gold} open={opens} scale={0.4} />
                    <Padlock x={x + 8} y={214} color={C.cyan} scale={0.4} />
                  </g>
                </g>
              );
            })}
            <g opacity={seg(t, 8.4, 8.9)}>
              <text x={522} y={128} fill={C.red} style={mono} fontSize={14}>
                read
              </text>
              <text x={522} y={206} fill={C.green} style={mono} fontSize={14}>
                sealed
              </text>
            </g>

            <line x1={60} y1={300} x2={580} y2={300} stroke={C.line} strokeWidth={2} />
            {[2026, 2028, 2030, 2032, 2034, 2036, 2038, 2040].map((y) => (
              <g key={y}>
                <line x1={yearX(y)} y1={295} x2={yearX(y)} y2={305} stroke={C.text3} />
                <text x={yearX(y)} y={326} textAnchor="middle" fill={C.text3} style={mono} fontSize={13}>
                  {y}
                </text>
              </g>
            ))}
            <circle cx={yearX(year)} cy={300} r={6} fill={C.violet} />
            <g opacity={qday}>
              <line x1={yearX(2036)} y1={262} x2={yearX(2036)} y2={300} stroke={C.red} strokeWidth={2} strokeDasharray="6 5" />
              <text x={yearX(2036)} y={348} textAnchor="middle" fill={C.red} style={mono} fontSize={14}>
                Q-Day (date unknown)
              </text>
            </g>
          </>
        );
      }}
    </Scene>
  );
}

/* ---------- 4. Baby-step giant-step on a toy clock ---------- */

const RING = { cx: 430, cy: 186, r: 122 };
const pos = (k: number, r = RING.r) => {
  const angle = ((-90 + k * 10) * Math.PI) / 180;
  return { x: RING.cx + r * Math.cos(angle), y: RING.cy + r * Math.sin(angle) };
};
const GIANT = [6, 29, 23, 31, 8];

function TrackScene({ time }: FilmSceneProps) {
  return (
    <Scene
      time={time}
      label="On a 36-step clock with g = 2 and p = 37, six flags are planted for 2 to the 0 through 2 to the 5; starting from the value 6, four giant jumps back land on a flag, giving the secret 27."
      duration={11}
      captions={[
        { at: 0, text: 'A toy version: p = 37, g = 2, and a secret x somewhere among 36 positions. Plant flags: 2^0 to 2^5.' },
        { at: 3, text: "Alice's secret took her to the value 6. The attacker sees that value, not the position (we draw it so you can follow)." },
        { at: 4.2, text: 'Giant steps: jump back 6 positions at a time (multiply by 2^-6) and check each new value against the flags.' },
        { at: 8.0, text: 'The value 8 is flag 3. Four giant jumps of 6, plus 3: x = 4 \u00d7 6 + 3 = 27.' },
        { at: 9.6, text: 'Ten multiplications instead of up to 36. At X25519 size, the flag table alone would need 2^126 entries.' },
      ]}
    >
      {(t) => {
        const jumps = Array.from({ length: 4 }, (_, i) => seg(t, 4.4 + i, 5.0 + i));
        const done = jumps.filter((j) => j >= 1).length;
        const moving = jumps.findIndex((j) => j > 0 && j < 1);
        const from = 27 - 6 * (moving >= 0 ? moving : done);
        const at = moving >= 0 ? lerp(from, from - 6, jumps[moving]!) : 27 - 6 * done;
        const dot = pos(at);
        const value = GIANT[Math.min(done, 4)]!;
        const matched = done >= 4;
        return (
          <>
            <circle cx={RING.cx} cy={RING.cy} r={RING.r} fill="none" stroke={C.line} strokeWidth={2} />
            {Array.from({ length: 36 }, (_, k) => {
              const p = pos(k);
              return <circle key={k} cx={p.x} cy={p.y} r={k % 6 === 0 ? 3.5 : 2.2} fill={C.text3} />;
            })}
            {[0, 6, 12, 18, 24, 30].map((k) => {
              const p = pos(k, RING.r - 38);
              return (
                <text key={k} x={p.x} y={p.y + 5} textAnchor="middle" fill={C.text3} style={mono} fontSize={13}>
                  {k}
                </text>
              );
            })}

            {/* The flag table */}
            <text x={40} y={52} fill={C.gold} style={mono} fontSize={14}>
              flags (baby steps)
            </text>
            {[1, 2, 4, 8, 16, 32].map((v, j) => {
              const shown = seg(t, 0.3 + j * 0.45, 0.6 + j * 0.45);
              const p = pos(j);
              const hit = matched && j === 3;
              return (
                <g key={j} opacity={shown}>
                  <text x={40} y={84 + j * 26} fill={hit ? C.green : C.text2} style={mono} fontSize={15}>
                    2
                    <tspan dy={-7} fontSize={11}>
                      {j}
                    </tspan>
                    <tspan dy={7}> = {v}</tspan>
                  </text>
                  <path d={`M ${p.x} ${p.y} V ${p.y - 22} L ${p.x + 12} ${p.y - 16} L ${p.x} ${p.y - 11}`} fill={hit ? C.green : C.gold} stroke={hit ? C.green : C.gold} strokeWidth={1.5} />
                </g>
              );
            })}

            {/* Where Alice landed, then the giant jumps */}
            <g opacity={seg(t, 3, 3.4)}>
              {jumps.map((j, i) => {
                if (j <= 0) return null;
                const a = 27 - 6 * i;
                const steps = 12;
                const pts = Array.from({ length: steps + 1 }, (_, s) => {
                  const k = a - (6 * s * Math.min(j, 1)) / steps;
                  const p = pos(k, RING.r - 18);
                  return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
                }).join(' ');
                return <polyline key={i} points={pts} fill="none" stroke={C.red} strokeWidth={2} opacity={0.7} />;
              })}
              <circle cx={dot.x} cy={dot.y} r={8} fill={matched ? C.green : C.red} />
              <text x={40} y={262} fill={C.text3} style={mono} fontSize={14}>
                landed on value
              </text>
              <text x={40} y={292} fill={matched ? C.green : C.red} style={mono} fontSize={24}>
                {value}
                {t >= 4.4 && (matched ? '  = flag 3' : '  no flag')}
              </text>
              <text x={40} y={322} fill={C.text3} style={mono} fontSize={13}>
                giant jumps: {done}
              </text>
            </g>
            <g opacity={seg(t, 8.6, 9.1)}>
              <text x={RING.cx} y={RING.cy - 4} textAnchor="middle" fill={C.text} style={mono} fontSize={18}>
                x = 4 &times; 6 + 3
              </text>
              <text x={RING.cx} y={RING.cy + 22} textAnchor="middle" fill={C.green} style={mono} fontSize={22}>
                = 27
              </text>
            </g>
          </>
        );
      }}
    </Scene>
  );
}

/* ---------- 5. Two locks on one door (the hybrid) ---------- */

function TwoLocksScene({ time }: FilmSceneProps) {
  return (
    <Scene
      time={time}
      label="A door with a Diffie-Hellman lock and an ML-KEM-768 lock: a quantum attacker opens the first but not the second; a hypothetical flaw in ML-KEM would open the second but not the first; the door stays shut both times."
      duration={9.6}
      captions={[
        { at: 0, text: "Lane 2's key is locked twice: by Diffie-Hellman and by ML-KEM-768. Opening it needs both." },
        { at: 1.6, text: "A quantum computer picks the Diffie-Hellman lock with Shor's algorithm..." },
        { at: 3.4, text: '...but the ML-KEM lock holds, so the door stays shut.' },
        { at: 4.8, text: 'And if someone ever found a flaw in the young ML-KEM...' },
        { at: 6.6, text: '...the classical lock would still hold against them.' },
        { at: 8, text: "Either way the door stays shut. That's a hybrid. Chrome uses the same idea: X25519 with ML-KEM-768." },
      ]}
    >
      {(t) => {
        const second = t >= 4.6;
        const end = seg(t, 8.0, 8.4);
        // Phase 1: the quantum attack opens Diffie-Hellman. Phase 2: a hypothetical flaw opens ML-KEM. Then both reset.
        const goldOpen = second ? 0 : seg(t, 2.6, 3.0);
        const cyanOpen = second ? seg(t, 5.8, 6.2) * (1 - end) : 0;
        const cyanShake = !second && t > 3.4 && t < 4.4 ? Math.sin(t * 50) * 3 : 0;
        const goldShake = second && t > 6.6 && t < 7.6 ? Math.sin(t * 50) * 3 : 0;
        const toolX = second
          ? t < 6.2
            ? lerp(600, 366, seg(t, 4.8, 5.8))
            : lerp(366, 274, seg(t, 6.2, 6.6))
          : t < 3.0
            ? lerp(40, 274, seg(t, 1.6, 2.6))
            : lerp(274, 366, seg(t, 3.0, 3.4));
        const toolOn = second ? window01(t, 4.7, 7.9) : window01(t, 1.4, 4.5);
        const heading = t >= 8 ? 'a hybrid: two locks, one door' : second ? 'if ML-KEM had a hidden flaw' : 'if a large quantum computer arrives';
        return (
          <>
            <text x={320} y={32} textAnchor="middle" fill={t >= 8 ? C.green : C.text3} style={mono} fontSize={16}>
              {heading}
            </text>
            <rect x={220} y={54} width={200} height={250} rx={4} fill={C.surface} stroke={C.line} strokeWidth={2} />
            <rect x={232} y={66} width={176} height={226} rx={2} fill="none" stroke={C.line} strokeWidth={1} />
            <circle cx={398} cy={278} r={5} fill={C.text3} />
            <g transform={`translate(${goldShake} 0)`}>
              <Padlock x={274} y={180} open={goldOpen} color={goldOpen > 0.5 ? C.red : C.gold} scale={1.4} />
            </g>
            <g transform={`translate(${cyanShake} 0)`}>
              <Padlock x={366} y={180} open={cyanOpen} color={cyanOpen > 0.5 ? C.red : C.cyan} scale={1.4} />
            </g>
            <text x={274} y={234} textAnchor="middle" fill={C.gold} style={mono} fontSize={14}>
              Diffie-
            </text>
            <text x={274} y={252} textAnchor="middle" fill={C.gold} style={mono} fontSize={14}>
              Hellman
            </text>
            <text x={366} y={234} textAnchor="middle" fill={C.cyan} style={mono} fontSize={14}>
              ML-KEM
            </text>
            <text x={366} y={252} textAnchor="middle" fill={C.cyan} style={mono} fontSize={14}>
              -768
            </text>
            {/* The attacker: a quantum computer first, a hypothetical cryptanalysis second */}
            <g transform={`translate(${toolX} 112)`} opacity={toolOn}>
              {second ? (
                <path d="M -12 -12 L 12 12 M 12 -12 L -12 12" stroke={C.red} strokeWidth={3} strokeLinecap="round" />
              ) : (
                <>
                  <circle r={9} fill={C.violet} />
                  <ellipse rx={21} ry={7} fill="none" stroke={C.violet} strokeWidth={2} transform={`rotate(${t * 120})`} />
                </>
              )}
            </g>
            <g opacity={window01(t, 3.4, 4.6) + window01(t, 6.6, 8.0)}>
              <text x={320} y={336} textAnchor="middle" fill={C.green} style={mono} fontSize={17}>
                door still shut
              </text>
            </g>
            <text x={320} y={336} textAnchor="middle" fill={C.green} style={mono} fontSize={17} opacity={end}>
              opening it needs both keys
            </text>
          </>
        );
      }}
    </Scene>
  );
}

/* ---------- Break it yourself: try to open lane 2 ---------- */

type Attempt = { tries: number; opened: number; ms: number; running: boolean };

function OpenLaneTwo() {
  const [setup, setSetup] = useState<{ s: Uint8Array; sealed: Sealed } | null>(null);
  const [state, setState] = useState<Attempt>({ tries: 0, opened: 0, ms: 0, running: false });
  const alive = useRef(true);
  const busy = useRef(false);

  useEffect(() => {
    alive.current = true;
    void (async () => {
      const K = crypto.getRandomValues(new Uint8Array(32));
      const a = 2 + (crypto.getRandomValues(new Uint32Array(1))[0]! % (TOY_P - 3));
      const s = u32be(powMod(TOY_G, a, TOY_P));
      const sealed = await sealWithKey(await sessionKey(K, s), 'Lane 2 is still sealed.');
      if (alive.current) setSetup({ s, sealed });
    })();
    return () => {
      alive.current = false;
    };
  }, []);

  async function attack(count: number) {
    if (!setup || busy.current) return;
    busy.current = true;
    setState((st) => ({ ...st, running: true }));
    let tried = 0;
    while (tried < count && alive.current) {
      const batch = Math.min(250, count - tried);
      let opened = 0;
      const t0 = performance.now();
      for (let i = 0; i < batch; i++) {
        const guess = crypto.getRandomValues(new Uint8Array(32));
        if ((await openWithKey(await sessionKey(guess, setup.s), setup.sealed)) !== null) opened++;
      }
      const dt = performance.now() - t0;
      tried += batch;
      setState((st) => ({ ...st, tries: st.tries + batch, opened: st.opened + opened, ms: st.ms + dt }));
      // Let the page breathe between batches; only the guessing time counts towards the speed.
      await new Promise((r) => requestAnimationFrame(r));
    }
    busy.current = false;
    if (alive.current) setState((st) => ({ ...st, running: false }));
  }

  const rate = state.ms > 0 ? (state.tries * 1000) / state.ms : 0;
  // Trying all 2^256 keys at this rate, in units of the age of the universe (about 4.35e17 seconds).
  const exponent = rate > 0 ? Math.round(256 * Math.log10(2) - Math.log10(rate) - Math.log10(4.35e17)) : 0;
  const hex = setup ? Array.from(setup.s, (b) => b.toString(16).padStart(2, '0')).join(' ') : '';

  return (
    <Challenge title="Try to open lane 2 yourself">
      <p>
        Your browser just sealed this box with lane 2&apos;s recipe: AES-256-GCM, keyed by HKDF over a fresh 32-byte secret K
        (what ML-KEM-768 hands both sides) and a Diffie-Hellman secret s. You play the attacker after Q-Day, so you already
        have s. All you need is K.
      </p>
      <dl className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-x-4 gap-y-1 font-mono text-xs">
        <dt className="text-text-3">you have s</dt>
        <dd className="text-text">{hex || '\u2026'}</dd>
        <dt className="text-text-3">you need K</dt>
        <dd className="text-text">
          32 bytes: 2<sup>256</sup> possibilities
        </dd>
      </dl>
      <div className="flex flex-wrap gap-2">
        {[1000, 10000].map((n) => (
          <button
            key={n}
            type="button"
            disabled={!setup || state.running}
            onClick={() => void attack(n)}
            className="hud-label border border-break/60 bg-break/10 px-3 py-2 text-break transition-colors hover:bg-break/20 disabled:opacity-40"
          >
            Try {n.toLocaleString('en-US')} random keys
          </button>
        ))}
      </div>
      <div aria-live="polite" aria-busy={state.running} className="grid gap-x-6 gap-y-1 font-mono text-sm sm:grid-cols-3">
        <p>
          <span className="text-text-3">tried </span>
          <span className="tabular-nums text-text">{state.tries.toLocaleString('en-US')}</span>
        </p>
        <p>
          <span className="text-text-3">opened </span>
          <span className={state.opened > 0 ? 'text-pass' : 'text-text'}>{state.opened}</span>
        </p>
        <p>
          <span className="text-text-3">speed </span>
          <span className="tabular-nums text-text">
            {rate > 0 ? `${Math.round(rate).toLocaleString('en-US')} keys/s` : '\u2014'}
          </span>
        </p>
      </div>
      {rate > 0 && !state.running && (
        <p className="text-sm text-text-2">
          At this speed, trying every possible K would take about 10<sup>{exponent}</sup> times the age of the universe. Each
          guess is right with probability 2<sup>&minus;256</sup>, so a quantum computer helps little here: Grover&apos;s
          algorithm would still need about 2<sup>128</sup> steps.
        </p>
      )}
    </Challenge>
  );
}

/* ---------- The film: every scene above, back to back ---------- */

export const FILM: FilmClip[] = [
  { title: 'A padlock anyone can close', duration: 10.5, Scene: PadlockScene },
  { title: 'Mixing paint in public', duration: 8.2, Scene: PaintScene },
  { title: 'Harvest now, decrypt later', duration: 9.5, Scene: HarvestScene },
  { title: 'Flags on a running track', duration: 11, Scene: TrackScene },
  { title: 'Two locks on one door', duration: 9.6, Scene: TwoLocksScene },
];

/* ---------- The section ---------- */

export default function ThreatLearn() {
  const chapter = chapterById('threat');
  const questions = useMemo(
    () => [
      {
        q: 'In step 02, what does the eavesdropper manage to copy?',
        options: [
          'Everything that crosses the wire: public values, the ML-KEM ciphertext, nonces and ciphertexts',
          "Alice's secret a and the AES keys",
          'Nothing, because the connection is encrypted',
        ],
        answer: 0,
        why: "Secrets like a, b, dk, K and the AES keys never leave Alice's and Bob's machines. Everything on the wire can be recorded; it is encrypted, which is why the attacker waits.",
      },
      {
        q: 'Why does lane 1 open after Q-Day?',
        options: [
          "Shor's algorithm recovers the Diffie-Hellman secret, and that alone rebuilds lane 1's AES key",
          'A quantum computer breaks AES-256 directly',
          'The attacker guesses the AES key',
        ],
        answer: 0,
        why: "Lane 1's key is HKDF of the Diffie-Hellman secret s and nothing else. AES-256 itself is untouched; the key exchange is the weak point.",
      },
      {
        q: "In Mosca's inequality, what is z?",
        options: ['How long your data must stay secret', 'How long the move to new cryptography takes', 'How long until a quantum computer can read the data'],
        answer: 2,
        why: 'x is the shelf life, y the migration time and z the time to Q-Day. If x + y > z, some data will still matter when it becomes readable.',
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
          Room 00 showed the attack happening. Here is why each step works, one idea at a time: the padlock trick, the paint trick,
          the waiting game, the attack and the fix.
        </p>
      }
    >
      <StoryCard
        index={1}
        kicker="The idea"
        title="A padlock anyone can close"
        figure={<PadlockScene />}
        actions={<ShowMe to={labHref('threat', 1)}>Watch both lanes encrypt</ShowMe>}
      >
        <Leveled
          simple={
            <p>
              Bob hands out open padlocks that only his own key can open. Alice locks a fresh random key in a box with one and sends
              it. Eve sees everything and still can&apos;t open the box.
            </p>
          }
          standard={
            <p>
              This is a <Term id="kem">key encapsulation mechanism</Term>. The open padlock is Bob&apos;s{' '}
              <Term id="public-key">public key</Term>; the key that opens it is his <Term id="private-key">private key</Term>.{' '}
              <Term id="ml-kem-768">ML-KEM-768</Term> does exactly this in lane 2 of Room 00: Alice encapsulates a fresh 32-byte
              secret K, and only Bob&apos;s decapsulation key gets it back.
            </p>
          }
          expert={
            <p>
              In ML-KEM-768 the &ldquo;box&rdquo; is the 1,088-byte ciphertext and the &ldquo;padlock&rdquo; the 1,184-byte
              encapsulation key. K itself never crosses the wire: both sides derive it from Alice&apos;s random message m.
            </p>
          }
        />
      </StoryCard>

      <StoryCard
        index={2}
        kicker="The classic way"
        title="Mixing paint in public"
        figure={<PaintScene />}
        actions={<ShowMe to={labHref('threat', 1)}>See the real numbers in step 01</ShowMe>}
        flip
      >
        <Leveled
          simple={
            <p>
              Diffie-Hellman reaches the same goal with a different trick. Each side mixes a secret colour into a public one and they
              swap. Adding their own secret again gives both the same colour, and Eve can&apos;t un-mix paint.
            </p>
          }
          standard={
            <p>
              In numbers, each side raises g to a secret power on a clock: Alice sends A = g<sup>a</sup> mod p, Bob sends B = g
              <sup>b</sup> mod p, and both compute s = g<sup>ab</sup> mod p. Un-mixing paint is the{' '}
              <Term id="discrete-log">discrete logarithm</Term>, which normal computers can&apos;t do at real sizes.
            </p>
          }
          expert={
            <p>
              Room 00 uses p = 2<sup>32</sup> &minus; 209, the largest 32-bit <Term id="safe-prime">safe prime</Term>, with g = 5:
              a toy, so step 04 can break it in your browser. Real connections use <Term id="x25519">X25519</Term>, whose group has
              about 2<sup>252</sup> elements.
            </p>
          }
        />
      </StoryCard>

      <StoryCard
        index={3}
        kicker="The threat"
        title="Harvest now, decrypt later"
        figure={<HarvestScene />}
        actions={
          <>
            <ShowMe to={labHref('threat', 2)}>See what Eve copies</ShowMe>
            <Link
              to="/#mosca"
              className="inline-flex items-center gap-2 border border-line px-3 py-1.5 font-mono text-xs text-text-2 transition-colors hover:border-text-3 hover:text-text"
            >
              Try Mosca&apos;s calculator
            </Link>
          </>
        }
      >
        <Leveled
          simple={
            <p>
              Eve doesn&apos;t need to break anything today. She copies the locked messages, stores them, and waits for a big enough
              quantum computer.
            </p>
          }
          standard={
            <p>
              That&apos;s <Term id="hndl">harvest now, decrypt later</Term>. Copying costs almost nothing and ciphertext
              doesn&apos;t age. Once a <Term id="crqc">cryptographically relevant quantum computer</Term> exists,{' '}
              <Term id="shor">Shor&apos;s algorithm</Term> recovers the Diffie-Hellman secret and every recorded lane-1 message opens.
              Whether that hurts depends on how long the secret must last: <Term id="mosca">Mosca&apos;s inequality</Term>.
            </p>
          }
          expert={
            <p>
              With the default message, one recorded lane-1 exchange is 110 bytes on the wire; a single 20 TB drive holds about 182
              billion of them.
            </p>
          }
        />
      </StoryCard>

      <StoryCard
        index={4}
        kicker="Q-Day, at toy size"
        title="Flags on a running track"
        figure={<TrackScene />}
        actions={<ShowMe to={labHref('threat', 4)}>Run the attack in step 04</ShowMe>}
        flip
      >
        <Leveled
          simple={
            <p>
              To find Alice&apos;s secret, the attacker has to work out how many steps she took around a giant clock. Planting a few
              flags and jumping backwards in big strides finds it in about the square root of the tries.
            </p>
          }
          standard={
            <p>
              <Term id="bsgs">Baby-step giant-step</Term> stores g<sup>j</sup> for j &lt; m, then walks A&middot;g<sup>&minus;m</sup>,
              A&middot;g<sup>&minus;2m</sup> and so on until it lands on a stored value: x = i&middot;m + j. On Room 00&apos;s
              32-bit clock that is at most about 131,072 multiplications instead of 4.3 billion tries. It stands in for{' '}
              <Term id="shor">Shor&apos;s algorithm</Term>, which would be needed at real sizes.
            </p>
          }
          expert={
            <p>
              At X25519&apos;s size the table alone would need 2<sup>126</sup> entries, so no classical computer could run it. Shor&apos;s
              algorithm would find the secret in polynomial time on a large error-corrected machine.
            </p>
          }
        />
      </StoryCard>

      <StoryCard
        index={5}
        kicker="The fix"
        title="Two locks on one door"
        figure={<TwoLocksScene />}
        actions={<ShowMe to={labHref('threat', 5)}>See lane 2 stay sealed</ShowMe>}
      >
        <Leveled
          simple={
            <p>
              Lane 2 needs two secrets: the old Diffie-Hellman one and a new ML-KEM one. A quantum computer can pick the first lock
              but not the second, so the door stays shut.
            </p>
          }
          standard={
            <p>
              That&apos;s a <Term id="hybrid">hybrid key exchange</Term>: <Term id="hkdf">HKDF</Term> mixes K from ML-KEM-768 and
              s from Diffie-Hellman into one <Term id="aes-gcm">AES-256-GCM</Term> key. Breaking Diffie-Hellman gives s, but without
              K each guess at the key is right with probability 2<sup>&minus;256</sup>. Chrome does the same with{' '}
              <Term id="x25519mlkem768">X25519MLKEM768</Term>.
            </p>
          }
          expert={
            <p>
              If ML-KEM ever turned out to have a flaw, the classical half would still protect the session against today&apos;s
              attackers. That&apos;s why hybrids are the standard way through the transition.
            </p>
          }
        />
      </StoryCard>

      <Predict
        question="Q-Day arrives and the attacker learns Alice's Diffie-Hellman secret. What happens to lane 2?"
        options={[
          { id: 'opens', text: 'It opens, just like lane 1' },
          { id: 'sealed', text: 'It stays sealed: it also needs K from ML-KEM' },
          { id: 'guess', text: 'It opens after a few million guesses' },
        ]}
        answer="sealed"
        explain={
          <p>
            Lane 2&apos;s AES key is HKDF over K and s together. The attacker has s but not K, which never crossed the wire, and
            Shor&apos;s algorithm doesn&apos;t apply to the lattice problem under ML-KEM. Each guess at K is a 1 in 2
            <sup>256</sup> shot.
          </p>
        }
        show={<ShowMe to={labHref('threat', 5)}>See it in step 05</ShowMe>}
      />

      <OpenLaneTwo />

      <Quiz chapter={chapter} questions={questions} />

      <RealVsToy
        toy={[
          <>Diffie-Hellman uses a 32-bit prime so your browser can break it in milliseconds. Real connections use X25519, with about 2<sup>252</sup> group elements.</>,
          <>Baby-step giant-step plays the quantum computer&apos;s part. At real sizes only Shor&apos;s algorithm on a large error-corrected machine could do it.</>,
        ]}
        full={[
          <>ML-KEM-768 at full size: a 1,184-byte encapsulation key, a 1,088-byte ciphertext and a 32-byte secret.</>,
          <>HKDF-SHA-256 and AES-256-GCM, from your browser&apos;s own WebCrypto.</>,
          <>The harvest is real too: the bytes Eve copies are exactly the bytes on the wire.</>,
        ]}
        sources={[
          { label: 'Google: hybrid key exchange in Chrome', href: 'https://security.googleblog.com/2024/09/a-new-path-for-kyber-on-web.html' },
          { label: 'FIPS 203 (ML-KEM)', href: 'https://nvlpubs.nist.gov/nistpubs/fips/nist.fips.203.pdf' },
          { label: 'Mosca, IACR ePrint 2015/1075', href: 'https://eprint.iacr.org/2015/1075' },
        ]}
      />
    </LearnSection>
  );
}