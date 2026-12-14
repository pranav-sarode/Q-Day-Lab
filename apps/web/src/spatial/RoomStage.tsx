import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { type Stage, createStage } from './stage';

/**
 * A room's 3D object on the spatial lab's stage: one model from /models (made by tools/make_room_models.py), centred
 * and framed to fit, with its labels from <model>.labels.json. Changing `model` swaps it in place, so the camera
 * keeps its angle. If WebGL cannot start, `onFail` is called and the page shows a picture instead.
 */
export default function RoomStage({
  model,
  distance,
  label,
  onStage,
  onFail,
}: {
  model: string;
  distance: number;
  label: string;
  onStage?: (stage: Stage | null) => void;
  onFail?: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<Stage | null>(null);
  /** The radius the camera was last framed for; 0 until the first model loads. */
  const framed = useRef(0);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let made: Stage;
    try {
      made = createStage(el, { distance, autoRotate: true });
    } catch {
      onFail?.();
      return;
    }
    framed.current = 0;
    setStage(made);
    onStage?.(made);
    return () => {
      onStage?.(null);
      setStage(null);
      made.dispose();
    };
    // The stage is made once per object; a new model swaps inside it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [distance]);

  useEffect(() => {
    if (!stage) return;
    let live = true;
    const holder = new THREE.Group();
    stage.world.add(holder);
    const labels: THREE.Object3D[] = [];
    new GLTFLoader().load(
      `/models/${model}.glb`,
      (gltf) => {
        if (!live) return;
        const scene = gltf.scene;
        const box = new THREE.Box3().setFromObject(scene);
        const centre = box.getCenter(new THREE.Vector3());
        const radius = box.getBoundingSphere(new THREE.Sphere()).radius;
        scene.position.sub(centre);
        holder.add(scene);
        // Frame the object the first time. A later version that is clearly bigger backs the camera off just enough to fit;
        // otherwise swaps keep the viewer's own zoom and angle.
        if (radius > framed.current * 1.15) {
          const first = framed.current === 0;
          framed.current = radius;
          stage.camera.position.setLength(first ? radius * 2.7 : Math.max(stage.camera.position.length(), radius * 2.7));
          stage.controls.minDistance = radius * 1.1;
          stage.controls.maxDistance = radius * 6;
          stage.controls.update();
        }
        void fetch(`/models/${model}.labels.json`)
          .then((response) => (response.ok ? response.json() : []))
          .then((list: { text: string; at: [number, number, number] }[]) => {
            if (!live) return;
            for (const { text, at } of list) {
              labels.push(stage.label(text, new THREE.Vector3(at[0] - centre.x, at[1] - centre.y, at[2] - centre.z)));
            }
          })
          .catch(() => {});
      },
      undefined,
      () => onFail?.(),
    );
    return () => {
      live = false;
      for (const l of labels) l.removeFromParent();
      holder.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose?.();
        const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(material)) material.forEach((m) => m.dispose());
        else material?.dispose?.();
      });
      holder.removeFromParent();
    };
  }, [stage, model, onFail]);

  return (
    <div
      ref={host}
      tabIndex={0}
      role="img"
      aria-label={`${label} Drag or use the arrow keys to turn it.`}
      className="relative h-full w-full cursor-grab outline-none focus-visible:ring-2 focus-visible:ring-quantum-2/60 active:cursor-grabbing"
    />
  );
}