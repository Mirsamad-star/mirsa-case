import { createPortal } from 'react-dom';
import { CaseArt } from '../CaseArt';
import { ItemArt } from '../ItemIcon';
import { Component, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame } from '@react-three/fiber';
import { ContactShadows, OrbitControls, Environment, Lightformer, useGLTF } from '@react-three/drei';
import { Maximize2, X } from 'lucide-react';
import clsx from 'clsx';
import type { Item, Quality } from '../../types';
import { RARITY_HEX } from '../../lib/constants';
import { useT } from '../../i18n';
import { CaseModel, type CaseLook } from './CaseModel';

function dprFor(quality: Quality): number | [number, number] {
  if (quality === 'high') return [1, 1.75];
  if (quality === 'medium') return [1, 1.25];
  return 1;
}

const shadows = ['enablePan', 'noop'] as const; // placeholder to keep imports tidy

// If a GLB/GLTF model fails to load, the original procedural model is shown instead.
class ModelBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

// Renders an uploaded GLB/GLTF model, scaled and centred to fit the viewer.
function GltfItem({ url, spin }: { url: string; spin: boolean }) {
  const gltf = useGLTF(url);
  const ref = useRef<THREE.Group>(null!);
  const scene = useMemo(() => gltf.scene.clone(true), [gltf]);
  const { scale, offset } = useMemo(() => {
    const box = new THREE.Box3().setFromObject(scene);
    const size = new THREE.Vector3(); const center = new THREE.Vector3();
    box.getSize(size); box.getCenter(center);
    const s = 2.4 / Math.max(size.x, size.y, size.z, 0.001);
    return { scale: s, offset: center.multiplyScalar(-1) };
  }, [scene]);
  useFrame((_, d) => { if (ref.current && spin) ref.current.rotation.y += d * 0.45; });
  return (
    <group ref={ref}>
      <group scale={scale} position={[offset.x * scale, offset.y * scale, offset.z * scale]}>
        <primitive object={scene} />
      </group>
    </group>
  );
}

// Item preview: prefers real Steam/catalog images, falls back to clean 2D SVG art.
// 3D Canvas is used ONLY when an admin-uploaded GLB/GLTF modelUrl is present.
export function ItemViewer({ item, quality = 'high', height = 260, className, spin = true, modelUrl, fullscreen = true }: {
  item: Pick<Item, 'category' | 'color' | 'rarity' | 'id' | 'imageUrl'>;
  quality?: Quality; height?: number; className?: string; spin?: boolean; modelUrl?: string | null; fullscreen?: boolean;
}) {
  const { t } = useT();
  const [full, setFull] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const glow = RARITY_HEX[item.rarity] || '#ffd700';

  useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setFull(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [full]);

  // No custom 3D model → always show a polished 2D skin stage (image or SVG).
  // This removes the old procedural / AI-looking 3D weapons that users found ugly.
  if (!modelUrl) {
    const stage = (
      <div
        className={clsx('skin-stage', fullscreen && 'cursor-zoom-in', full ? 'fixed inset-0 z-[200] bg-black/95' : className)}
        style={{ height: full ? '100%' : height, '--glow': glow } as React.CSSProperties}
        onClick={() => fullscreen && setFull(!full)}
      >
        {item.imageUrl && !imgFailed ? (
          <img
            src={item.imageUrl}
            alt=""
            draggable={false}
            onError={() => setImgFailed(true)}
          />
        ) : (
          <ItemArt item={item} className="h-[70%] w-[85%] max-w-md" />
        )}
      </div>
    );
    return full ? createPortal(stage, document.body) : stage;
  }

  // Admin-uploaded GLB/GLTF only
  return (
    <div className={clsx('relative', full ? 'fixed inset-0 z-[200] bg-[#05060a]' : className)} style={full ? undefined : { height }}>
      <Canvas
        dpr={dprFor(quality)}
        shadows={quality === 'high'}
        camera={{ position: [0, 0.35, 5.2], fov: 35 }}
        gl={{ antialias: quality !== 'low', alpha: true, powerPreference: 'high-performance' }}
      >
        <ambientLight intensity={0.55} />
        <directionalLight position={[4, 6, 4]} intensity={2.0} color="#fff3d1" castShadow={quality === 'high'} />
        <directionalLight position={[-5, 2, -4]} intensity={0.9} color="#7dd3fc" />
        <pointLight position={[0, -2.5, 2.5]} intensity={6} color={glow} distance={8} />
        <Environment resolution={256}>
          <Lightformer intensity={3} position={[0, 4, 2]} scale={[8, 2, 1]} />
          <Lightformer intensity={1.5} position={[-5, 1, 1]} scale={[2, 5, 1]} color="#9ecbff" />
          <Lightformer intensity={1.5} position={[5, 0, -2]} scale={[2, 5, 1]} color="#ffd9a0" />
        </Environment>
        <Suspense fallback={null}>
          <ModelBoundary fallback={null}>
            <Suspense fallback={null}>
              <GltfItem url={modelUrl} spin={spin} />
            </Suspense>
          </ModelBoundary>
          {quality === 'high' && <ContactShadows position={[0, -1.25, 0]} opacity={0.5} scale={7} blur={2.6} far={3} color="#000000" />}
        </Suspense>
        <OrbitControls enablePan={false} enableZoom autoRotate={spin} autoRotateSpeed={1.4} minDistance={2.4} maxDistance={9} minPolarAngle={0.5} maxPolarAngle={2.5} enableDamping dampingFactor={0.08} />
      </Canvas>
      {fullscreen && (
        <button type="button" onClick={(e) => { e.stopPropagation(); setFull((v) => !v); }}
          className="absolute right-2 top-2 z-10 flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-black/50 text-slate-200 backdrop-blur transition hover:border-gold-400/50 hover:text-gold-300"
          title={t('viewer.fullscreen')} aria-label={t('viewer.fullscreen')}>
          {full ? <X size={15} /> : <Maximize2 size={15} />}
        </button>
      )}
      {!full && <span className="pointer-events-none absolute bottom-1.5 left-1/2 hidden -translate-x-1/2 whitespace-nowrap text-[10px] font-semibold uppercase tracking-wider text-slate-500 sm:block">{t('viewer.hint')}</span>}
    </div>
  );
}

