import { Suspense, lazy, useEffect } from 'react';
import { Link } from 'react-router';
import { ArrowDown, ArrowRight } from 'lucide-react';
import { Mosca, Timeline } from '../components/Clock';
import HeroGlow from '../components/HeroGlow';
import LatticeField from '../components/LatticeField';
import { WALKTHROUGH_ON, WalkthroughButton } from '../components/Walkthrough';
import { CHAPTERS } from '../learn/chapters';
import { Constellation } from '../learn/Constellation';
import { Term } from '../learn/Term';
import { ROOMS } from '../rooms';

// Room 00's demo carries ML-KEM-768 and the toy attack, so it loads after the hero.
const ThreatRoom = lazy(() => import('./ThreatRoom'));
const ThreatLearn = lazy(() => import('../learn/sections/ThreatLearn'));

const fade = 'radial-gradient(70% 60% at 50% 0%, black, transparent)';

export default function Landing() {
  // Room 00 snaps into place when a scroll stops near it, so its step rail is never left half off screen.
  useEffect(() => {
    const root = document.documentElement;
    const before = root.style.scrollSnapType;
    root.style.scrollSnapType = 'y proximity';
    return () => {
      root.style.scrollSnapType = before;
    };
  }, []);

  return (
    <main className="relative flex-1">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[80vh] hud-grid"
        style={{ maskImage: fade, WebkitMaskImage: fade }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[70vh]"
        style={{ background: 'radial-gradient(60% 60% at 50% 0%, rgb(139 124 255 / 0.18), transparent 70%)' }}
      />
      <div className="relative flex min-h-[calc(100dvh_-_var(--chrome-h))] items-center">
        <HeroGlow />
        <LatticeField />
        <section className="relative mx-auto w-full max-w-[100rem] px-6 py-10 sm:px-10 lg:px-16 xl:px-20">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3 motion-safe:animate-[rise-in_0.8s_cubic-bezier(0.2,0.8,0.2,1)_both]">
            <p className="hud-label text-quantum-2">Track 4 &middot; Post-quantum cryptography</p>
            {WALKTHROUGH_ON && <WalkthroughButton />}
          </div>
          <h1 className="mt-5 font-display text-7xl leading-[0.95] tracking-tight motion-safe:animate-[rise-in_0.9s_cubic-bezier(0.2,0.8,0.2,1)_0.1s_both] sm:text-8xl">
            Q-Day <em className="shimmer-text pr-3">Lab</em>
          </h1>
          <p className="mt-4 font-display text-xl italic leading-snug text-text-2 motion-safe:animate-[rise-in_0.9s_cubic-bezier(0.2,0.8,0.2,1)_0.25s_both] sm:text-2xl">
            Shor&apos;s period finding vs. lattices that resist it.
          </p>
          <p data-qubits-quiet className="mt-6 max-w-xl text-lg leading-relaxed text-text-2">
            A large enough <Term id="quantum-computer">quantum computer</Term> could break the <Term id="rsa">RSA</Term> and{' '}
            <Term id="ecc">elliptic-curve</Term> keys that protect today&apos;s internet. Here you can watch{' '}
            <Term id="shor">Shor&apos;s algorithm</Term> factor small numbers in a simulator, attack small{' '}
            <Term id="lattice">lattices</Term>, and run <Term id="ml-kem-768">ML-KEM-768</Term> in your browser, checked
            against <Term id="acvp">NIST&apos;s test vectors</Term>.
          </p>
          <p className="mt-6 font-mono text-sm text-text-3">
            ML-KEM-768 &middot; ek 1,184 B &middot; ct 1,088 B &middot; shared secret 32 B
          </p>
          <a
            href="#threat"
            className="glow-ring hud-label relative mt-8 inline-flex items-center gap-2.5 rounded-full bg-quantum/15 px-5 py-3 text-text shadow-[0_16px_40px_-18px_rgb(139_124_255/0.9)] transition-[transform,background-color] duration-300 hover:-translate-y-0.5 hover:bg-quantum/25 motion-reduce:transition-none"
          >
            Room 00 &middot; Harvest now, decrypt later
            <ArrowDown className="size-3.5" aria-hidden="true" />
          </a>
          <Link
            to="/?tour=1"
            className="hud-label ml-3 mt-8 inline-flex items-center gap-2.5 rounded-full border border-quantum-2/50 bg-quantum-2/10 px-5 py-3 text-quantum-2 transition-[transform,background-color] duration-300 hover:-translate-y-0.5 hover:bg-quantum-2/20 motion-reduce:transition-none"
          >
            Take the 2-minute tour
          </Link>
          <p data-qubits-quiet className="mt-6 max-w-md text-xs leading-relaxed text-text-3">
            Each floating dot is a toy qubit. Bring the cursor near one to measure it: it lands on 0 or 1 with the odds its
            arrow sets, and linked pairs always agree. Underlined words open a short explanation, as simple or as precise as
            you choose at the top.
          </p>
        </section>
      </div>
      <section
        id="threat"
        aria-label="Room 00, The Threat"
        className="relative flex snap-start scroll-mt-[var(--chrome-h)] flex-col lg:min-h-[calc(100dvh_-_var(--chrome-h))]"
      >
        <Suspense
          fallback={<p className="hud-label m-auto py-20 text-text-3 motion-safe:animate-pulse">Loading the threat&hellip;</p>}
        >
          <ThreatRoom room={ROOMS[0]!} />
        </Suspense>
      </section>
      <Suspense fallback={null}>
        <ThreatLearn />
      </Suspense>
      <div className="relative mx-auto grid max-w-6xl gap-12 px-6 py-24 xl:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
        <Timeline />
        <Mosca />
      </div>
      <div data-qubits-quiet className="relative mx-auto max-w-6xl px-6 pb-16">
        <Constellation />
      </div>
      <section data-qubits-quiet className="relative mx-auto max-w-6xl px-6 pb-24">
        <p className="hud-label border-b border-line pb-3 text-text-3">The chapters</p>
        <ol>
          {CHAPTERS.slice(1).map((chapter) => (
            <li key={chapter.id} className="border-b border-line">
              <Link
                to={chapter.path}
                className="group grid grid-cols-[3rem_1fr_auto] items-baseline gap-4 py-5 sm:grid-cols-[4rem_15rem_1fr_auto]"
              >
                <span className={`font-mono text-sm ${chapter.accent}`}>{chapter.code}</span>
                <span className="font-display text-3xl tracking-tight">{chapter.name}</span>
                <span className="hidden text-sm leading-relaxed text-text-2 transition-colors group-hover:text-text sm:block">
                  {chapter.tagline}
                </span>
                <ArrowRight
                  className="size-4 self-center text-text-3 transition-transform group-hover:translate-x-1 group-hover:text-text"
                  aria-hidden="true"
                />
              </Link>
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}