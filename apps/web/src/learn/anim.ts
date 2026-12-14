/** Small helpers for the explanation animations. Every scene is a pure function of time t, in seconds. */

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const easeInOut = (x: number) => {
  const k = clamp01(x);
  return k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
};
export const easeOut = (x: number) => 1 - (1 - clamp01(x)) ** 3;

/** Progress through the window [from, to] of the timeline, eased: 0 before it, 1 after it. */
export const seg = (t: number, from: number, to: number, ease: (x: number) => number = easeInOut) =>
  ease((t - from) / (to - from));

/** 1 inside [from, to], fading in and out over `fade` seconds at each end. */
export const window01 = (t: number, from: number, to: number, fade = 0.3) =>
  Math.min(clamp01((t - from) / fade), clamp01((to - t) / fade));

/** The site's palette, for use inside SVG. */
export const C = {
  ink: 'var(--color-ink)',
  surface: 'var(--color-surface)',
  elevated: 'var(--color-elevated)',
  line: 'var(--color-line)',
  text: 'var(--color-text)',
  text2: 'var(--color-text-2)',
  text3: 'var(--color-text-3)',
  violet: 'var(--color-quantum)',
  cyan: 'var(--color-quantum-2)',
  gold: 'var(--color-lattice)',
  green: 'var(--color-pass)',
  red: 'var(--color-break)',
} as const;

/** Mono labels in SVG, sized for the 640-wide scenes so they stay readable on a phone. */
export const mono = { fontFamily: 'var(--font-mono)' } as const;
export const serif = { fontFamily: 'var(--font-display)' } as const;