import type { ChapterId } from '../chapters';
import type { TermId } from '../glossary';

/**
 * What Ask Q knows without any model: short, checked answers to the questions people ask most, and a plain-words
 * explanation of every step of every lab. Answers use the glossary's tiny markup (2^128 becomes a superscript).
 */
export type AskAction =
  | { kind: 'go'; label: string; to: string }
  | { kind: 'term'; label: string; id: TermId }
  | { kind: 'tour'; label: string };

export type Answer = { text: string; actions?: AskAction[]; source: string };

export type Faq = {
  id: string;
  /** The question as a person might ask it. */
  q: string;
  /** Extra words and phrasings that should find this answer. */
  keys: string;
  a: string;
  actions?: AskAction[];
  chapter?: ChapterId;
};

export const FAQS: Faq[] = [
  {
    id: 'q',
    q: 'Who are you, and what can you do?',
    keys: 'who are you q guide assistant helper bot help what can you do how do i use you navigate take me guide me',
    a: "I'm Q, the lab's guide. I can take you anywhere (\u201ctake me to the lattice lab\u201d, \u201cnext\u201d, \u201cback\u201d, \u201cshow me all the rooms\u201d), explain the step you're on, play a room's film, start the guided tour, and answer questions about Q-Day, Shor's algorithm, Grover, lattices and ML-KEM from this lab's own checked notes.",
    actions: [{ kind: 'tour', label: 'Start the guided tour' }],
  },
  {
    id: 'credits',
    q: 'Who made Q-Day Lab?',
    keys: 'who made make built build created creator author maker credits credit team members abhi priyanka pranav developer designer behind entangled signature signed qutrit',
    a: 'Pranav, Priyanka and Abhi made Q-Day Lab (\u201centangled\u201d it, as the footer puts it) for Quantum Learn-a-thon 2026, Track 4: Post-Quantum Cryptography. The footer shows the three of them as a qutrit in equal superposition: point at it and it collapses to one name, each with probability 1/3.',
  },
  {
    id: 'spatial',
    q: 'Can I see it in 3D, AR or VR?',
    keys: 'spatial 3d three dimensions ar augmented reality vr virtual reality headset phone desk hold spin rotate model lattice bloch sphere',
    a: "Yes, in the spatial lab. A real 3D lattice whose long, skewed basis LLL shortens while you watch, and a qubit's Bloch sphere that turns with each gate. On an iPhone, iPad or Android phone, View in AR puts them on your desk; in a VR headset's browser, Enter VR puts you inside.",
    actions: [{ kind: 'go', label: 'Open the spatial lab', to: '/spatial' }],
  },
  {
    id: 'playground',
    q: 'Can I build my own quantum circuit?',
    keys: 'playground build my own circuit gates sandbox try qubits bell pair entangle bloch sphere experiment play cnot hadamard',
    a: "Yes, in the qubit playground. Put H, X, CX and eight more gates on up to four qubits, step through the circuit, and watch every amplitude and each qubit's Bloch sphere. Its engine gives Qiskit's answers to within 10^{-12} (checked on 305 circuits), and it writes your circuit out as a Qiskit program.",
    actions: [
      { kind: 'go', label: 'Open the qubit playground', to: '/playground' },
      { kind: 'go', label: 'Start from a Bell pair', to: '/playground?preset=bell' },
    ],
  },
  {
    id: 'qday',
    q: 'What is Q-Day?',
    keys: 'q-day qday when quantum break day date',
    a: "Q-Day is the day a quantum computer becomes big and reliable enough to break today's public-key cryptography (RSA, Diffie-Hellman, elliptic curves) with Shor's algorithm. Nobody knows the date, and no machine is close yet, but data recorded today could be read on that day.",
    actions: [{ kind: 'go', label: 'See it happen in Room 00', to: '/?step=4#lab' }],
    chapter: 'threat',
  },
  {
    id: 'today',
    q: 'Can a quantum computer break RSA today?',
    keys: 'today now currently already broken rsa-2048 right now possible',
    a: "No. The largest machines have a few thousand noisy qubits. Breaking RSA-2048 is estimated to need under a million noisy qubits running for under a week (Gidney, 2025), and they must stay accurate for days. The worry is data recorded now and decrypted later.",
    actions: [{ kind: 'go', label: 'See the qubit gap', to: '/shor#understand' }],
    chapter: 'shor',
  },
  {
    id: 'hndl',
    q: 'What is harvest now, decrypt later?',
    keys: 'harvest store record later hndl eavesdrop copy',
    a: 'An attacker records encrypted traffic today and stores it until a quantum computer can break the key exchange. Copying is cheap and ciphertext never expires, so secrets that must last years are already at risk.',
    actions: [
      { kind: 'go', label: 'Watch the harvest in Room 00', to: '/?step=2#lab' },
      { kind: 'term', label: 'Glossary: harvest now, decrypt later', id: 'hndl' },
    ],
    chapter: 'threat',
  },
  {
    id: 'mosca',
    q: "What is Mosca's inequality?",
    keys: 'mosca inequality x y z shelf-life migration time',
    a: "If x is how long your data must stay secret, y how long switching to new cryptography takes and z the time until a quantum computer can read it, you are in trouble when x + y > z. Room 00 has a calculator.",
    actions: [{ kind: 'go', label: "Try Mosca's calculator", to: '/#mosca' }],
    chapter: 'threat',
  },
  {
    id: 'shor-how',
    q: "How does Shor's algorithm break RSA?",
    keys: 'shor algorithm break rsa factor factoring period how works',
    a: "It turns factoring into finding the period r of a^x mod N. A quantum computer finds r with interference (the inverse quantum Fourier transform), then ordinary maths finishes: continued fractions give r, and gcd(a^{r/2} \u00b1 1, N) gives the factors.",
    actions: [
      { kind: 'go', label: 'Open Shor Lab', to: '/shor#lab' },
      { kind: 'go', label: 'The idea, animated', to: '/shor#understand' },
    ],
    chapter: 'shor',
  },
  {
    id: 'shor-dh',
    q: "Does Shor's algorithm also break Diffie-Hellman and elliptic curves?",
    keys: 'diffie hellman elliptic curve ecc x25519 ecdh discrete log break also',
    a: 'Yes. The discrete logarithm behind Diffie-Hellman and elliptic curves is also a hidden-period problem, so the same idea breaks X25519 and ECDSA. Estimates even suggest elliptic-curve keys need fewer qubits than RSA keys.',
    actions: [{ kind: 'go', label: 'See how, in Shor Lab', to: '/shor#understand' }],
    chapter: 'shor',
  },
  {
    id: 'aes',
    q: 'Does a quantum computer break AES?',
    keys: 'aes symmetric grover break aes-256 aes-128 cipher safe survive',
    a: "No. AES has no hidden period for Shor's algorithm. The best known quantum attack is Grover's search, a square-root speed-up: AES-256 still needs about 2^128 steps, as hard as AES-128 is for today's computers.",
    actions: [{ kind: 'go', label: 'Open the Grover interlude', to: '/grover#lab' }],
    chapter: 'grover',
  },
  {
    id: 'hash',
    q: 'Are hash functions like SHA-256 safe from quantum computers?',
    keys: 'hash sha-256 sha256 sha-3 quantum safe grover preimage',
    a: "Mostly, yes. Grover's algorithm gives only a square-root speed-up, so finding a SHA-256 preimage would still take about 2^128 steps. That's why hash-based signatures (SLH-DSA) are one of the post-quantum standards.",
    actions: [{ kind: 'term', label: 'Glossary: SHA-256', id: 'sha-256' }],
  },
  {
    id: 'mlkem',
    q: 'What is ML-KEM (Kyber)?',
    keys: 'ml-kem mlkem kyber kem what is fips 203 crystals',
    a: "ML-KEM is NIST's post-quantum key encapsulation mechanism, standardised as FIPS 203 in 2024 and based on CRYSTALS-Kyber. Two parties use it to agree a 32-byte secret key; its security rests on module-LWE, a lattice problem with no known fast quantum attack.",
    actions: [
      { kind: 'go', label: 'Look inside, in the Kyber Glass Box', to: '/kyber#lab' },
      { kind: 'term', label: 'Glossary: ML-KEM', id: 'ml-kem' },
    ],
    chapter: 'kyber',
  },
  {
    id: 'sizes',
    q: 'How big are ML-KEM-768 keys and ciphertexts?',
    keys: 'size sizes bytes key length public key ciphertext how big ek dk',
    a: 'ML-KEM-768: encapsulation (public) key 1,184 bytes, decapsulation (private) key 2,400 bytes, ciphertext 1,088 bytes, shared secret 32 bytes. An X25519 public key is 32 bytes, so the hybrid adds about 1 KB each way.',
    actions: [{ kind: 'go', label: 'See the bytes in the Glass Box', to: '/kyber?step=2#lab' }],
    chapter: 'kyber',
  },
  {
    id: 'versus',
    q: 'Why can a quantum computer break RSA but not ML-KEM?',
    keys: 'why quantum break rsa not ml-kem kyber lattice lwe difference compare versus vs side by side period noise qft fourier shor elimination track 4',
    a: "Shor's algorithm finds periods. RSA and Diffie-Hellman hide their secret in an exact period, so the quantum Fourier transform reads it off. ML-KEM hides its secret under small random noise on linear equations: without the noise, plain elimination would solve them on a laptop; with it, elimination returns garbage and no fast quantum method is known. Shor vs noise shows both side by side, computed live.",
    actions: [{ kind: 'go', label: 'Open Shor vs noise', to: '/versus' }],
  },
  {
    id: 'lattice-why',
    q: 'Why are lattice problems quantum-resistant?',
    keys: 'why lattice resistant quantum safe secure hard svp lwe',
    a: "Shor's algorithm needs a hidden period, and lattice problems such as LWE don't have one. The best known quantum attacks only shave the exponent: for ML-KEM-768, about 2^165 instead of about 2^182 operations, by published estimates.",
    actions: [{ kind: 'go', label: 'Open the Lattice Lab', to: '/lattice#lab' }],
    chapter: 'lattice',
  },
  {
    id: 'lwe',
    q: 'What is Learning With Errors?',
    keys: 'lwe learning with errors noise equations module mlwe',
    a: 'You get many equations b = A\u00b7s + e mod q with a small random error e in each. Without the errors, algebra gives s at once; with them, recovering s is as hard as hard lattice problems. ML-KEM uses the module version, module-LWE.',
    actions: [
      { kind: 'go', label: 'See the noise trick', to: '/lattice#understand' },
      { kind: 'term', label: 'Glossary: LWE', id: 'lwe' },
    ],
    chapter: 'attack',
  },
  {
    id: 'svp',
    q: 'What is the shortest vector problem?',
    keys: 'shortest vector problem svp lattice hard',
    a: "Given a basis of a lattice, find its shortest nonzero vector. In 2D Gauss reduction solves it exactly; in hundreds of dimensions the best known algorithms take exponential time, quantum or not.",
    actions: [{ kind: 'go', label: 'Find it yourself in 2D', to: '/lattice#understand' }],
    chapter: 'lattice',
  },
  {
    id: 'lll',
    q: 'What does LLL do, and why does the attack stop?',
    keys: 'lll attack stop cliff fail where bkz reduction why fails',
    a: "LLL tidies a lattice basis in polynomial time, which finds the planted short vector (e, 1) on small instances. Its guarantee weakens with dimension: in the lab's sweep it wins every time up to n = 64 and never at n = 88 or 96. Stronger BKZ costs grow exponentially.",
    actions: [{ kind: 'go', label: 'See the cliff', to: '/attack?step=6#lab' }],
    chapter: 'attack',
  },
  {
    id: 'real',
    q: 'Is this real ML-KEM or a toy?',
    keys: 'real toy actual genuine implementation correct own code fake',
    a: "Real. The Kyber Glass Box runs full-size ML-KEM-768 from this project's own code, which passes all 240 of NIST's ACVP test vectors in the Proof Room. The toys are labelled: the 32-bit Diffie-Hellman, the small Shor numbers, the 2D lattices and the small LWE attacks.",
    actions: [{ kind: 'go', label: 'Run the 240 vectors', to: '/proof#lab' }],
    chapter: 'proof',
  },
  {
    id: 'correct',
    q: 'How do you know your ML-KEM is correct?',
    keys: 'correct verify test vectors acvp nist proof how know checked',
    a: "It passes all 240 of NIST's ACVP test vectors (key generation, encapsulation, decapsulation including tampered ciphertexts, and key checks) for all three parameter sets, and agrees byte for byte with the independent noble library and, where available, your browser's built-in ML-KEM-768.",
    actions: [{ kind: 'go', label: 'Open the Proof Room', to: '/proof#lab' }],
    chapter: 'proof',
  },
  {
    id: 'certified',
    q: 'Is your implementation certified or production-ready?',
    keys: 'certified certification fips validated production ready safe use audit constant time side channel',
    a: "No. Passing NIST's test vectors shows correct outputs, not certification: official validation comes from accredited labs. It's also a teaching implementation, not hardened against timing side channels. For real systems, use an audited library or your platform's built-in ML-KEM.",
    actions: [{ kind: 'go', label: 'What the checks do not prove', to: '/proof#understand' }],
    chapter: 'proof',
  },
  {
    id: 'hardware',
    q: 'Did you run Shor on a real quantum computer?',
    keys: 'ibm hardware real quantum computer ran run qiskit kingston noise chip',
    a: "No. Everything runs on simulators. The \"Real chips\" step compiles Shor's circuit for N = 15 with Qiskit and simulates it with Qiskit Aer under the noise model of IBM's Kingston chip; the Grover run works the same way.",
    actions: [{ kind: 'go', label: 'See the Real chips step', to: '/shor?step=7#lab' }],
    chapter: 'shor',
  },
  {
    id: 'hybrid',
    q: 'What is X25519MLKEM768?',
    keys: 'hybrid x25519mlkem768 x25519 tls chrome both two locks',
    a: 'A hybrid key exchange: X25519 and ML-KEM-768 run side by side and both secrets feed one key derivation, so an attacker must break both. Chrome and other browsers offer it in TLS today. Room 00\'s lane 2 is the same idea.',
    actions: [
      { kind: 'go', label: 'See two locks on one door', to: '/#understand' },
      { kind: 'term', label: 'Glossary: X25519MLKEM768', id: 'x25519mlkem768' },
    ],
    chapter: 'threat',
  },
  {
    id: 'tls',
    q: 'Is my connection to this site post-quantum?',
    keys: 'my connection tls badge browser post-quantum this site https',
    a: "The badge at the top reports the key exchange your connection to the live site used, read from the server. If it shows X25519MLKEM768, this page reached you over a hybrid post-quantum handshake. On a local preview there is nothing to report.",
  },
  {
    id: 'nist',
    q: 'What did NIST standardise?',
    keys: 'nist standard standards fips 203 204 205 hqc ml-dsa slh-dsa which',
    a: 'In August 2024 NIST published FIPS 203 (ML-KEM, key encapsulation), FIPS 204 (ML-DSA, signatures) and FIPS 205 (SLH-DSA, hash-based signatures). In 2025 it chose HQC as a backup key encapsulation mechanism.',
    actions: [{ kind: 'term', label: 'Glossary: FIPS', id: 'fips' }],
  },
  {
    id: 'deadline',
    q: 'When do we have to switch?',
    keys: 'deadline when switch migrate 2030 2035 ir 8547 deprecated disallowed timeline',
    a: "NIST IR 8547 sets the timeline: quantum-vulnerable public-key algorithms such as RSA and elliptic curves are deprecated after 2030 and disallowed after 2035, whatever the key size.",
    actions: [
      { kind: 'go', label: 'See the timeline', to: '/#mosca' },
      { kind: 'term', label: 'Glossary: NIST IR 8547', id: 'ir-8547' },
    ],
  },
  {
    id: 'mldsa',
    q: 'What is the difference between ML-KEM and ML-DSA?',
    keys: 'difference ml-dsa signature sign verify dilithium kem vs',
    a: "ML-KEM agrees a secret key (privacy). ML-DSA makes signatures (proof of who sent something). Anyone can encapsulate to a public key, so a KEM alone can't prove the sender; the Glass Box shows Mallory's message decrypting fine but failing Alice's signature check.",
    actions: [{ kind: 'go', label: 'Try Mallory', to: '/kyber?step=6&tamper=mallory#lab' }],
    chapter: 'kyber',
  },
  {
    id: 'implicit',
    q: 'What is implicit rejection?',
    keys: 'implicit rejection tamper k-bar kbar modified ciphertext fo fujisaki okamoto',
    a: "When a ciphertext fails Bob's re-encryption check, ML-KEM doesn't report an error. It returns K-bar, a random-looking key derived from a secret z and the ciphertext, so an attacker sending crafted ciphertexts learns nothing.",
    actions: [{ kind: 'go', label: 'See it in step 05', to: '/kyber?step=5#lab' }],
    chapter: 'kyber',
  },
  {
    id: 'ntt',
    q: 'What is the NTT?',
    keys: 'ntt number theoretic transform fast multiplication polynomial',
    a: "The number-theoretic transform is a Fourier transform for numbers mod 3,329. It turns ML-KEM's polynomial multiplications into cheap coefficient-by-coefficient products; the Glass Box counts the multiplications with and without it.",
    actions: [{ kind: 'term', label: 'Glossary: NTT', id: 'ntt' }],
    chapter: 'kyber',
  },
  {
    id: 'qkd',
    q: 'Is quantum key distribution the same as post-quantum cryptography?',
    keys: 'qkd quantum key distribution same different photons',
    a: "No. Quantum key distribution sends keys over special quantum hardware and links. Post-quantum cryptography is ordinary software on ordinary computers, built on maths problems quantum computers can't solve quickly. This lab is about the second.",
    actions: [{ kind: 'term', label: 'Glossary: QKD', id: 'qkd' }],
  },
  {
    id: 'todo',
    q: 'What should organisations do now?',
    keys: 'organisations companies do now prepare migrate advice steps recommend',
    a: "Inventory where public-key cryptography is used, prioritise data that must stay secret for years, turn on hybrid key exchange such as X25519MLKEM768 where it's available, and plan the move to ML-KEM and ML-DSA before NIST's 2030 and 2035 dates.",
  },
  {
    id: 'qubit',
    q: 'What is a qubit?',
    keys: 'qubit what is quantum bit superposition',
    a: 'A qubit is the quantum version of a bit: it can be in a superposition of 0 and 1, described by two amplitudes. Measuring it gives 0 or 1 with probabilities equal to the amplitudes squared, and the superposition is gone.',
    actions: [{ kind: 'term', label: 'Glossary: qubit', id: 'qubit' }],
  },
  {
    id: 'dots',
    q: 'What are the floating dots?',
    keys: 'dots floating dancing toy qubit background circles',
    a: "Each dot is a toy qubit. Bring the cursor near one to measure it: it lands on 0 or 1 with the odds its arrow sets, and linked pairs always agree, like entangled qubits. They're decoration with honest physics, not a simulation of a real device.",
  },
  {
    id: 'interference',
    q: 'Why do only some answers come up when you measure?',
    keys: 'interference why peaks cancel waves amplitude measure',
    a: 'Interference. Amplitudes are like waves with directions: at the wrong readings they point different ways and cancel, at the right ones they line up and add. Shor\'s inverse QFT and Grover\'s diffusion both arrange this.',
    actions: [{ kind: 'go', label: 'Drag through it in Shor Lab', to: '/shor#understand' }],
    chapter: 'shor',
  },
  {
    id: 'kem-vs-dh',
    q: 'What is the difference between a KEM and Diffie-Hellman?',
    keys: 'kem key exchange diffie hellman difference encapsulation padlock',
    a: "In Diffie-Hellman both sides mix their secrets into public values and reach the same key. In a KEM one side publishes a key, the other locks a fresh random secret to it and sends the ciphertext, like an open padlock and a locked box. Both end with a shared key.",
    actions: [{ kind: 'go', label: 'See the padlock and the paint', to: '/#understand' }],
    chapter: 'threat',
  },
  {
    id: 'category',
    q: 'Why is ML-KEM-768 category 3?',
    keys: 'category level security 3 aes-192 why 768 512 1024',
    a: "NIST grades post-quantum schemes against AES key search: category 1 is at least as hard as finding an AES-128 key, 3 an AES-192 key, 5 an AES-256 key. ML-KEM-512, 768 and 1024 target categories 1, 3 and 5.",
    actions: [{ kind: 'go', label: 'See the yardstick', to: '/grover#understand' }],
    chapter: 'grover',
  },
  {
    id: 'qubits-needed',
    q: 'How many qubits would break RSA-2048?',
    keys: 'how many qubits needed million estimate gidney rsa-2048',
    a: "Gidney's 2025 estimate: under a million noisy qubits for under a week, assuming 0.1% gate errors. His 2019 estimate with Eker\u00e5 was 20 million. Today's largest arrays have a few thousand qubits, and qubit count isn't the only hurdle.",
    actions: [{ kind: 'go', label: 'See the gap', to: '/shor#understand' }],
    chapter: 'shor',
  },
  {
    id: 'tech',
    q: 'How was this built?',
    keys: 'built tech stack react typescript qiskit how made code',
    a: "A React and TypeScript site. ML-KEM, the Shor and Grover simulators, the lattice tools and the attacks are this project's own code, with unit tests. Qiskit draws and checks the circuits; noble provides the ML-DSA signatures and an independent ML-KEM to cross-check against.",
  },
  {
    id: 'use',
    q: 'How do I use this site?',
    keys: 'how use help navigate start tour where begin shortcuts',
    a: 'Take the 2-minute tour, or start at Room 00 and turn the pages with [ and ]. Pick Simple, Standard or Expert at the top, hover underlined words for definitions, and finish each chapter\'s quiz to stamp your lab notebook. Press ? for every shortcut.',
    actions: [
      { kind: 'tour', label: 'Start the tour' },
      { kind: 'go', label: 'Open your notebook', to: '/notebook' },
    ],
  },
  {
    id: 'askq',
    q: 'How does Ask Q work?',
    keys: 'ask q assistant chatbot bot model ai qwen answers',
    a: 'Ask Q first looks for a checked answer written for this site, or a glossary entry, and answers instantly. When the live model is connected, other questions go to a small open-weight model given the same notes, with links back into the labs.',
  },
];

