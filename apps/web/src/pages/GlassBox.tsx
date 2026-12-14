import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { KYBER_NEW, KYBER_STEP, kyberLive } from '../learn/live';
import {
  DSA_SIZES,
  ML_KEM_768,
  type OpCounts,
  type Poly,
  Q,
  compress,
  countOps,
  decapsInternal,
  encapsInternal,
  flipBit,
  keyGenInternal,
  openMessage,
  readOps,
  type SignedMessage,
  schoolbookEquivalent,
  sealMessage,
  signMessage,
  signingKeys,
  sizes,
  totalMuls,
  verifySender,
} from '@qday/kyber';
import { Instrument } from '../components/Instrument';
import { FilmLink } from '../learn/FilmLink';
import { useLabQuery } from '../learn/labQuery';
import type { Room } from '../rooms';

const P = ML_KEM_768;
const SIZES = sizes(P);
const U_BITS = 256 * P.du * P.k;
const C_BITS = SIZES.ct * 8;

const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));
const hex = (b: Uint8Array, n = 8) => Array.from(b.subarray(0, n), (x) => x.toString(16).padStart(2, '0')).join('');
const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);
const bitOf = (bytes: Uint8Array, i: number) => (bytes[i >> 3]! >> (i & 7)) & 1;
const centered = (x: number) => (x > Q / 2 ? x - Q : x);
const fmt = (n: number) => n.toLocaleString('en-US');
/** Mallory's forgery: she writes as if she were Alice, but she can only sign with her own key. */
const MALLORY = 'Change of plan: leave the lab door open tonight. - Alice';
const ZERO: OpCounts = { ntt: 0, nttMuls: 0, nttInverse: 0, nttInverseMuls: 0, multiplyNtts: 0, baseCaseMuls: 0, schoolbook: 0, schoolbookMuls: 0 };
const KEYS = Object.keys(ZERO) as (keyof OpCounts)[];
/** Per-field a + sign * b, for counting async work with readOps() snapshots. */
function combine(a: OpCounts, b: OpCounts, sign: number): OpCounts {
  const out = { ...ZERO };
  for (const k of KEYS) out[k] = a[k] + sign * b[k];
  return out;
}
const minus = (a: OpCounts, b: OpCounts) => combine(a, b, -1);
const plus = (a: OpCounts, b: OpCounts) => combine(a, b, 1);

type Tamper = 'none' | 'kem' | 'message' | 'signature' | 'mallory';
type Sent = { sealed: SignedMessage; key: Uint8Array; ops: OpCounts };
type Received = { text: string | null; key: Uint8Array; accepted: boolean; fromAlice: boolean; mallory: boolean; ops: OpCounts };

/** Where bit `bit` of the ciphertext lives: c = ByteEncode_du(Compress(u)) || ByteEncode_dv(Compress(v)). */
function locate(bit: number) {
  if (bit < U_BITS) {
    const coeff = Math.floor(bit / P.du);
    return { part: 'u', poly: Math.floor(coeff / 256), coeff: coeff % 256, bit: bit % P.du, width: P.du };
  }
  const rest = bit - U_BITS;
  return { part: 'v', poly: 0, coeff: Math.floor(rest / P.dv), bit: rest % P.dv, width: P.dv };
}

