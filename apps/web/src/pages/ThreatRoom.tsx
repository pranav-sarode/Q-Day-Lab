import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { TOY_G, TOY_P, babyStepGiantStep, powMod, u32be } from '@qday/attack';
import { ML_KEM_768, type Sealed, decaps, encaps, keyGen, openWithKey, sealWithKey, sessionKey } from '@qday/kyber';
import { Instrument } from '../components/Instrument';
import { FilmLink } from '../learn/FilmLink';
import { KexValue } from '../components/TlsBadge';
import { useLabQuery } from '../learn/labQuery';
import type { Room } from '../rooms';

const DEFAULT_TEXT = 'Project Kestrel: the board approved the merger. Secret until 2050.';
const MAX_TEXT = 140;
/** Bytes on one 20 TB hard drive, for the storage arithmetic. */
const DRIVE = 20e12;
const GOOGLE_KYBER = 'https://security.googleblog.com/2024/09/a-new-path-for-kyber-on-web.html';

const STEP_TEXT = [
  'Alice sends Bob the same message twice. Lane 1 makes the AES-256-GCM key from a Diffie-Hellman exchange alone, like a classic TLS connection. Lane 2 also runs ML-KEM-768 and feeds both secrets into one key, the hybrid Chrome uses today. Bob opens both.',
  "An eavesdropper copies everything that crosses the wire. They can't read any of it today, and they don't need to. The secrets (a, b, dk, K and the AES keys) never leave Alice's and Bob's machines.",
  'Then they wait. Ciphertext does not age, and storage is cheap. The recording only has to last until a large quantum computer exists, while the secret still matters.',
  "A large quantum computer arrives. Shor's algorithm solves the discrete logarithm 5^a = A mod p and hands the attacker Alice's secret a. Here the group is a 32-bit toy, so your browser can play the quantum computer's part with a classical method, baby-step giant-step.",
  "With a, the attacker computes s = B^a mod p, derives Alice's AES key and opens lane 1, years after it was sent. Lane 2's key also needs K from ML-KEM-768, which never crossed the wire, and Shor's algorithm doesn't apply to ML-KEM.",
];

type Keys = {
  a: number;
  b: number;
  A: number;
  B: number;
  s: number;
  ek: Uint8Array;
  dk: Uint8Array;
  ct: Uint8Array;
  K: Uint8Array;
};
type Lane = { key: Uint8Array; sealed: Sealed; bob: string | null };
type Session = { text: string; dhOnly: Lane; hybrid: Lane; at: Date; bobK: Uint8Array };
type Opened = { s: number; key: Uint8Array; text: string | null; guess: Uint8Array; guessText: string | null; guesses: number };

const fmt = (n: number) => n.toLocaleString('en-US');
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const hex32 = (n: number) => n.toString(16).padStart(8, '0');
const same = (x: Uint8Array, y: Uint8Array) => x.length === y.length && x.every((v, i) => v === y[i]);
/** Counts like "190 billion": two significant figures at most. */
function count(n: number): string {
  const [v, unit] = n >= 1e12 ? [n / 1e12, ' trillion'] : n >= 1e9 ? [n / 1e9, ' billion'] : n >= 1e6 ? [n / 1e6, ' million'] : [n, ''];
  return `${v >= 10 ? fmt(Math.round(v)) : v.toFixed(1)}${unit}`;
}

/** Uniform in [2, p - 2], by rejection sampling from 32 random bits. */
function randomExponent(): number {
  const word = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(word);
    if (word[0]! < TOY_P - 3) return 2 + word[0]!;
  }
}

function newKeys(): Keys {
  const a = randomExponent();
  const b = randomExponent();
  const A = powMod(TOY_G, a, TOY_P);
  const B = powMod(TOY_G, b, TOY_P);
  const bob = keyGen(ML_KEM_768);
  const { K, c } = encaps(ML_KEM_768, bob.ek);
  return { a, b, A, B, s: powMod(B, a, TOY_P), ek: bob.ek, dk: bob.dk, ct: c, K };
}

