import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useSearchParams } from 'react-router';
import { ArrowLeft, ArrowRight, Box, Move3d, X } from 'lucide-react';
import type { Stage } from '../spatial/stage';
import { ArButton, VrButton } from '../spatial/Reach';
import { CHAPTERS, type ChapterId, roomHref } from './chapters';
import { askLab, kyberSummary, proofSummary, useKyberLive, useProofLive } from './live';
import { ROOM_OBJECTS, type RoomObjectSpec } from './objects';

const RoomStage = lazy(() => import('../spatial/RoomStage'));
const ProofWall3D = lazy(() => import('../spatial/ProofWall3D'));
const KyberModule3D = lazy(() => import('../spatial/KyberModule3D'));

const roomLabel = (id: ChapterId) => {
  const chapter = CHAPTERS.find((c) => c.id === id)!;
  return chapter.kind === 'interlude' ? `Interlude \u00b7 ${chapter.name}` : `Room ${chapter.code} \u00b7 ${chapter.name}`;
};
const roomPath = (id: ChapterId) => roomHref(CHAPTERS.find((c) => c.id === id)!);

/**
 * A room's object in 3D, inside "Understand it": turn it, switch its versions, put it on a desk in AR or step up to it
 * in VR. The 3D engine only loads when the panel comes near the screen; without WebGL it shows a picture.
 */
export function RoomObject({ chapterId }: { chapterId: ChapterId }) {
  const spec = ROOM_OBJECTS[chapterId];
  if (!spec) return null;
  return <Panel id={chapterId} spec={spec} />;
}

