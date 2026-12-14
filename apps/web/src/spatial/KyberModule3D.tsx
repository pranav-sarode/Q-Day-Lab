import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { type KyberLive, askLab, kyberLive } from '../learn/live';
import { type Stage, createStage } from './stage';

/**
 * ML-KEM-768, live: the run the Glass Box above has just computed, laid out left to right in three stations. Key
 * generation: the public matrix A (3 x 3 rings of 256 coefficients), the small secret s and noise e, and the public
 * key t. Encapsulation: the ciphertext u and v. Decapsulation: Alice's and Bob's copies of the 32-byte shared key,
 * byte by byte, joined in green where they agree and in red where they don't (after a flipped bit, Bob's check fails
 * and he returns a different key: implicit rejection). The station the lab is on is lit; click a station to move the
 * lab there; point at a bar to read it.
 */

const Q = 3329;
const RING = 0.0105;
const P = 0.027;
const BAR = 0.00072;
const TALL = 0.014;
const KEY_X = 0.06;
const KEY_PITCH = 0.0046;
const KEY_Z = 0.018;

const CYAN = new THREE.Color('#5ee7f2');
const VIOLET = new THREE.Color('#8b7cff');
const LILAC = new THREE.Color('#c7bfff');
const AMBER = new THREE.Color('#f5c26b');
const GREY = new THREE.Color('#7d85a8');
const GREEN = new THREE.Color('#54dea0');
const RED = new THREE.Color('#ff6b7a');

const centred = (c: number) => (c > Q / 2 ? c - Q : c);

type Ring = { name: string; poly: Uint16Array; small: boolean; x: number; z: number };

/** Every ring of the first two stations, in the order their bars are stored. */
function rings(live: KyberLive): { keygen: Ring[]; encaps: Ring[] } {
  const row = (i: number) => (i - 1) * P;
  const keygen: Ring[] = [];
  live.A.forEach((r, i) => r.forEach((poly, j) => keygen.push({ name: `A[${i}][${j}]`, poly, small: false, x: -0.215 + j * P, z: row(i) })));
  live.s.forEach((poly, i) => keygen.push({ name: `s[${i}]`, poly, small: true, x: -0.125, z: row(i) }));
  live.e.forEach((poly, i) => keygen.push({ name: `e[${i}]`, poly, small: true, x: -0.098, z: row(i) }));
  live.t.forEach((poly, i) => keygen.push({ name: `t[${i}]`, poly, small: false, x: -0.062, z: row(i) }));
  const encaps: Ring[] = [];
  live.u.forEach((poly, i) => encaps.push({ name: `u[${i}]`, poly, small: false, x: -0.005, z: row(i) }));
  encaps.push({ name: 'v', poly: live.v, small: false, x: 0.022, z: 0 });
  return { keygen, encaps };
}

function barOf(ring: Ring, k: number) {
  const v = centred(ring.poly[k]!);
  const height = ring.small ? (Math.abs(v) / 2) * TALL + 0.0005 : (Math.abs(v) / (Q / 2)) * TALL + 0.0004;
  const colour = ring.small ? (v === 2 ? AMBER : v === 1 ? CYAN : v === 0 ? GREY : v === -1 ? LILAC : VIOLET) : v >= 0 ? CYAN : VIOLET;
  const angle = (k / 256) * Math.PI * 2;
  return { v, height, colour, x: ring.x + Math.cos(angle) * RING, z: ring.z + Math.sin(angle) * RING };
}

const stationOf = (step: number) => (step <= 0 ? 0 : step === 1 ? 1 : step >= 5 ? -1 : 2);
const hex = (b: number) => `0x${b.toString(16).padStart(2, '0')}`;


