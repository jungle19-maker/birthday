import React, { useMemo } from 'react';
import { BirthdayCakeProp } from '../props/BirthdayCakeProp';
import { CandlesProp } from '../props/CandlesProp';
import {
  BuntingGarlandProp,
  GiftBoxProp,
  GoldenLanternProp,
  PartyHatProp,
} from '../props/DecorativeProps';

export interface Scene3BirthdayCakeProps {
  cakeReveal: number; // 0..1 entrance scale/rise
  litStates: boolean[];
  cakeCut: boolean;
  onBlowCandle?: (index: number) => void;
  onCutCake?: () => void;
  reducedMotion?: boolean;
}

export const Scene3BirthdayCake: React.FC<Scene3BirthdayCakeProps> = ({
  cakeReveal,
  litStates,
  cakeCut,
  onBlowCandle,
  onCutCake,
  reducedMotion = false,
}) => {
  const easedScale = useMemo(() => {
    const t = Math.min(1, Math.max(0, cakeReveal));
    const back = 1 + 1.3 * Math.pow(t - 1, 3) + 0.3 * Math.pow(t - 1, 2);
    return Math.max(0.001, t * 0.64 * Math.min(1.06, Math.max(0, back)));
  }, [cakeReveal]);

  const riseOffset = (1 - Math.min(1, Math.max(0, cakeReveal))) * -0.55;

  return (
    <group name="Scene3BirthdayCakeGroup">
      {/* Cozy terrace dais centered at z = -1.75 */}
      <mesh position={[0, -0.05, -1.75]} receiveShadow>
        <cylinderGeometry args={[4.2, 4.4, 0.12, 42]} />
        <meshStandardMaterial color="#2a194d" roughness={0.68} />
      </mesh>
      <mesh position={[0, 0.015, -1.75]} receiveShadow>
        <cylinderGeometry args={[2.2, 2.22, 0.02, 36]} />
        <meshStandardMaterial color="#4c1d95" roughness={0.9} />
      </mesh>

      {/* Cake Pedestal Table at [0.85, 0, -1.55] */}
      <group position={[0.85, 0, -1.55]}>
        <mesh position={[0, 0.62, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.85, 0.82, 0.07, 32]} />
          <meshStandardMaterial color="#fffbeb" roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.3, 0]} castShadow>
          <cylinderGeometry args={[0.12, 0.18, 0.6, 20]} />
          <meshStandardMaterial color="#92400e" roughness={0.45} />
        </mesh>
        <mesh position={[0, 0.03, 0]} receiveShadow>
          <cylinderGeometry args={[0.42, 0.46, 0.06, 24]} />
          <meshStandardMaterial color="#92400e" roughness={0.45} />
        </mesh>

        {/* Detailed Birthday Cake + 5 Individual Candles + Smoke */}
        {cakeReveal > 0.02 && (
          <BirthdayCakeProp
            position={[0, 0.965 + riseOffset, 0]}
            scale={easedScale}
            cakeCut={cakeCut}
            onClick={onCutCake}
          >
            <CandlesProp
              litStates={litStates}
              onBlowCandle={onBlowCandle}
              reducedMotion={reducedMotion}
            />
          </BirthdayCakeProp>
        )}
      </group>

      {/* Birthday Gifts & Terrace Props */}
      <GiftBoxProp position={[-1.7, 0, -1.75]} rotation={[0, 0.4, 0]} scale={0.78} opened={cakeCut} />
      <GiftBoxProp position={[1.85, 0, -2.35]} rotation={[0, -0.5, 0]} scale={0.66} />
      <GoldenLanternProp position={[-1.12, 0, -0.82]} scale={0.88} />
      <PartyHatProp position={[-0.95, 0, -2.65]} scale={0.76} />
      <BuntingGarlandProp position={[0, 2.68, -3.7]} scale={1.05} />
    </group>
  );
};
