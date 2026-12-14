import { type FormEvent, type KeyboardEvent, useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router';
import { ArrowRight, Compass, CornerDownLeft, X } from 'lucide-react';
import { WALKTHROUGH_ON } from '../../components/Walkthrough';
import { CHAPTERS, chapterAt } from '../chapters';
import { GLOSSARY, type TermId, isTermId } from '../glossary';
import { useLevel } from '../level';
import { RichText } from '../RichText';
import { seeHref, seeLabel } from '../Term';
import { type AskAction, FAQS, GROVER_NOTES, STEP_NOTES } from './knowledge';
import { type Greeting, GREETINGS } from './greetings';
import { type NavIntent, PLACES, type Place, navIntent, placeAt, stepFrom } from './places';
import { QCharacter, type QMood } from './QCharacter';
import { CONFIDENT, type Hit, search } from './search';

type Action = AskAction | { kind: 'ask'; label: string; question: string };
type Msg = { id: number; role: 'user' | 'q'; text: string; source?: string; actions?: Action[]; pending?: boolean };

/** How long Q's tip on each page stays up before it closes by itself. */
const TIP_MS = 4500;
const ENDPOINT = '/api/ask';
/** Q greets you once per page per visit, unless you ask it to stay quiet (kept in this browser). */
const QUIET = 'qday:q-quiet';
const GREETED = 'qday:q-greeted';
/** Matches worth offering as "did you mean" when there is no confident answer. */
const NEAR = 2.5;
let nextId = 1;

/** What the lab on screen is showing: the chapter, and the step if a lab is open. */
function whereAmI(pathname: string) {
  const chapter = chapterAt(pathname);
  const labText = document.getElementById('lab')?.textContent ?? '';
  const understand = document.getElementById('understand');
  const reading = understand ? understand.getBoundingClientRect().top < window.innerHeight * 0.4 : false;
  let step: number | null = null;
  let note: string | null = null;
  if (chapter?.id === 'grover') {
    if (/Past the best number of steps/.test(labText)) note = GROVER_NOTES.past;
    else {
      const m = /Step (\d+) \u00b7 (oracle|diffusion)/.exec(labText);
      if (m) {
        step = Number(m[1]);
        note = m[2] === 'oracle' ? GROVER_NOTES.oracle : GROVER_NOTES.diffuse;
      } else note = GROVER_NOTES.start;
    }
  } else if (chapter) {
    const m = /Step (\d+) of (\d+)/.exec(labText);
    if (m) {
      step = Number(m[1]);
      note = STEP_NOTES[chapter.id]?.[step - 1] ?? null;
    }
  }
  return { chapter, step, note, reading };
}

function termAnswer(id: TermId, level: string): { text: string; actions: Action[] } {
  const term = GLOSSARY[id];
  const text =
    level === 'simple' ? term.kid : level === 'expert' && term.expert ? `${term.precise}\n\n${term.expert}` : term.precise;
  const actions: Action[] = [{ kind: 'term', label: 'Open it in the glossary', id }];
  if (term.see) actions.push({ kind: 'go', label: `See it: ${seeLabel(term.see)}`, to: seeHref(term.see) });
  return { text: `**${term.name}.** ${text}`, actions };
}

function fromHit(hit: Hit, level: string): Omit<Msg, 'id' | 'role'> {
  if (hit.doc.kind === 'faq') return { text: hit.doc.faq.a, actions: hit.doc.faq.actions, source: 'Checked answer' };
  const { text, actions } = termAnswer(hit.doc.term.id, level);
  return { text, actions, source: 'From the glossary' };
}

/** Only links into this site and known glossary words are allowed from the model. */
function cleanActions(raw: unknown): Action[] {
  if (!Array.isArray(raw)) return [];
  const out: Action[] = [];
  for (const a of raw.slice(0, 3)) {
    if (!a || typeof a !== 'object') continue;
    const r = a as Record<string, unknown>;
    const label = typeof r.label === 'string' ? r.label.slice(0, 60) : '';
    if (r.kind === 'go' && typeof r.to === 'string' && r.to.startsWith('/') && !r.to.startsWith('//') && label) out.push({ kind: 'go', label, to: r.to });
    else if (r.kind === 'term' && typeof r.id === 'string' && isTermId(r.id)) out.push({ kind: 'term', label: label || 'Open it in the glossary', id: r.id });
    else if (r.kind === 'tour') out.push({ kind: 'tour', label: label || 'Start the tour' });
  }
  return out;
}

async function askModel(body: unknown): Promise<{ text: string; actions: Action[] } | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 20000);
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('application/json')) return null;
    const data = (await res.json()) as { answer?: unknown; actions?: unknown };
    if (typeof data.answer !== 'string' || !data.answer.trim()) return null;
    return { text: data.answer.trim().slice(0, 2400), actions: cleanActions(data.actions) };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

