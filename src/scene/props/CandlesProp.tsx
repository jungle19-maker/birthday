import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { DRACO_DECODER_PATH, PROP_ASSETS, TEXTURE_ASSETS } from '../assets/assetManifest';

export interface CandlesPropProps {
  litStates?: boolean[];
  onBlowCandle?: (index: number) => void;
  reducedMotion?: boolean;
}

const SMOKE_PUFFS = [0, 1, 2, 3];

export const CandlesProp: React.FC<CandlesPropProps> = ({
  litStates = [true, true, true, true, true],
  onBlowCandle,
  reducedMotion = false,
}) => {
  const gltf = useGLTF(PROP_ASSETS.candles.path, DRACO_DECODER_PATH);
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
        obj.castShadow = true;
      }
    });
    return { sceneClone: cloned, sockets: extracted };
  }, [gltf.scene]);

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

    // Update rising wispy smoke particles after candle blow-out
    smokeGroupRefs.current.forEach((smokeGroup, idx) => {
      if (!smokeGroup) return;
      const startMs = smokeStartRef.current[idx];
      if (litStates[idx] || startMs < 0 || reducedMotion) {
        smokeGroup.visible = false;
        return;
      }
      const ageSec = (now - startMs) / 1000;
      const duration = 2.6;
      if (ageSec > duration) {
        smokeGroup.visible = false;
        return;
      }
      smokeGroup.visible = true;
      smokeGroup.children.forEach((child, puffIdx) => {
        const puffProgress = Math.max(0, Math.min(1, (ageSec - puffIdx * 0.14) / (duration - 0.3)));
        child.visible = puffProgress > 0 && puffProgress < 1;
        if (!child.visible) return;
        child.position.y = 0.04 + puffProgress * 0.95;
        child.position.x = Math.sin(puffProgress * 5.2 + idx + puffIdx) * 0.085;
        child.position.z = Math.cos(puffProgress * 4.1 + idx) * 0.05;
        const size = 0.12 + puffProgress * 0.34;
        child.scale.set(size, size, 1);
        const sprite = child as THREE.Sprite;
        if (sprite.material) {
          sprite.material.opacity = (1 - puffProgress) * 0.55;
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
                <mesh position={[0, 0.05, 0]}>
                  <coneGeometry args={[0.036, 0.12, 12]} />
                  <meshBasicMaterial color="#fbbf24" />
                </mesh>
                <mesh position={[0, 0.03, 0]} scale={[0.55, 0.65, 0.55]}>
                  <coneGeometry args={[0.032, 0.1, 10]} />
                  <meshBasicMaterial color="#ffffff" />
                </mesh>
                <sprite position={[0, 0.06, 0]} scale={[0.42, 0.42, 1]}>
                  <spriteMaterial
                    map={glowTex}
                    color="#fde047"
                    transparent
                    opacity={0.78}
                    depthWrite={false}
                    blending={THREE.AdditiveBlending}
                  />
                </sprite>
              </group>
            )}

            {/* Rising smoke puffs when blown out */}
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
