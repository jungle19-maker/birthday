import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Sparkles, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { CURATED_PHOTOS } from '../../data/celebrationData';
import { soundEngine } from '../../utils/soundEngine';
import {
  CHARACTER_ASSET_SPEC,
  ENVIRONMENT_ASSETS,
  PROP_ASSETS,
  TEXTURE_ASSETS,
} from '../assets/assetManifest';
import { preloadOptimizedGLTF } from '../assets/configureLoaders';
import { type CharacterAnimationState } from '../character/animationStates';
import { BoyCharacter } from '../character/BoyCharacter';
import { type CharacterRigReport } from '../character/BoyCharacterController';
import { VolumetricLightBeam } from '../effects/VolumetricLightBeam';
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

const LazyCinematicPostProcessing = lazy(() =>
  import('../effects/CinematicPostProcessing').then((m) => ({
    default: m.CinematicPostProcessing,
  }))
);

// Preload ONLY homepage 3D set assets so initial load is lightweight & instant
preloadOptimizedGLTF(CHARACTER_ASSET_SPEC.path);
preloadOptimizedGLTF(ENVIRONMENT_ASSETS.birthdayRoom.path);
preloadOptimizedGLTF(PROP_ASSETS.balloons.path);
preloadOptimizedGLTF(PROP_ASSETS.birthdayCake.path);
preloadOptimizedGLTF(PROP_ASSETS.candles.path);
preloadOptimizedGLTF(PROP_ASSETS.photoFrame.path);
preloadOptimizedGLTF(PROP_ASSETS.decorativeProps.path);

export type IntroStoryBeat =
  | 'entering'
  | 'walking'
  | 'looking_photos'
  | 'approaching_cake'
  | 'interacting_cake'
  | 'waving'
  | 'ready'
  | 'celebrating';

export interface IntroScene3DProps {
  celebrating: boolean;
  reducedMotion: boolean;
  isLowPower: boolean;
  pointerLookRef: React.MutableRefObject<{ x: number; y: number }>;
  onBeatChange?: (beat: IntroStoryBeat) => void;
  onSelectPhotoCaption?: (title: string | null) => void;
  onMissingCharacter?: (expectedPath: string) => void;
  onRigReport?: (report: CharacterRigReport) => void;
}

// Multi-depth layered colorful 3D balloons (background clusters + midground arch + high side foreground depth)
const INTRO_BALLOONS = [
  // Left background & midground cluster
  { position: [-2.75, 2.35, -3.2] as [number, number, number], color: '#ff4d94', scale: 1.06, phase: 0.2 },
  { position: [-2.18, 2.78, -2.75] as [number, number, number], color: '#38bdf8', scale: 0.94, phase: 1.3 },
  { position: [-2.42, 1.98, -1.55] as [number, number, number], color: '#a855f7', scale: 0.92, phase: 2.4 },
  // Right behind wooden birthday table cluster
  { position: [2.42, 2.42, -1.85] as [number, number, number], color: '#fbbf24', scale: 1.08, phase: 0.9 },
  { position: [1.92, 2.86, -2.35] as [number, number, number], color: '#ec4899', scale: 0.95, phase: 2.0 },
  { position: [2.68, 2.05, -0.75] as [number, number, number], color: '#38bdf8', scale: 0.96, phase: 3.1 },
  // Deep backdrop left & right framing accents
  { position: [-3.45, 2.15, -1.05] as [number, number, number], color: '#34d399', scale: 0.90, phase: 4.0 },
  { position: [3.25, 2.25, -2.95] as [number, number, number], color: '#fb7185', scale: 0.98, phase: 4.8 },
];

