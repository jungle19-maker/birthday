import React from 'react';
import { Sparkles } from '@react-three/drei';
import { BalloonsProp } from '../props/BalloonsProp';
import { BuntingGarlandProp, GiftBoxProp, GoldenLanternProp } from '../props/DecorativeProps';

const BRIDGE_BALLOONS = [
  { position: [-2.05, 2.2, 5.2] as [number, number, number], color: '#fbbf24', scale: 0.86, phase: 0.5 },
  { position: [2.05, 2.35, 6.2] as [number, number, number], color: '#38bdf8', scale: 0.85, phase: 1.6 },
  { position: [-1.95, 2.25, 8.0] as [number, number, number], color: '#ff4d94', scale: 0.84, phase: 2.8 },
  { position: [1.95, 2.4, 9.2] as [number, number, number], color: '#a855f7', scale: 0.86, phase: 3.9 },
];

const BRIDGE_PILLARS_Z = [4.9, 6.5, 8.1, 9.7];

export const Scene6StarlightBridge: React.FC<{
  reducedMotion?: boolean;
  isLowPower?: boolean;
}> = ({ reducedMotion = false, isLowPower = false }) => {
  return (
    <group name="Scene6StarlightBridgeGroup">
      {/* Shimmering Starlight Bridge Deck spanning Z: +4.4 -> +10.4 */}
      <mesh position={[0, 0.008, 7.4]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[4.4, 6.4]} />
        <meshStandardMaterial color="#1a1242" roughness={0.62} metalness={0.18} />
      </mesh>

      {/* Luminous Golden Edge Ribbons */}
      {[-2.12, 2.12].map((xPos) => (
        <mesh key={xPos} position={[xPos, 0.025, 7.4]}>
          <boxGeometry args={[0.08, 0.03, 6.3]} />
          <meshBasicMaterial color="#fbbf24" />
        </mesh>
      ))}

      {/* Balustrade Golden Starlight Pillars along both sides */}
      {BRIDGE_PILLARS_Z.map((zPos) => (
        <React.Fragment key={zPos}>
          {[-2.12, 2.12].map((xPos) => (
            <group key={`${xPos}-${zPos}`} position={[xPos, 0, zPos]}>
              <mesh position={[0, 0.45, 0]} castShadow>
                <cylinderGeometry args={[0.07, 0.1, 0.9, 14]} />
                <meshStandardMaterial color="#312e81" roughness={0.4} metalness={0.5} />
              </mesh>
              <mesh position={[0, 0.96, 0]}>
                <sphereGeometry args={[0.11, 14, 14]} />
                <meshBasicMaterial color="#fde047" />
              </mesh>
            </group>
          ))}
        </React.Fragment>
      ))}

      <GoldenLanternProp position={[-1.35, 0, 5.7]} scale={0.88} isLowPower={isLowPower} />
      <GoldenLanternProp position={[1.35, 0, 7.3]} scale={0.9} isLowPower={isLowPower} />
      <GoldenLanternProp position={[-1.35, 0, 9.0]} scale={0.9} isLowPower={isLowPower} />

      <GiftBoxProp position={[1.55, 0, 5.6]} rotation={[0, -0.4, 0]} scale={0.68} />
      <GiftBoxProp position={[-1.58, 0, 8.2]} rotation={[0, 0.45, 0]} scale={0.72} opened />

      <BuntingGarlandProp position={[0, 2.75, 7.2]} scale={1.06} />
      <BalloonsProp items={BRIDGE_BALLOONS} reducedMotion={reducedMotion} isLowPower={isLowPower} />

      {!reducedMotion && (
        <Sparkles
          count={isLowPower ? 24 : 52}
          scale={[5.6, 3.8, 6.2]}
          position={[0, 1.9, 7.4]}
          size={2.4}
          speed={0.35}
          color="#fef08a"
        />
      )}
    </group>
  );
};

export default Scene6StarlightBridge;
