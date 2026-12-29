import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, type ThreeElements } from '@react-three/fiber';
import { Float, RoundedBox } from '@react-three/drei';
import type { Category, Item, Quality } from '../../types';
import { RARITY_HEX } from '../../lib/constants';

type MatKey = 'body' | 'metal' | 'dark' | 'gold' | 'accent';
type PartDef = {
  geo: 'box' | 'cyl' | 'rbox';
  args: number[];
  pos: [number, number, number];
  rot?: [number, number, number];
  mat: MatKey;
  radius?: number;
};

// Procedural model definitions. Coordinates: X = length, Y = height, Z = thickness.
const MODELS: Record<Category, { parts: PartDef[]; scale: number }> = {
  rifle: {
    scale: 0.92,
    parts: [
      { geo: 'box', args: [1.5, 0.34, 0.22], pos: [0.1, 0.05, 0], mat: 'body' },
      { geo: 'box', args: [0.95, 0.3, 0.18], pos: [-1.05, -0.04, 0], rot: [0, 0, 0.08], mat: 'dark' },
      { geo: 'box', args: [0.14, 0.44, 0.2], pos: [-1.56, -0.1, 0], mat: 'dark' },
      { geo: 'cyl', args: [0.045, 0.045, 1.1, 16], pos: [1.38, 0.07, 0], rot: [0, 0, Math.PI / 2], mat: 'metal' },
      { geo: 'cyl', args: [0.075, 0.075, 0.2, 16], pos: [1.98, 0.07, 0], rot: [0, 0, Math.PI / 2], mat: 'metal' },
      { geo: 'box', args: [0.72, 0.3, 0.26], pos: [0.94, 0.03, 0], mat: 'body' },
      { geo: 'cyl', args: [0.045, 0.045, 0.6, 12], pos: [1.0, 0.22, 0], rot: [0, 0, Math.PI / 2], mat: 'metal' },
      { geo: 'box', args: [0.32, 0.72, 0.2], pos: [0.24, -0.42, 0], rot: [0, 0, 0.24], mat: 'metal' },
      { geo: 'box', args: [0.2, 0.52, 0.2], pos: [-0.34, -0.4, 0], rot: [0, 0, 0.26], mat: 'dark' },
      { geo: 'box', args: [0.06, 0.16, 0.1], pos: [0.74, 0.3, 0], mat: 'dark' },
      { geo: 'box', args: [0.07, 0.13, 0.14], pos: [-0.42, 0.28, 0], mat: 'dark' },
      { geo: 'box', args: [0.55, 0.06, 0.235], pos: [0.1, 0.12, 0], mat: 'accent' },
    ],
  },
  pistol: {
    scale: 1.25,
    parts: [
      { geo: 'box', args: [1.15, 0.26, 0.22], pos: [0.16, 0.16, 0], mat: 'body' },
      { geo: 'cyl', args: [0.058, 0.058, 0.26, 16], pos: [0.84, 0.18, 0], rot: [0, 0, Math.PI / 2], mat: 'metal' },
      { geo: 'box', args: [0.88, 0.16, 0.2], pos: [0.04, -0.02, 0], mat: 'dark' },
      { geo: 'box', args: [0.36, 0.74, 0.24], pos: [-0.32, -0.44, 0], rot: [0, 0, 0.22], mat: 'body' },
      { geo: 'box', args: [0.3, 0.06, 0.08], pos: [0.12, -0.15, 0], rot: [0, 0, -0.2], mat: 'dark' },
      { geo: 'box', args: [0.5, 0.05, 0.232], pos: [0.16, 0.075, 0], mat: 'accent' },
      { geo: 'box', args: [0.04, 0.12, 0.235], pos: [0.6, 0.16, 0], mat: 'metal' },
      { geo: 'box', args: [0.04, 0.12, 0.235], pos: [0.52, 0.16, 0], mat: 'metal' },
    ],
  },
  sniper: {
    scale: 0.82,
    parts: [
      { geo: 'cyl', args: [0.038, 0.038, 1.9, 16], pos: [1.5, 0.07, 0], rot: [0, 0, Math.PI / 2], mat: 'metal' },
      { geo: 'cyl', args: [0.07, 0.07, 0.26, 16], pos: [2.5, 0.07, 0], rot: [0, 0, Math.PI / 2], mat: 'dark' },
      { geo: 'box', args: [1.3, 0.3, 0.2], pos: [0.05, 0.05, 0], mat: 'body' },
      { geo: 'box', args: [1.25, 0.36, 0.18], pos: [-1.0, -0.08, 0], rot: [0, 0, 0.06], mat: 'dark' },
      { geo: 'box', args: [0.6, 0.1, 0.2], pos: [-0.8, 0.16, 0], mat: 'dark' },
      { geo: 'cyl', args: [0.12, 0.12, 0.9, 20], pos: [-0.02, 0.44, 0], rot: [0, 0, Math.PI / 2], mat: 'dark' },
      { geo: 'cyl', args: [0.13, 0.09, 0.14, 20], pos: [0.48, 0.44, 0], rot: [0, 0, -Math.PI / 2], mat: 'metal' },
      { geo: 'cyl', args: [0.105, 0.105, 0.03, 20], pos: [0.56, 0.44, 0], rot: [0, 0, Math.PI / 2], mat: 'accent' },
      { geo: 'box', args: [0.1, 0.2, 0.12], pos: [0.2, 0.3, 0], mat: 'metal' },
      { geo: 'box', args: [0.1, 0.2, 0.12], pos: [-0.25, 0.3, 0], mat: 'metal' },
      { geo: 'box', args: [0.32, 0.4, 0.18], pos: [0.22, -0.28, 0], mat: 'metal' },
      { geo: 'box', args: [0.2, 0.46, 0.18], pos: [-0.46, -0.36, 0], rot: [0, 0, 0.26], mat: 'dark' },
      { geo: 'box', args: [0.5, 0.06, 0.205], pos: [0.1, 0.12, 0], mat: 'accent' },
    ],
  },
  smg: {
    scale: 1.02,
    parts: [
      { geo: 'box', args: [1.2, 0.44, 0.26], pos: [0.1, 0.05, 0], mat: 'body' },
      { geo: 'cyl', args: [0.05, 0.05, 0.55, 16], pos: [1.02, 0.07, 0], rot: [0, 0, Math.PI / 2], mat: 'metal' },
      { geo: 'cyl', args: [0.1, 0.1, 0.36, 16], pos: [0.86, 0.07, 0], rot: [0, 0, Math.PI / 2], mat: 'metal' },
      { geo: 'box', args: [0.2, 0.86, 0.2], pos: [0.25, -0.56, 0], rot: [0, 0, 0.08], mat: 'metal' },
      { geo: 'box', args: [0.2, 0.5, 0.22], pos: [-0.35, -0.36, 0], rot: [0, 0, 0.2], mat: 'dark' },
      { geo: 'box', args: [0.85, 0.08, 0.1], pos: [-0.88, 0.12, 0], mat: 'metal' },
      { geo: 'box', args: [0.12, 0.52, 0.2], pos: [-1.36, 0.02, 0], mat: 'dark' },
      { geo: 'box', args: [0.42, 0.09, 0.12], pos: [0.14, 0.32, 0], mat: 'dark' },
      { geo: 'box', args: [0.45, 0.06, 0.27], pos: [0.15, 0.13, 0], mat: 'accent' },
    ],
  },
  shotgun: {
    scale: 0.86,
    parts: [
      { geo: 'cyl', args: [0.058, 0.058, 1.8, 16], pos: [1.1, 0.12, 0.065], rot: [0, 0, Math.PI / 2], mat: 'metal' },
      { geo: 'cyl', args: [0.058, 0.058, 1.8, 16], pos: [1.1, 0.12, -0.065], rot: [0, 0, Math.PI / 2], mat: 'metal' },
      { geo: 'cyl', args: [0.05, 0.05, 1.3, 16], pos: [0.85, -0.05, 0], rot: [0, 0, Math.PI / 2], mat: 'dark' },
      { geo: 'box', args: [0.5, 0.2, 0.28], pos: [0.85, -0.06, 0], mat: 'body' },
      { geo: 'box', args: [0.85, 0.3, 0.24], pos: [-0.12, 0.04, 0], mat: 'body' },
      { geo: 'box', args: [1.1, 0.34, 0.2], pos: [-1.05, -0.08, 0], rot: [0, 0, 0.1], mat: 'dark' },
      { geo: 'box', args: [0.12, 0.46, 0.22], pos: [-1.62, -0.16, 0], mat: 'dark' },
      { geo: 'box', args: [0.42, 0.06, 0.245], pos: [-0.12, 0.12, 0], mat: 'accent' },
    ],
  },
  knife: { scale: 0.98, parts: [] },
  glove: { scale: 1.05, parts: [] },
  sticker: { scale: 1.0, parts: [] },
  collectible: { scale: 1.1, parts: [] },
  other: { scale: 1.0, parts: [] },
};

