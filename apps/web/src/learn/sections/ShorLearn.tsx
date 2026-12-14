import { useEffect, useMemo, useRef, useState } from 'react';
import { C, clamp01, easeInOut, lerp, mono, seg, window01 } from '../anim';
import { chapterById, labHref } from '../chapters';
import type { FilmClip } from '../Film';
import { Challenge, LearnSection, Leveled, Predict, Quiz, RealVsToy, StoryCard } from '../kit';
import { QiskitDlog } from '../QiskitDlog';
import { type FilmSceneProps, Scene } from '../Scene';
import { ShowMe } from '../ShowMe';
import { Term } from '../Term';

const fmt = (n: number | bigint) => n.toLocaleString('en-US');

/** Small check and cross marks drawn as paths, so they don't depend on the font. */
function Tick({ x, y, color, opacity = 1 }: { x: number; y: number; color: string; opacity?: number }) {
  return <path d={`M ${x - 5} ${y} L ${x - 1} ${y + 4} L ${x + 6} ${y - 5}`} fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" opacity={opacity} />;
}
function Cross({ x, y, color, opacity = 1 }: { x: number; y: number; color: string; opacity?: number }) {
  return <path d={`M ${x - 4} ${y - 4} L ${x + 4} ${y + 4} M ${x + 4} ${y - 4} L ${x - 4} ${y + 4}`} stroke={color} strokeWidth={2} strokeLinecap="round" opacity={opacity} />;
}

/* ---------- 1. Easy one way, hard the other ---------- */

const PRIMES = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53];

function OneWayScene({ time }: FilmSceneProps) {
  return (
    <Scene
      time={time}
      label="Multiplying 61 by 53 gives 3,233 in one step; going back takes 16 trial divisions. At RSA-2048 size, multiplying is still instant but the best classical attack needs about 2 to the 112 operations."
      duration={12}
      captions={[
        { at: 0, text: 'Multiplying two primes is one step for a computer. Going back, from the product to the primes, is factoring.' },
        { at: 1.2, text: '61 \u00d7 53 = 3,233: instant.' },
        { at: 2.6, text: 'Back from 3,233: try dividing by 2, 3, 5, 7 and so on...' },
        { at: 6.6, text: '...53 divides it after 16 tries: 3,233 = 53 \u00d7 61.' },
        { at: 7.4, text: 'At RSA size the primes have 1,024 bits each and n has 617 digits. Multiplying them still takes well under a microsecond.' },
        { at: 8.8, text: 'Factoring doesn\'t. NIST rates RSA-2048 at 112 bits of security: about 2^112 operations for the best known classical attack.' },
        { at: 10.4, text: "Even at 10^18 operations a second, that's over 100 million years." },
      ]}
    >
      {(t) => {
        const merge = seg(t, 1.2, 2.1);
        const small = 1 - seg(t, 7.0, 7.4);
        const big = seg(t, 7.4, 7.9);
        const tried = t < 2.6 ? 0 : Math.min(PRIMES.length, Math.floor((t - 2.6) / 0.25) + 1);
        const found = t >= 6.6;
        const hard = seg(t, 8.6, 9.1);
        const smallBottom = 1 - seg(t, 8.2, 8.6);
        return (
          <>
            <text x={40} y={44} fill={C.text} style={mono} fontSize={16}>
              multiplying
            </text>
            <text x={160} y={44} fill={C.green} style={mono} fontSize={14}>
              easy
            </text>
            <line x1={40} y1={168} x2={600} y2={168} stroke={C.line} />
            <text x={40} y={200} fill={C.text} style={mono} fontSize={16}>
              factoring
            </text>
            <text x={148} y={200} fill={C.red} style={mono} fontSize={14}>
              hard
            </text>

            {/* Top lane: 61 x 53 */}
            <g opacity={small}>
              <g opacity={1 - seg(t, 1.9, 2.1)}>
                <circle cx={lerp(90, 190, merge)} cy={104} r={24} fill={C.ink} stroke={C.violet} strokeWidth={2} />
                <text x={lerp(90, 190, merge)} y={112} textAnchor="middle" fill={C.text} style={mono} fontSize={20}>
                  61
                </text>
                <text x={240} y={112} textAnchor="middle" fill={C.text3} style={mono} fontSize={20} opacity={1 - merge}>
                  &times;
                </text>
                <circle cx={lerp(390, 290, merge)} cy={104} r={24} fill={C.ink} stroke={C.cyan} strokeWidth={2} />
                <text x={lerp(390, 290, merge)} y={112} textAnchor="middle" fill={C.text} style={mono} fontSize={20}>
                  53
                </text>
              </g>
              <g opacity={seg(t, 1.9, 2.2)}>
                <text x={240} y={114} textAnchor="middle" fill={C.text} style={mono} fontSize={30}>
                  3,233
                </text>
                <text x={420} y={112} fill={C.green} style={mono} fontSize={15}>
                  1 step
                </text>
              </g>
            </g>
            <g opacity={big}>
              <text x={40} y={102} fill={C.text2} style={mono} fontSize={16}>
                two 1,024-bit primes &rarr; a 617-digit n
              </text>
              <text x={40} y={134} fill={C.green} style={mono} fontSize={15}>
                well under a microsecond
              </text>
            </g>

            {/* Bottom lane: trial division of 3,233 */}
            <g opacity={smallBottom}>
              <text x={40} y={244} fill={C.text} style={mono} fontSize={20} opacity={seg(t, 2.3, 2.6)}>
                3,233 = ? &times; ?
              </text>
              {PRIMES.map((p, i) => {
                const x = 52 + i * 34;
                const shown = i < tried;
                const isHit = i === PRIMES.length - 1;
                const current = i === tried - 1 && !found;
                return (
                  <g key={p} opacity={shown ? 1 : 0.18}>
                    <rect
                      x={x - 15}
                      y={262}
                      width={30}
                      height={26}
                      rx={2}
                      fill={current ? C.elevated : C.ink}
                      stroke={isHit && found ? C.green : current ? C.text2 : C.line}
                      strokeWidth={isHit && found ? 2 : 1}
                    />
                    <text x={x} y={280} textAnchor="middle" fill={C.text2} style={mono} fontSize={13}>
                      {p}
                    </text>
                    {shown && !isHit && !current && <Cross x={x} y={302} color={C.red} />}
                    {isHit && found && <Tick x={x} y={302} color={C.green} />}
                  </g>
                );
              })}
              <text x={40} y={338} fill={C.green} style={mono} fontSize={16} opacity={seg(t, 6.6, 7.0)}>
                3,233 = 53 &times; 61, after 16 tries
              </text>
            </g>
            <g opacity={hard}>
              <text x={40} y={244} fill={C.text2} style={mono} fontSize={16}>
                RSA-2048, best known classical attack: about 2
                <tspan dy={-7} fontSize={11}>
                  112
                </tspan>
                <tspan dy={7}> operations</tspan>
              </text>
              <rect x={40} y={266} width={560} height={16} fill="none" stroke={C.line} />
              <rect x={40} y={266} width={1.5} height={16} fill={C.red} />
              <text x={40} y={304} fill={C.text3} style={mono} fontSize={14}>
                after a year at 10
                <tspan dy={-6} fontSize={10}>
                  18
                </tspan>
                <tspan dy={6}> operations a second: 0.0000006% done</tspan>
              </text>
              <text x={40} y={338} fill={C.red} style={mono} fontSize={16} opacity={seg(t, 10.4, 10.8)}>
                over 100 million years
              </text>
            </g>
          </>
        );
      }}
    </Scene>
  );
}

