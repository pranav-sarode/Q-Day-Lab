import { useEffect, useRef } from 'react';
import type { ChapterId } from '../learn/chapters';
import { findQubit } from '../learn/progress';

/**
 * Toy qubits drifting behind every page, each drawn as a small Bloch sphere: a circle, its equator, and an arrow for
 * the state. Free qubits wander over the sphere. When the cursor comes close, or now and then on their own, they are
 * measured: the arrow snaps to |0> (up, cyan) or |1> (down, violet) with probability cos^2(theta/2) or sin^2(theta/2),
 * holds for a moment, then a Hadamard puts it back on the equator. Linked pairs share a Bell state, so measuring one
 * collapses both to the same value.
 *
 * One canvas, fixed behind the content, ignoring the pointer (the cursor is read from the window). Qubits fade while
 * they pass behind anything marked data-qubits-quiet, so text stays easy to read. It pauses while the tab is hidden,
 * and with reduced motion it draws a single still frame.
 *
 * Each room also hides one golden qubit, marked "?", near the edge of the screen. It is measured only when the cursor
 * reaches it; then it shows what it collapsed to, counts as found in the reader's progress, and fades away.
 */

const CYAN = [94, 231, 242];
const VIOLET = [139, 124, 255];
const MUTED = '167, 174, 203';
const KET = String.fromCharCode(0x27e9);
const REACH = 70;

type Phase = 'free' | 'collapsing' | 'held' | 'reviving';
const GOLD = '245, 194, 107';
type Qubit = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  z: number;
  r: number;
  theta: number;
  phi: number;
  omega: number;
  wobble: number;
  phase: Phase;
  age: number;
  from: number;
  target: number;
  hold: number;
  flash: number;
  outcome: 0 | 1;
  partner: number;
  dim: number;
};

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const ease = (t: number) => (t >= 1 ? 1 : 1 - (1 - t) ** 3);
const mix = (t: number) => CYAN.map((c, i) => Math.round(c + (VIOLET[i]! - c) * t)).join(', ');

function makeQubits(width: number, height: number): Qubit[] {
  const count = Math.round(Math.min(30, Math.max(9, (width * height) / 45000)));
  const qubits: Qubit[] = Array.from({ length: count }, () => {
    const z = rand(0.35, 1);
    const angle = rand(0, Math.PI * 2);
    const speed = rand(5, 13);
    return {
      x: rand(0, width),
      y: rand(0, height),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      z,
      r: 7 + 15 * z,
      theta: rand(0.4, Math.PI - 0.4),
      phi: rand(0, Math.PI * 2),
      omega: rand(0.5, 1.4) * (Math.random() < 0.5 ? -1 : 1),
      wobble: rand(0, Math.PI * 2),
      phase: 'free',
      age: 0,
      from: 0,
      target: 0,
      hold: 0,
      flash: -1,
      outcome: 0,
      partner: -1,
      dim: 1,
    };
  });
  // A few entangled pairs, kept apart from each other by index.
  for (let i = 0; i + 1 < count && i < 6; i += 2) {
    qubits[i]!.partner = i + 1;
    qubits[i + 1]!.partner = i;
  }
  return qubits;
}