function useMaterials(color: string, rarity: string): Record<MatKey, THREE.MeshStandardMaterial> {
  const accent = RARITY_HEX[rarity as keyof typeof RARITY_HEX] || '#ffd700';
  return useMemo(() => ({
    body: new THREE.MeshPhysicalMaterial({ color, metalness: 0.7, roughness: 0.34, clearcoat: 0.8, clearcoatRoughness: 0.18 }),
    metal: new THREE.MeshStandardMaterial({ color: '#aeb6c1', metalness: 1, roughness: 0.28 }),
    dark: new THREE.MeshStandardMaterial({ color: '#15181e', metalness: 0.85, roughness: 0.48 }),
    gold: new THREE.MeshStandardMaterial({ color: '#e8b21c', metalness: 1, roughness: 0.2 }),
    accent: new THREE.MeshStandardMaterial({ color: accent, metalness: 0.6, roughness: 0.25, emissive: accent, emissiveIntensity: 0.55 }),
  }), [color, accent]);
}

function Part({ def, material }: { def: PartDef; material: THREE.Material }) {
  const common: ThreeElements['mesh'] = { position: def.pos, rotation: def.rot, material, castShadow: true, receiveShadow: true };
  if (def.geo === 'cyl') {
    return (
      <mesh {...common}>
        <cylinderGeometry args={def.args as [number, number, number, number]} />
      </mesh>
    );
  }
  return (
    <mesh {...common}>
      <boxGeometry args={def.args as [number, number, number]} />
    </mesh>
  );
}

