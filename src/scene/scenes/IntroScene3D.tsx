import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Sparkles, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { CURATED_PHOTOS } from '../../data/celebrationData';
import { TEXTURE_ASSETS } from '../assets/assetManifest';
import { type CharacterAnimationState } from '../character/animationStates';
import { BoyCharacter } from '../character/BoyCharacter';
import { type CharacterRigReport } from '../character/BoyCharacterController';
import { CinematicPostProcessing } from '../effects/CinematicPostProcessing';
import { BirthdayRoom } from '../environment/BirthdayRoom';
import { LightingPresets } from '../environment/LightingPresets';
import { BalloonsProp } from '../props/BalloonsProp';
import { BirthdayCakeProp } from '../props/BirthdayCakeProp';
import { CandlesProp } from '../props/CandlesProp';
import { ConfettiProp } from '../props/ConfettiProp';
import {
  BuntingGarlandProp,
  GiftBoxProp,
  GoldenLanternProp,
  PartyHatProp,
} from '../props/DecorativeProps';
import { FloatingPhotoFrames, type FloatingPhotoFrameItem } from '../props/FloatingPhotoFrames';

export type IntroStoryBeat =
  | 'entering'
  | 'walking'
  | 'looking_around'
  | 'noticing'
  | 'waving'
  | 'pointing'
  | 'ready'
  | 'celebrating';

export interface IntroScene3DProps {
  celebrating: boolean;
  reducedMotion: boolean;
  isLowPower: boolean;
  pointerLookRef: React.MutableRefObject<{ x: number; y: number }>;
  onBeatChange?: (beat: IntroStoryBeat) => void;
  onMissingCharacter?: (expectedPath: string) => void;
  onRigReport?: (report: CharacterRigReport) => void;
}

const INTRO_BALLOONS = [
  { position: [-1.75, 2.25, -0.95] as [number, number, number], color: '#ff4d94', scale: 0.86, phase: 0.2 },
  { position: [-1.25, 2.75, -1.4] as [number, number, number], color: '#38bdf8', scale: 0.78, phase: 1.4 },
  { position: [1.85, 2.35, -0.9] as [number, number, number], color: '#fbbf24', scale: 0.88, phase: 2.3 },
  { position: [1.35, 2.8, -1.45] as [number, number, number], color: '#a855f7', scale: 0.8, phase: 3.2 },
  { position: [-2.3, 1.9, -1.7] as [number, number, number], color: '#34d399', scale: 0.75, phase: 4.1 },
  { position: [2.35, 2.0, -1.6] as [number, number, number], color: '#fb7185', scale: 0.76, phase: 5.0 },
];

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
}

