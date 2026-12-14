import { useEffect, useRef } from 'react';

/** A soft violet light that follows the cursor around the hero. Decoration only, and still with reduced motion. */
export default function HeroGlow() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !window.matchMedia('(pointer: fine)').matches) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0;
    let x = 0;
    let y = 0;
    const apply = () => {
      raf = 0;
      const box = el.getBoundingClientRect();
      el.style.setProperty('--gx', `${x - box.left}px`);
      el.style.setProperty('--gy', `${y - box.top}px`);
      el.style.opacity = y < box.bottom && y > box.top ? '1' : '0';
    };
    const onMove = (event: PointerEvent) => {
      x = event.clientX;
      y = event.clientY;
      if (!raf) raf = requestAnimationFrame(apply);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-700"
      style={{
        background:
          'radial-gradient(600px circle at var(--gx, 50%) var(--gy, 40%), rgb(139 124 255 / 0.13), transparent 45%), radial-gradient(240px circle at var(--gx, 50%) var(--gy, 40%), rgb(94 231 242 / 0.08), transparent 60%)',
      }}
    />
  );
}