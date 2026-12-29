import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { DRACO_DECODER_PATH, PROP_ASSETS } from '../assets/assetManifest';

export interface BalloonItemSpec {
  position: [number, number, number];
  color: string;
  scale?: number;
  speed?: number;
  phase?: number;
}

const DEFAULT_BALLOONS: BalloonItemSpec[] = [
  { position: [-2.4, 2.2, -1.1], color: '#ff4d94', scale: 0.9, phase: 0 },
  { position: [-1.85, 2.65, -1.5], color: '#38bdf8', scale: 0.82, phase: 1.1 },
  { position: [2.25, 2.35, -1.0], color: '#fbbf24', scale: 0.92, phase: 2.2 },
  { position: [1.75, 2.75, -1.45], color: '#a855f7', scale: 0.84, phase: 3.1 },
  { position: [2.65, 1.9, -1.8], color: '#34d399', scale: 0.78, phase: 4.0 },
];

export const BalloonsProp: React.FC<{
  items?: BalloonItemSpec[];
  reducedMotion?: boolean;
}> = ({ items = DEFAULT_BALLOONS, reducedMotion = false }) => {
  const gltf = useGLTF(PROP_ASSETS.balloons.path, DRACO_DECODER_PATH);
  const groupRef = useRef<THREE.Group>(null);

  const builtBalloons = useMemo(() => {
    const template = gltf.scene.getObjectByName('Balloon_Single');
    if (!template) return [];

    return items.map((spec) => {
      const clone = template.clone(true);
      const bodyMat = new THREE.MeshPhysicalMaterial({
        color: spec.color,
        roughness: 0.09,
        metalness: 0.05,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
      });

      clone.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.castShadow = true;
          if (mesh.name === 'Balloon_Body' || mesh.name === 'Balloon_Knot') {
            mesh.material = bodyMat;
          }
        }
      });
      return { object: clone, spec, mat: bodyMat };
    });
  }, [gltf.scene, items]);

  useEffect(() => {
    return () => {
      builtBalloons.forEach((b) => b.mat.dispose());
    };
  }, [builtBalloons]);

  useFrame((state) => {
    if (reducedMotion || !groupRef.current) return;
    const t = state.clock.elapsedTime;
    groupRef.current.children.forEach((child, idx) => {
      const spec = items[idx];
      if (!spec) return;
      const spd = spec.speed ?? 0.9;
      const ph = spec.phase ?? idx * 1.1;
      child.position.y = spec.position[1] + Math.sin(t * spd + ph) * 0.16;
      child.rotation.z = Math.sin(t * 0.75 + ph) * 0.07;
    });
  });

  return (
    <group ref={groupRef} name="BalloonsPropGroup">
      {builtBalloons.map((entry, idx) => (
        <primitive
          key={idx}
          object={entry.object}
          position={entry.spec.position}
          scale={entry.spec.scale ?? 1}
        />
      ))}
    </group>
  );
};