const STEPS = [
  {
    title: 'Key generation',
    text: 'Bob expands a seed into a public matrix A and draws two small secrets s and e, every coefficient between -2 and 2. He publishes t = As + e (here in the NTT domain). Without s, t looks uniformly random: that is the Module-LWE problem.',
  },
  {
    title: 'Encapsulation',
    text: 'Alice picks a random 32-byte m and derives (K, r) = G(m || H(ek)). From r she draws small y, e1, e2, then computes u = A^T y + e1 and v = t^T y + e2 + (q/2) m. Compressed, (u, v) is the 1,088-byte ciphertext c. K is her copy of the shared key.',
  },
  {
    title: 'Decapsulation',
    text: 'Bob computes w = v - s^T u. The large terms cancel and leave (q/2) m plus small noise, so each of the 256 coefficients lands near 0 (bit 0) or near q/2 (bit 1). He re-encrypts the decoded m and checks that he gets exactly c back.',
  },
  {
    title: 'Flip a bit',
    text: 'Change one bit of c in transit. w moves a little or a lot depending on which bit, and the decoded m may even survive, but re-encrypting it can no longer reproduce the tampered c. The check fails.',
  },
  {
    title: 'Implicit rejection',
    text: 'On failure Bob does not raise an error. He returns K-bar = J(z || c), a key that looks exactly as random as a real one, so an attacker probing with modified ciphertexts learns nothing from the answer.',
  },
  {
    title: 'Send a message',
    text: "Now put K to work. Alice's K becomes an AES-256-GCM key in your browser's Web Crypto and encrypts a real message; Bob decapsulates, gets the same K and decrypts. Flip one bit in transit and Bob gets nothing at all. Alice also signs everything she sends with ML-DSA-65, so Bob can check that it really came from her. Try Mallory: she can encrypt to Bob's public key too, and her message decrypts fine, but her signature is not Alice's.",
  },
];

