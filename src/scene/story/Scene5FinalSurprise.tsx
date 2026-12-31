import React from 'react';
import { Sparkles } from '@react-three/drei';
import { BalloonsProp } from '../props/BalloonsProp';
import { ConfettiProp } from '../props/ConfettiProp';
import { GiftBoxProp, GoldenLanternProp } from '../props/DecorativeProps';

const FINALE_BALLOONS = [
  { position: [-1.8, 2.25, 11.8] as [number, number, number], color: '#fbbf24', scale: 0.88, phase: 0.2 },
  { position: [1.85, 2.3, 11.9] as [number, number, number], color: '#ff4d94', scale: 0.88, phase: 1.5 },
  { position: [-2.25, 2.65, 12.8] as [number, number, number], color: '#38bdf8', scale: 0.8, phase: 2.7 },
  { position: [2.2, 2.6, 12.9] as [number, number, number], color: '#a855f7', scale: 0.8, phase: 3.8 },
];

export const Scene5FinalSurprise: React.FC<{
  confettiActive?: boolean;
  reducedMotion?: boolean;
  isLowPower?: boolean;
}> = ({ confettiActive = true, reducedMotion = false, isLowPower = false }) => {
  return (
    <group name="Scene5FinalSurpriseGroup">
      {/* Warm golden finale terrace at [0, 0, 13.0] */}
      <mesh position={[0, -0.04, 13.0]} receiveShadow>
        <cylinderGeometry args={[3.6, 3.8, 0.1, 44]} />
        <meshStandardMaterial color="#2a1647" roughness={0.55} />
      </mesh>
      <mesh position={[0, 0.018, 13.0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.45, 1.56, 48]} />
        <meshBasicMaterial color="#fbbf24" transparent opacity={0.8} />
      </mesh>

      <GoldenLanternProp position={[-1.35, 0, 12.5]} scale={0.92} isLowPower={isLowPower} />
      <GoldenLanternProp position={[1.35, 0, 12.5]} scale={0.92} isLowPower={isLowPower} />
      <GiftBoxProp position={[1.45, 0, 11.7]} rotation={[0, -0.4, 0]} scale={0.74} opened />

      <BalloonsProp items={FINALE_BALLOONS} reducedMotion={reducedMotion} isLowPower={isLowPower} />

      {!reducedMotion && (
        <Sparkles
          count={isLowPower ? 30 : 75}
          scale={[7, 4.5, 6]}
          position={[0, 2.0, 12.8]}
          size={2.8}
          speed={0.4}
          color="#fde047"
        />
      )}

      <group position={[0, 0, 13.0]}>
        <ConfettiProp
          active={confettiActive}
          count={isLowPower ? 80 : 160}
          spread={[7, 5, 6]}
          originY={4.5}
          reducedMotion={reducedMotion}
        />
      </group>
    </group>
  );
};

export default Scene5FinalSurprise;