/* ---------- 2. The hidden rhythm ---------- */

const ORBIT = [1, 7, 4, 13];
const VALUE_COLOR: Record<number, string> = { 1: C.violet, 7: C.cyan, 4: C.gold, 13: C.green };
const on15 = (k: number, r = 100) => {
  const a = ((-90 + k * 24) * Math.PI) / 180;
  return { x: 150 + r * Math.cos(a), y: 186 + r * Math.sin(a) };
};
const HOPS = 8;
const HOP = 0.7;

function RhythmScene({ time }: FilmSceneProps) {
  return (
    <Scene
      time={time}
      label="On a 15-hour clock, repeatedly multiplying by 7 visits 1, 7, 4, 13 and returns to 1, so the period is 4; then 7 squared is 4 mod 15, and the greatest common divisors of 3 and 5 with 15 give 15 = 3 times 5."
      duration={12}
      captions={[
        { at: 0, text: 'Multiply by 7, keep the remainder after dividing by 15. Start at 1.' },
        { at: 0.8, text: '1, 7, 4, 13 and back to 1: the values go round a loop.' },
        { at: 3.6, text: 'The loop repeats forever. Its length is the period: r = 4.' },
        { at: 7.2, text: 'r is even, so look halfway: 7^2 = 49, which is 4 on this clock.' },
        { at: 8.4, text: 'gcd(4 \u2212 1, 15) = 3 and gcd(4 + 1, 15) = 5.' },
        { at: 9.8, text: 'So 15 = 3 \u00d7 5. The only hard part was the period, and that is the quantum computer\'s job.' },
      ]}
    >
      {(t) => {
        const u = clamp01((t - 0.8) / (HOPS * HOP)) * HOPS;
        const done = Math.floor(u);
        const part = easeInOut(u - done);
        const from = ORBIT[done % 4]!;
        const to = ORBIT[(done + 1) % 4]!;
        const a = on15(from);
        const b = on15(to);
        const marker = done >= HOPS ? on15(ORBIT[HOPS % 4]!) : { x: lerp(a.x, b.x, part), y: lerp(a.y, b.y, part) };
        const xNow = Math.min(HOPS, done + (part > 0.5 ? 1 : 0));
        const valueNow = ORBIT[xNow % 4]!;
        return (
          <>
            <circle cx={150} cy={186} r={100} fill="none" stroke={C.line} strokeWidth={2} />
            {Array.from({ length: 15 }, (_, k) => {
              const p = on15(k);
              const q = on15(k, 124);
              const lit = ORBIT.includes(k);
              return (
                <g key={k}>
                  <circle cx={p.x} cy={p.y} r={lit ? 4.5 : 2.5} fill={lit ? VALUE_COLOR[k] : C.text3} />
                  <text x={q.x} y={q.y + 5} textAnchor="middle" fill={lit ? C.text : C.text3} style={mono} fontSize={13}>
                    {k}
                  </text>
                </g>
              );
            })}
            {/* The loop drawn so far */}
            {Array.from({ length: Math.min(done, 4) }, (_, i) => {
              const p = on15(ORBIT[i]!);
              const q = on15(ORBIT[(i + 1) % 4]!);
              return <line key={i} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={C.violet} strokeWidth={2} opacity={0.55} />;
            })}
            <circle cx={marker.x} cy={marker.y} r={9} fill={VALUE_COLOR[valueNow]} stroke={C.ink} strokeWidth={2} />

            {/* The strip of x and 7^x mod 15 */}
            <text x={316} y={58} fill={C.text3} style={mono} fontSize={13}>
              x
            </text>
            <text x={316} y={100} fill={C.text3} style={mono} fontSize={13}>
              7
              <tspan dy={-6} fontSize={10}>
                x
              </tspan>
              <tspan dy={6}> mod 15</tspan>
            </text>
            {Array.from({ length: HOPS + 1 }, (_, i) => {
              const x = 334 + i * 30;
              const v = ORBIT[i % 4]!;
              const shown = i <= xNow;
              return (
                <g key={i} opacity={shown ? 1 : 0.15}>
                  <text x={x + 13} y={76} textAnchor="middle" fill={C.text3} style={mono} fontSize={13}>
                    {i}
                  </text>
                  <rect x={x} y={108} width={26} height={28} rx={2} fill={C.ink} stroke={VALUE_COLOR[v]} strokeWidth={1.5} />
                  <text x={x + 13} y={128} textAnchor="middle" fill={VALUE_COLOR[v]} style={mono} fontSize={14}>
                    {v}
                  </text>
                </g>
              );
            })}
            <g opacity={seg(t, 3.6, 4.1)}>
              {[0, 4].map((s) => (
                <g key={s}>
                  <path d={`M ${336 + s * 30} 146 v 8 h ${4 * 30 - 6} v -8`} fill="none" stroke={C.text2} strokeWidth={1.5} />
                  <text x={334 + s * 30 + 60} y={174} textAnchor="middle" fill={C.text} style={mono} fontSize={15}>
                    r = 4
                  </text>
                </g>
              ))}
            </g>

            {/* The classical finish */}
            <g opacity={seg(t, 7.2, 7.6)}>
              <text x={316} y={226} fill={C.text2} style={mono} fontSize={16}>
                7
                <tspan dy={-7} fontSize={11}>
                  2
                </tspan>
                <tspan dy={7}> = 49 &rarr; 4 (mod 15)</tspan>
              </text>
            </g>
            <text x={316} y={262} fill={C.text2} style={mono} fontSize={16} opacity={seg(t, 8.4, 8.8)}>
              gcd(4 &minus; 1, 15) = 3
            </text>
            <text x={316} y={292} fill={C.text2} style={mono} fontSize={16} opacity={seg(t, 8.8, 9.2)}>
              gcd(4 + 1, 15) = 5
            </text>
            <text x={316} y={334} fill={C.green} style={mono} fontSize={22} opacity={seg(t, 9.8, 10.3)}>
              15 = 3 &times; 5
            </text>
          </>
        );
      }}
    </Scene>
  );
}

