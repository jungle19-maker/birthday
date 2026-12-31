import React from 'react';
import { MagicalEnvironment } from '../environment/MagicalEnvironment';
import { BalloonsProp } from '../props/BalloonsProp';
import { BuntingGarlandProp, GoldenLanternProp } from '../props/DecorativeProps';

const SCENE1_BALLOONS = [
  { position: [-1.85, 2.05, -31.8] as [number, number, number], color: '#38bdf8', scale: 0.86, phase: 0.4 },
  { position: [1.9, 2.25, -31.2] as [number, number, number], color: '#ff4d94', scale: 0.85, phase: 1.3 },
  { position: [-2.05, 2.2, -29.4] as [number, number, number], color: '#fbbf24', scale: 0.82, phase: 2.2 },
  { position: [1.85, 1.95, -28.8] as [number, number, number], color: '#a855f7', scale: 0.8, phase: 3.1 },
];

const PATH_STONES_Z = [-32.8, -31.8, -30.8, -29.8, -28.8];

export const Scene1Adventure: React.FC<{ reducedMotion?: boolean; isLowPower?: boolean }> = ({
  reducedMotion = false,
  isLowPower = false,
}) => {
  return (
    <group name="Scene1AdventureGroup">
      {/* Twilight arch gateway aligned so inner dais top sits flush at Y = 0.0 */}
      <MagicalEnvironment
        position={[0, -0.14, -33.5]}
        lanternCount={isLowPower ? 5 : 8}
        sparkleCount={isLowPower ? 20 : 45}
        reducedMotion={reducedMotion}
        isLowPower={isLowPower}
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

      <GoldenLanternProp position={[-1.25, 0, -31.8]} scale={0.9} isLowPower={isLowPower} />
      <GoldenLanternProp position={[1.3, 0, -29.6]} scale={0.88} isLowPower={isLowPower} />
      <BuntingGarlandProp position={[0, 2.7, -31.0]} scale={1.05} />
      <BalloonsProp items={SCENE1_BALLOONS} reducedMotion={reducedMotion} isLowPower={isLowPower} />
    </group>
  );
};

export default Scene1Adventure;
