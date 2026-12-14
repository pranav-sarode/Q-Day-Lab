import { useEffect, useRef } from 'react';
import type { ChapterId } from './chapters';

/**
 * A quiet, looping picture behind each chapter's "Understand it" title, one motif per room: harvested ciphertext
 * piling up (00), interference peaks forming (01), one amplitude growing (G), a lattice turning (02), a basis
 * profile flattening under reduction (03), polynomial coefficients going round the ring (04), and digests being
 * checked (05). Decoration only: hidden from screen readers, faded out behind the text, paused off screen and while
 * the tab is hidden, and a single still frame with reduced motion.
 */

const RGB: Record<ChapterId, string> = {
  threat: '94, 231, 242',
  shor: '139, 124, 255',
  grover: '94, 231, 242',
  lattice: '245, 194, 107',
  attack: '255, 107, 122',
  kyber: '94, 231, 242',
  proof: '84, 222, 160',
};
const MUTED = '167, 174, 203';
const LOOP = 14;

type Draw = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number, rgb: string) => void;

const smooth = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const cycle = (t: number, period = LOOP) => (t % period) / period;
/** Up over the first part of the loop, held, then back down at the end: 0..1..0. */
const swell = (u: number) => smooth(u / 0.45) * (1 - smooth((u - 0.82) / 0.18));