export default function QubitField({ hidden = null }: { hidden?: ChapterId | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const hiddenRef = useRef(hidden);
  hiddenRef.current = hidden;

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = 0;
    let height = 0;
    let qubits: Qubit[] = [];
    let pointer: { x: number; y: number } | null = null;
    let quiet: DOMRect[] = [];
    let frame = 0;
    let last = performance.now();
    let special: (Qubit & { room: ChapterId; reported: boolean; fade: number }) | null = null;

    function makeSpecial(room: ChapterId) {
      const angle = rand(0, Math.PI * 2);
      return {
        x: Math.random() < 0.5 ? rand(0.05, 0.2) * width : rand(0.8, 0.95) * width,
        y: rand(0.3, 0.85) * height,
        vx: Math.cos(angle) * 9,
        vy: Math.sin(angle) * 9,
        z: 1,
        r: 17,
        theta: Math.PI / 2,
        phi: rand(0, Math.PI * 2),
        omega: 1.2,
        wobble: 0,
        phase: 'free' as Phase,
        age: 0,
        from: 0,
        target: 0,
        hold: 9,
        flash: -1,
        outcome: 0 as 0 | 1,
        partner: -1,
        dim: 1,
        room,
        reported: false,
        fade: 0,
      };
    }

    function stepSpecial(dt: number) {
      const want = hiddenRef.current;
      if (special && !special.reported && special.room !== want) special = null;
      if (!special && want) special = makeSpecial(want);
      const s = special;
      if (!s) return;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.x < 40 || s.x > width - 40) s.vx = -s.vx;
      if (s.y < 110 || s.y > height - 40) s.vy = -s.vy;
      s.age += dt;
      if (s.flash >= 0) s.flash = s.flash + dt > 0.9 ? -1 : s.flash + dt;
      s.dim += ((behindText(s) ? 0.35 : 1) - s.dim) * Math.min(1, dt * 4);
      if (s.phase === 'free') {
        s.phi += s.omega * dt;
        s.wobble += dt * 0.9;
        s.theta = Math.PI / 2 + 1.1 * Math.sin(s.wobble) * Math.sin(s.wobble * 0.37 + 1);
        if (pointer && Math.hypot(pointer.x - s.x, pointer.y - s.y) < REACH + s.r) measure(s);
      } else if (s.phase === 'collapsing') {
        s.theta = s.from + (s.target - s.from) * ease(s.age / 0.35);
        if (s.age >= 0.35) {
          s.phase = 'held';
          s.age = 0;
          if (!s.reported) {
            s.reported = true;
            findQubit(s.room, s.outcome);
          }
        }
      } else {
        s.fade += dt;
        if (s.fade > 2.8) special = null;
      }
    }

    function drawSpecial(s: NonNullable<typeof special>) {
      const a = s.dim * (s.phase === 'held' ? Math.max(0, 1 - s.fade / 2.8) : 1);
      const pulse = 0.55 + 0.45 * Math.sin(performance.now() / 420);
      const halo = ctx!.createRadialGradient(s.x, s.y, s.r * 0.5, s.x, s.y, s.r * 2.7);
      halo.addColorStop(0, `rgba(${GOLD}, ${0.3 * pulse * a})`);
      halo.addColorStop(1, `rgba(${GOLD}, 0)`);
      ctx!.fillStyle = halo;
      ctx!.beginPath();
      ctx!.arc(s.x, s.y, s.r * 2.7, 0, Math.PI * 2);
      ctx!.fill();
      ctx!.setLineDash([]);
      ctx!.lineWidth = 1.5;
      ctx!.strokeStyle = `rgba(${GOLD}, ${0.9 * a})`;
      ctx!.beginPath();
      ctx!.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx!.stroke();
      ctx!.setLineDash([2, 3]);
      ctx!.lineWidth = 1;
      ctx!.strokeStyle = `rgba(${GOLD}, ${0.45 * a})`;
      ctx!.beginPath();
      ctx!.ellipse(s.x, s.y, s.r, s.r * 0.3, 0, 0, Math.PI * 2);
      ctx!.stroke();
      ctx!.setLineDash([]);
      const color = s.phase === 'free' ? GOLD : (s.outcome === 0 ? CYAN : VIOLET).join(', ');
      const tx = s.x + s.r * Math.sin(s.theta) * Math.cos(s.phi);
      const ty = s.y - s.r * Math.cos(s.theta) + s.r * 0.3 * Math.sin(s.theta) * Math.sin(s.phi);
      ctx!.strokeStyle = `rgba(${color}, ${0.95 * a})`;
      ctx!.lineWidth = 1.8;
      ctx!.beginPath();
      ctx!.moveTo(s.x, s.y);
      ctx!.lineTo(tx, ty);
      ctx!.stroke();
      if (s.flash >= 0) {
        const t = s.flash / 0.9;
        ctx!.strokeStyle = `rgba(${GOLD}, ${(1 - t) * 0.8 * a})`;
        ctx!.lineWidth = 1.8;
        ctx!.beginPath();
        ctx!.arc(s.x, s.y, s.r * (1 + 2.2 * t), 0, Math.PI * 2);
        ctx!.stroke();
      }
      ctx!.fillStyle = `rgba(${GOLD}, ${0.95 * a})`;
      ctx!.font = '11px "JetBrains Mono", ui-monospace, monospace';
      ctx!.fillText(s.phase === 'free' ? '?' : `|${s.outcome}${KET} found`, s.x + s.r + 6, s.y - s.r * 0.4);
    }

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas!.width = Math.round(width * dpr);
      canvas!.height = Math.round(height * dpr);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (qubits.length === 0) qubits = makeQubits(width, height);
    }

    function findQuiet() {
      quiet = Array.from(document.querySelectorAll('[data-qubits-quiet]'), (el) => el.getBoundingClientRect());
    }
    const behindText = (q: Qubit) =>
      quiet.some((b) => q.x > b.left - q.r && q.x < b.right + q.r && q.y > b.top - q.r && q.y < b.bottom + q.r);

    function measure(q: Qubit, outcome?: 0 | 1) {
      const result = outcome ?? (Math.random() < Math.cos(q.theta / 2) ** 2 ? 0 : 1);
      q.phase = 'collapsing';
      q.age = 0;
      q.from = q.theta;
      q.target = result === 0 ? 0 : Math.PI;
      q.outcome = result;
      q.hold = rand(1.4, 2.4);
      q.flash = 0;
      return result;
    }

    function measureWithPartner(q: Qubit) {
      const result = measure(q);
      const p = qubits[q.partner];
      if (p && p.phase === 'free') measure(p, result);
    }

    function step(dt: number) {
      for (const q of qubits) {
        q.x += q.vx * dt * q.z;
        q.y += q.vy * dt * q.z;
        const m = q.r * 2;
        if (q.x < -m) q.x = width + m;
        if (q.x > width + m) q.x = -m;
        if (q.y < -m) q.y = height + m;
        if (q.y > height + m) q.y = -m;
        q.age += dt;
        if (q.flash >= 0) q.flash = q.flash + dt > 0.9 ? -1 : q.flash + dt;
        q.dim += ((behindText(q) ? 0.25 : 1) - q.dim) * Math.min(1, dt * 4);

        if (q.phase === 'free') {
          q.phi += q.omega * dt;
          q.wobble += dt * 0.7;
          q.theta = Math.PI / 2 + 1.1 * Math.sin(q.wobble) * Math.sin(q.wobble * 0.37 + q.z);
          const near = pointer && Math.hypot(pointer.x - q.x, pointer.y - q.y) < REACH + q.r;
          if (near || Math.random() < dt / 11) measureWithPartner(q);
        } else if (q.phase === 'collapsing') {
          q.theta = q.from + (q.target - q.from) * ease(q.age / 0.35);
          if (q.age >= 0.35) {
            q.phase = 'held';
            q.age = 0;
          }
        } else if (q.phase === 'held') {
          if (q.age >= q.hold) {
            q.phase = 'reviving';
            q.age = 0;
            q.from = q.theta;
          }
        } else {
          q.phi += q.omega * dt;
          q.theta = q.from + (Math.PI / 2 - q.from) * ease(q.age / 0.6);
          if (q.age >= 0.6) {
            q.phase = 'free';
            q.age = 0;
            q.wobble = Math.asin(Math.max(-1, Math.min(1, (q.theta - Math.PI / 2) / 1.1))) || 0;
          }
        }
      }
      // Entangled partners drift together: pulled in past 240 px, pushed out inside 70 px.
      for (const q of qubits) {
        if (q.partner < 0) continue;
        const p = qubits[q.partner]!;
        const dx = p.x - q.x;
        const dy = p.y - q.y;
        const d = Math.hypot(dx, dy) || 1;
        const push = d > 240 ? 6 : d < 70 ? -6 : 0;
        q.vx += (dx / d) * push * dt;
        q.vy += (dy / d) * push * dt;
        const speed = Math.hypot(q.vx, q.vy);
        if (speed > 16) {
          q.vx *= 16 / speed;
          q.vy *= 16 / speed;
        }
      }
    }

    function draw() {
      ctx!.clearRect(0, 0, width, height);
      ctx!.lineCap = 'round';
      // Links between entangled partners first, under the spheres.
      for (let i = 0; i < qubits.length; i++) {
        const q = qubits[i]!;
        if (q.partner <= i) continue;
        const p = qubits[q.partner]!;
        if (Math.hypot(p.x - q.x, p.y - q.y) > 420) continue;
        const lit = q.flash >= 0 || p.flash >= 0;
        ctx!.setLineDash([3, 5]);
        ctx!.strokeStyle = `rgba(139, 124, 255, ${(lit ? 0.45 : 0.16) * Math.min(q.z * q.dim, p.z * p.dim)})`;
        ctx!.lineWidth = 1;
        ctx!.beginPath();
        ctx!.moveTo(q.x, q.y);
        ctx!.lineTo(p.x, p.y);
        ctx!.stroke();
      }
      for (const q of qubits) {
        const a = (0.3 + 0.6 * q.z) * q.dim;
        const { x, y, r } = q;
        ctx!.setLineDash([]);
        ctx!.lineWidth = 1;
        ctx!.strokeStyle = `rgba(${MUTED}, ${0.3 * a})`;
        ctx!.beginPath();
        ctx!.arc(x, y, r, 0, Math.PI * 2);
        ctx!.stroke();
        ctx!.setLineDash([2, 3]);
        ctx!.strokeStyle = `rgba(${MUTED}, ${0.2 * a})`;
        ctx!.beginPath();
        ctx!.ellipse(x, y, r, r * 0.3, 0, 0, Math.PI * 2);
        ctx!.stroke();
        ctx!.setLineDash([]);

        const tx = x + r * Math.sin(q.theta) * Math.cos(q.phi);
        const ty = y - r * Math.cos(q.theta) + r * 0.3 * Math.sin(q.theta) * Math.sin(q.phi);
        const color = mix((1 - Math.cos(q.theta)) / 2);
        ctx!.strokeStyle = `rgba(${color}, ${0.85 * a})`;
        ctx!.lineWidth = 1.5;
        ctx!.beginPath();
        ctx!.moveTo(x, y);
        ctx!.lineTo(tx, ty);
        ctx!.stroke();
        const glow = ctx!.createRadialGradient(tx, ty, 0, tx, ty, 3 + 5 * q.z);
        glow.addColorStop(0, `rgba(${color}, ${a})`);
        glow.addColorStop(1, `rgba(${color}, 0)`);
        ctx!.fillStyle = glow;
        ctx!.beginPath();
        ctx!.arc(tx, ty, 3 + 5 * q.z, 0, Math.PI * 2);
        ctx!.fill();

        if (q.flash >= 0) {
          const t = q.flash / 0.9;
          ctx!.strokeStyle = `rgba(${q.outcome === 0 ? CYAN.join(', ') : VIOLET.join(', ')}, ${(1 - t) * 0.7 * a})`;
          ctx!.lineWidth = 1.5;
          ctx!.beginPath();
          ctx!.arc(x, y, r * (1 + 1.6 * t), 0, Math.PI * 2);
          ctx!.stroke();
        }
        if (q.phase === 'held' && q.z > 0.7) {
          ctx!.fillStyle = `rgba(${q.outcome === 0 ? CYAN.join(', ') : VIOLET.join(', ')}, ${0.8 * a})`;
          ctx!.font = '10px "JetBrains Mono", ui-monospace, monospace';
          ctx!.fillText(`|${q.outcome}${KET}`, x + r + 4, y + (q.outcome === 0 ? -r * 0.6 : r * 0.9));
        }
      }
    }

    function tick(now: number) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!document.hidden) {
        step(dt);
        stepSpecial(dt);
        draw();
        if (special) drawSpecial(special);
      }
      frame = requestAnimationFrame(tick);
    }

    const onMove = (e: PointerEvent) => {
      pointer = { x: e.clientX, y: e.clientY };
    };
    const onLeave = () => {
      pointer = null;
    };
    const onResize = () => {
      resize();
      if (still) draw();
    };

    resize();
    findQuiet();
    const quietTimer = window.setInterval(findQuiet, 400);
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', findQuiet, { passive: true });
    if (still) {
      for (const q of qubits) q.dim = behindText(q) ? 0.25 : 1;
      draw();
    } else {
      window.addEventListener('pointermove', onMove, { passive: true });
      document.documentElement.addEventListener('pointerleave', onLeave);
      frame = requestAnimationFrame(tick);
    }
    return () => {
      cancelAnimationFrame(frame);
      window.clearInterval(quietTimer);
      window.removeEventListener('scroll', findQuiet);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 size-full" />;
}