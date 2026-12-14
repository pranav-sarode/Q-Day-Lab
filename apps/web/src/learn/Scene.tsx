import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { useInView } from './Reveal';
import { RichText } from './RichText';

export type Caption = { at: number; text: string };

/** What a film passes to each scene: the time to draw. Without it the scene runs its own clock. */
export type FilmSceneProps = { time?: number };

export function usePrefersReducedMotion(): boolean {
  const [reduce, setReduce] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduce(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);
  return reduce;
}

export function captionAt(captions: Caption[], t: number): string {
  let text = captions[0]?.text ?? '';
  for (const c of captions) if (c.at <= t + 1e-6) text = c.text;
  return text;
}

type SceneProps = {
  /** What the animation shows, for screen readers. */
  label: string;
  duration: number;
  captions: Caption[];
  /** Draws the frame at time t. Return SVG elements; the scene supplies the <svg>. */
  children: (t: number) => ReactNode;
  viewBox?: string;
  /** Drive the scene from outside (films, video export): no controls, no clock of its own. */
  time?: number;
};

/**
 * One explanation animation: plays once when it first scrolls into view, pauses off screen, and can be paused,
 * replayed or scrubbed. Captions follow the timeline. With reduced motion it starts at the end, paused, and the
 * scrubber still steps through it.
 */
export function Scene({ label, duration, captions, children, viewBox = '0 0 640 360', time }: SceneProps) {
  const [ref, visible] = useInView<HTMLDivElement>({ once: false, rootMargin: '0px', threshold: 0.3 });
  const reduce = usePrefersReducedMotion();
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const tRef = useRef(0);
  const started = useRef(false);
  const controlled = time !== undefined;

  useEffect(() => {
    if (controlled || !visible || started.current) return;
    started.current = true;
    if (reduce) {
      tRef.current = duration;
      setT(duration);
    } else {
      setPlaying(true);
    }
  }, [controlled, visible, reduce, duration]);

  useEffect(() => {
    if (controlled || !playing || !visible) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const next = Math.min(duration, tRef.current + dt);
      tRef.current = next;
      setT(next);
      if (next >= duration) {
        setPlaying(false);
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [controlled, playing, visible, duration]);

  const now = controlled ? time : t;
  const caption = captionAt(captions, now);

  function toggle() {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (tRef.current >= duration) {
      tRef.current = 0;
      setT(0);
    }
    setPlaying(true);
  }

  function replay() {
    tRef.current = 0;
    setT(0);
    setPlaying(true);
  }

  function scrub(value: number) {
    setPlaying(false);
    tRef.current = value;
    setT(value);
  }

  return (
    <figure ref={ref} className="flex flex-col gap-3">
      <div className="relative overflow-hidden border border-line bg-ink/70">
        <svg viewBox={viewBox} role="img" aria-label={label} className="block h-auto w-full">
          {children(now)}
        </svg>
      </div>
      <figcaption className="min-h-[3.25rem] text-sm leading-relaxed text-text-2" aria-live={playing ? 'off' : 'polite'}>
        <RichText text={caption} />
      </figcaption>
      {!controlled && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggle}
            aria-label={playing ? 'Pause the animation' : 'Play the animation'}
            className="flex size-8 shrink-0 items-center justify-center border border-line text-text-2 transition-colors hover:border-text-3 hover:text-text"
          >
            {playing ? <Pause className="size-3.5" aria-hidden="true" /> : <Play className="size-3.5" aria-hidden="true" />}
          </button>
          <button
            type="button"
            onClick={replay}
            aria-label="Replay from the start"
            className="flex size-8 shrink-0 items-center justify-center border border-line text-text-2 transition-colors hover:border-text-3 hover:text-text"
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
          </button>
          <input
            type="range"
            min={0}
            max={duration}
            step={0.05}
            value={now}
            onChange={(e) => scrub(Number(e.target.value))}
            aria-label="Position in the animation"
            className="h-1 flex-1 accent-quantum-2"
          />
          <span className="w-12 text-right font-mono text-[11px] tabular-nums text-text-3">
            {now.toFixed(1)}s
          </span>
        </div>
      )}
    </figure>
  );
}