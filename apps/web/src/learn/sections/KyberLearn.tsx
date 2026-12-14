import { useEffect, useMemo, useRef, useState } from 'react';
import { ML_KEM_768, type Poly, Q, decapsInternal, encapsInternal, flipBit, keyGenInternal } from '@qday/kyber';
import { C, easeInOut, lerp, mono, seg } from '../anim';
import { chapterById, labHref } from '../chapters';
import { Box, Person } from '../figures';
import type { FilmClip } from '../Film';
import { Challenge, LearnSection, Leveled, Predict, Quiz, RealVsToy, StoryCard } from '../kit';
import { type FilmSceneProps, Scene } from '../Scene';
import { ShowMe } from '../ShowMe';
import { Term } from '../Term';

const hex = (b: Uint8Array, n = 4) => Array.from(b.subarray(0, n), (x) => x.toString(16).padStart(2, '0')).join('');
const centered = (x: number) => (x > Q / 2 ? x - Q : x);
const fixedSeed = (salt: number) => new Uint8Array(32).map((_, i) => (i * 37 + salt) & 255);

/**
 * One real ML-KEM-768 run from fixed seeds, made once when this section loads (a few milliseconds). The pictures
 * below draw its actual polynomials, message bits and decryption values.
 */
const RUN = (() => {
  const kg = keyGenInternal(ML_KEM_768, fixedSeed(1), fixedSeed(2));
  const en = encapsInternal(ML_KEM_768, kg.ek, fixedSeed(3));
  const de = decapsInternal(ML_KEM_768, kg.dk, en.c);
  const bad = decapsInternal(ML_KEM_768, kg.dk, flipBit(en.c, 5000));
  const bits = Array.from({ length: 256 }, (_, i) => (en.trace.m[i >> 3]! >> (i & 7)) & 1);
  const w = Array.from(de.trace.w);
  const noise = w.map((v, i) => centered((((v - bits[i]! * 1665) % Q) + Q) % Q));
  return {
    kg,
    bits,
    w,
    maxNoise: Math.max(...noise.map(Math.abs)),
    aliceK: hex(en.K),
    bobK: hex(de.K),
    kBar: hex(bad.K),
    accepted: de.accepted,
    tamperedAccepted: bad.accepted,
  };
})();

/* ---------- 1. Numbers that are polynomials ---------- */

const F = [3, 0, -2, 1, 0, 0, 4, -1, 2, 0, 0, -3, 1, 0, 2, -1];
const RING = { x: 214, y: 184, r: 118 };
const slot = (pos: number, r = RING.r) => {
  const a = ((-90 + 22.5 * pos) * Math.PI) / 180;
  return { x: RING.x + r * Math.cos(a), y: RING.y + r * Math.sin(a) };
};
const SHIFTS = [1.6, 3.4, 5.2];

function RingScene({ time }: FilmSceneProps) {
  return (
    <Scene
      time={time}
      label="Sixteen coefficients sit around a ring. Multiplying by x moves each one a place clockwise; the one that wraps past the end comes back at the start with its sign flipped, because x to the 16 is minus 1 here, as x to the 256 is minus 1 in ML-KEM."
      duration={8.6}
      captions={[
        { at: 0, text: "In ML-KEM a 'number' is a polynomial: 256 coefficients, each mod 3,329. Here are 16 of them, around a ring." },
        { at: 1.6, text: 'Multiplying by x moves every coefficient up one place...' },
        { at: 2.4, text: '...and the one that falls off the end comes back at the start with its sign flipped, because here x^16 = \u22121.' },
        { at: 5.2, text: "Again and again. In ML-KEM it's x^256 = \u22121, and this wrap-around mixes every coefficient into every other." },
        { at: 7.0, text: 'Multiplying whole polynomials this way is slow, so ML-KEM uses the NTT, a Fourier transform for numbers mod 3,329.' },
      ]}
    >
      {(t) => {
        let shift = 0;
        let phase = 0;
        for (const start of SHIFTS) {
          if (t >= start + 1.2) shift++;
          else if (t >= start) phase = easeInOut((t - start) / 1.2);
        }
        return (
          <>
            <circle cx={RING.x} cy={RING.y} r={RING.r} fill="none" stroke={C.line} strokeWidth={1.5} />
            {Array.from({ length: 16 }, (_, k) => {
              const p = slot(k, RING.r + 34);
              return (
                <text key={k} x={p.x} y={p.y + 4} textAnchor="middle" fill={C.text3} style={mono} fontSize={10}>
                  x
                  <tspan dy={-4} fontSize={8}>
                    {k}
                  </tspan>
                </text>
              );
            })}
            {F.map((value, i) => {
              const pos = i + shift + phase;
              const wraps = Math.floor((pos + 0.5) / 16);
              const v = wraps % 2 === 1 ? -value : value;
              const p = slot(pos % 16);
              const moving = pos % 16 > 15 && phase > 0;
              const color = moving ? C.gold : v > 0 ? C.cyan : v < 0 ? C.red : C.text3;
              return (
                <g key={i}>
                  <circle cx={p.x} cy={p.y} r={16} fill={C.ink} stroke={color} strokeWidth={moving ? 2.5 : 1.5} />
                  <text x={p.x} y={p.y + 5} textAnchor="middle" fill={color} style={mono} fontSize={14}>
                    {v < 0 ? `\u2212${-v}` : v}
                  </text>
                </g>
              );
            })}
            <text x={420} y={70} fill={C.text2} style={mono} fontSize={15}>
              times x: {shift + (phase > 0.5 ? 1 : 0)}
            </text>
            <g opacity={seg(t, 2.4, 2.8)}>
              <text x={420} y={118} fill={C.gold} style={mono} fontSize={16}>
                x
                <tspan dy={-7} fontSize={11}>
                  16
                </tspan>
                <tspan dy={7}> = &minus;1</tspan>
              </text>
              <text x={420} y={146} fill={C.text3} style={mono} fontSize={12}>
                (in ML-KEM: x
                <tspan dy={-5} fontSize={9}>
                  256
                </tspan>
                <tspan dy={5}> = &minus;1)</tspan>
              </text>
            </g>
            <g opacity={seg(t, 7.0, 7.4)}>
              <text x={420} y={236} fill={C.text} style={mono} fontSize={14}>
                256 &times; 256 products
              </text>
              <text x={420} y={260} fill={C.text3} style={mono} fontSize={12}>
                for one plain multiplication:
              </text>
              <text x={420} y={284} fill={C.text3} style={mono} fontSize={12}>
                the NTT avoids most of them
              </text>
            </g>
          </>
        );
      }}
    </Scene>
  );
}

