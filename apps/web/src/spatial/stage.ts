import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DObject, CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';

/**
 * One 3D stage for the spatial lab: a WebGL renderer, a camera you can orbit with mouse, touch or keys, crisp HTML
 * labels, a glow-friendly dark scene, and an optional immersive VR session. Everything is torn down by dispose().
 */
export type Stage = {
  scene: THREE.Scene;
  /** Everything the page adds goes in here, so VR can move and scale it as one object. */
  world: THREE.Group;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  label: (text: string, position: THREE.Vector3, className?: string) => CSS2DObject;
  onFrame: (fn: (seconds: number, dt: number) => void) => void;
  vrSupported: () => Promise<boolean>;
  enterVR: () => Promise<void>;
  dispose: () => void;
};

export function createStage(host: HTMLElement, options: { distance: number; autoRotate?: boolean }): Stage {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.xr.enabled = true;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.touchAction = 'none';
  host.appendChild(renderer.domElement);

  const labels = new CSS2DRenderer();
  labels.domElement.style.position = 'absolute';
  labels.domElement.style.inset = '0';
  labels.domElement.style.pointerEvents = 'none';
  host.appendChild(labels.domElement);

  const scene = new THREE.Scene();
  const world = new THREE.Group();
  scene.add(world);
  scene.add(new THREE.AmbientLight(0x8b7cff, 0.55));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(3, 5, 4);
  scene.add(key);
  const rim = new THREE.PointLight(0x5ee7f2, 18, 30);
  rim.position.set(-4, -2, -3);
  scene.add(rim);

  const camera = new THREE.PerspectiveCamera(42, 1, 0.01, 200);
  camera.position.set(options.distance * 0.75, options.distance * 0.45, options.distance * 0.85);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.autoRotate = !still && (options.autoRotate ?? true);
  controls.autoRotateSpeed = 0.7;
  controls.minDistance = options.distance * 0.35;
  controls.maxDistance = options.distance * 2.4;
  controls.listenToKeyEvents(host);
  // Any touch stops the slow spin, so the object stays where the visitor turned it.
  const stopSpin = () => (controls.autoRotate = false);
  renderer.domElement.addEventListener('pointerdown', stopSpin);

  const resize = () => {
    const w = Math.max(1, host.clientWidth);
    const h = Math.max(1, host.clientHeight);
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = `${w}px`;
    renderer.domElement.style.height = `${h}px`;
    labels.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  let visible = true;
  const io = new IntersectionObserver((entries) => {
    visible = entries.some((e) => e.isIntersecting);
  });
  io.observe(host);

  const callbacks: ((seconds: number, dt: number) => void)[] = [];
  const start = performance.now();
  let last = start;
  renderer.setAnimationLoop((now: number) => {
    const presenting = renderer.xr.isPresenting;
    if (!presenting && (!visible || document.hidden)) {
      last = now;
      return;
    }
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    const t = (now - start) / 1000;
    for (const fn of callbacks) fn(t, dt);
    if (!presenting) controls.update();
    renderer.render(scene, camera);
    if (!presenting) labels.render(scene, camera);
  });

  // In VR the object floats at chest height a little in front of you, at about half a metre across.
  const fitForVR = (on: boolean) => {
    if (on) {
      world.position.set(0, 1.25, -1.1);
      world.scale.setScalar(0.45 / options.distance);
    } else {
      world.position.set(0, 0, 0);
      world.scale.setScalar(1);
    }
  };
  renderer.xr.addEventListener('sessionstart', () => fitForVR(true));
  renderer.xr.addEventListener('sessionend', () => fitForVR(false));

  return {
    scene,
    world,
    camera,
    controls,
    label(text, position, className = '') {
      const el = document.createElement('div');
      el.className = `pointer-events-none select-none font-mono text-[11px] text-text-2 ${className}`;
      el.textContent = text;
      const obj = new CSS2DObject(el);
      obj.position.copy(position);
      world.add(obj);
      return obj;
    },
    onFrame(fn) {
      callbacks.push(fn);
    },
    async vrSupported() {
      const xr = (navigator as Navigator & { xr?: { isSessionSupported(mode: string): Promise<boolean> } }).xr;
      try {
        return xr ? await xr.isSessionSupported('immersive-vr') : false;
      } catch {
        return false;
      }
    },
    async enterVR() {
      const xr = (navigator as Navigator & { xr?: { requestSession(mode: string, init?: object): Promise<XRSession> } }).xr;
      if (!xr) return;
      const session = await xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] });
      await renderer.xr.setSession(session);
    },
    dispose() {
      renderer.setAnimationLoop(null);
      ro.disconnect();
      io.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', stopSpin);
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose?.();
        const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(material)) material.forEach((m) => m.dispose());
        else material?.dispose?.();
      });
      renderer.dispose();
      renderer.domElement.remove();
      labels.domElement.remove();
    },
  };
}

/** An arrow from the origin to `to`: a cylinder shaft and a cone head, in one colour, with a soft glow. */
export function arrow(to: THREE.Vector3, color: number, radius: number): THREE.Group {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.55, roughness: 0.35, metalness: 0.1 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 1, 16), material);
  const head = new THREE.Mesh(new THREE.ConeGeometry(radius * 2.6, 1, 20), material);
  group.add(shaft, head);
  group.userData.shaft = shaft;
  group.userData.head = head;
  group.userData.radius = radius;
  pointArrow(group, to);
  return group;
}

/** Re-aim and re-size an arrow made by arrow(). */
export function pointArrow(group: THREE.Group, to: THREE.Vector3) {
  const length = to.length();
  const shaft = group.userData.shaft as THREE.Mesh;
  const head = group.userData.head as THREE.Mesh;
  const r = group.userData.radius as number;
  const headLength = Math.min(length * 0.35, r * 7);
  const shaftLength = Math.max(1e-4, length - headLength);
  group.visible = length > 1e-6;
  shaft.scale.set(1, shaftLength, 1);
  shaft.position.set(0, shaftLength / 2, 0);
  head.scale.set(1, headLength, 1);
  head.position.set(0, shaftLength + headLength / 2, 0);
  if (length > 1e-6) group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().normalize());
}

/** A radial-gradient sprite texture, for glows around points. */
export function glowTexture(): THREE.Texture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}