/** Alice seals the text both ways; Bob opens both from his own secrets, b and dk. */
async function seal(keys: Keys, text: string): Promise<Session> {
  const s = u32be(keys.s);
  const dhKey = await sessionKey(s);
  const hybridKey = await sessionKey(keys.K, s);
  const dhSealed = await sealWithKey(dhKey, text);
  const hybridSealed = await sealWithKey(hybridKey, text);
  const bobS = u32be(powMod(keys.A, keys.b, TOY_P));
  const bobK = decaps(ML_KEM_768, keys.dk, keys.ct).K;
  return {
    text,
    dhOnly: { key: dhKey, sealed: dhSealed, bob: await openWithKey(await sessionKey(bobS), dhSealed) },
    hybrid: { key: hybridKey, sealed: hybridSealed, bob: await openWithKey(await sessionKey(bobK, bobS), hybridSealed) },
    at: new Date(),
    bobK,
  };
}

/** Bytes an eavesdropper copies: p and g, A and B, then per lane the KEM traffic, the nonce and the ciphertext. */
function wireBytes(session: Session) {
  const dh = 16 + session.dhOnly.sealed.nonce.length + session.dhOnly.sealed.ciphertext.length;
  const hybrid = 16 + 1184 + 1088 + session.hybrid.sealed.nonce.length + session.hybrid.sealed.ciphertext.length;
  return { dh, hybrid };
}