/* ---------- 2. Key generation ---------- */

const uniformRGB = (v: number): [number, number, number] => [21 + (73 * v) / Q, 26 + (205 * v) / Q, 46 + (196 * v) / Q];
const smallRGB = (v: number): [number, number, number] => (v === 0 ? [21, 26, 46] : Math.abs(v) === 1 ? [58, 62, 112] : [139, 124, 255]);

const tileCache = new Map<Poly, string>();
/** A polynomial as a 16 x 16 picture of its coefficients: uniform values as a ramp, small ones by size. */
function tile(poly: Poly, small: boolean): string {
  const cached = tileCache.get(poly);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const img = ctx.createImageData(16, 16);
  for (let i = 0; i < 256; i++) {
    const [r, g, b] = small ? smallRGB(centered(poly[i]!)) : uniformRGB(poly[i]!);
    img.data.set([r, g, b, 255], i * 4);
  }
  ctx.putImageData(img, 0, 0);
  const url = canvas.toDataURL();
  tileCache.set(poly, url);
  return url;
}

const T = 46;
function Tile({ poly, small, x, y, opacity = 1 }: { poly: Poly; small: boolean; x: number; y: number; opacity?: number }) {
  return <image href={tile(poly, small)} x={x} y={y} width={T} height={T} opacity={opacity} style={{ imageRendering: 'pixelated' }} />;
}

function KeyGenScene({ time }: FilmSceneProps) {
  const { A, s, e, tHat } = RUN.kg.trace;
  const col = (polys: Poly[], small: boolean, x: number, show: number) =>
    polys.map((p, i) => <Tile key={i} poly={p} small={small} x={x} y={92 + i * (T + 8)} opacity={show} />);
  return (
    <Scene
      time={time}
      label="Real ML-KEM-768 key generation drawn as tiles of 256 coefficients: the public matrix A is 3 by 3 random-looking polynomials, the secret s and noise e are dark tiles of small values, and t = A s + e looks random again."
      duration={8.4}
      captions={[
        { at: 0, text: "Bob expands a 32-byte seed into A: 3 \u00d7 3 polynomials of random-looking coefficients. Each tile is one polynomial's 256 coefficients." },
        { at: 1.4, text: 'He draws a small secret s: every coefficient between \u22122 and 2, so the tiles are dark.' },
        { at: 2.6, text: 'And small noise e, drawn the same way.' },
        { at: 3.8, text: 't = A\u00b7s + e. The small secret vanishes into random-looking numbers.' },
        { at: 5.4, text: 'Bob publishes t and the seed: 1,184 bytes. He keeps s. Finding s from t is module-LWE, the problem from Rooms 02 and 03.' },
      ]}
    >
      {(t) => {
        const a = seg(t, 0.2, 0.9);
        const sOn = seg(t, 1.4, 2.0);
        const eOn = seg(t, 2.6, 3.2);
        const tOn = seg(t, 3.8, 4.6);
        const tags = seg(t, 5.4, 5.9);
        const xT = 34;
        const xA = 136;
        const xS = 340;
        const xE = 438;
        return (
          <>
            <g opacity={tOn}>
              <text x={xT + T / 2} y={78} textAnchor="middle" fill={C.text} style={mono} fontSize={16}>
                t
              </text>
              {col(tHat, false, xT, 1)}
            </g>
            <text x={xT + T + 26} y={182} textAnchor="middle" fill={C.text2} style={mono} fontSize={22} opacity={tOn}>
              =
            </text>
            <g opacity={a}>
              <text x={xA + (3 * T + 16) / 2} y={78} textAnchor="middle" fill={C.text} style={mono} fontSize={16}>
                A
              </text>
              {A.map((row, i) => row.map((poly, j) => <Tile key={`${i}${j}`} poly={poly} small={false} x={xA + j * (T + 8)} y={92 + i * (T + 8)} />))}
            </g>
            <text x={xS - 22} y={182} textAnchor="middle" fill={C.text2} style={mono} fontSize={22} opacity={sOn}>
              &middot;
            </text>
            <g opacity={sOn}>
              <text x={xS + T / 2} y={78} textAnchor="middle" fill={C.violet} style={mono} fontSize={16}>
                s
              </text>
              {col(s, true, xS, 1)}
            </g>
            <text x={xE - 26} y={182} textAnchor="middle" fill={C.text2} style={mono} fontSize={22} opacity={eOn}>
              +
            </text>
            <g opacity={eOn}>
              <text x={xE + T / 2} y={78} textAnchor="middle" fill={C.violet} style={mono} fontSize={16}>
                e
              </text>
              {col(e, true, xE, 1)}
            </g>
            <g opacity={tags}>
              <rect x={xT - 6} y={262} width={T + 12} height={4} fill={C.cyan} />
              <text x={xT - 6} y={290} fill={C.cyan} style={mono} fontSize={13}>
                public: t + seed
              </text>
              <text x={xT - 6} y={310} fill={C.cyan} style={mono} fontSize={13}>
                1,184 bytes
              </text>
              <rect x={xS - 6} y={262} width={T + 12} height={4} fill={C.violet} />
              <text x={xS - 6} y={290} fill={C.violet} style={mono} fontSize={13}>
                private: s
              </text>
            </g>
            <g opacity={a}>
              <text x={508} y={110} fill={C.text3} style={mono} fontSize={11}>
                bright: any value
              </text>
              <text x={508} y={126} fill={C.text3} style={mono} fontSize={11}>
                mod 3,329
              </text>
              <text x={508} y={154} fill={C.text3} style={mono} fontSize={11} opacity={sOn}>
                dark: small
              </text>
              <text x={508} y={170} fill={C.text3} style={mono} fontSize={11} opacity={sOn}>
                (&minus;2 to 2)
              </text>
            </g>
          </>
        );
      }}
    </Scene>
  );
}