/** Messages already typed out once, so reopening the panel does not type them again. */
const typed = new Set<number>();

/**
 * Q's newest answer types itself out, about two seconds at most. Screen readers get the whole answer at once, from a
 * hidden copy; the typing copy is hidden from them. With reduced motion the answer simply appears.
 */
function Typewriter({ id, text }: { id: number; text: string }) {
  const [still] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [n, setN] = useState(() => (still || typed.has(id) ? text.length : 0));
  useEffect(() => {
    if (n >= text.length) {
      typed.add(id);
      return;
    }
    const step = Math.max(2, Math.ceil(text.length / 70));
    const timer = window.setTimeout(() => setN((v) => Math.min(text.length, v + step)), 28);
    return () => window.clearTimeout(timer);
  }, [id, n, text]);
  useEffect(() => () => void typed.add(id), [id]);
  if (n >= text.length) return <Rich text={text} />;
  return (
    <>
      <div className="sr-only">
        <Rich text={text} />
      </div>
      <div aria-hidden="true">
        <Rich text={text.slice(0, n)} />
        <span className="ml-0.5 inline-block h-3.5 w-1.5 translate-y-0.5 bg-quantum-2/70 motion-safe:animate-pulse" />
      </div>
    </>
  );
}

/** **bold** spans, then the glossary's superscript markup. */
function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split('\n\n').map((para, i) => (
        <p key={i} className={i > 0 ? 'mt-2' : ''}>
          {para.split(/(\*\*[^*]+\*\*)/g).map((part, j) =>
            part.startsWith('**') && part.endsWith('**') ? (
              <strong key={j} className="font-semibold text-text">
                <RichText text={part.slice(2, -2)} />
              </strong>
            ) : (
              <RichText key={j} text={part} />
            ),
          )}
        </p>
      ))}
    </>
  );
}

