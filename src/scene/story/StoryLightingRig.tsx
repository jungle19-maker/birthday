import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import { soundEngine } from '../../utils/soundEngine';

const BG_STOPS = [
  new THREE.Color('#13092e'), // Chapter 1: Deep Purple Arrival
  new THREE.Color('#190c3d'), // Chapter 2: Playful Run
  new THREE.Color('#210d47'), // Chapter 3: Portrait Promenade
  new THREE.Color('#1b0836'), // Chapter 4: Candlelit Cake
  new THREE.Color('#27084d'), // Chapter 5: Dance Floor
  new THREE.Color('#180c40'), // Chapter 6: Starlight Bridge
  new THREE.Color('#1e083b'), // Chapter 7: Grand Finale
];

const KEY_STOPS = [
  new THREE.Color('#e0f2fe'),
  new THREE.Color('#bae6fd'),
  new THREE.Color('#fde68a'),
  new THREE.Color('#fef3c7'),
  new THREE.Color('#f472b6'),
  new THREE.Color('#fde047'),
  new THREE.Color('#fffbeb'),
];

const RIM_STOPS = [
  new THREE.Color('#fbbf24'),
  new THREE.Color('#38bdf8'),
  new THREE.Color('#c084fc'),
  new THREE.Color('#fb923c'),
  new THREE.Color('#38bdf8'),
  new THREE.Color('#fbbf24'),
  new THREE.Color('#fbbf24'),
];