export default function GlassBox({ room }: { room: Room }) {
  const [seeds, setSeeds] = useState(() => ({ d: random(32), z: random(32), m: random(32), s: random(32) }));
  const [step, setStep] = useState(0);
  const [bit, setBit] = useState(U_BITS + P.dv - 1);

  const run = useMemo(() => {
    const kg = countOps(() => keyGenInternal(P, seeds.d, seeds.z));
    const en = countOps(() => encapsInternal(P, kg.result.ek, seeds.m));
    const de = countOps(() => decapsInternal(P, kg.result.dk, en.result.c));
    return { kg, en, de };
  }, [seeds]);
  // Alice's ML-DSA-65 signing keys come with the rest of her keys; Mallory has her own pair.
  const alice = useMemo(() => signingKeys(seeds.s), [seeds]);
  const mallory = useMemo(() => signingKeys(), []);
  const tampered = useMemo(
    () => countOps(() => decapsInternal(P, run.kg.result.dk, flipBit(run.en.result.c, bit))),
    [run, bit],
  );

  const [text, setText] = useState('Meet at the lab at 9. Q-Day is closer than it looks.');
  const [tamper, setTamper] = useState<Tamper>('none');
  const [sent, setSent] = useState<Sent | null>(null);
  const [received, setReceived] = useState<Received | null>(null);
  const [forged, setForged] = useState<SignedMessage | null>(null);
  // Links can open a step and a tampering mode, e.g. /kyber?step=6&tamper=mallory#lab.
  useLabQuery(({ step: at, text }) => {
    if (at !== undefined) setStep(Math.min(at, STEPS.length - 1));
    const mode = text('tamper');
    if (mode === 'none' || mode === 'kem' || mode === 'message' || mode === 'signature' || mode === 'mallory') setTamper(mode);
  });
  const sendId = useRef(0);

  async function send() {
    const id = ++sendId.current;
    const before = readOps();
    const out = await sealMessage(P, run.kg.result.ek, text);
    if (id === sendId.current) setSent({ sealed: signMessage(out.sealed, alice), key: out.key, ops: minus(readOps(), before) });
  }

  // New keys make the old message undeliverable: start over.
  useEffect(() => {
    setSent(null);
    setReceived(null);
    setForged(null);
  }, [run]);
  useEffect(() => {
    if (step === 5 && !sent) void send();
    // Send once on arrival at the step; the button sends later edits.
  }, [step, sent]);
  useEffect(() => {
    if (!sent) return;
    let current = true;
    if (tamper === 'mallory' && !forged) return;
    const packet: SignedMessage =
      tamper === 'mallory' && forged
        ? forged
        :
      tamper === 'kem'
        ? { ...sent.sealed, kemCiphertext: flipBit(sent.sealed.kemCiphertext, 1234) }
        : tamper === 'message'
          ? { ...sent.sealed, ciphertext: flipBit(sent.sealed.ciphertext, 3) }
          : tamper === 'signature'
            ? { ...sent.sealed, signature: flipBit(sent.sealed.signature, 100) }
            : sent.sealed;
    const before = readOps();
    void openMessage(P, run.kg.result.dk, packet).then((r) => {
      if (current) setReceived({ ...r, fromAlice: verifySender(packet, alice.publicKey), mallory: tamper === 'mallory', ops: minus(readOps(), before) });
    });
    return () => {
      current = false;
    };
  }, [sent, tamper, run, forged, alice]);
  // Mallory's forgery: her own text, encrypted to Bob's public key as anyone can, signed with her own key.
  useEffect(() => {
    if (tamper !== 'mallory' || forged) return;
    let current = true;
    void sealMessage(P, run.kg.result.ek, MALLORY).then(({ sealed }) => {
      if (current) setForged(signMessage(sealed, mallory));
    });
    return () => {
      current = false;
    };
  }, [tamper, forged, run, mallory]);

  const messaging = step === 5;
  const ops = messaging
    ? plus(sent?.ops ?? ZERO, received?.ops ?? ZERO)
    : [run.kg.ops, run.en.ops, run.de.ops, tampered.ops, tampered.ops][step]!;
  const bob = step >= 3 ? tampered.result : run.de.result;

  // The 3D model further down the page draws this run: A, s, e and t, the ciphertext u and v, and both copies of K.
  useEffect(() => {
    const kg = run.kg.result.trace;
    const en = run.en.result.trace;
    const decapsulated = step === 3 || step === 4 ? tampered.result : run.de.result;
    kyberLive.set({
      A: kg.A,
      s: kg.s,
      e: kg.e,
      t: kg.tHat,
      u: en.u,
      v: en.v,
      kAlice: run.en.result.K,
      kBob: decapsulated.K,
      accepted: decapsulated.accepted,
      step,
    });
  }, [run, tampered, step]);

  // Its buttons move this lab: to a step, or to a fresh set of keys.
  useEffect(() => {
    const onStep = (event: Event) => setStep((event as CustomEvent<number>).detail);
    const onNew = () => setSeeds({ d: random(32), z: random(32), m: random(32), s: random(32) });
    window.addEventListener(KYBER_STEP, onStep);
    window.addEventListener(KYBER_NEW, onNew);
    return () => {
      window.removeEventListener(KYBER_STEP, onStep);
      window.removeEventListener(KYBER_NEW, onNew);
    };
  }, []);
  const where = locate(bit);

  return (
    <main className="flex flex-col lg:min-h-[calc(100dvh_-_var(--chrome-h))]">
      <Instrument
        steps={room.steps}
        edge={room.edge}
        activeStep={step}
        controls={
          <div className="flex flex-col gap-4 text-sm">
            <div className="flex flex-col gap-1">
              {STEPS.map((s, i) => (
                <button
                  key={s.title}
                  type="button"
                  onClick={() => setStep(i)}
                  aria-current={i === step ? 'step' : undefined}
                  className={`flex items-center gap-3 border px-3 py-1.5 text-left ${
                    i === step ? 'border-quantum-2/60 bg-elevated text-text' : 'border-line text-text-3 hover:text-text-2'
                  }`}
                >
                  <span className="hud-label">{String(i + 1).padStart(2, '0')}</span>
                  {s.title}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setStep(Math.max(0, step - 1))} className="hud-label border border-line px-2 py-2 text-text-2 hover:text-text">
                Back
              </button>
              <button
                type="button"
                onClick={() => setStep(Math.min(STEPS.length - 1, step + 1))}
                className="hud-label border border-quantum-2/60 bg-quantum-2/10 px-2 py-2 text-quantum-2 hover:bg-quantum-2/20"
              >
                Next
              </button>
            </div>
            <button
              type="button"
              onClick={() => setSeeds({ d: random(32), z: random(32), m: random(32), s: random(32) })}
              className="hud-label border border-line px-3 py-2 text-text-2 hover:text-text"
            >
              New random keys
            </button>
            {(step === 3 || step === 4) && (
              <div className="flex flex-col gap-2 border-t border-line pt-3">
                <p className="hud-label text-text-3">Bit to flip in c</p>
                <input
                  type="range"
                  min={0}
                  max={C_BITS - 1}
                  value={bit}
                  onChange={(e) => setBit(Number(e.target.value))}
                  className="accent-break"
                  aria-label="Ciphertext bit to flip"
                />
                <p className="font-mono text-xs text-text-2">
                  bit {fmt(bit)} of {fmt(C_BITS)}: {where.part}
                  {where.part === 'u' ? `[${where.poly}]` : ''} coefficient {where.coeff}, bit {where.bit + 1} of {where.width}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => setBit(0)} className="hud-label border border-line px-2 py-1.5 text-text-3 hover:text-text">
                    u, low bit
                  </button>
                  <button
                    type="button"
                    onClick={() => setBit(U_BITS + P.dv - 1)}
                    className="hud-label border border-line px-2 py-1.5 text-text-3 hover:text-text"
                  >
                    v, top bit
                  </button>
                </div>
              </div>
            )}
            <p className="text-xs leading-relaxed text-text-3">All values are computed live in your browser.</p>
          </div>
        }
        stage={
          <div className="absolute inset-0 flex flex-col gap-4 overflow-auto p-6">
            <div>
              <p className={`hud-label ${room.accent}`}>Room {room.code}</p>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                <h1 className="font-display text-5xl tracking-tight">{room.name}</h1>
                <FilmLink />
              </div>
            </div>
            <div className="max-w-3xl">
              <p className="hud-label text-text">
                Step {step + 1} of {STEPS.length} &middot; {STEPS[step]!.title}
              </p>
              <p className="mt-2 text-sm leading-relaxed text-text-2">{STEPS[step]!.text}</p>
            </div>
            <div className="flex flex-1 items-center">
              {step === 0 && <KeyGenView trace={run.kg.result.trace} />}
              {step === 1 && <EncapsView trace={run.en.result.trace} />}
              {messaging && (
                <MessengerView
                  text={text}
                  onText={setText}
                  onSend={() => void send()}
                  tamper={tamper}
                  onTamper={setTamper}
                  sent={sent}
                  received={received}
                />
              )}
              {step >= 2 && step <= 4 && (
                <DecapsView
                  w={(step >= 3 ? tampered.result : run.de.result).trace.w}
                  m={seeds.m}
                  accepted={bob.accepted}
                  rejection={step === 4}
                  kBar={tampered.result.trace.kBar}
                  realKey={run.en.result.K}
                />
              )}
            </div>
          </div>
        }
        readout={
          <Readout
            ops={ops}
            stepTitle={STEPS[step]!.title}
            alice={messaging ? (sent?.key ?? null) : run.en.result.K}
            bob={messaging ? (received?.key ?? null) : bob.K}
            accepted={messaging ? (received?.accepted ?? true) : bob.accepted}
            step={step}
          />
        }
      />
    </main>
  );
}

/** A polynomial as a 16 x 16 tile: uniform values mod q as a gradient, small ones by size (0, 1, 2), bits as on/off. */
function Tile({ poly, kind, label }: { poly: ArrayLike<number>; kind: 'uniform' | 'small' | 'bits'; label?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(16, 16);
    for (let i = 0; i < 256; i++) {
      const x = poly[i] ?? 0;
      let rgb: [number, number, number];
      if (kind === 'uniform') {
        const t = x / Q;
        rgb = [21 + t * (94 - 21), 26 + t * (231 - 26), 46 + t * (242 - 46)];
      } else if (kind === 'small') {
        const size = Math.abs(centered(x));
        rgb = size === 0 ? [21, 26, 46] : size === 1 ? [58, 62, 112] : [139, 124, 255];
      } else {
        rgb = x ? [245, 194, 107] : [21, 26, 46];
      }
      img.data.set([rgb[0], rgb[1], rgb[2], 255], i * 4);
    }
    ctx.putImageData(img, 0, 0);
  }, [poly, kind]);
  return (
    <figure className="flex flex-col items-center gap-1">
      <canvas ref={ref} width={16} height={16} className="size-12 border border-line [image-rendering:pixelated]" />
      {label && <figcaption className="font-mono text-[10px] text-text-3">{label}</figcaption>}
    </figure>
  );
}

