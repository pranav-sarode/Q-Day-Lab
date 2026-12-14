import { type ReactNode, useState } from 'react';
import { Corners } from './Instrument';

type Source = { label: string; href: string };
type Moment = { when: string; title: string; text: ReactNode; sources?: Source[]; ahead?: boolean };

const link = 'text-quantum-2 underline decoration-quantum-2/40 underline-offset-2 hover:text-text';

const MOMENTS: Moment[] = [
  {
    when: '1994',
    title: "Shor's algorithm",
    text: 'Quantum algorithms that factor and take discrete logarithms in polynomial time: the problems under RSA, Diffie-Hellman and elliptic-curve keys.',
    sources: [{ label: 'arXiv quant-ph/9508027', href: 'https://arxiv.org/abs/quant-ph/9508027' }],
  },
  {
    when: '2015',
    title: "Mosca's inequality",
    text: 'If data must stay secret for x years, moving to new cryptography takes y years and a quantum computer arrives in z years, then x + y > z is a problem.',
    sources: [{ label: 'IACR ePrint 2015/1075', href: 'https://eprint.iacr.org/2015/1075' }],
  },
  {
    when: 'May 2019',
    title: '20 million qubits',
    text: <>Gidney and Eker&aring; estimate that RSA-2048 could be factored in 8 hours by a quantum computer with 20 million noisy qubits.</>,
    sources: [{ label: 'arXiv 1905.09749', href: 'https://arxiv.org/abs/1905.09749' }],
  },
  {
    when: 'Aug 2024',
    title: 'FIPS 203, 204 and 205',
    text: 'NIST publishes its first post-quantum standards: ML-KEM (FIPS 203), the key encapsulation mechanism in Rooms 00, 04 and 05, and two signature schemes, ML-DSA (FIPS 204), which signs the messenger in Room 04, and SLH-DSA (FIPS 205).',
    sources: [
      { label: 'FIPS 203', href: 'https://nvlpubs.nist.gov/nistpubs/fips/nist.fips.203.pdf' },
      { label: 'NIST', href: 'https://csrc.nist.gov/news/2024/postquantum-cryptography-fips-approved' },
    ],
  },
  {
    when: 'Sep 2024',
    title: 'Chrome goes hybrid',
    text: 'Hybrid Kyber key exchange is on for every Chrome desktop user, and Chrome 131 moves it to ML-KEM-768 with X25519.',
    sources: [{ label: 'Google Security Blog', href: 'https://security.googleblog.com/2024/09/a-new-path-for-kyber-on-web.html' }],
  },
  {
    when: 'Mar 2025',
    title: 'A backup for ML-KEM',
    text: 'NIST selects HQC, a key encapsulation mechanism built on error-correcting codes instead of lattices, as a second line of defence in case ML-KEM is ever broken. ML-KEM stays the recommended choice.',
    sources: [{ label: 'NIST', href: 'https://www.nist.gov/news-events/news/2025/03/nist-selects-hqc-fifth-algorithm-post-quantum-encryption' }],
  },
  {
    when: 'May 2025',
    title: 'Under a million qubits',
    text: 'Gidney estimates RSA-2048 in less than a week with less than a million noisy qubits. Google notes that machines with relevant error rates have on the order of 100 to 1,000 qubits.',
    sources: [
      { label: 'arXiv 2505.15917', href: 'https://arxiv.org/abs/2505.15917' },
      { label: 'Google', href: 'https://security.googleblog.com/2025/05/tracking-cost-of-quantum-factori.html' },
    ],
  },
  {
    when: 'Oct 2026',
    title: 'NIST IR 8547',
    text: "NIST's final transition plan: quantum-vulnerable public-key algorithms are deprecated after 2030 and disallowed after 2035.",
    sources: [{ label: 'NIST IR 8547', href: 'https://csrc.nist.gov/pubs/ir/8547/final' }],
  },
  {
    when: '2030',
    title: 'Deprecated',
    text: 'RSA, Diffie-Hellman and elliptic-curve keys may still be used under NIST guidelines, but only by accepting the risk.',
    ahead: true,
  },
  {
    when: '2035',
    title: 'Disallowed',
    text: 'Quantum-vulnerable public-key algorithms are no longer allowed under NIST standards and guidelines.',
    ahead: true,
  },
  { when: '?', title: 'Q-Day', text: "Nobody knows the year. In Mosca's terms, that is z.", ahead: true },
];

