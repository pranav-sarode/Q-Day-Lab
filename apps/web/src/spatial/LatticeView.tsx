import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { type Stage, arrow, createStage, glowTexture, pointArrow } from './stage';

export type Vec3 = [number, number, number];

const AMBER = 0xf5c26b;
const CYAN = 0x5ee7f2;
const RADIUS = 7.2;

const add = (a: Vec3, b: Vec3, s = 1): Vec3 => [a[0] + s * b[0], a[1] + s * b[1], a[2] + s * b[2]];
const v3 = (a: Vec3) => new THREE.Vector3(a[0], a[2], a[1]); // maths z points up on screen
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

/** Every lattice point within RADIUS of the origin, from a short basis (so small coefficients reach them all). */
export function latticePoints(basis: Vec3[], radius = RADIUS): Vec3[] {
  const out: Vec3[] = [];
  const k = 6;
  for (let a = -k; a <= k; a++)
    for (let b = -k; b <= k; b++)
      for (let c = -k; c <= k; c++) {
        let p: Vec3 = [0, 0, 0];
        p = add(p, basis[0]!, a);
        p = add(p, basis[1]!, b);
        p = add(p, basis[2]!, c);
        if (Math.hypot(...p) <= radius) out.push(p);
      }
  return out;
}

/** The 12 edges of the cell spanned by three vectors from the origin. */
function cellEdges(b: Vec3[]): Float32Array {
  const corners: Vec3[] = [];
  for (let i = 0; i < 8; i++) {
    let p: Vec3 = [0, 0, 0];
    for (let j = 0; j < 3; j++) if (i & (1 << j)) p = add(p, b[j]!);
    corners.push(p);
  }
  const edges: number[] = [];
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 3; j++) {
      const k = i | (1 << j);
      if (k !== i) {
        const p = v3(corners[i]!);
        const q = v3(corners[k]!);
        edges.push(p.x, p.y, p.z, q.x, q.y, q.z);
      }
    }
  return new Float32Array(edges);
}

export type LatticeHandle = { stage: Stage };

/**
 * A 3D lattice you can turn: its points, a basis (long and skewed, or the short one LLL finds), the cell that basis
 * spans, and the empty ball around the origin whose radius is the shortest vector.
 */
