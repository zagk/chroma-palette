import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

interface ChromaSceneProps {
  colors: string[];
  className?: string;
}

interface RingHandle {
  pivot: THREE.Group;
  geometry: THREE.TorusGeometry;
  material: THREE.MeshPhysicalMaterial;
  target: THREE.Color;
  base: [number, number, number];
  wobble: number;
}

interface SceneApi {
  syncPalette: (colors: string[], instant?: boolean) => void;
  rotateBy: (deltaY: number, deltaX: number) => void;
}

const FOV = 38;
const VISIBLE_HEIGHT = 7.05;
const MAX_RINGS = 8;
const MIN_RINGS = 5;

const TILTS: [number, number, number][] = [
  [0.52, 0.0, 0.32],
  [1.12, 0.48, 0.12],
  [0.28, 1.08, 0.5],
  [1.5, 0.88, 0.38],
  [0.72, 0.32, 1.16],
  [1.05, 1.34, 0.72],
  [0.44, 0.2, 1.28],
  [1.3, 1.02, 0.94],
];

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function ChromaScene({ colors, className = '' }: ChromaSceneProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const apiRef = useRef<SceneApi | null>(null);
  const colorsRef = useRef(colors);
  const [failed, setFailed] = useState(false);

  colorsRef.current = colors;
  const paletteKey = colors.join('|');

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setFailed(true);
      return;
    }

    let disposed = false;
    let rafId = 0;
    let visible = true;
    let dragging = false;
    let activePointerId: number | null = null;
    let lastPointerX = 0;
    let lastPointerY = 0;
    let builtRingCount = 0;

    const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reduceMotion = reduceQuery.matches;

    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.04;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const envTarget = pmrem.fromScene(room, 0.04);
    scene.environment = envTarget.texture;
    room.dispose();
    pmrem.dispose();

    const keyLight = new THREE.DirectionalLight(0xfff7ec, 2.2);
    keyLight.position.set(4.5, 6, 8);
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0xd9e6ff, 0.8);
    fillLight.position.set(-6, -3, 5);
    scene.add(fillLight);

    const sculpture = new THREE.Group();
    scene.add(sculpture);

    // Pearlescent core
    const coreGeometry = new THREE.SphereGeometry(0.7, 64, 64);
    const coreMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xfff6e9,
      roughness: 0.1,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
      iridescence: 1,
      iridescenceIOR: 1.38,
      iridescenceThicknessMinimum: 120,
      iridescenceThicknessMaximum: 580,
      envMapIntensity: 1.35,
      specularIntensity: 1,
    });
    const core = new THREE.Mesh(coreGeometry, coreMaterial);
    sculpture.add(core);
    const coreTarget = new THREE.Color('#fff6e9');

    let rings: RingHandle[] = [];

    const disposeRings = () => {
      for (const ring of rings) {
        sculpture.remove(ring.pivot);
        ring.geometry.dispose();
        ring.material.dispose();
      }
      rings = [];
    };

    const buildRings = (count: number) => {
      disposeRings();
      builtRingCount = count;
      const outer = 2.46;
      const inner = count >= 7 ? 1.08 : count === 6 ? 1.2 : 1.32;

      for (let i = 0; i < count; i += 1) {
        const t = count === 1 ? 0 : i / (count - 1);
        const radius = outer - (outer - inner) * t;
        const arc = ((i + 0.65) / count) * Math.PI;
        const tube = 0.086 + 0.078 * Math.sin(arc);

        const geometry = new THREE.TorusGeometry(radius, tube, 28, 224);
        const material = new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          roughness: 0.14,
          metalness: 0.04,
          clearcoat: 1,
          clearcoatRoughness: 0.06,
          specularIntensity: 1,
          envMapIntensity: 1.12,
        });

        const mesh = new THREE.Mesh(geometry, material);
        const pivot = new THREE.Group();
        pivot.rotation.set(...TILTS[i]);
        pivot.add(mesh);
        sculpture.add(pivot);

        rings.push({
          pivot,
          geometry,
          material,
          target: new THREE.Color('#ffffff'),
          base: [...TILTS[i]] as [number, number, number],
          wobble: i * 1.37 + 0.4,
        });
      }
    };

    const syncPalette = (palette: string[], instant = false) => {
      if (palette.length === 0) return;
      const count = clamp(Math.max(MIN_RINGS, palette.length), MIN_RINGS, MAX_RINGS);
      if (count !== builtRingCount) buildRings(count);

      rings.forEach((ring, index) => {
        ring.target.set(palette[index % palette.length]);
        if (instant) ring.material.color.copy(ring.target);
      });

      const accent = new THREE.Color(palette[1 % palette.length]);
      coreTarget.copy(accent).lerp(new THREE.Color('#fff7ed'), 0.72);
      if (instant) coreMaterial.color.copy(coreTarget);
    };

    let targetRotX = 0.24;
    let targetRotY = -0.42;
    let currentRotX = targetRotX;
    let currentRotY = targetRotY;

    apiRef.current = {
      syncPalette,
      rotateBy: (deltaY, deltaX) => {
        targetRotY += deltaY;
        targetRotX = clamp(targetRotX + deltaX, -1.05, 1.05);
      },
    };

    syncPalette(colorsRef.current, true);

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const width = Math.max(1, Math.round(rect.width));
      const height = Math.max(1, Math.round(rect.height));
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height, false);
      const aspect = width / height;
      camera.aspect = aspect;
      const halfFov = (FOV * Math.PI) / 360;
      camera.position.set(0, 0, VISIBLE_HEIGHT / (2 * Math.tan(halfFov) * Math.min(1, aspect)));
      camera.updateProjectionMatrix();
    };

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);
    resize();

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.02 },
    );
    intersectionObserver.observe(container);

    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0 && event.pointerType === 'mouse') return;
      dragging = true;
      activePointerId = event.pointerId;
      lastPointerX = event.clientX;
      lastPointerY = event.clientY;
      canvas.classList.add('is-dragging');
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch {
        // Pointer capture is best-effort.
      }
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!dragging || event.pointerId !== activePointerId) return;
      const dx = event.clientX - lastPointerX;
      const dy = event.clientY - lastPointerY;
      lastPointerX = event.clientX;
      lastPointerY = event.clientY;
      targetRotY += dx * 0.0078;
      targetRotX = clamp(targetRotX + dy * 0.0062, -1.05, 1.05);
    };

    const endDrag = (event: PointerEvent) => {
      if (event.pointerId !== activePointerId) return;
      dragging = false;
      activePointerId = null;
      canvas.classList.remove('is-dragging');
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('lostpointercapture', endDrag);

    const onReducedMotionChange = (event: MediaQueryListEvent) => {
      reduceMotion = event.matches;
    };
    reduceQuery.addEventListener('change', onReducedMotionChange);

    const timer = new THREE.Timer();
    timer.connect(document);

    const frame = (timestamp?: number) => {
      if (disposed) return;
      rafId = window.requestAnimationFrame(frame);

      timer.update(timestamp);
      const dt = Math.min(timer.getDelta(), 0.05);
      const time = timer.getElapsed();

      if (!visible || document.hidden) return;

      if (!dragging && !reduceMotion) {
        targetRotY += dt * 0.19;
      }

      const easing = 1 - Math.exp(-dt * (dragging ? 12 : 5.5));
      currentRotY += (targetRotY - currentRotY) * easing;
      currentRotX += (targetRotX - currentRotX) * easing;
      sculpture.rotation.y = currentRotY;
      sculpture.rotation.x = currentRotX;

      const colorEase = 1 - Math.exp(-dt * 5.2);
      coreMaterial.color.lerp(coreTarget, colorEase);
      core.rotation.y += dt * (reduceMotion ? 0 : 0.12);

      rings.forEach((ring) => {
        ring.material.color.lerp(ring.target, colorEase);
        const [bx, by, bz] = ring.base;
        if (reduceMotion) {
          ring.pivot.rotation.set(bx, by, bz);
        } else {
          ring.pivot.rotation.x = bx + Math.sin(time * 0.36 + ring.wobble) * 0.055;
          ring.pivot.rotation.y = by + Math.cos(time * 0.29 + ring.wobble * 0.8) * 0.055;
          ring.pivot.rotation.z = bz + Math.sin(time * 0.24 + ring.wobble * 1.3) * 0.04;
        }
      });

      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      timer.dispose();
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      reduceQuery.removeEventListener('change', onReducedMotionChange);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', endDrag);
      canvas.removeEventListener('pointercancel', endDrag);
      canvas.removeEventListener('lostpointercapture', endDrag);
      canvas.classList.remove('is-dragging');
      disposeRings();
      coreGeometry.dispose();
      coreMaterial.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (apiRef.current) apiRef.current = null;
    };
  }, []);

  useEffect(() => {
    apiRef.current?.syncPalette(colors, false);
    // paletteKey is the stable representation of `colors`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paletteKey]);

  const handleKeyDown = (event: KeyboardEvent<HTMLCanvasElement>) => {
    const api = apiRef.current;
    if (!api) return;
    const step = 0.18;
    switch (event.key) {
      case 'ArrowLeft':
        api.rotateBy(-step, 0);
        break;
      case 'ArrowRight':
        api.rotateBy(step, 0);
        break;
      case 'ArrowUp':
        api.rotateBy(0, -step);
        break;
      case 'ArrowDown':
        api.rotateBy(0, step);
        break;
      default:
        return;
    }
    event.preventDefault();
  };

  return (
    <div ref={containerRef} className={`chroma-scene ${className}`.trim()}>
      {failed ? (
        <div className="scene-fallback" aria-hidden="true">
          <span className="scene-fallback__ring scene-fallback__ring--1" />
          <span className="scene-fallback__ring scene-fallback__ring--2" />
          <span className="scene-fallback__ring scene-fallback__ring--3" />
          <span className="scene-fallback__core" />
        </div>
      ) : (
        <canvas
          ref={canvasRef}
          className="chroma-canvas"
          tabIndex={0}
          role="img"
          aria-label="현재 팔레트 색으로 만든 3D 색상 조형물. 드래그하거나 화살표 키로 회전할 수 있습니다."
          onKeyDown={handleKeyDown}
        />
      )}
    </div>
  );
}