function Group({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="flex gap-1.5">{children}</div>
      <p className="font-display text-2xl italic leading-none text-text">{title}</p>
      <p className="max-w-32 text-center font-mono text-[10px] leading-snug text-text-3">{note}</p>
    </div>
  );
}

const Op = ({ children }: { children: ReactNode }) => <span className="pb-16 font-display text-4xl text-text-3">{children}</span>;

function KeyGenView({ trace }: { trace: ReturnType<typeof keyGenInternal>['trace'] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-6">
      <Group title="A" note="3 x 3 polynomials, public, from seed rho">
        <div className="grid grid-cols-3 gap-1.5">
          {trace.A.flatMap((row, i) => row.map((poly, j) => <Tile key={`${i}${j}`} poly={poly} kind="uniform" />))}
        </div>
      </Group>
      <Op>&#8728;</Op>
      <Group title="s" note="secret, small">
        <div className="flex flex-col gap-1.5">
          {trace.s.map((poly, i) => (
            <Tile key={i} poly={poly} kind="small" />
          ))}
        </div>
      </Group>
      <Op>+</Op>
      <Group title="e" note="secret noise, small">
        <div className="flex flex-col gap-1.5">
          {trace.e.map((poly, i) => (
            <Tile key={i} poly={poly} kind="small" />
          ))}
        </div>
      </Group>
      <Op>=</Op>
      <Group title="t" note={`public key ek, ${fmt(SIZES.ek)} bytes with rho`}>
        <div className="flex flex-col gap-1.5">
          {trace.tHat.map((poly, i) => (
            <Tile key={i} poly={poly} kind="uniform" />
          ))}
        </div>
      </Group>
    </div>
  );
}