function Panel({ id, spec }: { id: ChapterId; spec: RoomObjectSpec }) {
  const [index, setIndex] = useState(0);
  const [near, setNear] = useState(false);
  const [failed, setFailed] = useState(false);
  const [stage, setStage] = useState<Stage | null>(null);
  const frame = useRef<HTMLDivElement>(null);
  const variant = spec.variants[index]!;
  const fail = useCallback(() => setFailed(true), []);
  /** Kyber and Proof draw the lab above them live, rather than a fixed model. */
  const live = spec.live && (id === 'proof' || id === 'kyber') ? spec.live : null;

  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setNear(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setNear(true);
          io.disconnect();
        }
      },
      { rootMargin: '400px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const picture = (
    <img src={`/models/thumbs/${spec.thumb}.webp`} alt="" className="absolute inset-0 size-full object-contain p-6 opacity-90" />
  );

  return (
    <section
      id={`${id}-3d`}
      aria-labelledby={`${id}-3d-title`}
      className="relative mt-12 scroll-mt-[calc(var(--chrome-h)_+_1rem)] overflow-hidden rounded-[0.875rem] border border-line bg-surface/70"
    >
      <div className="grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div
          ref={frame}
          className="relative h-[22rem] border-b border-line bg-[radial-gradient(ellipse_at_50%_40%,rgb(139_124_255/0.14),transparent_65%)] sm:h-[26rem] lg:h-[32rem] lg:border-b-0 lg:border-r"
        >
          {failed || !near ? (
            picture
          ) : (
            <Suspense fallback={picture}>
              {live && id === 'proof' ? (
                <ProofWall3D distance={spec.size} label={spec.title} onStage={setStage} onFail={fail} />
              ) : live && id === 'kyber' ? (
                <KyberModule3D distance={spec.size} label={spec.title} onStage={setStage} onFail={fail} />
              ) : (
                <RoomStage model={variant.model} distance={spec.size} label={`${spec.title}. ${variant.note}`} onStage={setStage} onFail={fail} />
              )}
            </Suspense>
          )}
          <span className="pointer-events-none absolute left-4 top-4 inline-flex items-center gap-2 rounded-full border border-line/80 bg-ink/70 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.16em] text-quantum-2 backdrop-blur-md">
            <Box className="size-3" aria-hidden="true" />
            3D &middot; AR &middot; VR
            {live && (
              <>
                <span aria-hidden="true" className="size-1.5 rounded-full bg-pass motion-safe:animate-pulse" />
                <span className="text-pass">Live</span>
              </>
            )}
          </span>
          {!failed && (
            <span className="pointer-events-none absolute bottom-3 left-4 inline-flex items-center gap-1.5 font-mono text-[10px] text-text-3">
              <Move3d className="size-3" aria-hidden="true" />
              Drag to turn &middot; scroll or pinch to zoom{live ? ' \u00b7 point at a part to read it, click to open it above' : ''}
            </span>
          )}
        </div>
        <div className="flex flex-col gap-4 p-6 lg:p-8">
          <p className="hud-label text-quantum-2">{roomLabel(id)} &middot; In 3D</p>
          <h3 id={`${id}-3d-title`} className="font-display text-3xl leading-tight tracking-tight sm:text-4xl">
            {spec.title}
          </h3>
          <p className="leading-relaxed text-text-2">{live?.caption ?? spec.caption}</p>
          {live && id === 'proof' && <ProofControls />}
          {live && id === 'kyber' && <KyberControls />}
          {!live && spec.variants.length > 1 && (
            <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
              {spec.variants.map((v, i) => (
                <button
                  key={v.model}
                  type="button"
                  aria-pressed={i === index}
                  onClick={() => setIndex(i)}
                  className={`rounded-full border px-3 py-1.5 font-mono text-[11px] transition-colors ${
                    i === index ? 'border-quantum-2/70 bg-quantum-2/15 text-text' : 'border-line text-text-2 hover:border-quantum-2/50 hover:text-text'
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>
          )}
          {!live && (
            <p className="text-sm leading-relaxed text-text" aria-live="polite">
              {variant.note}
            </p>
          )}
          <ul className="grid gap-1.5 text-xs text-text-2">
            {(live?.legend ?? spec.legend).map((item) => (
              <li key={item.label} className="flex items-center gap-2">
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: item.color }} aria-hidden="true" />
                {item.label}
              </li>
            ))}
          </ul>
          <div className="mt-auto flex flex-wrap items-center gap-3 border-t border-line pt-4">
            <ArButton model={variant.model} title={spec.arTitle} />
            <VrButton stage={stage} />
            {live && <p className="basis-full font-mono text-[11px] leading-relaxed text-text-3">{live.arNote}</p>}
          </div>
        </div>
      </div>
    </section>
  );
}

const chip = (on: boolean) =>
  `rounded-full border px-3 py-1.5 font-mono text-[11px] transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
    on ? 'border-quantum-2/70 bg-quantum-2/15 text-text' : 'border-line text-text-2 hover:border-quantum-2/50 hover:text-text'
  }`;

/** The Proof wall's buttons: they run the room above, so the wall and the grid change together. */
function ProofControls() {
  const live = useProofLive();
  const running = live?.running ?? false;
  const summary = proofSummary(live);
  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label="Run NIST's vectors" className="flex flex-wrap gap-2">
        <button type="button" disabled={running} onClick={() => askLab.proofRun(false)} className={chip(false)}>
          Run all 240 again
        </button>
        <button type="button" disabled={running} onClick={() => askLab.proofRun(true)} className={`${chip(false)} hover:border-break/60`}>
          Break one answer, then run
        </button>
      </div>
      <p aria-live="polite" className={`text-sm leading-relaxed ${summary.bad ? 'text-break' : 'text-text'}`}>
        {summary.text}
      </p>
    </div>
  );
}

const KYBER_STEPS = [
  { step: 0, label: '1 Key generation' },
  { step: 1, label: '2 Encapsulation' },
  { step: 2, label: '3 Decapsulation' },
  { step: 3, label: '4 Flip a bit in c' },
];

/** The Kyber model's buttons: they move the Glass Box above, and the model follows it. */
function KyberControls() {
  const live = useKyberLive();
  const step = live?.step ?? 0;
  const summary = kyberSummary(live);
  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label="Step of the Glass Box" className="flex flex-wrap gap-2">
        {KYBER_STEPS.map((s) => (
          <button
            key={s.step}
            type="button"
            aria-pressed={s.step === 3 ? step === 3 || step === 4 : step === s.step}
            onClick={() => askLab.kyberStep(s.step)}
            className={chip(s.step === 3 ? step === 3 || step === 4 : step === s.step)}
          >
            {s.label}
          </button>
        ))}
        <button type="button" onClick={() => askLab.kyberNewKeys()} className={chip(false)}>
          New keys
        </button>
      </div>
      <p aria-live="polite" className={`text-sm leading-relaxed ${summary.bad ? 'text-break' : 'text-text'}`}>
        {summary.text}
      </p>
    </div>
  );
}

/**
 * For the spatial lab: every room's object on one shelf. Click a card and its object opens in a big 3D card over the
 * page, where you can turn it, switch its versions, step through the other objects, and send it to AR or VR, without
 * going to its room. The open object is in the address (?object=shor), so it can be linked to.
 */
export function RoomGallery() {
  const entries = Object.entries(ROOM_OBJECTS) as [ChapterId, RoomObjectSpec][];
  const [params, setParams] = useSearchParams();
  const asked = params.get('object');
  const open = asked && asked in ROOM_OBJECTS ? (asked as ChapterId) : null;
  const show = useCallback(
    (id: ChapterId | null) =>
      setParams(
        (now) => {
          const next = new URLSearchParams(now);
          if (id) next.set('object', id);
          else next.delete('object');
          return next;
        },
        { replace: true, preventScrollReset: true },
      ),
    [setParams],
  );

  return (
    <section aria-labelledby="gallery-title" className="mt-16">
      <p className="hud-label text-quantum-2">Every room &middot; in 3D</p>
      <h2 id="gallery-title" className="mt-3 font-display text-4xl leading-tight tracking-tight sm:text-5xl">
        One object for each room
      </h2>
      <p className="mt-4 max-w-3xl text-lg leading-relaxed text-text-2">
        Each room has an object that shows its main idea in three dimensions. Click one to open it here and turn it, put it on your desk with
        your phone, or stand in front of it in a VR headset.
      </p>
      <ul className="mt-8 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {entries.map(([id, spec]) => (
          <li
            key={id}
            className="group relative flex flex-col overflow-hidden rounded-[0.875rem] border border-line bg-surface/70 transition-[border-color,transform,box-shadow] duration-300 hover:-translate-y-0.5 hover:border-quantum-2/50 hover:shadow-[0_24px_60px_-30px_rgb(94_231_242/0.55)] has-[h3_button:focus-visible]:border-quantum-2/70 has-[h3_button:focus-visible]:ring-2 has-[h3_button:focus-visible]:ring-quantum-2/50 motion-reduce:transition-none"
          >
            <span className="relative block">
              <img
                src={`/models/thumbs/${spec.thumb}.webp`}
                alt=""
                loading="lazy"
                className="aspect-[4/3] w-full bg-ink/60 object-contain p-3 transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none"
              />
              <span
                aria-hidden="true"
                className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.25)] backdrop-blur-md transition-[background-color,transform] duration-300 group-hover:scale-105 group-hover:bg-white/20 motion-reduce:transition-none"
              >
                <Move3d className="size-3.5" />
                Open in 3D
              </span>
            </span>
            <div className="flex flex-1 flex-col gap-3 p-5">
              <p className="hud-label text-text-3">{roomLabel(id)}</p>
              <h3 className="font-display text-2xl leading-tight tracking-tight">
                <button
                  type="button"
                  onClick={() => show(id)}
                  className="text-left outline-none after:absolute after:inset-0 after:content-['']"
                >
                  {spec.title}
                  <span className="sr-only">: open it in 3D</span>
                </button>
              </h3>
              <div className="relative z-10 mt-auto flex flex-wrap items-center gap-3 pt-2">
                <ArButton model={spec.variants[0]!.model} title={spec.arTitle} />
                <Link
                  to={`${roomPath(id)}#${id}-3d`}
                  className="hud-label text-text-3 underline decoration-line underline-offset-4 transition-colors hover:text-text"
                >
                  Its room
                </Link>
              </div>
            </div>
          </li>
        ))}
      </ul>
      {open && <ObjectDialog id={open} onPick={show} onClose={() => show(null)} />}
    </section>
  );
}

/**
 * One room's object in a big card over the page, like the walkthrough's player: Esc, the close button or a click
 * outside closes it, and focus goes back where it was. The arrows step through the other objects in place.
 */
function ObjectDialog({ id, onPick, onClose }: { id: ChapterId; onPick: (id: ChapterId) => void; onClose: () => void }) {
  const spec = ROOM_OBJECTS[id]!;
  const ids = Object.keys(ROOM_OBJECTS) as ChapterId[];
  const at = ids.indexOf(id);
  const prev = ids[(at - 1 + ids.length) % ids.length]!;
  const next = ids[(at + 1) % ids.length]!;
  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState(false);
  const [stage, setStage] = useState<Stage | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const latestClose = useRef(onClose);
  latestClose.current = onClose;
  const fail = useCallback(() => setFailed(true), []);

  // A new object starts at its first version, and gets a fresh chance at WebGL.
  const [shown, setShown] = useState(id);
  if (shown !== id) {
    setShown(id);
    setIndex(0);
    setFailed(false);
  }
  const variant = spec.variants[shown === id ? Math.min(index, spec.variants.length - 1) : 0]!;

  useEffect(() => {
    const back = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const root = document.getElementById('root');
    root?.setAttribute('inert', '');
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      latestClose.current();
    };
    document.addEventListener('keydown', onKey, true);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = overflow;
      root?.removeAttribute('inert');
      back?.focus();
    };
  }, []);

  const picture = <img src={`/models/thumbs/${spec.thumb}.webp`} alt="" className="absolute inset-0 size-full object-contain p-8 opacity-90" />;
  const step = 'flex size-9 shrink-0 items-center justify-center rounded-full border border-line text-text-2 transition-colors hover:border-quantum-2/60 hover:text-text';

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="object-dialog-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[92] flex items-center justify-center bg-ink/85 p-3 backdrop-blur-md motion-safe:animate-[page-in_0.3s_ease-out_both] sm:p-6"
    >
      <div className="relative flex h-[min(50rem,calc(100dvh-1.5rem))] w-[min(84rem,100%)] flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_30px_90px_-30px_rgb(139_124_255/0.6)] sm:h-[min(50rem,calc(100dvh-3rem))]">
        <div className="flex items-center gap-2 border-b border-line px-4 py-3 sm:px-5">
          <p className="hud-label min-w-0 flex-1 truncate text-quantum-2">
            <Box className="mr-1.5 inline size-3.5 align-[-2px]" aria-hidden="true" />
            {roomLabel(id)} &middot; in 3D
          </p>
          <span className="mr-1 font-mono text-[11px] text-text-3">
            {at + 1} of {ids.length}
          </span>
          <button type="button" onClick={() => onPick(prev)} aria-label={`Previous object: ${ROOM_OBJECTS[prev]!.title}`} className={step}>
            <ArrowLeft className="size-4" aria-hidden="true" />
          </button>
          <button type="button" onClick={() => onPick(next)} aria-label={`Next object: ${ROOM_OBJECTS[next]!.title}`} className={step}>
            <ArrowRight className="size-4" aria-hidden="true" />
          </button>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close the 3D view" className={`${step} ml-1`}>
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <div className="relative min-h-[16rem] flex-1 bg-[radial-gradient(ellipse_at_50%_42%,rgb(139_124_255/0.16),transparent_65%)]">
            {failed ? (
              picture
            ) : (
              <Suspense fallback={picture}>
                <RoomStage key={id} model={variant.model} distance={spec.size} label={`${spec.title}. ${variant.note}`} onStage={setStage} onFail={fail} />
              </Suspense>
            )}
            {!failed && (
              <span className="pointer-events-none absolute bottom-3 left-4 inline-flex items-center gap-1.5 font-mono text-[10px] text-text-3">
                <Move3d className="size-3" aria-hidden="true" />
                Drag to turn &middot; scroll or pinch to zoom
              </span>
            )}
          </div>
          <div className="flex max-h-[46%] flex-col gap-4 overflow-y-auto border-t border-line p-5 lg:max-h-none lg:w-[26rem] lg:border-l lg:border-t-0 lg:p-7">
            <h2 id="object-dialog-title" className="font-display text-3xl leading-tight tracking-tight sm:text-4xl">
              {spec.title}
            </h2>
            <p className="leading-relaxed text-text-2">{spec.caption}</p>
            {spec.variants.length > 1 && (
              <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
                {spec.variants.map((v, i) => (
                  <button
                    key={v.model}
                    type="button"
                    aria-pressed={v.model === variant.model}
                    onClick={() => setIndex(i)}
                    className={`rounded-full border px-3 py-1.5 font-mono text-[11px] transition-colors ${
                      v.model === variant.model ? 'border-quantum-2/70 bg-quantum-2/15 text-text' : 'border-line text-text-2 hover:border-quantum-2/50 hover:text-text'
                    }`}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            )}
            <p className="text-sm leading-relaxed text-text" aria-live="polite">
              {variant.note}
            </p>
            <ul className="grid gap-1.5 text-xs text-text-2">
              {spec.legend.map((item) => (
                <li key={item.label} className="flex items-center gap-2">
                  <span className="size-2.5 shrink-0 rounded-full" style={{ background: item.color }} aria-hidden="true" />
                  {item.label}
                </li>
              ))}
            </ul>
            <div className="mt-auto flex flex-wrap items-center gap-3 border-t border-line pt-4">
              <ArButton model={variant.model} title={spec.arTitle} />
              <VrButton stage={stage} />
            </div>
            <Link
              to={`${roomPath(id)}#${id}-3d`}
              className="hud-label w-fit text-text-3 underline decoration-line underline-offset-4 transition-colors hover:text-text"
            >
              Go to {roomLabel(id)}
            </Link>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}