/** Plain-words explanations of every lab step, keyed by chapter and step number (from 1, as on screen). */
export const STEP_NOTES: Partial<Record<ChapterId, string[]>> = {
  threat: [
    "Encrypt today: Alice sends the same message twice. Lane 1's AES key comes from a Diffie-Hellman exchange alone; lane 2 also mixes in a fresh ML-KEM-768 secret. Today both are safe, and Bob opens both.",
    'Harvest: an eavesdropper copies everything on the wire: the public values, the ML-KEM ciphertext and both locked boxes. Secrets like a, b and K never travel, so she can open nothing yet.',
    "Store: copying is cheap and ciphertext doesn't age, so the recordings wait for years. Mosca's inequality asks whether your secrets outlive that wait.",
    "Q-Day: a big enough quantum computer would run Shor's algorithm on the Diffie-Hellman exchange. Here a 32-bit toy key falls to baby-step giant-step in milliseconds, standing in for Shor.",
    "Decrypt: with the Diffie-Hellman secret, lane 1 opens. Lane 2 also needs K from ML-KEM-768, which never crossed the wire and doesn't fall to Shor, so it stays sealed.",
  ],
  shor: [
    'Superpose: Hadamard gates put the counting register into an equal mix of every x at once. Nothing is computed yet; measuring now would give a random number.',
    'Modular exponentiation: one circuit writes a^x mod N for every x in the mix. The values repeat with period r, which splits the state into the colour-coded slices.',
    'Inverse QFT: inside each slice the x values sit exactly r apart, so their waves cancel everywhere except near multiples of M/r. The period becomes peaks.',
    'Measure: reading the register gives one number, usually near a peak. Every new reading needs a fresh run of the whole circuit.',
    'Continued fractions: ordinary maths finds the simple fraction s/r closest to y/M. Its bottom number is the candidate period, kept only if a^r mod N = 1.',
    'Factors: if r is even, gcd(a^{r/2} \u2212 1, N) and gcd(a^{r/2} + 1, N) usually give the two primes. If not, pick another a.',
    "Real chips: the N = 15 circuit compiled to 7 qubits and simulated with Qiskit Aer under the noise of IBM's Kingston chip. Noise blurs the peaks. This is a simulation, not a hardware run.",
  ],
  lattice: [
    'Pick a basis: two arrows whose whole-number combinations reach every dot. A long, slanted basis hides how close the dots really are.',
    'Order by length: put the shorter arrow first, so the longer one can be shortened by subtracting copies of it.',
    'Project (\u03bc): measure how many short arrows long the longer arrow is, along the short one. That number, \u03bc, says how much to subtract.',
    'Size-reduce: subtract \u03bc, rounded to a whole number, times the short arrow. The dots stay the same and the arrow gets shorter. Repeat until \u03bc rounds to 0.',
    'Shortest vector: in two dimensions Gauss reduction ends with the shortest vector, exactly. In hundreds of dimensions no method is known to find it quickly.',
  ],
  attack: [
    'Secret s: n numbers mod 3,329, plus small noise e between \u22122 and 2, the same kind of noise ML-KEM-768 uses.',
    'Publish b = As + e: anyone can see the random matrix A and b. Without the noise, algebra would give s at once; the noise makes it Learning With Errors.',
    'Build the lattice: the attacker turns the equations into a lattice that contains one unusually short vector, (e, 1), made of the noise itself.',
    "Run LLL: LLL tidies the lattice basis in a background thread. The bars show its rows' lengths flattening into a gentle slope.",
    'Recover s or fail: if a reduced row looks like noise, it gives e and then s, checked against every equation. If none does, the attack failed.',
    "Where it stops: the same attack on bigger toys. LLL wins every time up to n = 64, then fails more and more: none of 3 at n = 88. An ML-KEM-768 key has 768 unknowns.",
  ],
  kyber: [
    'Key generation: Bob expands a seed into a public matrix A, draws a small secret s and noise e, and publishes t = As + e (1,184 bytes with the seed). Without s, t looks random.',
    'Encapsulation: Alice picks a random message m and derives the shared key K from it. She sends u and v, which hide m behind noise: the 1,088-byte ciphertext.',
    "Decapsulation: Bob computes w = v \u2212 s\u00b7u. The big parts cancel, so each coefficient lands near 0 or near 1,665 and rounds back to m. He re-encrypts m to check it reproduces the ciphertext exactly.",
    "Flip a bit: change one bit of the ciphertext on the way. Bob's re-encryption no longer matches, so the check fails.",
    "Implicit rejection: on failure Bob doesn't report an error. He returns K-bar, a random-looking key, so an attacker learns nothing from his reaction.",
    "Send a message: K becomes an AES-256-GCM key for a real message. Alice signs with ML-DSA-65 so Bob knows it's from her; Mallory can encrypt to Bob but can't sign as Alice.",
  ],
  proof: [
    "Load vectors: the page hashes NIST's two test-vector files with SHA-256 and compares them with pinned digests, which proves they are NIST's bytes, unchanged.",
    "Key generation: 75 of NIST's cases across ML-KEM-512, 768 and 1024. Our public and private keys must match NIST's byte for byte.",
    "Encapsulation: 75 cases. From NIST's public key and message, our ciphertext and shared key must match NIST's exactly.",
    'Decapsulation: 30 cases, 15 of them with modified ciphertexts. Bob must return exactly NIST\'s key, or exactly NIST\'s K-bar for the modified ones.',
    "Key checks: 60 cases testing the input checks on public and private keys. Each must accept or reject exactly as NIST expects.",
    "Cross-check: our ML-KEM against noble's independent implementation on fresh random inputs, and against your browser's built-in ML-KEM-768 if it has one.",
  ],
};

/** Grover's lab shows phases rather than numbered steps. */
export const GROVER_NOTES = {
  start: 'Start: Hadamard gates give every key the same amplitude, 1/\u221aN. Measuring now is a blind guess.',
  oracle: "Oracle: it flips the sign of the right key's amplitude. Nothing you could measure changes yet, because probabilities are amplitudes squared.",
  diffuse: 'Diffusion: every amplitude is reflected about the average. The flipped key jumps above it and grows; the rest shrink a little.',
  past: 'Past the best step: the state rotates beyond the key and its chance falls again. Grover has to stop after about (\u03c0/4)\u221aN rounds.',
};