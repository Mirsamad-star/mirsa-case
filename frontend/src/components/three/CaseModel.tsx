import { useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { RoundedBox, Sparkles } from '@react-three/drei';
import type { Quality } from '../../types';

export interface CaseLook {
  baseColor: string;
  glowColor: string;
}

// Original procedural 3D case: metallic body, gold trim, glowing emblem and an animated lid.
export function CaseModel({ look, open = 0, quality = 'high', autoRotate = true }: {
  look: CaseLook; open?: number; quality?: Quality; autoRotate?: boolean;
}) {
  const root = useRef<THREE.Group>(null!);
  const lid = useRef<THREE.Group>(null!);
  const beam = useRef<THREE.Mesh>(null!);
  const light = useRef<THREE.PointLight>(null!);

  useFrame((_, dt) => {
    const d = Math.min(dt, 0.05);
    if (root.current && autoRotate) root.current.rotation.y += d * 0.45;
    if (lid.current) {
      const target = -open * 2.0;
      lid.current.rotation.x += (target - lid.current.rotation.x) * Math.min(1, d * 7);
    }
    if (beam.current) {
      const mat = beam.current.material as THREE.MeshBasicMaterial;
      mat.opacity = open * 0.22;
      beam.current.visible = open > 0.02;
    }
    if (light.current) light.current.intensity = open * 14;
  });

  const gold = '#e8b21c';
  const baseDark = new THREE.Color(look.baseColor).multiplyScalar(0.55).getStyle();

  return (
    <group ref={root} position={[0, -0.15, 0]}>
      {/* Body */}
      <RoundedBox args={[3.1, 1.3, 1.9]} radius={0.16} smoothness={4} castShadow={quality === 'high'} receiveShadow={quality === 'high'}>
        <meshStandardMaterial color={look.baseColor} metalness={0.82} roughness={0.32} envMapIntensity={0.9} />
      </RoundedBox>
      <RoundedBox args={[3.02, 0.5, 1.82]} radius={0.1} smoothness={3} position={[0, -0.36, 0]}>
        <meshStandardMaterial color={baseDark} metalness={0.7} roughness={0.45} />
      </RoundedBox>

      {/* Gold trims */}
      {[-1.5, 1.5].map((x) => [-0.9, 0.9].map((z) => (
        <RoundedBox key={`${x}-${z}`} args={[0.14, 1.32, 0.16]} radius={0.05} smoothness={2} position={[x, 0, z + Math.sign(z) * 0.02]}>
          <meshStandardMaterial color={gold} metalness={1} roughness={0.2} />
        </RoundedBox>
      )))}
      <RoundedBox args={[3.16, 0.09, 1.96]} radius={0.04} smoothness={2} position={[0, 0.52, 0]}>
        <meshStandardMaterial color={gold} metalness={1} roughness={0.22} />
      </RoundedBox>
      <RoundedBox args={[3.16, 0.09, 1.96]} radius={0.04} smoothness={2} position={[0, -0.52, 0]}>
        <meshStandardMaterial color={gold} metalness={1} roughness={0.22} />
      </RoundedBox>

      {/* Front lock + emblem */}
      <RoundedBox args={[0.95, 0.66, 0.12]} radius={0.08} smoothness={3} position={[0, 0.06, 0.96]}>
        <meshStandardMaterial color={gold} metalness={1} roughness={0.18} />
      </RoundedBox>
      <mesh position={[0, 0.08, 1.05]} rotation={[0, 0, Math.PI / 4]}>
        <boxGeometry args={[0.3, 0.3, 0.08]} />
        <meshStandardMaterial color={look.glowColor} emissive={look.glowColor} emissiveIntensity={1.6} metalness={0.4} roughness={0.2} />
      </mesh>
      <mesh position={[0, -0.14, 1.04]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.06, 0.06, 0.1, 16]} />
        <meshStandardMaterial color="#1b1f27" metalness={0.9} roughness={0.3} />
      </mesh>

      {/* Side grip bars */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 1.58, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.32, 0.055, 10, 20, Math.PI]} />
          <meshStandardMaterial color={gold} metalness={1} roughness={0.25} />
        </mesh>
      ))}

      {/* Feet */}
      {[-1.15, 1.15].map((x) => [-0.62, 0.62].map((z) => (
        <mesh key={`${x}-${z}`} position={[x, -0.68, z]}>
          <cylinderGeometry args={[0.14, 0.16, 0.1, 16]} />
          <meshStandardMaterial color="#0d0f14" metalness={0.6} roughness={0.5} />
        </mesh>
      )))}

      {/* Lid (pivot at back top edge) */}
      <group ref={lid} position={[0, 0.65, -0.95]}>
        <RoundedBox args={[3.16, 0.42, 1.98]} radius={0.15} smoothness={4} position={[0, 0.21, 0.98]} castShadow={quality === 'high'}>
          <meshStandardMaterial color={look.baseColor} metalness={0.85} roughness={0.3} />
        </RoundedBox>
        <RoundedBox args={[2.9, 0.08, 1.4]} radius={0.04} smoothness={2} position={[0, 0.43, 0.98]}>
          <meshStandardMaterial color={baseDark} metalness={0.8} roughness={0.35} />
        </RoundedBox>
        <mesh position={[0, 0.21, 1.98]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.12, 0.035, 10, 24]} />
          <meshStandardMaterial color={look.glowColor} emissive={look.glowColor} emissiveIntensity={1.2} metalness={0.5} roughness={0.2} />
        </mesh>
        <mesh position={[0, 0.48, 1.1]} rotation={[0, 0, 0]}>
          <torusGeometry args={[0.36, 0.065, 12, 28, Math.PI]} />
          <meshStandardMaterial color={gold} metalness={1} roughness={0.2} />
        </mesh>
        {[-1.2, 1.2].map((x) => (
          <RoundedBox key={x} args={[0.5, 0.07, 0.36]} radius={0.03} smoothness={2} position={[x, 0.44, 1.55]} rotation={[0, 0, 0]}>
            <meshStandardMaterial color={gold} metalness={1} roughness={0.22} />
          </RoundedBox>
        ))}
      </group>

      {/* Light beam + inner glow while opening */}
      <mesh ref={beam} position={[0, 1.9, 0]} visible={false}>
        <cylinderGeometry args={[0.55, 1.15, 3.4, 28, 1, true]} />
        <meshBasicMaterial color={look.glowColor} transparent opacity={0} side={THREE.DoubleSide} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
      <mesh position={[0, 0.66, 0]} rotation={[-Math.PI / 2, 0, 0]} visible={open > 0.02}>
        <planeGeometry args={[2.5, 1.4]} />
        <meshBasicMaterial color={look.glowColor} transparent opacity={Math.min(0.85, open)} depthWrite={false} />
      </mesh>
      <pointLight ref={light} position={[0, 0.9, 0]} color={look.glowColor} intensity={0} distance={9} decay={1.6} />
      {open > 0.15 && (
        <Sparkles count={quality === 'high' ? 60 : 22} scale={[2.6, 2.6, 1.6]} size={quality === 'high' ? 4 : 3} speed={0.7} color={look.glowColor} position={[0, 1.4, 0]} />
      )}
    </group>
  );
}
