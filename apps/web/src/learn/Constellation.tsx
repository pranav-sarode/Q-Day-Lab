import { Link } from 'react-router';
import { CHAPTERS, type ChapterId, roomHref } from './chapters';
import { roomsDone, starsOf, statusOf, xpOf } from './game';
import { useProgress } from './progress';

/**
 * The lab as a constellation: one star per chapter, joined in reading order, plus the side-by-side page between
 * Shor and the lattice attack. Rooms not opened yet are dim, rooms in progress are lit in their colour, finished
 * rooms glow (and twinkle, unless motion is reduced). Each star is a link into its room.
 */

const SPOTS: Record<ChapterId, [number, number]> = {
  threat: [7, 80],
  shor: [21, 50],
  grover: [35, 74],
  lattice: [47, 40],
  attack: [62, 62],
  kyber: [78, 36],
  proof: [92, 14],
};
const VERSUS: [number, number] = [56, 12];

export function Constellation({ title = 'Your map of the lab' }: { title?: string }) {
  const progress = useProgress();
  const done = roomsDone(progress);
  const path = CHAPTERS.map((c) => SPOTS[c.id]);

  return (
    <section aria-labelledby="map-title" className="relative">
      <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-line pb-3">
        <h2 id="map-title" className="hud-label text-text-3">
          {title}
        </h2>
        <p className="font-mono text-[11px] text-text-3">
          {done} of {CHAPTERS.length} rooms done &middot; hidden qubits {progress.qubits.length} of {CHAPTERS.length} &middot; XP{' '}
          {xpOf(progress)}
        </p>
      </div>
      <div className="relative mx-auto mt-4 aspect-[16/9] w-full max-w-5xl sm:aspect-[16/7]">
        <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
          {path.slice(1).map(([x, y], i) => {
            const [px, py] = path[i]!;
            const lit = statusOf(progress, CHAPTERS[i]!.id) === 'done' && statusOf(progress, CHAPTERS[i + 1]!.id) === 'done';
            return (
              <line
                key={i}
                x1={px}
                y1={py}
                x2={x}
                y2={y}
                vectorEffect="non-scaling-stroke"
                strokeWidth={lit ? 2 : 1}
                stroke={lit ? 'rgb(245 194 107 / 0.85)' : 'rgb(124 132 168 / 0.35)'}
                className={lit ? 'drop-shadow-[0_0_6px_rgb(245_194_107/0.8)]' : undefined}
              />
            );
          })}
          {(['shor', 'attack'] as const).map((id) => (
            <line
              key={id}
              x1={SPOTS[id][0]}
              y1={SPOTS[id][1]}
              x2={VERSUS[0]}
              y2={VERSUS[1]}
              vectorEffect="non-scaling-stroke"
              strokeWidth={1}
              strokeDasharray="4 5"
              stroke="rgb(94 231 242 / 0.45)"
            />
          ))}
        </svg>
        <ol className="absolute inset-0">
          {CHAPTERS.map((c) => {
            const status = statusOf(progress, c.id);
            const stars = starsOf(progress, c.id);
            const [x, y] = SPOTS[c.id];
            const label = c.kind === 'interlude' ? `Interlude ${c.name}` : `Room ${c.code}, ${c.name}`;
            const state = status === 'done' ? `done, ${stars} of 3 stars` : status === 'open' ? 'in progress' : 'not opened yet';
            return (
              <li key={c.id} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${x}%`, top: `${y}%` }}>
                <Link to={roomHref(c)} aria-label={`${label}: ${state}`} className={`group flex flex-col items-center gap-1.5 outline-none ${c.accent}`}>
                  <span
                    aria-hidden="true"
                    className={`block rounded-full transition-transform duration-300 group-hover:scale-125 group-focus-visible:scale-125 group-focus-visible:ring-2 group-focus-visible:ring-quantum-2/70 motion-reduce:transition-none ${
                      status === 'done'
                        ? 'size-4 bg-current shadow-[0_0_14px_currentColor,0_0_34px_currentColor] motion-safe:animate-[twinkle_3.2s_ease-in-out_infinite]'
                        : status === 'open'
                          ? 'size-3 border-2 border-current bg-ink shadow-[0_0_10px_currentColor]'
                          : 'size-2.5 border border-text-3/50 bg-ink'
                    }`}
                  />
                  <span
                    aria-hidden="true"
                    className={`whitespace-nowrap font-mono text-[10px] tracking-[0.12em] transition-colors sm:text-[11px] ${status === 'new' ? 'text-text-3' : 'text-text-2'} group-hover:text-text`}
                  >
                    <span className={c.accent}>{c.code}</span> <span className="hidden sm:inline">{c.name}</span>
                    {stars > 0 && <span className="ml-1 text-lattice">{'\u2605'.repeat(stars)}</span>}
                  </span>
                </Link>
              </li>
            );
          })}
          <li className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${VERSUS[0]}%`, top: `${VERSUS[1]}%` }}>
            <Link to="/versus" aria-label="Shor vs noise, side by side" className="group flex flex-col items-center gap-1.5 text-quantum-2 outline-none">
              <span
                aria-hidden="true"
                className="block size-3 rotate-45 border-2 border-current bg-ink shadow-[0_0_10px_currentColor] transition-transform duration-300 group-hover:scale-125 group-focus-visible:scale-125 group-focus-visible:ring-2 group-focus-visible:ring-quantum-2/70 motion-reduce:transition-none"
              />
              <span aria-hidden="true" className="whitespace-nowrap font-mono text-[10px] tracking-[0.12em] text-text-2 group-hover:text-text sm:text-[11px]">
                <span className="text-quantum-2">VS</span> <span className="hidden sm:inline">Shor vs noise</span>
              </span>
            </Link>
          </li>
        </ol>
      </div>
      <p className="mt-3 text-center font-mono text-[11px] text-text-3">
        Each room also hides a golden qubit marked &ldquo;?&rdquo; near the edge of the screen. Bring the cursor close to measure it.
      </p>
    </section>
  );
}