/* ---------- 3. Lock a message, round it back ---------- */

const CLOCK = { x: 444, y: 188, r: 124 };
const onClock = (value: number, r = CLOCK.r) => {
  const a = (2 * Math.PI * value) / Q - Math.PI / 2;
  return { x: CLOCK.x + r * Math.cos(a), y: CLOCK.y + r * Math.sin(a) };
};
const SHOWN = 32;
const bitBox = (i: number, row: number) => ({ x: 30 + (i % 16) * 17, y: 70 + Math.floor(i / 16) * 20 + row * 74 });

function ClockScene({ time }: FilmSceneProps) {
  return (
    <Scene
      time={time}
      label="The first 32 bits of Alice's message become points on a 3,329-hour clock: 0 at the top, 1 at the bottom. Bob's decryption values land near those points, with real noise from this run, and rounding to the nearer half gives every bit back."
      duration={10}
      captions={[
        { at: 0, text: "Alice picks a random 256-bit message m (here its first 32 bits). The shared key K is derived from m." },
        { at: 1.4, text: 'Each bit becomes a hand on a 3,329-hour clock: 0 at the top, 1 at the bottom (1,665).' },
        { at: 3.4, text: "On the way the hands pick up small noise. These are Bob's real decryption values from this run." },
        { at: 5.6, text: 'Bob reads each hand: top half means 0, bottom half means 1. Every bit comes back.' },
        { at: 7.6, text: `In this run the noise never went past ${RUN.maxNoise}. It would take 832 to flip a bit.` },
      ]}
    >
      {(t) => {
        const fly = seg(t, 1.4, 3.0);
        const jiggle = seg(t, 3.4, 5.0);
        const decide = seg(t, 5.6, 6.2);
        const snap = seg(t, 6.2, 7.0);
        return (
          <>
            <text x={30} y={52} fill={C.text2} style={mono} fontSize={13}>
              message bits
            </text>
            {Array.from({ length: SHOWN }, (_, i) => {
              const b = bitBox(i, 0);
              const bit = RUN.bits[i]!;
              return <rect key={i} x={b.x} y={b.y} width={13} height={13} fill={bit ? C.cyan : C.ink} stroke={C.cyan} strokeWidth={1} opacity={seg(t, 0.2 + i * 0.02, 0.5 + i * 0.02)} />;
            })}
            <g opacity={snap}>
              <text x={30} y={126} fill={C.green} style={mono} fontSize={13}>
                Bob reads
              </text>
              {Array.from({ length: SHOWN }, (_, i) => {
                const b = bitBox(i, 1);
                const v = RUN.w[i]!;
                const bit = v > Q / 4 && v < (3 * Q) / 4 ? 1 : 0;
                return <rect key={i} x={b.x} y={b.y} width={13} height={13} fill={bit ? C.green : C.ink} stroke={C.green} strokeWidth={1} />;
              })}
              <text x={30} y={210} fill={C.green} style={mono} fontSize={13}>
                all 256 bits match
              </text>
            </g>
            {/* The clock */}
            <circle cx={CLOCK.x} cy={CLOCK.y} r={CLOCK.r} fill="none" stroke={C.line} strokeWidth={2} />
            <path d={`M ${CLOCK.x - CLOCK.r} ${CLOCK.y} A ${CLOCK.r} ${CLOCK.r} 0 0 1 ${CLOCK.x + CLOCK.r} ${CLOCK.y} Z`} fill={C.violet} opacity={0.1 * decide} />
            <path d={`M ${CLOCK.x - CLOCK.r} ${CLOCK.y} A ${CLOCK.r} ${CLOCK.r} 0 0 0 ${CLOCK.x + CLOCK.r} ${CLOCK.y} Z`} fill={C.cyan} opacity={0.1 * decide} />
            <line x1={CLOCK.x - CLOCK.r - 10} y1={CLOCK.y} x2={CLOCK.x + CLOCK.r + 10} y2={CLOCK.y} stroke={C.text3} strokeDasharray="4 5" opacity={decide} />
            <text x={CLOCK.x} y={CLOCK.y - CLOCK.r - 12} textAnchor="middle" fill={C.text2} style={mono} fontSize={13}>
              0
            </text>
            <text x={CLOCK.x} y={CLOCK.y + CLOCK.r + 24} textAnchor="middle" fill={C.text2} style={mono} fontSize={13}>
              1,665
            </text>
            <text x={CLOCK.x + CLOCK.r + 14} y={CLOCK.y + 4} fill={C.text3} style={mono} fontSize={11} opacity={decide}>
              832
            </text>
            <text x={CLOCK.x - CLOCK.r - 14} y={CLOCK.y + 4} textAnchor="end" fill={C.text3} style={mono} fontSize={11} opacity={decide}>
              2,497
            </text>
            <text x={CLOCK.x} y={CLOCK.y - 40} textAnchor="middle" fill={C.violet} style={mono} fontSize={13} opacity={decide}>
              reads 0
            </text>
            <text x={CLOCK.x} y={CLOCK.y + 50} textAnchor="middle" fill={C.cyan} style={mono} fontSize={13} opacity={decide}>
              reads 1
            </text>
            {Array.from({ length: SHOWN }, (_, i) => {
              const bit = RUN.bits[i]!;
              const exact = bit * 1665;
              const real = RUN.w[i]!;
              // Walk the short way round from the exact point to the real value, then back on the snap.
              const delta = centered((((real - exact) % Q) + Q) % Q);
              const value = exact + delta * jiggle * (1 - snap);
              const r = CLOCK.r - 8 - (i % 4) * 7;
              const target = onClock(value, r);
              const from = bitBox(i, 0);
              const x = lerp(from.x + 6.5, target.x, fly);
              const y = lerp(from.y + 6.5, target.y, fly);
              return <circle key={i} cx={x} cy={y} r={4} fill={bit ? C.cyan : C.violet} opacity={fly > 0 ? 1 : 0} />;
            })}
            <text x={30} y={300} fill={C.text2} style={mono} fontSize={13} opacity={seg(t, 7.6, 8.0)}>
              largest noise in this run: {RUN.maxNoise}
            </text>
            <text x={30} y={322} fill={C.text3} style={mono} fontSize={13} opacity={seg(t, 7.6, 8.0)}>
              needed to flip a bit: 832
            </text>
          </>
        );
      }}
    </Scene>
  );
}

