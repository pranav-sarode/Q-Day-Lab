import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { type VectorCase, type VectorKind, loadVectors } from '@qday/proof';
import { askLab, proofLive, proofSummary } from '../learn/live';
import { type Stage, createStage } from './stage';

/**
 * The proof wall, live: one cube for each of NIST's 240 ML-KEM test vectors, coloured by what the Proof Room above has
 * just computed. Cubes light up as the room runs them, and a vector that fails (like the answer you break on purpose)
 * turns red and pulses here too. Point at a cube to see which test it is; click it to open it in the room's inspector.
 */

const PARAMS = ['ML-KEM-512', 'ML-KEM-768', 'ML-KEM-1024'];
const KINDS: VectorKind[] = ['keyGen', 'encapsulation', 'decapsulation', 'encapsulationKeyCheck', 'decapsulationKeyCheck'];
const KIND_NAME: Record<VectorKind, string> = {
  keyGen: 'key generation',
  encapsulation: 'encapsulation',
  decapsulation: 'decapsulation',
  encapsulationKeyCheck: 'encapsulation-key check',
  decapsulationKeyCheck: 'decapsulation-key check',
};
const PITCH = 0.0105;
const CUBE = 0.0084;
const PER_ROW = 5;
const BAND_GAP = 0.0075;
const COLUMN_GAP = 0.03;

const IDLE = new THREE.Color('#2b3456');
const RUNNING = new THREE.Color('#5ee7f2');
const PASS = new THREE.Color('#54dea0');
const FAIL = new THREE.Color('#ff6b7a');
const WHITE = new THREE.Color('#ffffff');

/** Three columns, one per parameter set; inside each, bands by kind from the top, five cubes to a row. */
function layout(cases: VectorCase[]): THREE.Vector3[] {
  const spots: THREE.Vector3[] = cases.map(() => new THREE.Vector3());
  const width = PER_ROW * PITCH;
  PARAMS.forEach((param, column) => {
    const x0 = (column - 1) * (width + COLUMN_GAP) - width / 2 + PITCH / 2;
    let y = 0;
    for (const kind of KINDS) {
      let k = 0;
      cases.forEach((c, i) => {
        if (c.parameterSet !== param || c.kind !== kind) return;
        spots[i]!.set(x0 + (k % PER_ROW) * PITCH, y - Math.floor(k / PER_ROW) * PITCH, 0);
        k++;
      });
      y -= Math.ceil(k / PER_ROW) * PITCH + BAND_GAP;
    }
  });
  const centre = new THREE.Box3().setFromPoints(spots).getCenter(new THREE.Vector3());
  for (const s of spots) s.sub(centre);
  return spots;
}