// 3D case preview with optional opening progress (0..1).
export function CaseViewer({ look, open = 0, quality = 'high', className, height = 300, autoRotate = true, camera = [0, 1.2, 6.2], fov = 34 }: {
  look: CaseLook; open?: number; quality?: Quality; className?: string; height?: number; autoRotate?: boolean; camera?: [number, number, number]; fov?: number;
}) {
  return (
    <div className={className} style={{ height }}>
      <Canvas
        dpr={dprFor(quality)}
        shadows={quality === 'high'}
        camera={{ position: camera, fov }}
        gl={{ antialias: quality !== 'low', alpha: true, powerPreference: 'high-performance' }}
      >
        <ambientLight intensity={0.5} />
        <directionalLight position={[4, 7, 5]} intensity={2.1} color="#fff2cc" castShadow={quality === 'high'} />
        <directionalLight position={[-5, 3, -5]} intensity={1.0} color={look.glowColor} />
        <pointLight position={[0, 2, 3.5]} intensity={8} color={look.glowColor} distance={10} />
        <Suspense fallback={null}>
          <CaseModel look={look} open={open} quality={quality} autoRotate={autoRotate} />
          {quality === 'high' && <ContactShadows position={[0, -0.95, 0]} opacity={0.55} scale={9} blur={2.8} far={4} color="#000" />}
        </Suspense>
        <OrbitControls enablePan={false} enableZoom={false} minPolarAngle={0.9} maxPolarAngle={1.9} enableDamping dampingFactor={0.08} />
      </Canvas>
    </div>
  );
}

// Landing hero: real case pictures that change every few seconds.
export function HeroScene({ height = 420, className }: { quality?: Quality; height?: number; className?: string }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setI((n) => (n + 1) % 10), 3500);
    return () => window.clearInterval(id);
  }, []);
  return (
    <div className={clsx('skin-stage', className)} style={{ height, '--glow': '#f7cf4d' } as React.CSSProperties}>
      <CaseArt key={i} uid={`hero-${i + 1}`} base="" glow="" className="h-3/4 w-4/5" />
    </div>
  );
}

// Keep placeholder referenced so tree-shaking does not warn about unused import patterns.
void shadows;