/* ---------- 3. Waves that line up (the inverse QFT) ---------- */

const ORIGIN = { x: 96, y: 200 };
const ARM = 42;
/** The size of the sum of the four arrows at reading k: |sum_j e^{i pi k j / 2}|. */
function arrowSum(k: number) {
  let re = 0;
  let im = 0;
  for (let j = 0; j < 4; j++) {
    re += Math.cos((Math.PI / 2) * k * j);
    im += Math.sin((Math.PI / 2) * k * j);
  }
  return Math.hypot(re, im);
}

function InterferenceScene({ time }: FilmSceneProps) {
  return (
    <Scene
      time={time}
      label="For each reading k from 0 to 15, four arrows, one per value of x in the slice 0, 4, 8 and 12, are turned by 2 pi k x over 16 and added head to tail. They cancel except at k = 0, 4, 8 and 12, where they all point the same way and make the four peaks."
      duration={14}
      captions={[
        { at: 0, text: "Take one slice from the lab: the x where 7^x mod 15 = 1, so x = 0, 4, 8, 12. This register has 16 values so the picture stays readable; the lab's has 256." },
        { at: 1.0, text: 'For each possible reading k, every x adds one arrow, turned by 2\u03c0\u00b7k\u00b7x/16. Head to tail, they add up.' },
        { at: 1.6, text: 'k = 1: the four arrows close into a square and cancel. This reading never comes up.' },
        { at: 2.4, text: 'k = 2 and 3: they cancel too.' },
        { at: 3.9, text: 'k = 4: every arrow points the same way. They add up to a peak.' },
        { at: 5.2, text: 'The pattern repeats. Peaks only at 0, 4, 8 and 12: multiples of 16/r, with r = 4.' },
        { at: 12.4, text: 'Measuring lands on a peak. From that one number, ordinary maths gets r. Drag the slider to try any k.' },
      ]}
    >
      {(t) => {
        const u = Math.min(15, Math.max(0, (t - 1.0) / 0.75));
        const base = Math.floor(u);
        const k = Math.min(15, base + easeInOut(clamp01((u - base - 0.45) / 0.55)));
        const pts: { x: number; y: number }[] = [{ ...ORIGIN }];
        for (let j = 0; j < 4; j++) {
          const angle = (Math.PI / 2) * k * j;
          const last = pts[pts.length - 1]!;
          pts.push({ x: last.x + ARM * Math.cos(angle), y: last.y - ARM * Math.sin(angle) });
        }
        const end = pts[4]!;
        const size = arrowSum(k);
        const nearest = Math.round(k);
        const peak = Math.abs(k - nearest) < 0.05 && nearest % 4 === 0;
        return (
          <>
            {/* The slice */}
            <text x={40} y={34} fill={C.text3} style={mono} fontSize={13}>
              the slice: x = 0, 4, 8, 12
            </text>
            {Array.from({ length: 16 }, (_, x) => (
              <rect
                key={x}
                x={40 + x * 15}
                y={44}
                width={12}
                height={12}
                fill={x % 4 === 0 ? C.violet : 'none'}
                stroke={x % 4 === 0 ? C.violet : C.line}
              />
            ))}

            {/* The arrows, head to tail */}
            <circle cx={ORIGIN.x} cy={ORIGIN.y} r={3} fill={C.text3} />
            {pts.slice(0, 4).map((p, j) => {
              const q = pts[j + 1]!;
              const ang = Math.atan2(q.y - p.y, q.x - p.x);
              const hx = q.x - 9 * Math.cos(ang);
              const hy = q.y - 9 * Math.sin(ang);
              return (
                <g key={j}>
                  <line x1={p.x} y1={p.y} x2={hx} y2={hy} stroke={C.violet} strokeWidth={3} strokeLinecap="round" />
                  <path
                    d={`M ${q.x} ${q.y} L ${hx - 5 * Math.sin(ang)} ${hy + 5 * Math.cos(ang)} L ${hx + 5 * Math.sin(ang)} ${hy - 5 * Math.cos(ang)} Z`}
                    fill={C.violet}
                  />
                </g>
              );
            })}
            {size > 0.15 && (
              <line x1={ORIGIN.x} y1={ORIGIN.y} x2={end.x} y2={end.y} stroke={C.cyan} strokeWidth={2} strokeDasharray="5 5" />
            )}
            <text x={40} y={334} fill={peak ? C.green : C.text2} style={mono} fontSize={18}>
              k = {k.toFixed(1)}
            </text>
            <text x={150} y={334} fill={peak ? C.green : C.text3} style={mono} fontSize={14}>
              sum = {size.toFixed(2)} of 4
            </text>

            {/* The chances of each reading */}
            <text x={340} y={34} fill={C.text3} style={mono} fontSize={13}>
              chance of reading k
            </text>
            <line x1={336} y1={290} x2={612} y2={290} stroke={C.line} />
            {Array.from({ length: 16 }, (_, i) => {
              const reached = k >= i - 0.02;
              const height = i % 4 === 0 ? 200 : 0;
              const x = 340 + i * 17;
              return (
                <g key={i}>
                  {reached && height > 0 && <rect x={x} y={290 - height} width={13} height={height} fill={C.cyan} opacity={0.85} />}
                  {reached && height === 0 && <rect x={x} y={287} width={13} height={3} fill={C.text3} />}
                  {i % 4 === 0 && (
                    <text x={x + 6.5} y={310} textAnchor="middle" fill={C.text2} style={mono} fontSize={13}>
                      {i}
                    </text>
                  )}
                </g>
              );
            })}
            <rect x={340 + k * 17} y={290 - (200 * size * size) / 16} width={13} height={(200 * size * size) / 16} fill="none" stroke={C.text} strokeWidth={1.5} />
            <path d={`M ${346.5 + k * 17} 318 l -6 9 h 12 Z`} fill={C.text} />
            <text x={340} y={348} fill={C.text3} style={mono} fontSize={12} opacity={seg(t, 5.2, 5.6)}>
              each peak 1/4, everything else 0
            </text>
          </>
        );
      }}
    </Scene>
  );
}