export default function ProofWall3D({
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

    const cases = loadVectors();
    const spots = layout(cases);
    const geometry = new THREE.BoxGeometry(CUBE, CUBE, CUBE);
    const material = new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0.08, emissive: 0x0c1020 });
    const cubes = new THREE.InstancedMesh(geometry, material, cases.length);
    cubes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    stage.world.add(cubes);

    const box = new THREE.Box3().setFromPoints(spots);
    const size = box.getSize(new THREE.Vector3());
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(size.x + 0.03, 0.006, 0.03),
      new THREE.MeshStandardMaterial({ color: 0x232a45, roughness: 0.8 }),
    );
    base.position.set(0, box.min.y - CUBE / 2 - 0.006, 0);
    stage.world.add(base);

    const width = PER_ROW * PITCH;
    const titles = PARAMS.map((param, column) =>
      stage.label(param, new THREE.Vector3((column - 1) * (width + COLUMN_GAP), box.max.y + 0.014, 0), 'text-text'),
    );
    const status = stage.label('', new THREE.Vector3(0, box.min.y - 0.022, 0.01), 'whitespace-nowrap text-[12px]');

    // A wall is read from the front: start square on, a little above, at a distance that fits it.
    const radius = new THREE.Box3().setFromPoints(spots).getBoundingSphere(new THREE.Sphere()).radius;
    stage.camera.position.set(radius * 0.25, radius * 0.35, radius * 2.55);
    stage.controls.target.set(0, 0, 0);
    stage.controls.minDistance = radius * 1.1;
    stage.controls.maxDistance = radius * 6;
    stage.controls.update();

    let live = proofLive.get();
    let hovered = -1;
    const colour = new THREE.Color();
    const paint = () => {
      for (let i = 0; i < cases.length; i++) {
        const r = live?.results[i] ?? null;
        const running = !!live?.running && r === null && i < (live?.cursor ?? 0) + 2 && i >= (live?.cursor ?? 0);
        colour.copy(r === true ? PASS : r === false ? FAIL : running ? RUNNING : IDLE);
        if (live?.selected === i || hovered === i) colour.lerp(WHITE, 0.35);
        cubes.setColorAt(i, colour);
      }
      if (cubes.instanceColor) cubes.instanceColor.needsUpdate = true;
      const summary = proofSummary(live);
      status.element.textContent = summary.text;
      status.element.style.color = summary.bad ? '#ff6b7a' : '#54dea0';
    };
    paint();
    const unsubscribe = proofLive.subscribe(() => {
      live = proofLive.get();
      paint();
    });

    const matrix = new THREE.Matrix4();
    const scale = new THREE.Vector3();
    const turn = new THREE.Quaternion();
    stage.onFrame((t) => {
      for (let i = 0; i < cases.length; i++) {
        const r = live?.results[i] ?? null;
        let k = 1;
        if (r === false) k = 1.18 + 0.16 * Math.sin(t * 6);
        if (live?.selected === i || hovered === i) k = Math.max(k, 1.3);
        scale.setScalar(k);
        matrix.compose(spots[i]!, turn, scale);
        cubes.setMatrixAt(i, matrix);
      }
      cubes.instanceMatrix.needsUpdate = true;
    });

    const describe = (i: number) => {
      const c = cases[i]!;
      const r = live?.results[i] ?? null;
      const verdict = r === true ? 'passed' : r === false ? 'failed' : 'not run yet';
      const broken = live?.corrupted === i ? ', its answer changed on purpose' : '';
      return { text: `${c.parameterSet} \u00b7 ${KIND_NAME[c.kind]} \u00b7 test ${c.tcId}: ${verdict}${broken}`, bad: r === false };
    };
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const pick = (event: PointerEvent) => {
      const rect = el.getBoundingClientRect();
      ndc.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      ray.setFromCamera(ndc, stage.camera);
      return ray.intersectObject(cubes)[0]?.instanceId ?? -1;
    };
    let down: { x: number; y: number } | null = null;
    const onMove = (event: PointerEvent) => {
      const i = pick(event);
      if (i === hovered) return;
      hovered = i;
      el.style.cursor = i >= 0 ? 'pointer' : '';
      setHover(i >= 0 ? describe(i) : null);
      paint();
    };
    const onDown = (event: PointerEvent) => (down = { x: event.clientX, y: event.clientY });
    const onUp = (event: PointerEvent) => {
      if (!down || Math.hypot(event.clientX - down.x, event.clientY - down.y) > 5) return;
      down = null;
      const i = pick(event);
      if (i >= 0) askLab.proofSelect(i);
    };
    const onLeave = () => {
      hovered = -1;
      el.style.cursor = '';
      setHover(null);
      paint();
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
      for (const l of [...titles, status]) l.removeFromParent();
      geometry.dispose();
      material.dispose();
      base.geometry.dispose();
      (base.material as THREE.Material).dispose();
      onStage?.(null);
      stage.dispose();
    };
    // The wall is built once; the results flow in through the live store.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [distance]);

  return (
    <div className="relative h-full w-full">
      <div
        ref={host}
        tabIndex={0}
        role="img"
        aria-label={`${label}. Live: each cube is one of NIST's 240 test vectors, coloured as the room above runs them. Drag or use the arrow keys to turn it.`}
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