export function Timeline() {
  return (
    <section id="clock" data-qubits-quiet className="scroll-mt-[var(--chrome-h)]">
      <p className="hud-label text-quantum">Room 00 &middot; Timeline</p>
      <h2 className="mt-3 font-display text-4xl tracking-tight">The clock is already running</h2>
      <ol className="mt-8 border-l border-line">
        {MOMENTS.map((m) => (
          <li key={m.when + m.title} className="relative grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-4 pb-6 pl-5">
            <span
              aria-hidden="true"
              className={`absolute -left-[5px] top-1.5 size-2.5 rotate-45 border ${
                m.ahead ? 'border-text-3 bg-ink' : 'border-quantum bg-quantum/40'
              }`}
            />
            <span className={`pt-0.5 font-mono text-xs ${m.ahead ? 'text-text-3' : 'text-text-2'}`}>{m.when}</span>
            <div className="min-w-0">
              <h3 className={`font-display text-2xl leading-tight ${m.ahead ? 'text-text-2' : 'text-text'}`}>{m.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-text-2">{m.text}</p>
              {m.sources && (
                <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px]">
                  {m.sources.map((s) => (
                    <a key={s.href} href={s.href} target="_blank" rel="noreferrer" className={link}>
                      {s.label}
                    </a>
                  ))}
                </p>
              )}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

const years = (n: number) => `${n} ${n === 1 ? 'year' : 'years'}`;

export function Mosca() {
  const now = new Date().getFullYear();
  const [x, setX] = useState(10);
  const [y, setY] = useState(5);
  const [z, setZ] = useState(10);
  const margin = z - (x + y);
  const span = Math.max(15, Math.ceil((Math.max(x + y, z) + 3) / 5) * 5);
  const at = (t: number) => (100 * Math.min(Math.max(t, 0), span)) / span;
  const ticks = Array.from({ length: span + 1 }, (_, i) => now + i).filter((year) => year % 5 === 0);
  const nist = [2030, 2035].filter((year) => year > now && year < now + span);

  return (
    <section id="mosca" className="relative scroll-mt-[calc(var(--chrome-h)_+_1rem)] self-start border border-line bg-surface/80 p-6 xl:sticky xl:top-[calc(var(--chrome-h)_+_1rem)]">
      <Corners />
      <p className="hud-label text-quantum">Room 00 &middot; Your exposure</p>
      <h2 className="mt-2 font-display text-4xl tracking-tight">Mosca&apos;s inequality</h2>
      <p className="mt-2 text-sm leading-relaxed text-text-2">
        The clock starts when the data is sent, not on Q-Day.
      </p>

      <div className="mt-5 flex flex-col gap-4">
        <Slider id="mosca-x" symbol="x" label="How long must the data stay secret?" value={x} min={0} max={50} onChange={setX} />
        <Slider id="mosca-y" symbol="y" label="How long will your migration take?" value={y} min={0} max={20} onChange={setY} />
        <Slider
          id="mosca-z"
          symbol="z"
          label="When could a quantum computer read it?"
          hint="Your guess. Nobody knows."
          value={z}
          min={1}
          max={40}
          onChange={setZ}
        />
      </div>

      <div className="mt-5 grid grid-cols-[7.5rem_minmax(0,1fr)] gap-x-3">
        <div className="flex flex-col gap-2 pt-6 text-xs text-text-3">
          <span className="h-4 leading-4">Migration</span>
          <span className="h-4 leading-4">Sent today</span>
          <span className="h-4 leading-4">Sent as it ends</span>
        </div>
        <div className="relative pb-7 pt-6">
          {nist.map((year) => (
            <div
              key={year}
              aria-hidden="true"
              className="absolute bottom-5 top-5 border-l border-dotted border-text-3/70"
              style={{ left: `${at(year - now)}%` }}
            />
          ))}
          <div className="flex flex-col gap-2">
            <Track>
              <Bar from={0} to={y} at={at} className="border-quantum/70 bg-quantum/35" />
            </Track>
            <Track>
              <Bar from={0} to={x} at={at} className="border-lattice/60 bg-lattice/25" />
              {x > z && <Bar from={z} to={x} at={at} className="border-break bg-break/45" />}
            </Track>
            <Track>
              <Bar from={y} to={y + x} at={at} className="border-lattice/60 bg-lattice/25" />
              {y + x > z && <Bar from={Math.max(z, y)} to={y + x} at={at} className="border-break bg-break/45" />}
            </Track>
          </div>
          <div aria-hidden="true" className="absolute bottom-5 top-0 border-l-2 border-dashed border-break" style={{ left: `${at(z)}%` }}>
            <span className={`hud-label absolute top-0 whitespace-nowrap text-break ${at(z) > 70 ? 'right-1.5' : 'left-1.5'}`}>
              Q-Day {now + z}
            </span>
          </div>
          <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-5 border-t border-line">
            <span className="absolute left-0 top-1 font-mono text-[11px] text-text-3">{now}</span>
            {ticks
              .filter((year) => at(year - now) > 12 && at(year - now) < 94)
              .map((year) => (
                <span
                  key={year}
                  className={`absolute top-1 -translate-x-1/2 font-mono text-[11px] ${at(year - now) < 22 ? 'hidden sm:block' : ''} ${
                    nist.includes(year) ? 'text-text-2' : 'text-text-3'
                  }`}
                  style={{ left: `${at(year - now)}%` }}
                >
                  {year}
                </span>
              ))}
          </div>
        </div>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-text-3">
        Red: still secret but readable. Dotted: NIST&apos;s 2030 and 2035.
      </p>

      <div aria-live="polite" className="mt-4 border-t border-line pt-4 text-sm leading-relaxed text-text-2">
        {margin < 0 ? (
          <p>
            <span className="font-mono text-break">
              x + y = {x + y} &gt; z = {z}.
            </span>{' '}
            Data sent the old way until {now + y} must stay secret until {now + y + x}, but could be read from {now + z}:{' '}
            <span className="text-text">{years(-margin)} exposed.</span>
            {x > z && <> Even data sent today is exposed: it must stay secret until {now + x}.</>}
          </p>
        ) : margin === 0 ? (
          <p>
            <span className="font-mono text-lattice">x + y = z = {z}.</span> No margin at all: the last data sent the old way
            stops mattering the year a quantum computer could read it.
          </p>
        ) : (
          <p>
            <span className="font-mono text-pass">
              x + y = {x + y} &lt; z = {z}.
            </span>{' '}
            Everything sent the old way stops mattering by {now + y + x}, {years(margin)} before Q-Day, if your z is right.
          </p>
        )}
      </div>
      <p className="mt-3 font-mono text-[11px] text-text-3">
        Mosca,{' '}
        <a href="https://eprint.iacr.org/2015/1075" target="_blank" rel="noreferrer" className={link}>
          IACR ePrint 2015/1075
        </a>
        . Your inputs, not predictions.
      </p>
    </section>
  );
}

function Slider({
  id,
  symbol,
  label,
  hint,
  value,
  min,
  max,
  onChange,
}: {
  id: string;
  symbol: string;
  label: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="grid grid-cols-[1.25rem_minmax(0,1fr)_5rem] items-baseline gap-x-3 gap-y-1.5">
      <span aria-hidden="true" className="font-display text-2xl italic leading-none text-text-2">
        {symbol}
      </span>
      <label htmlFor={id} className="min-w-0 text-sm text-text">
        {label}
      </label>
      <output htmlFor={id} className="text-right font-mono text-sm text-text">
        {years(value)}
      </output>
      {hint && <p className="col-span-2 col-start-2 -mt-1 text-xs text-text-3">{hint}</p>}
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="col-span-3 accent-quantum"
      />
    </div>
  );
}

function Track({ children }: { children: ReactNode }) {
  return <div className="relative h-4 bg-ink/60">{children}</div>;
}

function Bar({ from, to, at, className }: { from: number; to: number; at: (t: number) => number; className: string }) {
  if (to <= from) return null;
  return <div className={`absolute inset-y-0 border ${className}`} style={{ left: `${at(from)}%`, width: `${at(to) - at(from)}%` }} />;
}