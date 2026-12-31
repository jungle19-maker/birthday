import React from 'react';
import { Environment, Lightformer } from '@react-three/drei';

export type LightingPresetName =
  | 'pixarWarmIntro'
  | 'birthdayRoomCozy'
  | 'magicalTwilight'
  | 'cakeCandleGlow'
  | 'finaleFireworks';

export interface LightingPresetConfig {
  label: string;
  background: string;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  ambientIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  keyColor: string;
  keyIntensity: number;
  keyPosition: [number, number, number];
  fillColor: string;
  fillIntensity: number;
  rimColor: string;
  rimIntensity: number;
  envIntensity: number;
}

export const LIGHTING_PRESETS: Record<LightingPresetName, LightingPresetConfig> = {
  pixarWarmIntro: {
    label: 'Pixar Warm Intro',
    background: '#13092e',
    fogColor: '#160b36',
    fogNear: 12,
    fogFar: 28,
    ambientIntensity: 0.48,
    hemiSky: '#d8b4fe',
    hemiGround: '#2e1065',
    hemiIntensity: 0.92,
    keyColor: '#fff4de',
    keyIntensity: 2.35,
    keyPosition: [3.8, 7.2, 5.6],
    fillColor: '#a855f7',
    fillIntensity: 1.25,
    rimColor: '#fbbf24',
    rimIntensity: 2.15,
    envIntensity: 1.05,
  },
  birthdayRoomCozy: {
    label: 'Birthday Room Cozy',
    background: '#1e1035',
    fogColor: '#1e1035',
    fogNear: 14,
    fogFar: 30,
    ambientIntensity: 0.52,
    hemiSky: '#fde68a',
    hemiGround: '#3b0764',
    hemiIntensity: 0.85,
    keyColor: '#ffedd5',
    keyIntensity: 1.9,
    keyPosition: [3.8, 6.2, 4.6],
    fillColor: '#f472b6',
    fillIntensity: 0.75,
    rimColor: '#38bdf8',
    rimIntensity: 1.15,
    envIntensity: 0.8,
  },
  magicalTwilight: {
    label: 'Magical Twilight',
    background: '#090b24',
    fogColor: '#090b24',
    fogNear: 11,
    fogFar: 26,
    ambientIntensity: 0.35,
    hemiSky: '#818cf8',
    hemiGround: '#0f172a',
    hemiIntensity: 0.7,
    keyColor: '#e0f2fe',
    keyIntensity: 1.45,
    keyPosition: [-4.5, 7.0, 4.5],
    fillColor: '#a855f7',
    fillIntensity: 0.95,
    rimColor: '#fbbf24',
    rimIntensity: 1.95,
    envIntensity: 0.75,
  },
  cakeCandleGlow: {
    label: 'Cake Candle Glow',
    background: '#0e061d',
    fogColor: '#0e061d',
    fogNear: 9,
    fogFar: 24,
    ambientIntensity: 0.22,
    hemiSky: '#312e81',
    hemiGround: '#1e1b4b',
    hemiIntensity: 0.4,
    keyColor: '#fde68a',
    keyIntensity: 1.15,
    keyPosition: [2.5, 4.8, 4.2],
    fillColor: '#f472b6',
    fillIntensity: 0.6,
    rimColor: '#f59e0b',
    rimIntensity: 1.7,
    envIntensity: 0.55,
  },
  finaleFireworks: {
    label: 'Finale Fireworks',
    background: '#07061a',
    fogColor: '#07061a',
    fogNear: 14,
    fogFar: 32,
    ambientIntensity: 0.4,
    hemiSky: '#38bdf8',
    hemiGround: '#3b0764',
    hemiIntensity: 0.75,
    keyColor: '#fffbeb',
    keyIntensity: 1.8,
    keyPosition: [4.0, 8.0, 5.0],
    fillColor: '#ff4d94',
    fillIntensity: 1.25,
    rimColor: '#38bdf8',
    rimIntensity: 1.85,
    envIntensity: 0.95,
  },
};

export const LightingPresets: React.FC<{
  preset?: LightingPresetName;
  shadows?: boolean;
  shadowMapSize?: number;
  isLowPower?: boolean;
}> = ({ preset = 'pixarWarmIntro', shadows = true, shadowMapSize = 1024, isLowPower = false }) => {
  const cfg = LIGHTING_PRESETS[preset];

  return (
    <>
      <color attach="background" args={[cfg.background]} />
      <fog attach="fog" args={[cfg.fogColor, cfg.fogNear, cfg.fogFar]} />

      <ambientLight intensity={cfg.ambientIntensity} />
      <hemisphereLight args={[cfg.hemiSky, cfg.hemiGround, cfg.hemiIntensity]} />

      {/* Key directional light with adaptive shadow frustum */}
      <directionalLight
        position={cfg.keyPosition}
        intensity={cfg.keyIntensity}
        color={cfg.keyColor}
        castShadow={shadows}
        shadow-mapSize={[shadowMapSize, shadowMapSize]}
        shadow-bias={-0.0004}
        shadow-radius={isLowPower ? 1.5 : 3.0}
        shadow-camera-near={1}
        shadow-camera-far={22}
        shadow-camera-left={-5.5}
        shadow-camera-right={5.5}
        shadow-camera-top={5.5}
        shadow-camera-bottom={-5.5}
      />

      {/* Cool / pastel fill + warm Pixar rim separation */}
      <pointLight position={[-4.5, 2.8, 3.2]} intensity={cfg.fillIntensity} color={cfg.fillColor} distance={14} />
      <pointLight position={[3.8, 3.6, -3.5]} intensity={cfg.rimIntensity} color={cfg.rimColor} distance={14} />

      {/* Optimized IBL cubemap resolution (64px mobile / 128px desktop -> zero heavy cubemap spikes) */}
      <Environment resolution={isLowPower ? 64 : 128} environmentIntensity={cfg.envIntensity}>
        <Lightformer form="circle" intensity={3.1} position={[0, 4.4, 3.0]} scale={3.8} color="#fff7ed" />
        <Lightformer form="circle" intensity={7.5} position={[0.42, 1.48, 2.5]} scale={0.18} color="#ffffff" />
        <Lightformer form="circle" intensity={2.2} position={[-1.8, 2.2, 4.5]} scale={0.55} color="#ffffff" />
        <Lightformer form="rect" intensity={2.2} position={[-2.8, 3.0, 3.8]} rotation={[0.35, -0.45, 0.25]} scale={[0.45, 4.6, 1]} color="#fef3c7" />
        <Lightformer form="rect" intensity={2.0} position={[2.8, 2.9, 3.6]} rotation={[0.35, 0.45, -0.25]} scale={[0.45, 4.2, 1]} color="#e0f2fe" />
        <Lightformer form="rect" intensity={1.65} position={[-5, 1.5, 2]} scale={[3, 5, 1]} color={cfg.fillColor} />
        <Lightformer form="rect" intensity={1.85} position={[5, 1.8, -1.5]} scale={[3, 5, 1]} color={cfg.rimColor} />
      </Environment>
    </>
  );
};