function EncapsView({ trace }: { trace: ReturnType<typeof encapsInternal>['trace'] }) {
  const bits = Uint8Array.from({ length: 256 }, (_, i) => bitOf(trace.m, i));
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-6">
      <Group title="m" note="256 random bits">
        <Tile poly={bits} kind="bits" />
      </Group>
      <Op>&rarr;</Op>
      <Group title="y, e1, e2" note="small, from r">
        <div className="flex flex-col gap-1.5">
          {trace.y.map((poly, i) => (
            <Tile key={i} poly={poly} kind="small" />
          ))}
        </div>
        <div className="flex flex-col gap-1.5">
          {trace.e1.map((poly, i) => (
            <Tile key={i} poly={poly} kind="small" />
          ))}
        </div>
        <div className="flex flex-col justify-end">
          <Tile poly={trace.e2} kind="small" />
        </div>
      </Group>
      <Op>&rarr;</Op>
      <Group title="u, v" note={`ciphertext c, ${fmt(SIZES.ct)} bytes compressed`}>
        <div className="flex flex-col gap-1.5">
          {trace.u.map((poly, i) => (
            <Tile key={i} poly={poly} kind="uniform" />
          ))}
        </div>
        <div className="flex flex-col justify-end">
          <Tile poly={trace.v} kind="uniform" />
        </div>
      </Group>
    </div>
  );
}

