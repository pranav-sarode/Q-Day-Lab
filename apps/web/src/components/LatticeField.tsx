import { useEffect, useRef, useState } from 'react';
import { Corners } from './Instrument';

type V = [number, number];
type Hop = { arrow: 0 | 1; to: V };
type Frame = { arrows: [V, V]; grow: number; alpha: number; settled: number; zoom: number };

// One lattice, two bases: a long skewed one, and the short one Gauss reduction finds.
const START: [V, V] = [
  [4, 18],
  [7, 29],
];

const AMBER = '#F5C26B';
const CYAN = '#5EE7F2';
const GROW = 1200;
const WAIT = 600;
const HOP = 480;
const HOLD = 3800;
const FADE = 900;
const THETA0 = -0.3;
const SPIN = 0.00002;
// Once the basis is reduced the view moves in toward the origin, so the short basis and its circle read large.
const ZOOM = 4.5;
const ZOOM_IN = 1400;

const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1];
const norm2 = (a: V) => dot(a, a);
const det = (b: [V, V]) => Math.abs(b[0][0] * b[1][1] - b[0][1] * b[1][0]);
const num = (n: number) => (n < 0 ? `\u2212${Math.abs(n)}` : String(n));
const fmt = (v: V) => `(${num(v[0])}, ${num(v[1])})`;
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const ramp = (a: number, b: number, x: number) => Math.min(1, Math.max(0, (x - a) / (b - a)));

// Gauss (Lagrange) reduction, recorded one hop at a time. Each hop adds or subtracts
// the other basis vector, so every arrow tip lands on a lattice point.
function gaussHops(start: [V, V]) {
  const slots: [V, V] = [
    [start[0][0], start[0][1]],
    [start[1][0], start[1][1]],
  ];
  const hops: Hop[] = [];
  let ui: 0 | 1 = norm2(slots[0]) <= norm2(slots[1]) ? 0 : 1;
  for (;;) {
    const vi: 0 | 1 = ui === 0 ? 1 : 0;
    const u = slots[ui];
    const mu = Math.round(dot(u, slots[vi]) / norm2(u));
    if (mu === 0) break;
    const s = Math.sign(mu);
    for (let k = 0; k < Math.abs(mu); k++) {
      slots[vi] = [slots[vi][0] - s * u[0], slots[vi][1] - s * u[1]];
      hops.push({ arrow: vi, to: slots[vi] });
    }
    if (norm2(slots[vi]) < norm2(u)) ui = vi;
    else break;
  }
  const states: [V, V][] = [start];
  for (const hop of hops) {
    const prev = states[states.length - 1];
    states.push(hop.arrow === 0 ? [hop.to, prev[1]] : [prev[0], hop.to]);
  }
  return { hops, states, final: states[states.length - 1] };
}

const RUN = gaussHops(START);
const TOTAL = RUN.hops.length;
const CYCLE = GROW + WAIT + TOTAL * HOP + HOLD + FADE;
const SHORT2 = Math.min(norm2(RUN.final[0]), norm2(RUN.final[1]));
const SHORTEST = norm2(RUN.final[0]) <= norm2(RUN.final[1]) ? RUN.final[0] : RUN.final[1];

function frameAt(t: number): Frame {
  const hopT = t - GROW - WAIT;
  const settled = hopT < 0 ? 0 : Math.min(TOTAL, Math.floor(hopT / HOP));
  let arrows: [V, V] = RUN.states[settled];
  if (hopT >= 0 && settled < TOTAL) {
    const k = ease((hopT - settled * HOP) / HOP);
    const { arrow, to } = RUN.hops[settled];
    const from = RUN.states[settled][arrow];
    const mid: V = [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k];
    arrows = arrow === 0 ? [mid, arrows[1]] : [arrows[0], mid];
  }
  const grow = t < GROW ? ease(t / GROW) : 1;
  const fadeFrom = CYCLE - FADE;
  const alpha = t > fadeFrom ? Math.max(0, 1 - (t - fadeFrom) / FADE) : 1;
  // Zoom in after the last hop, and back out while everything fades, so the next cycle starts where this one ends.
  const held = t - GROW - WAIT - TOTAL * HOP;
  const zoom =
    held <= 0
      ? 1
      : t < fadeFrom
        ? 1 + (ZOOM - 1) * ease(Math.min(1, held / ZOOM_IN))
        : 1 + (ZOOM - 1) * (1 - ease(Math.min(1, (t - fadeFrom) / FADE)));
  return { arrows, grow, alpha, settled, zoom };
}

