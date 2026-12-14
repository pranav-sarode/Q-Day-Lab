import { Grover } from '../components/Grover';

/** The interlude between Shor Lab and the lattice rooms: why AES survives. */
export default function GroverPage() {
  return (
    <main id="lab" className="relative flex-1 scroll-mt-[var(--chrome-h)] pt-10">
      <Grover />
    </main>
  );
}