export default function LatticeView({
  skewed,
  reduced,
  showReduced,
  showBall,
  shortest,
  onReady,
}: {
  skewed: Vec3[];
  reduced: Vec3[];
  showReduced: boolean;
  showBall: boolean;
  shortest: number;
  onReady?: (handle: LatticeHandle) => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const api = useRef<{ target: (reduced: boolean) => void; ball: (on: boolean) => void } | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const stage = createStage(host, { distance: 28 });
    const { world } = stage;

    // Points: small bright spheres with a soft additive glow, the origin brightest.
    const points = latticePoints(reduced);
    const geometry = new THREE.SphereGeometry(0.17, 16, 12);
    const material = new THREE.MeshStandardMaterial({ color: 0xc7bfff, emissive: 0x8b7cff, emissiveIntensity: 0.9, roughness: 0.4 });
    const dots = new THREE.InstancedMesh(geometry, material, points.length);
    const m = new THREE.Matrix4();
    points.forEach((p, i) => dots.setMatrixAt(i, m.makeTranslation(v3(p))));
    world.add(dots);
    const glow = new THREE.Points(
      new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points.flatMap((p) => v3(p).toArray()), 3)),
      new THREE.PointsMaterial({ map: glowTexture(), color: 0x8b7cff, size: 1.1, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 }),
    );
    world.add(glow);
    const origin = new THREE.Mesh(new THREE.SphereGeometry(0.28, 24, 16), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 1 }));
    world.add(origin);

    // The basis arrows and their cell, morphing between the skewed and the reduced basis.
    const arrows = [0, 1, 2].map(() => arrow(new THREE.Vector3(1, 0, 0), AMBER, 0.07));
    arrows.forEach((a) => world.add(a));
    const cellGeometry = new THREE.BufferGeometry();
    cellGeometry.setAttribute('position', new THREE.BufferAttribute(cellEdges(skewed), 3));
    const cellMaterial = new THREE.LineBasicMaterial({ color: AMBER, transparent: true, opacity: 0.55 });
    const cell = new THREE.LineSegments(cellGeometry, cellMaterial);
    world.add(cell);
    const tips = [0, 1, 2].map((i) => stage.label('', v3(skewed[i]!), 'text-lattice'));

    // The empty ball: no lattice point but the origin lies strictly inside it.
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(shortest, 48, 32),
      new THREE.MeshStandardMaterial({ color: CYAN, emissive: CYAN, emissiveIntensity: 0.25, transparent: true, opacity: 0.12, depthWrite: false }),
    );
    const ballRing = new THREE.Mesh(new THREE.TorusGeometry(shortest, 0.02, 8, 96), new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.7 }));
    ballRing.rotation.x = Math.PI / 2;
    const ballGroup = new THREE.Group();
    ballGroup.add(ball, ballRing);
    ballGroup.visible = false;
    world.add(ballGroup);

    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let from = skewed;
    let to = skewed;
    let t0 = -1;
    let toReduced = false;
    const MORPH = 1.6;
    const color = new THREE.Color();

    const draw = (basis: Vec3[], mix: number) => {
      color.setHex(AMBER).lerp(new THREE.Color(CYAN), mix);
      basis.forEach((b, i) => {
        pointArrow(arrows[i]!, v3(b));
        const mat = (arrows[i]!.userData.shaft as THREE.Mesh).material as THREE.MeshStandardMaterial;
        mat.color.copy(color);
        mat.emissive.copy(color);
        tips[i]!.position.copy(v3(b).multiplyScalar(1.06));
      });
      cellGeometry.setAttribute('position', new THREE.BufferAttribute(cellEdges(basis), 3));
      cellMaterial.color.copy(color);
    };
    const labelTips = (basis: Vec3[], cls: string) =>
      basis.forEach((b, i) => {
        tips[i]!.element.textContent = `(${b.map((x) => (x < 0 ? `\u2212${-x}` : x)).join(', ')})`;
        tips[i]!.element.className = `pointer-events-none select-none font-mono text-[11px] ${cls}`;
      });
    draw(skewed, 0);
    labelTips(skewed, 'text-lattice');

    stage.onFrame((seconds) => {
      if (t0 < 0) return;
      const k = still ? 1 : Math.min(1, (seconds - t0) / MORPH);
      const e = ease(k);
      const basis = from.map((f, i) => {
        const g = to[i]!;
        return [f[0] + (g[0] - f[0]) * e, f[1] + (g[1] - f[1]) * e, f[2] + (g[2] - f[2]) * e] as Vec3;
      });
      draw(basis, toReduced ? e : 1 - e);
      // Move the camera in for the short basis, out for the long one, along its current line of sight.
      const want = 28 * (toReduced ? 0.55 + 0.45 * (1 - e) : 0.55 + 0.45 * e);
      stage.camera.position.setLength(want);
      if (k >= 1) {
        t0 = -1;
        labelTips(to, toReduced ? 'text-quantum-2' : 'text-lattice');
      }
    });

    let now = 0;
    stage.onFrame((seconds) => {
      now = seconds;
      if (ballGroup.visible) ballRing.rotation.z = seconds * 0.3;
    });

    api.current = {
      target(red) {
        if (red === toReduced && t0 < 0) return;
        from = toReduced ? reduced : skewed;
        to = red ? reduced : skewed;
        toReduced = red;
        t0 = now;
        tips.forEach((tip) => (tip.element.textContent = ''));
      },
      ball(on) {
        ballGroup.visible = on;
      },
    };
    onReady?.({ stage });
    return () => {
      api.current = null;
      stage.dispose();
    };
    // The lattice itself never changes; the props below steer it through api.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    api.current?.target(showReduced);
  }, [showReduced]);
  useEffect(() => {
    api.current?.ball(showBall);
  }, [showBall]);

  return (
    <div
      ref={hostRef}
      tabIndex={0}
      role="img"
      aria-label={`A three-dimensional lattice: about ${latticePoints(reduced).length} points around a bright origin. ${
        showReduced ? 'The short basis LLL found' : 'A long, skewed basis'
      } is drawn as three arrows with the cell they span${showBall ? ', and a ball whose radius is the shortest vector contains no other point' : ''}. Drag or use the arrow keys to turn it.`}
      className="relative h-full w-full cursor-grab outline-none active:cursor-grabbing focus-visible:ring-1 focus-visible:ring-quantum-2/60"
    />
  );
}