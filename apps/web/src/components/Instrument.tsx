import { type ReactNode, useEffect } from 'react';
import { useLocation } from 'react-router';
import { Check } from 'lucide-react';
import { chapterAt } from '../learn/chapters';
import { markStep } from '../learn/progress';
import { RoomComplete } from '../learn/RoomComplete';

type InstrumentProps = {
  controls: ReactNode;
  stage: ReactNode;
  readout: ReactNode;
  steps: string[];
  edge: string;
  activeStep?: number;
};

const vignette = 'radial-gradient(120% 90% at 50% 45%, transparent 55%, rgb(7 8 13 / 0.85))';

/**
 * Controls | Stage | Readout, with the steps rail underneath (on wide screens its right end is left free for Ask Q). The instrument fills at least the window, and when a
 * step needs more height than the window has, it grows and the page scrolls: panels never hide content behind their
 * own scrollbars. The stage's content (each room passes one div, absolutely positioned) is put back into the flow so
 * it can set the height. Below 1024 px wide the panels stack.
 *
 * The steps rail is a quest log: steps already passed carry a check, the current one glows, and on wide screens a
 * counter reads "Step 3 of 7" over a row of dots. Each step reached is saved to the reader's progress, and the last
 * one finishes the room: its complete card appears under the rail.
 */
export function Instrument({ controls, stage, readout, steps, edge, activeStep = 0 }: InstrumentProps) {
  const { pathname } = useLocation();
  const chapter = chapterAt(pathname);
  const last = activeStep >= steps.length - 1;

  useEffect(() => {
    if (chapter) markStep(chapter.id, activeStep, steps.length);
  }, [chapter, activeStep, steps.length]);

  return (
    <div id="lab" className="grid flex-1 scroll-mt-[var(--chrome-h)] grid-cols-[minmax(0,1fr)] gap-3 p-3 lg:grid-cols-[17rem_minmax(0,1fr)_19rem] lg:grid-rows-[1fr_auto]">
      <Panel title="Controls">{controls}</Panel>
      <section className="relative min-h-[60vh] overflow-hidden border border-line bg-ink hud-grid lg:min-h-0 [&>div:last-child]:relative [&>div:last-child]:min-h-full">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ background: vignette }} />
        <Corners />
        {stage}
      </section>
      <Panel title="Readout">{readout}</Panel>
      <div className="flex min-w-0 items-stretch gap-2 rounded-[0.875rem] border border-line bg-surface/80 p-2 lg:col-span-3 lg:pr-[13rem]">
        <div aria-hidden="true" className="hidden shrink-0 flex-col justify-center gap-1.5 px-2 2xl:flex">
          <span className="hud-label whitespace-nowrap text-text-2">
            Step {activeStep + 1} of {steps.length}
          </span>
          <span className="flex gap-1">
            {steps.map((step, i) => (
              <span
                key={step}
                className={`size-1.5 rounded-full ${i < activeStep ? 'bg-pass' : i === activeStep ? 'bg-text shadow-[0_0_8px_rgb(237_239_247/0.9)]' : 'bg-line'}`}
              />
            ))}
          </span>
        </div>
        <ol aria-label={`Steps of this lab: step ${activeStep + 1} of ${steps.length}`} className="flex min-w-0 flex-1 gap-2 overflow-x-auto">
          {steps.map((step, i) => (
            <li
              key={step}
              aria-current={i === activeStep ? 'step' : undefined}
              className={`relative flex min-w-44 flex-1 items-center gap-3 border px-3 py-2 transition-shadow duration-500 lg:min-w-0 lg:gap-2.5 lg:px-2.5 ${
                i === activeStep
                  ? `${edge} bg-elevated text-text shadow-[0_0_24px_-6px_rgb(139_124_255/0.75)]`
                  : i < activeStep
                    ? 'border-line text-text-2'
                    : 'border-line text-text-3'
              }`}
            >
              {i < activeStep ? (
                <span className="grid size-5 shrink-0 place-items-center rounded-full bg-pass/15 text-pass">
                  <Check className="size-3" aria-hidden="true" />
                  <span className="sr-only">Done: </span>
                </span>
              ) : (
                <span className="hud-label">{String(i + 1).padStart(2, '0')}</span>
              )}
              <span className="text-sm text-balance leading-snug lg:text-[0.8125rem] 2xl:text-sm">{step}</span>
            </li>
          ))}
        </ol>
      </div>
      {chapter && last && <RoomComplete chapter={chapter} />}
    </div>
  );
}

export function Panel({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <section className="relative flex flex-col border border-line bg-surface/80">
      <Corners />
      <h2 className="hud-label border-b border-line px-4 py-2.5 text-text-2">{title}</h2>
      <div className="flex-1 overflow-auto p-4">{children}</div>
    </section>
  );
}

/** Four lit arcs on a framed panel's rounded corners (the panel's radius is set in styles.css). */
export function Corners() {
  const base = 'pointer-events-none absolute size-3.5 border-text-3';
  return (
    <span aria-hidden="true" data-corners>
      <span className={`${base} -left-px -top-px rounded-tl-[0.875rem] border-l border-t`} />
      <span className={`${base} -right-px -top-px rounded-tr-[0.875rem] border-r border-t`} />
      <span className={`${base} -bottom-px -left-px rounded-bl-[0.875rem] border-b border-l`} />
      <span className={`${base} -bottom-px -right-px rounded-br-[0.875rem] border-b border-r`} />
    </span>
  );
}