/* ---------- 4. Tampering gets you a random key ---------- */

function FlowRow({ y, show, bad, t0, t }: { y: number; show: number; bad: boolean; t0: number; t: number }) {
  const step = (k: number) => seg(t, t0 + k * 0.6, t0 + k * 0.6 + 0.4);
  const color = bad ? C.red : C.green;
  return (
    <g opacity={show}>
      <rect x={30} y={y - 26} width={92} height={52} rx={3} fill={C.ink} stroke={C.text3} />
      <text x={76} y={y + 6} textAnchor="middle" fill={C.text} style={mono} fontSize={18}>
        c
      </text>
      {bad && (
        <g opacity={step(0)}>
          <rect x={104} y={y - 20} width={8} height={8} fill={C.red} />
          <text x={76} y={y + 44} textAnchor="middle" fill={C.red} style={mono} fontSize={11}>
            1 bit flipped
          </text>
        </g>
      )}
      <path d={`M 128 ${y} H 160 M 152 ${y - 6} L 160 ${y} L 152 ${y + 6}`} fill="none" stroke={C.text3} strokeWidth={1.5} opacity={step(1)} />
      <g opacity={step(1)}>
        <rect x={166} y={y - 34} width={230} height={68} rx={3} fill={C.surface} stroke={C.cyan} />
        <text x={180} y={y - 12} fill={C.cyan} style={mono} fontSize={12}>
          Bob: decrypt m, re-encrypt
        </text>
        <text x={180} y={y + 10} fill={C.text2} style={mono} fontSize={13}>
          is the result exactly c?
        </text>
        <text x={180} y={y + 26} fill={color} style={mono} fontSize={13} opacity={step(2)}>
          {bad ? 'no' : 'yes'}
        </text>
      </g>
      <path d={`M 402 ${y} H 432 M 424 ${y - 6} L 432 ${y} L 424 ${y + 6}`} fill="none" stroke={C.text3} strokeWidth={1.5} opacity={step(3)} />
      <g opacity={step(3)}>
        <text x={440} y={y - 8} fill={color} style={mono} fontSize={15}>
          {bad ? (
            <>
              <tspan style={{ textDecoration: 'overline' }}>K</tspan> = {RUN.kBar}&hellip;
            </>
          ) : (
            <>K = {RUN.bobK}&hellip;</>
          )}
        </text>
        <text x={440} y={y + 14} fill={C.text3} style={mono} fontSize={12}>
          {bad ? 'random-looking, no error' : "same as Alice's K"}
        </text>
      </g>
    </g>
  );
}