function smoothStepRatio(t: number, start: number, end: number): number {
  const x = Math.min(1, Math.max(0, (t - start) / Math.max(0.001, end - start)));
  return x * x * (3 - 2 * x);
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

/**
 * Floating golden magic motes across foreground, midground & backdrop depth.
 */
function AmbientMagicParticles({ count, reducedMotion }: { count: number; reducedMotion: boolean }) {
  const glowTex = useTexture(TEXTURE_ASSETS.bokehStar);
  const pointsRef = useRef<THREE.Points>(null);

  const positions = useMemo(() => {
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      arr[i * 3] = (((i * 73) % 100) / 100 - 0.5) * 9.5;
      arr[i * 3 + 1] = 0.25 + (((i * 37) % 100) / 100) * 3.6;
      arr[i * 3 + 2] = -4.8 + (((i * 53) % 100) / 100) * 6.8;
    }
    return arr;
  }, [count]);

  useEffect(() => {
    const pts = pointsRef.current;
    return () => {
      pts?.geometry?.dispose();
      if (pts?.material && !Array.isArray(pts.material)) {
        pts.material.dispose();
      }
    };
  }, []);

  useFrame((state) => {
    if (reducedMotion || !pointsRef.current) return;
    pointsRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.12) * 0.08;
    pointsRef.current.position.y = Math.sin(state.clock.elapsedTime * 0.4) * 0.09;
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" count={count} array={positions} itemSize={3} />
      </bufferGeometry>
      <pointsMaterial
        map={glowTex}
        color="#fde68a"
        size={0.19}
        transparent
        opacity={0.78}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

function StageReadyAnchor({ onReady }: { onReady: () => void }) {
  useEffect(() => {
    onReady();
  }, [onReady]);
  return null;
}

export const IntroScene3D: React.FC<IntroScene3DProps> = ({
  celebrating,
  reducedMotion,
  isLowPower,
  pointerLookRef,
  onBeatChange,
  onSelectPhotoCaption,
  onMissingCharacter,
  onRigReport,
}) => {
  const { camera, size } = useThree();
  const characterHolderRef = useRef<THREE.Group>(null);
  const focusLightRef = useRef<THREE.SpotLight>(null);
  const tableSpotRef = useRef<THREE.SpotLight>(null);

  // Real wall-clock anchor started ONCE inner <Suspense> 3D set resolves (so no entrance beats play behind black load!)
  const startWallMsRef = useRef<number | null>(null);
  const stageReadyRef = useRef(false);
  const celebrateWallMsRef = useRef<number | null>(null);
  const currentBeatRef = useRef<IntroStoryBeat>(reducedMotion ? 'ready' : 'entering');
  const interactionTimerRef = useRef<number | null>(null);

  const handleStageReady = useCallback(() => {
    if (!stageReadyRef.current) {
      stageReadyRef.current = true;
      startWallMsRef.current = performance.now();
    }
  }, []);

  const [animState, setAnimState] = useState<CharacterAnimationState>(
    reducedMotion ? 'looking_happy' : 'walking'
  );
  const [overrideAnim, setOverrideAnim] = useState<CharacterAnimationState | null>(null);
  const [focusedPhotoId, setFocusedPhotoId] = useState<string | null>(null);
  const [giftOpened, setGiftOpened] = useState(false);
  const [cakeCut, setCakeCut] = useState(false);
  const [candlesLit, setCandlesLit] = useState<boolean[]>([true, true, true, true, true]);
  const [confettiBurst, setConfettiBurst] = useState(false);

  const aspect = size.width / Math.max(1, size.height);
  const isPortrait = aspect < 0.95;

  const introBalloons = useMemo(() => {
    const bx = isPortrait ? 0.54 : 1.0;
    const by = isPortrait ? 0.42 : 0;
    return INTRO_BALLOONS.map((b, i) => ({
      ...b,
      position: [
        b.position[0] * bx,
        b.position[1] + (i < 4 ? by : 0),
        b.position[2],
      ] as [number, number, number],
      scale: isPortrait ? b.scale * 0.88 : b.scale,
    }));
  }, [isPortrait]);

  // Undistorted 3D golden hanging photo frames framed cleanly below top typography zone
  const introFrames = useMemo<FloatingPhotoFrameItem[]>(() => {
    const pickIds = ['photo-009', 'photo-066', 'photo-012', 'photo-023'];
    const xTight = isPortrait ? 0.62 : 1.0;
    const slots: Array<{
      pos: [number, number, number];
      rot: [number, number, number];
      scale: number;
      cordLength: number;
    }> = [
      { pos: [-2.12 * xTight, 1.78, -2.35], rot: [0.02, 0.34, -0.02], scale: isPortrait ? 0.56 : 0.72, cordLength: 1.85 },
      { pos: [2.12 * xTight, 1.82, -2.35], rot: [0.02, -0.34, 0.02], scale: isPortrait ? 0.56 : 0.72, cordLength: 1.82 },
      { pos: [-1.24 * xTight, 1.98, -3.55], rot: [0.04, 0.16, 0.01], scale: isPortrait ? 0.50 : 0.66, cordLength: 2.05 },
      { pos: [1.26 * xTight, 1.96, -3.55], rot: [0.04, -0.16, -0.01], scale: isPortrait ? 0.50 : 0.66, cordLength: 2.05 },
    ];
    return slots.map((slot, idx) => {
      const p = CURATED_PHOTOS.find((item) => item.id === pickIds[idx]) ?? CURATED_PHOTOS[idx];
      return {
        id: p.id,
        photoSrc: p.src,
        fullSrc: p.src,
        title: p.title,
        aspect: (p.origWidth || p.width) / Math.max(1, p.origHeight || p.height),
        position: slot.pos,
        rotation: slot.rot,
        scale: slot.scale,
        cordLength: slot.cordLength,
      };
    });
  }, [isPortrait]);

  const combinedLookRef = useRef({ x: 0, y: 0 });
  const targetLookRef = useRef({ x: 0, y: 0 });
  const cameraTargetVec = useMemo(() => new THREE.Vector3(0.15, 0.96, -0.3), []);
  const desiredCamPos = useMemo(() => new THREE.Vector3(-0.2, 1.55, 4.1), []);
  const desiredLookAt = useMemo(() => new THREE.Vector3(0.15, 0.96, -0.3), []);

  const setBeat = useCallback(
    (beat: IntroStoryBeat, nextAnim: CharacterAnimationState) => {
      if (currentBeatRef.current !== beat) {
        currentBeatRef.current = beat;
        setAnimState(nextAnim);
        onBeatChange?.(beat);
      }
    },
    [onBeatChange]
  );

  const scheduleResetOverride = useCallback((ms: number) => {
    if (interactionTimerRef.current !== null) {
      window.clearTimeout(interactionTimerRef.current);
    }
    interactionTimerRef.current = window.setTimeout(() => {
      setOverrideAnim(null);
      setFocusedPhotoId(null);
      onSelectPhotoCaption?.(null);
    }, ms);
  }, [onSelectPhotoCaption]);

  useEffect(() => {
    return () => {
      if (interactionTimerRef.current !== null) {
        window.clearTimeout(interactionTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (reducedMotion) {
      onBeatChange?.('ready');
    }
  }, [reducedMotion, onBeatChange]);

  useEffect(() => {
    if (celebrating) {
      celebrateWallMsRef.current = performance.now();
      setBeat('celebrating', 'celebrating');
      setGiftOpened(true);
      setCakeCut(true);
      setConfettiBurst(true);
    }
  }, [celebrating, setBeat]);

  // Interactive prop handlers right on the Homepage movie set!
  const handleSelectPhoto = useCallback(
    (item: FloatingPhotoFrameItem) => {
      setFocusedPhotoId(item.id ?? null);
      setOverrideAnim('looking_happy');
      onSelectPhotoCaption?.(item.title ?? 'Swapnil Memory');
      scheduleResetOverride(2600);
    },
    [onSelectPhotoCaption, scheduleResetOverride]
  );

  const handleInteractCakeOrCandle = useCallback(() => {
    const anyLit = candlesLit.some(Boolean);
    if (anyLit) {
      setCandlesLit([false, false, false, false, false]);
      setOverrideAnim('blowing_candles');
      soundEngine.playBlowOut();
      scheduleResetOverride(2400);
    } else {
      setCandlesLit([true, true, true, true, true]);
      setCakeCut((c) => !c);
      setConfettiBurst(true);
      setOverrideAnim('cake_cutting');
      soundEngine.playUnwrap();
      scheduleResetOverride(2400);
    }
  }, [candlesLit, scheduleResetOverride]);

  const handleToggleGift = useCallback(() => {
    setGiftOpened((prev) => !prev);
    setConfettiBurst(true);
    setOverrideAnim('looking_surprised');
    soundEngine.playUnwrap();
    scheduleResetOverride(2000);
  }, [scheduleResetOverride]);

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const nowMs = performance.now();
    if (startWallMsRef.current === null) {
      startWallMsRef.current = nowMs;
    }

    const curAspect = size.width / Math.max(1, size.height);
    const curPortrait = curAspect < 0.95;
    const portraitFactor = curPortrait ? Math.min(1, (0.95 - curAspect) / 0.55) : 0;
    const beatPulse = reducedMotion ? 0 : soundEngine.getBeatPulse();

    // Responsive cinematic perspective so both Swapnil AND Wooden Table + Two-Tier Cake + Frames stay framed
    const perspCam = camera as THREE.PerspectiveCamera;
    const baseFov = curPortrait ? 50 + portraitFactor * 4 : 40;
    const zExtra = portraitFactor * 1.95;
    const yExtra = portraitFactor * 0.28;
    const xPortraitBias = curPortrait ? 0.34 : 0.08;

    const wallSec = reducedMotion
      ? 9.4
      : stageReadyRef.current && startWallMsRef.current !== null
        ? (nowMs - startWallMsRef.current) / 1000
        : 0.05;
    // Let the dark screen + golden particles + parting palace curtains reveal right as Swapnil enters!
    const elapsedSec = reducedMotion ? 9.4 : Math.max(0.05, wallSec - 1.65);

    let charX = -0.42;
    let charZ = 0.58;
    let charRotY = 0.14;
    let autoLookX = 0;
    let autoLookY = 0;
    let heroKeyBoost = 1.9;
    let tableHighlight = 1.8;

    if (!celebrating) {
      if (elapsedSec < 1.2) {
        // 1. Enters through the illuminated arched doorway on back-left
        const u = smoothStepRatio(elapsedSec, 0.0, 1.2);
        setBeat('entering', 'walking');
        charX = THREE.MathUtils.lerp(-1.92, -1.28, u);
        charZ = THREE.MathUtils.lerp(-3.15, -1.55, u);
        charRotY = 0.36;
        desiredCamPos.set(-0.35 + xPortraitBias, 1.62 + yExtra, 3.85 + zExtra);
        desiredLookAt.set(-0.35, 1.02, -1.4);
      } else if (elapsedSec < 3.1) {
        // 2. Walks to the golden hanging photo frames & looks up admiring personal photographs
        const walkU = smoothStepRatio(elapsedSec, 1.2, 2.05);
        charX = THREE.MathUtils.lerp(-1.28, -1.04, walkU);
        charZ = THREE.MathUtils.lerp(-1.55, -0.35, walkU);

        if (elapsedSec < 2.05) {
          setBeat('walking', 'walking');
          charRotY = THREE.MathUtils.lerp(0.36, -0.48, walkU);
          autoLookX = -0.35;
          autoLookY = 0.22;
        } else {
          setBeat('looking_photos', 'looking_surprised');
          const gazeU = smoothStepRatio(elapsedSec, 2.05, 3.1);
          charRotY = lerpAngle(-0.48, -0.62, gazeU);
          autoLookX = -0.58;
          autoLookY = 0.56;
        }
        desiredCamPos.set(
          THREE.MathUtils.lerp(-0.35, 0.12, walkU) + xPortraitBias,
          1.52 + yExtra,
          3.75 + zExtra
        );
        desiredLookAt.set(THREE.MathUtils.lerp(-0.35, -0.15, walkU), 1.15, -1.05);
      } else if (elapsedSec < 5.0) {
        // 3. Walks across the wooden table area approaching the pink & blue cake
        const walkU = smoothStepRatio(elapsedSec, 3.1, 4.75);
        setBeat('approaching_cake', 'walking');
        charX = THREE.MathUtils.lerp(-1.04, 0.08, walkU);
        charZ = THREE.MathUtils.lerp(-0.35, 0.24, walkU);
        charRotY = lerpAngle(-0.62, 0.88, walkU);
        autoLookX = 0.38;
        autoLookY = 0.04;
        tableHighlight = 2.6;
        desiredCamPos.set(
          THREE.MathUtils.lerp(0.12, -0.12, walkU) + xPortraitBias,
          1.46 + yExtra,
          THREE.MathUtils.lerp(3.75, 3.55, walkU) + zExtra
        );
        desiredLookAt.set(0.32, 0.98, -0.15);
      } else if (elapsedSec < 7.0) {
        // 4. Points & interacts joyfully with the glowing cake & gift on the wooden table
        charX = 0.08;
        charZ = 0.24;
        charRotY = 0.88;
        tableHighlight = 3.2;
        if (elapsedSec < 6.0) {
          setBeat('interacting_cake', 'pointing');
          autoLookX = 0.45;
          autoLookY = -0.05;
        } else {
          setBeat('interacting_cake', 'clapping');
          autoLookX = 0.22;
          autoLookY = 0.08;
        }
        desiredCamPos.set(-0.22 + xPortraitBias, 1.44 + yExtra, 3.45 + zExtra);
        desiredLookAt.set(0.42, 1.0, -0.12);
      } else if (elapsedSec < 8.8) {
        // 5. Steps into balanced hero spot beside wooden table & waves warmly!
        const stepU = smoothStepRatio(elapsedSec, 7.0, 7.75);
        setBeat('waving', elapsedSec < 7.7 ? 'walking' : 'waving');
        charX = THREE.MathUtils.lerp(0.08, -0.44, stepU);
        charZ = THREE.MathUtils.lerp(0.24, 0.58, stepU);
        charRotY = lerpAngle(0.88, 0.12, stepU);
        autoLookX = pointerLookRef.current.x * 0.55;
        autoLookY = pointerLookRef.current.y * 0.4;
        heroKeyBoost = 2.35;
        desiredCamPos.set(0.02 + xPortraitBias, 1.40 + yExtra, 3.62 + zExtra);
        desiredLookAt.set(curPortrait ? 0.22 : 0.14, 0.98, -0.12);
      } else {
        // 6. Settled interactive hero movie-set composition
        setBeat('ready', 'looking_happy');
        charX = -0.44;
        charZ = 0.58;

        if (focusedPhotoId) {
          const targetIdx = introFrames.findIndex((f) => f.id === focusedPhotoId);
          const fX = targetIdx >= 0 ? introFrames[targetIdx].position[0] : -1.5;
          charRotY = fX < 0 ? -0.45 : 0.45;
          autoLookX = fX < 0 ? -0.65 : 0.65;
          autoLookY = 0.45;
        } else if (overrideAnim === 'blowing_candles' || overrideAnim === 'cake_cutting') {
          charRotY = 0.72;
          autoLookX = 0.4;
          autoLookY = -0.05;
        } else {
          charRotY = 0.12 + pointerLookRef.current.x * 0.12;
          autoLookX = pointerLookRef.current.x * 0.72;
          autoLookY = pointerLookRef.current.y * 0.48;
        }

        heroKeyBoost = 2.25 + beatPulse * 0.45;
        tableHighlight = 2.35 + Math.sin(state.clock.elapsedTime * 2) * 0.3 + beatPulse * 0.55;
        if (overrideAnim === 'blowing_candles' || overrideAnim === 'cake_cutting') {
          desiredCamPos.set(
            0.22 + xPortraitBias,
            1.44 + yExtra,
            2.95 + zExtra
          );
          desiredLookAt.set(curPortrait ? 0.34 : 0.32, 1.0, -0.08);
        } else {
          desiredCamPos.set(
            0.02 + xPortraitBias + pointerLookRef.current.x * 0.16,
            1.40 + yExtra + pointerLookRef.current.y * 0.06,
            3.62 + zExtra
          );
          desiredLookAt.set(curPortrait ? 0.22 : 0.14, 0.98, -0.12);
        }
      }
    } else {
      // Grand celebration cheering zoom before entering the 7-chapter story
      const celElapsed =
        celebrateWallMsRef.current !== null ? (nowMs - celebrateWallMsRef.current) / 1000 : 0.5;
      const c = smoothStepRatio(celElapsed, 0, 1.05);
      charX = -0.44;
      charZ = 0.58;
      charRotY = Math.sin(c * Math.PI * 2) * 0.16;
      heroKeyBoost = 2.85 + beatPulse * 0.75;
      tableHighlight = 3.2 + beatPulse * 0.75;
      desiredCamPos.set(
        0.02 + xPortraitBias * 0.6,
        THREE.MathUtils.lerp(1.40, 1.46, c) + yExtra * 0.5,
        THREE.MathUtils.lerp(3.62, 2.75, c) + zExtra * 0.6
      );
      desiredLookAt.set(curPortrait ? 0.15 : 0.06, 0.98, 0.1);
    }

    if (characterHolderRef.current) {
      const charDamp = 1 - Math.exp(-8.5 * delta);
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
      characterHolderRef.current.rotation.y = lerpAngle(
        characterHolderRef.current.rotation.y,
        charRotY,
        charDamp
      );
    }

    targetLookRef.current.x = autoLookX;
    targetLookRef.current.y = autoLookY;
    const lookSmooth = 1 - Math.exp(-3.8 * delta);
    combinedLookRef.current.x = THREE.MathUtils.lerp(combinedLookRef.current.x, targetLookRef.current.x, lookSmooth);
    combinedLookRef.current.y = THREE.MathUtils.lerp(combinedLookRef.current.y, targetLookRef.current.y, lookSmooth);

    const camDamp = reducedMotion ? 1 : 1 - Math.exp(-4.6 * delta);
    camera.position.lerp(desiredCamPos, camDamp);
    cameraTargetVec.lerp(desiredLookAt, camDamp);
    camera.lookAt(cameraTargetVec);

    if (perspCam.isPerspectiveCamera && Math.abs(perspCam.fov - baseFov) > 0.05) {
      perspCam.fov = THREE.MathUtils.lerp(perspCam.fov, baseFov, camDamp);
      perspCam.updateProjectionMatrix();
    }

    if (focusLightRef.current) {
      focusLightRef.current.intensity = THREE.MathUtils.lerp(
        focusLightRef.current.intensity,
        heroKeyBoost,
        1 - Math.exp(-4 * delta)
      );
      focusLightRef.current.target.position.set(charX, 0.85, charZ);
      focusLightRef.current.target.updateMatrixWorld();
    }
    if (tableSpotRef.current) {
      tableSpotRef.current.intensity = THREE.MathUtils.lerp(
        tableSpotRef.current.intensity,
        tableHighlight,
        1 - Math.exp(-5 * delta)
      );
      tableSpotRef.current.target.position.set(1.06, 0.9, -0.32);
      tableSpotRef.current.target.updateMatrixWorld();
    }
  });

  const resolvedAnim = overrideAnim ?? animState;

  return (
    <>
      <LightingPresets
        preset={celebrating ? 'finaleFireworks' : 'pixarWarmIntro'}
        shadows={!isLowPower}
        shadowMapSize={isLowPower ? 512 : 1024}
        isLowPower={isLowPower}
      />

      {/* Focused Key Spot on Swap + Warm Rim Light + Table Accent Spot */}
      <spotLight
        ref={focusLightRef}
        position={[-0.6, 4.4, 3.6]}
        angle={0.50}
        penumbra={0.85}
        intensity={2.1}
        color="#fff6e0"
        castShadow={!isLowPower}
        shadow-mapSize={[isLowPower ? 512 : 1024, isLowPower ? 512 : 1024]}
        shadow-bias={-0.00035}
        shadow-radius={isLowPower ? 1.5 : 3.0}
      />
      {/* Warm museum gallery key light washing over the hanging wood & gold photo frames */}
      <spotLight
        position={[0, 3.7, 0.25]}
        angle={0.85}
        penumbra={0.92}
        intensity={1.55}
        color="#fff1d0"
        distance={8.5}
      />
      <spotLight
        ref={tableSpotRef}
        position={[1.45, 3.85, 1.9]}
        angle={0.48}
        penumbra={0.8}
        intensity={2.2}
        color="#fde68a"
      />

      <Suspense fallback={null}>
        <StageReadyAnchor onReady={handleStageReady} />
        <BirthdayRoom reducedMotion={reducedMotion} isLowPower={isLowPower} />

        {/* Same Approved 3D Boy Character entering & exploring the movie set */}
        <group ref={characterHolderRef} position={[-1.92, 0, -3.15]}>
          <BoyCharacter
            animationState={resolvedAnim}
            lookTarget={combinedLookRef.current}
            castShadow={!isLowPower}
            onMissingAsset={onMissingCharacter}
            onRigReport={onRigReport}
          />
        </group>

        {/* Large Pink & Blue Two-Tier Birthday Cake seated flush on the Wooden Table (Y = 0.945) */}
        <BirthdayCakeProp
          position={[1.08, 0.945, -0.32]}
          scale={0.46}
          cakeCut={cakeCut}
          reducedMotion={reducedMotion}
          isLowPower={isLowPower}
          onClick={handleInteractCakeOrCandle}
        >
          <CandlesProp
            litStates={candlesLit}
            onBlowCandle={() => handleInteractCakeOrCandle()}
            reducedMotion={reducedMotion}
            isLowPower={isLowPower}
          />
        </BirthdayCakeProp>

        {/* Lightweight Volumetric Stage Light Shafts & Floating 3D Bilingual Lyrics */}
        <VolumetricLightBeam
          position={[-0.44, 2.35, 0.52]}
          rotation={[0, 0, -0.08]}
          topRadius={0.28}
          bottomRadius={1.25}
          height={4.2}
          color="#d8b4fe"
          opacity={0.07}
          reducedMotion={reducedMotion}
          isLowPower={isLowPower}
        />
        <VolumetricLightBeam
          position={[1.08, 2.55, -0.32]}
          rotation={[0, 0, 0.06]}
          topRadius={0.24}
          bottomRadius={1.15}
          height={3.9}
          color="#fde68a"
          opacity={0.085}
          reducedMotion={reducedMotion}
          isLowPower={isLowPower}
        />

        {/* Gift Box on Wooden Table Corner + Wrapped Floor Gift neatly in front of Table */}
        <GiftBoxProp
          position={[1.64, 0.725, -0.58]}
          rotation={[0, -0.52, 0]}
          scale={0.44}
          opened={giftOpened}
          onClick={handleToggleGift}
        />
        <GiftBoxProp
          position={[1.22, 0, 0.46]}
          rotation={[0, -0.38, 0]}
          scale={0.68}
          opened={giftOpened}
          onClick={handleToggleGift}
        />

        {/* Foreground & Midground Props for Cinematic Set Depth */}
        <GoldenLanternProp position={[isPortrait ? -0.82 : -1.22, 0, 0.56]} scale={0.92} glowLight={!isLowPower} isLowPower={isLowPower} />
        <GoldenLanternProp position={[isPortrait ? 1.85 : 2.08, 0, -0.22]} scale={0.86} glowLight={!isLowPower} isLowPower={isLowPower} />
        <PartyHatProp position={[0.30, 0.725, 0.08]} rotation={[0, 0.25, 0]} scale={0.48} />
        <BuntingGarlandProp position={[0, 4.02, -4.4]} scale={1.25} />

        {/* Colorful Detailed 3D Balloons with Strings & Natural Floating Motion */}
        <BalloonsProp items={introBalloons} reducedMotion={reducedMotion} isLowPower={isLowPower} />

        {/* Golden Hanging 3D Photo Frames with Undistorted Personal Photographs */}
        <FloatingPhotoFrames
          items={introFrames}
          reducedMotion={reducedMotion}
          isLowPower={isLowPower}
          focusedPhotoId={focusedPhotoId}
          onSelectPhoto={handleSelectPhoto}
        />

        {!reducedMotion && (
          <>
            <Sparkles
              count={isLowPower ? 20 : 56}
              scale={[8.5, 4.5, 7.5]}
              position={[0, 2.0, -0.8]}
              size={2.3}
              speed={0.32}
              color="#fde047"
            />
            <AmbientMagicParticles count={isLowPower ? 24 : 64} reducedMotion={reducedMotion} />
          </>
        )}

        <ConfettiProp
          active={celebrating || confettiBurst}
          count={isLowPower ? 55 : 130}
          reducedMotion={reducedMotion}
        />
      </Suspense>

      {!reducedMotion && !isLowPower && (
        <Suspense fallback={null}>
          <LazyCinematicPostProcessing enabled isLowPower={isLowPower} bloomIntensity={0.34} />
        </Suspense>
      )}
    </>
  );
};