export function AskQ() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [places, setPlaces] = useState(false);
  const [talking, setTalking] = useState(false);
  const [greeting, setGreeting] = useState<Greeting | null>(null);
  const [holdTip, setHoldTip] = useState(false);
  // Q reacts to the reader: happy at a finished room, a perfect quiz or a streak, surprised at a missed prediction.
  const [react, setReact] = useState<QMood | null>(null);
  useEffect(() => {
    let timer = 0;
    const show = (mood: QMood, ms: number) => {
      window.clearTimeout(timer);
      setReact(mood);
      timer = window.setTimeout(() => setReact(null), ms);
    };
    const happy = () => show('happy', 3200);
    const onPredicted = (event: Event) => {
      const { right, streak } = (event as CustomEvent<{ right: boolean; streak: number }>).detail;
      if (!right) show('surprised', 2200);
      else if (streak >= 2) happy();
    };
    const onQubit = () => {
      show('surprised', 1100);
      timer = window.setTimeout(happy, 1100);
    };
    window.addEventListener('qday:finished', happy);
    window.addEventListener('qday:perfect', happy);
    window.addEventListener('qday:predicted', onPredicted);
    window.addEventListener('qday:qubit', onQubit);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('qday:finished', happy);
      window.removeEventListener('qday:perfect', happy);
      window.removeEventListener('qday:predicted', onPredicted);
      window.removeEventListener('qday:qubit', onQubit);
    };
  }, []);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { level } = useLevel();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const chapter = chapterAt(pathname);
  const here = placeAt(pathname);
  const next = stepFrom(pathname, 1);

  // Arriving on a page, Q says one line about it and one tip, once per page per visit. On the landing page it waits
  // until you scroll down to Room 00, so it never covers the hero and its Gauss box.
  useEffect(() => {
    setGreeting(null);
    let quiet = false;
    let seen: string[] = [];
    try {
      quiet = localStorage.getItem(QUIET) === '1';
      seen = JSON.parse(sessionStorage.getItem(GREETED) ?? '[]') as string[];
    } catch {
      quiet = true;
    }
    const line = GREETINGS[pathname];
    if (quiet || !line || seen.includes(pathname)) return;
    const show = () => {
      const query = new URLSearchParams(window.location.search);
      if (document.querySelector('[role="dialog"]') || query.has('tour') || query.has('film')) return;
      setGreeting(line);
      try {
        sessionStorage.setItem(GREETED, JSON.stringify([...seen, pathname]));
      } catch {
        /* It may greet again; no harm. */
      }
    };
    if (pathname === '/') {
      let timer = 0;
      const onScroll = () => {
        if (window.scrollY < window.innerHeight * 0.45 || timer) return;
        timer = window.setTimeout(show, 600);
      };
      window.addEventListener('scroll', onScroll, { passive: true });
      return () => {
        window.removeEventListener('scroll', onScroll);
        window.clearTimeout(timer);
      };
    }
    const timer = window.setTimeout(show, 1400);
    return () => window.clearTimeout(timer);
  }, [pathname]);
  // The tip closes by itself after a few seconds, but not while the pointer or keyboard focus is on it.
  useEffect(() => {
    if (!greeting) {
      setHoldTip(false);
      return;
    }
    if (holdTip) return;
    const hide = window.setTimeout(() => setGreeting(null), TIP_MS);
    return () => window.clearTimeout(hide);
  }, [greeting, holdTip]);
  useEffect(() => {
    if (open) setGreeting(null);
  }, [open]);

  useEffect(() => {
    const toggle = () => setOpen((o) => !o);
    window.addEventListener('qday:ask', toggle);
    return () => window.removeEventListener('qday:ask', toggle);
  }, []);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, places]);

  // Q's mouth moves for a moment whenever it says something.
  useEffect(() => {
    const last = messages[messages.length - 1];
    if (!last || last.role !== 'q' || last.pending) return;
    setTalking(true);
    const stop = window.setTimeout(() => setTalking(false), 1400);
    return () => window.clearTimeout(stop);
  }, [messages]);

  const add = (msg: Omit<Msg, 'id'>) => {
    const id = nextId++;
    setMessages((all) => [...all, { ...msg, id }]);
    return id;
  };
  const replace = (id: number, msg: Omit<Msg, 'id' | 'role'>) =>
    setMessages((all) => all.map((m) => (m.id === id ? { ...m, ...msg, pending: false } : m)));

  const explainHere = useCallback(() => {
    const where = whereAmI(pathname);
    if (!where.chapter) {
      if (pathname === '/glossary') return { text: 'This is the glossary: every word used in the lab at three depths. Search with /, pick a topic, and follow the related words.', source: 'This page' };
      if (pathname === '/notebook') return { text: 'Your lab notebook: chapters you have opened, and a stamp for each finished quiz. It lives only in this browser.', source: 'This page' };
      if (pathname === '/playground') return { text: "The qubit playground. Pick a gate, click a spot on a qubit's line, and the state updates: the chance of each result, its amplitude with its phase, and each qubit's Bloch sphere. The slider steps through the circuit, Measure samples it 1,000 times, and the code at the bottom is the same circuit in Qiskit.", source: 'This page' };
      if (pathname === '/versus') return { text: "Shor vs noise. Left: a^x mod N repeats every r steps, and after the quantum Fourier transform the results pile up in r sharp peaks; Measure reads one, continued fractions give r, and r gives the factors. Right: noisy equations like ML-KEM's. With the noise off, elimination finds the secret and every check gives 0; with noise of only plus or minus 1 or 2, the same elimination is wrong and the checks look random. The table shows why one falls to a quantum computer and the other holds.", source: 'This page' };
      if (pathname === '/spatial') return { text: "The spatial lab. Left: a 3D lattice. Its long, skewed arrows and LLL's short ones reach exactly the same points; finding the short ones is what a lattice attack does. Right: a qubit on its Bloch sphere; every gate turns the sphere. Drag to spin either one. On a phone, View in AR puts them on your desk; in a VR headset's browser, Enter VR puts you inside.", source: 'This page' };
      const use = FAQS.find((f) => f.id === 'use')!;
      return { text: use.a, actions: use.actions, source: 'This page' };
    }
    const name = where.chapter.kind === 'interlude' ? `the ${where.chapter.name} interlude` : `Room ${where.chapter.code}, ${where.chapter.name}`;
    if (where.reading) {
      return {
        text: `You're in the "Understand it" part of ${name}. It answers one question: ${where.chapter.question} Each animation can be paused, replayed or scrubbed, or watched as one film from the button at the top; the prediction, challenge and quiz come after.`,
        source: `${where.chapter.name} \u00b7 Understand it`,
      };
    }
    if (where.note) {
      return { text: where.note, source: `${where.chapter.name}${where.step ? ` \u00b7 step ${where.step}` : ''}` };
    }
    return { text: `${where.chapter.name} answers: ${where.chapter.question} ${where.chapter.tagline}`, source: where.chapter.name };
  }, [pathname]);

  function go(place: Place, said: string) {
    add({ role: 'q', text: said, source: 'Navigation' });
    setPlaces(false);
    window.setTimeout(() => navigate(place.to), 250);
    if (window.innerWidth < 640) setOpen(false);
  }

  function steer(intent: NavIntent) {
    if (intent.kind === 'place') {
      if (here && intent.place.id === here.id) add({ role: 'q', text: `You're already in ${intent.place.label}. Want me to explain what's on screen?`, actions: [{ kind: 'ask', label: "Explain what I'm looking at", question: 'explain this' }], source: 'Navigation' });
      else go(intent.place, `Taking you to ${intent.place.label}.`);
    } else if (intent.kind === 'next' || intent.kind === 'previous') {
      const to = stepFrom(pathname, intent.kind === 'next' ? 1 : -1);
      if (to) go(to, `${intent.kind === 'next' ? 'Next up' : 'Back to'}: ${to.label}.`);
      else add({ role: 'q', text: intent.kind === 'next' ? "That was the last stop. Your notebook shows what you've done; ask me for any room by name." : "This is the first stop. Say \u201cnext\u201d to move on.", source: 'Navigation' });
    } else if (intent.kind === 'tour') {
      add({ role: 'q', text: 'Starting the tour: fifteen short stops. Use the arrow keys or Next.', source: 'Navigation' });
      navigate('/?tour=1');
      setOpen(false);
    } else if (intent.kind === 'film') {
      if (chapter) {
        add({ role: 'q', text: `Rolling the ${chapter.name} film, with my voice and subtitles.`, source: 'Navigation' });
        navigate(`${chapter.path}?film=1#understand`);
        setOpen(false);
      } else {
        add({
          role: 'q',
          text: 'Every room has its own short film. Which one?',
          actions: CHAPTERS.map((c) => ({ kind: 'go' as const, label: `${c.name} film`, to: `${c.path}?film=1#understand` })),
          source: 'Navigation',
        });
      }
    } else if (intent.kind === 'walkthrough' && WALKTHROUGH_ON) {
      add({ role: 'q', text: 'Playing the demo walkthrough of the whole lab. Press Esc to come back.', source: 'Navigation' });
      setOpen(false);
      window.dispatchEvent(new Event('qday:walkthrough'));
    } else if (intent.kind === 'walkthrough') {
      add({ role: 'q', text: 'Starting the guided tour of the whole lab: fifteen short stops. Use the arrow keys or Next.', source: 'Navigation' });
      navigate('/?tour=1');
      setOpen(false);
    } else if (intent.kind === 'map') {
      setPlaces(true);
      add({ role: 'q', text: "Here's the whole lab. Pick a place, or just tell me where to go: \u201ctake me to the lattice lab\u201d, \u201cnext\u201d, \u201cback\u201d.", source: 'Navigation' });
    } else {
      add({ role: 'q', ...explainHere() });
    }
  }

  async function submit(question: string) {
    const q = question.trim();
    if (!q || busy) return;
    setInput('');
    add({ role: 'user', text: q });
    if (/^(explain|what am i looking at|explain this|what is this|explain this page|explain this step)( step| page| here)?\??$/i.test(q)) {
      add({ role: 'q', ...explainHere() });
      return;
    }
    if (/^(quiet|be quiet|mute tips|no tips|hide tips|stop the tips|stop greeting me)[.!]?$/i.test(q)) {
      try {
        localStorage.setItem(QUIET, '1');
      } catch {
        /* Not remembered. */
      }
      add({ role: 'q', text: "Okay, I'll stop greeting you on each page. I'm still here when you press Q; say \u201ctips on\u201d to bring them back.", source: 'Settings' });
      return;
    }
    if (/^(tips on|show tips|greet me)[.!]?$/i.test(q)) {
      try {
        localStorage.removeItem(QUIET);
        sessionStorage.removeItem(GREETED);
      } catch {
        /* Not remembered. */
      }
      add({ role: 'q', text: "Tips are back on: I'll say hello on each page.", source: 'Settings' });
      return;
    }
    const intent = navIntent(q);
    if (intent) {
      steer(intent);
      return;
    }
    const hits = search(q, chapter?.id);
    if (hits[0] && hits[0].score >= CONFIDENT) {
      add({ role: 'q', ...fromHit(hits[0], level) });
      return;
    }
    setBusy(true);
    const pendingId = add({ role: 'q', text: 'Thinking\u2026', pending: true });
    const where = whereAmI(pathname);
    const notes = hits.slice(0, 4).map((h) => (h.doc.kind === 'faq' ? `${h.doc.faq.q} ${h.doc.faq.a}` : `${h.doc.term.name}: ${h.doc.term.precise}`));
    const history = messages.slice(-6).map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', text: m.text }));
    const live = await askModel({ question: q, chapter: where.chapter?.id ?? null, step: where.step, stepNote: where.note, level, notes, history });
    setBusy(false);
    if (live) {
      replace(pendingId, { text: live.text, actions: live.actions, source: 'Live model, grounded in this site' });
      return;
    }
    const near = hits.filter((h) => h.score >= NEAR);
    if (near.length > 0) {
      replace(pendingId, {
        text: "I don't have a checked answer for exactly that, and the live model isn't connected in this build. The closest things I know:",
        actions: near.slice(0, 3).map((h) =>
          h.doc.kind === 'faq'
            ? { kind: 'ask' as const, label: h.doc.faq.q, question: h.doc.faq.q }
            : { kind: 'ask' as const, label: `What is ${h.doc.term.name}?`, question: `what is ${h.doc.term.name}` },
        ),
        source: 'Closest matches',
      });
    } else {
      replace(pendingId, {
        text: "I don't have an answer for that yet. Ask me about the rooms, Q-Day, Shor's algorithm, Grover, lattices or ML-KEM, tell me where to take you, or tap \u201cExplain what I'm looking at\u201d.",
        source: 'No match',
      });
    }
  }

  function run(action: Action) {
    const narrow = window.innerWidth < 640;
    if (action.kind === 'ask') {
      void submit(action.question);
      return;
    }
    if (action.kind === 'go') navigate(action.to);
    else if (action.kind === 'term') navigate(`/glossary#term-${action.id}`);
    else if (action.kind === 'tour') {
      navigate('/?tour=1');
      setOpen(false);
      return;
    }
    if (narrow || (action.kind === 'go' && action.to.includes('film=1'))) setOpen(false);
  }

  function quietTips() {
    setGreeting(null);
    try {
      localStorage.setItem(QUIET, '1');
    } catch {
      /* Not remembered. */
    }
  }

  const suggestions: { label: string; question: string }[] = [
    { label: "Explain what I'm looking at", question: 'explain this' },
    ...(next ? [{ label: `Next: ${next.short}`, question: 'next' }] : []),
    { label: 'Show me all the rooms', question: 'map' },
    ...(pathname === '/' && WALKTHROUGH_ON ? [{ label: 'Play the demo walkthrough', question: 'play the walkthrough' }] : []),
    ...FAQS.filter((f) => chapter && f.chapter === chapter.id)
      .slice(0, 1)
      .map((f) => ({ label: f.q, question: f.q })),
    ...(chapter ? [] : [{ label: 'What is Q-Day?', question: 'What is Q-Day?' }]),
    { label: 'Is this real ML-KEM?', question: 'Is this real ML-KEM or a toy?' },
  ];

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void submit(input);
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void submit(input);
  }

  const mood = busy ? 'think' : talking ? 'talk' : (react ?? 'idle');

  return (
    <>
      {!open && greeting && (
        <div
          role="status"
          onMouseEnter={() => setHoldTip(true)}
          onMouseLeave={() => setHoldTip(false)}
          onFocus={() => setHoldTip(true)}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setHoldTip(false);
          }}
          className="fixed bottom-[5.9rem] right-4 z-[61] w-[min(22rem,calc(100vw-2rem))] rounded-2xl rounded-br-md border border-quantum/50 bg-surface/95 p-4 shadow-[0_22px_60px_-22px_rgb(139_124_255/0.9)] backdrop-blur-md motion-safe:animate-[nudge-in_0.45s_ease-out_both] sm:right-5"
        >
          <span aria-hidden="true" className="absolute -bottom-[7px] right-10 size-3.5 rotate-45 border-b border-r border-quantum/50 bg-surface" />
          <div className="flex items-start gap-2">
            <p className="flex-1 text-sm leading-snug text-text">{greeting.line}</p>
            <button type="button" onClick={() => setGreeting(null)} aria-label="Dismiss Q's tip" className="-mr-1.5 -mt-1.5 rounded-full p-1.5 text-text-3 hover:text-text">
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </div>
          <p className="mt-1.5 text-[13px] leading-snug text-text-2">{greeting.tip}</p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => {
                setOpen(true);
                add({ role: 'user', text: "Explain what I'm looking at" });
                add({ role: 'q', ...explainHere() });
              }}
              className="rounded-full border border-quantum-2/50 bg-quantum-2/10 px-3 py-1 font-mono text-[11px] text-quantum-2 transition-colors hover:bg-quantum-2/20"
            >
              Explain this page
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(true);
                setPlaces(true);
              }}
              className="rounded-full border border-line px-3 py-1 font-mono text-[11px] text-text-2 transition-colors hover:border-text-3 hover:text-text"
            >
              Take me somewhere
            </button>
            {pathname === '/' && (
              <button
                type="button"
                onClick={() => {
                  setGreeting(null);
                  navigate('/?tour=1');
                }}
                className="rounded-full border border-line px-3 py-1 font-mono text-[11px] text-text-2 transition-colors hover:border-text-3 hover:text-text"
              >
                Start the tour
              </button>
            )}
          </div>
          <button type="button" onClick={quietTips} className="mt-2.5 font-mono text-[10px] uppercase tracking-[0.12em] text-text-3 hover:text-text-2">
            Don&apos;t greet me on each page
          </button>
        </div>
      )}
      {!open && (
        <button
          ref={buttonRef}
          type="button"
          onClick={() => {
            setGreeting(null);
            setOpen(true);
          }}
          className="glow-ring group fixed bottom-4 right-4 z-[60] flex items-center gap-2 rounded-full bg-surface/90 py-1 pl-1 pr-4 text-text shadow-[0_18px_50px_-14px_rgb(139_124_255/0.95)] backdrop-blur-md transition-transform duration-300 hover:-translate-y-0.5 motion-reduce:transition-none"
        >
          <span className="relative -my-3 -ml-1 transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none">
            <QCharacter size={64} mood={react ?? (greeting ? 'talk' : 'idle')} />
          </span>
          <span className="flex flex-col items-start">
            <span className="font-display text-xl leading-none">
              Ask <em className="shimmer-text">Q</em>
            </span>
            <span className="mt-1 font-mono text-[9.5px] uppercase leading-none tracking-[0.16em] text-text-3">your guide</span>
          </span>
          <span aria-hidden="true" className="ml-1 hidden rounded border border-line bg-ink/60 px-1.5 py-0.5 font-mono text-[10px] leading-none text-text-3 before:content-['Q'] sm:inline" />
          <span className="sr-only">, shortcut Q</span>
        </button>
      )}
      {open &&
        createPortal(
          <div
            role="dialog"
            aria-modal="false"
            aria-labelledby={titleId}
            className="fixed inset-x-2 bottom-2 top-16 z-[65] flex flex-col overflow-hidden rounded-2xl border border-quantum/50 bg-surface/97 shadow-[0_24px_64px_-24px_rgb(0_0_0/0.95),0_0_40px_-12px_rgb(139_124_255/0.35)] backdrop-blur-md sm:inset-x-auto sm:bottom-5 sm:right-5 sm:top-auto sm:h-[min(38rem,calc(100dvh-7rem))] sm:w-[27rem]"
          >
            <div className="flex items-center gap-3 border-b border-line bg-gradient-to-r from-quantum/[0.10] to-transparent px-3 py-2.5">
              <QCharacter size={44} mood={mood} />
              <div className="min-w-0 flex-1">
                <h2 id={titleId} className="font-display text-xl leading-none text-text">
                  Q <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-text-3">your guide</span>
                </h2>
                <p className="mt-1 truncate text-xs text-text-3">{here ? `You're in: ${here.label}` : 'Ask anything, or tell me where to go.'}</p>
              </div>
              <button
                type="button"
                onClick={() => setPlaces((p) => !p)}
                aria-expanded={places}
                className={`flex h-8 items-center gap-1.5 rounded-full border px-3 font-mono text-[11px] transition-colors ${
                  places ? 'border-quantum-2/70 bg-quantum-2/10 text-quantum-2' : 'border-line text-text-2 hover:border-text-3 hover:text-text'
                }`}
              >
                <Compass className="size-3.5" aria-hidden="true" />
                Places
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                }}
                aria-label="Close Q"
                className="flex size-8 items-center justify-center rounded-full text-text-3 hover:bg-elevated hover:text-text"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>

            <div ref={logRef} role="log" aria-live="polite" className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
              {messages.length === 0 && (
                <div className="text-sm leading-relaxed text-text-2">
                  <p>
                    Hi, I&apos;m Q, your guide to the lab. I can <span className="text-text">take you anywhere</span> (&ldquo;take me to the
                    lattice lab&rdquo;, &ldquo;next&rdquo;, &ldquo;{WALKTHROUGH_ON ? 'play the walkthrough' : 'start the tour'}&rdquo;), <span className="text-text">explain the step you&apos;re on</span>, or
                    answer questions about Q-Day, Shor, Grover, lattices and ML-KEM.
                  </p>
                </div>
              )}
              {places && (
                <nav aria-label="Places in the lab" className="grid grid-cols-2 gap-1.5">
                  {PLACES.map((place) => {
                    const current = here?.id === place.id;
                    return (
                      <button
                        key={place.id}
                        type="button"
                        aria-current={current ? 'page' : undefined}
                        onClick={() => (current ? setPlaces(false) : go(place, `Taking you to ${place.label}.`))}
                        className={`flex items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-colors ${
                          current ? 'border-quantum-2/60 bg-quantum-2/10' : 'border-line hover:border-text-3 hover:bg-elevated/70'
                        }`}
                      >
                        <span className={`grid size-7 shrink-0 place-items-center rounded-lg border border-line bg-ink/70 font-mono text-[10px] ${place.accent}`}>{place.code}</span>
                        <span className="min-w-0 truncate text-[13px] text-text">{place.short}</span>
                      </button>
                    );
                  })}
                </nav>
              )}
              {messages.map((m) =>
                m.role === 'user' ? (
                  <div key={m.id} className="ml-10 rounded-2xl rounded-br-md border border-line bg-elevated px-3 py-2 text-sm text-text">
                    {m.text}
                  </div>
                ) : (
                  <div key={m.id} className="mr-4 text-sm leading-relaxed text-text-2">
                    <div className={m.pending ? 'text-text-3 motion-safe:animate-pulse' : ''}>
                      {!m.pending && m.id === messages[messages.length - 1]?.id ? <Typewriter id={m.id} text={m.text} /> : <Rich text={m.text} />}
                    </div>
                    {m.actions && m.actions.length > 0 && (
                      <div className="mt-2 flex flex-col items-start gap-1.5">
                        {m.actions.map((a, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => run(a)}
                            className="inline-flex items-center gap-1.5 rounded-full border border-quantum-2/40 bg-quantum-2/[0.06] px-3 py-1 text-left font-mono text-xs text-quantum-2 transition-colors hover:border-quantum-2 hover:text-text"
                          >
                            {a.label}
                            <ArrowRight className="size-3 shrink-0" aria-hidden="true" />
                          </button>
                        ))}
                      </div>
                    )}
                    {m.source && !m.pending && <p className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.08em] text-text-3">{m.source}</p>}
                  </div>
                ),
              )}
            </div>

            <div className="border-t border-line px-3 pb-3 pt-2">
              <div className="mb-2 flex gap-1.5 overflow-x-auto pb-1">
                {suggestions.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => void submit(s.question)}
                    className="shrink-0 rounded-full border border-line px-3 py-1 font-mono text-[11px] text-text-2 transition-colors hover:border-text-3 hover:text-text"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              <form onSubmit={onSubmit} className="flex items-end gap-2">
                <label className="sr-only" htmlFor={`${titleId}-input`}>
                  Ask Q, or tell Q where to go
                </label>
                <textarea
                  id={`${titleId}-input`}
                  ref={inputRef}
                  rows={2}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={onKeyDown}
                  placeholder={'Ask, or say \u201ctake me to\u2026\u201d'}
                  className="min-h-[2.75rem] flex-1 resize-none rounded-xl border border-line bg-ink px-3 py-2 text-sm text-text placeholder:text-text-3 focus:border-quantum-2 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={busy || !input.trim()}
                  aria-label="Send"
                  className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-quantum/60 bg-quantum/15 text-quantum transition-colors hover:bg-quantum/25 disabled:opacity-40"
                >
                  <CornerDownLeft className="size-4" aria-hidden="true" />
                </button>
              </form>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}