/** The 256 coefficients of w on a ring mod q: 0 at the top, q/2 at the bottom. Near 0 decodes to 0, near q/2 to 1. */
function DecapsView(props: { w: Poly; m: Uint8Array; accepted: boolean; rejection: boolean; kBar: Uint8Array; realKey: Uint8Array }) {
  const { w, m, accepted, rejection, kBar, realKey } = props;
  const size = 280;
  const c = size / 2;
  let wrong = 0;
  const dots = Array.from(w, (x, i) => {
    const decoded = compress(1, x);
    const ok = decoded === bitOf(m, i);
    if (!ok) wrong++;
    const angle = (2 * Math.PI * x) / Q - Math.PI / 2;
    const r = c - 18 - (i % 6) * 5;
    return { x: c + r * Math.cos(angle), y: c + r * Math.sin(angle), ok, i };
  });
  return (
    <div className="flex flex-wrap items-center gap-8">
      <svg viewBox={`0 0 ${size} ${size}`} className="size-72 shrink-0" role="img" aria-label="Coefficients of w on a ring mod q">
        <circle cx={c} cy={c} r={c - 8} fill="none" stroke="var(--color-line)" />
        <line x1={8} y1={c} x2={size - 8} y2={c} stroke="var(--color-line)" strokeDasharray="3 4" />
        <text x={c} y={14} textAnchor="middle" className="fill-text-3 font-mono text-[9px]">
          0 &rarr; bit 0
        </text>
        <text x={c} y={size - 4} textAnchor="middle" className="fill-text-3 font-mono text-[9px]">
          q/2 &rarr; bit 1
        </text>
        {dots
          .filter((d) => d.ok)
          .map((d) => (
            <circle key={d.i} cx={d.x} cy={d.y} r={2} fill="var(--color-pass)" opacity={0.85} />
          ))}
        {dots
          .filter((d) => !d.ok)
          .map((d) => (
            <circle key={d.i} cx={d.x} cy={d.y} r={5} fill="var(--color-break)" stroke="var(--color-ink)" strokeWidth={1.5} />
          ))}
      </svg>
      <div className="flex max-w-sm flex-col gap-3 font-mono text-xs">
        <p className={wrong === 0 ? 'text-pass' : 'text-break'}>
          {256 - wrong}/256 bits of m decoded correctly{wrong > 0 ? ` (${wrong} wrong)` : ''}
        </p>
        <p className={accepted ? 'text-pass' : 'text-break'}>
          re-encryption {accepted ? 'reproduces c: accepted' : 'does not reproduce c: rejected'}
        </p>
        {rejection && (
          <div className="flex flex-col gap-1 border-t border-line pt-3 text-text-2">
            <p>
              returned key <span className="text-text">{hex(kBar)}&hellip;</span> = J(z || c)
            </p>
            <p>
              real key <span className="text-text">{hex(realKey)}&hellip;</span>
            </p>
            <p className="text-text-3">Unrelated, equally random, and no error message.</p>
          </div>
        )}
      </div>
    </div>
  );
}

