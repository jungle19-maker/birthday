import React from 'react';
import { MagicalEnvironment } from '../environment/MagicalEnvironment';
import { BalloonsProp } from '../props/BalloonsProp';
import { BuntingGarlandProp, GoldenLanternProp } from '../props/DecorativeProps';

const SCENE1_BALLOONS = [
  { position: [-1.85, 2.05, -20.8] as [number, number, number], color: '#38bdf8', scale: 0.86, phase: 0.4 },
  { position: [1.9, 2.25, -20.2] as [number, number, number], color: '#ff4d94', scale: 0.85, phase: 1.3 },
  { position: [-2.05, 2.2, -18.0] as [number, number, number], color: '#fbbf24', scale: 0.82, phase: 2.2 },
  { position: [1.85, 1.95, -17.4] as [number, number, number], color: '#a855f7', scale: 0.8, phase: 3.1 },
];

const PATH_STONES_Z = [-22.4, -21.2, -20.0, -18.8, -17.6, -16.4];

export const Scene1Adventure: React.FC<{ reducedMotion?: boolean; isLowPower?: boolean }> = ({
  reducedMotion = false,
  isLowPower = false,
}) => {
  return (
    <group name="Scene1AdventureGroup">
      {/* Twilight arch gateway where the boy enters */}
      <MagicalEnvironment
        position={[0, 0, -23.0]}
        lanternCount={isLowPower ? 5 : 8}
        sparkleCount={isLowPower ? 20 : 45}
        reducedMotion={reducedMotion}
      />

      {/* Glowing stepping-stone pathway leading into the story */}
      {PATH_STONES_Z.map((zPos, idx) => (
        <mesh
          key={idx}
          position={[idx % 2 === 0 ? -0.18 : 0.18, 0.015, zPos]}
          rotation={[-Math.PI / 2, 0, idx * 0.25]}
          receiveShadow
        >
          <circleGeometry args={[0.42, 24]} />
          <meshStandardMaterial color="#312e81" roughness={0.65} emissive="#4338ca" emissiveIntensity={0.25} />
        </mesh>
      ))}

      <GoldenLanternProp position={[-1.25, 0, -21.0]} scale={0.9} />
      <GoldenLanternProp position={[1.3, 0, -18.5]} scale={0.88} />
      <BuntingGarlandProp position={[0, 2.7, -20.6]} scale={1.05} />
      <BalloonsProp items={SCENE1_BALLOONS} reducedMotion={reducedMotion} />
    </group>
  );
};
