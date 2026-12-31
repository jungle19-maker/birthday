import React from 'react';
import { BalloonsProp } from '../props/BalloonsProp';
import { BuntingGarlandProp, GiftBoxProp, GoldenLanternProp, PartyHatProp } from '../props/DecorativeProps';

const BOULEVARD_BALLOONS = [
  { position: [-1.95, 2.15, -26.8] as [number, number, number], color: '#38bdf8', scale: 0.86, phase: 0.2 },
  { position: [2.0, 2.35, -25.4] as [number, number, number], color: '#fbbf24', scale: 0.85, phase: 1.1 },
  { position: [-2.1, 2.2, -23.0] as [number, number, number], color: '#ff4d94', scale: 0.88, phase: 2.0 },
  { position: [1.95, 2.4, -21.2] as [number, number, number], color: '#a855f7', scale: 0.84, phase: 2.9 },
  { position: [-1.85, 2.1, -19.0] as [number, number, number], color: '#34d399', scale: 0.82, phase: 3.8 },
];

const RUNWAY_RINGS_Z = [-27.2, -25.4, -23.6, -21.8, -20.0, -18.2];

export const Scene2PlayfulRun: React.FC<{ reducedMotion?: boolean; isLowPower?: boolean }> = ({
  reducedMotion = false,
  isLowPower = false,
}) => {
  return (
    <group name="Scene2PlayfulRunGroup">
      {/* Illuminated runway rings & stepping accents along the playful sprint boulevard */}
      {RUNWAY_RINGS_Z.map((zPos, idx) => (
        <group key={zPos} position={[0, 0.015, zPos]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.92, 1.02, 36]} />
            <meshBasicMaterial
              color={idx % 2 === 0 ? '#38bdf8' : '#fbbf24'}
              transparent
              opacity={0.72}
            />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <circleGeometry args={[0.52, 24]} />
            <meshStandardMaterial color="#1d1846" roughness={0.6} emissive="#4f46e5" emissiveIntensity={0.22} />
          </mesh>
        </group>
      ))}

      {/* Decorative archways & festive boulevard props */}
      <GoldenLanternProp position={[-1.45, 0, -26.2]} scale={0.9} isLowPower={isLowPower} />
      <GoldenLanternProp position={[1.45, 0, -23.4]} scale={0.9} isLowPower={isLowPower} />
      <GoldenLanternProp position={[-1.4, 0, -19.6]} scale={0.88} isLowPower={isLowPower} />

      <GiftBoxProp position={[1.65, 0, -26.8]} rotation={[0, -0.35, 0]} scale={0.74} />
      <GiftBoxProp position={[-1.72, 0, -22.2]} rotation={[0, 0.42, 0]} scale={0.72} opened />
      <GiftBoxProp position={[1.62, 0, -18.6]} rotation={[0, -0.25, 0]} scale={0.76} />
      <PartyHatProp position={[-1.55, 0, -24.5]} scale={0.78} />

      <BuntingGarlandProp position={[0, 2.75, -24.6]} scale={1.08} />
      <BuntingGarlandProp position={[0, 2.72, -19.8]} scale={1.04} />

      <BalloonsProp items={BOULEVARD_BALLOONS} reducedMotion={reducedMotion} isLowPower={isLowPower} />
    </group>
  );
};

export default Scene2PlayfulRun;
