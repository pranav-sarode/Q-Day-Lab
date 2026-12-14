/** What Q says when you arrive on a page: one line about the page, one tip about what to try first. */
export type Greeting = { line: string; tip: string };

export const GREETINGS: Record<string, Greeting> = {
  '/': {
    line: "Hi, I'm Q, your guide! This is Room 00: one message, locked two ways. Press Next to see what a quantum computer can and can't open.",
    tip: 'Ask me to explain any step, or to take you anywhere in the lab.',
  },
  '/shor': {
    line: 'This is the Shor Lab: a simulated quantum computer finds a hidden rhythm, and the rhythm gives the factors.',
    tip: 'Press Next to step through. Stuck on a step? Ask me to explain it.',
  },
  '/grover': {
    line: 'The Grover interlude: why AES-256 survives. A quantum search is faster, but only by a square root.',
    tip: 'Jump to the best number of steps, then press Measure a few times.',
  },
  '/lattice': {
    line: 'The Lattice Lab: find the shortest arrow in a grid of dots, the hard problem behind ML-KEM.',
    tip: 'Press Run to the end, or drag an arrow tip on the first frame.',
  },
  '/attack': {
    line: 'The Attack Lab: a real lattice attack on toy keys, and the cliff where it stops working.',
    tip: 'Step to Run LLL and watch the hidden needle appear.',
  },
  '/kyber': {
    line: 'The Kyber Glass Box: ML-KEM-768 opened up, with every number computed live in your browser.',
    tip: 'Step through key generation, encapsulation and decapsulation, then flip a bit.',
  },
  '/proof': {
    line: "The Proof Room: our ML-KEM against all 240 of NIST's test vectors, right here in your browser.",
    tip: "Tick \u201cChange one of NIST's answers\u201d and watch the checker catch it.",
  },
  '/playground': {
    line: 'The qubit playground: build a circuit on up to four qubits and watch the state change.',
    tip: 'Try the Bell pair to see two qubits become entangled.',
  },
  '/spatial': {
    line: 'The spatial lab: a lattice and a qubit in 3D. Drag either one to spin it.',
    tip: 'Press Run LLL or a gate. On a phone, View in AR puts them on your desk.',
  },
  '/versus': {
    line: "Shor vs noise: why a quantum computer breaks RSA but not ML-KEM, side by side.",
    tip: 'Measure on the left, then switch the noise on and off on the right.',
  },
  '/glossary': {
    line: 'The glossary: every word in the lab, explained at your level.',
    tip: 'Press / to search, or ask me what a word means.',
  },
  '/notebook': {
    line: 'Your lab notebook: the chapters you have opened and your quiz stamps, kept in this browser.',
    tip: 'Ask me "next" and I will take you to the next room.',
  },
};