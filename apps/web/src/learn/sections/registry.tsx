import { type ComponentType, Suspense, lazy } from 'react';
import type { ChapterId } from '../chapters';

/**
 * The "Understand it" section of each chapter, loaded only when that chapter opens. Room 00's lives on the landing
 * page, under its lab. Each chapter's section is added here as it is written.
 */
const SECTIONS: Partial<Record<ChapterId, ComponentType>> = {
  shor: lazy(() => import('./ShorLearn')),
  grover: lazy(() => import('./GroverLearn')),
  lattice: lazy(() => import('./LatticeLearn')),
  attack: lazy(() => import('./AttackLearn')),
  kyber: lazy(() => import('./KyberLearn')),
  proof: lazy(() => import('./ProofLearn')),
};

export function ChapterLearn({ id }: { id: ChapterId }) {
  const Section = SECTIONS[id];
  if (!Section) return null;
  return (
    <Suspense
      fallback={
        <p className="hud-label mx-auto max-w-6xl px-6 py-20 text-text-3 motion-safe:animate-pulse">Loading the explanation&hellip;</p>
      }
    >
      <Section />
    </Suspense>
  );
}