function MessengerView(props: {
  text: string;
  onText: (text: string) => void;
  onSend: () => void;
  tamper: Tamper;
  onTamper: (tamper: Tamper) => void;
  sent: Sent | null;
  received: Received | null;
}) {
  const { text, onText, onSend, tamper, onTamper, sent, received } = props;
  const box = 'flex w-64 flex-col gap-3 border border-line bg-surface/60 p-4';
  const options: { value: Tamper; label: string }[] = [
    { value: 'none', label: 'deliver as sent' },
    { value: 'kem', label: 'flip a bit in c (ML-KEM)' },
    { value: 'message', label: 'flip a bit in the message' },
    { value: 'signature', label: 'flip a bit in the signature' },
    { value: 'mallory', label: "swap in Mallory's message" },
  ];
  return (
    <div className="flex flex-wrap items-stretch gap-4">
      <div className={box}>
        <p className="hud-label text-quantum-2">Alice</p>
        <textarea
          value={text}
          onChange={(e) => onText(e.target.value)}
          rows={4}
          maxLength={280}
          className="resize-none border border-line bg-ink p-2 font-mono text-xs text-text outline-none focus:border-quantum-2/60"
          aria-label="Message to encrypt"
        />
        <button
          type="button"
          onClick={onSend}
          className="hud-label border border-quantum-2/60 bg-quantum-2/10 px-3 py-2 text-quantum-2 hover:bg-quantum-2/20"
        >
          Encrypt, sign and send
        </button>
      </div>
      <div className={box}>
        <p className="hud-label text-text-3">In transit</p>
        {sent ? (
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 font-mono text-[11px]">
            <dt className="text-text-3">c</dt>
            <dd className="text-text-2">
              {fmt(sent.sealed.kemCiphertext.length)} B &middot; {hex(sent.sealed.kemCiphertext, 4)}&hellip;
            </dd>
            <dt className="text-text-3">nonce</dt>
            <dd className="text-text-2">
              {sent.sealed.nonce.length} B &middot; {hex(sent.sealed.nonce, 4)}&hellip;
            </dd>
            <dt className="text-text-3">message</dt>
            <dd className="text-text-2">
              {fmt(sent.sealed.ciphertext.length)} B &middot; {hex(sent.sealed.ciphertext, 4)}&hellip;
            </dd>
            <dt className="text-text-3">signature</dt>
            <dd className="text-text-2">
              {fmt(sent.sealed.signature.length)} B &middot; {hex(sent.sealed.signature, 4)}&hellip;
            </dd>
          </dl>
        ) : (
          <p className="font-mono text-xs text-text-3">encrypting&hellip;</p>
        )}
        <fieldset className="mt-auto flex flex-col gap-1.5 border-t border-line pt-3 text-xs">
          <legend className="sr-only">What happens on the wire</legend>
          {options.map((o) => (
            <label key={o.value} className="flex cursor-pointer items-center gap-2 text-text-2">
              <input type="radio" name="tamper" checked={tamper === o.value} onChange={() => onTamper(o.value)} className="accent-break" />
              {o.label}
            </label>
          ))}
        </fieldset>
      </div>
      <div className={box}>
        <p className="hud-label text-text-3">Bob</p>
        {received === null ? (
          <p className="font-mono text-xs text-text-3">waiting&hellip;</p>
        ) : received.text !== null && !received.fromAlice ? (
          <>
            <p className="break-words text-sm text-text-3 line-through">{received.text}</p>
            <p className="font-mono text-sm text-break">&#10007; rejected: not signed by Alice</p>
            <p className="mt-auto font-mono text-[11px] leading-relaxed text-text-3">
              {received.mallory
                ? "It decrypts fine, because anyone can encrypt to Bob's public key. But the ML-DSA-65 signature is Mallory's, not Alice's."
                : 'It decrypts fine, but the ML-DSA-65 signature no longer matches what Alice signed.'}
            </p>
          </>
        ) : received.text !== null ? (
          <>
            <p className="break-words text-sm text-text">{received.text}</p>
            <p className="mt-auto font-mono text-[11px] text-pass">AES-GCM tag verified &middot; same K &middot; signed by Alice (ML-DSA-65)</p>
          </>
        ) : (
          <>
            <p className="font-mono text-sm text-break">&#10007; could not decrypt</p>
            <p className="mt-auto font-mono text-[11px] leading-relaxed text-text-3">
              {received.accepted
                ? 'Right key, but AES-GCM found the changed bit and refused.'
                : 'ML-KEM rejected c and returned an unrelated key, so AES-GCM refused.'}
            </p>
          </>
        )}
      </div>
    </div>
  );
}