function KnifeGeometry({ mats, blade }: { mats: Record<MatKey, THREE.MeshStandardMaterial>; blade: THREE.ExtrudeGeometry }) {
  return (
    <group>
      <mesh geometry={blade} material={mats.metal} castShadow position={[0.05, 0.02, -0.025]} rotation={[0, 0, 0.04]} />
      <mesh position={[-0.52, 0.0, 0]} rotation={[Math.PI / 2, 0, 0.04]} material={mats.dark} castShadow>
        <cylinderGeometry args={[0.14, 0.12, 0.95, 20]} />
      </mesh>
      <mesh position={[-0.08, 0.02, 0]} material={mats.accent} castShadow>
        <boxGeometry args={[0.09, 0.56, 0.26]} />
      </mesh>
      <mesh position={[-0.62, 0.0, 0.15]} rotation={[Math.PI / 2, 0, 0]} material={mats.accent}>
        <torusGeometry args={[0.09, 0.025, 10, 20]} />
      </mesh>
      <mesh position={[0.55, 0.08, 0.035]} rotation={[0, 0, 0.04]} material={mats.accent}>
        <boxGeometry args={[0.9, 0.018, 0.02]} />
      </mesh>
    </group>
  );
}

function GloveModel({ mats }: { mats: Record<MatKey, THREE.MeshStandardMaterial> }) {
  return (
    <group>
      <RoundedBox args={[0.98, 0.96, 0.36]} radius={0.16} smoothness={4} material={mats.body} castShadow position={[0, 0, 0]} />
      {[-0.34, -0.115, 0.115, 0.34].map((x, i) => (
        <RoundedBox key={x} args={[0.2, [0.58, 0.68, 0.64, 0.5][i], 0.3]} radius={0.09} smoothness={3} material={mats.body} castShadow
          position={[x, 0.5 + [0, 0.04, 0, -0.04][i], 0]} rotation={[0, 0, (i - 1.5) * -0.05]} />
      ))}
      <RoundedBox args={[0.24, 0.54, 0.3]} radius={0.11} smoothness={3} material={mats.body} castShadow position={[0.64, 0.04, 0]} rotation={[0, 0, -0.95]} />
      <RoundedBox args={[0.98, 0.34, 0.4]} radius={0.1} smoothness={3} material={mats.dark} castShadow position={[0, -0.66, 0]} />
      <RoundedBox args={[0.5, 0.5, 0.08]} radius={0.06} smoothness={3} material={mats.accent} position={[0, -0.04, 0.19]} />
      <RoundedBox args={[0.62, 0.08, 0.05]} radius={0.02} smoothness={2} material={mats.accent} position={[0, 0.28, 0.19]} />
    </group>
  );
}

function StickerModel({ mats }: { mats: Record<MatKey, THREE.MeshStandardMaterial> }) {
  return (
    <group>
      <mesh material={mats.body} rotation={[0, 0, 0]} castShadow>
        <cylinderGeometry args={[0.85, 0.85, 0.14, 6]} />
      </mesh>
      <mesh material={mats.gold} position={[0, 0.085, 0]} rotation={[0, Math.PI / 6, 0]}>
        <torusGeometry args={[0.62, 0.05, 12, 6]} />
      </mesh>
      <mesh material={mats.accent} position={[0, 0.12, 0]} rotation={[0, 0, 0]}>
        <cylinderGeometry args={[0.36, 0.36, 0.06, 5]} />
      </mesh>
      <mesh material={mats.metal} position={[0, 0.17, 0]}>
        <octahedronGeometry args={[0.16, 0]} />
      </mesh>
    </group>
  );
}