function TamperScene({ time }: FilmSceneProps) {
  return (
    <Scene
      time={time}
      label="Two rows. An honest ciphertext passes Bob's re-encryption check and he gets Alice's key. A ciphertext with one flipped bit fails the check, and Bob silently returns a different, random-looking key instead of an error."
      duration={8.4}
      captions={[
        { at: 0, text: 'An honest ciphertext: Bob decrypts m, encrypts it again himself and gets exactly the same c. He keeps K, the same as Alice\u2019s.' },
        { at: 3.6, text: 'Now flip one bit of c on the way.' },
        { at: 4.6, text: "Bob's re-encryption no longer matches. He doesn't complain: he quietly returns K-bar = J(z \u2016 c) instead." },
        { at: 6.6, text: 'K-bar looks as random as a real key, so a tamperer learns nothing from Bob. The keys just differ, and the message won\u2019t open.' },
      ]}
    >
      {(t) => (
        <>
          <text x={30} y={40} fill={C.text3} style={mono} fontSize={12}>
            Alice&apos;s K = {RUN.aliceK}&hellip;
          </text>
          <FlowRow y={110} show={seg(t, 0.2, 0.6)} bad={false} t0={0.6} t={t} />
          <FlowRow y={262} show={seg(t, 3.6, 4.0)} bad t0={4.0} t={t} />
        </>
      )}
    </Scene>
  );
}

/* ---------- 5. Secret is not the same as signed ---------- */

function Seal({ x, y, label, color, opacity = 1 }: { x: number; y: number; label: string; color: string; opacity?: number }) {
  return (
    <g transform={`translate(${x} ${y})`} opacity={opacity}>
      <circle r={13} fill={C.ink} stroke={color} strokeWidth={2.5} />
      <text y={5} textAnchor="middle" fill={color} style={mono} fontSize={13}>
        {label}
      </text>
    </g>
  );
}

function SignScene({ time }: FilmSceneProps) {
  return (
    <Scene
      time={time}
      label="Alice sends Bob an encrypted message sealed with her ML-DSA signature: it decrypts and the signature checks out. Mallory sends one sealed with her own signature: it decrypts, but the signature is not Alice's, so Bob rejects it."
      duration={8.6}
      captions={[
        { at: 0, text: "Alice's K becomes an AES-256-GCM key, and her message travels locked." },
        { at: 1.6, text: 'She also signs it with her ML-DSA-65 key: a 3,309-byte signature that Bob checks against her public key.' },
        { at: 3.4, text: 'Bob decrypts it and the signature checks out: secret, and really from Alice.' },
        { at: 4.8, text: "Mallory can lock a message with Bob's public key too, and it decrypts perfectly..." },
        { at: 6.4, text: "...but she can only sign with her own key. Bob sees it isn't Alice's signature and rejects the message." },
      ]}
    >
      {(t) => {
        const aMove = seg(t, 0.6, 3.0);
        const mMove = seg(t, 4.8, 6.4);
        const ax = lerp(150, 430, aMove);
        const mx = lerp(150, 430, mMove);
        return (
          <>
            <Person x={70} y={128} name="Alice" color={C.violet} />
            <Person x={70} y={292} name="Mallory" color={C.red} opacity={seg(t, 4.6, 5.0)} />
            <Person x={570} y={210} name="Bob" color={C.cyan} />
            <line x1={150} y1={104} x2={480} y2={104} stroke={C.line} strokeDasharray="5 7" />
            <line x1={150} y1={268} x2={480} y2={268} stroke={C.line} strokeDasharray="5 7" opacity={seg(t, 4.6, 5.0)} />

            <g opacity={seg(t, 0.2, 0.6)}>
              <Box x={ax} y={104} color={C.violet} />
              <Seal x={ax + 30} y={92} label="A" color={C.violet} opacity={seg(t, 1.6, 2.0)} />
            </g>
            <g opacity={seg(t, 3.4, 3.8)}>
              <text x={430} y={52} textAnchor="middle" fill={C.green} style={mono} fontSize={13}>
                decrypts
              </text>
              <text x={430} y={70} textAnchor="middle" fill={C.green} style={mono} fontSize={13}>
                signed by Alice
              </text>
            </g>

            <g opacity={seg(t, 4.8, 5.2)}>
              <Box x={mx} y={268} color={C.red} />
              <Seal x={mx + 30} y={256} label="M" color={C.red} />
            </g>
            <g opacity={seg(t, 6.0, 6.4)}>
              <text x={430} y={318} textAnchor="middle" fill={C.green} style={mono} fontSize={13}>
                decrypts
              </text>
            </g>
            <g opacity={seg(t, 6.4, 6.8)}>
              <text x={430} y={336} textAnchor="middle" fill={C.red} style={mono} fontSize={13}>
                not signed by Alice: rejected
              </text>
            </g>
          </>
        );
      }}
    </Scene>
  );
}