function Readout(props: {
  ops: OpCounts;
  stepTitle: string;
  alice: Uint8Array | null;
  bob: Uint8Array | null;
  accepted: boolean;
  step: number;
}) {
  const { ops, stepTitle, alice, bob, accepted, step } = props;
  const fast = totalMuls(ops);
  const slow = schoolbookEquivalent(ops);
  const match = alice !== null && bob !== null && same(alice, bob);
  return (
    <div className="flex flex-col gap-4 text-sm">
      <section>
        <p className="hud-label text-text-3">Sizes &middot; ML-KEM-768{step === 5 ? ' + ML-DSA-65' : ''}</p>
        <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-xs">
          <dt className="text-text-3">ek (public)</dt>
          <dd className="text-text">{fmt(SIZES.ek)} B</dd>
          <dt className="text-text-3">dk (secret)</dt>
          <dd className="text-text">{fmt(SIZES.dk)} B</dd>
          <dt className="text-text-3">ciphertext c</dt>
          <dd className="text-text">{fmt(SIZES.ct)} B</dd>
          <dt className="text-text-3">shared key K</dt>
          <dd className="text-text">32 B</dd>
          {step === 5 && (
            <>
              <dt className="text-text-3">ML-DSA-65 pk</dt>
              <dd className="text-text">{fmt(DSA_SIZES.publicKey)} B</dd>
              <dt className="text-text-3">signature</dt>
              <dd className="text-text">{fmt(DSA_SIZES.signature)} B</dd>
              <dd className="col-span-2 mt-1 text-[11px] leading-relaxed text-text-3">
                Signatures come from noble&apos;s ML-DSA-65 (FIPS 204), not our own code. Bob must already have Alice&apos;s real
                public key; in practice a certificate gives it to him.
              </dd>
            </>
          )}
        </dl>
      </section>

      <section>
        <p className="hud-label text-text-3">Shared key</p>
        {step === 0 ? (
          <p className="mt-2 font-mono text-xs text-text-3">appears at encapsulation</p>
        ) : (
          <div className="mt-2 flex flex-col gap-1 font-mono text-xs">
            <p>
              <span className="text-text-3">Alice </span>
              <span className="text-text">{alice ? hex(alice) : '\u2026'}&hellip;</span>
            </p>
            {step >= 2 && bob && (
              <p>
                <span className="text-text-3">Bob&nbsp;&nbsp; </span>
                <span className="text-text">{hex(bob)}&hellip;</span>
              </p>
            )}
            {step >= 2 && bob && (
              <p className={match ? 'text-pass' : 'text-break'}>
                {match ? '\u2713 same key' : `\u2717 different key (${accepted ? 'accepted' : 'rejected'})`}
              </p>
            )}
          </div>
        )}
      </section>

      <section>
        <p className="hud-label text-text-3">Multiplications &middot; {stepTitle}</p>
        <p className="mt-2 font-display text-4xl leading-none tracking-tight text-text">{fmt(fast)}</p>
        <p className="mt-1 font-mono text-xs text-text-2">with the NTT, counted as it ran</p>
        <ul className="mt-2 flex flex-col gap-0.5 font-mono text-[11px] text-text-3">
          <li>
            {ops.ntt} NTT &middot; {fmt(ops.nttMuls)}
          </li>
          <li>
            {ops.multiplyNtts} products &middot; {fmt(ops.baseCaseMuls)}
          </li>
          <li>
            {ops.nttInverse} inverse NTT &middot; {fmt(ops.nttInverseMuls)}
          </li>
        </ul>
        <p className="mt-3 font-mono text-xs text-text-2">
          schoolbook: <span className="text-break">{fmt(slow)}</span>
          {fast > 0 && <span className="text-text-3"> &middot; {(slow / fast).toFixed(0)}x more</span>}
        </p>
        <p className="mt-1 text-[11px] leading-relaxed text-text-3">
          {ops.multiplyNtts} polynomial products x 65,536. Hashing and sampling are not counted.
        </p>
      </section>
    </div>
  );
}