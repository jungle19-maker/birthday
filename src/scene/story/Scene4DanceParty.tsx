import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BalloonsProp } from '../props/BalloonsProp';
import { ConfettiProp } from '../props/ConfettiProp';

const PARTY_BALLOONS = [
  { position: [-2.2, 2.25, 1.9] as [number, number, number], color: '#ff4d94', scale: 0.9, phase: 0.3 },
  { position: [2.25, 2.35, 2.1] as [number, number, number], color: '#38bdf8', scale: 0.92, phase: 1.4 },
  { position: [-1.75, 2.75, 3.3] as [number, number, number], color: '#fbbf24', scale: 0.84, phase: 2.5 },
  { position: [1.8, 2.65, 3.4] as [number, number, number], color: '#34d399', scale: 0.85, phase: 3.6 },
  { position: [-1.4, 2.95, 2.4] as [number, number, number], color: '#a855f7', scale: 0.82, phase: 4.2 },
];

export const Scene4DanceParty: React.FC<{
  confettiActive?: boolean;
  reducedMotion?: boolean;
  isLowPower?: boolean;
}> = ({ confettiActive = true, reducedMotion = false, isLowPower = false }) => {
  const ring1Ref = useRef<THREE.Mesh>(null);
  const ring2Ref = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    if (reducedMotion) return;
    const t = state.clock.elapsedTime;
    if (ring1Ref.current) {
      ring1Ref.current.rotation.z = t * 0.45;
      ring1Ref.current.scale.setScalar(1 + Math.sin(t * 3.5) * 0.04);
    }
    if (ring2Ref.current) {
      ring2Ref.current.rotation.z = -t * 0.6;
    }
  });

  return (
    <group name="Scene4DancePartyGroup">
      {/* Glowing Circular Dance Floor at [0, 0, 2.5] */}
      <mesh position={[0, -0.04, 2.5]} receiveShadow>
        <cylinderGeometry args={[3.4, 3.6, 0.1, 42]} />
        <meshStandardMaterial color="#1e0b36" roughness={0.35} metalness={0.4} />
      </mesh>
      <mesh ref={ring1Ref} position={[0, 0.02, 2.5]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.6, 1.76, 48]} />
        <meshBasicMaterial color="#ff4d94" transparent opacity={0.85} />
      </mesh>
      <mesh ref={ring2Ref} position={[0, 0.025, 2.5]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.3, 2.42, 48]} />
        <meshBasicMaterial color="#38bdf8" transparent opacity={0.75} />
      </mesh>

      <BalloonsProp items={PARTY_BALLOONS} reducedMotion={reducedMotion} isLowPower={isLowPower} />

      <group position={[0, 0, 2.5]}>
        <ConfettiProp
          active={confettiActive}
          count={isLowPower ? 75 : 150}
          spread={[6.5, 5, 6]}
          originY={4.2}
          reducedMotion={reducedMotion}
        />
      </group>
    </group>
  );
};

export default Scene4DanceParty;