/* ---------- 4. Reading the period off a peak ---------- */

const NUMLINE = { x0: 40, x1: 600, y: 104 };
const at = (v: number) => NUMLINE.x0 + v * (NUMLINE.x1 - NUMLINE.x0);
const CONVERGENTS = [
  { s: 1, q: 1 },
  { s: 4, q: 5 },
  { s: 5, q: 6 },
  { s: 424, q: 509 },
];

function FractionScene({ time }: FilmSceneProps) {
  const y = 853 / 1024;
  return (
    <Scene
      time={time}
      label="A run for N = 21 and a = 2 measured 853 out of 1,024. Its continued fraction gives the fractions 1/1, 4/5, 5/6 and 424/509; 5/6 is the last with a denominator below 21, so the period is 6, and 2 to the 6 is 64, which is 1 mod 21."
      duration={11.5}
      captions={[
        { at: 0, text: 'One run of the circuit for N = 21, a = 2 gave y = 853, out of M = 1,024 possible readings.' },
        { at: 1.5, text: '853/1,024 = 0.8330\u2026, which should sit close to some fraction s/r with a small r.' },
        { at: 3.0, text: 'Its continued fraction lists the best simple fractions near it: 1/1, 4/5, 5/6, 424/509.' },
        { at: 6.4, text: 'The period is smaller than N = 21, so keep the last fraction with a bottom below 21: 5/6. So r = 6.' },
        { at: 8.0, text: 'Check: 2^6 = 64 = 3 \u00d7 21 + 1, so 2^6 mod 21 = 1.' },
        { at: 9.4, text: 'Then the gcd trick from before: 21 = 3 \u00d7 7.' },
      ]}
    >
      {(t) => {
        const drop = seg(t, 0.3, 1.1);
        const decide = seg(t, 6.4, 6.9);
        return (
          <>
            <text x={40} y={40} fill={C.text} style={mono} fontSize={17}>
              measured y = 853 of M = 1,024
            </text>
            <line x1={NUMLINE.x0} y1={NUMLINE.y} x2={NUMLINE.x1} y2={NUMLINE.y} stroke={C.text3} strokeWidth={2} />
            {[0, 1].map((v) => (
              <g key={v}>
                <line x1={at(v)} y1={NUMLINE.y - 7} x2={at(v)} y2={NUMLINE.y + 7} stroke={C.text3} strokeWidth={2} />
                <text x={at(v)} y={NUMLINE.y + 26} textAnchor="middle" fill={C.text3} style={mono} fontSize={13}>
                  {v}
                </text>
              </g>
            ))}
            {/* Where the peaks of r = 6 would be */}
            <g opacity={seg(t, 6.4, 6.9) * 0.9}>
              {[1, 2, 3, 4, 5].map((s) => (
                <g key={s}>
                  <line x1={at(s / 6)} y1={NUMLINE.y - 5} x2={at(s / 6)} y2={NUMLINE.y + 5} stroke={C.green} strokeWidth={1.5} />
                  <text x={at(s / 6)} y={NUMLINE.y + 26} textAnchor="middle" fill={C.green} style={mono} fontSize={12}>
                    {s}/6
                  </text>
                </g>
              ))}
            </g>
            <circle cx={at(y)} cy={lerp(NUMLINE.y - 60, NUMLINE.y, drop)} r={7} fill={C.violet} opacity={seg(t, 0.2, 0.4)} />
            <text x={at(y)} y={NUMLINE.y - 32} textAnchor="middle" fill={C.violet} style={mono} fontSize={14} opacity={seg(t, 1.5, 1.9)}>
              0.8330&hellip;
            </text>

            {/* The convergents */}
            {CONVERGENTS.map((c, i) => {
              const show = seg(t, 3.0 + i * 0.8, 3.4 + i * 0.8);
              const x = 40 + i * 140;
              const chosen = c.q === 6;
              const tooBig = c.q >= 21;
              const stroke = decide > 0.5 ? (chosen ? C.green : tooBig ? C.red : C.line) : C.line;
              return (
                <g key={c.q} opacity={show}>
                  <path d={`M ${at(c.s / c.q)} ${NUMLINE.y - 12} l -5 -9 h 10 Z`} fill={chosen && decide > 0.5 ? C.green : C.text2} />
                  <rect x={x} y={160} width={120} height={64} rx={2} fill={C.ink} stroke={stroke} strokeWidth={chosen && decide > 0.5 ? 2 : 1} />
                  <text x={x + 60} y={190} textAnchor="middle" fill={C.text} style={mono} fontSize={22}>
                    {c.s}/{c.q}
                  </text>
                  <text x={x + 60} y={212} textAnchor="middle" fill={C.text3} style={mono} fontSize={12}>
                    {(c.s / c.q).toFixed(5)}
                  </text>
                  {tooBig && (
                    <g opacity={decide}>
                      <line x1={x + 8} y1={192} x2={x + 112} y2={176} stroke={C.red} strokeWidth={2} />
                      <text x={x + 60} y={244} textAnchor="middle" fill={C.red} style={mono} fontSize={13}>
                        509 is not below 21
                      </text>
                    </g>
                  )}
                  {chosen && (
                    <text x={x + 60} y={246} textAnchor="middle" fill={C.green} style={mono} fontSize={16} opacity={decide}>
                      r = 6
                    </text>
                  )}
                </g>
              );
            })}

            <text x={40} y={296} fill={C.text2} style={mono} fontSize={16} opacity={seg(t, 8.0, 8.4)}>
              check: 2
              <tspan dy={-7} fontSize={11}>
                6
              </tspan>
              <tspan dy={7}> = 64 = 3 &times; 21 + 1</tspan>
            </text>
            <text x={40} y={332} fill={C.green} style={mono} fontSize={16} opacity={seg(t, 9.4, 9.8)}>
              gcd(2
              <tspan dy={-7} fontSize={11}>
                3
              </tspan>
              <tspan dy={7}> &minus; 1, 21) = 7, gcd(2</tspan>
              <tspan dy={-7} fontSize={11}>
                3
              </tspan>
              <tspan dy={7}> + 1, 21) = 3, so 21 = 3 &times; 7</tspan>
            </text>
          </>
        );
      }}
    </Scene>
  );
}

/* ---------- 5. The same trick breaks Diffie-Hellman ---------- */

