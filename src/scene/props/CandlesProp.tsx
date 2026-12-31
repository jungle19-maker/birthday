import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { PROP_ASSETS, TEXTURE_ASSETS } from '../assets/assetManifest';
import { useOptimizedGLTF } from '../assets/configureLoaders';

export interface CandlesPropProps {
  litStates?: boolean[];
  onBlowCandle?: (index: number) => void;
  reducedMotion?: boolean;
  isLowPower?: boolean;
}

const SMOKE_PUFFS = [0, 1, 2, 3, 4];

export const CandlesProp: React.FC<CandlesPropProps> = ({
  litStates = [true, true, true, true, true],
  onBlowCandle,
  reducedMotion = false,
  isLowPower = false,
}) => {
  const gltf = useOptimizedGLTF(PROP_ASSETS.candles.path);
  const glowTex = useTexture(TEXTURE_ASSETS.particleGlow);
  const flameRefs = useRef<Array<THREE.Group | null>>([]);
  const smokeGroupRefs = useRef<Array<THREE.Group | null>>([]);
  const lightRef = useRef<THREE.PointLight>(null);

  const prevLitRef = useRef<boolean[]>(litStates.slice());
  const smokeStartRef = useRef<number[]>([-1, -1, -1, -1, -1]);

  useEffect(() => {
    const now = performance.now();
    for (let i = 0; i < 5; i++) {
      const wasLit = prevLitRef.current[i] ?? true;
      const isLit = litStates[i] ?? true;
      if (wasLit && !isLit) {
        smokeStartRef.current[i] = now;
      } else if (isLit) {
        smokeStartRef.current[i] = -1;
      }
      prevLitRef.current[i] = isLit;
    }
  }, [litStates]);

  // Share flame cone geometries & materials across all 5 candles
  const sharedFlameResources = useMemo(() => {
    const outerGeom = new THREE.ConeGeometry(0.038, 0.125, 12);
    const midGeom = new THREE.ConeGeometry(0.035, 0.11, 10);
    const coreGeom = new THREE.ConeGeometry(0.032, 0.095, 8);
    const outerMat = new THREE.MeshBasicMaterial({ color: '#fb923c' });
    const midMat = new THREE.MeshBasicMaterial({ color: '#fde047' });
    const coreMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    const haloMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: '#fde047',
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    return { outerGeom, midGeom, coreGeom, outerMat, midMat, coreMat, haloMat };
  }, [glowTex]);

  useEffect(() => {
    return () => {
      sharedFlameResources.outerGeom.dispose();
      sharedFlameResources.midGeom.dispose();
      sharedFlameResources.coreGeom.dispose();
      sharedFlameResources.outerMat.dispose();
      sharedFlameResources.midMat.dispose();
      sharedFlameResources.coreMat.dispose();
      sharedFlameResources.haloMat.dispose();
    };
  }, [sharedFlameResources]);

  const { sceneClone, sockets } = useMemo(() => {
    const cloned = gltf.scene.clone(true);
    const extracted: Array<[number, number, number]> = [];
    for (let i = 0; i < 5; i++) {
      const anchor = cloned.getObjectByName(`CandleAnchor_${i}`);
      const socket = cloned.getObjectByName(`FlameSocket_${i}`);
      if (anchor && socket) {
        extracted.push([
          anchor.position.x + socket.position.x,
          anchor.position.y + socket.position.y,
          anchor.position.z + socket.position.z,
        ]);
      }
    }
    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = !isLowPower;
      }
    });
    return { sceneClone: cloned, sockets: extracted };
  }, [gltf.scene, isLowPower]);

  const anyLit = litStates.some(Boolean);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const now = performance.now();

    flameRefs.current.forEach((flame, idx) => {
      if (!flame || !litStates[idx]) return;
      if (reducedMotion) {
        flame.scale.set(1, 1, 1);
        return;
      }
      flame.scale.y = 1 + Math.sin(t * 14 + idx * 1.3) * 0.2;
      flame.scale.x = 1 + Math.cos(t * 11 + idx * 0.9) * 0.08;
      flame.rotation.z = Math.sin(t * 9 + idx) * 0.1;
    });

    smokeGroupRefs.current.forEach((smokeGroup, idx) => {
      if (!smokeGroup) return;
      const startMs = smokeStartRef.current[idx];
      if (litStates[idx] || startMs < 0 || reducedMotion) {
        smokeGroup.visible = false;
        return;
      }
      const ageSec = (now - startMs) / 1000;
      const duration = 2.9;
      if (ageSec > duration) {
        smokeGroup.visible = false;
        return;
      }
      smokeGroup.visible = true;
      smokeGroup.children.forEach((child, puffIdx) => {
        const puffProgress = Math.max(0, Math.min(1, (ageSec - puffIdx * 0.12) / (duration - 0.35)));
        child.visible = puffProgress > 0 && puffProgress < 1;
        if (!child.visible) return;
        child.position.y = 0.04 + puffProgress * 1.15;
        child.position.x = Math.sin(puffProgress * 5.8 + idx + puffIdx * 0.9) * (0.05 + puffProgress * 0.09);
        child.position.z = Math.cos(puffProgress * 4.4 + idx + puffIdx) * 0.055;
        const size = 0.11 + puffProgress * 0.38;
        child.scale.set(size, size, 1);
        const sprite = child as THREE.Sprite;
        if (sprite.material) {
          sprite.material.opacity = Math.sin(puffProgress * Math.PI) * 0.56;
        }
      });
    });

    if (lightRef.current) {
      const litCount = litStates.filter(Boolean).length;
      const base = litCount * 0.45;
      lightRef.current.intensity = anyLit
        ? base + (reducedMotion ? 0 : Math.sin(t * 12) * 0.22)
        : 0;
    }
  });

  return (
    <group name="CandlesPropGroup">
      <primitive object={sceneClone} />

      {sockets.map((pos, idx) => {
        const isLit = litStates[idx] ?? true;
        return (
          <group
            key={idx}
            position={pos}
            onClick={(e) => {
              if (onBlowCandle) {
                e.stopPropagation();
                onBlowCandle(idx);
              }
            }}
          >
            {isLit && (
              <group
                ref={(el) => {
                  flameRefs.current[idx] = el;
                }}
              >
                <mesh
                  position={[0, 0.052, 0]}
                  geometry={sharedFlameResources.outerGeom}
                  material={sharedFlameResources.outerMat}
                />
                <mesh
                  position={[0, 0.045, 0]}
                  scale={[0.74, 0.80, 0.74]}
                  geometry={sharedFlameResources.midGeom}
                  material={sharedFlameResources.midMat}
                />
                <mesh
                  position={[0, 0.032, 0]}
                  scale={[0.45, 0.56, 0.45]}
                  geometry={sharedFlameResources.coreGeom}
                  material={sharedFlameResources.coreMat}
                />
                <sprite
                  position={[0, 0.06, 0]}
                  scale={[0.46, 0.46, 1]}
                  material={sharedFlameResources.haloMat}
                />
              </group>
            )}

            <group
              ref={(el) => {
                smokeGroupRefs.current[idx] = el;
              }}
              visible={false}
            >
              {SMOKE_PUFFS.map((puff) => (
                <sprite key={puff}>
                  <spriteMaterial
                    map={glowTex}
                    color="#cbd5e1"
                    transparent
                    opacity={0.4}
                    depthWrite={false}
                  />
                </sprite>
              ))}
            </group>
          </group>
        );
      })}

      <pointLight
        ref={lightRef}
        position={[0, 1.85, 0]}
        color="#fde68a"
        distance={6.0}
        intensity={anyLit ? 2.5 : 0}
      />
    </group>
  );
};
