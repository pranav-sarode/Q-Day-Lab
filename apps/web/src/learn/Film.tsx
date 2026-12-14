import { type ComponentType, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { Link } from 'react-router';
import { Captions, Pause, Play, RotateCcw, SkipBack, SkipForward, Volume2, VolumeX, X } from 'lucide-react';
import type { Chapter } from './chapters';
import { type FilmVoice, VOICE } from './narration';
import { type FilmSceneProps, usePrefersReducedMotion } from './Scene';

export type FilmClip = { title: string; duration: number; Scene: ComponentType<FilmSceneProps> };

const INTRO = 3.2;
const OUTRO = 4;
/** m:ss */
export const clock = (seconds: number) => {
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
};
const where = (chapter: Chapter) => (chapter.kind === 'interlude' ? `Interlude \u00b7 ${chapter.name}` : `Room ${chapter.code} \u00b7 ${chapter.name}`);

type Segment = { kind: 'intro' | 'outro' } | { kind: 'clip'; clip: FilmClip; index: number };

/** The film's timeline. With a voice track, each segment takes the length its spoken line needs. */
function plan(clips: FilmClip[], voice: FilmVoice | undefined) {
  const v = voice && voice.clips.length === clips.length ? voice : undefined;
  const segments: { seg: Segment; start: number; length: number }[] = [];
  let t = 0;
  const intro = v ? v.intro : INTRO;
  segments.push({ seg: { kind: 'intro' }, start: t, length: intro });
  t += intro;
  clips.forEach((clip, index) => {
    const length = v ? v.clips[index]! : clip.duration + 0.8;
    segments.push({ seg: { kind: 'clip', clip, index }, start: t, length });
    t += length;
  });
  const outro = v ? v.outro : OUTRO;
  segments.push({ seg: { kind: 'outro' }, start: t, length: outro });
  return { segments, total: t + outro, voice: v };
}

/** How long a chapter's film runs, with its voiceover if it has one (seconds). */
export const filmLength = (chapter: Chapter, clips: FilmClip[]) => plan(clips, VOICE[chapter.id]).total;

/** A scene given more time than its animation plays up to 1.5 times slower, then holds its last frame. */
const sceneTime = (local: number, duration: number, length: number) => {
  const stretch = Math.min(1.5, Math.max(1, (length - 0.8) / duration));
  return Math.min(duration, local / stretch);
};

const SOUND_KEY = 'qday:film-sound';
const CC_KEY = 'qday:film-captions';
const readFlag = (key: string, fallback: boolean) => {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v === '1';
  } catch {
    return fallback;
  }
};
const writeFlag = (key: string, on: boolean) => {
  try {
    localStorage.setItem(key, on ? '1' : '0');
  } catch {
    /* Not remembered. */
  }
};

declare global {
  interface Window {
    /** Set in export mode so a script can film the player frame by frame. */
    __film?: { total: number; seek: (t: number) => void };
  }
}

/**
 * A chapter's film: every "Understand it" animation back to back, with a title card and a closing card. Space
 * pauses, the arrows skip between scenes, Esc closes. In export mode (?film=export) the player has no controls,
 * fills a 1280 x 720 stage and lets a script set the time, which is how the MP4 versions are made.
 */