const GRID = { x0: 92, y0: 70, cell: 22, cols: 22, rows: 8 };
const exponent = (u: number, v: number) => (((u - 3 * v) % 22) + 22) % 22;
const cellHue = (e: number) => `hsl(${Math.round(250 + (360 * e) / 22) % 360} 55% 58%)`;

function DlogScene({ time }: FilmSceneProps) {
  return (
    <Scene
      time={time}
      label="A grid of cells coloured by 5 to the u times 10 to the minus v, mod 23. Cells of the same colour repeat every 3 steps right and 1 step down, which reveals the secret x = 3, since 5 cubed is 10 mod 23."
      duration={10.5}
      captions={[
        { at: 0, text: "Diffie-Hellman's secret is a discrete log: the x with 5^x = A on a 23-hour clock. Here A = 10." },
        { at: 2.6, text: 'Colour each cell (u, v) by 5^u \u00b7 10^\u2212v mod 23. The same colour keeps coming back...' },
        { at: 3.8, text: '...every 3 steps right and 1 step down.' },
        { at: 5.8, text: 'That step is the secret: x = 3. Check: 5^3 = 125 = 5 \u00d7 23 + 10.' },
        { at: 7.4, text: "Every colour repeats with the same step. Shor's algorithm finds it with a two-dimensional Fourier transform, just as it found the period for RSA." },
      ]}
    >
      {(t) => {
        const focus = t < 7.6 ? 0 : t < 8.6 ? 5 : t < 9.6 ? 13 : 0;
        const dim = seg(t, 2.6, 3.4);
        const cells = [];
        for (let v = 0; v < GRID.rows; v++) {
          for (let u = 0; u < GRID.cols; u++) {
            const e = exponent(u, v);
            const shown = seg(t, 0.2 + u * 0.09, 0.5 + u * 0.09);
            const lit = e === focus;
            cells.push(
              <rect
                key={`${u}-${v}`}
                x={GRID.x0 + u * GRID.cell + 1}
                y={GRID.y0 + v * GRID.cell + 1}
                width={GRID.cell - 2}
                height={GRID.cell - 2}
                fill={cellHue(e)}
                opacity={shown * (lit ? 1 : 1 - 0.72 * dim)}
                stroke={lit && dim > 0.5 ? C.text : 'none'}
                strokeWidth={2}
              />,
            );
          }
        }
        const steps = Array.from({ length: GRID.rows - 1 }, (_, v) => {
          const u0 = (focus + 3 * v) % 22;
          if (u0 + 3 >= GRID.cols) return null;
          const show = seg(t, 3.8 + v * 0.22, 4.1 + v * 0.22);
          const x1 = GRID.x0 + (u0 + 0.5) * GRID.cell;
          const y1 = GRID.y0 + (v + 0.5) * GRID.cell;
          const x2 = x1 + 3 * GRID.cell;
          const y2 = y1 + GRID.cell;
          return <line key={v} x1={x1} y1={y1} x2={x2} y2={y2} stroke={C.text} strokeWidth={2} opacity={show} />;
        });
        return (
          <>
            <text x={GRID.x0} y={38} fill={C.text2} style={mono} fontSize={15}>
              colour of (u, v) = 5
              <tspan dy={-7} fontSize={11}>
                u
              </tspan>
              <tspan dy={7}> &middot; 10</tspan>
              <tspan dy={-7} fontSize={11}>
                &minus;v
              </tspan>
              <tspan dy={7}> mod 23</tspan>
            </text>
            <text x={GRID.x0} y={GRID.y0 - 8} fill={C.text3} style={mono} fontSize={12}>
              u &rarr;
            </text>
            <text x={GRID.x0 - 30} y={GRID.y0 + 14} fill={C.text3} style={mono} fontSize={12}>
              v
            </text>
            <text x={GRID.x0 - 30} y={GRID.y0 + 30} fill={C.text3} style={mono} fontSize={12}>
              &darr;
            </text>
            {cells}
            {steps}
            <text x={GRID.x0} y={290} fill={C.text} style={mono} fontSize={17} opacity={seg(t, 5.8, 6.2)}>
              step (3, 1) &rarr; secret x = 3
            </text>
            <text x={GRID.x0} y={324} fill={C.green} style={mono} fontSize={15} opacity={seg(t, 6.2, 6.6)}>
              check: 5
              <tspan dy={-7} fontSize={11}>
                3
              </tspan>
              <tspan dy={7}> = 125 = 5 &times; 23 + 10 = A</tspan>
            </text>
          </>
        );
      }}
    </Scene>
  );
}

/* ---------- 6. How far away is it? ---------- */

const logX = (v: number) => 40 + (Math.log10(v) - 2) * 93.33;
const BARS = [
  { label: 'IBM Condor chip, 2023', value: 1121, text: '1,121', color: C.cyan, from: 0.8 },
  { label: 'Caltech atom array, 2025', value: 6100, text: '6,100', color: C.cyan, from: 2.4 },
  { label: 'needed for RSA-2048, 2019 estimate', value: 2e7, text: '20 million', color: C.red, from: 4.0 },
  { label: 'needed for RSA-2048, 2025 estimate', value: 1e6, text: 'under 1 million', color: C.red, from: 5.6 },
];

