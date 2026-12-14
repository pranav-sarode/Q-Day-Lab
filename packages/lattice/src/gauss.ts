export type Vec2 = [number, number];
export type Basis2 = [Vec2, Vec2];

export const dot2 = (a: Vec2, b: Vec2) => a[0] * b[0] + a[1] * b[1];
export const norm2 = (a: Vec2) => dot2(a, a);

/** Signed determinant: the signed area of the parallelogram the two vectors span. */
export const det2 = (b: Basis2) => b[0][0] * b[1][1] - b[0][1] * b[1][0];

export type GaussStep =
  | { kind: 'swap'; basis: Basis2 }
  | { kind: 'project'; ratio: number; mu: number; basis: Basis2 }
  | { kind: 'reduce'; mu: number; basis: Basis2 }
  | { kind: 'done'; basis: Basis2 };

/**
 * Lagrange-Gauss reduction of a 2D lattice basis, recorded step by step. Keep b1 the shorter vector, subtract
 * the nearest whole multiple of b1 from b2 (mu = round(<b1, b2> / <b1, b1>)), swap when b2 becomes shorter,
 * and stop when nothing gets shorter. The final b1 is a shortest nonzero vector of the lattice.
 */
export function gaussReduce(input: Basis2): { basis: Basis2; steps: GaussStep[] } {
  if (det2(input) === 0) throw new Error('The two vectors are parallel, so they do not span a 2D lattice');
  let b1: Vec2 = [input[0][0], input[0][1]];
  let b2: Vec2 = [input[1][0], input[1][1]];
  const steps: GaussStep[] = [];
  const snapshot = (): Basis2 => [
    [b1[0], b1[1]],
    [b2[0], b2[1]],
  ];
  if (norm2(b1) > norm2(b2)) {
    [b1, b2] = [b2, b1];
    steps.push({ kind: 'swap', basis: snapshot() });
  }
  for (;;) {
    const ratio = dot2(b1, b2) / norm2(b1);
    const mu = Math.round(ratio);
    steps.push({ kind: 'project', ratio, mu, basis: snapshot() });
    if (mu === 0) break;
    b2 = [b2[0] - mu * b1[0], b2[1] - mu * b1[1]];
    steps.push({ kind: 'reduce', mu, basis: snapshot() });
    if (norm2(b2) >= norm2(b1)) break;
    [b1, b2] = [b2, b1];
    steps.push({ kind: 'swap', basis: snapshot() });
  }
  steps.push({ kind: 'done', basis: snapshot() });
  return { basis: snapshot(), steps };
}