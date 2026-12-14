import { useEffect, useRef } from 'react';
import { useLocation, useSearchParams } from 'react-router';

export type LabQuery = {
  /** The step from ?step=, numbered from 0 here (the address numbers from 1, as the screen does). */
  step?: number;
  text: (name: string) => string | null;
  num: (name: string) => number | undefined;
};

/**
 * Lets a link set up a room: /shor?N=21&a=2&step=4#lab opens Shor Lab on N = 21, a = 2 at step 04. Each room passes
 * a function that applies what it understands and ignores the rest. It runs on every navigation, so following the
 * same link twice resets the room again.
 */
export function useLabQuery(apply: (query: LabQuery) => void) {
  const [params] = useSearchParams();
  const { key } = useLocation();
  const signature = params.toString();
  const latest = useRef(apply);

  useEffect(() => {
    latest.current = apply;
  });

  useEffect(() => {
    if (!signature) return;
    const raw = Number(params.get('step'));
    latest.current({
      step: Number.isInteger(raw) && raw >= 1 ? raw - 1 : undefined,
      text: (name) => params.get(name),
      num: (name) => {
        const value = params.get(name);
        if (value === null || value.trim() === '') return undefined;
        const n = Number(value);
        return Number.isFinite(n) ? n : undefined;
      },
    });
  }, [signature, key]);
}