export const StoryLightingRig: React.FC<{
  progressRef: React.MutableRefObject<number>;
  shadows?: boolean;
  shadowMapSize?: number;
  isLowPower?: boolean;
}> = ({ progressRef, shadows = true, shadowMapSize = 1024, isLowPower = false }) => {
  const bgRef = useRef<THREE.Color>(null);
  const fogRef = useRef<THREE.Fog>(null);
  const keyRef = useRef<THREE.DirectionalLight>(null);
  const rimRef = useRef<THREE.PointLight>(null);
  const fillRef = useRef<THREE.PointLight>(null);
  const partySpot1 = useRef<THREE.PointLight>(null);
  const partySpot2 = useRef<THREE.PointLight>(null);

  const tmpColor = useMemo(() => new THREE.Color(), []);

  useFrame((state) => {
    const p = Math.min(1, Math.max(0, progressRef.current));
    const scaled = p * (BG_STOPS.length - 1);
    const i0 = Math.min(BG_STOPS.length - 2, Math.floor(scaled));
    const t = scaled - i0;

    if (bgRef.current) {
      bgRef.current.copy(BG_STOPS[i0]).lerp(BG_STOPS[i0 + 1], t);
    }
    if (fogRef.current) {
      fogRef.current.color.copy(BG_STOPS[i0]).lerp(BG_STOPS[i0 + 1], t);
    }

    // Track directional key near active story Z coordinate (-33.6 -> +13.0)
    const activeZ = THREE.MathUtils.lerp(-33.6, 13.0, p);
    const beatPulse = soundEngine.getBeatPulse();
    if (keyRef.current) {
      tmpColor.copy(KEY_STOPS[i0]).lerp(KEY_STOPS[i0 + 1], t);
      keyRef.current.color.copy(tmpColor);
      keyRef.current.position.set(4, 7.5, activeZ + 5);
      keyRef.current.target.position.set(0, 0.8, activeZ);
      keyRef.current.target.updateMatrixWorld();
      // Gently dim room key during candle-lighting moment in Chapter 4
      const candleDim = p >= 0.44 && p <= 0.57 ? 0.55 : 1.0;
      keyRef.current.intensity = (1.85 + beatPulse * 0.22) * candleDim;
    }

    if (rimRef.current) {
      tmpColor.copy(RIM_STOPS[i0]).lerp(RIM_STOPS[i0 + 1], t);
      rimRef.current.color.copy(tmpColor);
      rimRef.current.intensity = 1.7 + beatPulse * 0.6;
      rimRef.current.position.set(-3.2, 3.2, activeZ - 2.8);
    }

    if (fillRef.current) {
      fillRef.current.position.set(3.2, 2.4, activeZ + 2.8);
    }

    // Animated Chapter 5 Dance-Floor & Finale Party Lights locked to 90 BPM beat
    const partyActive = p >= 0.59 && p <= 0.75;
    const finaleGlow = p >= 0.86 ? 0.45 : 0;
    const elapsed = state.clock.elapsedTime;
    if (partySpot1.current) {
      partySpot1.current.intensity = partyActive
        ? 3.2 + Math.sin(elapsed * 5) * 0.9 + beatPulse * 1.4
        : finaleGlow * (1.2 + beatPulse * 1.4);
      partySpot1.current.position.set(Math.cos(elapsed * 1.6) * 2.8, 3.2, 2.5 + Math.sin(elapsed * 1.6) * 2.0);
    }
    if (partySpot2.current) {
      partySpot2.current.intensity = partyActive
        ? 3.0 + Math.cos(elapsed * 4.5) * 0.85 + beatPulse * 1.35
        : finaleGlow * (1.1 + beatPulse * 1.35);
      partySpot2.current.position.set(-Math.cos(elapsed * 1.4) * 2.8, 3.0, 2.5 - Math.sin(elapsed * 1.4) * 2.0);
    }
  });

  return (
    <>
      <color ref={bgRef} attach="background" args={['#090d26']} />
      <fog ref={fogRef} attach="fog" args={['#090d26', 11, 28]} />

      <ambientLight intensity={0.42} />
      <hemisphereLight args={['#a5b4fc', '#1e1b4b', 0.72]} />

      <directionalLight
        ref={keyRef}
        position={[4, 7.5, -18]}
        intensity={1.85}
        castShadow={shadows}
        shadow-mapSize={[shadowMapSize, shadowMapSize]}
        shadow-bias={-0.0004}
        shadow-camera-near={1}
        shadow-camera-far={24}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
      />

      <pointLight ref={fillRef} position={[3.2, 2.4, -18]} intensity={0.95} color="#a855f7" distance={15} />
      <pointLight ref={rimRef} position={[-3.2, 3.2, -24]} intensity={1.7} color="#fbbf24" distance={15} />

      {/* Dynamic Scene 4 dance-floor party lights */}
      <pointLight ref={partySpot1} position={[2.2, 3.2, 2.5]} intensity={0} color="#ff4d94" distance={10} />
      <pointLight ref={partySpot2} position={[-2.2, 3.0, 2.5]} intensity={0} color="#38bdf8" distance={10} />

      <Environment resolution={isLowPower ? 64 : 128} environmentIntensity={1.02}>
        <Lightformer form="circle" intensity={2.8} position={[0, 5, 2]} scale={4} color="#fff7ed" />
        <Lightformer form="circle" intensity={7.5} position={[0.42, 1.48, 2.5]} scale={0.18} color="#ffffff" />
        <Lightformer form="circle" intensity={3.2} position={[1.4, 2.3, 3.8]} scale={0.48} color="#ffffff" />
        <Lightformer form="rect" intensity={2.0} position={[-2.6, 2.9, 3.5]} rotation={[0.3, -0.4, 0.2]} scale={[0.45, 4.2, 1]} color="#fef3c7" />
        <Lightformer form="rect" intensity={1.8} position={[2.6, 2.8, 3.5]} rotation={[0.3, 0.4, -0.2]} scale={[0.45, 4.2, 1]} color="#e0f2fe" />
        <Lightformer form="rect" intensity={1.55} position={[-5, 2, 0]} scale={[3, 6, 1]} color="#a855f7" />
        <Lightformer form="rect" intensity={1.7} position={[5, 2, -2]} scale={[3, 6, 1]} color="#fbbf24" />
      </Environment>
    </>
  );
};