function CollectibleModel({ mats }: { mats: Record<MatKey, THREE.MeshStandardMaterial> }) {
  return (
    <group>
      <mesh material={mats.gold} position={[0, 0.42, 0]} castShadow>
        <cylinderGeometry args={[0.56, 0.32, 0.62, 28, 1, true]} />
      </mesh>
      <mesh material={mats.gold} position={[0, 0.1, 0]}>
        <cylinderGeometry args={[0.32, 0.32, 0.04, 28]} />
      </mesh>
      <mesh material={mats.body} position={[0, 0.42, 0]}>
        <cylinderGeometry args={[0.52, 0.52, 0.05, 28]} />
      </mesh>
      <mesh material={mats.body} position={[0, -0.08, 0]} castShadow>
        <cylinderGeometry args={[0.09, 0.13, 0.36, 16]} />
      </mesh>
      <mesh material={mats.dark} position={[0, -0.32, 0]} castShadow>
        <cylinderGeometry args={[0.42, 0.5, 0.2, 24]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} material={mats.gold} position={[s * 0.62, 0.48, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.28, 0.06, 12, 24, Math.PI]} />
        </mesh>
      ))}
      <mesh material={mats.accent} position={[0, 0.46, 0.5]}>
        <octahedronGeometry args={[0.14, 0]} />
      </mesh>
    </group>
  );
}

function OtherModel({ mats }: { mats: Record<MatKey, THREE.MeshStandardMaterial> }) {
  return (
    <group rotation={[0, 0, -0.18]}>
      <RoundedBox args={[1.5, 0.95, 0.16]} radius={0.1} smoothness={3} material={mats.body} castShadow />
      <mesh material={mats.metal} position={[-0.56, 0.12, 0.06]}>
        <cylinderGeometry args={[0.11, 0.11, 0.2, 20]} />
      </mesh>
      <mesh material={mats.dark} position={[-0.56, 0.12, 0.09]}>
        <cylinderGeometry args={[0.06, 0.06, 0.2, 20]} />
      </mesh>
      <mesh material={mats.accent} position={[0.12, 0.16, 0.085]}>
        <boxGeometry args={[0.56, 0.09, 0.03]} />
      </mesh>
      <mesh material={mats.metal} position={[0.05, -0.06, 0.085]}>
        <boxGeometry args={[0.42, 0.06, 0.03]} />
      </mesh>
      <mesh material={mats.accent} position={[-0.95, 0.62, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.26, 0.055, 12, 24]} />
      </mesh>
    </group>
  );
}

export function ItemModel({ item, quality = 'high', spin = true, scale }: {
  item: Pick<Item, 'category' | 'color' | 'rarity'>;
  quality?: Quality;
  spin?: boolean;
  scale?: number;
}) {
  const group = useRef<THREE.Group>(null!);
  const mats = useMaterials(item.color, item.rarity);
  const def = MODELS[item.category] || MODELS.other;
  const knifeBlade = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(-0.02, -0.17);
    shape.lineTo(1.35, 0.02);
    shape.quadraticCurveTo(1.7, 0.14, 1.86, 0.42);
    shape.lineTo(0.16, 0.32);
    shape.lineTo(-0.02, 0.16);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.018, bevelSegments: 2 });
    geo.translate(-0.45, -0.12, 0);
    return geo;
  }, []);

  useFrame((_, delta) => {
    if (spin && group.current) group.current.rotation.y += Math.min(delta, 0.05) * 0.55;
  });

  const content = (
    <>
      {def.parts.map((p, i) => <Part key={i} def={p} material={mats[p.mat]} />)}
      {item.category === 'knife' && <KnifeGeometry mats={mats} blade={knifeBlade} />}
      {item.category === 'glove' && <GloveModel mats={mats} />}
      {item.category === 'sticker' && <StickerModel mats={mats} />}
      {item.category === 'collectible' && <CollectibleModel mats={mats} />}
      {item.category === 'other' && <OtherModel mats={mats} />}
    </>
  );

  return (
    <group rotation={[0.08, -0.35, 0]} scale={scale ?? def.scale}>
      {quality !== 'low' ? (
        <Float speed={1.6} rotationIntensity={0.25} floatIntensity={0.35}>
          <group ref={group}>{content}</group>
        </Float>
      ) : (
        <group ref={group}>{content}</group>
      )}
    </group>
  );
}
