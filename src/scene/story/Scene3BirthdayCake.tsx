import React, { useMemo } from 'react';
import { VolumetricLightBeam } from '../effects/VolumetricLightBeam';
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
  isLowPower?: boolean;
}

export const Scene3BirthdayCake: React.FC<Scene3BirthdayCakeProps> = ({
  cakeReveal,
  litStates,
  cakeCut,
  onBlowCandle,
  onCutCake,
  reducedMotion = false,
  isLowPower = false,
}) => {
  const easedScale = useMemo(() => {
    const t = Math.min(1, Math.max(0, cakeReveal));
    const back = 1 + 1.3 * Math.pow(t - 1, 3) + 0.3 * Math.pow(t - 1, 2);
    return Math.max(0.001, t * 0.64 * Math.min(1.06, Math.max(0, back)));
  }, [cakeReveal]);

  const riseOffset = (1 - Math.min(1, Math.max(0, cakeReveal))) * -0.55;

  return (
    <group name="Scene3BirthdayCakeGroup">
      {/* Deep violet ceremonial terrace dais centered at z = -1.75 */}
      <mesh position={[0, -0.05, -1.75]} receiveShadow>
        <cylinderGeometry args={[4.2, 4.4, 0.12, 42]} />
        <meshStandardMaterial color="#2a1554" roughness={0.62} />
      </mesh>
      <mesh position={[0, 0.015, -1.75]} receiveShadow>
        <cylinderGeometry args={[2.2, 2.22, 0.02, 36]} />
        <meshStandardMaterial color="#4c1d95" roughness={0.86} />
      </mesh>

      {/* Cake Pedestal Table at [0.85, 0, -1.55] */}
      <group position={[0.85, 0, -1.55]}>
        <mesh position={[0, 0.62, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.85, 0.82, 0.07, 32]} />
          <meshStandardMaterial color="#fffbeb" roughness={0.32} />
        </mesh>
        <mesh position={[0, 0.3, 0]} castShadow>
          <cylinderGeometry args={[0.12, 0.18, 0.6, 20]} />
          <meshStandardMaterial color="#92400e" roughness={0.42} />
        </mesh>
        <mesh position={[0, 0.03, 0]} receiveShadow>
          <cylinderGeometry args={[0.42, 0.46, 0.06, 24]} />
          <meshStandardMaterial color="#92400e" roughness={0.42} />
        </mesh>

        {/* Detailed Birthday Cake + 5 Individual Candles + Smoke + Sparkles */}
        {cakeReveal > 0.02 && (
          <BirthdayCakeProp
            position={[0, 0.965 + riseOffset, 0]}
            scale={easedScale}
            cakeCut={cakeCut}
            reducedMotion={reducedMotion}
            isLowPower={isLowPower}
            onClick={onCutCake}
          >
            <CandlesProp
              litStates={litStates}
              onBlowCandle={onBlowCandle}
              reducedMotion={reducedMotion}
              isLowPower={isLowPower}
            />
          </BirthdayCakeProp>
        )}
      </group>

      {/* Lightweight volumetric light cones & floating synchronized 3D bilingual celebration text */}
      <VolumetricLightBeam
        position={[-0.65, 2.1, -1.9]}
        topRadius={0.26}
        bottomRadius={1.2}
        height={4.0}
        color="#d8b4fe"
        opacity={0.075}
        reducedMotion={reducedMotion}
        isLowPower={isLowPower}
      />
      <VolumetricLightBeam
        position={[0.85, 2.25, -1.55]}
        topRadius={0.25}
        bottomRadius={1.3}
        height={4.1}
        color="#fde68a"
        opacity={0.095}
        reducedMotion={reducedMotion}
        isLowPower={isLowPower}
      />

      {/* Birthday Gifts & Terrace Props */}
      <GiftBoxProp position={[-1.7, 0, -1.75]} rotation={[0, 0.4, 0]} scale={0.78} opened={cakeCut} />
      <GiftBoxProp position={[1.85, 0, -2.35]} rotation={[0, -0.5, 0]} scale={0.66} />
      <GoldenLanternProp position={[-1.12, 0, -0.82]} scale={0.88} isLowPower={isLowPower} />
      <PartyHatProp position={[-0.95, 0, -2.65]} scale={0.76} />
      <BuntingGarlandProp position={[0, 2.68, -3.7]} scale={1.05} />
    </group>
  );
};

export default Scene3BirthdayCake;
