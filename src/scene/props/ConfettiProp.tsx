import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

const CONFETTI_COLORS = ['#ff4d94', '#fbbf24', '#38bdf8', '#a855f7', '#34d399', '#fb7185'];

export interface ConfettiPropProps {
  active?: boolean;
  count?: number;
  spread?: [number, number, number];
  originY?: number;
  reducedMotion?: boolean;
}

interface PieceState {
  x: number;
  y: number;
  z: number;
  vy: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  phase: number;
}

export const ConfettiProp: React.FC<ConfettiPropProps> = ({
  active = true,
  count = 140,
  spread = [8, 6, 6],
  originY = 4.6,
  reducedMotion = false,
}) => {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const pieces = useMemo<PieceState[]>(() => {
    return Array.from({ length: count }).map((_, i) => ({
      x: (((i * 73) % 100) / 100 - 0.5) * spread[0],
      y: (((i * 37) % 100) / 100) * originY,
      z: (((i * 53) % 100) / 100 - 0.5) * spread[2],
      vy: 0.9 + ((i * 19) % 10) * 0.14,
      rx: i * 0.4,
      ry: i * 0.7,
      rz: i * 0.2,
      vrx: 1.5 + (i % 4) * 0.6,
      vry: 1.2 + (i % 5) * 0.5,
      phase: i * 0.5,
    }));
  }, [count, spread, originY]);

  useEffect(() => {
    const inst = meshRef.current;
    if (!inst) return;
    const color = new THREE.Color();
    for (let i = 0; i < count; i++) {
      color.set(CONFETTI_COLORS[i % CONFETTI_COLORS.length]);
      inst.setColorAt(i, color);
    }
    if (inst.instanceColor) {
      inst.instanceColor.needsUpdate = true;
    }
  }, [count, active]);

  useEffect(() => {
    const inst = meshRef.current;
    return () => {
      inst?.geometry?.dispose();
      if (inst?.material && !Array.isArray(inst.material)) {
        inst.material.dispose();
      }
    };
  }, []);

  useFrame((state, rawDelta) => {
    if (!meshRef.current || !active) return;
    const delta = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;

    for (let i = 0; i < pieces.length; i++) {
      const p = pieces[i];
      if (!reducedMotion) {
        p.y -= p.vy * delta;
        if (p.y < -0.2) {
          p.y = originY;
        }
        p.rx += p.vrx * delta;
        p.ry += p.vry * delta;
      }
      const swayX = reducedMotion ? 0 : Math.sin(t * 1.4 + p.phase) * 0.22;
      dummy.position.set(p.x + swayX, p.y, p.z);
      dummy.rotation.set(p.rx, p.ry, p.rz);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} visible={active} args={[undefined, undefined, count]} frustumCulled={false}>
      <planeGeometry args={[0.09, 0.15]} />
      <meshBasicMaterial side={THREE.DoubleSide} toneMapped={false} />
    </instancedMesh>
  );
};
