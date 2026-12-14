import type { ChapterId } from './chapters';

/**
 * Each room's 3D object: what it shows, its versions and the colours' meaning. The models come from
 * tools/make_room_models.py, built from real data where there is any: the attack runs, the ML-KEM-768 key generation
 * trace and the ACVP results.
 */
export type RoomObjectVariant = { label: string; model: string; note: string };
export type RoomObjectSpec = {
  title: string;
  caption: string;
  /** For the AR viewers' title bar. */
  arTitle: string;
  /** About how big the object is, in metres: in VR it is shown about half a metre across. */
  size: number;
  variants: RoomObjectVariant[];
  legend: { color: string; label: string }[];
  thumb: string;
  /**
   * For the rooms whose object is drawn live from the lab above it (Kyber, Proof): the room's card uses this caption
   * and legend, and the note under the AR button says what AR shows instead. The 3D gallery keeps the reference model.
   */
  live?: { caption: string; legend: { color: string; label: string }[]; arNote: string };
};

const CYAN = '#5EE7F2';
const VIOLET = '#8B7CFF';
const LILAC = '#C7BFFF';
const AMBER = '#F5C26B';
const RED = '#FF6B7A';
const GREEN = '#54DEA0';
const WHITE = '#EDEFF7';
const GREY = '#7D85A8';

