export type Room = {
  code: string;
  slug: string;
  name: string;
  status: string;
  tagline: string;
  accent: string;
  dot: string;
  edge: string;
  steps: string[];
};

export const ROOMS: Room[] = [
  {
    code: '00',
    slug: '',
    name: 'The Threat',
    status: 'Harvest now, decrypt later',
    tagline: 'Why data encrypted today could be read by a quantum computer tomorrow.',
    accent: 'text-quantum',
    dot: 'bg-quantum',
    edge: 'border-quantum/60',
    steps: ['Encrypt today', 'Harvest', 'Store', 'Q-Day', 'Decrypt'],
  },
  {
    code: '01',
    slug: 'shor',
    name: 'Shor Lab',
    status: 'Statevector simulator',
    tagline: 'Watch period finding factor 15 and 21 on a simulated quantum computer.',
    accent: 'text-quantum',
    dot: 'bg-quantum',
    edge: 'border-quantum/60',
    steps: ['Superpose', 'Modular exponentiation', 'Inverse QFT', 'Measure', 'Continued fractions', 'Factors', 'Real chips'],
  },
  {
    code: '02',
    slug: 'lattice',
    name: 'Lattice Lab',
    status: '2D \u00b7 Gauss reduction',
    tagline: 'Drag a 2D lattice basis and watch Gauss reduction find the shortest vector.',
    accent: 'text-lattice',
    dot: 'bg-lattice',
    edge: 'border-lattice/60',
    steps: ['Pick a basis', 'Order by length', 'Project (\u03bc)', 'Size-reduce', 'Shortest vector'],
  },
  {
    code: '03',
    slug: 'attack',
    name: 'Attack Lab',
    status: 'Toy LWE \u00b7 LLL',
    tagline: 'Run LLL against toy LWE and see exactly where the attack stops working.',
    accent: 'text-break',
    dot: 'bg-break',
    edge: 'border-break/60',
    steps: ['Secret s', 'Publish b = As + e', 'Build the lattice', 'Run LLL', 'Recover s or fail', 'Where it stops'],
  },
  {
    code: '04',
    slug: 'kyber',
    name: 'Kyber Glass Box',
    status: 'ML-KEM-768 \u00b7 k = 3 \u00b7 q = 3329',
    tagline: 'Step through ML-KEM-768 key generation, encapsulation and decapsulation.',
    accent: 'text-quantum-2',
    dot: 'bg-quantum-2',
    edge: 'border-quantum-2/60',
    steps: ['KeyGen', 'Encaps', 'Decaps', 'Flip a bit', 'Implicit rejection', 'Messenger'],
  },
  {
    code: '05',
    slug: 'proof',
    name: 'Proof Room',
    status: 'NIST ACVP \u00b7 240 vectors',
    tagline: 'Run all 240 NIST ACVP test vectors against our ML-KEM, live in your browser.',
    accent: 'text-pass',
    dot: 'bg-pass',
    edge: 'border-pass/60',
    steps: ['Load vectors', 'keyGen \u00b7 75', 'Encapsulation \u00b7 75', 'Decapsulation \u00b7 30', 'Key checks \u00b7 60', 'Cross-check'],
  },
];