// A fixed pseudo-random sequence, so every visit draws the same picture.
const noise = (i: number) => {
  const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

const harvest: Draw = (ctx, w, h, t, rgb) => {
  const u = cycle(t);
  const cols = 9;
  const size = Math.min(22, h / 9);
  for (let i = 0; i < 26; i++) {
    const lane = i % 5;
    const start = noise(i) * 0.6;
    const p = (u * 1.6 - start) % 1.6;
    if (p < 0) continue;
    const landed = p > 1;
    const slot = i % (cols * 4);
    const x = landed ? w - 30 - (slot % cols) * (size + 6) : w * 0.34 + p * (w * 0.5 - w * 0.34) + (slot % cols) * 2;
    const y = landed ? h - 30 - Math.floor(slot / cols) * (size + 6) : h * 0.2 + lane * (h * 0.13);
    const open = u > 0.78 && landed;
    ctx.strokeStyle = `rgba(${open ? '255, 107, 122' : rgb}, ${landed ? 0.55 : 0.45})`;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(x, y, size, size * 0.7);
    ctx.fillStyle = `rgba(${MUTED}, 0.25)`;
    for (let k = 0; k < 3; k++) ctx.fillRect(x + 3, y + 3 + k * (size * 0.18), size * (0.3 + noise(i + k) * 0.5), 1.5);
  }
};

const peaks: Draw = (ctx, w, h, t, rgb) => {
  const u = cycle(t);
  const n = 64;
  const r = 6; // peaks at multiples of 64/6, as in the lab when the period does not divide 2^t
  const k = swell(u);
  const bw = (w * 0.6) / n;
  for (let y = 0; y < n; y++) {
    const d = Math.abs(((y * r) / n) % 1);
    const near = Math.min(d, 1 - d);
    const sharp = Math.exp(-(near * near) / 0.004);
    const flat = 0.18 + 0.12 * noise(y);
    const v = flat + (sharp * 0.95 - flat) * k;
    const bh = Math.max(1, v * h * 0.75);
    ctx.fillStyle = `rgba(${sharp > 0.5 ? rgb : MUTED}, ${0.18 + 0.4 * v})`;
    ctx.fillRect(w * 0.36 + y * bw, h * 0.88 - bh, bw * 0.7, bh);
  }
};

const amplify: Draw = (ctx, w, h, t, rgb) => {
  const u = cycle(t);
  const n = 16;
  const key = 11;
  const theta = Math.asin(1 / 4);
  const steps = swell(u) * 3; // 0 to 3 Grover steps, smoothly
  const marked = Math.sin((2 * steps + 1) * theta);
  const others = Math.cos((2 * steps + 1) * theta) / Math.sqrt(n - 1);
  const bw = (w * 0.52) / n;
  const base = h * 0.55;
  ctx.strokeStyle = `rgba(${MUTED}, 0.3)`;
  ctx.beginPath();
  ctx.moveTo(w * 0.4, base);
  ctx.lineTo(w * 0.95, base);
  ctx.stroke();
  for (let i = 0; i < n; i++) {
    const a = i === key ? marked : others;
    const bh = a * h * 0.42;
    ctx.fillStyle = `rgba(${i === key ? rgb : MUTED}, ${i === key ? 0.6 : 0.28})`;
    ctx.fillRect(w * 0.42 + i * bw, bh >= 0 ? base - bh : base, bw * 0.62, Math.abs(bh));
  }
};

const lattice: Draw = (ctx, w, h, t, rgb) => {
  const angle = -0.35 + t * 0.03;
  const b1 = [26, 8];
  const b2 = [9, 24];
  const cx = w * 0.72;
  const cy = h * 0.5;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  for (let m = -14; m <= 14; m++) {
    for (let k = -14; k <= 14; k++) {
      const x = m * b1[0]! + k * b2[0]!;
      const y = m * b1[1]! + k * b2[1]!;
      const px = cx + x * c - y * s;
      const py = cy + x * s + y * c;
      if (px < -4 || px > w + 4 || py < -4 || py > h + 4) continue;
      ctx.fillStyle = `rgba(${MUTED}, ${px < w * 0.3 ? 0.25 : 0.5})`;
      ctx.fillRect(px - 1.3, py - 1.3, 2.6, 2.6);
    }
  }
  const pulse = 0.35 + 0.25 * Math.sin(t * 1.2);
  for (const [v, a] of [
    [b1, pulse + 0.2],
    [b2, pulse],
  ] as const) {
    ctx.strokeStyle = `rgba(${rgb}, ${a})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + v[0]! * c - v[1]! * s, cy + v[0]! * s + v[1]! * c);
    ctx.stroke();
  }
};

const profile: Draw = (ctx, w, h, t, rgb) => {
  const u = cycle(t);
  const n = 40;
  const k = swell(u);
  const bw = (w * 0.56) / n;
  for (let i = 0; i < n; i++) {
    // Before reduction: a steep staircase with one huge first vector. After: a gentle slope.
    const steep = i === 0 ? 1 : 0.55 - (i / n) * 0.5 + 0.04 * noise(i);
    const gentle = 0.62 - (i / n) * 0.28 + 0.02 * noise(i + 7);
    const v = steep + (gentle - steep) * k;
    const bh = Math.max(2, v * h * 0.8);
    ctx.fillStyle = `rgba(${i === 0 ? rgb : MUTED}, ${i === 0 ? 0.5 : 0.24})`;
    ctx.fillRect(w * 0.4 + i * bw, h * 0.9 - bh, bw * 0.7, bh);
  }
};

const ring: Draw = (ctx, w, h, t, rgb) => {
  const n = 32;
  const cx = w * 0.74;
  const cy = h * 0.5;
  const R = Math.min(h * 0.38, w * 0.22);
  const turn = t * 0.12;
  ctx.strokeStyle = `rgba(${MUTED}, 0.22)`;
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < n; i++) {
    const a = turn + (i / n) * Math.PI * 2;
    const jitter = (noise(i + Math.floor(t * 0.5) * 31) - 0.5) * 6;
    const small = noise(i * 3) < 0.6;
    const x = cx + (R + jitter) * Math.cos(a);
    const y = cy + (R + jitter) * Math.sin(a);
    ctx.fillStyle = `rgba(${small ? rgb : MUTED}, ${small ? 0.5 : 0.3})`;
    ctx.beginPath();
    ctx.arc(x, y, small ? 3.2 : 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
};

const HEX = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
const digests: Draw = (ctx, w, h, t, rgb) => {
  const rows = Math.floor(h / 18);
  const shift = t * 10;
  ctx.font = '11px ui-monospace, monospace';
  for (let r = 0; r < rows + 1; r++) {
    const y = ((r * 18 + shift) % (rows * 18 + 18)) - 4;
    const line = Math.floor((r * 18 + shift) / (rows * 18 + 18)) * 7 + r;
    const checked = noise(line) < 0.3;
    const text = HEX.slice((line * 5) % 32) + HEX.slice(0, (line * 5) % 32);
    ctx.fillStyle = `rgba(${checked ? rgb : MUTED}, ${checked ? 0.42 : 0.15})`;
    ctx.fillText(text.slice(0, Math.max(8, Math.floor((w * 0.5) / 7))), w * 0.48, y);
  }
};

const MOTIFS: Record<ChapterId, Draw> = {
  threat: harvest,
  shor: peaks,
  grover: amplify,
  lattice,
  attack: profile,
  kyber: ring,
  proof: digests,
};

export function Backdrop({ id }: { id: ChapterId }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const draw = MOTIFS[id];
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = 0;
    let height = 0;
    let raf = 0;
    let visible = true;
    let lastDraw = 0;
    const t0 = performance.now();

    const render = (now: number) => {
      const t = still ? LOOP * 0.6 : (now - t0) / 1000;
      ctx.clearRect(0, 0, width, height);
      draw(ctx, width, height, t, RGB[id]);
    };
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      // About 30 frames a second is plenty for something this slow.
      if (!visible || document.hidden || now - lastDraw < 32) return;
      lastDraw = now;
      render(now);
    };
    const resize = () => {
      const box = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = box.width;
      height = box.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      render(performance.now());
    };
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    const io = new IntersectionObserver((entries) => {
      visible = entries.some((e) => e.isIntersecting);
    });
    io.observe(canvas);
    resize();
    if (!still) raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
    };
  }, [id]);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      data-backdrop={id}
      className="pointer-events-none absolute right-0 top-16 -z-10 h-72 w-full opacity-70 [mask-image:linear-gradient(to_right,transparent_0%,black_55%)] sm:w-3/4 lg:w-2/3"
    />
  );
}