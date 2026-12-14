import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { type Stage, arrow, createStage, glowTexture, pointArrow } from './stage';

export type Bloch = [number, number, number];

const R = 3;
const CYAN = 0x5ee7f2;
const VIOLET = 0x8b7cff;
/** Bloch (x, y, z) on screen: x toward you, y to the right, z up. */
const toScreen = (b: Bloch) => new THREE.Vector3(b[1], b[2], b[0]).multiplyScalar(R);

/** A turn the sphere makes, for the animation: about `axis` (Bloch coordinates) by `angle`. Null jumps straight there. */
export type Turn = { axis: Bloch; angle: number } | null;

export type BlochHandle = { stage: Stage; turn: (from: Bloch, to: Bloch, how: Turn) => void };

/** A Bloch sphere in 3D: axes, poles, the state arrow, and a trail showing the path of the last gate. */
export default function BlochView({ state, onReady }: { state: Bloch; onReady?: (handle: BlochHandle) => void }) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const stage = createStage(host, { distance: 11, autoRotate: true });
    const { world } = stage;
    stage.controls.autoRotateSpeed = 0.45;

    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(R, 64, 48),
      new THREE.MeshStandardMaterial({ color: VIOLET, emissive: VIOLET, emissiveIntensity: 0.12, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide }),
    );
    world.add(shell);
    const ring = (rx: number, ry: number, color: number, opacity: number) => {
      const mesh = new THREE.Mesh(new THREE.TorusGeometry(R, 0.012, 8, 160), new THREE.MeshBasicMaterial({ color, transparent: true, opacity }));
      mesh.rotation.set(rx, ry, 0);
      world.add(mesh);
    };
    ring(Math.PI / 2, 0, CYAN, 0.55); // equator
    ring(0, 0, VIOLET, 0.3); // the x-z meridian
    ring(0, Math.PI / 2, VIOLET, 0.3); // the y-z meridian

    const axisLine = (to: Bloch) => {
      const g = new THREE.BufferGeometry().setFromPoints([toScreen(to).multiplyScalar(-1.15), toScreen(to).multiplyScalar(1.15)]);
      world.add(new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0x7c84a8, transparent: true, opacity: 0.45 })));
    };
    axisLine([1, 0, 0]);
    axisLine([0, 1, 0]);
    axisLine([0, 0, 1]);
    stage.label('|0\u27e9', toScreen([0, 0, 1.22]), 'text-text');
    stage.label('|1\u27e9', toScreen([0, 0, -1.22]), 'text-text');
    stage.label('|+\u27e9', toScreen([1.24, 0, 0]));
    stage.label('|\u2212\u27e9', toScreen([-1.24, 0, 0]));
    stage.label('|+i\u27e9', toScreen([0, 1.24, 0]));
    stage.label('|\u2212i\u27e9', toScreen([0, -1.24, 0]));

    const hand = arrow(toScreen(state), CYAN, 0.06);
    world.add(hand);
    const tip = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: CYAN, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    tip.scale.setScalar(1.1);
    tip.position.copy(toScreen(state));
    world.add(tip);

    // The path of the latest gate, as a fading trail on the sphere, and the gate's axis while it turns.
    const MAX = 160;
    const trailPositions = new Float32Array(MAX * 3);
    const trailGeometry = new THREE.BufferGeometry();
    trailGeometry.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
    trailGeometry.setDrawRange(0, 0);
    const trail = new THREE.Line(trailGeometry, new THREE.LineBasicMaterial({ color: 0xf5c26b, transparent: true, opacity: 0.9 }));
    world.add(trail);
    const axisGeometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const axisMarker = new THREE.Line(axisGeometry, new THREE.LineDashedMaterial({ color: 0xf5c26b, dashSize: 0.18, gapSize: 0.12, transparent: true, opacity: 0.8 }));
    axisMarker.visible = false;
    world.add(axisMarker);

    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let anim: { start: number; from: THREE.Vector3; to: THREE.Vector3; axis: THREE.Vector3 | null; angle: number } | null = null;
    let now = 0;
    let count = 0;
    const DURATION = 1.1;
    const place = (v: THREE.Vector3) => {
      pointArrow(hand, v);
      tip.position.copy(v);
    };

    stage.onFrame((seconds) => {
      now = seconds;
      tip.scale.setScalar(1 + 0.12 * Math.sin(seconds * 3));
      if (!anim) return;
      const k = still ? 1 : Math.min(1, (seconds - anim.start) / DURATION);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      const v = anim.axis
        ? anim.from.clone().applyQuaternion(new THREE.Quaternion().setFromAxisAngle(anim.axis, anim.angle * e))
        : anim.from.clone().lerp(anim.to, e).setLength(Math.max(1e-6, anim.from.length() + (anim.to.length() - anim.from.length()) * e));
      if (k >= 1) v.copy(anim.to);
      place(v);
      if (count < MAX) {
        trailPositions.set(v.toArray(), count * 3);
        count++;
        trailGeometry.setDrawRange(0, count);
        trailGeometry.attributes.position!.needsUpdate = true;
      }
      if (k >= 1) {
        anim = null;
        axisMarker.visible = false;
      }
    });

    const handle: BlochHandle = {
      stage,
      turn(from, to, how) {
        const a = toScreen(from);
        const b = toScreen(to);
        count = 0;
        trailGeometry.setDrawRange(0, 0);
        let axis: THREE.Vector3 | null = null;
        if (how) {
          axis = toScreen(how.axis).normalize();
          axisGeometry.setFromPoints([axis.clone().multiplyScalar(-R * 1.3), axis.clone().multiplyScalar(R * 1.3)]);
          axisMarker.computeLineDistances();
          axisMarker.visible = true;
        }
        // Screen coordinates are a reflection of Bloch ones (x, y, z -> y, z, x is a rotation, so angles keep their sign).
        anim = { start: now, from: a, to: b, axis, angle: how ? how.angle : 0 };
      },
    };
    onReady?.(handle);
    return () => stage.dispose();
    // The sphere is built once; the page moves the arrow through the handle.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={hostRef}
      tabIndex={0}
      role="img"
      aria-label={`A Bloch sphere with the qubit's state as an arrow: x ${state[0].toFixed(2)}, y ${state[1].toFixed(2)}, z ${state[2].toFixed(2)}. Up is 0, down is 1. Drag or use the arrow keys to turn it.`}
      className="relative h-full w-full cursor-grab outline-none active:cursor-grabbing focus-visible:ring-1 focus-visible:ring-quantum-2/60"
    />
  );
}