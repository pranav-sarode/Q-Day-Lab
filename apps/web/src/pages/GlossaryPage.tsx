import { type MouseEvent, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { Search } from 'lucide-react';
import { Corners } from '../components/Instrument';
import { CATEGORIES, type Category, TERMS, type Term, type TermId } from '../learn/glossary';
import { LevelSwitch } from '../learn/level';
import { TermBody, TermLinks } from '../learn/Term';

const topicId = (category: Category) => `topic-${category.toLowerCase().replace(/[^a-z]+/g, '-')}`;
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
}

function matches(term: Term, query: string) {
  if (!query) return true;
  return [term.name, term.long ?? '', term.kid, term.precise, term.expert ?? ''].some((s) => s.toLowerCase().includes(query));
}

function Entry({ term, lit, onJump }: { term: Term; lit: boolean; onJump: (id: TermId) => void }) {
  return (
    <article
      id={`term-${term.id}`}
      aria-labelledby={`term-${term.id}-name`}
      className={`relative scroll-mt-[calc(var(--chrome-h)_+_1.5rem)] border bg-surface/70 p-5 transition-colors duration-700 ${
        lit ? 'border-quantum-2/80 bg-elevated' : 'border-line'
      }`}
    >
      <Corners />
      <h3 id={`term-${term.id}-name`} className="font-display text-3xl leading-tight tracking-tight">
        {term.name}
      </h3>
      {term.long && <p className="font-mono text-[11px] text-text-3">{term.long}</p>}
      <div className="mt-4">
        <TermBody key={term.id} term={term} />
      </div>
      <div className="mt-4 border-t border-line pt-3" onClickCapture={(e: MouseEvent) => {
        const href = (e.target as HTMLElement).closest('a')?.getAttribute('href') ?? '';
        if (href.startsWith('#term-')) {
          e.preventDefault();
          onJump(href.slice('#term-'.length) as TermId);
        }
      }}>
        <TermLinks term={term} relatedHref={(id) => `#term-${id}`} />
      </div>
    </article>
  );
}

/** Every term in the lab: searchable, grouped by topic, at the reader's level. /glossary#term-aes jumps to one. */
export default function GlossaryPage() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<Category | 'All'>('All');
  const [lit, setLit] = useState<TermId | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const location = useLocation();
  const q = query.trim().toLowerCase();

  const groups = useMemo(
    () =>
      CATEGORIES.filter((c) => category === 'All' || c === category)
        .map((c) => ({ category: c, terms: TERMS.filter((t) => t.category === c && matches(t, q)) }))
        .filter((g) => g.terms.length > 0),
    [category, q],
  );
  const count = groups.reduce((n, g) => n + g.terms.length, 0);

  function jump(id: TermId, smooth: boolean) {
    setQuery('');
    setCategory('All');
    window.history.replaceState(window.history.state, '', `#term-${id}`);
    requestAnimationFrame(() => {
      document.getElementById(`term-${id}`)?.scrollIntoView({ block: 'start', behavior: smooth && !reduceMotion() ? 'smooth' : 'auto' });
      setLit(id);
    });
  }

  // Arriving at /glossary#term-x: jump there once the page has rendered.
  useEffect(() => {
    const hash = decodeURIComponent(location.hash.slice(1));
    if (!hash.startsWith('term-')) return;
    const id = hash.slice('term-'.length);
    if (!TERMS.some((t) => t.id === id)) return;
    jump(id as TermId, false);
  }, [location.hash]);

  useEffect(() => {
    if (!lit) return;
    const timeout = window.setTimeout(() => setLit(null), 2400);
    return () => window.clearTimeout(timeout);
  }, [lit]);

  // "/" jumps to the search box, as on most documentation sites.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === '/' && !isTyping(event.target)) {
        event.preventDefault();
        inputRef.current?.focus();
      }
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const chip = (active: boolean) =>
    `border px-2.5 py-1 font-mono text-[11px] tracking-[0.04em] transition-colors ${
      active ? 'border-quantum-2/70 bg-quantum-2/10 text-text' : 'border-line text-text-3 hover:text-text-2'
    }`;

  return (
    <main data-qubits-quiet className="relative mx-auto w-full max-w-6xl flex-1 px-6 pb-28 pt-14">
      <p className="hud-label text-quantum-2">Glossary</p>
      <h1 className="mt-3 font-display text-6xl leading-[0.95] tracking-tight">Every word in the lab</h1>
      <p className="mt-5 max-w-2xl text-base leading-relaxed text-text-2">
        {TERMS.length} terms, each with an everyday picture and the precise version. Choose how much you want to see; the
        same choice applies to every underlined word on the site.
      </p>
      <div className="mt-5">
        <LevelSwitch />
      </div>

      <div className="mt-8 flex flex-col gap-3 border-y border-line py-4 sm:flex-row sm:items-center">
        <label className="relative flex-1">
          <span className="sr-only">Search the glossary</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-3" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search: nonce, lattice, Shor, implicit rejection..."
            className="w-full border border-line bg-ink py-2.5 pl-10 pr-3 text-sm text-text outline-none placeholder:text-text-3 focus:border-quantum-2/60"
          />
        </label>
        <p className="font-mono text-xs text-text-3" aria-live="polite">
          {count} of {TERMS.length} terms
        </p>
      </div>

      <div role="group" aria-label="Filter by topic" className="mt-4 flex flex-wrap gap-2">
        <button type="button" aria-pressed={category === 'All'} onClick={() => setCategory('All')} className={chip(category === 'All')}>
          All topics
        </button>
        {CATEGORIES.map((c) => (
          <button key={c} type="button" aria-pressed={category === c} onClick={() => setCategory(c)} className={chip(category === c)}>
            {c}
          </button>
        ))}
      </div>

      <div className="mt-12 grid gap-12 lg:grid-cols-[12rem_minmax(0,1fr)]">
        <nav aria-label="Topics" className="hidden lg:block">
          <ol className="sticky top-[calc(var(--chrome-h)_+_1.5rem)] flex flex-col gap-1.5 border-l border-line pl-4">
            {groups.map((g) => (
              <li key={g.category}>
                <a href={`#${topicId(g.category)}`} className="flex justify-between gap-3 text-sm text-text-3 hover:text-text">
                  <span>{g.category}</span>
                  <span className="font-mono text-[11px]">{g.terms.length}</span>
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="flex min-w-0 flex-col gap-14">
          {groups.length === 0 && (
            <p className="text-sm leading-relaxed text-text-2">
              No term matches &ldquo;{query}&rdquo;. Try a shorter word, or clear the topic filter.
            </p>
          )}
          {groups.map((g) => (
            <section key={g.category} id={topicId(g.category)} aria-labelledby={`${topicId(g.category)}-title`} className="scroll-mt-[calc(var(--chrome-h)_+_1.5rem)]">
              <h2 id={`${topicId(g.category)}-title`} className="hud-label border-b border-line pb-3 text-text-2">
                {g.category} <span className="text-text-3">&middot; {g.terms.length}</span>
              </h2>
              <div className="mt-5 grid gap-3 xl:grid-cols-2">
                {g.terms.map((t) => (
                  <Entry key={t.id} term={t} lit={lit === t.id} onJump={(id) => jump(id, true)} />
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}