export const ROOM_OBJECTS: Partial<Record<ChapterId, RoomObjectSpec>> = {
  threat: {
    title: "Mosca's inequality, as two towers",
    caption:
      "Each block is one year. The left tower is x, how long the data must stay secret, plus y, how long the switch to post-quantum takes. The right tower is z, the years until a quantum computer can read today's traffic. Every block of the left tower above the red Q-Day line is a year in which harvested data can be read.",
    arTitle: "Mosca's inequality",
    size: 0.19,
    variants: [
      { label: 'Q-Day in 10 years', model: 'threat_z10', note: 'x = 10, y = 5, z = 10: x + y = 15 is more than z, so 5 years of secrets are exposed.' },
      { label: 'Q-Day in 20 years', model: 'threat_z20', note: 'z = 20: x + y = 15 is less than z, so this data stays safe, with 5 years to spare.' },
    ],
    legend: [
      { color: VIOLET, label: 'x: how long the data must stay secret' },
      { color: CYAN, label: 'y: how long the switch takes' },
      { color: WHITE, label: 'z: years until Q-Day (an assumption, not a forecast)' },
      { color: RED, label: 'years of exposed secrets' },
    ],
    thumb: 'threat_z10',
  },
  shor: {
    title: 'The hidden rhythm, in 3D',
    caption:
      'Around the ring sit the N possible values. Going up, step x shows the value of a^x mod N, joined in order. Because the sequence repeats, the amber beads, where the value is 1 again, stack up in one straight line. The gap between them is the period r, which is what Shor\u2019s algorithm finds.',
    arTitle: 'The hidden rhythm',
    size: 0.22,
    variants: [
      { label: 'N = 15, a = 7', model: 'shor_15', note: '7^x mod 15 runs 1, 7, 4, 13, then 1 again: the period r is 4.' },
      { label: 'N = 21, a = 2', model: 'shor_21', note: '2^x mod 21 runs 1, 2, 4, 8, 16, 11, then 1 again: r = 6.' },
      { label: 'N = 35, a = 2', model: 'shor_35', note: '2^x mod 35 takes 12 steps to come back to 1: r = 12.' },
    ],
    legend: [
      { color: CYAN, label: 'a^x mod N at step x' },
      { color: AMBER, label: 'value 1, once every r steps' },
      { color: LILAC, label: 'the steps, in order' },
      { color: GREY, label: 'the N possible values' },
    ],
    thumb: 'shor_15',
  },
  grover: {
    title: 'Amplitude city',
    caption:
      "32 items, one bar each. A bar's height is the chance of reading that item when you measure. Each round of Grover's algorithm moves chance from the other 31 items to the marked one; after 4 rounds, about (\u03c0/4)\u221a32, it is almost certain.",
    arTitle: 'Amplitude city',
    size: 0.2,
    variants: [
      { label: 'Round 0', model: 'grover_r0', note: 'Before any round: every item has the same 3.1% chance.' },
      { label: '1', model: 'grover_r1', note: 'After 1 round: the marked item 25.8%, each other item 2.4%.' },
      { label: '2', model: 'grover_r2', note: 'After 2 rounds: 60.2% against 1.3%.' },
      { label: '3', model: 'grover_r3', note: 'After 3 rounds: 89.7% against 0.3%.' },
      { label: '4', model: 'grover_r4', note: 'After 4 rounds: 99.9%. One more round would overshoot and lower it again.' },
    ],
    legend: [
      { color: AMBER, label: 'the marked item' },
      { color: LILAC, label: 'the other 31 items' },
    ],
    thumb: 'grover_r4',
  },
  lattice: {
    title: 'One lattice, two bases',
    caption:
      'The points are one lattice. Switch between two bases for it: a long, skewed one and the short one LLL finds. Both build exactly the same points, because each long arrow is a whole-number mix of the short ones. Finding short arrows is what LLL does here, and what ML-KEM keeps out of reach: its secret has 768 numbers.',
    arTitle: 'One lattice, two bases',
    size: 0.3,
    variants: [
      { label: 'Long, skewed basis', model: 'lattice_long', note: 'Arrows of length 7.1, 10.3 and 19.3: they reach far outside the points around the origin.' },
      { label: 'Short basis from LLL', model: 'lattice_short', note: 'Arrows of length 1.7, 2.2 and 2.2, for the very same points.' },
    ],
    legend: [
      { color: LILAC, label: 'lattice points' },
      { color: AMBER, label: 'the long, skewed basis' },
      { color: CYAN, label: 'the short basis LLL finds' },
    ],
    thumb: 'lattice_short',
  },
  attack: {
    title: 'Where the attack stops',
    caption:
      "Fifty real runs of this room's attack: n from 16 to 88, five seeded instances each. A cyan bar recovered the secret, a red one did not; height is how long LLL took, up to 2.1 seconds. Every run up to n = 64 wins, 4 of 5 at 72, 1 of 5 at 80 and none at 88. ML-KEM-768's secret has 768 numbers.",
    arTitle: 'Where the attack stops',
    size: 0.24,
    variants: [{ label: 'n = 16 to 88', model: 'attack_cliff', note: 'Times are from one run on our machine; the wins and losses are the same anywhere.' }],
    legend: [
      { color: CYAN, label: 'recovered the secret' },
      { color: RED, label: 'failed' },
      { color: WHITE, label: 'one mark per n' },
    ],
    thumb: 'attack_cliff',
  },
  kyber: {
    title: 'ML-KEM-768 key generation, in 3D',
    caption:
      "Real numbers from ML-KEM-768 key generation, for NIST's first ML-KEM-768 test vector. Every polynomial is a ring of 256 coefficients. The public matrix A is 3 \u00d7 3 rings of random-looking values. The secret s and the noise e are tiny, only \u22122 to 2, drawn about 120 times taller so you can see them. t = A\u00b7s + e looks as random as A: given A and t, finding s is the problem ML-KEM rests on.",
    arTitle: 'ML-KEM-768 key generation',
    size: 0.27,
    variants: [{ label: 't = A\u00b7s + e', model: 'kyber_module', note: 'We checked that A\u00b7s + e equals t, coefficient by coefficient, mod 3329.' }],
    live: {
      caption:
        "The run the Glass Box above has just computed, live, in three stations. Key generation: the public matrix A, 3 \u00d7 3 rings of 256 coefficients, the small secret s and noise e (drawn taller so you can see them) and the public key t. Encapsulation: the ciphertext u and v. Decapsulation: Alice's and Bob's copies of the 32-byte shared key, byte by byte, joined in green where they agree. Flip a bit of the ciphertext and Bob's check fails: he returns a different key, and the joins turn red.",
      legend: [
        { color: CYAN, label: 'above 0 (in s and e: +1)' },
        { color: VIOLET, label: 'below 0 (in s and e: \u22122)' },
        { color: AMBER, label: 's or e: +2; the shared key\u2019s bytes' },
        { color: LILAC, label: 's or e: \u22121' },
        { color: GREY, label: 's or e: 0' },
        { color: GREEN, label: 'Alice\u2019s and Bob\u2019s byte agree' },
        { color: RED, label: 'they differ' },
      ],
      arNote: "AR and the 3D gallery show NIST's first ML-KEM-768 test vector, key generation only.",
    },
    legend: [
      { color: CYAN, label: 'above 0 (in s and e: +1)' },
      { color: VIOLET, label: 'below 0 (in s and e: \u22122)' },
      { color: AMBER, label: 's or e: +2' },
      { color: LILAC, label: 's or e: \u22121' },
      { color: GREY, label: 's or e: 0' },
    ],
    thumb: 'kyber_module',
  },
  proof: {
    title: 'The proof wall',
    caption:
      "One cube for each of NIST's 240 ACVP test vectors, for ML-KEM-512, -768 and -1024. Bands from the top: key generation (25), encapsulation (25), decapsulation (10), and the two key checks (10 each). Every cube is green because every vector passes, in our test suite and live in this room.",
    arTitle: 'The proof wall',
    size: 0.24,
    variants: [{ label: '240 of 240', model: 'proof_wall', note: 'Run them yourself above: each square in the grid is one of these cubes.' }],
    legend: [{ color: GREEN, label: 'a NIST test vector that passes' }],
    live: {
      caption:
        "One cube for each of NIST's 240 ACVP test vectors: ML-KEM-512, -768 and -1024 in three columns, with bands from the top for key generation (25), encapsulation (25), decapsulation (10) and the two key checks (10 each). This wall is live: it fills as the room above runs the vectors, and a vector that fails, like the answer you break on purpose, turns red and pulses here too. Point at a cube to see which test it is; click it to open it in the room's inspector above.",
      legend: [
        { color: '#2B3456', label: 'not run yet' },
        { color: CYAN, label: 'running' },
        { color: GREEN, label: 'passed' },
        { color: RED, label: 'failed' },
      ],
      arNote: 'AR shows the reference wall, with all 240 passing.',
    },
    thumb: 'proof_wall',
  },
};