function drawArrow(ctx: CanvasRenderingContext2D, from: V, to: V, color: string, alpha: number) {
  const ang = Math.atan2(to[1] - from[1], to[0] - from[0]);
  const head = 10;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.shadowColor = color;
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.moveTo(from[0], from[1]);
  ctx.lineTo(to[0] - Math.cos(ang) * head * 0.6, to[1] - Math.sin(ang) * head * 0.6);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(to[0], to[1]);
  ctx.lineTo(to[0] - head * Math.cos(ang - 0.42), to[1] - head * Math.sin(ang - 0.42));
  ctx.lineTo(to[0] - head * Math.cos(ang + 0.42), to[1] - head * Math.sin(ang + 0.42));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function draw(ctx: CanvasRenderingContext2D, W: number, H: number, theta: number, f: Frame) {
  ctx.clearRect(0, 0, W, H);
  if (W === 0 || H === 0) return;
  const wide = W > 900;
  const ox = wide ? W * 0.72 : W * 0.5;
  const oy = H * 0.5;
  const longest = Math.sqrt(Math.max(norm2(START[0]), norm2(START[1])));
  const s = (Math.min(H * 0.38, W * 0.22) / longest) * f.zoom;
  const c = Math.cos(theta);
  const sn = Math.sin(theta);
  const toPx = (v: V): V => [ox + s * (v[0] * c - v[1] * sn), oy - s * (v[0] * sn + v[1] * c)];

  // Lattice points, enumerated from the reduced basis.
  const [r1, r2] = RUN.final;
  const ax = s * (r1[0] * c - r1[1] * sn);
  const ay = -s * (r1[0] * sn + r1[1] * c);
  const bx = s * (r2[0] * c - r2[1] * sn);
  const by = -s * (r2[0] * sn + r2[1] * c);
  const K = Math.ceil(Math.hypot(W, H) / (s * Math.sqrt(SHORT2))) + 2;
  const maxD = Math.max(W, H) * 0.8;
  const base = wide ? 0.6 : 0.3;
  ctx.fillStyle = 'rgb(167, 174, 203)';
  for (let m = -K; m <= K; m++) {
    for (let n = -K; n <= K; n++) {
      const x = ox + m * ax + n * bx;
      const y = oy + m * ay + n * by;
      if (x < 0 || x > W || y < 0 || y > H) continue;
      const a =
        base *
        (1 - Math.min(1, Math.hypot(x - ox, y - oy) / maxD)) *
        ramp(W * 0.3, W * 0.58, x) *
        (1 - ramp(H * 0.75, H, y));
      if (a < 0.03) continue;
      ctx.globalAlpha = a;
      ctx.fillRect(x - 1, y - 1, 2, 2);
    }
  }
  ctx.globalAlpha = 1;

  // Once reduced: the circle of radius |shortest| touches four lattice points and holds none inside.
  if (f.settled === TOTAL) {
    ctx.save();
    ctx.globalAlpha = 0.55 * f.alpha;
    ctx.strokeStyle = CYAN;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.arc(ox, oy, s * Math.sqrt(SHORT2), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // The origin.
  ctx.strokeStyle = '#EDEFF7';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(ox, oy, 4, 0, Math.PI * 2);
  ctx.stroke();

  // Basis arrows, labelled with their exact integer coordinates.
  ctx.font = '500 12px "JetBrains Mono", ui-monospace, monospace';
  ctx.textBaseline = 'middle';
  for (const i of [0, 1] as const) {
    const v = f.arrows[i];
    const tip = toPx([v[0] * f.grow, v[1] * f.grow]);
    const dx = tip[0] - ox;
    const dy = tip[1] - oy;
    const len = Math.hypot(dx, dy);
    if (len < 2) continue;
    const color = norm2(v) <= SHORT2 * 1.05 ? CYAN : AMBER;
    drawArrow(ctx, [ox, oy], tip, color, f.alpha);
    // Labels go on opposite sides of their arrows, so near-parallel arrows stay readable.
    const ux = dx / len;
    const uy = dy / len;
    const side = i === 0 ? -1 : 1;
    const lx = tip[0] + ux * 14 - uy * 18 * side;
    const ly = tip[1] + uy * 14 + ux * 18 * side;
    ctx.globalAlpha = f.alpha * f.grow;
    ctx.fillStyle = color;
    ctx.textAlign = lx < tip[0] ? 'right' : 'left';
    ctx.fillText(fmt(RUN.states[f.settled][i]), lx, ly);
  }
  ctx.globalAlpha = 1;
}

export default function LatticeField() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hop, setHop] = useState(0);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!wrap || !canvas || !ctx) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let W = 0;
    let H = 0;
    let dpr = 1;
    let raf = 0;
    let visible = true;
    let shown = -1;
    const t0 = performance.now();

    const render = (now: number) => {
      const elapsed = now - t0;
      const t = reduce ? CYCLE - FADE - 1 : elapsed % CYCLE;
      const theta = reduce ? THETA0 : THETA0 + elapsed * SPIN;
      const frame = frameAt(t);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(ctx, W, H, theta, frame);
      if (frame.settled !== shown) {
        shown = frame.settled;
        setHop(frame.settled);
      }
    };

    const loop = (now: number) => {
      if (visible) render(now);
      raf = requestAnimationFrame(loop);
    };

    const resize = () => {
      const box = wrap.getBoundingClientRect();
      W = box.width;
      H = box.height;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      canvas.style.width = `${W}px`;
      canvas.style.height = `${H}px`;
      if (reduce) render(performance.now());
    };

    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    const io = new IntersectionObserver((entries) => {
      visible = entries.some((e) => e.isIntersecting);
    });
    io.observe(wrap);
    resize();
    if (!reduce) raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
    };
  }, []);

  const basis = RUN.states[hop];
  const done = hop === TOTAL;

  return (
    <div ref={wrapRef} aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 hidden h-[calc(100dvh_-_var(--chrome-h))] min-h-[28rem] overflow-hidden md:block">
      <canvas ref={canvasRef} className="absolute inset-0" />
      <div className="absolute bottom-6 left-[72%] hidden w-80 -translate-x-1/2 border border-line bg-ink/70 p-4 shadow-[0_20px_60px_-30px_rgb(245_194_107/0.45)] backdrop-blur-sm xl:block">
        <Corners />
        <p className="hud-label text-lattice">Gauss reduction &middot; computed live</p>
        <dl className="mt-3 grid grid-cols-[5.5rem_1fr] gap-y-1.5 font-mono text-xs">
          <dt className="text-text-3">Basis</dt>
          <dd className="text-text">
            {fmt(basis[0])} {fmt(basis[1])}
          </dd>
          <dt className="text-text-3">det</dt>
          <dd className="text-text">{det(basis)} &middot; never changes</dd>
          <dt className="text-text-3">Hops</dt>
          <dd className="text-text">
            {hop} / {TOTAL}
          </dd>
          <dt className="text-text-3">Shortest</dt>
          <dd className={done ? 'text-quantum-2' : 'text-text-3'}>
            {done ? `${fmt(SHORTEST)} \u00b7 length \u221a${SHORT2}` : '\u2014'}
          </dd>
        </dl>
      </div>
    </div>
  );
}