export default function KyberModule3D({
  distance,
  label,
  onStage,
  onFail,
}: {
  distance: number;
  label: string;
  onStage?: (stage: Stage | null) => void;
  onFail?: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<{ text: string; bad: boolean } | null>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let stage: Stage;
    try {
      stage = createStage(el, { distance, autoRotate: false });
    } catch {
      onFail?.();
      return;
    }
    onStage?.(stage);

    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const stations = [18 * 256, 4 * 256, 96].map((count) => {
      const material = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.05, transparent: true, opacity: 1 });
      const mesh = new THREE.InstancedMesh(geometry, material, count);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      stage.world.add(mesh);
      return { mesh, material, opacity: 1, tracks: [] as THREE.LineLoop[], labels: [] as ReturnType<Stage['label']>[] };
    });
    const trackMaterial = stations.map(() => new THREE.LineBasicMaterial({ color: 0xc7cbe0, transparent: true, opacity: 0.55 }));
    const circle = new THREE.BufferGeometry().setFromPoints(
      Array.from({ length: 64 }, (_, i) => new THREE.Vector3(Math.cos((i / 64) * Math.PI * 2) * RING, 0, Math.sin((i / 64) * Math.PI * 2) * RING)),
    );
    const named = (index: number, text: string, at: THREE.Vector3, className = '') => stations[index]!.labels.push(stage.label(text, at, `whitespace-nowrap ${className}`));

    // Labels and ring tracks are laid out once; the bars are filled from each run.
    let built = false;
    const build = (live: KyberLive) => {
      const { keygen, encaps } = rings(live);
      [keygen, encaps].forEach((list, s) =>
        list.forEach((ring) => {
          const track = new THREE.LineLoop(circle, trackMaterial[s]);
          track.position.set(ring.x, 0, ring.z);
          stage.world.add(track);
          stations[s]!.tracks.push(track);
        }),
      );
      const top = TALL + 0.012;
      named(0, 'A, 3 \u00d7 3', new THREE.Vector3(-0.188, top, -P - 0.02));
      named(0, 's', new THREE.Vector3(-0.125, top, -P - 0.02));
      named(0, 'e', new THREE.Vector3(-0.098, top, -P - 0.02));
      named(0, 't', new THREE.Vector3(-0.062, top, -P - 0.02));
      named(0, '1 \u00b7 key generation', new THREE.Vector3(-0.14, 0, P + 0.03), 'text-quantum-2');
      named(1, 'u', new THREE.Vector3(-0.005, top, -P - 0.02));
      named(1, 'v', new THREE.Vector3(0.022, top, -0.02));
      named(1, '2 \u00b7 encapsulation', new THREE.Vector3(0.008, 0, P + 0.03), 'text-quantum-2');
      named(2, 'K, Alice', new THREE.Vector3(KEY_X + 15.5 * KEY_PITCH, 0.036, -KEY_Z - 0.008));
      named(2, 'K, Bob', new THREE.Vector3(KEY_X + 15.5 * KEY_PITCH, 0.036, KEY_Z + 0.008));
      named(2, '3 \u00b7 decapsulation', new THREE.Vector3(KEY_X + 15.5 * KEY_PITCH, 0, P + 0.03), 'text-quantum-2');
      built = true;
    };
    const keyStatus = stage.label('', new THREE.Vector3(KEY_X + 15.5 * KEY_PITCH, 0, P + 0.052), 'whitespace-nowrap text-[12px]');
    stations[2]!.labels.push(keyStatus);

    // Where every bar stands and how tall it is; the matrices are rebuilt from these when a run changes or grows in.
    const base = stations.map((s) => ({ x: new Float32Array(s.mesh.count), z: new Float32Array(s.mesh.count), h: new Float32Array(s.mesh.count), w: new Float32Array(s.mesh.count), d: new Float32Array(s.mesh.count) }));
    let live = kyberLive.get();
    let grownAt = -1;
    let now = 0;
    const fill = () => {
      if (!live) return;
      if (!built) build(live);
      const { keygen, encaps } = rings(live);
      [keygen, encaps].forEach((list, s) => {
        const mesh = stations[s]!.mesh;
        list.forEach((ring, r) => {
          for (let k = 0; k < 256; k++) {
            const i = r * 256 + k;
            const bar = barOf(ring, k);
            base[s]!.x[i] = bar.x;
            base[s]!.z[i] = bar.z;
            base[s]!.h[i] = bar.height;
            base[s]!.w[i] = BAR;
            base[s]!.d[i] = BAR;
            mesh.setColorAt(i, bar.colour);
          }
        });
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      });
      const keys = stations[2]!.mesh;
      for (let b = 0; b < 32; b++) {
        const a = live.kAlice[b]!;
        const o = live.kBob[b]!;
        const same = a === o;
        const x = KEY_X + b * KEY_PITCH;
        for (const [i, byte, z] of [
          [b, a, -KEY_Z],
          [32 + b, o, KEY_Z],
        ] as const) {
          base[2]!.x[i] = x;
          base[2]!.z[i] = z;
          base[2]!.h[i] = (byte / 255) * 0.03 + 0.001;
          base[2]!.w[i] = KEY_PITCH * 0.72;
          base[2]!.d[i] = KEY_PITCH * 0.72;
          keys.setColorAt(i, i < 32 || same ? AMBER : RED);
        }
        base[2]!.x[64 + b] = x;
        base[2]!.z[64 + b] = 0;
        base[2]!.h[64 + b] = 0.0012;
        base[2]!.w[64 + b] = KEY_PITCH * 0.3;
        base[2]!.d[64 + b] = KEY_Z * 2;
        keys.setColorAt(64 + b, same ? GREEN : RED);
      }
      if (keys.instanceColor) keys.instanceColor.needsUpdate = true;
      const same = live.kAlice.filter((b, i) => b === live!.kBob[i]).length;
      keyStatus.element.textContent = live.accepted ? `${same} of 32 bytes match` : `${same} of 32 match \u00b7 rejected`;
      keyStatus.element.style.color = live.accepted ? '#54dea0' : '#ff6b7a';
      grownAt = now;
    };

    const matrix = new THREE.Matrix4();
    const turn = new THREE.Quaternion();
    const spot = new THREE.Vector3();
    const size = new THREE.Vector3();
    const place = (g: number) => {
      stations.forEach((s, n) => {
        const b = base[n]!;
        for (let i = 0; i < s.mesh.count; i++) {
          const h = Math.max(1e-5, b.h[i]! * g);
          spot.set(b.x[i]!, h / 2, b.z[i]!);
          size.set(b.w[i]!, h, b.d[i]!);
          matrix.compose(spot, turn, size);
          s.mesh.setMatrixAt(i, matrix);
        }
        s.mesh.instanceMatrix.needsUpdate = true;
      });
    };

    fill();
    place(1);
    const unsubscribe = kyberLive.subscribe(() => {
      const next = kyberLive.get();
      const changed = !live || !next || next.kAlice !== live.kAlice || next.kBob !== live.kBob;
      live = next;
      if (changed) fill();
    });

    // Fit the whole width (about 0.46 m with its labels) to the frame, whatever its shape, seen from the front and above.
    const aspect = Math.max(0.6, el.clientWidth / Math.max(1, el.clientHeight));
    const halfWidth = 0.255;
    const fit = halfWidth / (Math.tan(THREE.MathUtils.degToRad(stage.camera.fov / 2)) * aspect);
    const reach = Math.max(0.3, fit * 1.04);
    stage.camera.position.set(0, reach * 0.52, reach * 0.85);
    stage.controls.target.set(0, 0, 0.01);
    stage.controls.minDistance = reach * 0.35;
    stage.controls.maxDistance = reach * 2.2;
    stage.controls.update();

    stage.onFrame((t, dt) => {
      now = t;
      if (grownAt >= 0) {
        const g = Math.min(1, (t - grownAt) / 0.7);
        place(1 - (1 - g) ** 3);
        if (g >= 1) grownAt = -1;
      }
      const lit = stationOf(live?.step ?? 0);
      stations.forEach((s, n) => {
        const target = lit < 0 || lit === n ? 1 : 0.2;
        s.opacity += (target - s.opacity) * Math.min(1, dt * 6);
        s.material.opacity = s.opacity;
        s.material.depthWrite = s.opacity > 0.9;
        trackMaterial[n]!.opacity = 0.55 * s.opacity;
        for (const l of s.labels) l.element.style.opacity = String(0.35 + 0.65 * s.opacity);
      });
    });

    const describe = (n: number, i: number): { text: string; bad: boolean } | null => {
      if (!live) return null;
      if (n < 2) {
        const list = rings(live)[n === 0 ? 'keygen' : 'encaps'];
        const ring = list[Math.floor(i / 256)];
        if (!ring) return null;
        const k = i % 256;
        const v = centred(ring.poly[k]!);
        return { text: `${ring.name}, coefficient ${k}: ${v} (stored as ${ring.poly[k]} mod 3329)`, bad: false };
      }
      const b = i % 32;
      const a = live.kAlice[b]!;
      const o = live.kBob[b]!;
      return { text: `K byte ${b}: Alice ${hex(a)}, Bob ${hex(o)}: ${a === o ? 'the same' : 'different'}`, bad: a !== o };
    };
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const pick = (event: PointerEvent) => {
      const rect = el.getBoundingClientRect();
      ndc.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      ray.setFromCamera(ndc, stage.camera);
      const hit = ray.intersectObjects(stations.map((s) => s.mesh))[0];
      if (!hit || hit.instanceId === undefined) return null;
      return { n: stations.findIndex((s) => s.mesh === hit.object), i: hit.instanceId };
    };
    let down: { x: number; y: number } | null = null;
    const onMove = (event: PointerEvent) => {
      const hit = pick(event);
      el.style.cursor = hit ? 'pointer' : '';
      setHover(hit ? describe(hit.n, hit.i) : null);
    };
    const onDown = (event: PointerEvent) => (down = { x: event.clientX, y: event.clientY });
    const onUp = (event: PointerEvent) => {
      if (!down || Math.hypot(event.clientX - down.x, event.clientY - down.y) > 5) return;
      down = null;
      const hit = pick(event);
      if (!hit) return;
      const step = live?.step ?? 0;
      askLab.kyberStep(hit.n === 0 ? 0 : hit.n === 1 ? 1 : step >= 2 && step <= 4 ? step : 2);
    };
    const onLeave = () => {
      el.style.cursor = '';
      setHover(null);
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointerleave', onLeave);

    return () => {
      unsubscribe();
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointerleave', onLeave);
      for (const s of stations) {
        for (const l of s.labels) l.removeFromParent();
        for (const t of s.tracks) t.removeFromParent();
        s.material.dispose();
      }
      for (const m of trackMaterial) m.dispose();
      circle.dispose();
      geometry.dispose();
      onStage?.(null);
      stage.dispose();
    };
    // Built once; every new run arrives through the live store.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [distance]);

  return (
    <div className="relative h-full w-full">
      <div
        ref={host}
        tabIndex={0}
        role="img"
        aria-label={`${label}. Live: the ML-KEM-768 run from the Glass Box above, from key generation to both copies of the shared key. Drag or use the arrow keys to turn it.`}
        className="relative h-full w-full cursor-grab outline-none focus-visible:ring-2 focus-visible:ring-quantum-2/60 active:cursor-grabbing"
      />
      {hover && (
        <p
          className={`pointer-events-none absolute right-4 top-4 max-w-[60%] rounded-lg border bg-ink/85 px-3 py-1.5 font-mono text-[11px] backdrop-blur-md ${
            hover.bad ? 'border-break/60 text-break' : 'border-line text-text'
          }`}
        >
          {hover.text}
        </p>
      )}
    </div>
  );
}