function easeInOutQuad(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

/**
 * Ambient radial glow particles around the character & room for warm depth.
 */
function AmbientMagicParticles({ count, reducedMotion }: { count: number; reducedMotion: boolean }) {
  const glowTex = useTexture(TEXTURE_ASSETS.bokehStar);
  const pointsRef = useRef<THREE.Points>(null);

  const positions = useMemo(() => {
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      arr[i * 3] = (((i * 73) % 100) / 100 - 0.5) * 9.0;
      arr[i * 3 + 1] = 0.25 + (((i * 37) % 100) / 100) * 3.4;
      arr[i * 3 + 2] = -3.8 + (((i * 53) % 100) / 100) * 5.2;
    }
    return arr;
  }, [count]);

  useFrame((state) => {
    if (reducedMotion || !pointsRef.current) return;
    pointsRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.12) * 0.08;
    pointsRef.current.position.y = Math.sin(state.clock.elapsedTime * 0.4) * 0.08;
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" count={count} array={positions} itemSize={3} />
      </bufferGeometry>
      <pointsMaterial
        map={glowTex}
        color="#fde68a"
        size={0.18}
        transparent
        opacity={0.78}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

export const IntroScene3D: React.FC<IntroScene3DProps> = ({
  celebrating,
  reducedMotion,
  isLowPower,
  pointerLookRef,
  onBeatChange,
  onMissingCharacter,
  onRigReport,
}) => {
  const { camera, size } = useThree();
  const characterHolderRef = useRef<THREE.Group>(null);
  const focusLightRef = useRef<THREE.SpotLight>(null);
  const surpriseSpotRef = useRef<THREE.PointLight>(null);

  const elapsedRef = useRef(reducedMotion ? 9.0 : 0);
  const celebrateElapsedRef = useRef(0);
  const currentBeatRef = useRef<IntroStoryBeat>(reducedMotion ? 'ready' : 'entering');

  const [animState, setAnimState] = useState<CharacterAnimationState>(
    reducedMotion ? 'looking_happy' : 'idle_breathing'
  );
  const [giftOpened, setGiftOpened] = useState(false);

  const introFrames = useMemo<FloatingPhotoFrameItem[]>(() => {
    const pickIds = ['photo-009', 'photo-012', 'photo-066', 'photo-023'];
    const slots: Array<{ pos: [number, number, number]; rot: [number, number, number]; scale: number }> = [
      { pos: [-2.65, 1.55, -2.2], rot: [0, 0.35, -0.04], scale: 0.72 },
      { pos: [2.65, 1.65, -2.1], rot: [0, -0.35, 0.04], scale: 0.72 },
      { pos: [-1.65, 2.22, -3.1], rot: [0.05, 0.18, 0.02], scale: 0.64 },
      { pos: [1.65, 2.18, -3.1], rot: [0.05, -0.18, -0.02], scale: 0.64 },
    ];
    return slots.map((slot, idx) => {
      const p = CURATED_PHOTOS.find((item) => item.id === pickIds[idx]) ?? CURATED_PHOTOS[idx];
      return {
        id: p.id,
        photoSrc: p.thumbSrc,
        fullSrc: p.src,
        title: p.title,
        position: slot.pos,
        rotation: slot.rot,
        scale: slot.scale,
      };
    });
  }, []);

  // Stable mutable look target read inside BoyCharacter's useFrame without React re-renders
  const combinedLookRef = useRef({ x: 0, y: 0 });
  const cameraTargetVec = useMemo(() => new THREE.Vector3(0, 0.88, 0), []);
  const desiredCamPos = useMemo(() => new THREE.Vector3(0, 1.32, 4.4), []);
  const desiredLookAt = useMemo(() => new THREE.Vector3(0, 0.88, 0), []);

  const setBeat = (beat: IntroStoryBeat, nextAnim: CharacterAnimationState) => {
    if (currentBeatRef.current !== beat) {
      currentBeatRef.current = beat;
      setAnimState(nextAnim);
      onBeatChange?.(beat);
    }
  };

  useEffect(() => {
    if (reducedMotion) {
      onBeatChange?.('ready');
    }
  }, [reducedMotion, onBeatChange]);

  useEffect(() => {
    if (celebrating) {
      celebrateElapsedRef.current = 0;
      setBeat('celebrating', 'celebrating');
      setGiftOpened(true);
    }
  }, [celebrating]);

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const aspect = size.width / Math.max(1, size.height);
    const isPortrait = aspect < 0.95;

    // Responsive FOV & camera pullback so hero, cake table, lantern & balloons stay warmly framed on mobile & desktop
    const perspCam = camera as THREE.PerspectiveCamera;
    const portraitFactor = isPortrait ? Math.min(1, (0.95 - aspect) / 0.55) : 0;
    const baseFov = isPortrait ? 47 + portraitFactor * 4 : 38;
    const zResponsiveOffset = portraitFactor * 1.45;
    const yResponsiveOffset = portraitFactor * 0.14;

    if (!reducedMotion && !celebrating) {
      elapsedRef.current += delta;
    }
    if (celebrating) {
      celebrateElapsedRef.current += delta;
    }

    const t = elapsedRef.current;

    // 6-beat character entrance choreography
    let charX = 0;
    let charZ = 0.65;
    let charRotY = 0;
    let autoLookX = 0;
    let autoLookY = 0;
    let surpriseBoost = 0.4;
    let heroKeyBoost = 1.6;

    if (!celebrating) {
      if (t < 0.55) {
        // 1. Enters the room near backdrop doorway
        setBeat('entering', 'idle_breathing');
        charZ = -2.2;
        desiredCamPos.set(0.30, 1.44 + yResponsiveOffset, 3.05 + zResponsiveOffset);
        desiredLookAt.set(0, 0.96, -1.5);
      } else if (t < 3.0) {
        // 2. Walks smoothly towards the camera
        setBeat('walking', 'walking');
        const walkProgress = easeInOutQuad((t - 0.55) / 2.45);
        charZ = THREE.MathUtils.lerp(-2.2, 0.65, walkProgress);
        desiredCamPos.set(
          THREE.MathUtils.lerp(0.30, 0.0, walkProgress),
          THREE.MathUtils.lerp(1.44, 1.24, walkProgress) + yResponsiveOffset,
          THREE.MathUtils.lerp(3.05, 2.82, walkProgress) + zResponsiveOffset
        );
        desiredLookAt.set(0, 0.92, charZ * 0.65);
      } else if (t < 4.4) {
        // 3. Looks around curiously at the decorated birthday room
        setBeat('looking_around', 'looking_surprised');
        const lookPhase = (t - 3.0) / 1.4;
        autoLookX = Math.sin(lookPhase * Math.PI * 2) * 0.72;
        autoLookY = 0.18;
        charRotY = Math.sin(lookPhase * Math.PI * 2) * 0.18;
        desiredCamPos.set(-0.20, 1.24 + yResponsiveOffset, 2.82 + zResponsiveOffset);
        desiredLookAt.set(0, 0.92, 0.38);
      } else if (t < 5.3) {
        // 4. Notices the visitor
        setBeat('noticing', 'looking_happy');
        const p = easeOutCubic((t - 4.4) / 0.9);
        charRotY = THREE.MathUtils.lerp(charRotY, 0, p);
        autoLookX = 0;
        autoLookY = 0.1;
        heroKeyBoost = 2.0;
        desiredCamPos.set(0, 1.24 + yResponsiveOffset, 2.78 + zResponsiveOffset);
        desiredLookAt.set(0, 0.94, 0.52);
      } else if (t < 7.0) {
        // 5. Waves and smiles warmly
        setBeat('waving', 'waving');
        autoLookX = pointerLookRef.current.x * 0.65;
        autoLookY = pointerLookRef.current.y * 0.45;
        heroKeyBoost = 2.25;
        desiredCamPos.set(0.12, 1.24 + yResponsiveOffset, 2.82 + zResponsiveOffset);
        desiredLookAt.set(0, 0.94, 0.48);
      } else if (t < 8.9) {
        // 6. Points toward the birthday surprise (cake table & gift)
        setBeat('pointing', 'pointing');
        const p = easeInOutQuad((t - 7.0) / 1.9);
        charRotY = Math.sin(p * Math.PI) * 0.42;
        autoLookX = Math.sin(p * Math.PI) * 0.55;
        autoLookY = 0.05;
        surpriseBoost = 2.6;
        desiredCamPos.set(-0.22, 1.30 + yResponsiveOffset, 3.0 + zResponsiveOffset);
        desiredLookAt.set(0.28, 0.92, 0.2);
      } else {
        // Resting ready pose: friendly idle/happy tracking pointer subtly
        setBeat('ready', 'looking_happy');
        autoLookX = pointerLookRef.current.x * 0.75;
        autoLookY = pointerLookRef.current.y * 0.5;
        surpriseBoost = 1.2 + Math.sin(state.clock.elapsedTime * 2) * 0.35;
        desiredCamPos.set(
          pointerLookRef.current.x * 0.16,
          1.24 + yResponsiveOffset + pointerLookRef.current.y * 0.07,
          2.88 + zResponsiveOffset
        );
        desiredLookAt.set(isPortrait ? 0.10 : 0.06, 0.94, 0.35);
      }
    } else {
      // Celebration transition before navigating to /celebration
      const c = easeOutCubic(celebrateElapsedRef.current / 1.1);
      charZ = 0.65;
      charRotY = Math.sin(c * Math.PI * 2) * 0.16;
      heroKeyBoost = 2.8;
      surpriseBoost = 3.2;
      desiredCamPos.set(
        0,
        THREE.MathUtils.lerp(1.24, 1.34, c) + yResponsiveOffset * 0.5,
        THREE.MathUtils.lerp(2.88, 2.25, c) + zResponsiveOffset * 0.6
      );
      desiredLookAt.set(0, 0.96, 0.4);
    }

    // Apply character holder transform at 60fps without React re-renders
    if (characterHolderRef.current) {
      const charDamp = 1 - Math.exp(-8 * delta);
      characterHolderRef.current.position.x = THREE.MathUtils.lerp(
        characterHolderRef.current.position.x,
        charX,
        charDamp
      );
      characterHolderRef.current.position.z = THREE.MathUtils.lerp(
        characterHolderRef.current.position.z,
        charZ,
        charDamp
      );
      characterHolderRef.current.rotation.y = THREE.MathUtils.lerp(
        characterHolderRef.current.rotation.y,
        charRotY,
        charDamp
      );
    }

    combinedLookRef.current.x = autoLookX;
    combinedLookRef.current.y = autoLookY;

    // Smooth camera tracking & subtle perspective shift
    const camDamp = reducedMotion ? 1 : 1 - Math.exp(-4.2 * delta);
    camera.position.lerp(desiredCamPos, camDamp);
    cameraTargetVec.lerp(desiredLookAt, camDamp);
    camera.lookAt(cameraTargetVec);

    if (perspCam.isPerspectiveCamera && Math.abs(perspCam.fov - baseFov) > 0.05) {
      perspCam.fov = THREE.MathUtils.lerp(perspCam.fov, baseFov, camDamp);
      perspCam.updateProjectionMatrix();
    }

    // Smooth lighting transitions accentuating the boy and the birthday surprise
    if (focusLightRef.current) {
      focusLightRef.current.intensity = THREE.MathUtils.lerp(
        focusLightRef.current.intensity,
        heroKeyBoost,
        1 - Math.exp(-4 * delta)
      );
      focusLightRef.current.target.position.set(charX, 0.8, charZ);
      focusLightRef.current.target.updateMatrixWorld();
    }
    if (surpriseSpotRef.current) {
      surpriseSpotRef.current.intensity = THREE.MathUtils.lerp(
        surpriseSpotRef.current.intensity,
        surpriseBoost,
        1 - Math.exp(-5 * delta)
      );
    }
  });

  return (
    <>
      <LightingPresets
        preset={celebrating ? 'finaleFireworks' : 'pixarWarmIntro'}
        shadows={!isLowPower}
        shadowMapSize={isLowPower ? 512 : 1024}
      />

      {/* Dedicated character key spotlight & surprise gift highlight */}
      <spotLight
        ref={focusLightRef}
        position={[0.6, 4.2, 3.2]}
        angle={0.48}
        penumbra={0.85}
        intensity={1.6}
        color="#fff4db"
        castShadow={!isLowPower}
      />
      <pointLight
        ref={surpriseSpotRef}
        position={[1.45, 1.85, 0.2]}
        intensity={0.5}
        distance={5}
        color="#fbbf24"
      />

      <Suspense fallback={null}>
        <BirthdayRoom />

        {/* Main 3D Boy Character driven by existing BoyCharacter + BoyCharacterController */}
        <group ref={characterHolderRef} position={[0, 0, reducedMotion ? 0.65 : -2.2]}>
          <BoyCharacter
            animationState={animState}
            lookTarget={combinedLookRef.current}
            castShadow={!isLowPower}
            onMissingAsset={onMissingCharacter}
            onRigReport={onRigReport}
          />
        </group>

        {/* Birthday Surprise Elements (Cake + Candles + Gift + Lantern + Balloons + Photos) */}
        <BirthdayCakeProp
          position={[1.55, 0.76, -0.4]}
          scale={0.48}
          cakeCut={celebrating}
        >
          <CandlesProp litStates={[true, true, true, true, true]} reducedMotion={reducedMotion} />
        </BirthdayCakeProp>

        <GiftBoxProp
          position={[0.88, 0, 0.36]}
          rotation={[0, -0.45, 0]}
          scale={0.8}
          opened={giftOpened}
        />
        <GoldenLanternProp position={[-0.96, 0, 0.42]} scale={0.9} />
        <PartyHatProp position={[-1.35, 0, -0.45]} scale={0.78} />
        <BuntingGarlandProp position={[0, 3.65, -4.0]} scale={1.15} />

        <BalloonsProp items={INTRO_BALLOONS} reducedMotion={reducedMotion} />
        <FloatingPhotoFrames items={introFrames} reducedMotion={reducedMotion} />

        {!reducedMotion && (
          <>
            <Sparkles
              count={isLowPower ? 24 : 56}
              scale={[8, 4.5, 7]}
              position={[0, 2.0, -0.5]}
              size={2.3}
              speed={0.32}
              color="#fde047"
            />
            <AmbientMagicParticles count={isLowPower ? 30 : 65} reducedMotion={reducedMotion} />
          </>
        )}

        <ConfettiProp active={celebrating} count={isLowPower ? 70 : 140} reducedMotion={reducedMotion} />
      </Suspense>

      <CinematicPostProcessing enabled={!reducedMotion} isLowPower={isLowPower} bloomIntensity={0.38} />
    </>
  );
};