/* ---------- Break it yourself: forge a ciphertext ---------- */

type Forge = { tries: number; accepted: number; matched: number; ms: number; last: string[]; running: boolean };

function ForgeHunt() {
  const keys = useMemo(() => {
    const kg = keyGenInternal(ML_KEM_768, crypto.getRandomValues(new Uint8Array(32)), crypto.getRandomValues(new Uint8Array(32)));
    const en = encapsInternal(ML_KEM_768, kg.ek, crypto.getRandomValues(new Uint8Array(32)));
    return { dk: kg.dk, c: en.c, K: en.K };
  }, []);
  const [state, setState] = useState<Forge>({ tries: 0, accepted: 0, matched: 0, ms: 0, last: [], running: false });
  const alive = useRef(true);
  const busy = useRef(false);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  async function forge(count: number) {
    if (busy.current) return;
    busy.current = true;
    setState((s) => ({ ...s, running: true }));
    let left = count;
    while (left > 0 && alive.current) {
      const batch = Math.min(50, left);
      let accepted = 0;
      let matched = 0;
      const last: string[] = [];
      const t0 = performance.now();
      for (let i = 0; i < batch; i++) {
        let c = keys.c;
        const flips = 1 + (crypto.getRandomValues(new Uint8Array(1))[0]! % 3);
        for (let f = 0; f < flips; f++) c = flipBit(c, crypto.getRandomValues(new Uint32Array(1))[0]! % (c.length * 8));
        const r = decapsInternal(ML_KEM_768, keys.dk, c);
        if (r.accepted) accepted++;
        if (r.K.every((b, j) => b === keys.K[j])) matched++;
        last.push(hex(r.K));
      }
      const dt = performance.now() - t0;
      left -= batch;
      setState((s) => ({
        ...s,
        tries: s.tries + batch,
        accepted: s.accepted + accepted,
        matched: s.matched + matched,
        ms: s.ms + dt,
        last: last.slice(-3),
      }));
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    busy.current = false;
    if (alive.current) setState((s) => ({ ...s, running: false }));
  }

  return (
    <Challenge title="Forge a ciphertext Bob will accept">
      <p>
        Your browser just made a real ML-KEM-768 key pair and a real ciphertext from Alice. Each try flips one to three random bits
        of it and hands it to Bob. You win if Bob ever ends up with Alice&apos;s key K.
      </p>
      <p className="font-mono text-xs text-text-3">Alice&apos;s K starts {hex(keys.K)}&hellip;</p>
      <div className="flex flex-wrap gap-2">
        {[100, 1000].map((n) => (
          <button
            key={n}
            type="button"
            disabled={state.running}
            onClick={() => void forge(n)}
            className="hud-label border border-break/60 bg-break/10 px-3 py-2 text-break transition-colors hover:bg-break/20 disabled:opacity-40"
          >
            Try {n.toLocaleString('en-US')} forgeries
          </button>
        ))}
      </div>
      <div aria-live="polite" aria-busy={state.running} className="grid gap-x-6 gap-y-1 font-mono text-sm sm:grid-cols-3">
        <p>
          <span className="text-text-3">tries </span>
          <span className="tabular-nums text-text">{state.tries.toLocaleString('en-US')}</span>
        </p>
        <p>
          <span className="text-text-3">accepted </span>
          <span className={state.accepted ? 'text-pass' : 'text-text'}>{state.accepted}</span>
        </p>
        <p>
          <span className="text-text-3">got Alice&apos;s K </span>
          <span className={state.matched ? 'text-pass' : 'text-text'}>{state.matched}</span>
        </p>
      </div>
      {state.last.length > 0 && (
        <p className="font-mono text-xs text-text-2">
          Bob&apos;s last keys: {state.last.map((k) => `${k}\u2026`).join('  ')}
        </p>
      )}
      {state.tries > 0 && !state.running && (
        <p className="text-sm leading-relaxed text-text-2">
          Every tampered ciphertext failed Bob&apos;s re-encryption check and gave him a different random-looking key, so you learn
          nothing about his secret from the answers. Decapsulating took about {(state.ms / state.tries).toFixed(2)} ms a try.
        </p>
      )}
    </Challenge>
  );
}

/* ---------- The film: every scene above, back to back ---------- */

export const FILM: FilmClip[] = [
  { title: 'Numbers that are polynomials', duration: 8.6, Scene: RingScene },
  { title: 'Key generation: a secret hidden by noise', duration: 8.4, Scene: KeyGenScene },
  { title: 'Lock a message, round it back', duration: 10, Scene: ClockScene },
  { title: 'Tampering gets you a random key', duration: 8.4, Scene: TamperScene },
  { title: 'Secret is not the same as signed', duration: 8.6, Scene: SignScene },
];

/* ---------- The section ---------- */

export default function KyberLearn() {
  const chapter = chapterById('kyber');
  const questions = useMemo(
    () => [
      {
        q: "What is ML-KEM-768's 1,184-byte public key made of?",
        options: ['t = A\u00b7s + e, plus the 32-byte seed that rebuilds A', "Bob's secret s, encrypted", 'A list of 1,184 prime numbers'],
        answer: 0,
        why: 't takes 3 \u00d7 256 coefficients at 12 bits each: 1,152 bytes. The seed adds 32. The secret s never leaves Bob.',
      },
      {
        q: 'Why does each coefficient of w land near 0 or near 1,665?',
        options: [
          'The big terms cancel, leaving the message bit times q/2 plus small noise',
          'Bob guesses the message bits',
          'AES decrypts them first',
        ],
        answer: 0,
        why: 'w = v \u2212 s\u00b7u: the A\u00b7s\u00b7y terms cancel, so only (q/2)\u00b7m and a little noise are left. Rounding to the nearer of 0 and 1,665 gives m.',
      },
      {
        q: 'What does Bob do when the ciphertext was tampered with?',
        options: ['Returns a random-looking key, without any error', 'Sends an error message back', 'Accepts it if only one bit changed'],
        answer: 0,
        why: 'Implicit rejection: K-bar = J(z \u2016 c) looks as random as a real key, so a tamperer learns nothing from Bob\u2019s reaction.',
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
          The Glass Box ran real ML-KEM-768 one step at a time. Here are the ideas inside it: polynomials on a ring, a secret hidden by
          noise, bits on a clock, a check that catches tampering, and why a shared key still needs a signature.
        </p>
      }
    >
      <StoryCard
        index={1}
        kicker="The ingredients"
        title="Numbers that are polynomials"
        figure={<RingScene />}
        actions={<ShowMe to={labHref('kyber', 1)}>See the real polynomials in step 01</ShowMe>}
      >
        <Leveled
          simple={
            <p>
              Inside ML-KEM every &ldquo;number&rdquo; is really a list of 256 small numbers arranged in a ring. Multiplying shifts
              them round the ring, and the one that falls off the end comes back with its sign flipped.
            </p>
          }
          standard={
            <p>
              ML-KEM computes in a <Term id="ring">ring</Term> of polynomials with 256 coefficients modulo{' '}
              <Term id="q-3329">q = 3,329</Term>, where x<sup>256</sup> = &minus;1. Multiplying by x shifts every coefficient up one
              place and wraps the top one round with its sign flipped. Vectors of 3 such polynomials give ML-KEM-768 its 768
              unknowns.
            </p>
          }
          expert={
            <p>
              Multiplying two polynomials directly takes 256 &times; 256 = 65,536 coefficient products. The{' '}
              <Term id="ntt">NTT</Term> turns that into a cheap pointwise product; the Glass Box counts the multiplications both ways.
            </p>
          }
        />
      </StoryCard>

      <StoryCard
        index={2}
        kicker="Step 1"
        title="Key generation: a secret hidden by noise"
        figure={<KeyGenScene />}
        actions={<ShowMe to={labHref('kyber', 1)}>Generate your own keys in step 01</ShowMe>}
        flip
      >
        <Leveled
          simple={
            <p>
              Bob makes a big public table of random-looking numbers, mixes in his small secret and a little noise, and publishes the
              result. Without the secret, the result looks like pure random numbers.
            </p>
          }
          standard={
            <p>
              Bob expands a 32-byte seed into a 3 &times; 3 matrix A of polynomials and draws small s and e, every coefficient
              between &minus;2 and 2. His public key is t = A&middot;s + e plus the seed: 1,184 bytes. Recovering s from t is the{' '}
              <Term id="mlwe">module-LWE</Term> problem from Rooms 02 and 03.
            </p>
          }
          expert={
            <p>
              t is stored in the NTT domain at 12 bits per coefficient: 3 &times; 256 &times; 12 bits = 1,152 bytes, plus the
              32-byte seed &rho; that regenerates A. That&apos;s the 1,184-byte <Term id="ek">encapsulation key</Term>.
            </p>
          }
        />
      </StoryCard>

      <StoryCard
        index={3}
        kicker="Steps 2 and 3"
        title="Lock a message, round it back"
        figure={<ClockScene />}
        actions={<ShowMe to={labHref('kyber', 3)}>See your own w in step 03</ShowMe>}
      >
        <Leveled
          simple={
            <p>
              Alice turns each bit of a random message into a hand on a 3,329-hour clock: 0 at the top, 1 at the bottom. Noise nudges
              every hand a little. Bob cancels out the big parts and reads each hand as &ldquo;nearer the top&rdquo; or
              &ldquo;nearer the bottom&rdquo;.
            </p>
          }
          standard={
            <p>
              In <Term id="encaps">encapsulation</Term> Alice picks a random 32-byte m, derives K and r from it, and sends u = A
              <sup>T</sup>y + e1 and v = t<sup>T</sup>y + e2 + (q/2)&middot;m: the 1,088-byte ciphertext. In{' '}
              <Term id="decaps">decapsulation</Term> Bob computes w = v &minus; s&middot;u. The big terms cancel and leave
              (q/2)&middot;m plus small noise, so each coefficient lands near 0 or near 1,665 and rounds back to m. Both then derive
              the same K.
            </p>
          }
          expert={
            <p>
              In this run the noise never went past {RUN.maxNoise}, against a margin of 832 (q/4). For ML-KEM-768 the chance of a
              decryption failure is estimated at about 2<sup>&minus;164</sup>.
            </p>
          }
        />
      </StoryCard>

      <StoryCard
        index={4}
        kicker="Steps 4 and 5"
        title="Tampering gets you a random key"
        figure={<TamperScene />}
        actions={<ShowMe to={labHref('kyber', 5)}>See K-bar in step 05</ShowMe>}
        flip
      >
        <Leveled
          simple={
            <p>
              If anyone changes even one bit on the way, Bob notices, because his check fails. But he doesn&apos;t say so: he quietly
              ends up with a random key instead, so whoever is poking at him learns nothing.
            </p>
          }
          standard={
            <p>
              After decoding m, Bob encrypts it again himself and compares the result with the c he received: the{' '}
              <Term id="fo-transform">Fujisaki&ndash;Okamoto check</Term>. Any change makes them differ, and Bob returns K-bar = J(z
              &#8214; c), a key that looks as random as a real one. That&apos;s <Term id="implicit-rejection">implicit rejection</Term>:
              no error message for an attacker to learn from.
            </p>
          }
          expert={
            <p>
              Without the re-encryption check the scheme would only resist eavesdroppers. An attacker sending crafted ciphertexts
              could otherwise read Bob&apos;s secret out of his reactions, bit by bit.
            </p>
          }
        />
      </StoryCard>

      <StoryCard
        index={5}
        kicker="Step 6"
        title="Secret is not the same as signed"
        figure={<SignScene />}
        actions={<ShowMe to={labHref('kyber', 6, { tamper: 'mallory' })}>Try Mallory in step 06</ShowMe>}
      >
        <Leveled
          simple={
            <p>
              The shared key lets Alice and Bob talk privately. But anyone can lock a box with Bob&apos;s open padlock, so Bob also
              needs proof of who sent it. That&apos;s what a signature is for.
            </p>
          }
          standard={
            <p>
              K becomes an <Term id="aes-gcm">AES-256-GCM</Term> key for the message itself. Because anyone can encapsulate to
              Bob&apos;s public key, Alice also signs what she sends with <Term id="ml-dsa">ML-DSA</Term>-65 (FIPS 204). Mallory&apos;s
              message decrypts fine, but her signature isn&apos;t Alice&apos;s, so Bob rejects it.
            </p>
          }
          expert={
            <p>
              TLS splits the jobs the same way: ML-KEM (inside X25519MLKEM768) agrees the key, and the certificate&apos;s signature
              proves who the server is. The ML-DSA-65 signatures here come from the noble library, not from this project&apos;s own
              code.
            </p>
          }
        />
      </StoryCard>

      <Predict
        question="Mallory encrypts a message to Bob's public key, signs it with her own key and claims to be Alice. What does Bob see?"
        options={[
          { id: 'reject', text: "It decrypts, but the signature isn't Alice's" },
          { id: 'fail', text: 'It fails to decrypt' },
          { id: 'fooled', text: "He can't tell it from Alice's" },
        ]}
        answer="reject"
        explain={
          <p>
            Anyone can encapsulate to Bob&apos;s public key, so Mallory&apos;s message decrypts perfectly. Only Alice&apos;s signing key
            makes a signature that verifies under Alice&apos;s public key, so Bob rejects it.
          </p>
        }
        show={<ShowMe to={labHref('kyber', 6, { tamper: 'mallory' })}>Try it in step 06</ShowMe>}
      />

      <ForgeHunt />

      <Quiz chapter={chapter} questions={questions} />

      <RealVsToy
        toy={[
          <>The ring picture uses 16 coefficients so you can follow them; ML-KEM&apos;s polynomials have 256.</>,
          <>The clock shows only the first 32 of the 256 decrypted values; step 03 of the lab shows all of yours.</>,
        ]}
        full={[
          <>Everything else is real ML-KEM-768 at full size, from this project&apos;s own code, which passes all 240 of NIST&apos;s ACVP test vectors (Room 05).</>,
          <>The tiles, bits and decryption values are drawn from an actual run; AES-256-GCM comes from your browser&apos;s WebCrypto and ML-DSA-65 from the noble library.</>,
        ]}
        sources={[
          { label: 'FIPS 203 (ML-KEM)', href: 'https://nvlpubs.nist.gov/nistpubs/fips/nist.fips.203.pdf' },
          { label: 'FIPS 204 (ML-DSA)', href: 'https://nvlpubs.nist.gov/nistpubs/fips/nist.fips.204.pdf' },
          { label: 'Kyber round 3 specification', href: 'https://www.pq-crystals.org/kyber/data/kyber-specification-round3-20210131.pdf' },
        ]}
      />
    </LearnSection>
  );
}