function DistanceScene({ time }: FilmSceneProps) {
  return (
    <Scene
      time={time}
      label="Qubit counts on a log scale: IBM Condor 1,121 and Caltech's atom array 6,100, against the estimates to break RSA-2048: 20 million noisy qubits in 2019, under a million in 2025."
      duration={9.6}
      captions={[
        { at: 0, text: 'How close is a machine that could do this to RSA-2048? Count the qubits, on a log scale.' },
        { at: 0.8, text: "IBM's Condor chip (2023): 1,121 superconducting qubits." },
        { at: 2.4, text: 'Caltech (2025): 6,100 atoms held as qubits. Making them compute together is the next step.' },
        { at: 4.0, text: 'In 2019 the estimate for breaking RSA-2048 was 20 million noisy qubits, running for 8 hours.' },
        { at: 5.6, text: 'In 2025 it fell to under a million noisy qubits, running for under a week. Estimates keep falling.' },
        { at: 7.4, text: "Count isn't everything: the qubits must also stay accurate for days. No machine is close yet, but data harvested today can wait." },
      ]}
    >
      {(t) => (
        <>
          {BARS.map((b, i) => {
            const y = 44 + i * 66;
            const grow = seg(t, b.from, b.from + 1.0);
            const start = i === 3 ? 2e7 : 100;
            const value = i === 3 ? 10 ** lerp(Math.log10(start), Math.log10(b.value), seg(t, b.from + 0.3, b.from + 1.3)) : 10 ** lerp(2, Math.log10(b.value), grow);
            const shown = i === 3 ? seg(t, b.from, b.from + 0.3) : grow > 0 ? 1 : 0;
            return (
              <g key={b.label} opacity={shown}>
                <text x={40} y={y} fill={C.text2} style={mono} fontSize={14}>
                  {b.label}
                </text>
                <rect x={40} y={y + 8} width={Math.max(0, logX(value) - 40)} height={22} fill={b.color} opacity={0.8} />
                <text x={logX(value) + 8} y={y + 25} fill={C.text} style={mono} fontSize={14} opacity={i === 3 ? seg(t, b.from + 1.2, b.from + 1.5) : seg(t, b.from + 0.8, b.from + 1.0)}>
                  {b.text}
                </text>
              </g>
            );
          })}
          <line x1={40} y1={318} x2={600} y2={318} stroke={C.line} />
          {['100', '1k', '10k', '100k', '1M', '10M', '100M'].map((label, i) => (
            <g key={label}>
              <line x1={40 + i * 93.33} y1={314} x2={40 + i * 93.33} y2={322} stroke={C.text3} />
              <text x={40 + i * 93.33} y={342} textAnchor="middle" fill={C.text3} style={mono} fontSize={12}>
                {label}
              </text>
            </g>
          ))}
          <text x={600} y={306} textAnchor="end" fill={C.text3} style={mono} fontSize={12} opacity={window01(t, 0, 99)}>
            qubits
          </text>
        </>
      )}
    </Scene>
  );
}

/* ---------- Break it yourself: find a period by hand ---------- */

const BIG_N = 1000000016000000063n;
const BIG_A = 5n;
const BIG_R = 125000001750000006n;

