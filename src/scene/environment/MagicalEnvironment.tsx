import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Sparkles, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import {
  ENVIRONMENT_ASSETS,
  PROP_ASSETS,
  TEXTURE_ASSETS,
} from '../assets/assetManifest';
import { useOptimizedGLTF } from '../assets/configureLoaders';

export interface MagicalEnvironmentProps {
  position?: [number, number, number];
  lanternCount?: number;
  sparkleCount?: number;
  reducedMotion?: boolean;
  isLowPower?: boolean;
}

export const MagicalEnvironment: React.FC<MagicalEnvironmentProps> = ({
  position = [0, 0, 0],
  lanternCount = 8,
  sparkleCount = 48,
  reducedMotion = false,
  isLowPower = false,
}) => {
  const stageGltf = useOptimizedGLTF(ENVIRONMENT_ASSETS.magicalArchStage.path);
  const propsGltf = useOptimizedGLTF(PROP_ASSETS.decorativeProps.path);
  const glowTex = useTexture(TEXTURE_ASSETS.particleGlow);
  const lanternsGroupRef = useRef<THREE.Group>(null);
  const starRef = useRef<THREE.Object3D | null>(null);

  const stageClone = useMemo(() => {
    const cloned = stageGltf.scene.clone(true);
    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.receiveShadow = true;
        obj.castShadow = !isLowPower && obj.name !== 'Magic_GroundDisc';
      }
      if (obj.name === 'Magic_ArchStar') {
        starRef.current = obj;
      }
    });
    return cloned;
  }, [stageGltf.scene, isLowPower]);

  const lanternTemplate = useMemo(() => {
    const found = propsGltf.scene.getObjectByName('PaperLantern');
    return found ? found.clone(true) : null;
  }, [propsGltf.scene]);

  const lanternSpecs = useMemo(
    () =>
      Array.from({ length: lanternCount }).map((_, i) => {
        const angle = (i / lanternCount) * Math.PI * 2;
        const radius = 3.2 + (i % 3) * 1.1;
        return {
          baseX: Math.cos(angle) * radius,
          baseY: 2.2 + (i % 4) * 0.65,
          baseZ: Math.sin(angle) * radius - 1.2,
          phase: i * 1.15,
          speed: 0.45 + (i % 3) * 0.14,
          scale: 0.65 + (i % 3) * 0.18,
        };
      }),
    [lanternCount]
  );

  const lanternInstances = useMemo(() => {
    if (!lanternTemplate) return [];
    return lanternSpecs.map(() => lanternTemplate.clone(true));
  }, [lanternTemplate, lanternSpecs]);

  useFrame((state) => {
    if (reducedMotion) return;
    const t = state.clock.elapsedTime;
    if (starRef.current) {
      starRef.current.rotation.y = t * 0.7;
    }
    if (lanternsGroupRef.current) {
      lanternsGroupRef.current.children.forEach((child, idx) => {
        const spec = lanternSpecs[idx];
        if (!spec) return;
        child.position.y = spec.baseY + Math.sin(t * spec.speed + spec.phase) * 0.28;
        child.rotation.z = Math.sin(t * 0.6 + spec.phase) * 0.08;
      });
    }
  });

  return (
    <group position={position} name="MagicalEnvironment">
      <primitive object={stageClone} />

      {/* Warm glow halos near twilight lamp posts */}
      <sprite position={[-2.88, 2.34, -1.35]} scale={[0.9, 0.9, 1]}>
        <spriteMaterial map={glowTex} color="#fde047" transparent opacity={0.45} depthWrite={false} />
      </sprite>
      <sprite position={[2.88, 2.34, -1.35]} scale={[0.9, 0.9, 1]}>
        <spriteMaterial map={glowTex} color="#fde047" transparent opacity={0.45} depthWrite={false} />
      </sprite>

      {/* Floating Sky Paper Lanterns */}
      <group ref={lanternsGroupRef}>
        {lanternInstances.map((obj, idx) => {
          const spec = lanternSpecs[idx];
          return (
            <primitive
              key={idx}
              object={obj}
              position={[spec.baseX, spec.baseY, spec.baseZ]}
              scale={spec.scale}
            />
          );
        })}
      </group>

      {!reducedMotion && (
        <Sparkles count={sparkleCount} scale={[9, 5, 8]} position={[0, 2.4, -0.5]} size={2.6} speed={0.35} color="#fde047" />
      )}
    </group>
  );
};