export default function ThreatRoom({ room }: { room: Room }) {
  const [step, setStep] = useState(0);
  const [text, setText] = useState(DEFAULT_TEXT);
  const [keys, setKeys] = useState(newKeys);
  const [session, setSession] = useState<Session | null>(null);
  const [opened, setOpened] = useState<Opened | null>(null);

  // Links can open a step, e.g. /?step=4#lab jumps to Q-Day.
  useLabQuery(({ step: at }) => {
    if (at !== undefined) setStep(Math.min(at, room.steps.length - 1));
  });

  useEffect(() => {
    let live = true;
    void seal(keys, text).then((next) => {
      if (live) setSession(next);
    });
    return () => {
      live = false;
    };
  }, [keys, text]);

  const qday = step >= 3;
  const dlog = useMemo(() => (qday ? babyStepGiantStep(TOY_G, keys.A, TOY_P) : null), [qday, keys]);

  // Decrypt: the attacker rebuilds s from the recovered a and the recorded B, then tries both records.
  useEffect(() => {
    if (step < 4 || !session || !dlog || dlog.x === null) {
      setOpened(null);
      return;
    }
    let live = true;
    const s = powMod(keys.B, dlog.x, TOY_P);
    void (async () => {
      const key = await sessionKey(u32be(s));
      const plain = await openWithKey(key, session.dhOnly.sealed);
      const guess = new Uint8Array(32);
      const guessText = await openWithKey(await sessionKey(guess, u32be(s)), session.hybrid.sealed);
      if (live) setOpened({ s, key, text: plain, guess, guessText, guesses: 1 });
    })();
    return () => {
      live = false;
    };
  }, [step, session, dlog, keys]);

  async function guessAgain() {
    if (!opened || !session) return;
    const guess = crypto.getRandomValues(new Uint8Array(32));
    const guessText = await openWithKey(await sessionKey(guess, u32be(opened.s)), session.hybrid.sealed);
    setOpened((o) => (o ? { ...o, guess, guessText, guesses: o.guesses + 1 } : o));
  }

  const wire = session ? wireBytes(session) : null;
  const read = step === 4 && opened !== null && opened.text !== null;

  return (
    <Instrument
      steps={room.steps}
      edge={room.edge}
      activeStep={step}
      controls={
        <div className="flex flex-col gap-3 text-sm">
          <div className="flex flex-col gap-1">
            {room.steps.map((title, i) => (
              <button
                key={title}
                type="button"
                onClick={() => setStep(i)}
                aria-current={i === step ? 'step' : undefined}
                className={`flex items-center gap-3 border px-3 py-1.5 text-left ${
                  i === step ? 'border-quantum/60 bg-elevated text-text' : 'border-line text-text-3 hover:text-text-2'
                }`}
              >
                <span className="hud-label">{String(i + 1).padStart(2, '0')}</span>
                {title}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setStep(Math.max(0, step - 1))} className="hud-label border border-line px-2 py-2 text-text-2 hover:text-text">
              Back
            </button>
            <button
              type="button"
              onClick={() => setStep(Math.min(room.steps.length - 1, step + 1))}
              className="hud-label border border-quantum/60 bg-quantum/10 px-2 py-2 text-quantum hover:bg-quantum/20"
            >
              Next
            </button>
          </div>
          <div className="flex flex-col gap-1.5 border-t border-line pt-4">
            <label htmlFor="threat-text" className="hud-label text-text-3">
              Alice&apos;s message
            </label>
            <textarea
              id="threat-text"
              value={text}
              maxLength={MAX_TEXT}
              rows={3}
              onChange={(e) => setText(e.target.value)}
              className="resize-none border border-line bg-ink px-2 py-1.5 font-mono text-xs leading-relaxed text-text outline-none focus:border-quantum/60"
            />
            <p className="text-right font-mono text-[11px] text-text-3">
              {text.length} / {MAX_TEXT}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setKeys(newKeys())}
            className="hud-label border border-quantum-2/60 bg-quantum-2/10 px-3 py-2 text-quantum-2 hover:bg-quantum-2/20"
          >
            New keys
          </button>
          <p className="text-xs leading-relaxed text-text-3">Computed live in your browser.</p>
        </div>
      }
      stage={
        <div className="@container absolute inset-0 flex flex-col gap-4 overflow-auto p-6">
          <div>
            <p className={`hud-label ${room.accent}`}>Room {room.code}</p>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
              <h2 className="font-display text-5xl tracking-tight">{room.name}</h2>
              <FilmLink />
            </div>
          </div>
          <div className="max-w-3xl">
            <p className="hud-label text-text">
              Step {step + 1} of {room.steps.length} &middot; {room.steps[step]}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-text-2">{STEP_TEXT[step]}</p>
          </div>
          {session && wire && (
            <div className="grid flex-1 content-start gap-3 @2xl:grid-cols-2">
              <LaneCard
                label={<>Lane 1 &middot; classic</>}
                title="Diffie-Hellman only"
                accent="text-lattice"
                status={step < 3 ? STATUS[step]! : step === 3 ? ['Key broken', 'break'] : ['Read', 'break-solid']}
              >
                {step === 0 && <DhOnlyEncrypt keys={keys} session={session} />}
                {step === 1 && <DhOnlyHarvest keys={keys} session={session} total={wire.dh} />}
                {step === 2 && <Stored bytes={wire.dh} at={session.at} />}
                {step === 3 && dlog && <Break keys={keys} dlog={dlog} />}
                {step === 4 && <DhOnlyDecrypt keys={keys} session={session} opened={opened} />}
              </LaneCard>
              <LaneCard
                label={<>Lane 2 &middot; hybrid</>}
                title="Diffie-Hellman + ML-KEM-768"
                accent="text-quantum-2"
                status={step < 3 ? STATUS[step]! : step === 3 ? ['Half broken', 'warn'] : ['Still sealed', 'pass']}
              >
                {step === 0 && <HybridEncrypt keys={keys} session={session} />}
                {step === 1 && <HybridHarvest keys={keys} session={session} total={wire.hybrid} />}
                {step === 2 && <Stored bytes={wire.hybrid} at={session.at} />}
                {step === 3 && <HalfBroken />}
                {step === 4 && <HybridDecrypt opened={opened} onGuess={guessAgain} />}
              </LaneCard>
              {step === 2 && (
                <p className="text-xs leading-relaxed text-text-3 @2xl:col-span-2">
                  How long can they wait? As long as the secret still matters. That is x in{' '}
                  <a href="#mosca" className="text-quantum-2 underline decoration-quantum-2/40 underline-offset-2 hover:text-text">
                    Mosca&apos;s inequality
                  </a>
                  , below.
                </p>
              )}
            </div>
          )}
        </div>
      }
      readout={<Readout step={step} wire={wire} read={read} />}
    />
  );
}

type Tone = 'neutral' | 'warn' | 'break' | 'break-solid' | 'pass';
const STATUS: [string, Tone][] = [
  ['Sealed', 'neutral'],
  ['Copied', 'warn'],
  ['Stored', 'warn'],
];
const TONE: Record<Tone, string> = {
  neutral: 'border-line text-text-2',
  warn: 'border-lattice/50 text-lattice',
  break: 'border-break/60 text-break',
  'break-solid': 'border-break bg-break/15 text-break',
  pass: 'border-pass/60 bg-pass/10 text-pass',
};

function LaneCard({
  label,
  title,
  accent,
  status,
  children,
}: {
  label: ReactNode;
  title: string;
  accent: string;
  status: [string, Tone];
  children: ReactNode;
}) {
  return (
    <section className="flex min-w-0 flex-col border border-line bg-surface/70">
      <header className="flex items-start justify-between gap-3 border-b border-line px-4 py-2.5">
        <div className="min-w-0">
          <p className={`hud-label ${accent}`}>{label}</p>
          <h3 className="mt-1 text-sm text-text">{title}</h3>
        </div>
        <span className={`hud-label shrink-0 border px-2 py-1 ${TONE[status[1]]}`}>{status[0]}</span>
      </header>
      <div className="flex flex-col gap-3 p-4">{children}</div>
    </section>
  );
}

function Rows({ children }: { children: ReactNode }) {
  return <dl className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-xs">{children}</dl>;
}

function Row({ k, children }: { k: ReactNode; children: ReactNode }) {
  return (
    <>
      <dt className="text-text-3">{k}</dt>
      <dd className="min-w-0 font-mono text-text [overflow-wrap:anywhere]">{children}</dd>
    </>
  );
}

/** The first bytes in hex, then the full length. */
function Bytes({ b, show = 8 }: { b: Uint8Array; show?: number }) {
  return (
    <>
      {hex(b.subarray(0, show))}
      {b.length > show && <span className="text-text-3">&hellip;</span>}
      <span className="text-text-3"> &middot; {fmt(b.length)} B</span>
    </>
  );
}

function Check({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <span className={ok ? 'text-pass' : 'text-break'}>
      {ok ? <>&#10003;</> : <>&#10007;</>} {children}
    </span>
  );
}

function Secret() {
  return <span className="text-text-3">secret, never sent</span>;
}

function DhOnlyEncrypt({ keys, session }: { keys: Keys; session: Session }) {
  const lane = session.dhOnly;
  return (
    <Rows>
      <Row k="Alice">
        a: <Secret />
      </Row>
      <Row k="Bob">
        b: <Secret />
      </Row>
      <Row k="A = 5^a mod p">{hex32(keys.A)}</Row>
      <Row k="B = 5^b mod p">{hex32(keys.B)}</Row>
      <Row k="s = B^a = A^b">
        {hex32(keys.s)} <Check ok={powMod(keys.A, keys.b, TOY_P) === keys.s}>same on both sides</Check>
      </Row>
      <Row k="Key = HKDF(s)">
        <Bytes b={lane.key} />
      </Row>
      <Row k="AES-256-GCM">
        <Bytes b={lane.sealed.ciphertext} />
      </Row>
      <Row k="Bob opens it">
        <Check ok={lane.bob === session.text}>{lane.bob === session.text ? 'same message' : 'failed'}</Check>
      </Row>
    </Rows>
  );
}

function HybridEncrypt({ keys, session }: { keys: Keys; session: Session }) {
  const lane = session.hybrid;
  return (
    <Rows>
      <Row k="Diffie-Hellman">
        same exchange: s = {hex32(keys.s)}
      </Row>
      <Row k="Bob sends ek">
        <Bytes b={keys.ek} />
      </Row>
      <Row k="Alice sends ct">
        <Bytes b={keys.ct} />
      </Row>
      <Row k="K (32 B)">
        <Secret />
      </Row>
      <Row k="Bob decaps">
        <Check ok={same(session.bobK, keys.K)}>{same(session.bobK, keys.K) ? 'same K as Alice' : 'different K'}</Check>
      </Row>
      <Row k="Key = HKDF(K, s)">
        <Bytes b={lane.key} />
      </Row>
      <Row k="AES-256-GCM">
        <Bytes b={lane.sealed.ciphertext} />
      </Row>
      <Row k="Bob opens it">
        <Check ok={lane.bob === session.text}>{lane.bob === session.text ? 'same message' : 'failed'}</Check>
      </Row>
    </Rows>
  );
}

function PublicRows({ keys }: { keys: Keys }) {
  return (
    <>
      <Row k="p, g">
        {hex32(TOY_P)} {hex32(TOY_G)} <span className="text-text-3">&middot; 8 B</span>
      </Row>
      <Row k="A, B">
        {hex32(keys.A)} {hex32(keys.B)} <span className="text-text-3">&middot; 8 B</span>
      </Row>
    </>
  );
}

function Copied({ total, secrets }: { total: number; secrets: string }) {
  return (
    <p className="border-t border-line pt-3 text-xs leading-relaxed text-text-2">
      Copied: <span className="font-mono text-text">{fmt(total)} B</span>. Not on the wire, so not copied: {secrets}.
    </p>
  );
}

function DhOnlyHarvest({ keys, session, total }: { keys: Keys; session: Session; total: number }) {
  return (
    <>
      <Rows>
        <PublicRows keys={keys} />
        <Row k="Nonce">
          <Bytes b={session.dhOnly.sealed.nonce} />
        </Row>
        <Row k="Ciphertext">
          <Bytes b={session.dhOnly.sealed.ciphertext} />
        </Row>
      </Rows>
      <Copied total={total} secrets="a, b, s and the AES key" />
    </>
  );
}

function HybridHarvest({ keys, session, total }: { keys: Keys; session: Session; total: number }) {
  return (
    <>
      <Rows>
        <PublicRows keys={keys} />
        <Row k="ek">
          <Bytes b={keys.ek} />
        </Row>
        <Row k="ct">
          <Bytes b={keys.ct} />
        </Row>
        <Row k="Nonce">
          <Bytes b={session.hybrid.sealed.nonce} />
        </Row>
        <Row k="Ciphertext">
          <Bytes b={session.hybrid.sealed.ciphertext} />
        </Row>
      </Rows>
      <Copied total={total} secrets="a, b, s, dk, K and the AES key" />
    </>
  );
}

function Stored({ bytes, at }: { bytes: number; at: Date }) {
  const stamp = at.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  return (
    <Rows>
      <Row k="Record">{fmt(bytes)} B</Row>
      <Row k="Harvested">{stamp}</Row>
      <Row k="Per 20 TB drive">about {count(DRIVE / bytes)} records like this</Row>
      <Row k="While it waits">nothing about it changes</Row>
    </Rows>
  );
}

function Break({ keys, dlog }: { keys: Keys; dlog: ReturnType<typeof babyStepGiantStep> }) {
  const ok = dlog.x !== null && powMod(TOY_G, dlog.x, TOY_P) === keys.A;
  return (
    <>
      <Rows>
        <Row k="Baby steps">table of 5^j, j &lt; {fmt(dlog.m)}</Row>
        <Row k="Giant steps">
          A &middot; 5^(&minus;{fmt(dlog.m)} i) hits it at i = {dlog.i === null ? '-' : fmt(dlog.i)}
        </Row>
        <Row k="Found">
          a = {dlog.x === null ? 'none' : hex32(dlog.x)} <Check ok={ok && dlog.x === keys.a}>{ok ? "Alice's secret" : 'wrong'}</Check>
        </Row>
        <Row k="Cost">
          {fmt(dlog.steps)} multiplications, {dlog.milliseconds < 1 ? '<1' : fmt(Math.round(dlog.milliseconds))} ms
        </Row>
      </Rows>
      {dlog.i !== null && (
        <div className="h-1.5 border border-line bg-ink" aria-hidden="true">
          <div className="h-full bg-break/70" style={{ width: `${(100 * (dlog.i + 1)) / dlog.m}%` }} />
        </div>
      )}
      <p className="text-xs leading-relaxed text-text-2">
        At real size (X25519: about 2<sup>252</sup> elements) the table alone would need 2<sup>126</sup> entries, hopeless
        for any classical computer. Shor&apos;s algorithm would find a in polynomial time.
      </p>
    </>
  );
}

function HalfBroken() {
  return (
    <>
      <Rows>
        <Row k="Diffie-Hellman">
          <span className="text-break">broken the same way: same exchange, same a</span>
        </Row>
        <Row k="ML-KEM-768">K never crossed the wire</Row>
      </Rows>
      <p className="text-xs leading-relaxed text-text-2">
        Shor&apos;s algorithm doesn&apos;t apply to the lattice problem under ML-KEM. The best known attacks on ML-KEM-768
        are estimated at about 2<sup>182</sup> operations.{' '}
        <Link to="/attack" className="text-quantum-2 underline decoration-quantum-2/40 underline-offset-2 hover:text-text">
          Room 03
        </Link>{' '}
        shows a lattice attack stop working as the lattice grows.
      </p>
    </>
  );
}

function DhOnlyDecrypt({ keys, session, opened }: { keys: Keys; session: Session; opened: Opened | null }) {
  if (!opened) return <p className="hud-label text-text-3 motion-safe:animate-pulse">Decrypting&hellip;</p>;
  return (
    <>
      <Rows>
        <Row k="s = B^a mod p">
          {hex32(opened.s)} <Check ok={opened.s === keys.s}>Alice&apos;s s</Check>
        </Row>
        <Row k="Key = HKDF(s)">
          <Bytes b={opened.key} /> <Check ok={same(opened.key, session.dhOnly.key)}>Alice&apos;s key</Check>
        </Row>
        <Row k="AES-GCM">
          <Check ok={opened.text !== null}>{opened.text !== null ? 'tag verified, opened' : 'rejected'}</Check>
        </Row>
      </Rows>
      {opened.text !== null && (
        <blockquote aria-live="polite" className="border-l-2 border-break pl-3 font-display text-2xl leading-snug text-text">
          &ldquo;{opened.text}&rdquo;
        </blockquote>
      )}
    </>
  );
}

function HybridDecrypt({ opened, onGuess }: { opened: Opened | null; onGuess: () => void }) {
  if (!opened) return <p className="hud-label text-text-3 motion-safe:animate-pulse">Decrypting&hellip;</p>;
  return (
    <>
      <Rows>
        <Row k="s">
          {hex32(opened.s)} <span className="text-text-3">(from a)</span>
        </Row>
        <Row k="K">unknown</Row>
        <Row k="Guess for K">
          <Bytes b={opened.guess} />
        </Row>
        <Row k="AES-GCM">
          <Check ok={opened.guessText !== null}>{opened.guessText !== null ? 'opened' : 'authentication failed'}</Check>
        </Row>
      </Rows>
      <div className="flex items-center gap-3" aria-live="polite">
        <button
          type="button"
          onClick={onGuess}
          className="hud-label border border-line px-3 py-1.5 text-text-2 hover:border-break/60 hover:text-text"
        >
          Guess again
        </button>
        <span className="font-mono text-xs text-text-3">
          {fmt(opened.guesses)} {opened.guesses === 1 ? 'guess' : 'guesses'}, 0 opened
        </span>
      </div>
      <p className="text-xs leading-relaxed text-text-2">
        Each guess for K is right with probability 2<sup>&minus;256</sup>.
      </p>
    </>
  );
}

function Readout({ step, wire, read }: { step: number; wire: { dh: number; hybrid: number } | null; read: boolean }) {
  return (
    <div className="flex flex-col gap-4 text-sm">
      <Section title="Toy Diffie-Hellman, 32-bit">
        <Line k="p">
          {fmt(TOY_P)} = 2<sup>32</sup> &minus; 209
        </Line>
        <Line k="g">{TOY_G}</Line>
      </Section>
      <Section title="ML-KEM-768, full size">
        <Line k="ek">1,184 B</Line>
        <Line k="ct">1,088 B</Line>
        <Line k="K">32 B</Line>
      </Section>
      <Section title="On the wire">
        <Line k="Lane 1">{wire ? `${fmt(wire.dh)} B` : '-'}</Line>
        <Line k="Lane 2">{wire ? `${fmt(wire.hybrid)} B` : '-'}</Line>
      </Section>
      <Section title="Attacker can read">
        <Line k="Lane 1">
          <span className={step >= 3 ? 'text-break' : 'text-text-2'}>{read ? 'Yes' : step >= 3 ? 'Key broken' : 'Not yet'}</span>
        </Line>
        <Line k="Lane 2">
          <span className={step >= 3 ? 'text-pass' : 'text-text-2'}>No</span>
        </Line>
      </Section>
      <p className="text-xs leading-relaxed text-text-2">
        Your connection to this page: <KexValue />. Chrome on desktop already uses a hybrid like lane 2, with ML-KEM-768 since Chrome 131.{' '}
        <a href={GOOGLE_KYBER} target="_blank" rel="noreferrer" className="text-quantum-2 underline decoration-quantum-2/40 underline-offset-2 hover:text-text">
          Google, Sep 2024
        </a>
      </p>
      <p className="border-t border-line pt-3 text-xs leading-relaxed text-text-3">
        Diffie-Hellman here is toy-size (32 bits) so your browser can play the quantum computer. ML-KEM-768 and
        AES-256-GCM run at full size.
      </p>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5">
      <h3 className="hud-label text-text-3">{title}</h3>
      <dl className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-x-3 gap-y-1 font-mono text-xs">{children}</dl>
    </section>
  );
}

function Line({ k, children }: { k: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-text-3">{k}</dt>
      <dd className="text-text">{children}</dd>
    </>
  );
}