function PeriodHunt() {
  const [values, setValues] = useState<number[]>([1]);
  const last = values[values.length - 1]!;
  const closed = values.length > 1 && last === 1;
  const r = values.length - 1;

  const [big, setBig] = useState({ steps: 0, value: 1n, ms: 0, running: false });
  const alive = useRef(true);
  const busy = useRef(false);
  const state = useRef({ steps: 0, value: 1n });

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  async function runBig(count: number) {
    if (busy.current) return;
    busy.current = true;
    setBig((b) => ({ ...b, running: true }));
    let left = count;
    while (left > 0 && alive.current) {
      const batch = Math.min(100000, left);
      const t0 = performance.now();
      let v = state.current.value;
      for (let i = 0; i < batch; i++) v = (v * BIG_A) % BIG_N;
      const dt = performance.now() - t0;
      state.current = { steps: state.current.steps + batch, value: v };
      left -= batch;
      const snapshot = state.current;
      setBig((b) => ({ ...b, steps: snapshot.steps, value: snapshot.value, ms: b.ms + dt }));
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    busy.current = false;
    if (alive.current) setBig((b) => ({ ...b, running: false }));
  }

  const rate = big.ms > 0 ? (big.steps * 1000) / big.ms : 0;
  const years = rate > 0 ? Number(BIG_R) / rate / 3.156e7 : 0;

  return (
    <Challenge title="Find a period yourself">
      <p>
        Start at 1 and keep multiplying by 2, keeping only the remainder after dividing by 21. Stop when you&apos;re back at 1: the
        number of steps is the period r.
      </p>
      <div className="flex flex-wrap items-center gap-2" aria-live="polite">
        {values.map((v, i) => (
          <span
            key={i}
            className={`inline-flex min-w-10 flex-col items-center border px-2 py-1 font-mono ${i > 0 && v === 1 ? 'border-pass/70 text-pass' : 'border-line text-text'}`}
          >
            <span className="text-[10px] text-text-3">
              2<sup>{i}</sup>
            </span>
            <span className="text-sm">{v}</span>
          </span>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={closed}
          onClick={() => setValues((vs) => [...vs, (vs[vs.length - 1]! * 2) % 21])}
          className="hud-label border border-break/60 bg-break/10 px-3 py-2 text-break transition-colors hover:bg-break/20 disabled:opacity-40"
        >
          &times; 2, mod 21
        </button>
        <button
          type="button"
          onClick={() => setValues([1])}
          className="hud-label border border-line px-3 py-2 text-text-2 transition-colors hover:border-text-3 hover:text-text"
        >
          Start again
        </button>
      </div>
      {closed && (
        <div aria-live="polite" className="border-l-2 border-pass/60 pl-4 text-sm leading-relaxed">
          <p className="text-text">
            Back to 1 after {r} steps, so r = {r}.
          </p>
          <p className="mt-1 font-mono text-text-2">
            2<sup>3</sup> = 8: gcd(8 &minus; 1, 21) = 7 and gcd(8 + 1, 21) = 3, so 21 = 3 &times; 7.
          </p>
        </div>
      )}

      <div className="mt-2 border-t border-line pt-5">
        <p>
          Now a 60-bit number, N = {fmt(BIG_N)}, with a = 5. Same game, but let your browser do the stepping.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {[1000000, 10000000].map((n) => (
            <button
              key={n}
              type="button"
              disabled={big.running}
              onClick={() => void runBig(n)}
              className="hud-label border border-break/60 bg-break/10 px-3 py-2 text-break transition-colors hover:bg-break/20 disabled:opacity-40"
            >
              Step {n === 1000000 ? '1 million' : '10 million'} times
            </button>
          ))}
        </div>
        <div aria-live="polite" aria-busy={big.running} className="mt-3 grid gap-x-6 gap-y-1 font-mono text-sm sm:grid-cols-3">
          <p>
            <span className="text-text-3">steps </span>
            <span className="tabular-nums text-text">{fmt(big.steps)}</span>
          </p>
          <p>
            <span className="text-text-3">back to 1? </span>
            <span className="text-text">{big.steps === 0 ? '\u2014' : big.value === 1n ? 'yes' : 'not yet'}</span>
          </p>
          <p>
            <span className="text-text-3">speed </span>
            <span className="tabular-nums text-text">{rate > 0 ? `${fmt(Math.round(rate))} steps/s` : '\u2014'}</span>
          </p>
        </div>
        {rate > 0 && !big.running && (
          <div className="mt-3 flex flex-col gap-2 text-sm leading-relaxed text-text-2">
            <p>
              The period here is <span className="font-mono text-text">{fmt(BIG_R)}</span>. At your speed, stepping all the way
              round would take about <span className="text-text">{fmt(Math.round(years))} years</span>. And 60 bits is tiny: RSA
              numbers have 2,048.
            </p>
            <p className="text-text-3">
              Fair warning: stepping is the naive way. Clever classical methods factor a 60-bit number in a blink, but they too
              slow down hopelessly by 2,048 bits. Shor&apos;s algorithm needs on the order of n<sup>3</sup> gates for an n-bit
              number, but they have to run on an error-corrected quantum computer.
            </p>
          </div>
        )}
      </div>
    </Challenge>
  );
}

/* ---------- The film: every scene above, back to back ---------- */

export const FILM: FilmClip[] = [
  { title: 'Easy one way, hard the other', duration: 12, Scene: OneWayScene },
  { title: 'Every number has a rhythm', duration: 12, Scene: RhythmScene },
  { title: 'Waves that only line up at the answer', duration: 14, Scene: InterferenceScene },
  { title: 'Reading the rhythm off a peak', duration: 11.5, Scene: FractionScene },
  { title: 'The same trick breaks Diffie-Hellman', duration: 10.5, Scene: DlogScene },
  { title: 'How far away is it?', duration: 9.6, Scene: DistanceScene },
];

/* ---------- The section ---------- */

export default function ShorLearn() {
  const chapter = chapterById('shor');
  const questions = useMemo(
    () => [
      {
        q: 'What does the quantum part of Shor\'s algorithm actually find?',
        options: ['The period r of a^x mod N', 'The two prime factors, directly', 'The private key, by trying every key at once'],
        answer: 0,
        why: 'The quantum computer only finds the rhythm. Ordinary maths (continued fractions, then gcd) turns the rhythm into factors.',
      },
      {
        q: 'Why do only a few readings come up when you measure?',
        options: [
          'Interference: their arrows line up only at multiples of M/r and cancel everywhere else',
          'The quantum computer checks every answer and keeps the right one',
          'Measuring always returns the correct period',
        ],
        answer: 0,
        why: "A quantum computer doesn't test answers one by one. The inverse QFT makes the wrong readings cancel, so measurement lands near a peak.",
      },
      {
        q: "Which keys would a large quantum computer running Shor's algorithm break?",
        options: ['RSA, Diffie-Hellman and elliptic-curve keys', 'Only RSA', 'AES-256 and ML-KEM as well'],
        answer: 0,
        why: 'Factoring and discrete logarithms are both hidden-period problems. AES-256 and ML-KEM have no such period, which is the point of the next chapters.',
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
          The lab above ran Shor&apos;s algorithm step by step. Here is the idea behind it: a hard problem with a hidden rhythm, a
          quantum trick that finds rhythms, and some school maths to finish.
        </p>
      }
    >
      <StoryCard
        index={1}
        kicker="The lock"
        title="Easy one way, hard the other"
        figure={<OneWayScene />}
        actions={<ShowMe to={labHref('shor', 1)}>Start the lab at step 01</ShowMe>}
      >
        <Leveled
          simple={
            <p>
              Multiplying two big prime numbers takes a computer a blink. Going backwards, from the answer to the two primes, is so
              hard that RSA&apos;s security rests on it.
            </p>
          }
          standard={
            <p>
              An <Term id="rsa">RSA</Term> public key contains n = p &times; q, and anyone who finds p and q can rebuild the private
              key. Multiplying is fast. <Term id="factoring">Factoring</Term> a 617-digit n is not: NIST rates RSA-2048 at 112 bits
              of security, about 2<sup>112</sup> operations for the best known classical attack.
            </p>
          }
          expert={
            <p>
              That attack, the general number field sieve, is sub-exponential: roughly exp(1.92 (ln n)<sup>1/3</sup> (ln ln n)
              <sup>2/3</sup>). Shor&apos;s algorithm is polynomial, but only on a large error-corrected quantum computer.
            </p>
          }
        />
      </StoryCard>

      <StoryCard
        index={2}
        kicker="The trick"
        title="Every number has a rhythm"
        figure={<RhythmScene />}
        actions={<ShowMe to={labHref('shor', 2, { N: 15, a: 7 })}>See the slices in step 02</ShowMe>}
        flip
      >
        <Leveled
          simple={
            <p>
              Keep multiplying by 7 and keep only the remainder after dividing by 15: 1, 7, 4, 13, then 1 again. It repeats every 4
              steps. That repeat length is the handle: from it, school maths pulls out 3 and 5.
            </p>
          }
          standard={
            <p>
              The powers a<sup>x</sup> mod N repeat with a <Term id="period">period</Term> r. If r is even, a<sup>r</sup> &minus; 1
              = (a<sup>r/2</sup> &minus; 1)(a<sup>r/2</sup> + 1) is a multiple of N, so the <Term id="gcd">gcd</Term> of each
              bracket with N usually gives a factor. For N = 15, a = 7: r = 4, 7<sup>2</sup> = 49 = 4 (mod 15), and gcd(3, 15) = 3,
              gcd(5, 15) = 5.
            </p>
          }
          expert={
            <p>
              Finding r classically is as hard as factoring itself. The quantum part of <Term id="shor">Shor&apos;s algorithm</Term>{' '}
              does exactly one job: find r. If r is odd, or a<sup>r/2</sup> = &minus;1 mod N, pick another a; a random a works at
              least half the time.
            </p>
          }
        />
      </StoryCard>

      <StoryCard
        index={3}
        kicker="The quantum part"
        title="Waves that only line up at the answer"
        figure={<InterferenceScene />}
        actions={<ShowMe to={labHref('shor', 3, { N: 15, a: 7 })}>See the inverse QFT in step 03</ShowMe>}
      >
        <Leveled
          simple={
            <p>
              A quantum computer can hold every x at once. After a clever twist, the wrong answers cancel out like waves crashing
              into each other, and the readings that reveal the rhythm add up. Measuring then lands on one of those.
            </p>
          }
          standard={
            <p>
              After <Term id="modexp">modular exponentiation</Term>, each slice of the counting register holds x values exactly r
              apart. The <Term id="qft">inverse quantum Fourier transform</Term> gives each reading k one arrow per x, turned by
              2&pi;kx/M. They point the same way only when k is a multiple of M/r, so only there do the{' '}
              <Term id="amplitude">amplitudes</Term> add up. That&apos;s <Term id="interference">interference</Term>. Drag the
              slider under the picture to try any k.
            </p>
          }
          expert={
            <p>
              It&apos;s the same maths as a discrete Fourier transform. The quantum version needs only about t<sup>2</sup> gates
              on t qubits, while a classical FFT has to work on all M = 2<sup>t</sup> numbers, which is why this simulator can only
              go so far.
            </p>
          }
        />
      </StoryCard>

      <StoryCard
        index={4}
        kicker="Back to ordinary maths"
        title="Reading the rhythm off a peak"
        figure={<FractionScene />}
        actions={<ShowMe to={labHref('shor', 5, { N: 21, a: 2 })}>Try it in step 05</ShowMe>}
        flip
      >
        <Leveled
          simple={
            <p>
              The measurement gives one number. Dividing it by the size of the register gives a fraction very close to a simple one,
              like 5/6. The bottom of that simple fraction is the rhythm.
            </p>
          }
          standard={
            <p>
              For N = 21, a = 2 the register has M = 1,024 values. A run returns y = 853, and 853/1,024 &asymp; 0.833. Its{' '}
              <Term id="continued-fractions">continued fraction</Term> lists the best simple fractions nearby: 1/1, 4/5, 5/6,
              424/509. The last one with a bottom below 21 is 5/6, so r = 6, and 2<sup>6</sup> = 64 = 3 &times; 21 + 1 confirms it.
            </p>
          }
          expert={
            <p>
              If s and r share a factor (s = 2, r = 6 reads as 1/3), the bottom comes out too small. The lab then tries 2q, 3q and
              4q before running the circuit again.
            </p>
          }
        />
      </StoryCard>

      <StoryCard
        index={5}
        kicker="Beyond RSA"
        title="The same trick breaks Diffie-Hellman"
        figure={<DlogScene />}
        actions={<ShowMe to={labHref('threat', 4)}>See a toy discrete log broken in Room 00</ShowMe>}
      >
        <Leveled
          simple={
            <p>
              Diffie-Hellman hides a secret number of steps around a clock. Shor&apos;s algorithm finds that too: it looks for a
              pattern in two directions at once, and the slant of the pattern is the secret.
            </p>
          }
          standard={
            <p>
              For the <Term id="discrete-log">discrete logarithm</Term>, take f(u, v) = g<sup>u</sup> &middot; A<sup>&minus;v</sup>{' '}
              mod p. Its values repeat whenever (u, v) moves by (x, 1), where A = g<sup>x</sup>. In the picture (p = 23, g = 5, A =
              10) equal colours line up every (3, 1), so x = 3. Shor&apos;s algorithm finds that step with a two-dimensional Fourier
              transform, and <Term id="ecc">elliptic-curve</Term> keys like <Term id="x25519">X25519</Term> fall to the same idea.
            </p>
          }
          expert={
            <p>
              Resource estimates put a 256-bit elliptic curve at about 2,330 logical qubits (Roetteler et al., 2017) against about
              4,100 for RSA-2048 (H&auml;ner et al., 2017), so elliptic-curve keys may well fall first.
            </p>
          }
        />
      </StoryCard>

      <StoryCard
        index={6}
        kicker="Reality check"
        title="How far away is it?"
        figure={<DistanceScene />}
        actions={<ShowMe to={labHref('shor', 7)}>See the real-chip version in step 07</ShowMe>}
        flip
      >
        <Leveled
          simple={
            <p>
              Not close yet. The biggest machines have a few thousand qubits. Breaking real RSA is estimated to need about a million,
              and they all have to work almost perfectly for days.
            </p>
          }
          standard={
            <p>
              Gidney&apos;s 2025 estimate for RSA-2048 is under a million noisy qubits running for under a week, assuming 0.1% gate
              errors and <Term id="error-correction">error correction</Term>. In 2019 the same author&apos;s estimate was 20
              million. Nobody knows when the gap closes, which is why NIST wants quantum-vulnerable keys gone by 2035.
            </p>
          }
          expert={
            <p>
              Those noisy qubits would encode on the order of a thousand error-corrected{' '}
              <Term id="logical-qubit">logical qubits</Term>, each built from hundreds of physical ones. Logical qubits and error
              rates, not raw counts, are the numbers to watch.
            </p>
          }
        />
      </StoryCard>

      <QiskitDlog />

      <Predict
        question="N = 15 and a = 7, so the period is 4. The counting register holds 256 values. Where do the peaks land?"
        options={[
          { id: 'multiples', text: 'At 0, 64, 128 and 192' },
          { id: 'small', text: 'At 4, 8, 12 and 16' },
          { id: 'flat', text: 'Nowhere: every reading is equally likely' },
        ]}
        answer="multiples"
        explain={
          <p>
            The arrows only line up when k is a multiple of M/r = 256/4 = 64, so the peaks sit at 0, 64, 128 and 192, each with
            probability exactly 1/4. Everything else cancels to zero.
          </p>
        }
        show={<ShowMe to={labHref('shor', 4, { N: 15, a: 7 })}>See the peaks in step 04</ShowMe>}
      />

      <PeriodHunt />

      <Quiz chapter={chapter} questions={questions} />

      <RealVsToy
        toy={[
          <>
            N = 15, 21 and 35 instead of 617-digit numbers. The simulator stores all 2<sup>n+t</sup> amplitudes, which double with
            every extra qubit.
          </>,
          <>
            The modular exponentiation is written straight into the simulated state, not built from gates. Step 07 shows the
            compiled 7-qubit circuit for N = 15, simulated with Qiskit Aer under IBM Kingston&apos;s noise model, not run on
            hardware.
          </>,
          <>
            The discrete-log circuit above is a toy too: a group of 16 elements, multiplications handed to Qiskit as
            permutation boxes, and shots from a noise-free simulator.
          </>,
        ]}
        full={[
          <>The steps are the real algorithm: superposition, modular exponentiation, inverse QFT, measurement, continued fractions and gcd.</>,
          <>The probabilities are exact: Qiskit gives the same ones for all 41 circuits in the lab, to within 10<sup>&minus;12</sup>.</>,
          <>The classical finish, continued fractions then gcd, is exactly what a large machine would use.</>,
        ]}
        sources={[
          { label: 'Shor, arXiv quant-ph/9508027', href: 'https://arxiv.org/abs/quant-ph/9508027' },
          { label: 'Gidney 2025, arXiv 2505.15917', href: 'https://arxiv.org/abs/2505.15917' },
          { label: 'NIST SP 800-57 Part 1', href: 'https://csrc.nist.gov/pubs/sp/800/57/pt1/r5/final' },
          { label: 'Caltech 6,100-qubit array', href: 'https://www.pma.caltech.edu/news/caltech-team-sets-record-with-6100-qubit-array' },
        ]}
      />
    </LearnSection>
  );
}