export function FilmPlayer({ chapter, clips, onClose, exportMode = false }: { chapter: Chapter; clips: FilmClip[]; onClose: () => void; exportMode?: boolean }) {
  const { segments, total, voice } = useMemo(() => plan(clips, VOICE[chapter.id]), [clips, chapter.id]);
  const reduce = usePrefersReducedMotion();
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(!reduce && !exportMode);
  const tRef = useRef(0);
  const closeRef = useRef<HTMLButtonElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [sound, setSound] = useState(() => readFlag(SOUND_KEY, true));
  const [captions, setCaptions] = useState(() => readFlag(CC_KEY, false));
  const [blocked, setBlocked] = useState(false);

  // The voice: one track as long as the film, kept in step with the film's clock.
  useEffect(() => {
    if (!voice || exportMode) return;
    const audio = new Audio(voice.src);
    audio.preload = 'auto';
    audioRef.current = audio;
    return () => {
      audio.pause();
      audio.src = '';
      audioRef.current = null;
    };
  }, [voice, exportMode]);

  const seek = useCallback(
    (value: number) => {
      const v = Math.max(0, Math.min(total, value));
      tRef.current = v;
      setT(v);
      const audio = audioRef.current;
      if (audio && Number.isFinite(audio.duration)) audio.currentTime = Math.min(v, audio.duration);
      else if (audio) audio.currentTime = v;
    },
    [total],
  );

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing && sound && tRef.current < total) {
      if (Math.abs(audio.currentTime - tRef.current) > 0.25) audio.currentTime = tRef.current;
      audio.play().then(
        () => setBlocked(false),
        () => setBlocked(true),
      );
    } else audio.pause();
  }, [playing, sound, total]);

  useEffect(() => {
    if (!exportMode) return;
    // Draw synchronously, so a screenshot taken right after seek() shows exactly that frame.
    window.__film = { total, seek: (value: number) => flushSync(() => seek(value)) };
    document.documentElement.dataset.filmReady = 'true';
    return () => {
      delete window.__film;
      delete document.documentElement.dataset.filmReady;
    };
  }, [exportMode, total, seek]);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    let waited = 0;
    let resynced = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      let next = tRef.current + dt;
      // While the voice plays, the picture follows it: it waits (up to 4 s) while the voice loads, and drifts back
      // into step softly, so neither ever jumps.
      const audio = audioRef.current;
      if (audio && !audio.paused && !audio.ended && !audio.error) {
        if (audio.readyState < 3 && waited < 4) {
          waited += dt;
          next = tRef.current;
        } else {
          waited = 0;
          const drift = audio.currentTime - next;
          if (Math.abs(drift) < 1) next += drift * 0.1;
          else if (now - resynced > 1000) {
            audio.currentTime = next;
            resynced = now;
          }
        }
      }
      next = Math.min(total, next);
      tRef.current = next;
      setT(next);
      if (next >= total) {
        setPlaying(false);
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, total]);

  const current = segments.find((s) => t >= s.start && t < s.start + s.length) ?? segments[segments.length - 1]!;
  const local = t - current.start;
  const clipStarts = segments.filter((s) => s.seg.kind === 'clip').map((s) => s.start);

  // On a short screen a scene shrinks to fit the stage, instead of being cut off at the top.
  const scrollerRef = useRef<HTMLDivElement>(null);
  const fitRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ scale: 1, height: 0 });
  const fitting = !exportMode && current.seg.kind === 'clip';
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    const inner = fitRef.current;
    if (!fitting || !scroller || !inner) return;
    const update = () => {
      const stagePad = scroller.firstElementChild ? parseFloat(getComputedStyle(scroller.firstElementChild).paddingTop) * 2 : 0;
      const room = scroller.clientHeight - (stagePad || 0);
      const height = inner.offsetHeight;
      const scale = height > room && room > 0 ? Math.max(0.55, room / height) : 1;
      setFit((f) => (Math.abs(f.scale - scale) < 0.005 && Math.abs(f.height - height) < 1 ? f : { scale, height }));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(scroller);
    ro.observe(inner);
    return () => ro.disconnect();
  }, [fitting]);
  const shrink = fitting && fit.scale < 1;

  const skip = useCallback(
    (dir: 1 | -1) => {
      const starts = [0, ...clipStarts, segments[segments.length - 1]!.start];
      const now = tRef.current;
      const target = dir > 0 ? starts.find((s) => s > now + 0.05) : [...starts].reverse().find((s) => s < now - 0.6);
      seek(target ?? (dir > 0 ? segments[segments.length - 1]!.start : 0));
    },
    [clipStarts, seek, segments],
  );

  useEffect(() => {
    if (exportMode) return;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      else if (event.key === ' ' || event.key === 'k') {
        event.preventDefault();
        setPlaying((p) => {
          if (!p && tRef.current >= total) seek(0);
          return !p;
        });
      } else if (event.key === 'ArrowRight') skip(1);
      else if (event.key === 'ArrowLeft') skip(-1);
      else return;
    };
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [exportMode, onClose, seek, skip, total]);

  const seg = current.seg;
  const stage = (
    <div className={exportMode ? 'flex h-[720px] w-[1280px] flex-col justify-center bg-ink px-16 py-10' : 'mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-4 py-6 sm:px-8'}>
      {seg.kind === 'intro' && (
        <div className="flex flex-col items-start gap-5" style={{ opacity: Math.min(1, local / 0.6, (current.length - local) / 0.4) }}>
          <p className={`hud-label ${chapter.accent}`}>{where(chapter)} &middot; the film</p>
          <h2 className="max-w-4xl font-display text-5xl leading-[1.04] tracking-tight sm:text-6xl">{chapter.question}</h2>
          <p className="font-mono text-sm text-text-3">
            {clips.length} scenes &middot; {clock(total)}
          </p>
        </div>
      )}
      {seg.kind === 'clip' && (
        <div style={shrink ? { height: fit.height * fit.scale } : undefined}>
          <div ref={fitRef} className="flex flex-col gap-4" style={shrink ? { transform: `scale(${fit.scale})`, transformOrigin: 'top center' } : undefined}>
            <p className="hud-label text-text-3">
              {String(seg.index + 1).padStart(2, '0')} / {String(clips.length).padStart(2, '0')} &middot;{' '}
              <span className="text-text-2">{seg.clip.title}</span>
            </p>
            <div className={exportMode ? 'mx-auto w-[960px]' : ''}>
              <seg.clip.Scene time={sceneTime(local, seg.clip.duration, current.length)} />
            </div>
          </div>
        </div>
      )}
      {seg.kind === 'outro' && (
        <div className="flex flex-col items-start gap-5" style={{ opacity: Math.min(1, local / 0.6) }}>
          <p className={`hud-label ${chapter.accent}`}>{where(chapter)}</p>
          <h2 className="max-w-4xl font-display text-5xl leading-[1.04] tracking-tight">Now try it yourself.</h2>
          <p className="max-w-2xl text-lg leading-relaxed text-text-2">
            In the lab, the numbers are computed live in your browser: change them, predict what happens, then try to break it.
          </p>
          {!exportMode && (
            <div className="flex flex-wrap gap-2">
              <Link
                to={`${chapter.path}#lab`}
                onClick={onClose}
                className="hud-label inline-flex items-center gap-2 border border-quantum-2/60 bg-quantum-2/10 px-4 py-2.5 text-quantum-2 hover:bg-quantum-2/20"
              >
                Open the lab
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );

  // The subtitle card being spoken: the latest that has started, held a moment after its words end.
  let line: { text: string } | undefined;
  for (const l of voice?.lines ?? []) if (t >= l.at && t < l.at + l.seconds + 0.6) line = l;

  if (exportMode) return createPortal(<div className="fixed left-0 top-0 z-[95]" id="film-stage">{stage}</div>, document.body);

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={`${where(chapter)}: the film`} className="fixed inset-0 z-[90] flex flex-col bg-ink">
      <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-3">
        <p className="hud-label truncate text-text-2">
          {where(chapter)} &middot; the film
        </p>
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="Close the film"
          className="flex size-8 items-center justify-center text-text-3 hover:text-text"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
      <div ref={scrollerRef} className="flex flex-1 overflow-y-auto">
        {stage}
      </div>
      {voice && captions && (
        <div className="flex min-h-16 items-center justify-center border-t border-line/60 bg-ink px-5 py-2">
          <p className="max-w-3xl text-center text-[15px] leading-snug text-text sm:text-base">{line?.text ?? '\u00a0'}</p>
        </div>
      )}
      <div className="border-t border-line px-5 py-3">
        {voice && sound && blocked && playing && (
          <div className="mx-auto mb-2 flex max-w-5xl justify-end">
            <button
              type="button"
              onClick={() => audioRef.current?.play().then(() => setBlocked(false), () => setBlocked(true))}
              className="hud-label inline-flex items-center gap-2 rounded-full border border-quantum-2/60 bg-quantum-2/10 px-3 py-1.5 text-quantum-2 hover:bg-quantum-2/20"
            >
              <Volume2 className="size-3.5" aria-hidden="true" />
              Tap for the voice
            </button>
          </div>
        )}
        <div className="mx-auto flex max-w-5xl items-center gap-3">
          <button type="button" onClick={() => skip(-1)} aria-label="Previous scene" className="flex size-9 items-center justify-center border border-line text-text-2 hover:text-text">
            <SkipBack className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (!playing && tRef.current >= total) seek(0);
              setPlaying((p) => !p);
            }}
            aria-label={playing ? 'Pause' : 'Play'}
            className="flex size-10 items-center justify-center rounded-full border border-white/30 bg-white/10 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.25)] backdrop-blur-md transition-colors hover:bg-white/20"
          >
            {playing ? <Pause className="size-4" aria-hidden="true" /> : <Play className="size-4" aria-hidden="true" />}
          </button>
          <button type="button" onClick={() => skip(1)} aria-label="Next scene" className="flex size-9 items-center justify-center border border-line text-text-2 hover:text-text">
            <SkipForward className="size-4" aria-hidden="true" />
          </button>
          <button type="button" onClick={() => seek(0)} aria-label="Start again" className="flex size-9 items-center justify-center border border-line text-text-2 hover:text-text">
            <RotateCcw className="size-4" aria-hidden="true" />
          </button>
          <div className="relative flex-1">
            <input
              type="range"
              min={0}
              max={total}
              step={0.05}
              value={t}
              onChange={(e) => {
                setPlaying(false);
                seek(Number(e.target.value));
              }}
              aria-label="Position in the film"
              className="h-1 w-full accent-quantum-2"
            />
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 -top-2 h-1">
              {clipStarts.map((s) => (
                <span key={s} className="absolute top-0 h-1 w-px bg-text-3" style={{ left: `${(s / total) * 100}%` }} />
              ))}
            </div>
          </div>
          <span className="w-20 text-right font-mono text-[11px] tabular-nums text-text-3">
            {clock(Math.floor(t))} / {clock(total)}
          </span>
          {voice && (
            <>
              <button
                type="button"
                onClick={() => {
                  const next = !sound;
                  setSound(next);
                  writeFlag(SOUND_KEY, next);
                  if (next && playing) audioRef.current?.play().then(() => setBlocked(false), () => setBlocked(true));
                }}
                aria-pressed={sound}
                aria-label={sound ? 'Turn the voice off' : 'Turn the voice on'}
                className={`flex size-9 items-center justify-center border transition-colors ${
                  sound && !blocked ? 'border-quantum-2/60 text-quantum-2' : 'border-line text-text-3 hover:text-text'
                }`}
              >
                {sound && !blocked ? <Volume2 className="size-4" aria-hidden="true" /> : <VolumeX className="size-4" aria-hidden="true" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setCaptions((c) => {
                    writeFlag(CC_KEY, !c);
                    return !c;
                  });
                }}
                aria-pressed={captions}
                aria-label={captions ? 'Hide the subtitles' : 'Show the subtitles'}
                className={`flex size-9 items-center justify-center border transition-colors ${
                  captions ? 'border-quantum-2/60 text-quantum-2' : 'border-line text-text-3 hover:text-text'
                }`}
              >
                <Captions className="size-4" aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}