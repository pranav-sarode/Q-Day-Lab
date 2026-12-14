import { type CSSProperties, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { Atom, BookOpen, Box, Check, NotebookPen, Star, Waves } from 'lucide-react';
import { ChapterPager } from '../learn/ChapterPager';
import { ChapterLearn } from '../learn/sections/registry';
import { CHAPTERS, chapterAt, roomHref } from '../learn/chapters';
import { LevelMenu } from '../learn/level';
import { MobileMenu } from '../learn/MobileMenu';
import { markVisited, useProgress } from '../learn/progress';
import { roomsDone, starsOf, statusOf } from '../learn/game';
import { Shortcuts } from '../learn/Shortcuts';
import { Tour } from '../learn/Tour';
import { AskQ } from '../learn/ask/AskQ';
import { useHashScroll } from '../learn/useHashScroll';
import { useSpotlight } from '../learn/useSpotlight';
import QubitField from './QubitField';
import { SiteFooter } from './SiteFooter';
import { TlsBadge } from './TlsBadge';
import { BadgeToasts } from './BadgeToasts';
import { XpChip } from './XpChip';
import { WALKTHROUGH_ON, Walkthrough } from './Walkthrough';

/** The click that started a navigation, for the portal transition. Set by Shell's click listener. */
let portal: { x: number; y: number; t: number } | null = null;

/**
 * Each page enters through a portal: a circle opens from where the reader clicked and reveals it, with a purple ring
 * rushing outwards. Without a recent click (the back button, a link Q follows) or with reduced motion, the page just
 * fades in as before.
 */
function PageFrame({ children }: { children: ReactNode }) {
  const [fx] = useState(() => {
    const p = portal;
    portal = null;
    if (!p || performance.now() - p.t > 1200 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
    const r = Math.hypot(Math.max(p.x, window.innerWidth - p.x), Math.max(p.y, window.innerHeight - p.y)) + 40;
    return { ...p, r };
  });
  if (!fx) return <div className="flex flex-1 flex-col motion-safe:animate-[page-in_0.45s_ease-out_both]">{children}</div>;
  const vars = { '--px': `${fx.x}px`, '--py': `calc(${fx.y}px - var(--chrome-h))`, '--pr': `${fx.r}px` } as CSSProperties;
  return (
    <>
      <div className="flex flex-1 flex-col motion-safe:animate-[portal-in_0.6s_cubic-bezier(0.3,0.7,0.2,1)_backwards]" style={vars}>
        {children}
      </div>
      <span
        aria-hidden="true"
        className="pointer-events-none fixed z-[80] size-10 rounded-full border-2 border-quantum shadow-[0_0_30px_rgb(139_124_255/0.9)] motion-safe:animate-[portal-ring_0.65s_ease-out_forwards] motion-reduce:hidden"
        style={{ left: fx.x - 20, top: fx.y - 20 }}
      />
    </>
  );
}

export default function Shell() {
  const { pathname } = useLocation();
  const current = chapterAt(pathname);
  const progress = useProgress();
  const done = roomsDone(progress);
  const navRef = useRef<HTMLElement>(null);
  const label = current
    ? current.kind === 'interlude'
      ? `Interlude \u00b7 ${current.name}`
      : `Room ${current.code} \u00b7 ${current.name}`
    : pathname === '/versus'
      ? 'Shor vs noise'
      : pathname === '/spatial'
      ? 'Spatial lab'
      : pathname === '/playground'
      ? 'Qubit playground'
      : pathname === '/notebook'
      ? 'Lab notebook'
      : pathname === '/glossary'
      ? 'Glossary'
      : 'Off the map';

  useHashScroll();

  useEffect(() => {
    if (current) markVisited(current.id);
    document.title = current || ['/glossary', '/notebook', '/playground', '/spatial', '/versus'].includes(pathname) ? `${label} | Q-Day Lab` : 'Q-Day Lab';
  }, [current, label, pathname]);

  // On narrow screens the chapter bar scrolls sideways: keep the current chapter in view.
  useEffect(() => {
    navRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [pathname]);

  // A lit bar slides under the current chapter, in its colour.
  const [bar, setBar] = useState<{ left: number; width: number; tone: string } | null>(null);
  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const place = () => {
      const on = nav.querySelector<HTMLElement>('[aria-current="page"]');
      if (!on) return setBar(null);
      const tone = current ? current.accent : 'text-quantum-2';
      setBar({ left: on.offsetLeft, width: on.offsetWidth, tone });
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(nav);
    return () => ro.disconnect();
  }, [pathname, current]);

  useSpotlight();

  // Remember where an internal link was clicked, so the next page can open from that point.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest?.('a[href^="/"]');
      if (!link) return;
      let { clientX: x, clientY: y } = event;
      if (x === 0 && y === 0) {
        const box = link.getBoundingClientRect();
        x = box.left + box.width / 2;
        y = box.top + box.height / 2;
      }
      portal = { x, y, t: performance.now() };
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[90] focus:border focus:border-quantum-2 focus:bg-surface focus:px-3 focus:py-2 focus:text-sm focus:text-text"
      >
        Skip to content
      </a>
      <QubitField hidden={current && !progress.qubits.some((q) => q.id === current.id) ? current.id : null} />
      <header className="sticky top-0 z-50 h-[var(--chrome-h)] border-b border-line bg-ink/80 backdrop-blur-xl">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-quantum/60 to-transparent"
        />
        <div className="flex h-12 items-center gap-3 px-4 sm:px-5">
          <Link to="/" className="group flex shrink-0 items-center gap-2.5 rounded-full pr-1" aria-label="Q-Day Lab, home">
            <Logo />
            <span className="font-display text-[1.45rem] leading-none tracking-tight text-text transition-colors group-hover:text-white">
              Q-Day <em className="shimmer-text pr-0.5">Lab</em>
            </span>
          </Link>
          <span aria-hidden="true" className="hidden h-5 w-px shrink-0 bg-line sm:block" />
          <div className="hidden min-w-0 items-center gap-2.5 sm:flex">
            {current ? (
              <>
                <span className={`shrink-0 rounded-full border border-line bg-surface/70 px-2 py-0.5 font-mono text-[10px] tracking-[0.12em] ${current.accent}`}>
                  {current.kind === 'interlude' ? 'INTERLUDE' : `ROOM ${current.code}`}
                </span>
                <span className="truncate font-display text-lg leading-none text-text-2">{current.name}</span>
                <span className="hidden min-w-0 items-center gap-1.5 truncate font-mono text-[11px] text-text-3 2xl:flex">
                  <span className={`size-1.5 shrink-0 rounded-full motion-safe:animate-pulse ${current.dot}`} />
                  {current.status}
                </span>
              </>
            ) : (
              <span className="truncate font-display text-lg leading-none text-text-2">{label}</span>
            )}
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <NavLink
              to="/versus"
              className="group hud-label hidden h-10 items-center gap-2 rounded-full border border-quantum-2/40 bg-quantum-2/10 px-4 text-quantum-2 transition-colors hover:bg-quantum-2/20 aria-[current=page]:border-quantum-2 aria-[current=page]:bg-quantum-2/20 lg:inline-flex"
            >
              <Waves className="size-3.5 transition-transform duration-700 group-hover:-translate-y-0.5 motion-reduce:transition-none" aria-hidden="true" />
              Shor vs noise
            </NavLink>
            <div className="hidden h-10 items-center gap-1 rounded-full border border-line bg-surface/55 px-1 shadow-[inset_0_1px_0_rgb(255_255_255/0.04),0_10px_30px_-18px_rgb(139_124_255/0.6)] md:flex">
              <XpChip />
              <span aria-hidden="true" className="mx-1 hidden h-5 w-px bg-line xl:block" />
              <div data-tour="level">
                <LevelMenu />
              </div>
              <span aria-hidden="true" className="mx-1 h-5 w-px bg-line" />
              <IconLink to="/glossary" label="Glossary" icon={<BookOpen className="size-3.5" aria-hidden="true" />} />
              <IconLink to="/notebook" label="Notebook" spoken="Lab notebook" icon={<NotebookPen className="size-3.5" aria-hidden="true" />} />
              <span aria-hidden="true" className="mx-1 h-5 w-px bg-line" />
              <TlsBadge />
            </div>
            <MobileMenu />
          </div>
        </div>
        <nav ref={navRef} aria-label="Chapters" className="relative flex h-9 items-center gap-6 overflow-x-auto border-t border-line/60 px-5 lg:justify-between">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-0 top-0 h-px bg-gradient-to-r from-quantum via-quantum-2 to-pass shadow-[0_0_10px_rgb(94_231_242/0.9)] transition-[width] duration-700 motion-reduce:transition-none"
            style={{ width: `${(done / CHAPTERS.length) * 100}%` }}
          />
          <span className="sr-only">
            {done} of {CHAPTERS.length} rooms done.
          </span>
          <NavLink
            to="/playground"
            className="group hud-label relative flex h-full shrink-0 items-center gap-1.5 whitespace-nowrap text-text-3 transition-colors hover:text-text-2 aria-[current=page]:text-text"
          >
            <Atom className="size-3.5 text-quantum-2 transition-transform duration-700 group-hover:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
            Playground
          </NavLink>
          <NavLink
            to="/spatial"
            className="group hud-label relative flex h-full shrink-0 items-center gap-1.5 whitespace-nowrap text-text-3 transition-colors hover:text-text-2 aria-[current=page]:text-text"
          >
            <Box className="size-3.5 text-lattice transition-transform duration-700 group-hover:rotate-[20deg] motion-reduce:transition-none" aria-hidden="true" />
            3D &middot; AR &middot; VR
          </NavLink>
          <span aria-hidden="true" className="h-4 w-px shrink-0 bg-line" />
          {CHAPTERS.map((chapter) => {
            const status = statusOf(progress, chapter.id);
            const stars = starsOf(progress, chapter.id);
            return (
              <NavLink
                key={chapter.id}
                to={roomHref(chapter)}
                end
                className="group hud-label relative flex h-full shrink-0 items-center gap-1 whitespace-nowrap text-text-3 transition-colors hover:text-text-2 aria-[current=page]:text-text"
              >
                <span className={`transition-[text-shadow] group-hover:[text-shadow:0_0_10px_currentColor] group-aria-[current=page]:[text-shadow:0_0_12px_currentColor] ${chapter.accent}`}>
                  {chapter.code}
                </span>
                <span className="ml-1.5">{chapter.name}</span>
                {status === 'done' ? (
                  <>
                    <Check aria-hidden="true" className={`ml-1 size-3 ${chapter.accent}`} />
                    {stars > 0 && (
                      <span aria-hidden="true" className="hidden items-center 2xl:flex">
                        {Array.from({ length: stars }, (_, i) => (
                          <Star key={i} className="size-2 fill-lattice text-lattice" />
                        ))}
                      </span>
                    )}
                    <span className="sr-only">, done, {stars} of 3 stars</span>
                  </>
                ) : status === 'open' ? (
                  <>
                    <span aria-hidden="true" className={`ml-1.5 size-1.5 rounded-full border ${chapter.accent} border-current`} />
                    <span className="sr-only">, in progress</span>
                  </>
                ) : (
                  <span aria-hidden="true" className="ml-1.5 size-1.5 rounded-full border border-text-3/40" />
                )}
              </NavLink>
            );
          })}
          {bar && (
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute bottom-0 h-0.5 rounded-full transition-[left,width] duration-500 ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transition-none ${bar.tone}`}
              style={{ left: bar.left, width: bar.width, background: 'currentColor', boxShadow: '0 0 12px currentColor, 0 0 3px currentColor' }}
            />
          )}
        </nav>
      </header>
      <span id="content" tabIndex={-1} className="block h-0 scroll-mt-[var(--chrome-h)] outline-none" />
      <PageFrame key={pathname}>
        <Outlet />
      </PageFrame>
      {current && current.id !== 'threat' && <ChapterLearn key={current.id} id={current.id} />}
      {current && <ChapterPager chapter={current} />}
      <SiteFooter />
      <Shortcuts />
      <Tour />
      <AskQ />
      {WALKTHROUGH_ON && <Walkthrough />}
      <BadgeToasts />
    </div>
  );
}

/** A header link that is an icon on narrower screens and an icon with its name on wide ones. */
function IconLink({ to, label, spoken, icon }: { to: string; label: string; spoken?: string; icon: ReactNode }) {
  return (
    <NavLink
      to={to}
      title={spoken ?? label}
      className="flex h-8 items-center gap-1.5 rounded-full px-3 font-mono text-[11px] uppercase leading-none tracking-[0.12em] text-text-3 transition-colors hover:bg-elevated/80 hover:text-text aria-[current=page]:bg-elevated aria-[current=page]:text-text"
    >
      {icon}
      <span className="hidden 2xl:inline">{label}</span>
      <span className="sr-only 2xl:hidden">{spoken ?? label}</span>
    </NavLink>
  );
}

/** The mark: a Q drawn as a qubit, with one electron on a tilted orbit. Still when motion is reduced. */
function Logo() {
  const [still] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  // A tilted ellipse (semi-axes 19.5 and 7.5, turned -25 degrees) drawn from one end of its long axis round to the
  // other and back: as wide as the 40 x 40 box allows, and the svg lets the glow spill over its edge.
  const orbit = 'M 2.33 28.24 A 19.5 7.5 -25 1 1 37.67 11.76 A 19.5 7.5 -25 1 1 2.33 28.24';
  return (
    <span className="relative grid size-[2.4rem] shrink-0 place-items-center">
      <span aria-hidden="true" className="absolute inset-0 rounded-full bg-quantum/30 blur-md motion-safe:animate-[breathe_4.5s_ease-in-out_infinite]" />
      <svg viewBox="0 0 40 40" overflow="visible" className="relative size-[2.4rem] overflow-visible transition-transform duration-500 group-hover:rotate-[20deg] motion-reduce:transition-none" aria-hidden="true">
        <defs>
          <linearGradient id="qdl-mark" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#8B7CFF" />
            <stop offset="1" stopColor="#5EE7F2" />
          </linearGradient>
        </defs>
        <path d={orbit} fill="none" stroke="#5EE7F2" strokeOpacity="0.45" strokeWidth="1.1" />
        <circle cx="20" cy="20" r="12.5" fill="none" stroke="url(#qdl-mark)" strokeWidth="3.3" />
        <path d="M 27.6 27.6 L 33.2 33.2" stroke="#5EE7F2" strokeWidth="3.3" strokeLinecap="round" />
        <circle cx="20" cy="20" r="3.6" fill="#EDEFF7" />
        <circle r="2.1" fill="#5EE7F2" cx={still ? 37.67 : 0} cy={still ? 11.76 : 0}>
          {!still && <animateMotion dur="5s" repeatCount="indefinite" path={orbit} />}
        </circle>
      </svg>
    </span>
  );
}